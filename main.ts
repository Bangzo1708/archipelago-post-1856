// Archipelago Post — entrypoint: copy the static game + screenshots into the
// output directory and emit the make.fun dossier describing them.
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

try {
  mkdirSync(out, { recursive: true });
  for (const name of ["game", "screenshots"]) {
    const src = join(here, name);
    if (!existsSync(src)) throw new Error(`missing ${name}/ next to main.ts`);
    cpSync(src, join(out, name), { recursive: true, force: true });
  }
  const shotCount = existsSync(join(here, "screenshots", "1-cover.jpg")) ? 4 : 0;
  if (shotCount === 0) console.warn("warning: cover screenshot missing");
  const dossier = buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(out, "dossier.json"), dossier);
  console.log(`Archipelago Post ready: ${shotCount} screenshots, dossier written to ${join(out, "dossier.json")}`);
} catch (err) {
  if (err instanceof DossierError) console.error(`dossier error: ${err.message}`);
  else console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
}
