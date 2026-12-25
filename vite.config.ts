import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// static/ holds what is served as it is: fonts, icons, the install scripts and the files of /check/.
export default defineConfig({
  publicDir: 'static',
  plugins: [tailwindcss(), reactRouter()],
  build: { assetsInlineLimit: 0 },
});
