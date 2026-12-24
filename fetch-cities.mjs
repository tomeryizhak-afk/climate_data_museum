// Fetches the sources that a web page can't call directly, for every city except Tel Aviv, and writes
//   data/cities.json         live numbers (power mix, beaches, air stations, buses, monthly renewables)
//   data/station-<id>.json   daily maximum temperatures, refreshed once a day from NOAA GHCN-Daily (no key)
// Runs in GitHub Actions (.github/workflows/fetch-cities.yml). Node 20+, no dependencies.
// Sources that need a key are skipped until their secret exists. If a source fails, its previous value is kept.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const cfg = JSON.parse(await readFile('config.json', 'utf8'));
const env = process.env, now = new Date().toISOString();
const readJSON = f => readFile(f, 'utf8').then(JSON.parse).catch(() => null);
const out = await readJSON('data/cities.json') ?? {};
out.cities ??= {};
// Fill any value missing there from a cities.json at the top of the repository, if there is one.
for (const [id, old] of Object.entries((await readJSON('cities.json'))?.cities ?? {})) out.cities[id] = { ...old, ...out.cities[id] };
const city = id => cfg.cities.find(c => c.id === id);
const hide = s => String(s).replace(/((?:api_)?key=)[^&\s]+/gi, '$1…');

async function get(url, opt = {}) {
  const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(120000), headers: { 'User-Agent': 'climate-dashboard/1.0', ...opt.headers } });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${hide(url)}`);
  return r;
}
// Reads JSON, and tries again after each wait when the answer is an error, empty, cut off or fails `check`.
async function json(url, opt, { waits = [5], check = () => true } = {}) {
  for (let i = 0; ; i++) {
    let info = '';
    try {
      const r = await get(url, opt), text = await r.text();
      info = ` (HTTP ${r.status}, ${text.length} characters, cache: ${r.headers.get('x-cache') ?? 'n/a'})`;
      const j = JSON.parse(text);
      if (!check(j)) throw new Error('the answer holds no data');
      return j;
    } catch (e) {
      const msg = hide(e.message) + info;
      if (i >= waits.length) throw new Error(`${msg}, after ${i + 1} tries`);
      console.log(`${hide(url).split('?')[0]}: ${msg}, trying again in ${waits[i]} s`);
      await new Promise(done => setTimeout(done, waits[i] * 1000));
    }
  }
}
const num = v => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const inBox = (b, lat, lon) => lat >= b.latMin && lat <= b.latMax && lon >= b.lonMin && lon <= b.lonMax;

/* Minimal GTFS-realtime reader: counts vehicles inside a box.
   FeedMessage.entity = 2; FeedEntity.vehicle = 4; VehiclePosition.position = 2; Position.latitude = 1, longitude = 2 (floats). */
function* fields(buf) {
  let i = 0;
  const varint = () => { let v = 0, m = 1, b; do { if (i >= buf.length) throw new Error('truncated feed'); b = buf[i++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
  while (i < buf.length) {
    const tag = varint(), type = tag & 7, no = Math.floor(tag / 8);
    if (type === 0) yield { no, v: varint() };
    else if (type === 1) i += 8;
    else if (type === 5) { yield { no, v: buf.readFloatLE(i) }; i += 4; }
    else if (type === 2) { const n = varint(); if (i + n > buf.length) throw new Error('truncated feed'); yield { no, v: buf.subarray(i, i + n) }; i += n; }
    else throw new Error('not a GTFS-realtime feed');
  }
}
const sub = (buf, no) => { for (const f of fields(buf)) if (f.no === no && Buffer.isBuffer(f.v)) return f.v; return null; };
export function countVehicles(buf, box) {
  let inside = 0, total = 0;
  for (const e of fields(buf)) {
    if (e.no !== 2 || !Buffer.isBuffer(e.v)) continue;
    const pos = (v => v && sub(v, 2))(sub(e.v, 4)); if (!pos) continue;
    let lat, lon; for (const f of fields(pos)) { if (f.no === 1) lat = f.v; if (f.no === 2) lon = f.v; }
    total++; if (inBox(box, lat, lon)) inside++;
  }
  return { inside, total };
}
async function buses(id, url, headers) {
  const r = countVehicles(Buffer.from(await (await get(url, { headers })).arrayBuffer()), city(id).location.bbox);
  if (!r.total) throw new Error('the feed holds no vehicles');
  return { at: now, n: r.inside };
}
const ember = async id => {
  const start = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 7);
  const j = await json(`https://api.ember-energy.org/v1/electricity-generation/monthly?entity_code=${city(id).emberCode}&is_aggregate_series=true&start_date=${start}&api_key=${env.EMBER_KEY}`);
  const rows = (j.data ?? []).filter(r => r.series === 'Renewables' && r.share_of_generation_pct != null).sort((a, b) => a.date < b.date ? -1 : 1);
  const l = rows.at(-1); if (!l) throw new Error('no renewables rows');
  return { at: now, month: l.date.slice(0, 7), renewablePct: l.share_of_generation_pct };
};

