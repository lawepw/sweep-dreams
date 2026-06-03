# Sweep Dreams

Street sweeping + parking restriction map for Boston neighborhoods. Currently covers Beacon Hill.

## Architecture

```
mobile/          React Native + Expo app (iOS + Android)
worker/          Cloudflare Worker — serves live occupancy permit data
scripts/         Data prep + scraper scripts
.github/         Nightly GitHub Action for permit scraping
```

**Live data:** Street occupancy permits (scraped nightly from cityofboston.gov)  
**Bundled data:** Street sweep schedule, street segments GeoJSON, Boston base map (.mbtiles)

## Getting started

### Prerequisites
- Node.js 20+
- [Expo CLI](https://docs.expo.dev/get-started/installation/)
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/)
- [pmtiles CLI](https://github.com/protomaps/go-pmtiles) (`brew install pmtiles`)

### 1. Prepare bundled data

```bash
cd scripts && npm install

# Download + convert base map (run once, ~annual refresh)
node download-mbtiles.mjs

# Fetch sweep schedule + street segments from Analyze Boston
node prepare-bundled-data.mjs
```

### 2. Set up Cloudflare Worker

```bash
cd worker && npm install

# Create KV namespace
wrangler kv:namespace create PERMITS
wrangler kv:namespace create PERMITS --preview

# Fill in the IDs printed above into wrangler.toml, then:
wrangler deploy
```

### 3. Set up GitHub Action secrets

In your repo settings → Secrets, add:
- `CF_ACCOUNT_ID` — Cloudflare account ID
- `CF_API_TOKEN` — Cloudflare API token with KV write access
- `CF_KV_NAMESPACE_ID` — the KV namespace ID from step 2

### 4. Run the mobile app

```bash
cd mobile && npm install

# Development build required (MapLibre uses native C++ engine)
npx expo run:android
npx expo run:ios
```

Set `EXPO_PUBLIC_WORKER_URL` in `mobile/.env.local` to your deployed Worker URL.

## Adding a new neighborhood

1. Add the neighborhood to `mobile/config/neighborhoods.ts` (bounds + label)
2. Add its street list to `scripts/scrape-permits.mjs` and `worker/src/scraper.ts`
3. Add its SODA neighborhood name to `scripts/prepare-bundled-data.mjs`
4. Run `node prepare-bundled-data.mjs --neighborhood <id>` to generate bundled data
5. Add the neighborhood ID to `ACTIVE_NEIGHBORHOODS` in `mobile/config/neighborhoods.ts`
