import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { PauseKey } from './pause-key';
import { Steps, type Sentence } from './steps';
import { useScript, type Beat } from './use-script';
import './shared.css';
import './machine-code.css';

// The function, and the bytes of pay::pay in the program that `cargo-rattle prove` made of it (with #[inline(never)] on it) on
// Linux x86-64 with Preview 3, from the first instruction to the ret: objdump of target/prove/bin/pay. A new release can
// change the bytes: take them from a new build.
const CODE = ['fn pay(price: u32,', '       discount: u32) -> u32', '  ensures { result ≤ price }', '{', '  if discount > price { 0 }', '  else { price - discount }', '}'];
const BYTES = '8b ff 8b f6 8b cf 2b ce 3b f7 be 00 00 00 00 40 0f 97 c6 40 84 f6 41 bb 00 00 00 00 49 0f 45 cb 48 8b c1 c3'.split(' ');
const ROWS = [0, 9, 18, 27].map((from) => BYTES.slice(from, from + 9).join(' '));

const STEPS: readonly Sentence[] = [
  'This is what you write, with a promise.',
  'This is what the processor runs.',
  'Rattle proves that the bytes keep that promise.',
  {
    text: 'It holds on Linux x86-64. See what it relies on.',
    node: (
      <>
        It holds on Linux x86-64.{' '}
        <Link to="/proofs/">See what it relies on.</Link>
      </>
    ),
  },
];

// Two seconds each for the first two steps, so that the snake sets out while the eye is still there. From the last step it
// draws back to the first.
type State = { step: number };
const SCRIPT: readonly Beat<State>[] = [
  [1900, () => ({ step: 2 })],
  [2000, () => ({ step: 3 })],
  [4200, () => ({ step: 4 })],
  [4200, () => ({ step: 1 })],
];
const STILL: State = { step: 4 };
const CRAWL = 1800; // the whole way; drawing back is twice as fast. machine-code.css shows "Proved" after the same time.

/** The way as points, one every 4 px or so: asked of the browser once, because that is slow on a long curve. */
function walk(guide: SVGPathElement) {
  const length = guide.getTotalLength();
  const count = Math.ceil(length / 4);
  return Array.from({ length: count + 1 }, (_, i) => guide.getPointAtLength((length * i) / count));
}

/** The line as far as `part` of its way, swaying by `sway` to the sides; its tail stays where it is. */
function crawl(way: DOMPoint[], part: number, sway: number, width: number) {
  const reach = Math.max(1, Math.round((way.length - 1) * part));
  return way.slice(0, reach + 1).map((p, i) => {
    const a = way[Math.max(0, i - 1)];
    const b = way[Math.min(way.length - 1, i + 1)];
    const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    // The waves travel with the body: they depend on the distance behind the head.
    const off = sway * Math.min(1, (i * 4) / (width * 8)) * Math.sin(((reach - i) * 4) / (width * 3));
    return { x: p.x - ((b.y - a.y) / long) * off, y: p.y + ((b.x - a.x) / long) * off };
  });
}

type Line = { d: string; width: number };

