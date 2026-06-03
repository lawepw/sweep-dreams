// One-time data prep script — run manually when updating bundled data.
// Uses OSM for street geometry (consistent naming, no micro-segments).
// Uses City of Boston for sweep schedule and neighborhood boundary.
//
// Usage: node prepare-bundled-data.mjs [--neighborhood beacon_hill]

import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = join(__dirname, '../mobile/assets');
mkdirSync(ASSETS_DIR, { recursive: true });

const args = process.argv.slice(2);
const neighborhoodArg = args[args.indexOf('--neighborhood') + 1];
const NEIGHBORHOODS_TO_PROCESS = neighborhoodArg ? [neighborhoodArg] : ['beacon_hill'];

// ── Data sources ────────────────────────────────────────────────────────────

// Resolve the sweep schedule download URL dynamically via CKAN API.
// The actual file has a temp name (tmpXXX.csv) that changes on each publish.
const SWEEP_RESOURCE_ID = '9fdbdcad-67c8-4b23-b6ec-861e77d56227';
const SWEEP_CSV_URL = await fetch(
  `https://data.boston.gov/api/3/action/resource_show?id=${SWEEP_RESOURCE_ID}`
).then(r => r.json()).then(d => d.result.url);

const NEIGHBORHOOD_BOUNDARIES_URL =
  'https://data.boston.gov/dataset/bf1a7b50-4c72-4637-b0fa-11d632e3aff1/resource/e5849875-a6f6-4c9c-9d8a-5048b0fbd03e/download/boston_neighborhood_boundaries.geojson';

const OVERPASS_URL = 'https://overpass.kumi.systems/api/interpreter';

// Official Boston OSAP (On-Street Accessible Parking) ArcGIS feature service
const OSAP_URL = 'https://services.arcgis.com/sFnw0xNflSi8J0uh/arcgis/rest/services/On_Street_Accessible_Parking_Spaces/FeatureServer/0/query';

// ── Neighborhood config ──────────────────────────────────────────────────────

const NEIGHBORHOOD_META = {
  beacon_hill:   { boundaryName: 'Beacon Hill',  sweepDistName: 'Beacon Hill',  osmBbox: '42.355,-71.072,42.366,-71.055' },
  north_end:     { boundaryName: 'North End',     sweepDistName: 'North End',    osmBbox: '42.363,-71.058,42.369,-71.048' },
  south_end:     { boundaryName: 'South End',     sweepDistName: 'South End',    osmBbox: '42.337,-71.083,42.351,-71.064' },
  back_bay:      { boundaryName: 'Back Bay',      sweepDistName: 'Back Bay',     osmBbox: '42.347,-71.100,42.356,-71.073' },
  charlestown:   { boundaryName: 'Charlestown',   sweepDistName: 'Charlestown',  osmBbox: '42.373,-71.069,42.384,-71.048' },
};

// ── Name normalization ───────────────────────────────────────────────────────
// Expand sweep CSV abbreviations to full words (matching OSM convention)

const ABBREV_EXPAND = {
  'St': 'Street', 'Pl': 'Place', 'Ave': 'Avenue', 'Rd': 'Road',
  'Ln': 'Lane', 'Ct': 'Court', 'Sq': 'Square', 'Blvd': 'Boulevard',
  'Mt': 'Mount', 'Dr': 'Drive', 'Ter': 'Terrace',
};

function expandSweepName(name) {
  return name.split(' ').map(w => ABBREV_EXPAND[w] ?? w).join(' ');
}

// ── Geometry helpers ─────────────────────────────────────────────────────────

function pointInPolygon(lng, lat, feature) {
  const polys = feature.geometry.type === 'MultiPolygon'
    ? feature.geometry.coordinates : [feature.geometry.coordinates];
  for (const poly of polys)
    for (const ring of poly)
      if (raycast(lng, lat, ring)) return true;
  return false;
}

