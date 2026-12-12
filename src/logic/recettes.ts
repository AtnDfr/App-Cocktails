/**
 * Cocktails créés par l'utilisateur dans l'appli (fonctionnalité 6 du cadrage), en fonctions pures.
 * Rien n'est obligatoire : nom, ingrédients et doses peuvent être vides.
 * Un ingrédient saisi est relié à la liste quand son nom correspond ; sinon il reste « libre » :
 * affiché sur la fiche, mais sans effet sur le calcul des cocktails faisables.
 * Stockés dans le navigateur (localStorage), comme le bar, et inclus dans la sauvegarde.
 */
import type { Cocktail, Ingredient } from "../data/types.ts";

export type LignePerso = { ingredient?: string; nomLibre?: string; ml: number | null };
export type RecettePerso = { id: string; nom: string; lignes: LignePerso[]; etapes: string[] };

const CLE = "app-cocktails:recettes:v1";
export const NOM_PAR_DEFAUT = "Mon cocktail";

const normaliser = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const sansPrecision = (nom: string) => nom.replace(/\s*\([^()]*\)\s*$/, "");

/**
 * Retrouve l'ingrédient de la liste qui correspond à un texte saisi : nom complet
 * (« Cointreau (triple sec) ») ou nom sans la précision (« Cointreau »), sans tenir compte des accents ni des majuscules.
 * Les génériques passent avant les marques en cas d'égalité.
 */
export function trouverIngredient(texte: string, ingredients: readonly Ingredient[]): Ingredient | undefined {
  const t = normaliser(texte);
  if (!t) return undefined;
  const tries = [...ingredients].sort((a, b) => Number(a.id !== a.groupe) - Number(b.id !== b.groupe));
  return tries.find((i) => normaliser(i.nom) === t) ?? tries.find((i) => normaliser(sansPrecision(i.nom)) === t);
}

/**
 * Lignes de recette à partir de la saisie du formulaire (lignes entièrement vides ignorées).
 * La dose est saisie en cl et stockée en ml, comme le reste des données.
 */
export function lignesDepuisSaisie(saisie: { texte: string; cl: string }[], ingredients: readonly Ingredient[]): LignePerso[] {
  const res: LignePerso[] = [];
  for (const { texte, cl } of saisie) {
    const t = texte.trim();
    const n = cl.trim() === "" ? null : Number(cl.replace(",", "."));
    const dose = n !== null && Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 10 : null;
    if (!t && dose === null) continue;
    const ing = trouverIngredient(t, ingredients);
    res.push(ing ? { ingredient: ing.id, ml: dose } : { nomLibre: t || "Ingrédient", ml: dose });
  }
  return res;
}

/** Identifiant unique d'une recette perso (préfixe « perso- » : ne peut pas entrer en collision avec la base). */
export function nouvelId(maintenant = Date.now(), alea = Math.random): string {
  return `perso-${maintenant.toString(36)}${Math.floor(alea() * 1296).toString(36).padStart(2, "0")}`;
}

/** Recette perso → cocktail, pour qu'elle soit traitée partout comme les autres. */
export function versCocktail(r: RecettePerso): Cocktail {
  return {
    id: r.id,
    nom: r.nom.trim() || NOM_PAR_DEFAUT,
    technique: "",
    verre: "",
    garniture: "",
    etapes: r.etapes,
    source: "perso",
    lignes: r.lignes.map((l) =>
      l.ingredient
        ? { ingredient: l.ingredient, ml: l.ml, texte: l.ml === null ? "" : null, optionnel: false }
        : { ingredient: "", nomLibre: l.nomLibre ?? "Ingrédient", ml: l.ml, texte: l.ml === null ? "" : null, optionnel: false },
    ),
  };
}

/** Valide une liste de recettes lue depuis le stockage ou un fichier ; ignore ce qui est mal formé. */
export function validerRecettes(brut: unknown, ingredientsConnus: ReadonlySet<string>): RecettePerso[] {
  if (!Array.isArray(brut)) return [];
  const res: RecettePerso[] = [];
  for (const r of brut) {
    if (!r || typeof r !== "object" || typeof r.id !== "string" || !r.id.startsWith("perso-")) continue;
    const lignes: LignePerso[] = (Array.isArray(r.lignes) ? r.lignes : []).flatMap((l: any): LignePerso[] => {
      const ml = typeof l?.ml === "number" && Number.isFinite(l.ml) && l.ml > 0 ? l.ml : null;
      if (typeof l?.ingredient === "string" && ingredientsConnus.has(l.ingredient)) return [{ ingredient: l.ingredient, ml }];
      const libre = typeof l?.nomLibre === "string" ? l.nomLibre : typeof l?.ingredient === "string" ? l.ingredient : "";
      return libre ? [{ nomLibre: libre, ml }] : [];
    });
    const etapes = Array.isArray(r.etapes) ? r.etapes.filter((e: unknown): e is string => typeof e === "string" && e.trim() !== "") : [];
    res.push({ id: r.id, nom: typeof r.nom === "string" ? r.nom : "", lignes, etapes });
  }
  return res;
}

export function lireRecettes(ingredientsConnus: ReadonlySet<string>, stockage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): RecettePerso[] {
  try {
    const brut = stockage?.getItem(CLE);
    return brut ? validerRecettes(JSON.parse(brut), ingredientsConnus) : [];
  } catch {
    return [];
  }
}

export function ecrireRecettes(recettes: readonly RecettePerso[], stockage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): void {
  try {
    stockage?.setItem(CLE, JSON.stringify(recettes));
  } catch {
    /* stockage indisponible : les recettes restent en mémoire pendant la visite */
  }
}
