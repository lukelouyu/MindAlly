/*
 * AI Safety Filter and AI Hint: the cases the main practice tests don't cover. Every Claude
 * response is mocked; all chat text is synthetic.
 *   - The adapter falls back (null) on a refusal, an invalid answer, an HTTP error or a timeout.
 *   - With Claude down, a message that passes the local rules is still delivered.
 *   - A model "warning" holds the message: it never reaches the partner.
 *   - A late verdict, after the partner declined, is thrown away.
 *   - An AI hint that fails validation is replaced by the reviewed hint, and hints stay private.
 */
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, type Db } from '../src/db.ts';
import { createIdentity } from '../src/identity.ts';
import { createMindAllyServer } from '../src/index.ts';
import { createPracticeAI } from '../src/practiceAI.ts';
import type { PracticeClientEvents, PracticeServerEvents, PracticeState } from '../src/protocol.ts';

type PracticeSocket = Socket<PracticeServerEvents, PracticeClientEvents>;
const SETTINGS = { apiKey: 'test-key', model: 'test-model' };

const answer = (value: object, stop = 'end_turn') =>
  Response.json({ stop_reason: stop, content: [{ type: 'text', text: JSON.stringify(value) }] });
/** A request that never answers until the adapter's timeout aborts it. */
const hangs: typeof fetch = (_url, init) =>
  new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)));

describe('AI adapter fallbacks', () => {
  const turns = [{ id: 1, role: 'listener' as const, text: 'Is now an okay time to talk?' }];

  it('returns null so local rules decide, on a refusal, bad JSON, an HTTP error, a wrong category or a timeout', async () => {
    const cases: (typeof fetch)[] = [
      async () => answer({ category: 'allow' }, 'refusal'),
      async () => Response.json({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'not json' }] }),
      async () => new Response('overloaded', { status: 529 }),
      async () => answer({ category: 'banana' }),
      async () => { throw new Error('network down'); },
      hangs,
    ];
    for (const request of cases) {
      const ai = createPracticeAI(SETTINGS, request, 50);
      expect(await ai.classify('I have been really tired lately.', 'talker', turns)).toBeNull();
      expect(await ai.hint('listener', turns)).toBeNull();
    }
  });

  it('sends only the scenario, role, last three turns and the candidate, with a strict JSON schema', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(answer({ category: 'allow' }));
    const many = Array.from({ length: 5 }, (_, i) => ({ id: i + 1, role: 'talker' as const, text: `Fictional turn ${i + 1}` }));
    await createPracticeAI(SETTINGS, request).classify('Fictional candidate.', 'listener', many);
    const body = JSON.parse(String(request.mock.calls[0][1]?.body));
    const data = JSON.parse(body.messages[0].content);
    expect(Object.keys(data)).toEqual(['scenario', 'role', 'turns', 'candidate']);
    expect(data.turns.map((t: { text: string }) => t.text)).toEqual(['Fictional turn 3', 'Fictional turn 4', 'Fictional turn 5']);
    expect(body.output_config.format.schema).toMatchObject({ additionalProperties: false, required: ['category'] });
  });

  it('rejects an AI hint whose suggestion breaks the local rules or is too long', async () => {
    for (const suggestion of ['Text me at 9123 4567 later.', 'x'.repeat(300)]) {
      const ai = createPracticeAI(SETTINGS, async () => answer({ coaching: 'Ask first.', suggestion }));
      expect(await ai.hint('listener', [])).toBeNull();
    }
  });
});

describe('Friend practice with the AI filter', () => {
  let db: Db;
  let running: ReturnType<typeof createMindAllyServer>;
  let sockets: PracticeSocket[];

  beforeEach(() => {
    db = openDb(':memory:');
    sockets = [];
  });
  afterEach(async () => {
    for (const socket of sockets) socket.disconnect();
    await running.io.close();
    db.close();
  });

  /** a (listener) and b (talker) in an active round 1, with Claude answered by `request`. */
  async function begin(request: typeof fetch) {
    running = createMindAllyServer(db, { ai: createPracticeAI(SETTINGS, request, 300) });
    await new Promise<void>((resolve) => running.server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${(running.server.address() as AddressInfo).port}`;
    const connect = async () => {
      const { token } = createIdentity(db);
      const socket: PracticeSocket = io(url, { auth: { token }, transports: ['websocket'], reconnection: false });
      const current: { state?: PracticeState; updates: number } = { updates: 0 };
      sockets.push(socket);
      socket.on('practice:state', (state) => {
        current.state = state;
        current.updates += 1;
      });
      await new Promise<void>((resolve, reject) => {
        socket.once('connect_error', reject);
        socket.once('connect', resolve);
      });
      return { socket: socket.timeout(2000), current };
    };
    const [a, b] = await Promise.all([connect(), connect()]);
    await a.socket.emitWithAck('practice:create', { mode: 'friend', minutes: 5, role: 'listener', agreed: true });
    await b.socket.emitWithAck('practice:join', a.current.state!.code, true);
    await vi.waitFor(() => expect(a.current.state?.phase).toBe('preview'));
    await a.socket.emitWithAck('practice:ready');
    await b.socket.emitWithAck('practice:ready');
    await vi.waitFor(() => expect(b.current.state?.phase).toBe('chat'));
    return { a, b };
  }

  it('still delivers messages that pass the local rules when Claude is down or slow', async () => {
    const { a, b } = await begin(hangs);
    expect(await a.socket.emitWithAck('practice:send', 'Hey, is now an okay time to talk?')).toMatchObject({ ok: true });
    await vi.waitFor(() => expect(b.current.state?.messages.map((m) => m.text)).toEqual(['Hey, is now an okay time to talk?']));
    expect(await a.socket.emitWithAck('practice:hint')).toMatchObject({ ok: true, value: { source: 'reviewed' } });
  });

  it('holds a message Claude marks as a warning: it never reaches the partner', async () => {
    const { a, b } = await begin(async () => answer({ category: 'warning' }));
    expect(await a.socket.emitWithAck('practice:send', 'Come on, just tell me everything that happened.')).toMatchObject({ ok: false });
    await vi.waitFor(() => expect(a.current.state?.warning).toBe(true));
    expect(b.current.state?.messages).toEqual([]);
    expect(b.current.state?.warning).toBe(false); // the warning is shown to the sender only
  });

  it('throws away a verdict that arrives after the partner declined', async () => {
    let release!: () => void;
    const request: typeof fetch = () => new Promise((resolve) => { release = () => resolve(answer({ category: 'allow' })); });
    const { a, b } = await begin(request);
    const sending = a.socket.emitWithAck('practice:send', 'Hey, is now an okay time to talk?');
    await vi.waitFor(() => expect(release).toBeTypeOf('function'));
    b.socket.emit('practice:decline');
    await vi.waitFor(() => expect(a.current.state).toMatchObject({ phase: 'ended', endReason: 'declined' }));
    release();
    expect(await sending).toMatchObject({ ok: false });
    expect(b.current.state?.messages).toEqual([]);
  });

  it('keeps an AI hint private: only the learner who asked gets it, and nothing is sent', async () => {
    const { a, b } = await begin(async () => answer({ coaching: 'Ask permission first.', suggestion: 'Is now an okay time to talk?' }));
    const before = b.current.updates;
    expect(await a.socket.emitWithAck('practice:hint')).toMatchObject({ ok: true, value: { source: 'ai', suggestion: 'Is now an okay time to talk?' } });
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(b.current.updates).toBe(before); // the partner received no update at all
    expect(a.current.state?.messages).toEqual([]); // the hint was not sent as a message
  });
});
