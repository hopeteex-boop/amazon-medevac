// Amazon Medevac — hand-in program (Node 22+, standard library only).
//
// The game is the static site in game/: plain HTML/CSS/JS, no build step,
// no network, no library. This program copies game/ and screenshots/ to
// the output directory (/output in the grader, MAKEFUN_OUTPUT_DIR
// locally) and writes dossier.json with the vendored make.fun library,
// which is the summary the judge reads.
//
//   node serve.ts                                  play at localhost:8080
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: at most 4 screenshots of 256 KiB, a bounded game
// tree, and a text budget for the dossier itself.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`Amazon Medevac handed in: game/, screenshots/ and dossier.json are in ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written — ${err.message}`);
  console.error('Fix the entry above the cap and run again; the grader keeps its own run output.');
  process.exitCode = 1;
}
