import { coil, rattle, transform } from './mark-paths';
import { spine } from './mark-spine';

/*
 * The snake uncoils from the tail to the head, once. It starts when the page has loaded and the browser has a moment, so that
 * starting up React does not stall it, and it never jumps ahead after a late frame. A canvas shows the kit's own outline through the union of round discs that walk along the
 * body's centre line, each as wide as the body is there: the front is always round, and no neighbouring turn shows early.
 * At the end the canvas is gone and the untouched SVG stands there. Without a script or with reduced motion none of this
 * happens. Pages reached by a link inside the site do not run it, and a second load of this tab does not either.
 */
function uncoil(spine: number[]) {
  const box = document.querySelector('.mark') as HTMLElement;
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || sessionStorage.getItem('rattle-uncoiled')) return;
    sessionStorage.setItem('rattle-uncoiled', '1');
  } catch {
    // no storage: it plays on each load
  }
  const canvas = box.querySelector('canvas')!;
  const svg = box.querySelector('svg')!;
  const size = Math.round(box.getBoundingClientRect().width * devicePixelRatio);
  const mask = document.createElement('canvas');
  canvas.width = canvas.height = mask.width = mask.height = size;
  const g = canvas.getContext('2d');
  const m = mask.getContext('2d');
  if (!g || !m || !size) return;
  box.dataset.uncoil = 'run';

  const paths = svg.querySelectorAll('path'); // three segments from the tip down, then the body
  const t = (svg.querySelector('g')!.getAttribute('transform')!.match(/-?[\d.]+/g) || []).map(Number);
  const matrix = new DOMMatrix().scale(size / 1000).translate(t[0], t[1]).scale(t[2]).translate(t[3], t[4]);
  const shape = (d: string) => {
    const path = new Path2D();
    path.addPath(new Path2D(d), matrix);
    return path;
  };
  const shapes = Array.from(paths, (p) => shape(p.getAttribute('d')!));
  // The body's outline and its two eyes apart: the front must not pass over holes, so the eyes open once the head is there.
  const whole = paths[3].getAttribute('d')!;
  const cut = whole.indexOf('Z') + 1;
  const outline = shape(whole.slice(0, cut));
  const eyes = shape(whole.slice(cut));

  // how far along the line each point is
  const at = [0];
  for (let i = 3; i < spine.length; i += 3) at.push(at[at.length - 1] + Math.hypot(spine[i] - spine[i - 3], spine[i + 1] - spine[i - 2]));
  const length = at[at.length - 1];
  m.scale(size / 1000, size / 1000);
  let done = 0;
  let segment = 0;
  function disc(s: number) {
    while (segment < at.length - 2 && at[segment + 1] < s) segment++;
    const k = Math.min(1, (s - at[segment]) / (at[segment + 1] - at[segment] || 1));
    const i = segment * 3;
    const mix = (n: number) => spine[i + n] + (spine[i + 3 + n] - spine[i + n]) * k;
    m!.beginPath();
    m!.arc(mix(0), mix(1), mix(2), 0, 7);
    m!.fill();
  }

  const LENGTH = 1250;
  const RATTLE = 180; // the rattle shows first, then the body grows out of its tail
  let last = 0;
  let passed = 0;
  function frame(now: number) {
    passed += last ? Math.min(now - last, 34) : 0;
    last = now;
    const p = Math.max(0, Math.min(1, (passed - RATTLE / 2) / (LENGTH - RATTLE / 2)));
    const to = (1 - (1 - p) ** 2.6) * length;
    g!.globalCompositeOperation = 'source-over';
    g!.clearRect(0, 0, size, size);
    if (p > 0) {
      for (let s = done; s < to; s += 6) disc(s);
      disc(to);
      done = to;
      g!.fillStyle = '#d87758';
      g!.fill(outline);
      g!.globalCompositeOperation = 'destination-in';
      g!.drawImage(mask, 0, 0);
      g!.globalCompositeOperation = 'destination-out';
      g!.globalAlpha = Math.max(0, Math.min(1, (passed - LENGTH + 180) / 140));
      g!.fill(eyes);
      g!.globalAlpha = 1;
      g!.globalCompositeOperation = 'source-over';
    }
    g!.fillStyle = '#d87758';
    for (let i = 0; i < 3; i++) {
      g!.globalAlpha = Math.max(0, Math.min(1, (passed - i * 45) / 90));
      g!.fill(shapes[i], 'evenodd');
    }
    g!.globalAlpha = 1;
    if (p < 1) requestAnimationFrame(frame);
    else box.dataset.uncoil = 'done';
  }
  const go = () => requestAnimationFrame(frame);
  const soon = () => ('requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 500 }) : setTimeout(go, 100));
  if (document.readyState === 'complete') soon();
  else addEventListener('load', soon, { once: true });
}

const PLAY = `(${uncoil.toString()})(${JSON.stringify(spine)})`;

/** The brand kit's symbol, exactly: its four paths, its transform, its viewBox. Nothing is drawn over it at rest. */
export function Mark() {
  return (
    <div className="mark" aria-hidden="true" suppressHydrationWarning>
      <svg viewBox="0 0 1000 1000">
        <g fill="#d87758" transform={transform}>
          <g className="mark-rattle">
            {rattle.map((d) => (
              <path key={d} fillRule="evenodd" d={d} />
            ))}
          </g>
          <path fillRule="evenodd" d={coil} />
        </g>
      </svg>
      <canvas suppressHydrationWarning />
      <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: PLAY }} />
    </div>
  );
}
