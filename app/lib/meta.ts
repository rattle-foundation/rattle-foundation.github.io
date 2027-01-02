import site from '../../generated/site.json';

/** The title, the description and what a link preview shows, the same words for each. */
export function pageMeta(path: string, title: string, description: string) {
  const url = `${site.url}${path}`;
  return [
    { title },
    { name: 'description', content: description },
    path === '/404' ? { name: 'robots', content: 'noindex' } : { tagName: 'link', rel: 'canonical', href: url },
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: 'Rattle' },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:url', content: url },
    { property: 'og:image', content: `${site.url}/social-2.png` },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { property: 'og:image:alt', content: 'Proved. Rattle: write it like Rust, prove that it works.' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ];
}
