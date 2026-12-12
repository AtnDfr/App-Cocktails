/**
 * Migration ponctuelle (2026-12-12) : applique les règles de doses révisées par l'utilisateur
 * (ml/cl exacts ; oz et shots arrondis au plus proche ; traits et cuillères en texte) aux lignes
 * de recette de data/cocktails.xlsx, à partir des sources (scripts/lib/recipes.ts).
 * Les recettes manuelles et les autres colonnes du tableur ne sont pas touchées.
 * Usage : npx tsx scripts/migrations/2026-12-doses.ts [--appliquer]
 */
import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { loadRecipes } from "../lib/recipes.ts";

const appliquer = process.argv.includes("--appliquer");
const dosesTexte: Record<string, string> = JSON.parse(readFileSync("data/traductions/doses-texte.json", "utf8"));
const { recipes, problemes } = loadRecipes();
if (problemes.length) { console.error("Problèmes dans les sources :\n- " + problemes.join("\n- ")); process.exit(1); }
const parId = new Map(recipes.map((r) => [r.id, r]));

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile("data/cocktails.xlsx");
const ws = wb.getWorksheet("Lignes de recette")!;
const h = (ws.getRow(1).values as unknown[]).map((v) => String(v ?? ""));
const [COCKTAIL, QUANTITE, UNITE] = ["cocktail", "quantité", "unité"].map((n) => h.indexOf(n));

const lignesParCocktail = new Map<string, ExcelJS.Row[]>();
ws.eachRow((r, i) => { if (i > 1) { const c = String(r.getCell(COCKTAIL).value); lignesParCocktail.set(c, [...(lignesParCocktail.get(c) ?? []), r]); } });

const changements: string[] = [];
for (const [id, rows] of lignesParCocktail) {
  const r = parId.get(id);
  if (!r) continue; // recette manuelle : inchangée
  if (rows.length !== r.lignes.length) throw new Error(`${id} : ${rows.length} lignes dans le tableur, ${r.lignes.length} dans la source`);
  r.lignes.forEach((l, i) => {
    const row = rows[i];
    const avant = `${row.getCell(QUANTITE).value} ${row.getCell(UNITE).value}`;
    let q: string | number, u: string;
    if (l.dose.kind === "ml") { q = l.dose.ml; u = "ml"; }
    else if (l.dose.kind === "texte") {
      u = "texte";
      q = l.dose.fr ?? (String(row.getCell(UNITE).value) === "texte" ? String(row.getCell(QUANTITE).value ?? "") : dosesTexte[l.dose.raw] ?? l.dose.raw);
    } else throw new Error(`${r.nom} : dose à vérifier « ${l.brut} »`);
    const apres = `${q} ${u}`;
    if (avant !== apres) {
      changements.push(`${r.nom} : « ${l.brut} » ${avant} → ${apres}`);
      if (appliquer) { row.getCell(QUANTITE).value = q; row.getCell(UNITE).value = u; }
    }
  });
}
console.log(`${changements.length} ligne(s) modifiée(s) :\n` + changements.join("\n"));
if (appliquer) { await wb.xlsx.writeFile("data/cocktails.xlsx"); console.log("Tableur mis à jour."); }
else console.log("(simulation : relancer avec --appliquer)");
