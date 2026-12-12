import { useEffect, useState } from 'react';
import type { AboutContent } from '../../../server/src/protocol.ts';
import { loadAboutContent } from '../api.ts';
import { TopBar } from '../components.tsx';
import { navigate } from '../router.ts';

/** The About MindAlly guide, loaded from the server, with a retry on failure. */
export function About() {
  const [content, setContent] = useState<AboutContent>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    loadAboutContent()
      .then((page) => { if (active) setContent(page); })
      .catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [attempt]);

  return (
    <div className="screen">
      <div className="view">
        <TopBar title={content?.title ?? 'About'} onBack={() => navigate('home')} />
        <main className="body learning about">
          {error && (
            <div className="err" role="alert">
              <span>{error}</span>
              <button onClick={() => { setError(''); setAttempt((previous) => previous + 1); }}>Try again</button>
            </div>
          )}
          {!error && !content && <p role="status">Loading…</p>}
          {content && (
            <>
              <h1>{content.heading}</h1>
              <p>{content.intro}</p>
              <h2>{content.stepsHeading}</h2>
              <ol className="about-steps">
                {content.steps.map((step, index) => (
                  <li key={index}><strong>{step.title}</strong> {step.description}</li>
                ))}
              </ol>
              <a className="btn primary" href="#/learn">{content.learnLabel}</a>
              <a className="btn" href="#/solo">{content.soloLabel}</a>
              <section className="learning-card" aria-labelledby="about-support">
                <h2 id="about-support">{content.support.heading}</h2>
                <p>{content.support.description}</p>
                <a className="btn" href="#/support">{content.support.label}</a>
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
