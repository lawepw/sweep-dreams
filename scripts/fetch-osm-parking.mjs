// Fetches OSM parking lane data for a neighborhood and writes a bundled JSON.
// Run when updating OSM data (~quarterly, OSM is slow-moving for parking tags).
//
// Usage: node fetch-osm-parking.mjs [--neighborhood beacon_hill]
//
// Output: mobile/assets/osm-parking.{neighborhood}.json
// Format: array of { name, leftParking, rightParking, coords }
//   leftParking / rightParking: "no" | "lane" | "yes" | "ticket" | null (unknown)

import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = join(__dirname, '../mobile/assets');
mkdirSync(ASSETS_DIR, { recursive: true });

const args = process.argv.slice(2);
const neighborhoodArg = args[args.indexOf('--neighborhood') + 1];
const NEIGHBORHOODS_TO_PROCESS = neighborhoodArg ? [neighborhoodArg] : ['beacon_hill'];

// Generous bboxes [south, west, north, east] for Overpass
const NEIGHBORHOOD_BBOX = {
  beacon_hill:   '42.355,-71.072,42.366,-71.055',
  north_end:     '42.363,-71.058,42.369,-71.048',
  south_end:     '42.337,-71.083,42.351,-71.064',
  back_bay:      '42.347,-71.100,42.356,-71.073',
  charlestown:   '42.373,-71.069,42.384,-71.048',
};

const OVERPASS_URL = 'https://overpass.kumi.systems/api/interpreter';

// Normalize OSM parking value to our internal values
function normalizeParkingValue(val) {
  if (!val || val === 'none') return 'no';
  if (val === 'no') return 'no';
  if (val === 'lane' || val === 'on_street' || val === 'street_side' || val === 'yes') return 'lane';
  if (val === 'ticket') return 'ticket'; // metered
  return null; // unknown
}

// Extract per-side parking from OSM tags
function extractSides(tags) {
  const both = tags['parking:both'];
  const left = tags['parking:left'] ?? tags['parking:lane:left'];
  const right = tags['parking:right'] ?? tags['parking:lane:right'];

  return {
    left: normalizeParkingValue(left ?? both),
    right: normalizeParkingValue(right ?? both),
  };
}

for (const neighborhood of NEIGHBORHOODS_TO_PROCESS) {
  const bbox = NEIGHBORHOOD_BBOX[neighborhood];
  if (!bbox) { console.warn(`No bbox for ${neighborhood}`); continue; }

  console.log(`Fetching OSM parking data for ${neighborhood}...`);
  const query = `[out:json];way["highway"](${bbox});out geom tags;`;

  const res = await fetch(`${OVERPASS_URL}?data=${encodeURIComponent(query)}`);
  if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
  const data = await res.json();

  const ways = data.elements.filter(el =>
    el.type === 'way' && el.geometry && el.tags
  );

  const parkingWays = ways
    .filter(w => Object.keys(w.tags).some(k => k.startsWith('parking:')))
    .map(w => {
      const { left, right } = extractSides(w.tags);
      return {
        osmId: w.id,
        name: w.tags.name ?? null,
        leftParking: left,
        rightParking: right,
        coords: w.geometry.map(pt => [pt.lon, pt.lat]),
      };
    })
    .filter(w => w.coords.length >= 2);

  console.log(`  ${ways.length} total ways, ${parkingWays.length} with parking tags`);

  const outPath = join(ASSETS_DIR, `osm-parking.${neighborhood}.json`);
  writeFileSync(outPath, JSON.stringify(parkingWays, null, 2));
  console.log(`  Written: osm-parking.${neighborhood}.json`);

  // Summary of what we found
  const noParking = parkingWays.filter(w => w.leftParking === 'no' || w.rightParking === 'no');
  const oneSided = parkingWays.filter(w =>
    (w.leftParking === 'no') !== (w.rightParking === 'no')
  );
  console.log(`  No-parking (at least one side): ${noParking.length} ways`);
  console.log(`  Asymmetric (different sides): ${oneSided.length} ways`);
  for (const w of oneSided) {
    console.log(`    ${w.name ?? '?'}: left=${w.leftParking} right=${w.rightParking}`);
  }
}
