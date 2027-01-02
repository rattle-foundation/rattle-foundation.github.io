import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import site from '../../generated/site.json';
import { detect } from '../lib/detect';
import { SYSTEMS } from '../lib/systems';
import { osMarks } from './os-marks';

type Id = (typeof SYSTEMS)[number]['id'];

// Run before the first paint of a freshly loaded page, so that the right command is there at once. No choice is kept from
// one load to the next; a key that an earlier version wrote is removed.
const CHOOSE = `(function(){try{localStorage.removeItem('rattle-system')}catch(e){}var d=(${detect.toString()})();if(d==='phone')document.documentElement.dataset.device=d;else document.getElementById('install').dataset.os=d})()`;

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The big snake above answers a copy with one shake of its rattle. */
function shake() {
  if (still()) return;
  const turn = (deg: number) => ({ transform: `rotate(${deg}deg)` });
  document.querySelector('.mark-rattle')?.animate([turn(0), turn(-7), turn(6), turn(-4), turn(2), turn(0)], { duration: 420, easing: 'ease-out' });
}

const Mark = ({ id }: { id: Id }) => (
  <svg className="os" data-system={id} viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
    <path d={osMarks[id]} />
  </svg>
);

/**
 * The install command as one object: the system's mark, which opens a small menu, the command, and the button that copies
 * it. A click anywhere on the command copies too. Without a script the Linux command stands there, with a link to the others.
 */
export function Install() {
  const pill = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [os, setOs] = useState<Id>('linux');
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState('');

  useEffect(() => {
    const device = detect();
    if (device === 'phone') document.documentElement.dataset.device = device;
    else {
      setOs(device);
      pill.current!.parentElement!.dataset.os = device;
    }
    setReady(true);
    return () => clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (!open) return;
    menu.current!.querySelector<HTMLElement>('[aria-checked="true"]')!.focus();
    const away = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !opener.current?.contains(e.target as Node)) setOpen(false);
    };
    addEventListener('pointerdown', away);
    return () => removeEventListener('pointerdown', away);
  }, [open]);

  function pick(id: Id) {
    setOpen(false);
    setSaid('');
    opener.current!.focus();
    // The pill goes from the old command's width to the new one's. Nothing around it moves: its height stays.
    const el = pill.current!;
    const from = el.getBoundingClientRect().width;
    el.parentElement!.dataset.os = id;
    const to = el.getBoundingClientRect().width;
    if (!still() && from !== to) el.animate({ width: [`${from}px`, `${to}px`] }, { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    setOs(id);
  }

  async function copy() {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(SYSTEMS.find((s) => s.id === os)!.command);
      setSaid('Copied');
      shake();
    } catch {
      setSaid('Select the line to copy it');
    }
    timer.current = setTimeout(() => setSaid(''), 1800);
  }

  function keys(e: React.KeyboardEvent) {
    const items = [...menu.current!.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      items[(to + items.length) % items.length].focus();
    } else if (e.key === 'Escape') {
      setOpen(false);
      opener.current!.focus();
    } else if (e.key === 'Tab') setOpen(false);
  }

  return (
    <div className="install" id="install" data-os="linux" suppressHydrationWarning>
      <div className="pill" ref={pill} data-said={said ? '' : undefined}>
        <button
          ref={opener}
          type="button"
          className="system"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`System: ${SYSTEMS.find((s) => s.id === os)!.name}. Change`}
          onClick={() => setOpen((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setOpen(true);
            }
          }}
        >
          <span className="os-stack">
            {SYSTEMS.map((s) => (
              <Mark key={s.id} id={s.id} />
            ))}
          </span>
          <svg className="chevron" viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m3 4.5 3 3 3-3" />
          </svg>
        </button>
        {open && (
          <div className="system-menu" role="menu" aria-label="Your system" ref={menu} onKeyDown={keys}>
            {SYSTEMS.map((s) => (
              <button key={s.id} type="button" role="menuitemradio" aria-checked={s.id === os} tabIndex={-1} onClick={() => pick(s.id)}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                  <path d={osMarks[s.id]} />
                </svg>
                {s.name}
              </button>
            ))}
          </div>
        )}
        {/* The click is a second way to the copy button beside it, which the keyboard and screen readers use. */}
        <div
          className="command-cell"
          onClick={() => {
            if (ready && !getSelection()?.toString()) copy();
          }}
        >
          {SYSTEMS.map((s) => (
            <code key={s.id} data-system={s.id}>
              <span className="dim">{s.parts[0]}</span>
              <wbr />
              {/* In a narrow window the command breaks before the file's name, not inside it. */}
              {s.parts[1].slice(0, s.parts[1].lastIndexOf('/'))}
              <wbr />
              {s.parts[1].slice(s.parts[1].lastIndexOf('/'))}
              <span className="dim">{s.parts[2]}</span>
            </code>
          ))}
          <span className="said" aria-hidden="true">
            {said}
          </span>
        </div>
        <button type="button" className="copy" onClick={copy} data-done={said === 'Copied' || undefined} aria-label="Copy the command">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <g className="icon-copy">
              <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
              <path d="M15.5 5.5v-.2A1.8 1.8 0 0 0 13.7 3.5H6.3a2.8 2.8 0 0 0-2.8 2.8v7.4a1.8 1.8 0 0 0 1.8 1.8h.2" />
            </g>
            <path className="icon-done" d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        </button>
        <span className="sr-only" role="status">
          {said}
        </span>
      </div>
      <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: CHOOSE }} />
      <p className="install-line">
        <a href={`${site.repo}/releases/tag/${site.tag}`}>{site.release}</a>
        <span>early, not audited</span>
        <span data-only="windows">
          <Link to="/install/#windows">proofs need a kit</Link>
        </span>
        <span data-only="macos">
          <Link to="/install/#mac">the Mac compiler is a preview, without proofs</Link>
        </span>
        <span className="no-script">
          <Link to="/install/">Windows and Mac</Link>
        </span>
      </p>
    </div>
  );
}
