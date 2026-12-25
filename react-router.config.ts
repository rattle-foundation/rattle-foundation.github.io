import type { Config } from '@react-router/dev/config';
import { readFileSync } from 'node:fs';

// No server at run time: every page is written to a file when the site is built.
export default {
  ssr: false,
  prerender() {
    const { routes } = JSON.parse(readFileSync('generated/site.json', 'utf8')) as { routes: string[] };
    return routes;
  },
} satisfies Config;
