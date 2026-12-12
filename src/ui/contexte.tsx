/** Données, index, bar et recettes perso partagés par tous les écrans. */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import brut from "../data/donnees.json";
import type { Cocktail, Donnees, Ingredient } from "../data/types.ts";
import { indexer, type Index } from "../logic/bar.ts";
import { ecrireRecettes, lireRecettes, versCocktail, type RecettePerso } from "../logic/recettes.ts";
import { ecrireBar, lireBar } from "../logic/stockage.ts";

const base = brut as Donnees;
const ingredientsConnus = new Set(base.ingredients.map((i) => i.id));

type Contexte = {
  /** Données de la base + cocktails perso de l'utilisateur. */
  donnees: Donnees;
  idx: Index;
  ingredient: (id: string) => Ingredient | undefined;
  cocktail: (id: string) => Cocktail | undefined;
  nomGroupe: (id: string) => string;
  bar: ReadonlySet<string>;
  basculer: (groupe: string) => void;
  ajouter: (groupes: string[]) => void;
  remplacer: (groupes: Iterable<string>) => void;
  vider: () => void;
  /** Nombre de personnes choisi sur la fiche, conservé pendant la visite. */
  personnes: number;
  setPersonnes: (n: number) => void;
  /** Cocktails créés par l'utilisateur (enregistrés dans le navigateur). */
  recettes: readonly RecettePerso[];
  recette: (id: string) => RecettePerso | undefined;
  enregistrerRecette: (r: RecettePerso) => void;
  supprimerRecette: (id: string) => void;
  /** Ajoute les recettes d'une sauvegarde (une recette de même identifiant est remplacée). */
  fusionnerRecettes: (rs: readonly RecettePerso[]) => void;
};

const Ctx = createContext<Contexte | null>(null);

export function FournisseurBar({ children }: { children: ReactNode }) {
  const [personnes, setPersonnes] = useState(1);
  const [recettes, setRecettes] = useState<readonly RecettePerso[]>(() => lireRecettes(ingredientsConnus));
  useEffect(() => ecrireRecettes(recettes), [recettes]);

  const donnees = useMemo<Donnees>(() => ({ ...base, cocktails: [...base.cocktails, ...recettes.map(versCocktail)] }), [recettes]);
  const idx = useMemo(() => indexer(donnees), [donnees]);
  const [bar, setBar] = useState<ReadonlySet<string>>(() => lireBar(new Set(base.groupes.map((g) => g.id))));
  useEffect(() => ecrireBar(bar), [bar]);

  const valeur = useMemo<Contexte>(() => {
    const ingredients = new Map(donnees.ingredients.map((i) => [i.id, i]));
    const cocktails = new Map(donnees.cocktails.map((c) => [c.id, c]));
    const parId = new Map(recettes.map((r) => [r.id, r]));
    return {
      donnees,
      idx,
      ingredient: (id) => ingredients.get(id),
      cocktail: (id) => cocktails.get(id),
      nomGroupe: (id) => idx.groupes.get(id)?.nom ?? id,
      bar,
      basculer: (g) => setBar((b) => { const n = new Set(b); n.has(g) ? n.delete(g) : n.add(g); return n; }),
      ajouter: (gs) => setBar((b) => new Set([...b, ...gs])),
      remplacer: (gs) => setBar(new Set(gs)),
      vider: () => setBar(new Set()),
      personnes,
      setPersonnes,
      recettes,
      recette: (id) => parId.get(id),
      enregistrerRecette: (r) => setRecettes((rs) => (rs.some((x) => x.id === r.id) ? rs.map((x) => (x.id === r.id ? r : x)) : [...rs, r])),
      supprimerRecette: (id) => setRecettes((rs) => rs.filter((x) => x.id !== id)),
      fusionnerRecettes: (nouvelles) => setRecettes((rs) => [...rs.filter((x) => !nouvelles.some((n) => n.id === x.id)), ...nouvelles]),
    };
  }, [bar, idx, donnees, personnes, recettes]);

  return <Ctx.Provider value={valeur}>{children}</Ctx.Provider>;
}

export function useBar(): Contexte {
  const c = useContext(Ctx);
  if (!c) throw new Error("useBar hors de FournisseurBar");
  return c;
}