function raycast(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      inside = !inside;
  }
  return inside;
}

function getBoundingBox(feature) {
  const polys = feature.geometry.type === 'MultiPolygon' ? feature.geometry.coordinates : [feature.geometry.coordinates];
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const poly of polys)
    for (const ring of poly)
      for (const [lng, lat] of ring) {
        if (lng < w) w = lng; if (lng > e) e = lng;
        if (lat < s) s = lat; if (lat > n) n = lat;
      }
  return [w, s, e, n];
}

function parseCSV(text) {
  const lines = text.trim().split('\n');
  const headers = lines[0].split(',').map(h => h.trim());
  return lines.slice(1).map(line => {
    const values = [];
    let cur = '', inQuote = false;
    for (const ch of line) {
      if (ch === '"') { inQuote = !inQuote; continue; }
      if (ch === ',' && !inQuote) { values.push(cur); cur = ''; continue; }
      cur += ch;
    }
    values.push(cur);
    return Object.fromEntries(headers.map((h, i) => [h, values[i] ?? '']));
  });
}

// ── Main ─────────────────────────────────────────────────────────────────────

console.log('Fetching neighborhood boundaries...');
const boundaryGeoJSON = await fetch(NEIGHBORHOOD_BOUNDARIES_URL, { redirect: 'follow' })
  .then(r => r.json());
console.log(`  ${boundaryGeoJSON.features.length} boundaries`);

console.log('Fetching sweep schedule...');
const sweepCSV = await fetch(SWEEP_CSV_URL, { redirect: 'follow' }).then(r => r.text());
const allSweepRecords = parseCSV(sweepCSV);
console.log(`  ${allSweepRecords.length} total records`);

