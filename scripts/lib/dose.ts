/**
 * Conversion des doses, selon les règles de CLAUDE.md §2.1 (révisées par l'utilisateur le 2026-12-12) :
 *   - dose déjà en ml ou en cl dans la source → valeur exacte, sans arrondi (1 cl = 10 ml) ;
 *   - dose en oz ou en shot (1 oz = 1 shot = 30 ml) → arrondie au multiple de 5 ml le plus proche ;
 *   - traits (dash), cuillères à café, à soupe et de bar, « splash » → laissés dans leur unité,
 *     en texte français (« ½ cuillère à café », « 2 traits ») : pas de conversion en ml.
 * Les quantités sont stockées en ml ; l'appli les affiche en cl.
 * Toute dose non reconnue est marquée « à vérifier » : on ne devine jamais.
 * Les doses en « parts » (proportions) ne sont pas converties.
 */

export type Dose =
  | { kind: "ml"; ml: number; raw: string; note?: string }
  /** `fr` : texte français déjà formé (cuillères, traits), sinon traduit via data/traductions/doses-texte.json. */
  | { kind: "texte"; raw: string; fr?: string }
  | { kind: "a_verifier"; raw: string; raison: string; proposition_ml?: number };

type Unite =
  | { re: RegExp; mode: "exact" | "proche"; ml: number }
  | { re: RegExp; mode: "texte"; singulier: string; pluriel: string };

/** Unités reconnues : converties en ml (exactes ou arrondies au plus proche) ou gardées en texte. */
const UNITS: Unite[] = [
  { re: /^(ml|millilit(er|re)s?)\b/i, mode: "exact", ml: 1 },
  { re: /^cl\b/i, mode: "exact", ml: 10 },
  { re: /^dl\b/i, mode: "exact", ml: 100 },
  { re: /^(oz|ounces?)\b\.?/i, mode: "proche", ml: 30 },
  { re: /^shots?\b/i, mode: "proche", ml: 30 },
  { re: /^(dash(es)?|traits?)\b/i, mode: "texte", singulier: "trait", pluriel: "traits" },
  { re: /^(bar ?spoons?|barspoons?|cuill[eè]res? de bar)\b/i, mode: "texte", singulier: "cuillère de bar", pluriel: "cuillères de bar" },
  { re: /^(tsp|teaspoons?)\b\.?/i, mode: "texte", singulier: "cuillère à café", pluriel: "cuillères à café" },
  { re: /^(tbsp|tblsp|tablespoons?)\b\.?/i, mode: "texte", singulier: "cuillère à soupe", pluriel: "cuillères à soupe" },
];

