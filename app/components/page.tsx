import type { ReactNode } from 'react';

/** A page of text: its title and first sentence in the middle, then a narrow column. */
export function Doc({ title, lede, children, wide }: { title: string; lede?: ReactNode; children?: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'doc wide-doc' : 'doc'}>
      <header>
        <h1>{title}</h1>
        {lede && <p className="lede">{lede}</p>}
      </header>
      {children}
    </div>
  );
}
