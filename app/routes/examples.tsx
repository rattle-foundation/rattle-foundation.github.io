import { Link } from 'react-router';
import { Doc } from '../components/page';
import { pageMeta } from '../lib/meta';
import examples from '../../generated/examples.json';

export const meta = () =>
  pageMeta(
    '/examples/',
    'Rattle by example: twelve programs with a proof',
    'Twelve small Rust-like programs that the Rattle compiler proves correct for every input, from overflow and bounds to binary search, sorting and a parser.',
  );

/** `code` in a sentence becomes a code element. */
const inline = (text: string) => text.split('`').map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part));

export default function Examples() {
  return (
    <Doc
      wide
      title="Rattle by example"
      lede="Twelve small programs, each proved correct by the Rattle compiler for every input. Each page shows what the compiler says when the code is wrong."
    >
      <ol className="tour">
        {examples.map((e) => (
          <li key={e.name}>
            <Link to={`/examples/${e.name}/`} viewTransition>
              <strong>{inline(e.short)}</strong>
              <span>{inline(e.one)}</span>
            </Link>
          </li>
        ))}
      </ol>
      <p className="source">
        Every page begins with the commands that make the program’s package, and then lists its files. With the{' '}
        <Link to="/install/">download</Link> alone, <code>cargo-rattle prove</code> checks it on Linux, and the proof times on these
        pages are from that command. On Windows, <code>cargo-rattle run</code> works, and <code>prove</code> needs the{' '}
        <Link to="/install/#windows">proof kit</Link>. A
        proof says that the code keeps its contract. Each page names what the contract leaves out. Every <code>main</code> that
        prints is marked <code>#[unconfined]</code>, which means that no contract speaks for it.
      </p>
    </Doc>
  );
}