/** The snake from the promise down the margin and under the bytes, measured on the page. It never crosses a letter. */
function Snake({ step }: { step: number }) {
  const svg = useRef<SVGSVGElement>(null);
  const path = useRef<SVGPathElement>(null);
  const guide = useRef<SVGPathElement>(null);
  const head = useRef<SVGGElement>(null);
  const [line, setLine] = useState<Line>();
  const shown = useRef(0);

  useEffect(() => {
    const el = svg.current!;
    const box = el.parentElement!;
    const measure = () => {
      const at = box.getBoundingClientRect();
      const rect = (s: string) => {
        const r = document.createRange();
        r.selectNodeContents(box.querySelector(s)!);
        return r.getBoundingClientRect();
      };
      const promise = rect('.promise');
      const bytes = box.querySelector('.bytes')!.getBoundingClientRect();
      const width = Math.max(7, Math.min(12, at.width / 45));
      // Its outer side is the block's edge, so the air is the same left and right.
      const left = width / 2;
      const from = { x: promise.left - at.left + 2 * parseFloat(getComputedStyle(box.querySelector('.code')!).fontSize) * 0.6 - width, y: promise.top - at.top + promise.height / 2 };
      const floor = bytes.bottom - at.top + width * 1.6;
      const turn = Math.min(48, floor - from.y);
      const end = Math.min(at.width - width * 2, bytes.right - at.left);
      setLine({ width, d: `M${from.x} ${from.y}C${left} ${from.y} ${left} ${from.y} ${left} ${from.y + turn}L${left} ${floor - turn}C${left} ${floor} ${left} ${floor} ${left + turn} ${floor}L${end} ${floor}` });
    };
    const size = new ResizeObserver(measure);
    size.observe(box);
    for (const block of box.querySelectorAll('pre')) size.observe(block);
    document.fonts.ready.then(measure);
    return () => size.disconnect();
  }, []);

  useEffect(() => {
    const p = path.current;
    const g = guide.current;
    const h = head.current;
    if (!p || !g || !h || !line) return;
    const way = walk(g);
    const put = (part: number, sway: number) => {
      shown.current = part;
      const points = crawl(way, part, sway, line.width);
      p.setAttribute('d', 'M' + points.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('L'));
      const a = points[points.length - 1];
      const b = points[points.length - 2];
      h.setAttribute('transform', `translate(${a.x} ${a.y}) rotate(${(Math.atan2(a.y - b.y, a.x - b.x) * 180) / Math.PI})`);
      p.style.opacity = h.style.opacity = part > 0.01 ? '1' : '0';
    };
    const goal = step >= 3 ? 1 : 0;
    const from = shown.current;
    if (from === goal || matchMedia('(prefers-reduced-motion: reduce)').matches) return put(goal, 0);
    const time = goal ? CRAWL : CRAWL / 2;
    let frame = 0;
    let start = 0;
    const draw = (now: number) => {
      start ||= now;
      const t = Math.min(1, (now - start) / time);
      // ease in and out; the sway grows and dies with the speed, so that it lies straight at the end
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      put(from + (goal - from) * eased, Math.sin(Math.PI * t) * line.width * 0.6);
      if (t < 1) frame = requestAnimationFrame(draw);
    };
    put(from, 0);
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [step, line]);

  const w = line?.width ?? 0;
  return (
    <svg className="snake" ref={svg}>
      {line && (
        <>
          <path ref={guide} className="guide" d={line.d} />
          <path ref={path} className="body" strokeWidth={w} />
          <g ref={head}>
            <ellipse cx={w * 0.4} rx={w * 1.25} ry={w * 0.95} />
            <circle cx={w * 0.7} cy={-w * 0.36} r={w * 0.18} />
            <circle cx={w * 0.7} cy={w * 0.36} r={w * 0.18} />
          </g>
        </>
      )}
    </svg>
  );
}

export function MachineCode() {
  const { ref, state, stopped, toggle } = useScript(SCRIPT, { step: 1 }, STILL);
  const { step } = state;
  // The still picture (no script, or reduced motion) reads all four sentences at once.
  const [calm, setCalm] = useState(true);
  useEffect(() => setCalm(matchMedia('(prefers-reduced-motion: reduce)').matches), []);
  return (
    <section className="story machine" aria-labelledby="bytes">
      <div className="stage" ref={ref}>
        <PauseKey stopped={stopped} toggle={toggle} />
        <div className="words">
          <h2 id="bytes">A proof reaches the machine code.</h2>
          <p className="say">From the code you write to the bytes that run.</p>
          <Steps say={STEPS} now={calm ? 0 : step} />
          <p className="vh">
            A Rattle function, pay, which promises that its result is at most the price. Below it, the {BYTES.length} bytes of
            that function in the program for the processor. A line joins the promise to the bytes.
          </p>
        </div>
        <div className="floor" aria-hidden="true" onClick={toggle}>
          <div className="work" data-step={step}>
            <pre className="code">
              {CODE.map((row) => (
                <span key={row} className={row.includes('ensures') ? 'promise' : undefined}>
                  {row}
                </span>
              ))}
            </pre>
            <pre className="bytes">
              {ROWS.map((row) => (
                <span key={row}>{row}</span>
              ))}
            </pre>
            <p className="verdict">Proved</p>
            <Snake step={step} />
          </div>
        </div>
      </div>
    </section>
  );
}
