// Records the scripted demo (index.html?demo=1) to video, using headless Microsoft Edge.
//
//   node tools/record.mjs full     -> out/full/  1920x1080 MP4: two phones + narration panel
//   node tools/record.mjs corner   -> out/corner/ phones in the bottom-left corner on a transparent
//                                     background (ProRes 4444 .mov with alpha) + a green-screen MP4
//
// How it works: it talks to Edge over the Chrome DevTools Protocol (CDP) with Node's built-in
// WebSocket, collects screencast frames with their timestamps, then ffmpeg turns those frames
// into a constant 30 fps video and cuts one clip per demo part using marks the page records.
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';

const layout = process.argv[2] === 'corner' ? 'corner' : 'full';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'out', layout);
const work = join(tmpdir(), `mindally-rec-${layout}-${Date.now()}`);
const frames = join(work, 'frames');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = layout === 'corner' ? 9334 : 9333;
const alpha = layout === 'corner';

rmSync(work, { recursive: true, force: true });
mkdirSync(frames, { recursive: true });
mkdirSync(outDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1. Launch headless Edge with a throwaway profile.
const edge = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${join(work, 'profile')}`,
  '--window-size=1920,1080', '--hide-scrollbars', '--mute-audio', '--no-first-run',
  // Keep timers and painting at full speed even though no window is visible.
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
  'about:blank',
], { stdio: 'ignore' });

let target;
for (let i = 0; i < 60 && !target; i++) {
  await sleep(250);
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    target = list.find((t) => t.type === 'page');
  } catch { /* Edge is still starting */ }
}
if (!target) throw new Error('Could not connect to headless Edge');

// 2. Minimal CDP client.
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let nextId = 1;
const pending = new Map();
const listeners = new Map();
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  else if (msg.method && listeners.has(msg.method)) listeners.get(msg.method)(msg.params);
});
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = nextId++;
  pending.set(id, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result)));
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result.value;

// 3. Load the page at exactly 1920x1080.
await send('Page.enable');
await send('Emulation.setFocusEmulationEnabled', { enabled: true });
await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
if (alpha) await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
const loaded = new Promise((r) => listeners.set('Page.loadEventFired', r));
const url = pathToFileURL(join(root, 'index.html')).href + `?demo=1&rec=1${alpha ? '&layout=corner' : ''}`;
await send('Page.navigate', { url });
await loaded;
await sleep(1500); // let fonts and images settle

// 4. Collect screencast frames (each has a timestamp in seconds).
const shots = [];
listeners.set('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  const file = join(frames, `f${String(shots.length).padStart(5, '0')}.${alpha ? 'png' : 'jpg'}`);
  writeFileSync(file, Buffer.from(data, 'base64'));
  shots.push({ file, t: metadata.timestamp });
  send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
await send('Page.startScreencast', alpha ? { format: 'png', everyNthFrame: 1 } : { format: 'jpeg', quality: 95, everyNthFrame: 1 });
await sleep(700);
await evaluate('window.startDemo(); true');
console.log(`Recording ${layout} layout…`);
const started = Date.now();
while (!(await evaluate('window.__done === true'))) {
  if (Date.now() - started > 150000) throw new Error(`Demo did not finish; last frame count ${shots.length}`);
  await sleep(500);
}
await sleep(1200);
await send('Page.stopScreencast');
const marks = await evaluate('window.__marks');
ws.close();
edge.kill();
console.log(`Captured ${shots.length} frames`);

// 5. Build an ffmpeg concat list: each frame lasts until the next one arrives.
const t0 = shots[0].t;
// The page only sends a frame when something changes, so hold the last frame until the end mark.
const lastDur = Math.max(1, marks.end / 1000 - shots.at(-1).t + 0.5);
let list = '';
shots.forEach((s, i) => {
  const dur = i + 1 < shots.length ? shots[i + 1].t - s.t : lastDur;
  list += `file '${s.file.replace(/\\/g, '/')}'\nduration ${dur.toFixed(4)}\n`;
});
list += `file '${shots.at(-1).file.replace(/\\/g, '/')}'\n`;
writeFileSync(join(work, 'list.txt'), list);

// Part boundaries in seconds from the first frame (page marks are epoch milliseconds).
const sec = (name) => marks[name] / 1000 - t0;
const cuts = [
  ['part1-pair-safely', sec('p1') - 0.4, sec('p2')],
  ['part2-roleplay-hints', sec('p2'), sec('p3')],
  ['part3-safety-filter', sec('p3'), sec('p4')],
  ['part4-swap-debrief-step', sec('p4'), sec('p5')],
  ['part5-find-support', sec('p5'), sec('end')],
];
const all = ['all-parts', sec('p1') - 0.4, sec('end')];

const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
const master = join(work, alpha ? 'master.mov' : 'master.mp4');
const input = ['-f', 'concat', '-safe', '0', '-i', join(work, 'list.txt')];

if (!alpha) {
  // Near-lossless master, then cut and encode each clip as standard H.264 MP4.
  ff([...input, '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '12', '-preset', 'fast', master]);
  for (const [name, a, b] of [all, ...cuts]) {
    ff(['-ss', a.toFixed(3), '-to', b.toFixed(3), '-i', master,
      '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
      join(outDir, `MindAlly-${name}.mp4`)]);
  }
} else {
  // ProRes 4444 keeps the transparent background for video editors.
  ff([...input, '-vf', 'fps=30,format=yuva444p10le', '-c:v', 'prores_ks', '-profile:v', '4444', master]);
  for (const [name, a, b] of [all, ...cuts]) {
    ff(['-ss', a.toFixed(3), '-to', b.toFixed(3), '-i', master,
      '-c:v', 'prores_ks', '-profile:v', '4444', '-pix_fmt', 'yuva444p10le',
      join(outDir, `MindAlly-corner-${name}-transparent.mov`)]);
  }
  // Green-screen MP4 for editors without alpha support (use Chroma key on #00B140).
  ff(['-f', 'lavfi', '-i', 'color=c=0x00B140:s=1920x1080:r=30', '-ss', all[1].toFixed(3), '-to', all[2].toFixed(3), '-i', master,
    '-filter_complex', '[0][1]overlay=shortest=1,format=yuv420p', '-c:v', 'libx264', '-crf', '18', '-preset', 'slow',
    '-movflags', '+faststart', join(outDir, 'MindAlly-corner-all-parts-greenscreen.mp4')]);
}

writeFileSync(join(outDir, 'timings.json'), JSON.stringify(
  Object.fromEntries([all, ...cuts].map(([n, a, b]) => [n, { seconds: +(b - a).toFixed(2) }])), null, 2));
console.log(`Done → ${outDir}`);
