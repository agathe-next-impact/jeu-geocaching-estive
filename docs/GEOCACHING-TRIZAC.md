# Géocaching de Trizac — Synthèse & Source de Données

> **Rôle de ce document.** Source de vérité fonctionnelle du jeu, destinée à être consommée par **Claude Code** lors du développement de la PWA dédiée (déjà existante). Il décrit le jeu, son déroulement logique, le modèle de données et la logique applicative attendue.
>
> **Donnée canonique** : [`trizac-geocaching.data.json`](./trizac-geocaching.data.json). Toute valeur de jeu (codes, mots, pierres, coordonnées) doit être lue depuis ce JSON, **jamais codée en dur** dans les composants.

---

## 1. Présentation

**L'Inquistaire Auvernhat** (« Le Détective Auvergnat ») est un parcours de géocaching pédestre dans le village de **Trizac** (Cantal, Auvergne). Le joueur suit **Triz**, une vache trizacoise, qui l'emmène de cachette en cachette à la découverte du patrimoine local.

- **8 boîtes** à trouver : **7 boîtes de parcours** (libres dans l'ordre) + **1 boîte finale** (l'aboutissement).
- Chaque boîte est physiquement protégée par un **cadenas à code** (4 chiffres).
- Chaque boîte contient : **un ou des mot(s) chiffrés** (à déchiffrer en ROT13) et **une pierre peinte** (motif → valeur numérique).
- Deux méta-énigmes en fin de parcours :
  1. la **phrase finale** (assemblage des mots déchiffrés) → révèle *où* se cache la boîte 8 ;
  2. l'**équation des pierres** → révèle le *code* de la boîte 8.
- **Secret final** : `TRIZAC` / année mystère `2026`.

**Consigne d'intégrité (importante côté UX)** : tout doit rester dans les boîtes pour les enquêteurs suivants. La PWA est l'outil de prise de notes / progression du joueur — elle ne remplace pas les boîtes physiques.

---

## 2. Mécaniques de jeu

| Mécanique | Description | Donnée JSON |
|---|---|---|
| **Localisation** | Plus Code Google Maps **et** coordonnées GPS (Cartes IGN) pour chaque boîte. | `boites[].localisation` |
| **Énigme de code** | Indice de terrain → un code à 4 chiffres qui ouvre le cadenas. 7 types différents (voir §4). | `boites[].enigme`, `boites[].code` |
| **Mot chiffré** | Mot(s) en clair chiffrés en ROT13, à récupérer dans la boîte. | `boites[].mot` |
| **Pierre peinte** | Motif identifiable associé à une valeur numérique. | `boites[].pierre`, `pierres[]` |
| **Phrase finale** | Les 7 mots déchiffrés remplissent un gabarit à trous. | `phraseFinale` |
| **Équation mystère** | Combinaison arithmétique des valeurs de pierres → code de la boîte 8. | `equationFinale` |

---

## 3. Déroulement logique

### Séquence de référence

1. **Départ** à *La Mairie* (`7G3Q+97R`). Aucun contenu, simple point de rendez-vous.
2. Le joueur visite les **boîtes 1 à 7 dans l'ordre de son choix**. Pour chaque boîte :
   - il suit l'**indice de parcours** jusqu'au lieu indiqué par le Plus Code / GPS ;
   - il résout l'**énigme de code** (observation de terrain, morse, etc.) → ouvre le cadenas ;
   - il relève le **mot chiffré** et l'**identité de la pierre** présents dans la boîte ;
   - il **déchiffre le mot** avec la clé ROT13.
3. Une fois les **7 mots** déchiffrés, il **assemble la phrase finale** → celle-ci lui indique que la dernière boîte est *au Couvent, derrière le panneau, près du point de départ*.
4. Il identifie les **7 pierres** et **résout l'équation** → obtient le **code mystère `2026`**.
5. Il se rend à la boîte 8 (**Le Couvent**), saisit le code `2026`, et découvre le **secret de Triz : `TRIZAC`**.

