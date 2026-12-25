import './steps.css';

/** A sentence; one that holds more than words (a link) is given with its plain text, which keeps its room in bold. */
export type Sentence = string | { text: string; node: React.ReactNode };

/** The sentences of a story, one for each step. `now` is the running one; 0 means a still picture, all equally clear. */
export function Steps({ say, now }: { say: readonly Sentence[]; now: number }) {
  return (
    <ol className="tells">
      {say.map((sentence, i) => {
        const { text, node } = typeof sentence === 'string' ? { text: sentence, node: sentence } : sentence;
        return (
          <li key={text} data-text={text} aria-current={now === i + 1 ? 'step' : undefined} data-pale={(now > 0 && now !== i + 1) || undefined}>
            <span>{node}</span>
          </li>
        );
      })}
    </ol>
  );
}
