import { Doc } from '../components/page';
import { pageMeta } from '../lib/meta';
import site from '../../generated/site.json';

export const meta = () =>
  pageMeta(
    '/check/',
    'Check an AnTT proof in your browser',
    'Check a small AnTT proof here, with nothing to install. The checker runs in your browser and your text is sent nowhere. Try a true claim, a false one and a hole.',
  );

const START = `from Prim.Native.Nat use ℕ, ◌≤◌
from native.Bool use leb
from std.Bool use cond

-- fn larger(a: u32, b: u32) -> u32 { if a <= b { b } else { a } }
larger : ℕ → ℕ → ℕ
larger a b = cond (leb a b) b a

-- For every a and b, the result is at least both.
larger_is : (a b : ℕ) → (a ≤ larger a b) × (b ≤ larger a b)
unfolding larger
larger_is a b = grind
`;

export default function Check() {
  // static/try/try.js drives this page: it is the script that tests/try.mjs tests, unchanged. React only writes the HTML;
  // scripts/finish.mjs takes React's scripts out of this page and puts try.js in, so that it runs while the page is read and
  // nothing typed into the box is overwritten by a late start. Links to this page load it as a document.
  return (
    <Doc
      title="Check a proof in your browser"
      lede="Try AnTT, the proof checker beneath Rattle, right here: it runs on your device, in a tab, with nothing to install. This page checks AnTT proofs. For a whole Rattle program, there is a playground below."
    >
      <div
        className="try"
        id="try"
        data-version={site.try_version}
        data-bytes={site.try_bytes}
        data-wasm-bytes={site.try_wasm_bytes}
        data-wasm-sha={site.try_wasm_sha}
        data-pack-bytes={site.try_pack_bytes}
        data-pack-sha={site.try_pack_sha}
      >
        <ul className="examples" id="examples" aria-label="Examples" />
        <p className="about" id="about" />
        <label htmlFor="source">Your AnTT text</label>
        <textarea id="source" className="editor" rows={14} wrap="off" spellCheck={false} autoCapitalize="off" autoComplete="off" autoCorrect="off" defaultValue={START} />
        <div className="row">
          <button type="button" className="button primary" id="check">Check</button>
          <button type="button" className="button" id="stop" disabled>Stop</button>
          <button type="button" className="button" id="share">Copy a link to this text</button>
        </div>
        <p className="note-share" id="shared" role="status" />
        <progress id="bar" max={1} value={0} hidden aria-label="Loading the checker" />
        <p className="progress" id="progress" role="status">
          The first check loads {site.try_mb} MB from this site, once. Your browser keeps the files, so the next visit loads nothing.
        </p>
        <div className="verdict" id="verdict" hidden>
          <p className="result" id="result" />
          <p id="meaning" />
          <pre className="answer" tabIndex={0}><code id="said" /></pre>
        </div>
        <p className="sr-only" id="announce" role="status" />
        <p className="unsupported" id="unsupported" hidden>
          This browser cannot run the checker. It needs WebAssembly exceptions, which Chrome has had since version 137, Firefox since
          131 and Safari since 18.4. The command line <code>antt</code> does the same work.
        </p>
        <noscript><p className="unsupported">The checker is a script, and scripts are off in this browser.</p></noscript>
      </div>

      <h2>Prove a whole program</h2>
      <p>
        The <a href="https://rattleplayground.dev">Rattle playground</a> proves and runs a Rattle program that you write in the
        browser. It is an independent site by Mabon Gwyn, and it sends your program to its server.
      </p>
      <h2>What runs here</h2>
      <p>
        The checker is the same program as <code>antt check</code> on the command line, compiled to WebAssembly, with its main kernel.
        It is not the proved kernel: for a verdict that you rely on, use the installed checker with the proved kernel. It runs in a
        worker of this tab. Your text is not sent anywhere, and nothing is loaded before you press Check. Then the browser fetches
        about {site.try_mb} MB from this site and from no other, checks the size and the SHA-256 of each file, and keeps them until
        the checker changes.
      </p>
      <p>
        A link that you copy holds your text after the <code>#</code>. A browser never sends that part to a server, so the text
        travels only in the link, to whoever you give it to.
      </p>
      <p>
        This checker was built from <a href={`${site.repo}/commit/${site.try_commit}`}>commit <code>{site.try_commit}</code></a> of the
        Rattle repository. It is not the commit of {site.release}, so the <code>antt</code> that you install may differ from it.
      </p>
      <p>
        This checks AnTT, the language that Rattle’s contracts and proofs are written in. It does not compile Rattle or prove a
        Rattle function. That needs the Rattle compiler, which does not run in a browser.
      </p>
      <p>The standard library comes with the results of an earlier check, and the checker takes them on trust, as the command line does with its cache. What you write is checked in full.</p>
      <h2>What no answer means</h2>
      <p>
        Only “Accepted” says that the text is right. The checker has limits: a step limit, a stack of 1,100 KiB and about 1 GiB of
        memory. A text that meets one ends in “No verdict”, with the checker’s own words, and the next check starts clean. A limit
        that is met is never read as a yes.
      </p>
      <p>Press Stop to end a check that runs too long. It throws the run away and decides nothing.</p>
    </Doc>
  );
}
