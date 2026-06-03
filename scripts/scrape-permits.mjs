// Nightly scraper — run by GitHub Action, writes results directly to Cloudflare KV.
// This is the fallback if the Cloudflare Worker cron hits CPU limits.
import { parse } from 'node-html-parser';

const { CF_ACCOUNT_ID, CF_API_TOKEN, CF_KV_NAMESPACE_ID } = process.env;

if (!CF_ACCOUNT_ID || !CF_API_TOKEN || !CF_KV_NAMESPACE_ID) {
  console.error('Missing required env vars: CF_ACCOUNT_ID, CF_API_TOKEN, CF_KV_NAMESPACE_ID');
  process.exit(1);
}

// Expand as neighborhoods are enabled
const ACTIVE = ['beacon_hill'];

const NEIGHBORHOOD_STREETS = {
  beacon_hill: [
    'Anderson Street', 'Blossom Street', 'Cambridge Street', 'Cedar Lane Way',
    'Charles Street', 'Chestnut Street', 'Derne Street', 'Hancock Street',
    'Joy Street', 'Louisburg Square', 'Mount Vernon Street', 'Myrtle Street',
    'Pinckney Street', 'Revere Street', 'River Street', 'Temple Street',
    'West Cedar Street', 'Willow Street',
  ],
};

async function scrapeStreet(streetName) {
  const params = new URLSearchParams({ street: streetName });
  const res = await fetch(
    `https://www.cityofboston.gov/streetoccupancy/search/results.aspx?${params}`,
    { headers: { 'User-Agent': 'SweepDreams/1.0 (public benefit; contact: your@email.com)' } }
  );
  if (!res.ok) return [];
  const html = await res.text();
  const root = parse(html);
  const rows = root.querySelectorAll('table tr').slice(1);

  return rows.flatMap(row => {
    const cells = row.querySelectorAll('td').map(td => td.text.trim());
    if (cells.length < 5) return [];
    const [permitId, , side, startRaw, endRaw] = cells;
    const startsAt = new Date(startRaw);
    const endsAt = new Date(endRaw);
    if (isNaN(startsAt) || isNaN(endsAt)) return [];
    return [{
      permitId,
      streetName,
      side: side || 'Both',
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      label: `Occupancy permit #${permitId}`,
    }];
  });
}

async function writeToKV(key, value) {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/storage/kv/namespaces/${CF_KV_NAMESPACE_ID}/values/${key}`,
    {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${CF_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(value),
    }
  );
  if (!res.ok) throw new Error(`KV write failed for ${key}: ${await res.text()}`);
}

for (const neighborhood of ACTIVE) {
  const streets = NEIGHBORHOOD_STREETS[neighborhood] ?? [];
  const permits = [];

  for (const street of streets) {
    console.log(`Scraping: ${street}`);
    const results = await scrapeStreet(street);
    permits.push(...results);
    await new Promise(r => setTimeout(r, 300));
  }

  console.log(`${neighborhood}: ${permits.length} permits found`);
  await writeToKV(`permits:${neighborhood}`, permits);
  console.log(`Written to KV: permits:${neighborhood}`);
}