> Les étapes 3 et 4 sont indépendantes : la **phrase** donne le *lieu*, l'**équation** donne le *code*. Les deux sont nécessaires pour conclure.

### Flux (Mermaid)

```mermaid
flowchart TD
    START([Départ : La Mairie]) --> POOL{Boîtes 1 à 7<br/>ordre libre}
    POOL --> B1[1 · Église St Beauzire]
    POOL --> B2[2 · Croix de Bethléem]
    POOL --> B3[3 · Ancienne École de Garçon]
    POOL --> B4[4 · Le Foirail]
    POOL --> B5[5 · Route des Montagnes]
    POOL --> B6[6 · Chemin du Calvaire]
    POOL --> B7[7 · Le Plan d'Eau]

    B1 & B2 & B3 & B4 & B5 & B6 & B7 --> COLLECT[/Pour chaque boîte :<br/>code + mot ROT13 + pierre/]

    COLLECT --> PHRASE[Assembler la phrase finale<br/>= OÙ se cache la boîte 8]
    COLLECT --> EQ[Résoudre l'équation des pierres<br/>= CODE de la boîte 8 : 2026]

    PHRASE --> B8[[8 · Le Couvent]]
    EQ --> B8
    B8 --> SECRET([Secret : TRIZAC])
```

---

## 4. Les 8 boîtes

| # | Boîte | Plus Code | GPS (IGN) | Énigme de code | Code | Pierre (valeur) | Mot chiffré → clair |
|---|---|---|---|---|---|---|---|
| 1 | Église St Beauzire | `7G3Q+F3V` | 45.25375, 2.5376 | Observation — murs de l'allée des jardins (`7G3P+5PP`) | `1894` | CASCADE (100) | `QREAVRER OBVGR` → DERNIERE BOITE |
| 2 | Croix de Bethléem | `7G3R+CPV` | 45.25362, 2.54179 | Observation — enseigne du café (aucun chiffre doublé) | `1540` | PUY MARY (45) | `QRCNEG` → DEPART |
| 3 | Ancienne École de Garçon | `7G3Q+2G9` | 45.25255, 2.53885 | Observation — murs rue de l'Estive (encadré par `RF`) | `1914` | GENTIANE (116) | `GBA CBVAG` → TON POINT |
| 4 | Le Foirail | `7G2R+45C` | 45.25032, 2.54046 | Observation — panneaux d'intersection (Valette précède Collandre) | `1012` | VACHE (500) | `QREEVRER` → DERRIERE |
| 5 | Route des Montagnes | `6HV3+F94` | 45.24363, 2.55346 | **Morse** (légende sur la boîte) | `5398` | VOLCAN (30) | `ERGBHEAR` → RETOURNE |
| 6 | Chemin du Calvaire | `6GVP+QG7` | 45.24442, 2.53631 | **Rang dans l'alphabet** — `C0DE`, attention à l'intrus | `3045` | FROMAGE (20) | `PBHIRAG` → COUVENT |
| 7 | Le Plan d'Eau | `6GWP+XFM` | 45.24745, 2.53616 | **Substitution × produit** — nom du lieu « PIOULAT » | `1920` | MILAN (300) | `CNAARNH` → PANNEAU |
| 8 | **Le Couvent** *(finale)* | — *(déduit)* | — | **Équation des pierres** | `2026` | — | Secret : **TRIZAC** |

### Détail des énigmes non triviales

- **Boîte 5 — Morse** : la grille présente des groupes morse ; la légende (chiffres ↔ morse) est imprimée sur la boîte. Résultat : `5398`
  → `5 = ·····`, `3 = ···−−`, `9 = −−−−·`, `8 = −−−··`.
