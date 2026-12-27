import { Link, useLocation } from 'react-router';
import { Star } from './star';
import site from '../../generated/site.json';

const DOCS = 'https://docs.rattlefoundation.org/';

function Links({ path }: { path: string }) {
  const current = (to: string) => (path.startsWith(to) ? ('page' as const) : undefined);
  return (
    <>
      <Link to="/install/" viewTransition aria-current={current('/install')}>Install</Link>
      <Link to="/examples/" viewTransition aria-current={current('/examples')}>Examples</Link>
      <a href={DOCS}>Docs</a>
      {/* The check page has a script of its own, which wants a fresh document. */}
      {site.try !== false && <Link to="/check/" reloadDocument aria-current={current('/check')}>Try</Link>}
    </>
  );
}

// GitHub's mark, from its Octicons (MIT).
function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
    </svg>
  );
}

export function Header() {
  const { pathname } = useLocation();
  return (
    <header className="site-header">
      <div className="site-header-row">
        <Link to="/" viewTransition className="logo">
          <picture>
            <source srcSet="/logo-dark.svg" media="(prefers-color-scheme: dark)" />
            <img src="/logo.svg" width="1228" height="330" alt="Rattle, first page" />
          </picture>
        </Link>
        <nav aria-label="Main" className="nav-wide">
          <Links path={pathname} />
        </nav>
        <a className="github starry" href={site.repo} aria-label="Star us on GitHub">
          <GitHubMark />
          <span>Star us</span>
          <Star />
        </a>
        <details className="nav-narrow" key={pathname}>
          <summary>Menu</summary>
          <nav aria-label="Main">
            <Links path={pathname} />
            <a className="in-menu starry" href={site.repo}>
              <GitHubMark />
              Star us on GitHub
            </a>
          </nav>
        </details>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <p>
        An independent project by volunteers. Anthropic created Rattle, and neither runs nor endorses this project. The Rattle
        Foundation has no token.
      </p>
      <ul>
        <li><Link to="/proofs/">What a proof guarantees</Link></li>
        <li><Link to="/rust/">From Rust</Link></li>
        <li><Link to="/speed/">Speed</Link></li>
        <li><Link to="/project/">Project</Link></li>
        <li><Link to="/faq/">Questions</Link></li>
        <li><a href={site.repo}>Star on GitHub</a></li>
        <li><a href={site.chat}>Join the Discord</a></li>
        <li><a href={`${site.repo}/blob/main/LICENSE`}>Apache 2.0</a></li>
        <li><a href={`${site.repo}/security/advisories/new`}>Report a security hole</a></li>
        <li><a href={site.siterepo}>Correct this page</a></li>
      </ul>
    </footer>
  );
}
