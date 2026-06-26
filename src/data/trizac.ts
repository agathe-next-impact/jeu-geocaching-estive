import type { TrailConfig } from '../types';

/**
 * Génère un placeholder LQIP ultra-léger (SVG inline, ~200 octets) : un dégradé
 * sol/ciel à deux teintes. Une fois flouté et agrandi, il évoque l'ambiance du
 * lieu en attendant — ou à défaut — la vraie photo déposée dans `public/places/`.
 * Couleurs en hexadécimal sans `#`. `ground` = bas, `sky` = haut.
 */
const lqip = (ground: string, sky: string): string =>
  `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='9' preserveAspectRatio='none'%3E%3Crect width='16' height='9' fill='%23${ground}'/%3E%3Crect width='16' height='5' fill='%23${sky}'/%3E%3C/svg%3E`;

/**
 * Parcours « L'Inquistaire Auvernhat » à Trizac (Cantal).
 *
 * Données canoniques : `docs/trizac-geocaching.data.json` (cf. `docs/GEOCACHING-TRIZAC.md`).
 *
 * Chaque boîte est protégée par un cadenas à 4 chiffres (énigme de terrain :
 * observation / morse / rang-alphabet / substitution). Une fois ouverte, le
 * joueur y trouve un mot chiffré en ROT13 qu'il déchiffre pour reconstituer
 * la phrase finale. Les pierres peintes (une par boîte) servent à l'équation
 * mystère dont le résultat (2026) ouvre la 8e boîte au Couvent.
 *
 * Sécurité : les codes et réponses ne sont JAMAIS stockés en clair dans le
 * bundle. Seuls les hashs SHA-256 (normalisés, voir `src/lib/hash.ts`) sont
 * embarqués côté client.
 */
