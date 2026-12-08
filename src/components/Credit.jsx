import { COPYRIGHT_TEXT, DEVELOPER } from '../config';

/** Copyright line + developer credit. Used in the app footer, the sign-in page and the gate screens. */
export default function Credit({ className = '' }) {
  return (
    <div className={`eg-credit ${className}`.trim()}>
      <div>{COPYRIGHT_TEXT}</div>
      <div>
        Designed and developed by{' '}
        <a href={DEVELOPER.url} target="_blank" rel="noopener noreferrer">{DEVELOPER.name}</a>
        {' '}(<a href={DEVELOPER.url} target="_blank" rel="noopener noreferrer">{DEVELOPER.site}</a>)
      </div>
    </div>
  );
}
