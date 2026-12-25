import site from '../../generated/site.json';

const host = site.url.replace(/^https:\/\//, '');

/**
 * The one place that knows the command for each system. The start page and /install/ both read it. A command is in three
 * parts, the middle one being what it is about; `command` is the whole of it, and the only thing that is ever copied.
 */
export const SYSTEMS = (
  [
    { id: 'linux', name: 'Linux', parts: ['curl -fsSL https://', `${host}/install.sh`, ' | sh'] },
    { id: 'windows', name: 'Windows', parts: ['irm https://', `${host}/install.ps1`, ' | iex'] },
    { id: 'macos', name: 'macOS', parts: ['brew install ', 'rattle-foundation/tap/antt', ''] },
  ] as const
).map((s) => ({ ...s, command: s.parts.join('') }));