const FRACTIONS_TEXTE: [number, string][] = [[0.125, "⅛"], [0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"]];

/** 1.5 → « 1 ½ », 0.25 → « ¼ », 2 → « 2 ». */
export function nombreEnTexte(v: number): string {
  const entier = Math.floor(v + 1e-9);
  const reste = v - entier;
  if (reste < 1e-6) return String(entier);
  const f = FRACTIONS_TEXTE.find(([x]) => Math.abs(x - reste) < 1e-3)?.[1];
  if (!f) return String(Math.round(v * 100) / 100).replace(".", ",");
  return entier ? `${entier} ${f}` : f;
}

/** Unités de comptage : la dose reste en texte (« 10 feuilles de basilic »). */
export const COUNT_WORDS = /^(pcs?|pieces?|drops?|leaves|leaf|sprigs?|slices?|wedges?|cubes?|chunks?|quarters?|wheels?|twists?|thin|sliced)\b/i;

const UNICODE_FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };

/** Lit un nombre en tête : « 2 », « 1.5 », « 1,5 », « 3/4 », « 1 1/2 », « 1½ ». */
export function readNumber(s: string): { value: number; rest: string } | null {
  const t = s.trimStart();
  let m = t.match(/^(\d+)\s+(\d+)\/(\d+)(?!\d)/); // 1 1/2
  if (m) return { value: +m[1] + +m[2] / +m[3], rest: t.slice(m[0].length) };
  m = t.match(/^(\d+)?\s*([½¼¾⅓⅔⅛])/); // 1½ ou ½
  if (m) return { value: (m[1] ? +m[1] : 0) + UNICODE_FRACTIONS[m[2]], rest: t.slice(m[0].length) };
  m = t.match(/^(\d+)\/(\d+)(?!\d)/); // 3/4
  if (m) return { value: +m[1] / +m[2], rest: t.slice(m[0].length) };
  m = t.match(/^(\d+(?:[.,]\d+)?)/);
  if (m) return { value: parseFloat(m[1].replace(",", ".")), rest: t.slice(m[0].length) };
  return null;
}

/** Arrondi au multiple de 5 ml le plus proche (au moins 5 ml), pour les doses en oz et en shots. */
export function arrondiProche(v: number): number {
  const r = Math.round(v * 1000) / 1000; // neutralise les erreurs flottantes (3 × 1/3…)
  return Math.max(5, Math.round(r / 5) * 5);
}

/**
 * Convertit une dose brute (sans le nom de l'ingrédient), ex. « 1 1/2 oz », « 2 dashes », « Top up ».
 * - nombre + unité convertible → ml
 * - nombre + unité non convertible (cl ok ; shot, part, cup… non) → à vérifier
 * - plage (« 1-2 oz ») → à vérifier
 * - pas de nombre (« Top », « Splash », « Few dashes ») ou unité de comptage (feuilles, tranche…) → texte
 */
export function parseDose(raw: string): Dose {
  const src = raw.trim();
  if (!src) return { kind: "texte", raw: src };

  const n = readNumber(src);
  if (!n) {
    // « Dash of… », « A dash » : un trait, laissé en texte.
    if (/^(a\s+)?dash\b/i.test(src)) return { kind: "texte", raw: src, fr: "1 trait" };
    return { kind: "texte", raw: src };
  }

  let rest = n.rest.trimStart();
  const range = rest.match(/^(?:-|–|to\b|or\b|\/)\s*\d+(?:[.,]\d+)?\s*/i);
  if (range) {
    // « 1-2 oz » : plage sur une dose en ml → à vérifier ; « 3 to 4 pcs » : comptage → texte.
    const after = rest.slice(range[0].length);
    const u = UNITS.find((x) => x.re.test(after));
    // « 6-10 dashes », « 2-4 teaspoons » : traits et cuillères restent en texte, plage comprise.
    if (u && u.mode === "texte") {
      const fin = readNumber(rest.replace(/^(?:-|–|to\b|or\b|\/)\s*/i, ""));
      if (fin) return { kind: "texte", raw: src, fr: `${nombreEnTexte(n.value)} à ${nombreEnTexte(fin.value)} ${u.pluriel}` };
    }
    if (u) return { kind: "a_verifier", raw: src, raison: "plage de valeurs" };
    return { kind: "texte", raw: src };
  }
  if (COUNT_WORDS.test(rest)) return { kind: "texte", raw: src };

  for (const u of UNITS) {
    const um = rest.match(u.re);
    if (!um) continue;
    rest = rest.slice(um[0].length).trim();
    if (u.mode === "texte") return { kind: "texte", raw: src, fr: `${nombreEnTexte(n.value)} ${n.value >= 2 ? u.pluriel : u.singulier}` };
    const exact = Math.round(n.value * u.ml * 1000) / 1000;
    return { kind: "ml", ml: u.mode === "proche" ? arrondiProche(exact) : exact, raw: src };
  }

  if (/^(jiggers?|parts?|cups?|pints?|qt|quarts?|gal|gallons?|l|liters?|litres?|fifths?|bottles?|glass|gr|g|kg|lb)\b/i.test(rest)) {
    return { kind: "a_verifier", raw: src, raison: "unité non convertible selon le cadrage" };
  }
  if (rest === "") {
    // Nombre seul : petit nombre = comptage (« 2 » citrons verts, « 1 » œuf) ;
    // grand nombre = unité manquante (« 90 » jus d'ananas), à vérifier.
    if (n.value >= 5) return { kind: "a_verifier", raw: src, raison: "nombre sans unité" };
    return { kind: "texte", raw: src };
  }
  // Nombre + unité de comptage (feuilles, tranche, zeste, morceau, gouttes…) : texte.
  return { kind: "texte", raw: src };
}

/**
 * Sépare une ligne IBA « 30 ml Gin » en dose + ingrédient.
 * Seules les doses de forme « nombre + unité convertible » sont détachées ; le reste
 * (« A splash of Soda Water », « 6 pcs Mint Sprigs ») est renvoyé entier pour l'harmonisation.
 */
export function splitIbaLine(line: string): { measure: string; ingredient: string } {
  const src = line.replace(/\s+/g, " ").trim();
  const n = readNumber(src);
  if (n) {
    // Nombre collé à « ml » (« 60ml Gin ») : readNumber laisse « ml Gin ».
    const rest = n.rest.trimStart();
    for (const u of UNITS) {
      const um = rest.match(u.re);
      if (um) {
        const measure = src.slice(0, src.length - rest.length + um[0].length).trim();
        const ingredient = rest.slice(um[0].length).replace(/^\s*of\s+/i, "").trim();
        return { measure, ingredient };
      }
    }
    // Comptage ou plage (« 6 pcs Mint Sprigs », « 3 to 4 pcs Pineapple Chunks », « 1 Sugar Cube ») :
    // la ligne entière sert de dose texte.
    const range = rest.match(/^(?:-|–|to\b|or\b|\/)\s*\d+\s*/i);
    const afterRange = range ? rest.slice(range[0].length) : rest;
    if (range || COUNT_WORDS.test(afterRange) || n.value < 5) {
      return { measure: src, ingredient: stripCount(afterRange) };
    }
    // Grand nombre directement suivi de l'ingrédient (« 90 Fresh Pineapple Juice ») : unité absente.
    return { measure: src.slice(0, src.length - rest.length).trim(), ingredient: rest };
  }
  // Pas de nombre (« A splash of Soda Water », « Top with Cola ») : dose texte = ligne entière.
  return { measure: src, ingredient: stripLead(src) };
}

const LEAD = /^(a\s+|few\s+)?(splash|dash(es)?|drops?|pinch|top(\s+up)?|fill(\s+up)?)(\s+(with|of))?\s+/i;
function stripLead(s: string): string {
  return s.replace(LEAD, "").trim();
}
function stripCount(s: string): string {
  let t = s.trim();
  for (let i = 0; i < 3 && COUNT_WORDS.test(t); i++) t = t.replace(COUNT_WORDS, "").replace(/^\s*(of\s+)?/i, "").trim();
  return t;
}
