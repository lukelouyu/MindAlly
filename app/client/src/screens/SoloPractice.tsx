/*
 * Untimed solo practice: three fictional scenarios, each with two replies to compare.
 * Everything stays on the device.
 */
import { useState } from 'react';
import { TopBar } from '../components.tsx';
import { navigate } from '../router.ts';

const scenarios = [
  {
    title: 'Exam stress',
    context: 'A classmate says they are worried about an exam result.',
    choices: ['Tell them you are sure they did well.', 'Acknowledge the uncertainty and ask how they are feeling.'],
    helpful: 1,
    reflection: 'What could you say that recognises their worry without guessing the result?',
  },
  {
    title: 'Feeling left out',
    context: 'A groupmate tells you they felt excluded when plans were made without them.',
    choices: ['Acknowledge how that felt and let them talk if they want to.', 'Tell them the group probably meant well.'],
    helpful: 0,
    reflection: 'How could you check your understanding before suggesting a solution?',
  },
  {
    title: 'Asking for space',
    context: 'A friend says they are having a hard week and would rather talk later.',
    choices: ['Ask again until they explain what happened.', 'Give them space and let them know you are available.'],
    helpful: 1,
    reflection: 'How could you offer to check in again while leaving the choice with them?',
  },
];

/** Three untimed fictional scenarios to try alone; nothing is sent. */
export function SoloPractice() {
  const [selected, setSelected] = useState<number | null>(null);
  const [choice, setChoice] = useState<number | null>(null);
  const scenario = selected === null ? null : scenarios[selected];

  return (
    <div className="screen">
      <div className="view">
        <TopBar title="Solo practice" onBack={() => navigate('learn')} />
        <main className="body learning">
          <h1>Practise on your own</h1>
          <p>Fictional exercises at your own pace. Content is pending professional review.</p>
          {scenario ? (
            <section className="learning-card">
              <h2>{scenario.title}</h2>
              <p>{scenario.context}</p>
              <h3>How would you respond?</h3>
              {scenario.choices.map((text, index) => (
                <button key={text} className="btn" aria-pressed={choice === index} onClick={() => setChoice(index)}>{text}</button>
              ))}
              <div role="status">
                {choice !== null && <p>{choice === scenario.helpful ? scenario.reflection : 'Try the response that gives your friend more say in what happens next.'}</p>}
              </div>
              <button className="btn" onClick={() => { setSelected(null); setChoice(null); }}>Choose another scenario</button>
            </section>
          ) : scenarios.map(({ title }, index) => (
            <button className="btn" key={title} onClick={() => setSelected(index)}>{title}</button>
          ))}
          <a href="#/support">Find Support</a>
        </main>
      </div>
    </div>
  );
}
