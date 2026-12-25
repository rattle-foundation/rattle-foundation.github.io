import { Links, Meta, Outlet, Scripts, ScrollRestoration, isRouteErrorResponse, useLocation } from 'react-router';
import type { Route } from './+types/root';
import { Footer, Header } from './components/chrome';
import site from '../generated/site.json';
import './app.css';

export const links: Route.LinksFunction = () => [
  { rel: 'preload', href: '/fonts/title.woff2', as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' },
  { rel: 'preload', href: '/fonts/text.woff2', as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' },
  { rel: 'icon', href: '/favicon.ico', sizes: '32x32' },
  { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
  { rel: 'icon', href: '/icon-192.png', sizes: '192x192', type: 'image/png' },
  { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
  { rel: 'manifest', href: '/site.webmanifest' },
];

// The name that Google shows above a result is read from this.
const NAME = { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Rattle', alternateName: 'Rattle programming language', url: `${site.url}/` };

export function Layout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#f4f1e9" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#201e1c" media="(prefers-color-scheme: dark)" />
        <Meta />
        <Links />
        {pathname === '/' && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(NAME) }} />}
      </head>
      <body data-home={pathname === '/' || undefined}>
        <a className="skip" href="#main">Skip to content</a>
        <Header />
        <main id="main" tabIndex={-1}>{children}</main>
        <Footer />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <div className="doc">
      <h1>{missing ? 'Page not found' : 'This page didn’t load'}</h1>
      <p className="lede">
        {missing ? 'There is no page at this address. ' : 'Load it again. '}
        Or go to <a href="/">the first page</a>.
      </p>
    </div>
  );
}
