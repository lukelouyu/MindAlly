/*
 * Sheets that open from the bottom links on every practice screen. They open over the
 * session (prototype: "During practice Find Support opens as a sheet so the session is not lost").
 */
import { useState } from 'react';
import type { ReportReason } from '../../../../server/src/protocol.ts';
import { Sheet } from '../../components.tsx';
import { getReply, type PracticeSocket } from './shared.tsx';

const REASONS: [ReportReason, string][] = [
  ['unsafe', 'Something unsafe or upsetting was said'],
  ['personal', 'Someone shared or asked for real personal details'],
  ['not_roleplay', 'My partner isn’t taking part in the role-play'],
  ['other', 'Something else, or a bug'],
];

/**
 * The Report sheet: pick a reason, optionally block the partner, and send.
 *
 * @param canBlock Whether there is a partner to block.
 */
export function ReportSheet({ socket, canBlock, onClose }: { socket: PracticeSocket | null; canBlock: boolean; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [status, setStatus] = useState<'choosing' | 'sending' | 'sent'>('choosing');
  const [error, setError] = useState('');
  const [blockState, setBlockState] = useState<'idle' | 'confirm' | 'saving' | 'blocked'>('idle');

  async function block() {
    if (blockState !== 'confirm' || !socket?.connected) {
      setError('You’re offline right now. Try again in a moment.');
      return;
    }
    setError('');
    setBlockState('saving');
    try {
      await getReply(socket.timeout(7000).emitWithAck('practice:block-partner'));
      setBlockState('blocked');
    } catch (err) {
      setError((err as Error).message);
      setBlockState('confirm');
    }
  }


  async function send() {
    if (!reason || status === 'sending' || blockState === 'saving') return;
    if (!socket?.connected) {
      setError('You’re offline right now. Try again in a moment.');
      return;
    }
    setStatus('sending');
    setError('');
    try {
      await getReply(socket.timeout(7000).emitWithAck('practice:report', reason));
      setStatus('sent');
    } catch (err) {
      setError((err as Error).message);
      setStatus('choosing');
    }
  }

  if (status === 'sent') {
    return (
      <Sheet label="Report sent" onClose={onClose}>
        <div className="label" style={{ marginTop: 0 }}>
          Report sent
        </div>
        <p className="sheet-p">
          Thanks. Your report is saved for the MindAlly team to review. Reports aren’t checked in real time, so if you
          need help now, tap Find Support. You can keep practising or Decline at any time.
        </p>
        <button className="btn primary" onClick={onClose}>
          Close
        </button>
      </Sheet>
    );
  }

  return (
    <Sheet label="Report" onClose={onClose}>
      <div className="label" style={{ marginTop: 0 }}>
        Report
      </div>
      <p className="sheet-p">
        What happened? Your report is saved for the MindAlly team to review, with the last 20 messages of this practice
        if there is one. Your partner is not told who reported.
      </p>
      <div role="radiogroup" aria-label="Reason">
        {REASONS.map(([value, text]) => (
          <button
            key={value}
            role="radio"
            aria-checked={reason === value}
            className={`pick ${reason === value ? 'on' : ''}`}
            onClick={() => setReason(value)}
          >
            <span className="radio" />
            {text}
          </button>
        ))}
      </div>
      {canBlock && blockState === 'idle' && (
        <button className="btn" disabled={status === 'sending'} onClick={() => setBlockState('confirm')}>Block this practice partner</button>
      )}
      {blockState === 'confirm' && (
        <>
          <p className="sheet-p">Blocking ends this practice and prevents future pairing with this learner.</p>
          <button className="btn" disabled={status === 'sending'} onClick={() => void block()}>Confirm block</button>
          <button className="btn" onClick={() => setBlockState('idle')}>Keep partner unblocked</button>
        </>
      )}
      {blockState === 'blocked' && <p role="status">Partner blocked. You can still send a report about this practice.</p>}
      <div className="code-err" role="alert">
        {error}
      </div>
      <div className="row2b">
        <button className="btn primary" disabled={!reason || status === 'sending' || blockState === 'saving'} onClick={send}>
          {status === 'sending' ? 'Sending…' : 'Send report'}
        </button>
        <button className="btn" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Sheet>
  );
}

/** Help lines that are free and open 24/7, without leaving the practice. */
export function SupportSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet label="Find Support" onClose={onClose}>
      <div className="label" style={{ marginTop: 0 }}>
        Find Support
      </div>
      <p className="sheet-p">If something real came up, you don’t have to wait until the practice ends.</p>
      <a className="cbig" href="tel:1771">
        Call national mindline 1771 · 24/7
      </a>
      <div className="cpair">
        <a href="https://wa.me/6566691771" target="_blank" rel="noopener noreferrer">
          WhatsApp 6669 1771
        </a>
        <a href="tel:1767">Call SOS 1767</a>
      </div>
      <p className="sheet-p small" style={{ margin: '12px 0' }}>
        In an emergency, call 995. The full list opens in a new tab, so this practice keeps running.
      </p>
      <div className="row2b">
        <a className="btn" href="#/support" target="_blank" rel="noopener noreferrer">
          All support options ↗
        </a>
        <button className="btn primary" onClick={onClose}>
          Close
        </button>
      </div>
    </Sheet>
  );
}
