import { readFileSync } from 'node:fs';
import { Link } from 'react-router';
import type { Route } from './+types/example';
import { pageMeta } from '../lib/meta';

// Runs when the site is built; the page's words are in generated/, written from examples/ by scripts/examples.mjs.
export function loader({ params }: Route.LoaderArgs) {
  if (!/^[a-z]+$/.test(params.name)) throw new Response('Not found', { status: 404 });
  return JSON.parse(readFileSync(`generated/example-${params.name}.json`, 'utf8')) as {
    name: string;
    title: string;
    description: string;
    heading: string;
    html: string;
    position: number;
    total: number;
    before: { name: string; short: string } | null;
    next: { name: string; short: string } | null;
  };
}

export const meta = ({ loaderData }: Route.MetaArgs) =>
  loaderData ? pageMeta(`/examples/${loaderData.name}/`, loaderData.title, loaderData.description) : [];

export default function Example({ loaderData: page }: Route.ComponentProps) {
  return (
    <div className="doc">
      <p className="crumb">
        <Link to="/examples/" viewTransition>Rattle by example</Link>, {page.position} of {page.total}
      </p>
      <header><h1>{page.heading}</h1></header>
      <div dangerouslySetInnerHTML={{ __html: page.html }} />
      <nav className="steps" aria-label="More examples">
        {page.before && (
          <Link to={`/examples/${page.before.name}/`} viewTransition>
            <span>Before</span>
            {page.before.short}
          </Link>
        )}
        {page.next && (
          <Link className="next" to={`/examples/${page.next.name}/`} viewTransition>
            <span>Next</span>
            {page.next.short}
          </Link>
        )}
      </nav>
    </div>
  );
}
