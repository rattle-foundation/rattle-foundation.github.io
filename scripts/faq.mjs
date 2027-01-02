// The questions of /faq/. The page, its structured data and llms.txt are all made from these.
// An answer is a list of paragraphs, and its first sentence answers the question by itself.
// A link is written [text](address); nothing else is marked up.

export const faq = (site) => [
  {
    id: 'maintained',
    question: 'Is Rattle still maintained?',
    answer: [
      `Yes, by volunteers. Anthropic released Rattle on 17 December 2026 as a research preview that it doesn’t maintain, and [its repository](https://github.com/anthropics/rattle) takes no contributions. The Rattle Foundation, an independent community project, carries the language on in [rattle-foundation/rattle](${site.repo}).`,
      `The current release is [${site.release}](${site.repo}/releases/tag/${site.tag}), from ${site.released}. There are other community forks too.`,
    ],
  },
  {
    id: 'install',
    question: 'How do I install the Rattle language?',
    answer: [
      'With one line, on Linux or Windows. The download holds a finished compiler, so you don’t have to build it from source for hours. [The install page](/install/) has the line for your system, and the ways with Homebrew, Scoop and Docker.',
    ],
  },
  {
    id: 'windows',
    question: 'Does Rattle run on Windows?',
    answer: [
      'Yes, as a preview. Programs build and run on Windows with an x86-64 processor. Proving them needs the proof kit, a separate download of 0.6 GB, and the proof is about the program built for x86-64 Linux. [Install Rattle on Windows](/install/#windows).',
    ],
  },
  {
    id: 'mac',
    question: 'Does Rattle run on a Mac?',
    answer: [
      `Yes, as a preview. A preview of the compiler runs on Apple silicon with macOS 15 or newer: it builds, runs and tests programs. Nothing is proved there: to prove your code, use x86-64 Linux. [Rattle on a Mac](/install/#mac).`,
    ],
  },
  {
    id: 'anthropic',
    question: 'How does this project differ from Anthropic’s Rattle?',
    answer: [
      'It continues the same language, with releases you can download. Anthropic published the source once, for Linux, and takes no changes. This project publishes compilers for Linux and Windows and a preview for the Mac, mends faults, adds libraries and tools, and takes contributions from anyone.',
      'Anthropic neither runs nor endorses it.',
    ],
  },
  {
    id: 'open-rattle',
    question: 'Is the Rattle Foundation the same as Open Rattle?',
    answer: [
      'No. They are two community projects with separate teams, and neither endorses the other. This one started from Open Rattle’s work and thanks everyone in that history. It goes its own way now: the core comes first, which means the compiler, the proof checker and the standard library.',
    ],
  },
  {
    id: 'production',
    question: 'Is Rattle ready for production?',
    answer: [
      `Not for anything critical. Rattle ${site.release} is a stable release for trying Rattle on real projects. Nobody has audited it, and it has known holes. Use it only on code that you trust. [What Rattle 0.1 promises](${site.repo}/blob/${site.tag}/docs/promises.md) says what you can count on, and [what a proof guarantees](/proofs/) how far you can rely on one.`,
    ],
  },
  {
    id: 'rust',
    question: 'What is the difference between Rattle and Rust?',
    answer: [
      'Rattle asks for a proof where Rust checks at run time or trusts you. Ownership, borrowing, traits and generics are much the same. In Rattle you can also write down what a function promises, and the compiler proves it for every input or shows where the proof fails. [Rattle and Rust, side by side](/rust/).',
    ],
  },
  {
    id: 'ai',
    question: 'Can an AI agent write Rattle?',
    answer: [
      `Yes, and the proof is checked the same way, whoever wrote the code. Read the contract yourself, because the checker proves only what it says. The repository has [skills for agents](${site.repo}/tree/main/skills), and an agent can [search the documentation over MCP](https://docs.rattlefoundation.org/docs/agents).`,
    ],
  },
  {
    id: 'free',
    question: 'Is Rattle free?',
    answer: [
      `Yes. Rattle is open source under [Apache 2.0](${site.repo}/blob/main/LICENSE). The Rattle Foundation has no token and sells nothing.`,
    ],
  },
  {
    id: 'r',
    question: 'Is this the Rattle for data mining in R?',
    answer: [
      'No. That Rattle is a graphical tool for the statistics language R, and it only shares the name. This site is about the Rattle programming language, whose files end in .rt.',
    ],
  },
];

const LINK = /\[([^\]]+)\]\(([^)]+)\)/g;

/** The paragraphs with their links taken out, for a reader that wants plain text. */
export const plainAnswer = (answer) => answer.join(' ').replace(LINK, '$1');

/** The paragraphs as Markdown, with full addresses. */
export const markdownAnswer = (answer, url) => answer.join(' ').replaceAll('](/', `](${url}/`);
