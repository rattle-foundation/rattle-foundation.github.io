import { Link } from 'react-router';
import { Doc } from '../components/page';
import { pageMeta } from '../lib/meta';
import faq from '../../generated/faq.json';
import site from '../../generated/site.json';

export const meta = () => [
  ...pageMeta(
    '/faq/',
    'Is Rattle still maintained? Questions about the Rattle language',
    'Rattle is maintained by volunteers, with downloads for Linux, Windows and Mac. Short answers on the Mac, Rust, AI agents, Anthropic, Open Rattle and production use.',
  ),
  {
    'script:ld+json': {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.plain } })),
    },
  },
];

/** A paragraph whose links are written [text](address). */
function Paragraph({ children }: { children: string }) {
  const parts = children.split(/\[([^\]]+)\]\(([^)]+)\)/);
  return (
    <p>
      {parts.map((part, i) => {
        if (i % 3 === 0) return part;
        if (i % 3 === 2) return null;
        const to = parts[i + 1];
        return to.startsWith('/') ? <Link key={i} to={to}>{part}</Link> : <a key={i} href={to}>{part}</a>;
      })}
    </p>
  );
}

export default function Faq() {
  return (
    <Doc
      title="Questions about Rattle"
      lede={`Rattle is a programming language that proves your code does what you say it does. Volunteers maintain it here, and ${site.release} runs on Linux and Windows, and as a preview on a Mac.`}
    >
      {faq.map((f) => (
        <section key={f.id}>
          <h2 id={f.id}>{f.question}</h2>
          {f.answer.map((p) => <Paragraph key={p}>{p}</Paragraph>)}
        </section>
      ))}
      <h2>Something else?</h2>
      <p>Ask on <a href={site.chat}>Discord</a>, or open <a href={`${site.repo}/issues`}>an issue</a>.</p>
    </Doc>
  );
}
