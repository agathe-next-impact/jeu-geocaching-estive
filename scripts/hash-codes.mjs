// Génère les empreintes SHA-256 des vrais codes à coller dans src/data/trizac.ts.
//
// Pourquoi : l'app ne stocke pas les codes en clair, mais leur hash SHA-256
// (calculé sur la forme NORMALISÉE). Ce script applique exactement la même
// normalisation que src/lib/hash.ts, pour éviter le piège « le code marche en
// tête mais ne valide jamais sur le terrain » (accents, espaces, casse).
//
// Usage :
//   cp scripts/codes.example.json scripts/codes.json   (codes.json est ignoré par git)
//   # renseigne tes vrais codes dans scripts/codes.json
//   node scripts/hash-codes.mjs
//   # copie-colle les lignes affichées dans src/data/trizac.ts

import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// ⚠️ Doit rester IDENTIQUE à normalizeInput() de src/lib/hash.ts.
function normalizeInput(value) {
  return String(value)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[.,;:!?'"`()\[\]{}]/g, ' ')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

function sha256Hex(value) {
  return createHash('sha256').update(Buffer.from(normalizeInput(value), 'utf8')).digest('hex');
}

// Auto-test : recalcule des hash actuels de trizac.ts. S'ils correspondent, ce
// script hache EXACTEMENT comme l'app. Sinon, la normalisation a divergé.
const SELF_TEST = [
  ['17', '4523540f1504cd17100c4835e85b7eefd49911580f8efff0599a8f283be6b9e3'],
  ['TRIZ', 'ac8d5d432599f3fde7203f90f30655e95e8996a9720701676ceaf88b9bc88c6b'],
  ['42', '73475cb40a568e8da8a045ced110137e159f890ac4da883b6b17dc651b3a8049'],
  [
    'triz garde le secret des estives du pioulat',
    'faf980559b1a425dfc8666bfafdafa384c5492b26b3480e1ad800d8a0810c0c8'
  ]
];
for (const [plain, expected] of SELF_TEST) {
  if (sha256Hex(plain) !== expected) {
    console.error(
      `❌ Auto-test ÉCHEC pour « ${plain} » : la normalisation a divergé de src/lib/hash.ts.\n` +
        '   Resynchronise normalizeInput() dans ce script avant de l’utiliser.'
    );
    process.exit(1);
  }
}
console.log('✓ Auto-test OK : ce script hache exactement comme l’app.\n');

// Boîtes attendues (id tel que dans src/data/trizac.ts) + libellé lisible.
const BOXES = [
  ['eglise-st-beauzire', 'Église Saint-Beauzire'],
  ['croix-de-bethleem', 'Croix de Bethléem'],
  ['ancienne-ecole-garcons', 'Ancienne école de garçons'],
  ['foirail', 'Le Foirail'],
  ['route-des-montagnes', 'Route des Montagnes'],
  ['chemin-du-calvaire', 'Chemin du Calvaire'],
  ['plan-eau-pioulat', 'Plan d’Eau du Pioulat']
];

const here = path.dirname(fileURLToPath(import.meta.url));
const codesPath = path.join(here, 'codes.json');

if (!existsSync(codesPath)) {
  console.log('Aucun fichier scripts/codes.json trouvé. Pour démarrer :');
  console.log('  cp scripts/codes.example.json scripts/codes.json   (ignoré par git)');
  console.log('  # puis renseigne tes vrais codes dans scripts/codes.json');
  process.exit(0);
}

const data = JSON.parse(readFileSync(codesPath, 'utf8'));
const boxes = data.boxes ?? {};
const final = data.final ?? {};
let missing = 0;

const line = (field, value, note) => {
  if (value === undefined || value === null || String(value).trim() === '') {
    missing += 1;
    console.log(`  ${field}: ⚠️ VIDE — à renseigner dans codes.json`);
    return;
  }
  console.log(`  ${field}: '${sha256Hex(value)}',   // ${note} : « ${normalizeInput(value)} »`);
};

console.log('===== À coller dans src/data/trizac.ts =====\n');

for (const [id, label] of BOXES) {
  const entry = boxes[id] ?? {};
  console.log(`// ${id} — ${label}`);
  line('unlockCodeHash', entry.unlock, 'code de la boîte');
  line('answerHash', entry.answer, 'réponse de l’énigme');
  console.log('');
}

// Clés présentes dans codes.json mais inconnues -> avertissement.
for (const id of Object.keys(boxes)) {
  if (!BOXES.some(([known]) => known === id)) {
    console.log(`⚠️ Boîte inconnue dans codes.json : « ${id} » (ignorée).`);
  }
}

console.log('// final (TRIZAC_TRAIL.final)');
line('phraseAnswerHash', final.phrase, 'phrase finale');
line('codeMystereHash', final.mysteryCode, 'code mystère');

console.log('\n============================================');
if (missing > 0) {
  console.log(`⚠️ ${missing} champ(s) encore vide(s) dans scripts/codes.json.`);
} else {
  console.log('✓ Tous les codes sont renseignés.');
}
console.log(
  'Rappel : le code mystère est le RÉSULTAT de l’équation ; vérifie aussi que les\n' +
    'valeurs des pierres peintes produisent bien ce nombre (côté contenu, pas ce script).'
);
