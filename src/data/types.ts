/** Types des données de l'application, produites par scripts/export-json.ts depuis data/cocktails.xlsx. */

export const CATEGORIES = ["alcool de base", "liqueur", "soft", "frais", "placard"] as const;
export type Categorie = (typeof CATEGORIES)[number];

/** Générique / groupe de substitution : c'est sur lui que se fait le calcul. */
export type Groupe = { id: string; nom: string; categorie: Categorie; basique: boolean };

/** Ingrédient tel qu'affiché dans une recette (marque ou variante), rattaché à un groupe. */
export type Ingredient = { id: string; nom: string; groupe: string };

export type LigneRecette = {
  ingredient: string;
  /** Dose en ml, ou null si la dose est en texte. */
  ml: number | null;
  /** Dose en texte (« compléter », « 2 feuilles »…), ou null si la dose est en ml. */
  texte: string | null;
  optionnel: boolean;
  /** Recette perso : ingrédient saisi à la main, absent de la liste (affiché, mais ne compte pas pour le bar). */
  nomLibre?: string;
};

export type Cocktail = {
  id: string;
  nom: string;
  technique: string;
  verre: string;
  garniture: string;
  etapes: string[];
  /** « perso » : cocktail créé par l'utilisateur dans l'appli (enregistré dans son navigateur). */
  source: "IBA" | "TheCocktailDB" | "Opendrinks" | "manuel" | "perso";
  lignes: LigneRecette[];
};

export type Donnees = { groupes: Groupe[]; ingredients: Ingredient[]; cocktails: Cocktail[] };
