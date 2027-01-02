import { Command } from '../components/command';
import { Doc } from '../components/page';
import { pageMeta } from '../lib/meta';
import { SYSTEMS } from '../lib/systems';
import site from '../../generated/site.json';

export const meta = () =>
  pageMeta(
    '/install/',
    'Install the Rattle programming language on Linux, Windows and Mac',
    'Install the Rattle compiler on Linux or Windows with one line, or a preview on a Mac. Also with Homebrew, Scoop or Docker, or by hand. No administrator rights needed.',
  );

const [linux, windows, mac] = SYSTEMS;
const download = `${site.repo}/releases/download/${site.tag}`;

const FIELDS: [string, React.ReactNode][] = [
  ['schema', <>The version of this layout. Today it is <code>1</code>.</>],
  ['releases', 'All releases, newest first.'],
  ['version', <>The version of the release, as in the <code>VERSION</code> file of each package, for example <code>{site.tag.slice(1)}</code>.</>],
  ['tag', <>The Git tag of the release, <code>v</code> and then the version.</>],
  ['date', <>The day of the release, as <code>YYYY-MM-DD</code>.</>],
  ['preview', <><code>true</code> while the release is a preview.</>],
  ['page', 'The address of the release page on GitHub.'],
  ['artifacts', `The files of the release, five in ${site.release}.`],
  ['product', <><code>rattle</code> or <code>antt</code>.</>],
  ['os', <><code>linux</code>, <code>windows</code> or <code>macos</code>.</>],
  ['arch', <><code>x86_64</code>, or <code>aarch64</code> for Apple silicon.</>],
  ['url', 'Where to download the file.'],
  ['file', 'The file name. It does not change from release to release, only the tag does.'],
  ['archive', <><code>tar.xz</code>, <code>tar.gz</code> or <code>zip</code>. Read a <code>.tar.xz</code> with a library, not with <code>tar</code>, which may be missing.</>],
  ['bytes', 'The size of the file.'],
  ['unpacked_bytes', 'The size of everything in it, once unpacked.'],
  ['sha256', 'The SHA-256 of the file, 64 lower-case hex digits.'],
  ['sha512', 'The SHA-512 of the file, 128 lower-case hex digits.'],
  ['folder', 'The one folder at the top of the archive.'],
  ['bin', <>The programs in it, each with its path below <code>folder</code>, for example <code>"cargo-rattle": "cargo-rattle"</code>.</>],
  ['can_prove', <><code>true</code> if the package holds the proof kit. Only the Linux package of Rattle does.</>],
  ['needs', <>What the machine needs: <code>avx2</code> for the processor, <code>macos&gt;=15</code> for the compiler on a Mac and <code>macos&gt;=11</code> for AnTT there, <code>python&gt;=3.11</code> for <code>cargo-rattle</code>. The list is empty if nothing is needed.</>],
];

