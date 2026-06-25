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
 * Parcours éditorial enrichi avec des informations publiques sur Trizac.
 *
 * Important : les codes ci-dessous sont des codes jouables de démonstration.
 * Avant une mise en production, remplace les codes par des indices vérifiés sur le terrain
 * ou par les vrais codes inscrits dans les boîtes physiques.
 */
export const TRIZAC_TRAIL: TrailConfig = {
  id: 'trizac-web-v2',
  name: "Geocaching de l'estive",
  commune: 'Trizac, Cantal · 965 m d’altitude',
  startLabel: 'Mairie de Trizac',
  start: { lat: 45.25341, lng: 2.53819 },
  defaultZoom: 15,
  tagline: 'Une enquête entre pierre romane, estives, vaches Salers et eaux du Pioulat.',
  intro:
    "Triz a trouvé un vieux carnet d'estive. Sept sceaux y manquent : la pierre, la croix, l'école, le foirail, la montagne, la mémoire et l'eau. Retrouve-les pour révéler le secret du village.",
  boxes: [
    {
      id: 'eglise-st-beauzire',
      order: 1,
      name: 'Église Saint-Beauzire',
      plusCode: '7G3Q+F3V',
      point: { lat: 45.25375, lng: 2.5376 },
      radiusMeters: 30,
      unlockCodeHash: '4523540f1504cd17100c4835e85b7eefd49911580f8efff0599a8f283be6b9e3',
      icon: '⛪',
      visualTag: 'Pierre romane',
      image: '/places/eglise-st-beauzire.webp',
      imageAlt: 'Façade romane et porche de l’église Saint-Beauzire de Trizac',
      blurDataURL: lqip('6b4f37', 'c9b48f'),
      lore:
        "Premier sceau : la pierre. Triz commence l’enquête là où le village garde sa mémoire la plus ancienne.",
      localFact:
        "L’église Saint-Beauzire est décrite comme une église romane auvergnate ; le grand porche est précédé d’un escalier semi-circulaire de 17 degrés.",
      fieldMission:
        'Compte les marches du porche depuis l’espace public. Le code de démonstration est ce nombre.',
      riddle: {
        type: 'rot13',
        title: 'La bénédiction de la pierre',
        prompt:
          "Déchiffre au ROT13 le message GVEM, puis saisis le mot obtenu pour récupérer le premier fragment.",
        answerHash: 'ac8d5d432599f3fde7203f90f30655e95e8996a9720701676ceaf88b9bc88c6b',
        collectedWord: 'TRIZ',
        hints: [
          'Le ROT13 décale chaque lettre de 13 positions.',
          'G devient T, V devient I, E devient R, M devient Z.',
          'Réponse attendue : TRIZ.'
        ]
      }
    },
    {
      id: 'croix-de-bethleem',
      order: 2,
      name: 'Croix de Bethléem',
      plusCode: '7G3R+CPV',
      point: { lat: 45.25362, lng: 2.54179 },
      radiusMeters: 30,
      unlockCodeHash: '23bda7e892e72810f5815bdefb5226930d70f7bd532ec0ca94d02126d97005f5',
      icon: '✚',
      visualTag: 'Croix & chemins',
      image: '/places/croix-de-bethleem.webp',
      imageAlt: 'Croix de pierre au carrefour du bourg de Trizac',
      blurDataURL: lqip('5c6b3a', 'b9c79a'),
      lore:
        'Deuxième sceau : le carrefour. La croix sert de repère à ceux qui traversent le bourg et à ceux qui savent lever les yeux.',
      localFact:
        'Trizac est un village de montagne installé au cœur du Parc naturel régional des Volcans d’Auvergne, entouré de prairies et de panoramas ouverts.',
      fieldMission:
        'Observe la croix et son environnement. Le code de démonstration est le mot CROIX.',
      riddle: {
        type: 'observation',
        title: 'Le serment du carrefour',
        prompt:
          "Triz te pose une question simple : que fait-elle avec le secret du village ? Saisis le verbe.",
        answerHash: 'bb97bf8d000ba81e56eccefe7e3670d8b15b666203ab95250b1568ac19b554d0',
        collectedWord: 'GARDE',
        hints: [
          'Le mot complète : Triz ___ le secret.',
          'C’est un verbe qui signifie protéger.',
          'Réponse attendue : GARDE.'
        ]
      }
    },
    {
      id: 'ancienne-ecole-garcons',
      order: 3,
      name: 'Ancienne école de garçons',
      plusCode: '7G3Q+2G9',
      point: { lat: 45.25255, lng: 2.53885 },
      radiusMeters: 30,
      unlockCodeHash: '2f1d593cd98cb5bf81eb9d880221122342784ac5fb7f41f2b137006bafc92e39',
      icon: '✏️',
      visualTag: 'École & altitude',
      image: '/places/ancienne-ecole-garcons.webp',
      imageAlt: 'Ancienne école de garçons de Trizac',
      blurDataURL: lqip('7a6a4a', 'd9cba8'),
      lore:
        'Troisième sceau : la leçon. Le vieux village devient une salle de classe à ciel ouvert.',
      localFact:
        'La commune indique que le bourg est en moyenne à 960 m d’altitude ; la page d’accueil communale présente Trizac comme niché à 965 m.',
      fieldMission:
        'Retrouve l’altitude affichée ou utilise la valeur du panneau/mairie. Le code de démonstration est 965.',
      riddle: {
        type: 'alphabet',
        title: 'La dictée des rangs',
        prompt:
          'Convertis les rangs 12 · 5 en lettres. Ignore les espaces et saisis le mot obtenu.',
        answerHash: '4c85226bf4430ba6d64181ba5423e872465d0b4632eddc92d7656b3485921545',
        collectedWord: 'LE',
        hints: [
          'A = 1, B = 2, C = 3…',
          '12 donne L, 5 donne E.',
          'Réponse attendue : LE.'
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
      unlockCodeHash: '5d4f86005dc86150678e655ed8ba018c21345d32594024d3118ab6f3c0a40389',
      icon: '🐂',
      visualTag: 'Estives & Salers',
      image: '/places/foirail.webp',
      imageAlt: 'Foirail de Trizac et estives environnantes',
      blurDataURL: lqip('4e6f37', 'b08a5a'),
      lore:
        'Quatrième sceau : les bêtes rouges. Ici, l’enquête bascule vers les estives, les troupeaux et les foires rurales.',
      localFact:
        'Le plateau de Trizac est décrit comme un paysage d’estives avec burons, murs de pierre sèche et troupeaux de Salers et d’Aubrac de mai à octobre.',
      fieldMission:
        'Cherche autour du foirail les signes de l’élevage. Le code de démonstration est SALERS.',
      riddle: {
        type: 'observation',
        title: 'Le marché des murmures',
        prompt:
          'Le foirail te donne un mot : ce que tout enquêteur cherche à percer. Saisis ce mot.',
        answerHash: '0917b13a9091915d54b6336f45909539cce452b3661b21f386418a257883b30a',
        collectedWord: 'SECRET',
        hints: [
          'C’est ce que Triz cache depuis le début.',
          'Le mot commence par S.',
          'Réponse attendue : SECRET.'
        ]
      }
    },
    {
      id: 'route-des-montagnes',
      order: 5,
      name: 'Route des Montagnes',
      plusCode: '6HV3+F94',
      point: { lat: 45.24363, lng: 2.55346 },
      radiusMeters: 35,
      unlockCodeHash: '77f2e4b374a0fc33e9372bef052e90c6a14c1910d04213fb401aa14973f92fbc',
      icon: '🌋',
      visualTag: 'Volcans du Cantal',
      image: '/places/route-des-montagnes.webp',
      imageAlt: 'Reliefs volcaniques du Cantal vers le Puy Mary',
      blurDataURL: lqip('3a3530', '8a93a0'),
      lore:
        'Cinquième sceau : la montagne. Les reliefs autour de Trizac rappellent que l’enquête se déroule sur les terres volcaniques du Cantal.',
      localFact:
        'Destination Haut Cantal présente le territoire comme bordé par le Puy Mary, classé Grand Site de France et emblématique des monts du Cantal.',
      fieldMission:
        'Oriente-toi vers les hauteurs. Le code de démonstration est PUY MARY.',
      riddle: {
        type: 'morse',
        title: 'Signal depuis le Puy Mary',
        prompt:
          'Décode le message Morse -.. . ... puis saisis le mot trouvé.',
        answerHash: 'd9c686f738d715d873f7d8f9d245b1f10c7869564cf8440205b4c7a343339159',
        collectedWord: 'DES',
        hints: [
          'Chaque groupe Morse correspond à une lettre.',
          '-.. = D, . = E, ... = S.',
          'Réponse attendue : DES.'
        ]
      }
    },
    {
      id: 'chemin-du-calvaire',
      order: 6,
      name: 'Chemin du Calvaire',
      plusCode: '6GVP+QG7',
      point: { lat: 45.24442, lng: 2.53631 },
      radiusMeters: 35,
      unlockCodeHash: 'b00353671fe7a6c66f0ffbb865f192c586a8784701b2ce5ecf0838cd7f0ede0b',
      icon: '🧭',
      visualTag: 'Mémoire rurale',
      image: '/places/chemin-du-calvaire.webp',
      imageAlt: 'Chemin du Calvaire et chapelles autour de Trizac',
      blurDataURL: lqip('55584a', 'aab0a0'),
      lore:
        'Sixième sceau : la mémoire. Le chemin relie les traces spirituelles et rurales qui entourent le bourg.',
      localFact:
        'Des itinéraires de randonnée autour de Trizac mettent en avant l’église Saint-Beauzire et les chapelles de Lieuchy et de la Chassagne.',
      fieldMission:
        'Pense au thème des trois édifices religieux. Le code de démonstration est 3 EGLISES.',
      riddle: {
        type: 'substitution',
        title: 'La clé des estives',
        prompt:
          'Avec la clé 5=E, 19=S, 20=T, 9=I, 22=V, 5=E, 19=S, transforme 5-19-20-9-22-5-19.',
        answerHash: '998dd6200482477752b75332827494bde84583726c5defbfe1e540014bccb821',
        collectedWord: 'ESTIVES',
        hints: [
          'Utilise chaque nombre comme rang de lettre.',
          'Le mot désigne les pâturages d’altitude.',
          'Réponse attendue : ESTIVES.'
        ]
      }
    },
    {
      id: 'plan-eau-pioulat',
      order: 7,
      name: "Plan d’Eau du Pioulat",
      plusCode: '6GWP+XFM',
      point: { lat: 45.24745, lng: 2.53616 },
      radiusMeters: 35,
      unlockCodeHash: 'fbe78fe9089bb8899502ccb02d4405d740e9f94c8d9e1d51b3013920c6ff1746',
      icon: '💧',
      visualTag: 'Eau & détente',
      image: '/places/plan-eau-pioulat.webp',
      imageAlt: 'Plan d’eau du Pioulat au cœur de Trizac',
      blurDataURL: lqip('2f6f6a', '9ecbd0'),
      lore:
        'Septième sceau : l’eau. Triz termine sa boucle au Pioulat, là où le village se reflète dans l’étang.',
      localFact:
        'Le Plan d’Eau du Pioulat est situé au cœur du village, alimenté par le ruisseau de Civier ; la baignade y est autorisée mais non surveillée et la pêche y est possible.',
      fieldMission:
        'Repère le nom du ruisseau qui alimente le plan d’eau. Le code de démonstration est CIVIER.',
      riddle: {
        type: 'image',
        title: 'La pierre du Pioulat',
        prompt:
          'La dernière pierre peinte montre l’eau du village. Saisis les deux mots qui terminent la phrase finale.',
        answerHash: '46c14f81e9701ee50d798793c31776ac9e3f480fc4da050606b5e94d980a72aa',
        collectedWord: 'DU PIOULAT',
        hints: [
          'Le lieu complet est le Plan d’Eau du Pioulat.',
          'Il manque “du …”.',
          'Réponse attendue : DU PIOULAT.'
        ]
      }
    }
  ],
  final: {
    phraseAnswerHash: 'faf980559b1a425dfc8666bfafdafa384c5492b26b3480e1ad800d8a0810c0c8',
    codeMystereHash: '73475cb40a568e8da8a045ced110137e159f890ac4da883b6b17dc651b3a8049',
    equationLabel: '(Milan × Fromage) / Cascade + Vache + (Puy Mary × Volcan) + Gentiane',
    story:
      'Quand les sept fragments sont réunis, Triz révèle que le vrai trésor est le lien entre le bourg, les estives, la pierre et l’eau.'
  }
};
