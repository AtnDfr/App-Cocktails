import { describe, expect, it } from "vitest";
import type { Ingredient } from "../data/types.ts";
import { ecrireRecettes, lignesDepuisSaisie, lireRecettes, nouvelId, trouverIngredient, validerRecettes, versCocktail } from "./recettes.ts";

const ingredients: Ingredient[] = [
  { id: "triple_sec", nom: "Triple sec", groupe: "triple_sec" },
  { id: "cointreau", nom: "Cointreau (triple sec)", groupe: "triple_sec" },
  { id: "creme_de_mure", nom: "Crème de mûre", groupe: "creme_de_mure" },
  { id: "gin", nom: "Gin", groupe: "gin" },
];
const ids = new Set(ingredients.map((i) => i.id));
const memoire = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

describe("trouverIngredient", () => {
  it("reconnaît le nom complet ou sans précision, sans accents ni majuscules", () => {
    expect(trouverIngredient("Cointreau (triple sec)", ingredients)?.id).toBe("cointreau");
    expect(trouverIngredient("  cointreau ", ingredients)?.id).toBe("cointreau");
    expect(trouverIngredient("creme de mure", ingredients)?.id).toBe("creme_de_mure");
    expect(trouverIngredient("triple sec", ingredients)?.id).toBe("triple_sec");
  });
  it("ne devine pas : rien si le nom ne correspond pas", () => {
    expect(trouverIngredient("sirop maison", ingredients)).toBeUndefined();
    expect(trouverIngredient("", ingredients)).toBeUndefined();
  });
});

describe("lignesDepuisSaisie", () => {
  it("relie ce qui est dans la liste, garde le reste en libre, ignore les lignes vides", () => {
    expect(lignesDepuisSaisie([
      { texte: "Gin", ml: "40" },
      { texte: "Sirop maison", ml: "" },
      { texte: "", ml: "" },
      { texte: "cointreau", ml: "12,5" },
      { texte: "", ml: "10" },
    ], ingredients)).toEqual([
      { ingredient: "gin", ml: 40 },
      { nomLibre: "Sirop maison", ml: null },
      { ingredient: "cointreau", ml: 12.5 },
      { nomLibre: "Ingrédient", ml: 10 },
    ]);
  });
  it("ignore une dose invalide", () => {
    expect(lignesDepuisSaisie([{ texte: "Gin", ml: "abc" }, { texte: "Gin", ml: "-5" }], ingredients)).toEqual([{ ingredient: "gin", ml: null }, { ingredient: "gin", ml: null }]);
  });
});

describe("versCocktail", () => {
  it("donne un cocktail « perso », nom par défaut si vide", () => {
    const c = versCocktail({ id: "perso-1", nom: " ", lignes: [{ ingredient: "gin", ml: 40 }, { nomLibre: "Sirop maison", ml: null }], etapes: ["Mélanger."] });
    expect(c).toMatchObject({ id: "perso-1", nom: "Mon cocktail", source: "perso", etapes: ["Mélanger."] });
    expect(c.lignes[0]).toEqual({ ingredient: "gin", ml: 40, texte: null, optionnel: false });
    expect(c.lignes[1]).toMatchObject({ ingredient: "", nomLibre: "Sirop maison", ml: null });
  });
});

describe("nouvelId", () => {
  it("préfixe perso- et varie", () => {
    expect(nouvelId(1000, () => 0)).toMatch(/^perso-/);
    expect(nouvelId(1000, () => 0)).not.toBe(nouvelId(1001, () => 0));
  });
});

describe("stockage des recettes", () => {
  it("relit ce qui a été écrit", () => {
    const s = memoire();
    const r = [{ id: "perso-a", nom: "Le Papa", lignes: [{ ingredient: "gin", ml: 50 }], etapes: [] }];
    ecrireRecettes(r, s);
    expect(lireRecettes(ids, s)).toEqual(r);
  });
  it("ignore ce qui est mal formé et rend libre un ingrédient disparu", () => {
    expect(validerRecettes([
      { id: "pas-perso", nom: "x", lignes: [] },
      null,
      { id: "perso-b", nom: 3, lignes: [{ ingredient: "disparu", ml: 20 }, { ingredient: "gin", ml: "x" }], etapes: ["ok", 4, " "] },
    ], ids)).toEqual([{ id: "perso-b", nom: "", lignes: [{ nomLibre: "disparu", ml: 20 }, { ingredient: "gin", ml: null }], etapes: ["ok"] }]);
    expect(validerRecettes("n'importe quoi", ids)).toEqual([]);
  });
  it("ne plante pas sans stockage", () => {
    const casse = { getItem: () => { throw new Error(); }, setItem: () => { throw new Error(); } };
    expect(lireRecettes(ids, casse)).toEqual([]);
    expect(() => ecrireRecettes([], casse)).not.toThrow();
  });
});
