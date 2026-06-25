# Photos des lieux

Dépose ici les **vraies photos** des 7 lieux du parcours. Tant qu'un fichier est
absent, l'app affiche automatiquement le placeholder flou (LQIP) défini dans
`src/data/trizac.ts` : rien ne casse, l'ambiance reste là.

## Fichiers attendus

| Fichier                          | Lieu                       |
| -------------------------------- | -------------------------- |
| `eglise-st-beauzire.webp`        | Église Saint-Beauzire      |
| `croix-de-bethleem.webp`         | Croix de Bethléem          |
| `ancienne-ecole-garcons.webp`    | Ancienne école de garçons  |
| `foirail.webp`                   | Le Foirail                 |
| `route-des-montagnes.webp`       | Route des Montagnes        |
| `chemin-du-calvaire.webp`        | Chemin du Calvaire         |
| `plan-eau-pioulat.webp`          | Plan d'Eau du Pioulat      |

Les noms correspondent au champ `image` de chaque boîte (`src/data/trizac.ts`).
Pour en changer, édite le champ `image` correspondant.

## Contraintes (PWA légère, terrain, offline)

- **Format** : WebP, ratio **16:9**, largeur ~**1280 px**, qualité 70–78.
- **Poids cible** : **20–45 Ko** par photo (ne pas embarquer de JPEG lourds).
- **Droits** : n'utilise que des photos libres de droits ou prises sur place.
  Pistes : Wikimedia Commons (église Saint-Beauzire), photos personnelles,
  banque municipale. Voir `docs/SOURCES_WEB.md`.

## Génération automatique (optionnel)

Place tes photos sources (JPEG/PNG, n'importe quelle taille) dans
`scripts/photos-src/` en respectant les noms ci-dessus, puis :

```bash
npm i -D sharp      # uniquement la 1re fois
node scripts/optimize-photos.mjs
```

Le script écrit les `.webp` optimisés ici et imprime, pour chaque image, une
ligne `blurDataURL` LQIP réelle (extraite de la photo) à coller dans
`src/data/trizac.ts` si tu veux un placeholder fidèle à la vraie image.

## Offline

Le service worker (`public/sw.js`) met les images en cache au premier
chargement : une photo vue une fois reste disponible hors-ligne. Le LQIP inline,
lui, ne nécessite jamais de réseau.
