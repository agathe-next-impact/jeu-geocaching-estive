# Tâche Codex suggérée

Améliore ce MVP sans changer son architecture légère.

## Contexte

L'application est une PWA statique pour un jeu de piste géolocalisé à Trizac. Elle utilise Leaflet, des données locales TypeScript et une progression stockée localement. Il ne faut pas ajouter de base de données ni de backend.

## Travail prioritaire

1. Vérifier que le build TypeScript reste strict.
2. Améliorer l'accessibilité des formulaires et boutons.
3. Extraire les gros blocs HTML de `src/main.ts` si cela améliore la lisibilité, mais sans ajouter React/Vue.
4. Ajouter des tests unitaires légers pour :
   - normalisation/hash ;
   - score ;
   - distance GPS ;
   - outils ROT13/Morse/alphabet.
5. Ajouter un bouton d'export/import local de la progression au format JSON.

## Contraintes

- Ne pas ajouter de backend.
- Ne pas ajouter de base de données.
- Ne pas ajouter de dépendance lourde.
- Garder Leaflet.
- Garder le mode démo paramétrable par `.env`.
- Garder une PWA installable.


## Parcours éditorial Trizac

La version actuelle est enrichie avec des sources web locales. Consulte `docs/SOURCES_WEB.md` avant de modifier les faits patrimoniaux et `docs/GAMIFICATION_VISUAL.md` avant d’ajouter des éléments visuels ou ludiques.
