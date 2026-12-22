/**
 * Migration ponctuelle (2026-12-22) : ajoute au tableur data/cocktails.xlsx les recettes Opendrinks
 * retenues (data/selection-opendrinks.json), avec leurs lignes et les nouveaux ingrédients, à partir
 * des sources (scripts/lib/recipes.ts), des traductions et de l'harmonisation. N'efface ni ne modifie rien
 * d'autre (le tableur fait foi et contient des corrections à la main) ; refuse si une recette existe déjà.
 * Usage : npx tsx scripts/migrations/2026-12-opendrinks.ts [--appliquer]
 */
import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { allIngredients, categorieOf, loadHarmonisation, loadRecipes } from "../lib/recipes.ts";

const appliquer = process.argv.includes("--appliquer");
const readJson = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const h = loadHarmonisation();
const { recipes, problemes } = loadRecipes();
if (problemes.length) { console.error("Problèmes :\n- " + problemes.join("\n- ")); process.exit(1); }
const od = recipes.filter((r) => r.source === "Opendrinks");
const trad = readJson("data/traductions/opendrinks.json");
const dosesTexte: Record<string, string> = readJson("data/traductions/doses-texte.json");
const remarques: Record<string, string> = readJson("data/remarques-relecture.json");
const parId = new Map(allIngredients(h).map((i) => [i.id, i]));

const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile("data/cocktails.xlsx");
const onglet = (nom: string) => {
  const ws = wb.getWorksheet(nom)!;
  const h = (ws.getRow(1).values as unknown[]).map((v) => String(v ?? ""));
  const col = (n: string) => { const i = h.indexOf(n); if (i < 0) throw new Error(`${nom} : colonne « ${n} »`); return i; };
  const ajouter = (valeurs: Record<string, string | number>) => {
    const r = ws.addRow([]);
    for (const [k, v] of Object.entries(valeurs)) r.getCell(col(k)).value = v;
    r.alignment = { vertical: "top", wrapText: true };
  };
  const ids = new Set<string>();
  ws.eachRow((r, i) => { if (i > 1) ids.add(String(r.getCell(1).value)); });
  return { ws, col, ajouter, ids };
};
const C = onglet("Cocktails"), I = onglet("Ingrédients"), L = onglet("Lignes de recette");
const erreurs: string[] = [];
const journal: string[] = [];

// 1. Nouveaux ingrédients (génériques et marques) utilisés par ces recettes, et renommage de groupe.
const nouveaux = new Set<string>();
for (const r of od) for (const l of r.lignes) if (l.ingredient && !I.ids.has(l.ingredient)) nouveaux.add(l.ingredient);
for (const id of [...nouveaux]) { const g = parId.get(id)!.groupe; if (!I.ids.has(g)) nouveaux.add(g); }
for (const id of [...nouveaux].sort((a, b) => Number(parId.get(a)!.groupe !== a) - Number(parId.get(b)!.groupe !== b))) {
  const i = parId.get(id)!; const g = h.groupes[i.groupe];
  journal.push(`+ ingrédient ${id} « ${i.nom} » (${g.categorie})`);
  if (appliquer) I.ajouter({ identifiant: id, "nom affiché": i.nom, "générique / groupe de substitution": i.groupe, "catégorie": g.categorie, basique: g.basique ? "oui" : "non" });
}
I.ws.eachRow((row, n) => {
  if (n === 1) return;
  const id = String(row.getCell(I.col("identifiant")).value);
  const attendu = h.groupes[id]?.nom;
  if (attendu && id === "biere" && row.getCell(I.col("nom affiché")).value !== attendu) {
    journal.push(`~ groupe biere renommé « ${attendu} »`);
    if (appliquer) row.getCell(I.col("nom affiché")).value = attendu;
  }
});

// 2. Cocktails et lignes de recette.
for (const r of od) {
  if (C.ids.has(r.id)) { erreurs.push(`recette déjà présente : ${r.id}`); continue; }
  const t = trad[r.nom];
  if (!t) { erreurs.push(`traduction manquante : ${r.nom}`); continue; }
  journal.push(`+ cocktail ${r.nom} (${r.lignes.length} lignes)`);
  if (appliquer) C.ajouter({
    identifiant: r.id, nom: r.nom, technique: t.technique, verre: t.verre, garniture: t.garniture,
    "étapes": t.etapes.map((e: string, i: number) => `${i + 1}. ${e}`).join("\n"), source: "Opendrinks",
    "lien source (relecture)": r.url, "texte d'origine (relecture)": r.methodeEn.join("\n"), "à vérifier (relecture)": remarques[r.nom] ?? "",
  });
  for (const l of r.lignes) {
    let quantite: string | number, unite: string;
    if (l.dose.kind === "ml") { quantite = l.dose.ml; unite = "ml"; }
    else if (l.dose.kind === "texte") {
      const fr = l.dose.fr ?? dosesTexte[l.dose.raw];
      if (fr === undefined) { erreurs.push(`${r.nom} : dose texte sans traduction « ${l.dose.raw} »`); continue; }
      quantite = fr; unite = "texte";
    } else { erreurs.push(`${r.nom} : dose à vérifier « ${l.brut} »`); continue; }
    if (appliquer) L.ajouter({
      cocktail: r.id, "ingrédient": l.ingredient!, "quantité": quantite, "unité": unite, optionnel: /optional/i.test(l.brut) ? "oui" : "non",
      "nom du cocktail (relecture)": r.nom, "nom de l'ingrédient (relecture)": parId.get(l.ingredient!)!.nom, "ligne d'origine (relecture)": l.brut, "statut (relecture)": "ok",
    });
  }
}
if (erreurs.length) { console.error(`${erreurs.length} erreur(s), rien n'est écrit :\n- ` + erreurs.join("\n- ")); process.exit(1); }
console.log(journal.join("\n"));
console.log(`${od.length} cocktails, ${nouveaux.size} ingrédients nouveaux.`);
if (appliquer) { await wb.xlsx.writeFile("data/cocktails.xlsx"); console.log("Tableur mis à jour."); }
else console.log("(simulation : relancer avec --appliquer)");
