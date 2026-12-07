// SUPER SOCCER BLITZ — the hand-in program (Node 22, standard library only).
//
// It copies this repository's game/ and screenshots/ into the output
// directory (MAKEFUN_OUTPUT_DIR outside the grader, /output inside it)
// and writes /output/dossier.json with buildDossier from the vendored
// make.fun library, so the judge can read the game. Run it twice and the
// bytes must come out identical.
//
// Local check:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Preflight the repository before touching the output directory: a
// missing game/ or game/index.html here means the entry is broken at the
// source, and the dossier walk below would only report it after a
// half-copied output had already been written.
const repoGameDir = join(repoRoot, 'game');
if (!isDir(repoGameDir)) {
  console.error('main.ts: nothing to hand in: game/ is missing or not a directory in this repository');
  process.exit(1);
}
if (!isFile(join(repoGameDir, 'index.html'))) {
  console.error('main.ts: nothing to hand in: game/index.html is missing or not a file in this repository');
  process.exit(1);
}

mkdirSync(outputDir, { recursive: true });
// Clear what a previous run left behind first: cpSync merges, so without
// this a screenshot or game file deleted from the repo would silently
// survive into the new output (and into the dossier built from it).
rmSync(join(outputDir, 'game'), { recursive: true, force: true });
rmSync(join(outputDir, 'screenshots'), { recursive: true, force: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// The caps the gate itself enforces: the dossier text stays under 160 KiB,
// at most 4 screenshots of 256 KiB each, and game/ stays under 993 entries
// and 48 MiB with no path over 1,000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  // buildDossier bails on the first thing it dislikes; list everything it
  // would dislike, then its own message, so a local run shows the full
  // picture before submitting.
  console.error(refusalSummary(outputDir, caps, error));
  process.exitCode = 1;
}

// ---- refusal reporting (my own walk of the same rules buildDossier uses) ----

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function isFile(path: string): boolean {
  try {
    return lstatSync(path).isFile();
  } catch {
    return false;
  }
}

function readDir(path: string, shown: string, problems: string[]) {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    problems.push(`dossier: ${shown} cannot be read`);
    return [];
  }
}

/**
 * Every way buildDossier could refuse `dir` under `caps`, one line each:
 * a cap it is over (`dossier cap:`) or another rule a file breaks
 * (`dossier:`). buildDossier itself stops at the first; this walk keeps
 * going so the report names them all.
 */
function collectRefusals(dir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const pretty = (v: number): string => v.toLocaleString('en-US');

  // game/: walk every entry, count them, add up the bytes, flag long paths.
  const gameDir = join(dir, 'game');
  if (!isDir(gameDir)) {
    problems.push('dossier: game/ is missing or not a directory (it is the static game, index.html at its root)');
  } else {
    const files: { path: string; bytes: number }[] = [];
    const dirs: string[] = [];
    let entries = 0;
    const queue = [''];
    const perTop = new Map<string, number>();
    while (queue.length > 0) {
      const rel = queue.pop()!;
      const shown = rel === '' ? 'game/' : `game/${rel}/`;
      for (const entry of readDir(rel === '' ? gameDir : join(gameDir, rel), shown, problems)) {
        const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
        if (Buffer.byteLength(path) > caps.game_path_max_bytes) {
          problems.push(`dossier cap: game/${path} is a path of ${pretty(Buffer.byteLength(path))} bytes (max ${pretty(caps.game_path_max_bytes)})`);
        }
        entries++;
        const top = path.split('/')[0]!;
        if (rel !== '') perTop.set(top, (perTop.get(top) ?? 0) + 1);
        const stat = lstatSync(join(gameDir, path));
        if (stat.isDirectory()) {
          dirs.push(path);
          queue.push(path);
        } else if (stat.isFile()) {
          files.push({ path, bytes: stat.size });
        } else {
          problems.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
        }
      }
    }
    if (entries > caps.game_max_files) {
      const busiest = [...perTop.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([top, count]) => `game/${top}/ (${pretty(count)})`);
      problems.push(`dossier cap: game/ has ${pretty(entries)} files and directories (max ${pretty(caps.game_max_files)})${busiest.length > 0 ? `; the most in ${busiest.join(', ')}` : ''}`);
    }
    const totalBytes = files.reduce((sum, f) => sum + f.bytes, 0);
    if (totalBytes > caps.game_max_bytes) {
      const largest = [...files]
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 3)
        .map((f) => `game/${f.path} (${pretty(f.bytes)} bytes)`);
      problems.push(`dossier cap: game/'s files come to ${pretty(totalBytes)} bytes (max ${pretty(caps.game_max_bytes)}); the largest: ${largest.join(', ')}`);
    }
    const index = files.find((f) => f.path === 'index.html');
    if (dirs.includes('index.html')) problems.push('dossier: game/index.html is a directory, not the page');
    else if (!index) problems.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) problems.push(`dossier cap: game/index.html is ${pretty(index.bytes)} bytes (max ${pretty(INDEX_HTML_MAX_BYTES)})`);
  }

  // screenshots/: plain PNG/JPEG files, names in order, first one the cover.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds the game screenshots, the first by name the cover)');
  } else {
    const shots = readDir(shotsDir, 'screenshots/', problems)
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) problems.push(`dossier cap: screenshots/ has ${pretty(shots.length)} files (max ${pretty(maxShots)}): ${shots.join(', ')}`);
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const path = join(shotsDir, name);
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) problems.push(`dossier cap: screenshots/${name} is ${pretty(bytes)} bytes (max ${pretty(maxShotBytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
      }
    }
  }
  return problems;
}

/** What main.ts prints on stderr when buildDossier refuses the entry. */
function refusalSummary(dir: string, caps: DossierCaps, error: Error): string {
  let found: string[] = [];
  try {
    found = collectRefusals(dir, caps);
  } catch {
    // A file vanished mid-walk; buildDossier's own words still follow.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${error.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${error.message})`,
  ].join('\n');
}
