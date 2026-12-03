// Fetches the sources that need private keys and writes data/keyed.json for the dashboard.
// Runs in GitHub Actions (see .github/workflows/fetch-keyed.yml). Node 20+, no dependencies.
// A source is fetched only when its secret is set; if a fetch fails, the previous value is kept.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const cfg = JSON.parse(await readFile('config.json', 'utf8'));
const out = JSON.parse(await readFile('data/keyed.json', 'utf8').catch(() => readFile('keyed.json', 'utf8')).catch(() => '{"sources":{}}'));
out.sources ??= {};
const env = process.env;
const now = new Date().toISOString();

async function get(url, headers = {}) {
  const r = await fetch(url, { headers: { Accept: 'application/json', ...headers } });
  if (!r.ok) throw new Error(`${r.status} ${r.statusText} for ${url.replace(/api_key=[^&]+/, 'api_key=…')}`);
  return r.json();
}
// Envista APIs (IMS and the Ministry of Environmental Protection) share one shape:
// { data: [ { datetime, channels: [ { name, value, valid } ] } ] }
function envistaLatest(j) {
  const row = j?.data?.[j.data.length - 1] ?? j?.data?.[0];
  const values = {};
  for (const c of row?.channels ?? []) if (c.valid !== false && c.value != null) values[c.name] = c.value;
  return { measured: row?.datetime ?? null, values };
}

const jobs = {
  async ims() {
    const c = cfg.keyed.ims;
    const j = await get(`https://api.ims.gov.il/v1/envista/stations/${c.station}/data/latest`, { Authorization: `ApiToken ${env.IMS_TOKEN}` });
    return { stationName: c.stationName, station: c.station, ...envistaLatest(j) };
  },
  async sviva() {
    const c = cfg.keyed.sviva;
    if (!c.station) throw new Error('Set keyed.sviva.station in config.json');
    const j = await get(`https://air-api.sviva.gov.il/v1/envista/stations/${c.station}/data/latest`, { Authorization: `ApiToken ${env.SVIVA_TOKEN}` });
    return { stationName: c.stationName, station: c.station, ...envistaLatest(j) };
  },
  async noga() {
    const c = cfg.keyed.noga;
    if (!c.url) throw new Error('Set keyed.noga.url in config.json (Production Mix endpoint from the Noga developer portal)');
    const j = await get(c.url, { 'Ocp-Apim-Subscription-Key': env.NOGA_KEY });
    // TODO when the key arrives: map Noga's field names. This sums anything that looks renewable vs. total.
    const rows = Array.isArray(j) ? j : j.data ?? j.value ?? [j];
    const last = rows[rows.length - 1] ?? {};
    let ren = 0, tot = 0;
    for (const [k, v] of Object.entries(last)) {
      if (typeof v !== 'number') continue;
      if (/total|demand|time|date/i.test(k)) continue;
      tot += v; if (/renew|solar|pv|wind|hydro/i.test(k)) ren += v;
    }
    return { renewablePct: tot ? (ren / tot) * 100 : null, raw: last };
  },
  async ember() {
    const c = cfg.keyed.ember;
    const start = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 7);
    const j = await get(`https://api.ember-energy.org/v1/electricity-generation/monthly?entity_code=${c.entityCode}&is_aggregate_series=true&start_date=${start}&api_key=${env.EMBER_KEY}`);
    const rows = j.data ?? [];
    const months = [...new Set(rows.map(r => r.date))].sort();
    const m = months[months.length - 1];
    const pick = name => rows.find(r => r.date === m && r.series === name)?.share_of_generation_pct ?? null;
    return { month: m?.slice(0, 7), renewablePct: pick('Renewables'), cleanPct: pick('Clean'), fossilPct: pick('Fossil') };
  }
};
const secrets = { ims: 'IMS_TOKEN', sviva: 'SVIVA_TOKEN', noga: 'NOGA_KEY', ember: 'EMBER_KEY' };

let changed = false;
for (const [id, fn] of Object.entries(jobs)) {
  if (!env[secrets[id]]) { console.log(`${id}: no ${secrets[id]} secret, skipped`); continue; }
  if (cfg.keyed?.[id]?.enabled === false) { console.log(`${id}: disabled in config.json`); continue; }
  try { out.sources[id] = { updated: now, ...(await fn()) }; changed = true; console.log(`${id}: ok`); }
  catch (e) { console.error(`${id}: ${e.message} (keeping previous value)`); }
}
if (changed) out.updated = now;
await mkdir('data', { recursive: true });
await writeFile('data/keyed.json', JSON.stringify(out, null, 2) + '\n');
