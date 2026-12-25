import { Link } from 'react-router';
import { pageMeta } from '../lib/meta';
import site from '../../generated/site.json';

export const meta = () => pageMeta('/404', 'Page not found: Rattle', 'This page doesn’t exist.');

export default function NotFound() {
  return (
    <div className="doc">
      <h1>Page not found</h1>
      <p className="lede">
        There is no page at this address. Try <Link to="/">the first page</Link>, <Link to="/install/">the download</Link> or{' '}
        <a href={site.repo}>the repository</a>.
      </p>
    </div>
  );
}
