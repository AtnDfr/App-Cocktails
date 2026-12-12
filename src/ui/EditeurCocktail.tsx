import { useMemo, useState } from "react";
import { lignesDepuisSaisie, NOM_PAR_DEFAUT, nouvelId, trouverIngredient } from "../logic/recettes.ts";
import { useBar } from "./contexte.tsx";
import { lien } from "./routes.ts";

type Saisie = { cle: number; texte: string; cl: string };
let compteur = 0;
const vide = (): Saisie => ({ cle: ++compteur, texte: "", cl: "" });

/** Formulaire de création ou de modification d'un cocktail perso. Rien n'est obligatoire. */
export function EditeurCocktail({ id }: { id?: string }) {
  const { donnees, ingredient, nomGroupe, recette, enregistrerRecette } = useBar();
  const existante = id ? recette(id) : undefined;
  const [nom, setNom] = useState(existante?.nom ?? "");
  const [lignes, setLignes] = useState<Saisie[]>(() =>
    existante?.lignes.length
      ? existante.lignes.map((l) => ({ cle: ++compteur, texte: l.ingredient ? ingredient(l.ingredient)?.nom ?? "" : l.nomLibre ?? "", cl: l.ml === null ? "" : String(Math.round(l.ml * 10) / 100).replace(".", ",") }))
      : [vide(), vide(), vide()],
  );
  const [preparation, setPreparation] = useState(existante?.etapes.join("\n") ?? "");

  // Suggestions : tous les ingrédients de la liste (génériques et marques), triés.
  const suggestions = useMemo(() => [...new Set(donnees.ingredients.map((i) => i.nom))].sort((a, b) => a.localeCompare(b, "fr")), [donnees]);

  if (id && !existante) {
    return <section><h1>Cocktail introuvable</h1><p><a href={lien.cocktails}>Retour aux cocktails</a></p></section>;
  }

  const modifier = (cle: number, champ: "texte" | "cl", valeur: string) => setLignes((ls) => ls.map((l) => (l.cle === cle ? { ...l, [champ]: valeur } : l)));

  function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    const r = {
      id: existante?.id ?? nouvelId(),
      nom: nom.trim(),
      lignes: lignesDepuisSaisie(lignes, donnees.ingredients),
      etapes: preparation.split("\n").map((s) => s.trim()).filter(Boolean),
    };
    enregistrerRecette(r);
    location.hash = lien.cocktail(r.id);
  }

  return (
    <section className="editeur">
      <a className="retour" href={existante ? lien.cocktail(existante.id) : lien.cocktails}>← Annuler</a>
      <h1>{existante ? "Modifier mon cocktail" : "Nouveau cocktail"}</h1>
      <p className="aide">
        Rien n'est obligatoire. Choisis les ingrédients dans la liste qui s'affiche pendant la saisie : ils compteront pour ton bar.
        Un ingrédient qui n'est pas dans la liste s'affichera sur la fiche, sans compter pour le bar.
      </p>

      <form onSubmit={enregistrer}>
        <div className="bloc">
          <label className="champ">
            <span>Nom</span>
            <input type="text" value={nom} onChange={(e) => setNom(e.target.value)} placeholder={NOM_PAR_DEFAUT} autoFocus />
          </label>
        </div>

        <div className="bloc">
          <h2>Ingrédients</h2>
          <datalist id="liste-ingredients">{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
          <ul className="saisie-lignes">
            {lignes.map((l) => {
              const trouve = trouverIngredient(l.texte, donnees.ingredients);
              return (
                <li key={l.cle}>
                  <div className="saisie-ligne">
                    <input type="text" list="liste-ingredients" value={l.texte} onChange={(e) => modifier(l.cle, "texte", e.target.value)} placeholder="Ingrédient" aria-label="Ingrédient" />
                    <span className="saisie-dose">
                      <input type="text" inputMode="decimal" value={l.cl} onChange={(e) => modifier(l.cle, "cl", e.target.value)} placeholder="—" aria-label="Dose en cl" />
                      <span>cl</span>
                    </span>
                    <button type="button" className="discret" onClick={() => setLignes((ls) => ls.filter((x) => x.cle !== l.cle))} aria-label="Retirer cet ingrédient">✕</button>
                  </div>
                  {l.texte.trim() && (
                    <p className={trouve ? "indice ok" : "indice"}>
                      {trouve ? `✓ Compte pour ton bar comme « ${nomGroupe(trouve.groupe)} »` : "Pas dans la liste : affiché sur la fiche, mais ne compte pas pour ton bar"}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          <button type="button" className="discret" onClick={() => setLignes((ls) => [...ls, vide()])}>+ Ajouter un ingrédient</button>
        </div>

        <div className="bloc">
          <label className="champ">
            <span>Préparation <small>(facultatif, une étape par ligne)</small></span>
            <textarea rows={4} value={preparation} onChange={(e) => setPreparation(e.target.value)} placeholder="Verser dans un verre avec des glaçons…" />
          </label>
        </div>

        <div className="barre-outils">
          <button type="submit">Enregistrer</button>
          <a href={existante ? lien.cocktail(existante.id) : lien.cocktails}>Annuler</a>
        </div>
      </form>
    </section>
  );
}
