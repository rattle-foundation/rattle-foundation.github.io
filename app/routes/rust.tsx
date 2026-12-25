import { Link } from 'react-router';
import { Doc } from '../components/page';
import { pageMeta } from '../lib/meta';
import site from '../../generated/site.json';

export const meta = () =>
  pageMeta(
    '/rust/',
    'Rattle and Rust: what is the same, what is different',
    'Rattle has Rust’s ownership, borrowing, traits and generics. It asks for a proof where Rust checks at run time, and types aren’t dropped unless you say so.',
  );

export default function Rust() {
  const at = `${site.repo}/blob/${site.tag}`;
  return (
    <Doc
      title="Rattle and Rust"
      lede={<>If you know Rust, you can read Rattle. Where Rust checks something while the program runs, or trusts you in an <code>unsafe</code> block, Rattle asks for a proof.</>}
    >
      <p>
        Values have one owner and are lent with <code>&amp;</code> and <code>&amp;mut</code>, and there are structs, enums, pattern
        matching, generics, traits, closures and <code>async</code>.
      </p>
      <h2>What is different</h2>
      <div className="scroll" tabIndex={0}>
        <table>
          <thead><tr><th scope="col">You write</th><th scope="col">Rust</th><th scope="col">Rattle</th></tr></thead>
          <tbody>
            <tr><td><code>a + b</code></td><td>panics on overflow in a debug build, wraps in a release build</td><td>you prove that it can’t overflow</td></tr>
            <tr><td><code>v[i]</code></td><td>panics if <code>i</code> is out of bounds</td><td>you prove that <code>i</code> is in bounds</td></tr>
            <tr><td><code>n as u8</code></td><td>keeps the low 8 bits</td><td>you prove that the number fits</td></tr>
            <tr><td><code>unsafe {'{ … }'}</code></td><td>you promise that it is right</td><td>you prove that it is right</td></tr>
            <tr><td><code>struct S {'{ … }'}</code></td><td>is dropped at the end of its scope</td><td>has to be used up, unless it has <code>#[derive(Drop)]</code></td></tr>
            <tr><td><code>println!(…)</code></td><td>works anywhere</td><td>needs <code>#[unconfined]</code> on the function</td></tr>
          </tbody>
        </table>
      </div>
      <p>
        Many of these proofs are found for you by a tactic, as in <Link to="/examples/larger/">the larger of two numbers</Link>.
        Code with raw pointers needs a proof by hand, which is much more work.
      </p>
      <h2>Can I use my Rust code?</h2>
      <p>
        Often, as a start. Rattle has a dialect for ordinary Rust: a <code>.rs</code> file needs no contracts, and overflow and a bad
        index panic as you are used to. Rattle then proves that the code is safe. It can still panic or give a wrong answer, until
        you add contracts. The language and its standard library are incomplete, and{' '}
        <a href={`${at}/rattle/tests/dialect/README.md`}>the dialect’s page</a> says where it isn’t Rust.
      </p>
      <h2>Read more</h2>
      <ul>
        <li><a href={`${at}/rattle/docs/GUIDE.md`}>The guide</a>, for people who know Rust</li>
        <li><a href={`${site.repo}/tree/${site.tag}/rattle/docs/language`}>The language reference</a>, construct by construct</li>
        <li><a href="https://proofsallthewaydown.com/">Proofs All the Way Down</a> by Justin Leitgeb, an independent book with exercises and solutions</li>
        <li><Link to="/speed/">How fast Rattle is</Link>, next to Rust: build time, run time, size and proof time</li>
        <li><a href={`${at}/antt/docs/first-proof.md`}>Your first proof in AnTT</a>, the language of the proofs</li>
      </ul>
    </Doc>
  );
}
