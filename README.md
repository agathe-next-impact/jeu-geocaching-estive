# Geocaching de l'estive — PWA légère

MVP statique pour le parcours de Trizac : **Leaflet + TypeScript + fichiers locaux + progression locale**, sans base de données et sans backend.

## Ce qui est inclus

- PWA installable.
- Carte Leaflet avec marqueurs des 7 boîtes.
- Géolocalisation navigateur.
- Vérification de proximité GPS côté client (obligatoire : les boîtes ne s’ouvrent que sur place).
- Énigmes configurées dans `src/data/trizac.ts`.
- Outils simples : ROT13, Morse, rangs alphabétiques.
- Carnet de progression en `localStorage`.
- Score local : boîtes, indices, tentatives, final, bonus temps.
- Service Worker minimal : cache applicatif + cache au fil de l’eau.

## Ce qui n'est volontairement pas inclus

- Base de données.
- Authentification.
- Back-office.
- Classement global.
- Statistiques mairie.
- Anti-triche serveur.

Cette version privilégie un MVP très léger et jouable sur un seul téléphone.


### Erreur `ETIMEDOUT` vers `packages.applied-caas...`

Si `npm install` tente de télécharger depuis `packages.applied-caas-gateway1.internal.api.openai.org`, supprime l'ancien verrou généré dans l'environnement OpenAI :

```powershell
Remove-Item package-lock.json -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force node_modules -ErrorAction SilentlyContinue
npm config set registry https://registry.npmjs.org/
npm cache verify
npm install
```

Cette archive corrigée ne contient plus `package-lock.json` ni `node_modules`. NPM recréera un verrou propre avec le registry public.

## Lancer en local

```bash
npm install
npm run dev
```

Ouvre ensuite l'URL affichée par Vite. Aucun fichier `.env` n'est nécessaire : la
seule variable est `VITE_TILE_URL` (fond de carte), optionnelle et à fournir via les
variables d'environnement de l'hébergeur — pas via un `.env` committé.

> Pour tester l'ouverture des boîtes hors terrain, autorise la géolocalisation et
> simule une position proche d'une boîte avec les outils du navigateur (onglet
> *Sensors* / *Location* des DevTools). Il n'y a plus de « mode démo » contournant le GPS.

## Build de production

```bash
npm run build
npm run preview
```

La sortie statique est générée dans `dist/`.

## Codes de remplissage (à remplacer avant mise en service)

Les vrais codes terrain ne sont pas dans le cahier des charges. L'app valide donc
des **codes provisoires** à remplacer par les vrais codes des boîtes physiques (voir
« Remplacer les codes et réponses » plus bas). Le mode démo a été retiré : en jeu,
ces codes ne s'utilisent que sur place, GPS activé. Ce tableau ne sert qu'à l'opérateur.

| Boîte | Code provisoire | Réponse |
|---|---|---|
| Église Saint-Beauzire | `17` | `TRIZ` |
| Croix de Bethléem | `CROIX` | `GARDE` |
| Ancienne école de garçons | `965` | `LE` |
| Le Foirail | `SALERS` | `SECRET` |
| Route des Montagnes | `PUY MARY` | `DES` |
| Chemin du Calvaire | `3 EGLISES` | `ESTIVES` |
| Plan d’Eau du Pioulat | `CIVIER` | `DU PIOULAT` |

Phrase finale provisoire :

```txt
TRIZ GARDE LE SECRET DES ESTIVES DU PIOULAT
```

Valeurs provisoires pour obtenir le code mystère `42` :

```txt
Milan = 2
Fromage = 6
Cascade = 3
Vache = 5
Puy Mary = 4
Volcan = 5
Gentiane = 13
```

## Remplacer les codes et réponses

Les validations utilisent des SHA-256 des valeurs **normalisées** (majuscules, accents
supprimés, espaces nettoyés). Il faut donc coller le *hash* du code, pas le code en clair.

### Recommandé : le script `scripts/hash-codes.mjs`

Il calcule tous les hash d'un coup, avec la **même normalisation que l'app** (auto-test
intégré), et imprime les lignes prêtes à coller :

```bash
cp scripts/codes.example.json scripts/codes.json   # codes.json est ignoré par git
# renseigne tes vrais codes dans scripts/codes.json
node scripts/hash-codes.mjs
```

Puis copie les champs `unlockCodeHash`, `answerHash`, `phraseAnswerHash` et
`codeMystereHash` affichés dans `src/data/trizac.ts`.

### À la main (un code)

Dans la console du navigateur : `__inquistaire.normalizeInput('Éxemple')`. Ou en Node :

```bash
node -e "const c=require('crypto'); const v='MON CODE'.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').trim().toUpperCase().replace(/\\s+/g,' '); console.log(c.createHash('sha256').update(v).digest('hex'))"
```

## Notes offline

La PWA fonctionne offline pour l'interface, les textes, les énigmes et la progression locale après un premier chargement.

Le fond de carte dépend du fournisseur de tuiles. Pour un vrai mode terrain robuste, prévoir soit :

1. un pack limité de tuiles préchargées ;
2. un fond statique très simple ;
3. un fallback assumé en mode distance + GPS si les tuiles ne chargent pas.

## Déploiement statique

Après `npm run build`, déploie le dossier `dist/` sur Netlify, Vercel, GitHub Pages, Cloudflare Pages ou un hébergement municipal statique.


## Parcours enrichi avec sources web

Cette version inclut une couche éditoriale plus locale dans `src/data/trizac.ts` : `lore`, `localFact`, `fieldMission`, `icon` et `visualTag`.

Les sources et les notes de design sont dans :

- `docs/SOURCES_WEB.md`
- `docs/GAMIFICATION_VISUAL.md`

Les coordonnées restent celles du cahier des charges initial. Les textes sont inspirés de sources publiques sur Trizac, mais les codes doivent être validés sur le terrain avant publication.