for (const neighborhood of NEIGHBORHOODS_TO_PROCESS) {
  const meta = NEIGHBORHOOD_META[neighborhood];
  if (!meta) { console.warn(`Unknown neighborhood: ${neighborhood}`); continue; }

  const boundaryFeature = boundaryGeoJSON.features.find(
    f => f.properties.name?.toLowerCase() === meta.boundaryName.toLowerCase()
  );
  if (!boundaryFeature) { console.warn(`No boundary for ${meta.boundaryName}`); continue; }

  // Save boundary polygon for app display
  writeFileSync(join(ASSETS_DIR, `neighborhood-${neighborhood}.json`), JSON.stringify(boundaryFeature, null, 2));

  // Filter sweep records for this neighborhood
  const sweepRecords = allSweepRecords.filter(r =>
    r.dist_name?.toLowerCase() === meta.sweepDistName.toLowerCase()
  );

  // Build set of expanded OSM-style names from sweep schedule
  // "Mt Vernon St" → "Mount Vernon Street", "West Cedar St" → "West Cedar Street"
  const expandedNames = new Set(
    sweepRecords.map(r => expandSweepName(r.st_name).toLowerCase())
  );

  // Fetch OSAP (handicapped spaces) from city ArcGIS service
  console.log('Fetching OSAP handicapped spaces...');
  const [w, s, e, n] = getBoundingBox(boundaryFeature);
  const osapParams = new URLSearchParams({
    where: '1=1', outFields: '*', outSR: '4326', f: 'geojson',
    geometry: `${w},${s},${e},${n}`,
    geometryType: 'esriGeometryEnvelope',
    spatialRel: 'esriSpatialRelIntersects',
  });
  const osapData = await fetch(`${OSAP_URL}?${osapParams}`).then(r => r.json());
  const osapSpaces = (osapData.features ?? []).map(f => ({
    streetName: f.properties.address_street_name,
    numSpaces: f.properties.number_of_ap_spaces,
    confirmed: f.properties.year_space_last_confirmed,
    coordinates: f.geometry.coordinates,
  }));
  console.log(`  ${osapSpaces.length} HC spaces`);
  writeFileSync(join(ASSETS_DIR, `osap.${neighborhood}.json`), JSON.stringify(osapSpaces, null, 2));

  console.log(`\n${neighborhood}: ${sweepRecords.length} sweep records`);
  // OSM geometry is stable (changes ~annually). Cache it locally to avoid repeated Overpass fetches.
  const osmCachePath = join(ASSETS_DIR, `osm-raw.${neighborhood}.json`);
  let osmData;

  if (existsSync(osmCachePath) && !args.includes('--refresh-osm')) {
    console.log('OSM street geometry (cached — pass --refresh-osm to re-fetch)...');
    osmData = JSON.parse(readFileSync(osmCachePath, 'utf8'));
  } else {
    console.log('Fetching OSM street geometry...');
    const osmQuery = `[out:json];way["highway"](${meta.osmBbox});out geom tags;`;
    const OVERPASS_INSTANCES = [
      OVERPASS_URL,
      'https://overpass.openstreetmap.fr/api/interpreter',
      'https://overpass.openstreetmap.ru/api/interpreter',
    ];
    let lastErr;
    for (const instance of OVERPASS_INSTANCES) {
      try {
        const res = await fetch(`${instance}?data=${encodeURIComponent(osmQuery)}`, {
          headers: { 'User-Agent': 'SweepDreams/1.0 (street-cleaning app; github.com/sweep-dreams)' },
          signal: AbortSignal.timeout(45000),
        });
        osmData = await res.json();
        writeFileSync(osmCachePath, JSON.stringify(osmData));
        console.log(`  Fetched from ${instance}`);
        break;
      } catch (e) {
        console.log(`  ${instance} failed: ${e.message}`);
        lastErr = e;
      }
    }
    if (!osmData) throw lastErr;
  }

  const allWays = osmData.elements.filter(el => el.type === 'way' && el.geometry && el.tags?.name);
  console.log(`  ${allWays.length} named ways in bbox`);

  // Filter: name matches a sweep street AND midpoint inside boundary AND publicly accessible
  const NON_PUBLIC_HIGHWAY = new Set(['service', 'footway', 'path', 'cycleway', 'steps', 'pedestrian']);
  const matchedWays = allWays.filter(w => {
    const osmName = w.tags.name.toLowerCase();
    if (!expandedNames.has(osmName)) return false;
    // Exclude non-public roads (service roads, driveways, restricted access)
    if (NON_PUBLIC_HIGHWAY.has(w.tags.highway)) return false;
    if (w.tags.access === 'no' || w.tags.access === 'private') return false;
    const mid = w.geometry[Math.floor(w.geometry.length / 2)];
    return pointInPolygon(mid.lon, mid.lat, boundaryFeature);
  });

  // Convert to GeoJSON FeatureCollection with minimal properties
  const features = matchedWays.map(w => ({
    type: 'Feature',
    properties: {
      osmId: w.id,
      name: w.tags.name,          // Full name: "Mount Vernon Street"
      highway: w.tags.highway,
      oneway: w.tags.oneway ?? null,
    },
    geometry: {
      type: 'LineString',
      coordinates: w.geometry.map(pt => [pt.lon, pt.lat]),
    },
  }));

  // Report coverage
  const foundNames = new Set(features.map(f => f.properties.name.toLowerCase()));
  const missing = [...expandedNames].filter(n => !foundNames.has(n) && !n.includes(' '));
  if (missing.length) console.log(`  No OSM geometry: ${missing.join(', ')}`);
  console.log(`  ${features.length} segments across ${foundNames.size} streets`);

  writeFileSync(join(ASSETS_DIR, `sweep-schedule.${neighborhood}.json`), JSON.stringify(sweepRecords, null, 2));
  writeFileSync(join(ASSETS_DIR, `street-segments.${neighborhood}.json`), JSON.stringify({ type: 'FeatureCollection', features }, null, 2));
  console.log(`  Written: sweep-schedule + street-segments`);
}

console.log('\nDone.');
