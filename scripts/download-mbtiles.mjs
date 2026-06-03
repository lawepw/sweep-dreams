// Downloads a Boston .pmtiles extract from Protomaps.
// Run once initially, and again whenever the base map needs refreshing (~annually).
//
// Prerequisites:
//   brew install pmtiles
//
// Usage: node download-mbtiles.mjs

import { execSync } from 'child_process';
import { existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = join(__dirname, '../mobile/assets');
mkdirSync(ASSETS_DIR, { recursive: true });

// Bounding box covering all Boston neighborhoods with some margin
// [minLon, minLat, maxLon, maxLat]
const BOSTON_BBOX = '-71.191155,42.227926,-70.985661,42.400819';

// Protomaps public planet extract — check https://maps.protomaps.com/builds/ for newer dates
const SOURCE_URL = 'https://build.protomaps.com/20260528.pmtiles';

const PMTILES_OUT = join(ASSETS_DIR, 'boston.pmtiles');

if (!existsSync(PMTILES_OUT)) {
  console.log('Extracting Boston bbox from Protomaps planet build...');
  console.log('(This uses HTTP range requests — no full download needed)');
  execSync(
    `pmtiles extract "${SOURCE_URL}" "${PMTILES_OUT}" --bbox="${BOSTON_BBOX}" --maxzoom=16`,
    { stdio: 'inherit' }
  );
} else {
  console.log('boston.pmtiles already exists, skipping extract. Delete it to re-download.');
}

// Verify the extract
execSync(`pmtiles verify "${PMTILES_OUT}"`, { stdio: 'inherit' });

const { statSync } = await import('fs');
const sizeMB = (statSync(PMTILES_OUT).size / 1024 / 1024).toFixed(1);
console.log(`\nDone: ${PMTILES_OUT} (${sizeMB} MB)`);
console.log('MapLibre Native reads .pmtiles directly — no mbtiles conversion needed.');
console.log('Commit boston.pmtiles to the repo (or add to Git LFS if > 100MB).');
