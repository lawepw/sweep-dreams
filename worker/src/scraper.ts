// Street occupancy permit scraper for cityofboston.gov/streetoccupancy/search/
// The city updates this nightly. We hit it once per day via the cron trigger.
//
// Note: if the city's HTML structure changes, this is the only file to update.

export interface OccupancyPermit {
  permitId: string;
  streetName: string;
  side: string;
  neighborhood: string;
  startsAt: string;
  endsAt: string;
  label: string;
}

// Neighborhood -> street name list mapping for the scraper search query.
// The city's search is street-by-street, so we query each street in the neighborhood.
const NEIGHBORHOOD_STREETS: Record<string, string[]> = {
  beacon_hill: [
    'Anderson Street',
    'Blossom Street',
    'Cambridge Street',
    'Cedar Lane Way',
    'Charles Street',
    'Chestnut Street',
    'Derne Street',
    'Hancock Street',
    'Joy Street',
    'Louisburg Square',
    'Mount Vernon Street',
    'Myrtle Street',
    'Pinckney Street',
    'Revere Street',
    'River Street',
    'Temple Street',
    'West Cedar Street',
    'Willow Street',
  ],
  // Add streets per neighborhood as they are enabled
};

export async function scrapeOccupancyPermits(neighborhood: string): Promise<OccupancyPermit[]> {
  const streets = NEIGHBORHOOD_STREETS[neighborhood] ?? [];
  const results: OccupancyPermit[] = [];

  for (const street of streets) {
    const permits = await scrapeStreet(street, neighborhood);
    results.push(...permits);
    // Be polite to city servers
    await sleep(300);
  }

  return results;
}

async function scrapeStreet(streetName: string, neighborhood: string): Promise<OccupancyPermit[]> {
  const params = new URLSearchParams({ street: streetName });
  const res = await fetch(
    `https://www.cityofboston.gov/streetoccupancy/search/results.aspx?${params}`,
    { headers: { 'User-Agent': 'SweepDreams/1.0 (public benefit; contact: your@email.com)' } }
  );

  if (!res.ok) return [];

  const html = await res.text();
  return parsePermitTable(html, streetName, neighborhood);
}

function parsePermitTable(html: string, streetName: string, neighborhood: string): OccupancyPermit[] {
  const permits: OccupancyPermit[] = [];

  // Extract table rows — the city renders a basic HTML table
  const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  const cellRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;

  let rowMatch: RegExpExecArray | null;
  let isFirstRow = true;

  while ((rowMatch = rowRegex.exec(html)) !== null) {
    if (isFirstRow) { isFirstRow = false; continue; } // skip header row

    const cells: string[] = [];
    let cellMatch: RegExpExecArray | null;
    const cellRe = new RegExp(cellRegex.source, 'gi');

    while ((cellMatch = cellRe.exec(rowMatch[1])) !== null) {
      cells.push(stripTags(cellMatch[1]).trim());
    }

    // Expected columns: Permit#, Address, Side, Start Date, End Date, Type
    if (cells.length < 5) continue;

    const [permitId, , side, startRaw, endRaw] = cells;
    const startsAt = parseDate(startRaw);
    const endsAt = parseDate(endRaw);

    if (!startsAt || !endsAt) continue;

    permits.push({
      permitId,
      streetName,
      side: side || 'Both',
      neighborhood,
      startsAt,
      endsAt,
      label: `Occupancy permit #${permitId}`,
    });
  }

  return permits;
}

function parseDate(raw: string): string | null {
  const d = new Date(raw);
  if (isNaN(d.getTime())) return null;
  return d.toISOString();
}

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, '');
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
