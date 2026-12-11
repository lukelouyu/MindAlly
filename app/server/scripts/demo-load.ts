/*
 * Load check: 100 seeded demo users in 50 simultaneous Friend Mode rooms on one server, through
 * the real REST API and Socket.IO flow: create and join, both Ready, round 1 (the talker sends one
 * fictional line), role swap, both Ready, round 2, end. Then it checks the saved rounds and counts.
 *
 *   npm run demo:load                     starts its own server on the demo database (AI off)
 *   npm run demo:load -- --round-seconds 10
 *   npm run demo:load -- --url http://localhost:8787   use a server that is already running
 *                                         (it must use the demo database on this computer)
 *
 * Run "npm run demo:reset" first for a clean run: every learner's count is then checked against
 * the fixture's starting value as well as against what /api/me said before the run.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { io, type Socket } from 'socket.io-client';
import { lastCompletedRoundId, listCompletedRounds, openDb, type CompletedRound } from '../src/db.ts';
import type { Me, PracticeClientEvents, PracticeServerEvents, PracticeState } from '../src/protocol.ts';
import { DEMO_CREDENTIALS, DEMO_DB, demoFixtures, guardDemoFile, type DemoCredentials } from './demoFixtures.ts';

type PracticeSocket = Socket<PracticeServerEvents, PracticeClientEvents>;
type Client = {
  n: number;
  id: string;
  alias: string;
  token: string;
  socket: PracticeSocket;
  state?: PracticeState;
  ai?: boolean;
  start?: Me;
  waiters: Set<() => void>;
  codesSeen: Set<string>; // every room code in any state this client received
  linesSeen: Set<string>; // every chat line in any state this client received
};

const args = process.argv.slice(2);
const option = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const ROUND_SECONDS = Number(option('--round-seconds') ?? 5);
const EXISTING_URL = option('--url');
const ROOMS = 50;
const ACK_MS = 15_000;
/** A different fictional line per room and round, so a line seen in the wrong room is easy to spot. */
const chatLine = (room: number, round: 1 | 2) => `Fictional line from room ${room}, round ${round}: exams have been a lot this week.`;

const errors: string[] = [];
const checks: { name: string; ok: boolean; detail: string }[] = [];
const check = (name: string, ok: boolean, detail: string) => checks.push({ name, ok, detail });
const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`;

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as net.AddressInfo;
      probe.close(() => resolve(port));
    });
    probe.on('error', reject);
  });
}

/** Starts the real server (src/index.ts) in its own process, on the demo database with AI off. */
async function startServer(): Promise<{ url: string; child: ChildProcess }> {
  const port = await freePort();
  const serverDir = path.resolve(path.dirname(DEMO_DB), '..');
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], {
    cwd: serverDir,
    env: { ...process.env, PORT: String(port), MINDALLY_DB: DEMO_DB, MINDALLY_DEMO: '1', MINDALLY_AI: '0', ROUND_SECONDS: String(ROUND_SECONDS) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr?.on('data', (chunk: Buffer) => {
    const text = chunk.toString();
    if (!text.includes('ExperimentalWarning') && !text.includes('--trace-warnings')) process.stderr.write(`[server] ${text}`);
  });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${url}/api/health`)).ok) return { url, child };
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  child.kill();
  throw new Error('The server did not start within 10 seconds.');
}

async function getMe(url: string, token: string): Promise<Me> {
  const res = await fetch(`${url}/api/me`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`/api/me answered ${res.status}`);
  return (await res.json()) as Me;
}

async function connect(url: string, user: DemoCredentials['users'][number]): Promise<Client> {
  const socket: PracticeSocket = io(url, { auth: { token: user.token }, transports: ['websocket'], reconnection: false });
  const client: Client = { n: user.number, id: user.id, alias: user.alias, token: user.token, socket, waiters: new Set(), codesSeen: new Set(), linesSeen: new Set() };
  socket.on('practice:settings', (settings) => {
    client.ai = settings.ai;
  });
  socket.on('practice:state', (state) => {
    client.state = state;
    client.codesSeen.add(state.code);
    for (const message of state.messages) client.linesSeen.add(message.text);
    for (const wake of client.waiters) wake();
  });
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });
  return client;
}

