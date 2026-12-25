import { Fragment, useEffect, useRef, useState } from 'react';

/** A command to copy. The button appears once the script runs; without it the line can still be selected. */
export function Command({ children, className = '' }: { children: string; className?: string }) {
  const [ready, setReady] = useState(false);
  const [said, setSaid] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    setReady(true);
    return () => clearTimeout(timer.current);
  }, []);
  async function copy() {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(children);
      setSaid('Copied');
    } catch {
      setSaid('Select the line to copy it');
    }
    timer.current = setTimeout(() => setSaid(''), 2000);
  }
  return (
    <div className={`command ${className}`}>
      <pre tabIndex={0}>
        {/* A line that has to break does so before the file name. */}
        <code>
          {children.split(/(?=install\.)/).map((part, i) => (
            <Fragment key={i}>
              {i > 0 && <wbr />}
              {part}
            </Fragment>
          ))}
        </code>
      </pre>
      {ready && (
        <button type="button" onClick={copy} data-done={said === 'Copied' || undefined} aria-label={`Copy: ${children}`}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <g className="icon-copy">
              <rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
              <path d="M15.5 5.5v-.2A1.8 1.8 0 0 0 13.7 3.5H6.3a2.8 2.8 0 0 0-2.8 2.8v7.4a1.8 1.8 0 0 0 1.8 1.8h.2" />
            </g>
            <path className="icon-done" d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        </button>
      )}
      <span className="sr-only" role="status">
        {said}
      </span>
    </div>
  );
}
