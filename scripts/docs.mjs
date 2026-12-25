// The documentation is a site of its own, https://docs.rattlefoundation.org (repository rattle-foundation/docs). It was at
// /docs/ here until 25 December 2026. A page at each old address sends the reader on, without a script.
const SITE = 'https://docs.rattlefoundation.org';

// The addresses that were under /docs/. The pages have the same ones there.
const MOVED = [
  '', 'first-proof', 'guide', 'windows', 'language', 'language/functions', 'language/integers', 'language/let-and-patterns',
  'language/if-and-match', 'language/loops', 'language/structs-and-enums', 'language/traits-and-generics', 'language/closures',
  'language/iterators', 'language/option-and-result', 'language/references', 'language/slices-and-vectors', 'language/strings',
  'language/modules', 'language/unsafe', 'reference', 'by-hand', 'packages', 'libraries', 'web-app', 'package-layout', 'antt',
  'antt/first-proof', 'antt/second-proof', 'antt/primer', 'antt/reading-errors', 'antt/slow-checks', 'antt/editor-setup',
  'what-is-proved', 'threat-model', 'platforms', 'what-accepted-says',
];

export function movedPages() {
  return MOVED.map((old) => {
    const to = old ? `${SITE}/docs/${old}` : `${SITE}/`;
    const here = old ? `docs/${old}` : 'docs';
    return [here, `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>This page has moved</title>
<meta http-equiv="refresh" content="0; url=${to}">
<link rel="canonical" href="${to}">
</head>
<body>
<p>This page has moved to <a href="${to}">${to.replace('https://', '')}</a>.</p>
</body>
</html>
`];
  });
}