/** Waits until the client's latest state matches, or fails after `ms`. */
function waitForState(client: Client, label: string, matches: (state: PracticeState) => boolean, ms: number) {
  return new Promise<void>((resolve, reject) => {
    const done = () => {
      if (client.state && matches(client.state)) {
        clearTimeout(timer);
        client.waiters.delete(done);
        resolve();
      }
    };
    const timer = setTimeout(() => {
      client.waiters.delete(done);
      reject(new Error(`user ${client.n}: timed out waiting for ${label} (last phase: ${client.state?.phase ?? 'none'}, end: ${client.state?.endReason ?? '-'})`));
    }, ms);
    client.waiters.add(done);
    done();
  });
}

async function ack(client: Client, label: string, send: (s: ReturnType<PracticeSocket['timeout']>) => Promise<{ ok: boolean; message?: string }>) {
  const result = await send(client.socket.timeout(ACK_MS));
  if (!result.ok) throw new Error(`user ${client.n}: ${label} refused: ${result.message}`);
}

async function readyBoth(host: Client, guest: Client, phase: 'preview' | 'swap', roundMs: number) {
  await Promise.all([host, guest].map((c) => waitForState(c, phase, (s) => s.phase === phase, roundMs + 20_000)));
  await ack(host, 'ready', (s) => s.emitWithAck('practice:ready'));
  await ack(guest, 'ready', (s) => s.emitWithAck('practice:ready'));
  await Promise.all([host, guest].map((c) => waitForState(c, 'chat', (s) => s.phase === 'chat', 10_000)));
}

