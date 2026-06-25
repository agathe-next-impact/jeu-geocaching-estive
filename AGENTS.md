# Instructions pour Codex

Objectif : maintenir une PWA très légère pour le jeu de piste « Geocaching de l'estive ».

Contraintes fortes :

- Pas de base de données.
- Pas de backend.
- Pas d'authentification.
- Pas de gros framework UI.
- Pas de state manager lourd.
- Données du parcours dans `src/data/trizac.ts`, avec les champs éditoriaux `lore`, `localFact`, `fieldMission`, `icon` et `visualTag`.
- Progression uniquement locale, actuellement en `localStorage`.
- Leaflet pour la carte, mais l'app doit rester utilisable sans tuiles réseau.
- Ne pas exposer les solutions en clair dans l'interface publique hors mode démo.
- Garder la compatibilité mobile et terrain : gros boutons, contraste, peu de dépendances.

Priorité de développement :

1. Fiabilité du parcours terrain.
2. Progression locale robuste.
3. Énigmes et outils d'aide.
4. Mode offline.
5. Score final local.

À ne pas ajouter sans demande explicite :

- Supabase/Firebase.
- Login.
- Classement global.
- Analytics.
- Notifications.
- Animations lourdes.
- Cartographie vectorielle lourde.

Tâches utiles suivantes :

- Remplacer `localStorage` par IndexedDB si la progression grossit.
- Ajouter un export/import local de progression JSON.
- Ajouter un écran de préchargement contrôlé des tuiles si un fournisseur de tuiles l'autorise.
- Séparer les textes éditoriaux dans un JSON dédié si la mairie veut les modifier facilement.


## Parcours éditorial Trizac

La version actuelle est enrichie avec des sources web locales. Consulte `docs/SOURCES_WEB.md` avant de modifier les faits patrimoniaux et `docs/GAMIFICATION_VISUAL.md` avant d’ajouter des éléments visuels ou ludiques.
