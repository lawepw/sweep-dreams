import { scrapeOccupancyPermits } from './scraper';

export interface Env {
  PERMITS: KVNamespace;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

export default {
  // HTTP handler — app fetches /permits?neighborhood=beacon_hill
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });

    const url = new URL(req.url);

    if (url.pathname === '/permits') {
      const neighborhood = url.searchParams.get('neighborhood') ?? 'beacon_hill';
      const data = await env.PERMITS.get(`permits:${neighborhood}`);
      if (!data) return new Response('[]', { headers: { 'Content-Type': 'application/json', ...CORS } });
      return new Response(data, { headers: { 'Content-Type': 'application/json', ...CORS } });
    }

    return new Response('Not found', { status: 404 });
  },

  // Cron handler — runs nightly, writes fresh permit data to KV
  async scheduled(_event: ScheduledEvent, env: Env): Promise<void> {
    await refreshAllNeighborhoods(env);
  },
};

async function refreshAllNeighborhoods(env: Env): Promise<void> {
  // Expand this array as neighborhoods are enabled
  const active = ['beacon_hill'] as const;

  await Promise.all(
    active.map(async (neighborhood) => {
      const permits = await scrapeOccupancyPermits(neighborhood);
      await env.PERMITS.put(
        `permits:${neighborhood}`,
        JSON.stringify(permits),
        { expirationTtl: 60 * 60 * 48 } // expire after 48h as a safety net
      );
    })
  );
}
