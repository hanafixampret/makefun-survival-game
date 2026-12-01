// Emberfall — the entry program (Node 22, standard library only). It hands
// the game in: copies game/ and screenshots/ from beside this file to
// /output (or MAKEFUN_OUTPUT_DIR outside the grader) and writes
// /output/dossier.json with the vendored make.fun library, which the gate
// rebuilds and compares byte for byte. The dossier text cap keeps the judge's
// view small; the screenshot caps keep the cover and its three companions
// inside the gate's limits.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's caps for a game entry: 160 KiB of dossier text, at most 4
// screenshots of 256 KiB, game/ within 993 files and 48 MiB, paths within
// 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`Emberfall: dossier written to ${join(out, 'dossier.json')}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`Emberfall: dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
