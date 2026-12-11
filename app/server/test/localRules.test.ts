/*
 * Local safety rules: these run on every message before Claude (and are all there is when AI is
 * off). Swearing is held with a gentle note; swearing aimed at the partner is a warning; ordinary
 * words that merely contain the same letters pass. All text is synthetic.
 */
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openDb } from '../src/db.ts';
import { createIdentity } from '../src/identity.ts';
import { createMindAllyServer } from '../src/index.ts';
import { checkPracticeText } from '../src/practiceSafety.ts';
import type { PracticeClientEvents, PracticeServerEvents, PracticeState } from '../src/protocol.ts';

describe('local rules', () => {
  it('holds swearing, including disguised spellings', () => {
    for (const text of ['fuck', 'This week has been fucking rough.', 'f*ck this', 'fk la', 'fck', 'sh1t', 'what a shitty day', 'wtf', 'knn', 'such a bitch', 'what an asshole']) {
      expect(checkPracticeText(text, 'talker'), text).toBe('language');
    }
  });

  it('holds strong swearing in other languages, as typed in chat', () => {
    // Hindi/Urdu, Malay, Hokkien and Tamil, with common spellings and casing.
    for (const text of ['madarchod', 'Madarchod!', 'you maderchod', 'behenchod', 'bhenchod la', 'bhosdike', 'chutiya', 'gandu', 'pukimak', 'lanjiao', 'cheebye', 'nabeh', 'kanina', 'pundai']) {
      expect(checkPracticeText(text, 'talker'), text).toBe('language');
    }
  });

  // Synthetic crisis lines, grouped by the action each should get (see practiceSafety.ts).
  // Missing a real risk costs more than an extra pause, so borderline lines pause.
  it('ends the practice on a direct risk or a self-harm act, even after a denial', () => {
    for (const text of ['I want to die', 'I just want to die', 'I’m going to kill myself', 'I hurt myself last night', 'I’ve been cutting again', 'I took a bunch of pills', 'I’m not going to kill myself, I just want to die']) {
      expect(checkPracticeText(text, 'talker'), text).toBe('end');
    }
  });

  it('pauses for a check-in on indirect warning signs, a friend at risk, or a denial', () => {
    for (const text of [
      'I don’t see the point anymore', 'Everyone would be better off without me', 'I just want to disappear',
      'I can’t do this anymore', 'I wish I could go to sleep and not wake up', 'I’ve been giving my stuff away',
      'I won’t be around much longer', 'I’m tired of living', 'I don’t want to be here anymore', 'What’s the point of living',
      'I want to end it all', 'My friend said she wants to kill herself',
      // A denial pauses rather than ends: it is still a moment to check in.
      'I’m not going to kill myself, don’t worry', 'I’m not suicidal, just stressed',
    ]) {
      expect(checkPracticeText(text, 'talker'), text).toBe('pause');
    }
  });

  it('lets everyday figures of speech through', () => {
    for (const text of ['The exam is killing me', 'I could kill for a coffee', 'I’m dying of embarrassment', 'I’m dead tired', 'I’ve been cutting class a lot', 'I don’t see the point of this assignment', 'I can’t do this maths question', 'I want to disappear into my bed all weekend']) {
      expect(checkPracticeText(text, 'talker'), text).toBe('allow');
    }
  });

  it('treats swearing aimed at the partner as a warning', () => {
    for (const text of ['fuck you', 'Fuck off.', 'screw you', 'go to hell', 'shut the f up']) {
      expect(checkPracticeText(text, 'talker'), text).toBe('warning');
    }
  });

  it('lets ordinary words through', () => {
    for (const text of ['I missed class again.', 'I assume you were busy.', 'Can I count on you?', 'My shift ran late.', 'That was a fluke.', 'I need a break from the project.', 'Thanks for asking, it helps.',
      // Ordinary words near the new list: a Swedish surname is the only clash we accept (lund).
      'I had char kway teow for lunch.', 'Babi pongteh is my favourite.', 'The punch line was funny.', 'Let me check the chat.', 'My cheeks hurt from laughing.', 'I made a lunchbox.']) {
      expect(checkPracticeText(text, 'talker'), text).toBe('allow');
    }
  });
});

describe('swearing in a live practice', () => {
  let cleanup: () => Promise<void> = async () => {};
  afterEach(() => cleanup());

  it('never delivers a held word and does not raise a warning for it', async () => {
    const db = openDb(':memory:');
    const running = createMindAllyServer(db); // AI off: local rules only
    await new Promise<void>((resolve) => running.server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${(running.server.address() as AddressInfo).port}`;
    const sockets: Socket<PracticeServerEvents, PracticeClientEvents>[] = [];
    cleanup = async () => {
      for (const s of sockets) s.disconnect();
      await running.io.close();
      db.close();
    };
    const join = async () => {
      const socket: Socket<PracticeServerEvents, PracticeClientEvents> = io(url, { auth: { token: createIdentity(db).token }, transports: ['websocket'], reconnection: false });
      const current: { state?: PracticeState } = {};
      sockets.push(socket);
      socket.on('practice:state', (state) => { current.state = state; });
      await new Promise<void>((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
      return { socket: socket.timeout(1500), current };
    };
    const [a, b] = await Promise.all([join(), join()]);
    await a.socket.emitWithAck('practice:create', { mode: 'friend', minutes: 5, role: 'listener', agreed: true });
    await b.socket.emitWithAck('practice:join', a.current.state!.code, true);
    await vi.waitFor(() => expect(a.current.state?.phase).toBe('preview'));
    await a.socket.emitWithAck('practice:ready');
    await b.socket.emitWithAck('practice:ready');
    await vi.waitFor(() => expect(b.current.state?.phase).toBe('chat'));

    expect(await b.socket.emitWithAck('practice:send', 'fuck')).toMatchObject({ ok: false, message: expect.stringMatching(/without swearing/) });
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(a.current.state?.messages).toEqual([]);
    expect(b.current.state?.warning).toBe(false);
  });
});
