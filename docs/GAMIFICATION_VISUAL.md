# Améliorations de gamification et direction visuelle

## Objectif

Transformer la PWA légère en expérience plus marquante sans ajouter de base de données ni de dépendances lourdes.

## Gamification prioritaire, sans backend

1. **Sceaux de Triz**
   - Chaque boîte débloque un sceau visuel : pierre, croix, école, foirail, volcan, mémoire, eau.
   - Implémentation légère : icônes SVG ou emoji, déjà amorcée avec `box.icon` et `visualTag`.

2. **Jauge d’enquête**
   - Remplacer le simple compteur 7/7 par une jauge horizontale “Carnet de Triz”.
   - Chaque fragment validé remplit une case du carnet.

3. **Badges locaux hors-ligne**
   - `Sans filet` : aucune aide utilisée.
   - `Œil de Salers` : aucun code faux.
   - `Gardien des estives` : parcours fini.
   - `Pas de velours` : terminé avec moins de 3 erreurs.
   - Stockage local uniquement dans `localStorage` ou `IndexedDB`.

4. **Mini-récompenses narratives**
   - Après chaque boîte : une phrase de Triz + animation légère de tampon.
   - Pas besoin de vidéo ni de gros média.

5. **Score plus lisible**
   - Afficher le détail en trois lignes : exploration, précision, indices.
   - Ajouter un rang local : Apprenti, Fin limier, Inquistaire, Gardien du Pioulat.

## Direction visuelle

### Univers

- Ambiance : carnet d’enquête auvergnat, papier kraft, pierre volcanique, gentiane, estives.
- Ton : chaleureux, patrimonial, familial, un peu mystérieux.
- Mascotte : Triz avec loupe, cloche de vache, foulard jaune gentiane.

### Palette conseillée

- Pierre volcanique : brun foncé / basalte.
- Papier : crème chaud.
- Estives : vert prairie.
- Gentiane : jaune vif en accent.
- Eau du Pioulat : bleu-vert discret.

### Écrans à rendre plus percutants

1. **Accueil**
   - Grand titre court.
   - Illustration simple de Triz + silhouette de volcan.
   - 4 badges : Pierre, Estives, Volcans, Pioulat.

2. **Carte**
   - Marqueurs personnalisés par thème.
   - Marqueur résolu = tampon vert.
   - Marqueur ouvert = halo jaune.

3. **Fiche boîte**
   - Ajouter `lore`, `localFact`, `fieldMission`.
   - Donner un objectif très clair : “Observe”, “Décode”, “Valide”.

4. **Final**
   - Afficher la phrase finale comme un parchemin.
   - Révélation progressive du secret.
   - Carte de score partageable en capture d’écran.

## Implémenté : révélation du lieu & morphings (V2 visuelle)

Deux mécaniques visuelles sont en place, **100 % CSS, sans dépendance**, avec
respect de `prefers-reduced-motion` et retour haptique mobile (`navigator.vibrate`).

1. **Flou dégressif piloté par le GPS** — chaque boîte porte une photo
   (`image`) et un placeholder léger (`blurDataURL` / LQIP) dans
   `src/data/trizac.ts`. Sur la fiche de la boîte active, le lieu s'affiche
   d'abord très flou et désaturé, puis **se met au point à mesure qu'on s'en
   approche** : la netteté suit la distance (`revealLevel()` dans
   `src/main.ts`). Ouverture = quasi net ; énigme résolue = net + sceau estampillé.
   - Marqueurs Leaflet : halo jaune pulsé quand la boîte est ouverte, pop quand résolue.
   - Photos optionnelles : tant qu'un `.webp` manque dans `public/places/`, le
     LQIP fait l'ambiance. Voir `public/places/README.md`.

2. **Morphing bonne / mauvaise réponse** — à la validation du code ou de l'énigme :
   - **Correct** : la photo claque en net (`focus-snap`), le sceau s'estampille
     (`seal-stamp`), et le mot collecté se compose lettre par lettre façon
     décodage (`scrambleReveal()`).
   - **Faux** : secousse de l'input (`headshake`), l'image « décroche » en flou
     bref (`blur-glitch`), bordure rouge, vibration courte.

Code : `renderPlaceReveal()`, `applyRevealAndFx()`, `revealLevel()`,
`scrambleReveal()` dans `src/main.ts` ; styles en fin de `src/styles.css`.

## À éviter pour rester léger

- Pas de grosses photos embarquées dans la V1.
- Pas de vidéos.
- Pas de librairie d’animation lourde.
- Pas de UI kit.
- Pas de leaderboard global tant qu’il n’y a pas de backend.