export default function Install() {
  return (
    <Doc
      title="Install Rattle"
      lede="Run one line. It downloads the current release, checks it, and puts it in your home folder. It needs no administrator rights, and it sends nothing anywhere."
    >
      <p className="small center">
        Rattle {site.release} is early, nobody has audited it, and it has known holes. Use it only on code that you trust.{' '}
        <a href={`${site.repo}/blob/${site.tag}/docs/promises.md`}>What Rattle 0.1 promises</a>
      </p>

      <h2 id="linux">Linux</h2>
      <Command>{linux.command}</Command>
      <p>
        For x86-64 processors with AVX2. You need Python 3.11 or newer, {site.linux_disk} of free disk and no Rust. The download is{' '}
        {site.linux_size}.
      </p>
      <details>
        <summary>What the script does, and what a bare system needs</summary>
        <p>
          The script downloads Rattle from GitHub, checks its sha256, unpacks it into <code>~/.rattle</code>, and adds one line to
          your shell’s startup file. It needs no root. <a href="/install.sh">Read it first</a>.
        </p>
        <p>
          It stops if either checksum of the download is wrong, before it unpacks anything, and says which startup file it changed.
          Run it again to update: the old version stays, and the script says how to go back.
        </p>
        <p>
          A bare container, such as <code>ubuntu:24.04</code>, has neither <code>curl</code> nor <code>python3</code>: run{' '}
          <code>apt-get update && apt-get install -y curl ca-certificates python3</code> first. Ubuntu 22.04 has Python 3.10: run{' '}
          <code>sudo apt install python3.11</code> first. The script finds it, leaves your <code>python3</code> as it is, and starts{' '}
          <code>cargo-rattle</code> with 3.11.
        </p>
        <p>
          It also uses <code>tar</code>, <code>xz</code> (or Python’s <code>lzma</code>), <code>sha256sum</code> (or{' '}
          <code>shasum</code> or <code>openssl</code>), <code>grep</code>, <code>uname</code> and the usual file tools (<code>cat</code>,{' '}
          <code>chmod</code>, <code>ln</code>, <code>ls</code>, <code>mkdir</code>, <code>mv</code>, <code>readlink</code>,{' '}
          <code>rm</code>, <code>rmdir</code>). If one is missing, it names it and installs nothing.
        </p>
        <p>
          You don’t need a big machine. The first program that <code>cargo-rattle new</code> writes builds in 0.2 seconds, and proves
          in about 7 seconds with 4 GB of memory, 15 with 2 GB and 24 with 1 GB, for the whole of <code>cargo-rattle prove</code>,
          measured with preview 2 on four threads of a cloud server. The listings on this site show only its proof step, which is
          shorter. Larger programs need more memory. The 32 GB that you may have read about are for building the compiler from
          source, which you don’t do here.
        </p>
      </details>
      <p>Then make your first program:</p>
      <pre tabIndex={0}>
        <code>{'. ~/.rattle/env\ncargo-rattle new hello\ncd hello\ncargo-rattle run\ncargo-rattle prove'}</code>
      </pre>
      <p>
        The first line lets this terminal find Rattle; new ones do by themselves. <code>run</code> starts the program and proves
        nothing, <code>prove</code> proves what its contract says. <a href={`${site.repo}/blob/${site.tag}/rattle/docs/FIRST-PROOF.md`}>Your first proof</a> of
        your own takes about fifteen minutes from here. After it, <a href="https://proofsallthewaydown.com/">Proofs All the Way Down</a>{' '}
        by Justin Leitgeb is an independent book with exercises and solutions.
      </p>
      <p>Or with <a href="https://brew.sh">Homebrew</a>, which brings a Python of its own:</p>
      <Command>brew install rattle-foundation/tap/rattle</Command>

      <h2 id="windows">Windows</h2>
      <Command>{windows.command}</Command>
      <p>
        In PowerShell 5.1 or 7, on x86-64. You need Python 3.11 or newer. The download is {site.windows_size}. Windows support is a preview.
        Programs compile and run there. To prove them, add the proof kit, a separate download of 0.6 GB, 3.3 GB unpacked. It proves the
        program for x86-64 Linux, not the <code>.exe</code>. This line installs Rattle with the kit:
      </p>
      <pre className="wrap" tabIndex={0}>
        <code>{`& ([scriptblock]::Create((irm ${site.url}/install.ps1))) -Prove`}</code>
      </pre>
      <details>
        <summary>WSL, Scoop, and the warning from Windows</summary>
        <p>
          The script downloads Rattle from GitHub, checks its sha256, unpacks it into <code>%USERPROFILE%\.rattle</code>, and adds
          that folder to your user PATH. It needs no administrator. <a href="/install.ps1">Read it first</a>.
        </p>
        <p>
          In WSL, take the Linux package: a contributor builds programs and the compiler itself there. The install script and a
          proof haven’t been tried in WSL yet.
        </p>
        <p>The programs carry no publisher certificate, so Windows may warn you when you start one. Choose “More info”, then “Run anyway”.</p>
        <p>Or with <a href="https://scoop.sh">Scoop</a>. If your Python is from Scoop too, the install prints one more line to run:</p>
        <pre tabIndex={0}>
          <code>{'scoop bucket add rattle https://github.com/rattle-foundation/scoop-bucket\nscoop install rattle'}</code>
        </pre>
      </details>

      <h2 id="docker">Docker</h2>
      <p>With this alias in a Linux shell, <code>cargo-rattle</code> runs in a container, on the folder you are in:</p>
      <pre className="wrap" tabIndex={0}>
        <code>{`alias cargo-rattle='docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/work" ghcr.io/rattle-foundation/rattle cargo-rattle'`}</code>
      </pre>
      <p>
        Then the commands are the same as everywhere. The image is for x86-64 with AVX2. The download is about 730 MB, and it takes
        4.4 GB on disk, most of it for proofs. <code>ghcr.io/rattle-foundation/rattle:light</code> is about 140 MB: it builds and
        runs programs but can’t prove them. <a href="https://github.com/rattle-foundation/containers">The page of the images</a> lists
        all tags and shows how to use one in GitHub Actions.
      </p>

      <h2 id="vs-code">VS Code</h2>
      <p>
        The extension <a href="https://marketplace.visualstudio.com/items?itemName=RattleFoundation.rattle">Rattle and AnTT</a>{' '}
        colors your code and shows errors and open proof goals at their lines.
      </p>
      <Command>code --install-extension RattleFoundation.rattle</Command>
      <p>
        It uses the <code>cargo-rattle</code> on your machine, so install Rattle first. Open only folders that you trust, because the
        extension runs Rattle’s tools on what is in them.
      </p>

      <h2 id="mac">Mac</h2>
      <p>
        A preview of the compiler runs on Apple silicon with macOS 15 or newer, with Python 3.11 or newer. <code>cargo rattle new</code>,{' '}
        <code>add</code>, <code>check</code>, <code>watch</code>, <code>build</code>, <code>run</code> and <code>test</code> work. Nothing
        is proved on a Mac: <code>cargo rattle prove</code> refuses there. To prove your code, use x86-64 Linux, for example in a VM. That
        proof is about the program built for Linux.
      </p>
      <p>
        The same line as on Linux installs it: <code>{`curl -fsSL ${site.url}/install.sh | sh`}</code>. You can also{' '}
        <a href={`${download}/rattle-aarch64-macos.tar.gz`}>download the package</a>. It is not signed by Apple and not notarized.{' '}
        <code>test --release</code>, <code>contracts</code>, <code>try</code>, <code>fuzz</code> and building a library on its own don’t
        work there yet. Read <a href={`${site.repo}/blob/${site.tag}/rattle/docs/macos.md`}>Rattle on macOS</a>.
      </p>
      <p>
        The proof checker AnTT comes on its own, for Apple silicon and macOS 11 or newer. It was tested with macOS 15. With{' '}
        <a href="https://brew.sh">Homebrew</a>:
      </p>
      <Command>{mac.command}</Command>
      <details>
        <summary>Or by hand</summary>
        <pre tabIndex={0}>
          <code>{`curl -LO ${download}/antt-aarch64-macos.tar.gz\ntar xzf antt-aarch64-macos.tar.gz\n./antt-aarch64-macos/antt --version`}</code>
        </pre>
        <p>
          The programs carry no publisher certificate, so macOS may refuse a copy that a browser downloaded. The README in the package says
          what to do then.
        </p>
      </details>

      <h2 id="by-hand">By hand</h2>
      <p>If you would rather not run a script, this is all it does.</p>
      <details>
        <summary>Linux and Windows, step by step</summary>
        <p>
          On Linux, <code>tar</code> needs <code>xz-utils</code> to read the archive (<code>sudo apt install xz-utils</code> on Ubuntu
          and Debian):
        </p>
        <pre tabIndex={0}>
          <code>{`curl -LO ${download}/${site.linux_file}\ntar xf ${site.linux_file}\nexport PATH="$PWD/rattle-x86_64-linux:$PATH"\ncargo-rattle new hello\ncd hello\ncargo-rattle run`}</code>
        </pre>
        <p>On Windows, in PowerShell:</p>
        <pre tabIndex={0}>
          <code>{`curl.exe -LO ${download}/${site.windows_file}\nExpand-Archive ${site.windows_file} -DestinationPath .\ncd rattle-x86_64-windows\n.\\build.cmd hello.rt hello.exe\n.\\hello.exe`}</code>
        </pre>
        <p>
          Each release has a file <a href={`${download}/SHA256SUMS`}>SHA256SUMS</a>. Put it beside the archive and run this in that
          folder:
        </p>
        <pre tabIndex={0}>
          <code>sha256sum --check --ignore-missing SHA256SUMS</code>
        </pre>
        <p>
          On Windows, in PowerShell. It prints <code>True</code> if the file is the published one:
        </p>
        <pre tabIndex={0}>
          <code>{`$sum = (Select-String '${site.windows_file}$' SHA256SUMS).Line.Split(' ')[0]\n(Get-FileHash ${site.windows_file}).Hash -eq $sum`}</code>
        </pre>
        <p>
          GitHub signs an attestation over this release’s tag, commit and uploaded files. It is not a publisher certificate, so Windows
          and macOS may still warn. To check it, sign in to <a href="https://cli.github.com">GitHub’s command line tool</a> and run:
        </p>
        <pre className="wrap" tabIndex={0}>
          <code>{`gh release verify ${site.tag} -R rattle-foundation/rattle\ngh release verify-asset ${site.tag} FILE -R rattle-foundation/rattle`}</code>
        </pre>
        <p>
          Put the name of the file you downloaded in place of <code>FILE</code>. The install scripts don’t check the attestation. The
          checksums show that you have the file that was published, not who made it. The script compares the
          same checksum with a second copy that this site keeps, <a href="/release.json">release.json</a>, so that one changed file
          isn’t enough to fool it.
        </p>
      </details>

      <h2 id="options">Options</h2>
      <p>These are for the two scripts. On Linux, give them after <code>sh -s --</code>:</p>
      <pre className="wrap" tabIndex={0}>
        <code>{`curl -fsSL ${site.url}/install.sh | sh -s -- --version ${site.tag}\ncurl -fsSL ${site.url}/install.sh | sh -s -- --uninstall`}</code>
      </pre>
      <p>
        <code>--no-modify-path</code> leaves your startup files alone, and <code>--help</code> lists the rest. On Windows the same
        options are <code>-Version</code>, <code>-Uninstall</code>, <code>-NoModifyPath</code> and <code>-Help</code>, and{' '}
        <code>-Prove</code> adds the proof kit:
      </p>
      <pre className="wrap" tabIndex={0}>
        <code>{`& ([scriptblock]::Create((irm ${site.url}/install.ps1))) -Uninstall`}</code>
      </pre>

      <h2 id="for-tools">For tools</h2>
      <p>
        An installer or an IDE can read <a href="/releases.json">releases.json</a> instead of asking GitHub. It lists every release,
        newest first, with the facts about each of its files, so that a tool can download, check and unpack them without a second
        request.
      </p>
      <details>
        <summary>The fields of releases.json</summary>
        <div className="scroll" tabIndex={0}>
          <table>
            <thead>
              <tr><th scope="col">Field</th><th scope="col">What it holds</th></tr>
            </thead>
            <tbody>
              {FIELDS.map(([name, what]) => (
                <tr key={name}><td><code>{name}</code></td><td>{what}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Fields are only ever added, so ignore the ones you do not know. A field that is there for one file is there for all of
          them. The file <a href={`${site.repo}/blob/${site.tag}/rattle/docs/package-layout.md`}>package-layout.md</a> describes what
          is inside the archives and what will not change.
        </p>
      </details>
    </Doc>
  );
}