- **Boîte 6 — Rang dans l'alphabet** : « Le CODE est `C0DE` quand chaque lettre numérotée est à sa place dans l'alphabet. Attention à l'intrus ! ». `C`=3e lettre, `0`=l'intrus (reste 0), `D`=4e, `E`=5e → **`3045`**.
- **Boîte 7 — Substitution × produit** : trouver le nom du plan d'eau (**PIOULAT**), puis multiplier la valeur de chaque lettre selon la table `{A:4, E:9, I:5, O:4, U:3, Y:6, L:1, M:3, N:7, S:2, P:8, T:1}`.
  `P×I×O×U×L×A×T = 8×5×4×3×1×4×1 =` **`1920`**.

---

## 5. Chiffrement — ROT13

Clé de déchiffrement (« le haut remplace le bas et le bas remplace le haut »). C'est un **ROT13** standard (auto-inverse : chiffrer = déchiffrer).

```
A B C D E F G H I J K L M
N O P Q R S T U V W X Y Z
```

Implémentation de référence (à utiliser côté PWA pour valider/afficher) :

```js
// ROT13 — auto-inverse : rot13(rot13(x)) === x
export const rot13 = (str) =>
  str.replace(/[a-z]/gi, (c) => {
    const base = c <= "Z" ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
  });
```

---

## 6. Pierres peintes & équation mystère

| Pierre | Valeur | Boîte |
|---|---|---|
| CASCADE | 100 | 1 |
| PUY MARY | 45 | 2 |
| GENTIANE | 116 | 3 |
| VACHE | 500 | 4 |
| VOLCAN | 30 | 5 |
| FROMAGE | 20 | 6 |
| MILAN | 300 | 7 |

**Équation** (respecter les priorités : parenthèses → `×` `/` → `+` `-`) :

```
(Milan × Fromage) / Cascade + Vache + (Puy Mary × Volcan) + Gentiane
= (300 × 20) / 100 + 500 + (45 × 30) + 116
= 60 + 500 + 1350 + 116
= 2026   →  code de la boîte 8
```

---

## 7. Phrase finale

Gabarit à trous (rempli par les 7 mots déchiffrés) :

```
________ à ________ ________ de ________. La ________ ________ est au ________. ________ le ________ !
```

Résolution :

> **RETOURNE à TON POINT de DEPART. La DERNIERE BOITE est au COUVENT. DERRIERE le PANNEAU !**

Correspondance mot ↔ boîte d'origine : RETOURNE (5), TON POINT (3), DEPART (2), DERNIERE BOITE (1), COUVENT (6), DERRIERE (4), PANNEAU (7).

→ **Conclusion** : la 8e boîte est **au Couvent, derrière le panneau**, à proximité du point de départ (la Mairie). Son code est `2026` (équation).

---

## 8. Modèle de données

Le JSON canonique est structuré comme suit (champs principaux) :

```
meta                → identité du jeu, secret final, année mystère, compteurs
regles              → ordre libre, intégrité, matériel, responsabilité
outilsNavigation    → modes Google Maps / Cartes IGN
chiffrement         → type ROT13 + table complète
depart              → point de rendez-vous (sans contenu)
boites[]            → 8 entrées (voir ci-dessous)
pierres[]           → liste pierre → valeur → boîte
equationFinale      → libellé, expression, étapes, résultat (2026), boîte ouverte
phraseFinale        → gabarit, texte résolu, composants (mot ↔ boîte)
contacts            → aide, mairie, secours
```

**Schéma d'une boîte (`boites[]`)** :

```jsonc
{
  "numero": 1,
  "id": "eglise-st-beauzire",          // slug stable (routing PWA)
  "nom": "L'Eglise St Beauzire",
  "estFinale": false,                   // true uniquement pour la boîte 8
  "localisation": {
    "plusCode": "7G3Q+F3V",
    "plusCodeComplet": "7G3Q+F3V Trizac",
    "gpsIGN": { "lat": 45.25375, "lon": 2.5376 }  // null pour la boîte 8
  },
  "indiceParcours": "…",                // texte affiché au joueur
  "enigme": {
    "type": "observation",              // observation | morse | rang-alphabet | substitution-produit | equation-pierres
    "…": "…",                           // champs spécifiques au type (source, table, enonce, morse…)
    "solution": "1894"                  // = code (réponse), à NE PAS exposer en clair
  },
  "code": "1894",                       // code du cadenas (4 chiffres)
  "pierre": { "nom": "CASCADE", "valeur": 100 },  // null pour la boîte 8
  "mot": { "chiffre": "QREAVRER OBVGR", "clair": "DERNIERE BOITE" }  // absent pour la boîte 8
}
```

