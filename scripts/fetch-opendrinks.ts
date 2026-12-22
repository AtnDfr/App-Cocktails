/**
 * Import unique d'Opendrinks (https://github.com/alfg/opendrinks, licence MIT) → data/raw/opendrinks.json.
 * Lit un clone local du dépôt (argument), sans rien exécuter dedans : les recettes JSON sont recopiées telles quelles,
 * avec la version (commit) et la licence. Refuse d'écraser sans --force (import unique, CLAUDE.md §2.3).
 * Usage : git clone --depth 1 https://github.com/alfg/opendrinks.git <dossier> ; npx tsx scripts/fetch-opendrinks.ts <dossier>
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, readdirSync, readFileSync } from "node:fs";
import { assertRawAbsent, writeRawOnce } from "./lib/http.ts";

const OUT = "data/raw/opendrinks.json";
const dossier = process.argv.find((a, i) => i >= 2 && !a.startsWith("--"));
if (!dossier) { console.error("Usage : npx tsx scripts/fetch-opendrinks.ts <clone d'opendrinks>"); process.exit(1); }
assertRawAbsent(OUT);
const commit = execFileSync("git", ["-C", dossier, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const rep = `${dossier}/src/recipes`;
const recettes = readdirSync(rep).filter((f) => f.endsWith(".json")).sort().map((f) => ({ fichier: f, ...JSON.parse(readFileSync(`${rep}/${f}`, "utf8")) }));
copyFileSync(`${dossier}/LICENSE`, "data/raw/opendrinks-LICENSE.txt");
writeRawOnce(OUT, { source: "Opendrinks", depot: "https://github.com/alfg/opendrinks", commit, licence: "MIT (voir data/raw/opendrinks-LICENSE.txt)", fetchedAt: new Date().toISOString(), count: recettes.length, recettes });
