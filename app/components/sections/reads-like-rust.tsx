import { PauseKey } from './pause-key';
import { Steps } from './steps';
import { typing, useScript, type Beat } from './use-script';
import './shared.css';
import './reads-like-rust.css';

// A volume control, run with Preview 3: without a promise the function runs; with the promise and the
// condition `volume > 100`, louder(100) returns 110 and the release refuses it; with `volume >= 90` it is proved.

const SAY = [
  'A normal function: turn the volume up by 10.',
  'Add one line: a promise, never above 100.',
  'Break the code, and Rattle refuses it.',
  'Put it right, and the promise is proved.',
];
const PROMISE = 'ensures { result ≤ 100 }';
const RIGHT = '>= 90';
const WRONG = '> 100';

interface State {
  step: number; // 1 to 4; 0 is the still picture
  volume: number;
  promise: string | null; // the line as far as it is typed; null before it exists
  condition: string;
  caret: 'none' | 'promise' | 'condition';
  verdict: 'none' | 'refused' | 'proved';
}

const set = (wait: number, change: Partial<State>): Beat<State> => [wait, (s) => ({ ...s, ...change })];
const erase = (text: string): Beat<State>[] => Array.from(text, (_, i) => set(70, { condition: text.slice(0, -i - 1) }));

const start: State = { step: 1, volume: 60, promise: null, condition: RIGHT, caret: 'none', verdict: 'none' };
const still: State = { ...start, step: 0, volume: 100, promise: PROMISE, verdict: 'proved' };

const SCRIPT: Beat<State>[] = [
  set(800, { volume: 70 }),
  set(1300, { step: 2, promise: '', caret: 'promise' }),
  ...typing<State>(PROMISE, 30, (s, promise) => ({ ...s, promise })),
  set(300, { caret: 'none', volume: 100 }),
  set(1800, { step: 3, caret: 'condition' }),
  ...erase(RIGHT),
  ...typing<State>(WRONG, 90, (s, condition) => ({ ...s, condition })),
  set(400, { caret: 'none', volume: 110 }),
  set(400, { verdict: 'refused' }),
  set(1800, { step: 4, verdict: 'none', caret: 'condition' }),
  ...erase(WRONG),
  ...typing<State>(RIGHT, 90, (s, condition) => ({ ...s, condition })),
  set(300, { caret: 'none', volume: 100 }),
  set(400, { verdict: 'proved' }),
  set(2000, start),
];

// The sound: fine upright strokes, the same wave at every volume, only taller. The loudest reach exactly the volume and
// stand still; the others swing, in three sheets that move as a whole (six animations in all, not one for each stroke).
const STROKES = Array.from({ length: 56 }, (_, i) => {
  const wave = Math.abs(Math.sin(i * 0.47) * 0.6 + Math.sin(i * 1.31) * 0.45);
  const reach = Math.min(1, 0.3 + wave * 0.85);
  return { reach, sheet: reach === 1 ? 0 : 1 + (i % 3) };
});
const LINE = 0.72; // where 100 stands, as a share of the wave's half height

function Wave({ volume }: { volume: number }) {
  // The excess over 100 is drawn larger than to scale, so that it is seen.
  const height = (volume <= 100 ? volume / 100 : 1 + (volume - 100) / 30) * LINE;
  return (
    <>
      {[0, 1, 2, 3].map((sheet) => (
        <div className="sheet" key={sheet}>
          {STROKES.map((s, i) => (
            <span key={i} style={s.sheet === sheet ? { transform: `scaleY(${(s.reach * height).toFixed(4)})` } : { visibility: 'hidden' }} />
          ))}
        </div>
      ))}
    </>
  );
}

export function ReadsLikeRust() {
  const { ref, state, stopped, toggle, running } = useScript(SCRIPT, start, still);
  const wrong = state.verdict === 'refused';

  return (
    <section className="story rust" aria-labelledby="rust">
      <h2 id="rust">It reads like Rust.</h2>
      <p className="say">The code you know, plus the promises you want to keep.</p>
      <div className="stage" ref={ref}>
        <PauseKey stopped={stopped} toggle={toggle} />
        <Steps say={SAY} now={state.step} />
        <p className="vh">
          A function louder(volume): if volume &gt;= 90 {'{ 100 }'} else {'{ volume + 10 }'}, with the promise ensures{' '}
          {'{ result ≤ 100 }'}. With the condition volume &gt; 100 it would return 110 at 100, and Rattle refuses it.
        </p>
        <div className="picture" aria-hidden="true" data-still={!running || undefined} onClick={toggle}>
          <code className="source">
            <span>fn louder(volume: u32) -&gt; u32</span>
            {state.promise !== null && (
              <span className="promise">
                {'    '}
                {state.promise}
                {state.caret === 'promise' && <i className="caret" />}
              </span>
            )}
            <span>{'{'}</span>
            <span>
              {'    if volume '}
              <b className={state.condition === WRONG && state.verdict === 'refused' ? 'broken' : undefined}>{state.condition}</b>
              {state.caret === 'condition' && <i className="caret" />}
              {' { 100 }'}
            </span>
            <span>{'    else { volume + 10 }'}</span>
            <span>{'}'}</span>
          </code>
          <div className="meter">
            <div className="sound">
              <div className="all">
                <Wave volume={state.volume} />
              </div>
              <div className="within">
                <div>
                  <Wave volume={state.volume} />
                </div>
              </div>
              <i className="limit" data-on={(state.promise === PROMISE) || undefined}><em>100</em></i>
            </div>
            <p className="reading">
              <span>volume {state.volume}</span>
              <span className={wrong ? 'refused' : 'verdict'}>{state.verdict === 'proved' ? 'Proved' : wrong ? 'the `ensures` does not follow' : ''}</span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
