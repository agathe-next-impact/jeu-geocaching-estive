// Optimise les photos des lieux pour la PWA (optionnel).
//
// Usage :
//   npm i -D sharp            (une seule fois)
//   node scripts/optimize-photos.mjs
//
// Lit les images sources dans scripts/photos-src/ (mêmes noms que les .webp
// attendus, n'importe quelle extension), écrit des WebP 16:9 ~1280px dans
// public/places/, et imprime pour chacune une ligne `blurDataURL` LQIP réelle
// (dégradé 4x3 encodé) à coller dans src/data/trizac.ts.
//
// Aucune dépendance n'est ajoutée au package.json : `sharp` est installé à la
// demande et utilisé uniquement par ce script hors build.

import { readdir, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC_DIR = path.join(here, 'photos-src');
const OUT_DIR = path.join(here, '..', 'public', 'places');

const TARGET_WIDTH = 1280;
const QUALITY = 74;

let sharp;
try {
  sharp = (await import('sharp')).default;
} catch {
  console.error('Module "sharp" introuvable. Lance d’abord : npm i -D sharp');
  process.exit(1);
}

await mkdir(OUT_DIR, { recursive: true });

let files;
try {
  files = await readdir(SRC_DIR);
} catch {
  console.error(`Dossier source absent : ${SRC_DIR}`);
  console.error('Crée-le et dépose-y les photos (ex: eglise-st-beauzire.jpg).');
  process.exit(1);
}

const images = files.filter((f) => /\.(jpe?g|png|webp|tiff?)$/i.test(f));
if (images.length === 0) {
  console.error(`Aucune image dans ${SRC_DIR}.`);
  process.exit(1);
}

for (const file of images) {
  const base = file.replace(/\.[^.]+$/, '');
  const srcPath = path.join(SRC_DIR, file);
  const outPath = path.join(OUT_DIR, `${base}.webp`);

  // WebP optimisé 16:9.
  await sharp(srcPath)
    .resize(TARGET_WIDTH, Math.round((TARGET_WIDTH * 9) / 16), { fit: 'cover' })
    .webp({ quality: QUALITY })
    .toFile(outPath);

  // LQIP : minuscule WebP 4x3 encodé en data URI base64.
  const lqipBuffer = await sharp(srcPath)
    .resize(4, 3, { fit: 'cover' })
    .webp({ quality: 40 })
    .toBuffer();
  const lqip = `data:image/webp;base64,${lqipBuffer.toString('base64')}`;

  console.log(`✔ ${base}.webp`);
  console.log(`  blurDataURL: '${lqip}',`);
}

console.log('\nColle les lignes `blurDataURL` voulues dans src/data/trizac.ts.');
