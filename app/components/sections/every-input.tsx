import { PauseKey } from './pause-key';
import { Steps } from './steps';
import { typing, useScript, type Beat } from './use-script';
import './shared.css';
import './every-input.css';

// The receipt. price - discount with 10 and 15 gives 4,294,967,291 where nothing checks it (Rattle with --unchecked, and Rust in a
// release build). Preview 3 refuses that line and proves the mended one.

const SAY = [
  'A discount of $20 works.',
  'A bigger discount can wrap around: you pay four billion.',
  'Rattle refuses it, so you fix the line.',
  "Now it's proved for every price and every discount.",
];
const BILLS = [
  { price: '$100', discount: '$20', pay: '$80' },
  { price: '$10', discount: '$15', pay: '$4,294,967,291' },
  { price: '$10', discount: '$15', pay: '$0' },
];
const BROKEN = 'price - discount';
// Shortened from what Preview 3 says when it refuses the line.
const REFUSAL = '"`-` stays in range" does not follow';
const MENDED = 'if discount > price { 0 }\nelse { price - discount }';
const LINES = 6; // of a receipt, before its verdict

interface State {
  step: number; // 1 to 4; 0 is the still picture
  bill: number;
  printed: number; // lines of the receipt so far
  typed: number; // characters of the amount so far
  refused: boolean;
  message: boolean; // what Rattle says is on the page
  typing: string | null; // the new line as far as it is written
  caret: boolean;
}

const set = (wait: number, change: Partial<State>): Beat<State> => [wait, (s) => ({ ...s, ...change })];
// The paper is out within a fifth of a second and the amount is there a moment later: the sentence of a step and the number it
// speaks of come together.
const print = (bill: number): Beat<State>[] => [
  ...Array.from({ length: LINES - 1 }, (_, i) => set(35, { printed: i + 1 })),
  ...Array.from(BILLS[bill].pay, (_, i) => set(i ? 8 : 50, { printed: LINES, typed: i + 1 })),
];

const start: State = { step: 1, bill: 0, printed: 0, typed: 0, refused: false, message: false, typing: null, caret: false };
const still: State = { ...start, step: 0, bill: 2, printed: LINES + 1, typed: 2, typing: MENDED };

const SCRIPT: Beat<State>[] = [
  ...print(0),
  set(2000, { step: 2, bill: 1, printed: 0, typed: 0 }),
  ...print(1),
  set(300, { refused: true }),
  // The wrong number goes; the old line is struck out, Rattle says why, and a hand writes the new one.
  set(2400, { step: 3, typed: 0 }),
  set(300, { message: true }),
  set(600, { typing: '', caret: true }),
  ...typing<State>(MENDED, 28, (s, line) => ({ ...s, typing: line })),
  set(300, { caret: false }),
  set(1600, { step: 4, bill: 2, printed: 0, refused: false, message: false }),
  ...print(2),
  set(500, { printed: LINES + 1 }),
  set(2400, start),
];

export function EveryInput() {
  const { ref, state, stopped, toggle } = useScript(SCRIPT, start, still);
  const bill = BILLS[state.bill];
  const huge = state.bill === 1;
  const receipt = [
    <div className="tp" key="top" />,
    <div className="tp" key="price"><span>Price</span><span>{bill.price}</span></div>,
    <div className="tp" key="discount"><span>Discount</span><span>{bill.discount}</span></div>,
    <div className="tp tp-rule" key="rule" />,
    <div className="tp tp-label" key="label"><span>You pay</span></div>,
    <div className={huge ? 'tp tp-amount tp-huge' : 'tp tp-amount'} key="amount">
      <b>{Array.from(bill.pay, (c, i) => <i key={i} data-on={i < state.typed || undefined}>{c}</i>)}</b>
    </div>,
    <div className="tp tp-verdict" key="verdict">Proved</div>,
  ];

  return (
    <section className="story every" aria-labelledby="inputs">
      <div className="stage" ref={ref}>
        <PauseKey stopped={stopped} toggle={toggle} />
        <div className="words">
          <h2 id="inputs">For every input.</h2>
          <p className="say">One forgotten case, and somebody pays four billion. Rattle finds it before you ship.</p>
          <Steps say={SAY} now={state.step} />
          <p className="vh">
            A receipt printer and a line of code. With price $10 and discount $15 the line price - discount gives
            4,294,967,291 dollars where nothing checks it, as in a Rust release build. Rattle refuses it: {REFUSAL}. The mended
            line is: if discount &gt; price {'{ 0 }'} else {'{ price - discount }'}, and you pay $0.
          </p>
        </div>
        <div className="picture" aria-hidden="true" onClick={toggle}>
          <div className="printer">
            <div className="feed">{receipt.slice(0, state.printed)}</div>
            <i className="slot" />
          </div>
          <code className="source">
            {(state.typing === null || state.step === 3) && (
              <span className={state.step === 3 ? 'old struck' : state.refused ? 'old' : undefined}>{BROKEN}</span>
            )}
            {state.message && <span className="refusal">{REFUSAL}</span>}
            {state.typing !== null && (
              <span className="new">
                {state.typing}
                {state.caret && <i className="caret" />}
              </span>
            )}
          </code>
        </div>
      </div>
    </section>
  );
}