**Invariants à respecter (et tester)** :

- `rot13(boite.mot.chiffre) === boite.mot.clair` pour les boîtes 1 à 7.
- `boite.enigme.solution === boite.code` pour toutes les boîtes.
- Évaluation de `equationFinale.expression` === `equationFinale.resultat` === `2026` === `boites[8].code`.
- Les 7 `phraseFinale.composants` couvrent exactement les boîtes 1 à 7, chacune une fois.
- `pierres[]` est cohérent avec `boites[].pierre`.

---

## 9. Logique applicative pour la PWA

Recommandations d'intégration (la PWA existe déjà — adapter à son architecture) :

**État de progression (à persister localement / offline-first)** :

```ts
type BoxProgress = {
  id: string;
  unlocked: boolean;        // cadenas ouvert (bon code saisi)
  wordRevealed: boolean;    // mot déchiffré relevé
  stoneFound: boolean;      // pierre identifiée
};

type GameState = {
  boxes: Record<string, BoxProgress>;
  phraseSolved: boolean;
  equationSolved: boolean;
  finished: boolean;        // boîte 8 ouverte
};
```

**Validation des codes** : normaliser avant comparaison — `String(saisie).trim()` comparé à `boite.code` (chaînes ; conserver les zéros initiaux comme `3045`/`1012`). Ne pas exposer `enigme.solution` / `code` en clair dans le bundle client : servir la validation via une couche (hash, endpoint, ou comparaison à la volée non listable). Voir « Sécurité » ci-dessous.

**Déblocage de la boîte finale** : `finished` requiert `equationSolved` (code `2026` correct). La PWA peut conditionner l'affichage du *lieu* de la boîte 8 à `phraseSolved` (les 7 mots relevés) pour préserver l'énigme.

**Ordre libre** : ne jamais forcer une séquence sur les boîtes 1–7 ; n'imposer l'ordre que pour la finale.

**Navigation** : générer les liens depuis `localisation` — Google Maps `https://www.google.fr/maps?q=<plusCodeComplet>` ou GPS, et fournir le couple `lat,lon` pour Cartes IGN / géoloc native.

**Sécurité / anti-triche (codes & solutions)** :
- Le JSON ci-joint contient les solutions pour servir de **source de vérité de référence**. Pour une diffusion publique, dériver un artefact client **sans solutions en clair** (ex. stocker des **hashs** des codes, valider la saisie par comparaison de hash) afin d'éviter que les joueurs lisent les réponses dans les sources.
- Conserver `indiceParcours`, `localisation` et `enigme.enonce` côté client (ce sont les indices destinés au joueur) ; retirer `enigme.solution`, `mot.clair` et `code` du build public.

**Accessibilité / robustesse terrain** : prévoir le mode hors-ligne (PWA), l'affichage des contacts d'urgence (`contacts`), et un rappel de la consigne d'intégrité (ne rien emporter).

---

## 10. Contacts & sécurité

- **Aide / informations** : 06.75.94.13.37 (par SMS)
- **Mairie de Trizac** : 04 71 78 60 37
- **Secours (pompiers)** : 18 ou 112

Activité en autonomie, sous l'entière responsabilité des participants. Respecter les lieux et l'intimité des habitants.

---

*Sources : ROADBOOK joueur + fiche de paramètres/solutions. Données vérifiées par recoupement (ROT13, équation = 2026, phrase finale, produit boîte 7 = 1920).*