export const TRIZAC_TRAIL: TrailConfig = {
  id: 'trizac-inquistaire-v1',
  name: "L'Inquistaire Auvernhat",
  commune: 'Trizac, Cantal · Auvergne',
  startLabel: 'Mairie de Trizac (point de départ)',
  start: { lat: 45.25341, lng: 2.53819 },
  defaultZoom: 15,
  tagline: 'Suis Triz la vache de Trizac, déchiffre 7 mots et trouve la dernière boîte.',
  intro:
    "Triz t'emmène de cachette en cachette à travers le village. À chaque boîte : un cadenas à ouvrir, un mot en ROT13 à déchiffrer, une pierre peinte à noter. La phrase finale révèle où se cache la dernière boîte ; l'équation des pierres en donne le code.",
  boxes: [
    {
      id: 'eglise-st-beauzire',
      order: 1,
      name: "L'Église Saint-Beauzire",
      plusCode: '7G3Q+F3V',
      point: { lat: 45.25375, lng: 2.5376 },
      radiusMeters: 30,
      unlockCodeHash: '12fb7b835d44de11f6cf0365cd49304d84fe9eeff9fdcd21330f8fcd9eaf1b81',
      icon: '⛪',
      visualTag: 'Pierre romane · CASCADE',
      image: '/places/eglise-st-beauzire.webp',
      imageAlt: 'Façade romane et porche de l’église Saint-Beauzire de Trizac',
      blurDataURL: lqip('6b4f37', 'c9b48f'),
      lore:
        "Première étape : la pierre. L'église romane de Trizac garde la mémoire la plus ancienne du village.",
      localFact:
        "Dans la boîte tu trouveras une pierre peinte motif CASCADE : note la valeur peinte dessus, elle te servira pour l'équation finale.",
      fieldMission:
        "Avant la boîte, emprunte l'allée des jardins (vers 7G3P+5PP) et observe les murs : tu y trouveras le code à 4 chiffres du cadenas.",
      riddle: {
        type: 'rot13',
        title: 'Le mot de l’église',
        prompt:
          "Dans la boîte, tu as trouvé un mot chiffré : QREAVRER OBVGR. Déchiffre-le en ROT13 (chaque lettre est décalée de 13 positions) puis saisis le mot clair.",
        answerHash: '07c07c012938b3734b2064a0700516010f311c856dd17838a73cff3e9436b7fd',
        collectedWord: 'DERNIERE BOITE',
        hints: [
          "Outil ROT13 ci-dessous : colle QREAVRER OBVGR, clique « Déchiffrer ».",
          "ROT13 est auto-inverse : appliquer deux fois redonne le texte d'origine.",
          "Deux mots, 7 et 5 lettres : DERNIERE puis BOITE."
        ]
      }
    },
    {
      id: 'croix-de-bethleem',
      order: 2,
      name: 'La Croix de Bethléem',
      plusCode: '7G3R+CPV',
      point: { lat: 45.25362, lng: 2.54179 },
      radiusMeters: 30,
      unlockCodeHash: 'c73c63198a1338f0d19547e3d07db9dc25babedc30ae35b80426d48afe73624c',
      icon: '✚',
      visualTag: 'Carrefour · PUY MARY',
      image: '/places/croix-de-bethleem.webp',
      imageAlt: 'Croix de pierre au carrefour du bourg de Trizac',
      blurDataURL: lqip('5c6b3a', 'b9c79a'),
      lore:
        "Deuxième étape : le carrefour. Au cœur du bourg, la croix indique à Triz le bon chemin.",
      localFact:
        "Dans la boîte tu trouveras une pierre peinte motif PUY MARY (le sommet emblématique du Cantal) : note la valeur peinte dessus pour l'équation finale.",
      fieldMission:
        "En route, prends la rue du Lavoir puis la rue de Lachamp. Sur le chemin, l'enseigne du café affiche le code à 4 chiffres (aucun chiffre n'y est doublé).",
      riddle: {
        type: 'rot13',
        title: 'Le mot du carrefour',
        prompt:
          "Mot chiffré trouvé dans la boîte : QRCNEG. Déchiffre-le en ROT13 et saisis le mot clair.",
        answerHash: 'c307092200be8d7b556fd640e62df52d6610c5ea63e7273e21f6c210c48fddb4',
        collectedWord: 'DEPART',
        hints: [
          "Q décalé de 13 → D ; R → E ; …",
          "Le mot a 6 lettres et désigne l'origine du parcours.",
          'Réponse attendue : DEPART.'
        ]
      }
    },
    {
      id: 'ancienne-ecole-garcons',
      order: 3,
      name: "L'Ancienne école de garçons",
      plusCode: '7G3Q+2G9',
      point: { lat: 45.25255, lng: 2.53885 },
      radiusMeters: 30,
      unlockCodeHash: 'fb4a379d44cab4220bc5596ffa1f8eb9b169ba098d2c98b20d110881c92b9299',
      icon: '🏫',
      visualTag: 'École & estive · GENTIANE',
      image: '/places/ancienne-ecole-garcons.webp',
      imageAlt: "Ancienne école de garçons de Trizac",
      blurDataURL: lqip('7a6a4a', 'd9cba8'),
      lore:
        "Troisième étape : la leçon. L'ancienne école devient une salle de classe à ciel ouvert.",
      localFact:
        "Dans la boîte tu trouveras une pierre peinte motif GENTIANE (la grande fleur jaune des estives) : note la valeur peinte dessus pour l'équation finale.",
      fieldMission:
        "Passe par « Le Garage » puis descends la rue de l'Estive avant de rejoindre la rue des arcades. Sur les murs de la rue de l'Estive, le code à 4 chiffres est encadré par les lettres RF.",
      riddle: {
        type: 'rot13',
        title: "Le mot de l'école",
        prompt:
          "Mot chiffré trouvé dans la boîte : GBA CBVAG. Déchiffre-le en ROT13 (deux mots) et saisis le résultat.",
        answerHash: '90121ba2fe1aed2f86084584728be3d007b339c203cba21f4c335afa4e37e2d1',
        collectedWord: 'TON POINT',
        hints: [
          'G → T ; B → O ; N → A ; …',
          "L'expression complète une phrase : « … de départ ».",
          'Réponse attendue : TON POINT.'
        ]
      }
    },
    {
      id: 'foirail',
      order: 4,
      name: 'Le Foirail',
      plusCode: '7G2R+45C',
      point: { lat: 45.25032, lng: 2.54046 },
      radiusMeters: 30,
      unlockCodeHash: '165940940a02a187e4463ff467090930038c5af8fc26107bf301e714f599a1da',
      icon: '🐄',
      visualTag: 'Foirail · VACHE',
      image: '/places/foirail.webp',
      imageAlt: 'Foirail de Trizac et estives environnantes',
      blurDataURL: lqip('4e6f37', 'b08a5a'),
      lore:
        "Quatrième étape : les bêtes rouges. Ici, on parlait Salers, Aubrac et marchés d'estive.",
      localFact:
        "Dans la boîte tu trouveras une pierre peinte motif VACHE : note la valeur peinte dessus pour l'équation finale (elle pèse lourd dans le calcul).",
      fieldMission:
        "Monte tout en haut du foirail (les 3 arbres, l'ancien abreuvoir), puis continue quelques mètres vers la route des montagnes jusqu'à l'intersection. Le code à 4 chiffres se lit sur les panneaux : Valette précède Collandre.",
      riddle: {
        type: 'rot13',
        title: 'Le mot du foirail',
        prompt:
          "Mot chiffré trouvé dans la boîte : QREEVRER. Déchiffre-le en ROT13 et saisis le mot clair.",
        answerHash: '30e0cd8b0de31d87d7a02053772af18d9b5b1e7132057f5bf8679f23877c43ee',
        collectedWord: 'DERRIERE',
        hints: [
          'Q → D ; R → E ; …',
          "Le mot indique une position (opposé de « devant »).",
          'Réponse attendue : DERRIERE.'
        ]
      }
    },
    {
      id: 'route-des-montagnes',
      order: 5,
      name: 'La Route des Montagnes',
      plusCode: '6HV3+F94',
      point: { lat: 45.24363, lng: 2.55346 },
      radiusMeters: 35,
      unlockCodeHash: 'def76dbc0fbda59d0f25cca46cc3e7edca6d5a37179cf795327ff05ede3ff4a4',
      // Option d'aide : décoder le Morse sans légende sous la main est ardu.
      // Le joueur peut révéler le code, mais paie 100 pts (la boîte tombe à son
      // score plancher, 20 pts).
      cadenasReveal: { penalty: 100, code: '5398' },
      icon: '🌋',
      visualTag: 'Volcans · VOLCAN',
      image: '/places/route-des-montagnes.webp',
      imageAlt: 'Reliefs volcaniques du Cantal vers le Puy Mary',
      blurDataURL: lqip('3a3530', '8a93a0'),
      lore:
        "Cinquième étape : la montagne. Triz t'emmène sur les contreforts volcaniques du Cantal.",
      localFact:
        "Dans la boîte tu trouveras une pierre peinte motif VOLCAN (les monts du Cantal ne sont jamais loin) : note la valeur peinte dessus pour l'équation finale.",
      fieldMission:
        "Énigme spéciale : la boîte porte une légende en code Morse (correspondance chiffres ↔ Morse). Décode les 4 groupes Morse imprimés pour obtenir le code à 4 chiffres.",
      riddle: {
        type: 'rot13',
        title: 'Le mot de la montagne',
        prompt:
          "Mot chiffré trouvé dans la boîte : ERGBHEAR. Déchiffre-le en ROT13 et saisis le mot clair.",
        answerHash: 'fce73e47debe89cd477dfc1e38496c9a3780296c683517803fff492eec85ac65',
        collectedWord: 'RETOURNE',
        hints: [
          'E → R ; R → E ; G → T ; …',
          "Verbe à l'impératif, 8 lettres : ce que la phrase finale te demande de faire.",
          'Réponse attendue : RETOURNE.'
        ]
      }
    },
    {
      id: 'chemin-du-calvaire',
      order: 6,
      name: 'Le Chemin du Calvaire',
      plusCode: '6GVP+QG7',
      point: { lat: 45.24442, lng: 2.53631 },
      radiusMeters: 35,
      unlockCodeHash: '1d2db6db4635c05a0902d6f8cb10be58a924c34dee511ee6fa1b2d819eac3c02',
      icon: '🧭',
      visualTag: 'Mémoire & sentier · FROMAGE',
      image: '/places/chemin-du-calvaire.webp',
      imageAlt: 'Chemin du Calvaire et chapelles autour de Trizac',
      blurDataURL: lqip('55584a', 'aab0a0'),
      lore:
        "Sixième étape : la mémoire. Le sentier relie les traces spirituelles et rurales autour du bourg.",
      localFact:
        "Dans la boîte tu trouveras une pierre peinte motif FROMAGE (Cantal, Salers, Bleu d'Auvergne : choisis ton camp) : note la valeur peinte dessus pour l'équation finale.",
      fieldMission:
        "Depuis la boîte 5, à l'intersection prends à droite et redescends par « Chavaroche » jusqu'à la route de Mauriac. Traverse, prends le chemin en face. Énigme spéciale du cadenas : « Le CODE est C0DE quand chaque lettre numérotée est à sa place dans l'alphabet — attention à l'intrus ! »",
      riddle: {
        type: 'rot13',
        title: 'Le mot du calvaire',
        prompt:
          "Mot chiffré trouvé dans la boîte : PBHIRAG. Déchiffre-le en ROT13 et saisis le mot clair.",
        answerHash: '239dad7f159bc1aec8e2d7c5aaf9bbfe0716329a4b7b0fa39a6b582aebb19295',
        collectedWord: 'COUVENT',
        hints: [
          'P → C ; B → O ; H → U ; …',
          'Le mot désigne un édifice religieux, 7 lettres.',
          'Réponse attendue : COUVENT.'
        ]
      }
    },
    {
      id: 'plan-eau-pioulat',
      order: 7,
      name: "Le Plan d'Eau du Pioulat",
      plusCode: '6GWP+XFM',
      point: { lat: 45.24745, lng: 2.53616 },
      radiusMeters: 35,
      unlockCodeHash: '6b5f40c09215713a1fa83ea2de2adcae17e605b8958a2d7379e15b561687ee8f',
      // Option d'aide : la substitution × produit (PIOULAT → 8×5×4×3×1×4×1)
      // demande de retrouver le nom du lieu puis d'appliquer la table de
      // lettres présente sur la boîte. Coûteux mentalement → reveal payant.
      cadenasReveal: { penalty: 100, code: '1920' },
      icon: '💧',
      visualTag: 'Étang & ciel · MILAN',
      image: '/places/plan-eau-pioulat.webp',
      imageAlt: "Plan d'eau du Pioulat au cœur de Trizac",
      blurDataURL: lqip('2f6f6a', '9ecbd0'),
      lore:
        "Septième étape : l'eau. Le Pioulat reflète le village et clôt la boucle.",
      localFact:
        "Dans la boîte tu trouveras une pierre peinte motif MILAN (l'oiseau qui plane au-dessus des étangs) : note la valeur peinte dessus pour l'équation finale.",
      fieldMission:
        "Énigme du cadenas : trouve le nom du plan d'eau (PIOULAT), puis multiplie la valeur de chaque lettre selon la table fournie sur la boîte. Le produit est ton code à 4 chiffres.",
      riddle: {
        type: 'rot13',
        title: "Le mot de l'eau",
        prompt:
          "Mot chiffré trouvé dans la boîte : CNAARNH. Déchiffre-le en ROT13 et saisis le mot clair.",
        answerHash: '6f752cb72ac84a592557d44dcb45ae54e530837c22a0f9e591458118043c7df0',
        collectedWord: 'PANNEAU',
        hints: [
          'C → P ; N → A ; …',
          "Le mot désigne ce qu'on lit au bord d'une route, 7 lettres.",
          'Réponse attendue : PANNEAU.'
        ]
      }
    }
  ],
  final: {
    phraseAnswerHash: '0378ef9b3b74ff89581ed4ccc0242438ab9b6827774889c5a22c2ce7544b1115',
    codeMystereHash: '158a323a7ba44870f23d96f1516dd70aa48e9a72db4ebb026b0a89e212a208ab',
    equationLabel: '(Milan × Fromage) / Cascade + Vache + (Puy Mary × Volcan) + Gentiane',
    // Mots de liaison + ponctuation entre les 7 fragments à placer.
    // Structure : c[0] + slot1 + c[1] + slot2 + ... + slot7 + c[7].
    //   slot1 = RETOURNE, slot2 = TON POINT, slot3 = DEPART,
    //   slot4 = DERNIERE BOITE, slot5 = COUVENT, slot6 = DERRIERE, slot7 = PANNEAU.
    phraseConnectors: ['', ' à ', ' de ', '. La ', ' est au ', '. ', ' le ', ' !'],
    story:
      "Quand les 7 mots sont déchiffrés, la phrase finale révèle l'emplacement de la 8e boîte. L'équation des pierres donne son code. À l'intérieur t'attend le secret de Triz."
  }
};
