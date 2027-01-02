import { Doc } from '../components/page';
import { pageMeta } from '../lib/meta';
import site from '../../generated/site.json';

export const meta = () =>
  pageMeta(
    '/proofs/',
    'What does a Rattle proof guarantee?',
    'A proved Rattle program has no undefined behavior and keeps its contract, for any input and any thread schedule, if the trusted parts are correct. What those are.',
  );

export default function Proofs() {
  return (
    <Doc
      title="What does a proof guarantee?"
      lede={<>If the trusted parts below are correct, every run of a proved program has no undefined behavior, for any input and any order of its threads, and it keeps the contract of <code>main</code>. If the contract says that it never panics, it never panics.</>}
    >
      <p>
        A proof reaches the machine code on Linux with an x86-64 processor, for programs without foreign code. It is about the executable
        that <code>cargo-rattle prove</code> writes, not one that <code>cargo-rattle build</code> or <code>run</code> makes from the same source.
      </p>
      <h2>From your code to the processor</h2>
      <div className="scroll" tabIndex={0}>
        <table>
          <thead><tr><th scope="col">Step</th><th scope="col">Is it proved?</th></tr></thead>
          <tbody>
            <tr><td>Your code and its contract, read into the compiler’s own form (MIR)</td><td>No. It is trusted and tested, and it is known to compile some programs wrongly.</td></tr>
            <tr><td>MIR to x86-64 machine code, with optimizations</td><td>Yes.</td></tr>
            <tr><td>Machine code on the processor and Linux</td><td>No. The model of both is tested against real ones.</td></tr>
          </tbody>
        </table>
      </div>
      <p>The proof checker AnTT is trusted too. It is new, and no person has read its kernel line by line.</p>
      <h2>What a proof doesn’t say</h2>
      <ul>
        <li>That the contract says enough. The checker proves what you wrote, so read the contract.</li>
        <li>That the program won’t run out of stack or memory. A proved program can still stop for that reason.</li>
        <li>Anything about speed, or about what somebody can learn from its timing.</li>
        <li>Anything about a program that was built without proofs. There, even safe code can corrupt memory.</li>
      </ul>
      <h2>Known holes</h2>
      <p>
        Rattle 0.1 is early. Nobody has audited it, and it is not ready for anything critical.{' '}
        <a href={`${site.repo}/blob/${site.tag}/rattle/docs/THREAT_MODEL.md`}>The threat model</a> lists what is trusted and known
        holes. It may not list all of them. If you find one, please <a href={`${site.repo}/security/advisories/new`}>report it privately</a>.
      </p>
    </Doc>
  );
}
