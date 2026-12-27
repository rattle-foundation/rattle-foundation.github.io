import { index, route, type RouteConfig } from '@react-router/dev/routes';
import site from '../generated/site.json';

export default [
  index('routes/home.tsx'),
  route('install', 'routes/install.tsx'),
  route('examples', 'routes/examples.tsx'),
  route('examples/:name', 'routes/example.tsx'),
  ...(site.try === false ? [] : [route('check', 'routes/check.tsx')]),
  route('proofs', 'routes/proofs.tsx'),
  route('rust', 'routes/rust.tsx'),
  route('project', 'routes/project.tsx'),
  route('faq', 'routes/faq.tsx'),
  route('speed', 'routes/speed.tsx'),
  route('404', 'routes/not-found.tsx'),
  route('*', 'routes/not-found.tsx', { id: 'missing' }),
] satisfies RouteConfig;