async function main() {
  guardDemoFile(DEMO_DB);
  if (!fs.existsSync(DEMO_DB) || !fs.existsSync(DEMO_CREDENTIALS)) throw new Error('No demo database yet. Run: npm run demo:seed');
  const { users } = JSON.parse(fs.readFileSync(DEMO_CREDENTIALS, 'utf8')) as DemoCredentials;
  if (users.length < ROOMS * 2) throw new Error(`Need ${ROOMS * 2} demo users, found ${users.length}.`);
  const fixtures = new Map(demoFixtures().map((f) => [f.id, f]));
  const db = openDb(DEMO_DB); // read-only use here: counting saved rounds
  const baselineId = lastCompletedRoundId(db);

  const runStart = performance.now();
  const server = EXISTING_URL ? { url: EXISTING_URL.replace(/\/$/, ''), child: undefined } : await startServer();
  const health = (await (await fetch(`${server.url}/api/health`)).json()) as { demo?: boolean };
  console.log(`Server: ${server.url} ${EXISTING_URL ? '(already running)' : `(started for this run, ${ROUND_SECONDS}-second rounds)`}, demo mode: ${health.demo === true}`);

  // 1. Who everyone is before the run, through the real API.
  const clients: Client[] = [];
  try {
    const t0 = performance.now();
    const starts = await Promise.all(users.slice(0, ROOMS * 2).map((u) => getMe(server.url, u.token)));
    const connected = await Promise.all(users.slice(0, ROOMS * 2).map((u) => connect(server.url, u)));
    connected.forEach((c, i) => {
      c.start = starts[i];
      clients.push(c);
    });
    await new Promise((resolve) => setTimeout(resolve, 200)); // practice:settings arrives right after connect
    console.log(`Connected ${clients.length} authenticated clients in ${seconds(performance.now() - t0)}.`);
    check('AI is off for every client', clients.every((c) => c.ai === false), `${clients.filter((c) => c.ai === false).length}/100 report ai: false`);
    const clean = clients.every((c) => {
      const f = fixtures.get(c.id)!;
      return c.start!.roundsDone === f.roundsDone && c.start!.points.base === f.pointsBase && c.start!.points.bonus === f.pointsBonus;
    });
    // Not a pass/fail check: a repeat run without a reset is valid, it just starts from later counts.
    console.log(clean
      ? 'Start: clean seeded run (all 100 counts equal the fixtures).'
      : 'Start: NOT a clean seeded run (some users have progress from earlier runs). Checking gains against /api/me before the run. Run "npm run demo:reset" for a clean run.');

    // 2. Round 1 in all 50 rooms at once.
    const pairs = Array.from({ length: ROOMS }, (_, i) => ({ room: i + 1, host: clients[2 * i], guest: clients[2 * i + 1], code: '' }));
    const roundMs = ROUND_SECONDS * 1000;
    const round1Start = performance.now();
    const round1 = await Promise.allSettled(
      pairs.map(async (pair) => {
        const { room, host, guest } = pair;
        await ack(host, 'create', (s) => s.emitWithAck('practice:create', { mode: 'friend', minutes: 5, role: 'listener', agreed: true }));
        pair.code = host.state!.code;
        await ack(guest, 'join', (s) => s.emitWithAck('practice:join', pair.code, true)); // this pair's own code
        await readyBoth(host, guest, 'preview', roundMs);
        const chatAt = performance.now();
        await ack(guest, 'send', (s) => s.emitWithAck('practice:send', chatLine(room, 1))); // guest talks in round 1
        await Promise.all([host, guest].map((c) => waitForState(c, 'swap', (s) => s.phase === 'swap' && s.round === 2, roundMs + 20_000)));
        return performance.now() - chatAt - roundMs; // how late the swap arrived after the timer
      }),
    );
    const afterRound1 = performance.now();
    round1.forEach((r, i) => r.status === 'rejected' && errors.push(`room ${i + 1}, round 1: ${(r.reason as Error).message}`));
    const r1ok = round1.filter((r) => r.status === 'fulfilled').length;
    const r1Records = listCompletedRounds(db, baselineId);
    const mid = await Promise.all(clients.map((c) => getMe(server.url, c.token)));
    check('Round 1: 50 rooms reached the role swap', r1ok === ROOMS, `${r1ok}/${ROOMS} rooms`);
    check('Round 1: 50 new completed-round records', r1Records.length === ROOMS, `${r1Records.length} records`);
    check('Round 1: /api/me shows +1 round for all 100', mid.every((m, i) => m.roundsDone === clients[i].start!.roundsDone + 1), `${mid.filter((m, i) => m.roundsDone === clients[i].start!.roundsDone + 1).length}/100`);
    const lags = round1.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));

    // 3. Swap roles and run round 2 in all rooms at once.
    const round2Start = performance.now();
    const round2 = await Promise.allSettled(
      pairs.map(async ({ room, host, guest }) => {
        if (round1[room - 1].status !== 'fulfilled') throw new Error('skipped: round 1 failed');
        await readyBoth(host, guest, 'swap', roundMs);
        await ack(host, 'send', (s) => s.emitWithAck('practice:send', chatLine(room, 2))); // host talks in round 2
        await Promise.all([host, guest].map((c) => waitForState(c, 'completed end', (s) => s.phase === 'ended' && s.endReason === 'completed', roundMs + 20_000)));
      }),
    );
    const afterRound2 = performance.now();
    round2.forEach((r, i) => r.status === 'rejected' && errors.push(`room ${i + 1}, round 2: ${(r.reason as Error).message}`));
    const r2ok = round2.filter((r) => r.status === 'fulfilled').length;

    // 4. Final checks, from the database and from the real API.
    const records = listCompletedRounds(db, baselineId);
    const bySession = new Map<string, CompletedRound[]>();
    for (const r of records) bySession.set(r.sessionId, [...(bySession.get(r.sessionId) ?? []), r]);
    const sessionsOk = [...bySession.values()].filter((rs) => {
      const [one, two] = rs.sort((x, y) => x.round - y.round);
      return rs.length === 2 && one.round === 1 && two?.round === 2 && one.listenerId === two.talkerId && one.talkerId === two.listenerId;
    }).length;
    const end = await Promise.all(clients.map((c) => getMe(server.url, c.token)));
    const plusTwo = end.filter((m, i) => m.roundsDone === clients[i].start!.roundsDone + 2).length;
    const vsFixture = end.filter((m, i) => m.roundsDone === fixtures.get(clients[i].id)!.roundsDone + 2).length;
    const pointsOk = end.filter((m, i) => m.points.base === clients[i].start!.points.base + 60 && m.points.bonus === clients[i].start!.points.bonus).length;
    check('Round 2: 50 rooms completed both rounds', r2ok === ROOMS, `${r2ok}/${ROOMS} rooms`);
    check('Round 2: 100 new completed-round records in total', records.length === ROOMS * 2, `${records.length} records`);
    check('Each of the 50 sessions has round 1 and round 2 with roles swapped', sessionsOk === ROOMS, `${sessionsOk}/${ROOMS} sessions (${bySession.size} session IDs)`);
    check('Every participant gained exactly 2 rounds (vs /api/me before the run)', plusTwo === 100, `${plusTwo}/100`);
    if (clean) check('Every participant has fixture value + 2 rounds', vsFixture === 100, `${vsFixture}/100`);
    check('Points unchanged in behaviour: base +60 per practice, bonus unchanged', pointsOk === 100, `${pointsOk}/100`);

    // Room isolation: codes, pairings, messages and phase updates stay inside each room.
    const codes = pairs.map((p) => p.code).filter(Boolean);
    check('All 50 active room codes are different', codes.length === ROOMS && new Set(codes).size === ROOMS, `${new Set(codes).size} distinct of ${codes.length} codes`);
    const pairedRight = pairs.filter(({ host, guest, code }) =>
      host.state?.code === code && guest.state?.code === code && host.state?.partner === guest.alias && guest.state?.partner === host.alias).length;
    check('Each guest joined the host it was meant to', pairedRight === ROOMS, `${pairedRight}/${ROOMS} pairs (code and partner alias match on both sides)`);
    const ownUpdatesOnly = pairs.filter(({ host, guest, code }) =>
      [host, guest].every((c) => c.codesSeen.size === 1 && c.codesSeen.has(code))).length;
    check('Phase updates stayed inside their own room', ownUpdatesOnly === ROOMS, `${ownUpdatesOnly}/${ROOMS} rooms: every state either learner received carried only its own room code`);
    const ownLines = (room: number) => new Set([chatLine(room, 1), chatLine(room, 2)]);
    const ownMessagesOnly = pairs.filter(({ room, host, guest }) =>
      [host, guest].every((c) => [...c.linesSeen].every((line) => ownLines(room).has(line)) && c.linesSeen.has(chatLine(room, 1)) && c.linesSeen.has(chatLine(room, 2)))).length;
    check('Messages stayed inside their own room', ownMessagesOnly === ROOMS, `${ownMessagesOnly}/${ROOMS} rooms: both learners saw both of their room's lines and no other room's`);

    // 5. Report.
    const total = performance.now() - runStart;
    console.log('\n=== MindAlly 50-room load check ===');
    for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}: ${c.detail}`);
    console.log(`\nRooms that completed both rounds: ${r2ok}/${ROOMS}`);
    console.log(`Errors: ${errors.length}`);
    for (const e of errors.slice(0, 20)) console.log(`  - ${e}`);
    console.log(`\nTiming (rounds are ${ROUND_SECONDS} s each):`);
    console.log(`  Round 1 phase (create, join, ready, round, swap): ${seconds(afterRound1 - round1Start)}`);
    console.log(`  Round 2 phase (ready, round, end):                 ${seconds(afterRound2 - round2Start)}`);
    if (lags.length) console.log(`  Swap arrived after the timer: median ${seconds(lags.sort((a, b) => a - b)[Math.floor(lags.length / 2)])}, max ${seconds(Math.max(...lags))}`);
    console.log(`  Whole run including server start: ${seconds(total)}`);
    process.exitCode = checks.every((c) => c.ok) && errors.length === 0 ? 0 : 1;
  } finally {
    for (const c of clients) c.socket.disconnect();
    db.close();
    server.child?.kill();
  }
}

main().catch((err: Error) => {
  console.error(err.message);
  process.exitCode = 1;
});
