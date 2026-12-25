import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Install } from '../components/install';
import { Mark } from '../components/mark';
import { EveryInput } from '../components/sections/every-input';
import { MachineCode } from '../components/sections/machine-code';
import { ReadsLikeRust } from '../components/sections/reads-like-rust';
import { Star } from '../components/star';
import { pageMeta } from '../lib/meta';
import site from '../../generated/site.json';

export const meta = () =>
  pageMeta(
    '/',
    'Rattle programming language: write it like Rust, prove that it works',
    'Rattle is a Rust-like programming language whose compiler checks a proof that a function keeps its promise, for every input. Download it for Linux and Windows.',
  );

export default function Home() {
  // The light rests while the first view is scrolled away.
  const hero = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = hero.current!;
    const seen = new IntersectionObserver(([entry]) => el.toggleAttribute('data-still', !entry.isIntersecting));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return (
    <>
      <div className="hero" ref={hero}>
        <div className="glow" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <Mark />
        <h1 className="headline">
          <span>Write it like Rust.</span> <span>Prove that it works.</span>
        </h1>
        <div className="hero-install">
          <Install />
        </div>
        {/* A phone has no use for an install command. */}
        <div className="hero-phone">
          {site.try !== false && <Link className="button coral" to="/check/" reloadDocument>Try it in your browser</Link>}
          <a className="button" href="https://docs.rattlefoundation.org/">Read the docs</a>
          <p className="install-line">
            <a href={`${site.repo}/releases/tag/${site.tag}`}>{site.release}</a>
            <span>early research, not audited</span>
          </p>
        </div>
      </div>

      {/* Each story is a scene of its own, so that only one is seen at a time; a fine line of the content's width between. */}
      <div className="scene">
        <EveryInput />
      </div>
      <div className="scene">
        <MachineCode />
      </div>
      <div className="scene">
        <ReadsLikeRust />
        {/* The sections' links, gathered in one quiet line. */}
        <p className="section-links">
          <Link to="/examples/">Twelve more examples</Link>
          <Link to="/proofs/">What a proof guarantees</Link>
          <Link to="/rust/">What differs from Rust</Link>
        </p>
      </div>

      <section className="band" aria-labelledby="join">
        <h2 id="join">Come and build it.</h2>
        <p className="lede">Volunteers make Rattle, in the open. A star helps other people find it, and the Discord is where plans are made.</p>
        <div className="row">
          <a className="button primary starry" href={site.repo}>
            <Star />
            Star on GitHub
          </a>
          <a className="button" href={site.chat}>Join the Discord</a>
        </div>
      </section>
    </>
  );
}