const jobs = [
  ['new-york', 'power', null, async () => {   // New York State grid operator, 5-minute fuel mix
    // This feed sometimes answers with nothing at all, so it gets five tries over about two minutes.
    const d = (await json('https://www.nyiso.com/o/oasis-rest/oasis/currentfuel/line-current', { headers: { 'Cache-Control': 'no-cache' } },
      { waits: [5, 15, 30, 60], check: j => j.data?.length > 0 })).data;
    const at = d.map(x => x.timeStamp).sort().at(-1), mix = {};
    for (const x of d) if (x.timeStamp === at) mix[x.fuelCategory] = Math.max(0, x.genMWh);
    const total = Object.values(mix).reduce((a, b) => a + b, 0); if (!total) throw new Error('empty fuel mix');
    return { at, renewablePct: ((mix.Wind ?? 0) + (mix.Hydro ?? 0) + (mix.Solar ?? 0)) / total * 100, nuclearPct: (mix.Nuclear ?? 0) / total * 100 };
  }],
  ['sydney', 'beach', null, async () => {     // NSW Beachwatch: daily pollution forecast and latest sample
    const box = city('sydney').location.bbox;
    const s = (await json('https://api.beachwatch.nsw.gov.au/public/sites/geojson')).features
      .filter(f => inBox(box, f.geometry.coordinates[1], f.geometry.coordinates[0])).map(f => f.properties)
      .filter(p => ['Unlikely', 'Possible', 'Likely'].includes(p.pollutionForecast));
    if (!s.length) throw new Error('no Sydney sites with a forecast');
    return { at: s.map(p => p.pollutionForecastTimeStamp).sort().at(-1).replace(/(\.\d{3})\d+/, '$1'), sites: s.length, clean: s.filter(p => p.pollutionForecast === 'Unlikely').length };
  }],
  ['sydney', 'air', null, async () => {       // NSW air quality network: latest hourly PM2.5, average of Sydney stations
    const api = 'https://data.airquality.nsw.gov.au/api/Data/';
    // Alexandria, Randwick, Rozelle, Liverpool, Macquarie Park, Chullora, Earlwood, Parramatta North, Cook and Phillip.
    // A short list on purpose: the service is slow. All site IDs: get_SiteDetails.
    const sites = [15, 33, 39, 107, 113, 190, 206, 919, 1001], tz = 'Australia/Sydney';
    const day = ms => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(Date.now() + ms));
    const rows = (await json(api + 'get_Observations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      Parameters: ['PM2.5'], Sites: sites, StartDate: day(-6 * 36e5), EndDate: day(864e5), Categories: ['Averages'], SubCategories: ['Hourly'], Frequency: ['Hourly average'] }) }))
      .filter(r => num(r.Value) != null && r.Parameter?.ParameterCode === 'PM2.5' && r.Parameter?.Frequency === 'Hourly average');
    // The newest hour that at least 4 stations have reported. Instruments can read slightly below zero in clean air.
    const hours = new Map(); for (const r of rows) { const k = `${r.Date} ${String(r.Hour).padStart(2, '0')}`; hours.set(k, [...(hours.get(k) ?? []), Math.max(0, r.Value)]); }
    const k = [...hours.keys()].sort().filter(x => hours.get(x).length >= 4).at(-1); if (!k) throw new Error('no recent hourly values');
    const v = hours.get(k), [d, h] = k.split(' ');   // hour 23 = 10 to 11 pm, local time
    const guess = Date.parse(d + 'T00:00:00Z') + Number(h) * 36e5, local = new Date(guess).toLocaleString('sv-SE', { timeZone: tz }).replace(' ', 'T') + 'Z';
    return { at: new Date(guess - (Date.parse(local) - guess)).toISOString(), stations: v.length, pm25: v.reduce((a, b) => a + b, 0) / v.length };
  }],
  // The field names below follow the provider's documentation; check them once the key arrives.
  ['sydney', 'power', 'OPENELECTRICITY_KEY', async () => {
    const j = await json('https://api.openelectricity.org.au/v4/data/network/NEM?metrics=renewable_proportion&network_region=NSW1&interval=1h', { headers: { Authorization: `Bearer ${env.OPENELECTRICITY_KEY}` } });
    const pts = (j.data ?? []).flatMap(s => s.results ?? []).flatMap(r => r.data ?? []).map(p => Array.isArray(p) ? { t: p[0], v: num(p[1]) } : { t: p.timestamp ?? p.date, v: num(p.value) }).filter(p => p.v != null);
    const l = pts.at(-1); if (!l) throw new Error('unexpected response: ' + JSON.stringify(j).slice(0, 300));
    return { at: l.t, renewablePct: l.v };
  }],
  ['new-york', 'buses', 'MTA_KEY', () => buses('new-york', `https://gtfsrt.prod.obanyc.com/vehiclePositions?key=${env.MTA_KEY}`)],
  ['sydney', 'buses', 'TFNSW_KEY', () => buses('sydney', 'https://api.transport.nsw.gov.au/v1/gtfs/vehiclepos/buses', { Authorization: `apikey ${env.TFNSW_KEY}` })],
  ...cfg.cities.filter(c => c.emberCode).map(c => [c.id, 'ember', 'EMBER_KEY', () => ember(c.id)])
];

async function station(c) {
  const st = c.heat?.station, file = `data/station-${c.id}.json`; if (!st?.ghcnId) return;
  const old = await readJSON(file);
  if (old && old.station === st.ghcnId && Date.now() - Date.parse(old.updated) < 20 * 36e5) return console.log(`${c.id} station: fresh`);
  // Columns: ID, DATE (YYYYMMDD), ELEMENT, DATA_VALUE (tenths of °C), M_FLAG, Q_FLAG (set = failed a quality check), …
  const txt = await (await get(`https://noaa-ghcn-pds.s3.amazonaws.com/csv/by_station/${st.ghcnId}.csv`)).text();
  const from = `${cfg.heat.trendStartYear}0101`, by = new Map();
  for (const line of txt.split('\n')) { const f = line.split(','); if (f[2] === 'TMAX' && !f[5] && f[1] >= from && num(f[3]) != null) by.set(f[1], Number(f[3]) / 10); }
  if (by.size < 3650) throw new Error(`only ${by.size} days found`);
  const iso = d => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, days = [...by.keys()].sort(), start = iso(days[0]), end = iso(days.at(-1)), tmax = [];
  for (let t = Date.parse(start); t <= Date.parse(end); t += 864e5) tmax.push(by.get(new Date(t).toISOString().slice(0, 10).replaceAll('-', '')) ?? null);
  await writeFile(file, JSON.stringify({ station: st.ghcnId, name: st.name, source: 'NOAA GHCN-Daily', updated: now, start, end, tmax }) + '\n');
  console.log(`${c.id} station: ${tmax.length} days, ${start} to ${end}, ${tmax.filter(v => v == null).length} missing`);
}

await mkdir('data', { recursive: true });
let ok = 0, failed = 0;
const run = async (name, fn) => { try { await fn(); ok++; } catch (e) { failed++; console.error(`::warning::${name}: ${hide(e.message)} (keeping the previous value)`); } };
await Promise.all([
  ...jobs.map(([id, key, secret, fn]) => {
    if (secret && !env[secret]) return console.log(`${id} ${key}: no ${secret} secret, skipped`);
    return run(`${id} ${key}`, async () => { const v = await fn(); (out.cities[id] ??= {})[key] = v; console.log(`${id} ${key}: ok`, JSON.stringify(v)); });
  }),
  ...cfg.cities.map(c => run(`${c.id} station`, () => station(c)))
]);
out.updated = now;
await writeFile('data/cities.json', JSON.stringify(out, null, 1) + '\n');
if (!ok && failed) process.exit(1);
