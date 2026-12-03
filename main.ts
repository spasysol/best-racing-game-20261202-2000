// main.ts — APEX GP entry builder (make.fun game bounty).
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json via the vendored buildDossier. Standard library only,
// deterministic (sorted traversal, no timestamps, no randomness).
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

function sortedEntries(dir: string): string[] {
  return readdirSync(dir).sort();
}

function copyTree(src: string, dest: string): void {
  mkdirSync(dest, { recursive: true });
  for (const name of sortedEntries(src)) {
    const from = join(src, name);
    const to = join(dest, name);
    const st = statSync(from);
    if (st.isDirectory()) {
      copyTree(from, to);
    } else if (st.isFile()) {
      cpSync(from, to);
    }
  }
}

function main(): void {
  const root = resolve(import.meta.dirname);
  const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');
  const gameDir = join(root, 'game');
  const shotsDir = join(root, 'screenshots');

  if (!existsSync(gameDir)) throw new Error('game/: no such directory');
  if (!existsSync(shotsDir)) throw new Error('screenshots/: no such directory');

  // Start from a clean output directory so stale files never leak in.
  // NOTE: never remove the output directory itself — on the grader it is
  // a mount point owned by root and rmSync on it fails with EACCES (exit 1).
  // Clear only the entries inside it.
  mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(outDir)) {
    rmSync(join(outDir, name), { recursive: true, force: true });
  }
  copyTree(gameDir, join(outDir, 'game'));
  copyTree(shotsDir, join(outDir, 'screenshots'));

  const dossier = buildDossier(outDir, CAPS);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`wrote ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
}

main();
