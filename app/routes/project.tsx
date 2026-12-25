import { Doc } from '../components/page';
import { pageMeta } from '../lib/meta';
import site from '../../generated/site.json';

export const meta = () =>
  pageMeta(
    '/project/',
    'Who maintains Rattle?',
    'Anthropic released Rattle in December 2026 as a research preview that takes no contributions. An independent group of volunteers maintains it here, and anyone can take part.',
  );

export default function Project() {
  return (
    <Doc
      title="Who maintains Rattle?"
      lede="Anthropic created Rattle and published it on 17 December 2026 under Apache 2.0, as a research preview that it doesn’t maintain and that takes no contributions. This project carries the language on. It is run by volunteers, it isn’t affiliated with Anthropic, and anyone can contribute."
    >
      <p>It is not a registered foundation. It owns no money, signs no contracts and employs nobody. There is no token and no coin.</p>
      <h2>Who decides</h2>
      <p>
        A core team, by simple majority and in public, on the pull request or issue. A change to the parts that every proof rests on
        needs a second member’s approval, with one exception for when nobody answers. The rules are in{' '}
        <a href={`${site.repo}/blob/main/GOVERNANCE.md`}>GOVERNANCE.md</a>, the people in{' '}
        <a href={`${site.repo}/blob/main/MAINTAINERS`}>MAINTAINERS</a>.
      </p>
      <h2>What comes first</h2>
      <p>
        The core: a compiler and a proof checker that deserve trust. That means mending the holes that are already written down
        before adding anything new, and then more systems to run on. <a href={`${site.repo}/blob/main/ROADMAP.md`}>The roadmap</a>{' '}
        says for each step how you can tell that it is done.
      </p>
      <h2>Take part</h2>
      <ul>
        <li>Pick a <a href={`${site.repo}/labels/good%20first%20issue`}>good first issue</a>. Each is small and says when it is done.</li>
        <li>Look after an area: <a href={`${site.repo}/issues/192`}>the Mac needs people</a> most.</li>
        <li>Ask or tell us on <a href={site.chat}>Discord</a>.</li>
      </ul>
      <p>People and AI agents are both welcome. Your change is read whole before it is merged.</p>
      <h2>The logo</h2>
      <p>A rattlesnake, coiled and calm, with its rattle up. It warns before anything happens, and so should a compiler.</p>
    </Doc>
  );
}
