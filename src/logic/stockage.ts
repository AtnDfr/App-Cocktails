/** Sauvegarde du bar dans le navigateur (localStorage), sans jamais planter si le stockage est indisponible. */
import { validerRecettes, type RecettePerso } from "./recettes.ts";

const CLE = "app-cocktails:bar:v1";

/** Groupes renommés depuis la mise en ligne : un bar enregistré avec l'ancien nom est converti. */
const RENOMMAGES: Record<string, string> = { brandy: "cognac" };
const convertir = (g: string) => RENOMMAGES[g] ?? g;

export function lireBar(groupesConnus: ReadonlySet<string>, stockage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): Set<string> {
  try {
    const brut = stockage?.getItem(CLE);
    const liste = brut ? JSON.parse(brut) : [];
    return new Set(Array.isArray(liste) ? liste.filter((g): g is string => typeof g === "string").map(convertir).filter((g) => groupesConnus.has(g)) : []);
  } catch {
    return new Set();
  }
}

export function ecrireBar(bar: ReadonlySet<string>, stockage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): void {
  try {
    stockage?.setItem(CLE, JSON.stringify([...bar].sort()));
  } catch {
    /* stockage indisponible (navigation privée…) : le bar reste en mémoire */
  }
}

/** Contenu du fichier de sauvegarde (« Sauvegarder mon bar ») : le bar et, depuis la version 2, les recettes perso. */
export function exporterBar(bar: ReadonlySet<string>, date = new Date(), recettes: readonly RecettePerso[] = []): string {
  return JSON.stringify({ app: "bar-a-cocktails", version: 2, date: date.toISOString(), bar: [...bar].sort(), recettes }, null, 2);
}

/** Recettes perso contenues dans un fichier de sauvegarde (aucune pour un fichier de version 1). */
export function importerRecettes(texte: string, ingredientsConnus: ReadonlySet<string>): RecettePerso[] {
  try {
    return validerRecettes((JSON.parse(texte) as { recettes?: unknown })?.recettes, ingredientsConnus);
  } catch {
    return [];
  }
}

/** Lit un fichier de sauvegarde ; ignore les groupes inconnus. Lève une erreur lisible si le fichier n'est pas valide. */
export function importerBar(texte: string, groupesConnus: ReadonlySet<string>): Set<string> {
  let o: unknown;
  try { o = JSON.parse(texte); } catch { throw new Error("Ce fichier n'est pas une sauvegarde de bar."); }
  const liste = (o as { app?: string; bar?: unknown })?.bar;
  if ((o as { app?: string })?.app !== "bar-a-cocktails" || !Array.isArray(liste)) throw new Error("Ce fichier n'est pas une sauvegarde de bar.");
  return new Set(liste.filter((g): g is string => typeof g === "string").map(convertir).filter((g) => groupesConnus.has(g)));
}
