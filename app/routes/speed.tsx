import { readFileSync } from 'node:fs';
import type { Route } from './+types/speed';
import { pageMeta } from '../lib/meta';
import site from '../../generated/site.json';

// The numbers of this page are written by the benchmark's own script; pages/speed.html keeps them as it writes them.
export function loader() {
  const text = readFileSync('pages/speed.html', 'utf8').replace(/\r\n/g, '\n');
  const facts = site as unknown as Record<string, string>;
  return { html: text.slice(text.indexOf('\n\n') + 2).replace(/\{\{(\w+)\}\}/g, (_, k: string) => facts[k]) };
}

export const meta = (_: Route.MetaArgs) =>
  pageMeta(
    '/speed/',
    'How fast is Rattle compared to Rust?',
    'Rattle against Rust on eight programs: how fast the program runs, how long a build and a proof take and how big it is, with the cases where Rattle is slower.',
  );

export default function Speed({ loaderData }: Route.ComponentProps) {
  return <div className="doc wide-doc speed" dangerouslySetInnerHTML={{ __html: loaderData.html }} />;
}
