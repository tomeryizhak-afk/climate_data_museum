// Downloads daily station data (max temperature) from Meteostat's free bulk files and writes data/station-daily.json.
// Runs in GitHub Actions (.github/workflows/fetch-station.yml). Node 20+, no dependencies, no key.
// Meteostat bulk daily CSV columns: date, tavg, tmin, tmax, prcp, snow, wdir, wspd, wpgt, pres, tsun
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

const cfg = JSON.parse(await readFile('config.json', 'utf8'));
const st = cfg.heat?.station;
if (!st?.meteostatId) { console.log('No heat.station.meteostatId in config.json, nothing to do'); process.exit(0); }

const url = `https://bulk.meteostat.net/v2/daily/${st.meteostatId}.csv.gz`;
console.log(`Downloading ${url}`);
let buf;
for (let attempt = 1; attempt <= 3 && !buf; attempt++) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'climate-dashboard/1.0 (GitHub Actions)' } });
    if (!r.ok) throw new Error(`HTTP ${r.status} ${r.statusText}`);
    buf = Buffer.from(await r.arrayBuffer());
  } catch (e) {
    console.error(`Attempt ${attempt} failed: ${e.message}`);
    if (attempt < 3) await new Promise(res => setTimeout(res, 5000 * attempt));
  }
}
if (!buf) { console.error('::error::Could not download Meteostat data. Check the station ID in config.json (heat.station.meteostatId).'); process.exit(1); }
let txt;
try { txt = (buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf).toString('utf8'); }
catch (e) { console.error(`::error::Download was not a valid gzip file (${buf.length} bytes): ${e.message}`); process.exit(1); }
console.log(`Got ${buf.length} bytes, ${txt.split('\n').length} lines. First line: ${txt.split('\n')[0]}`);

const byDate = new Map();
for (const line of txt.split('\n')) {
  const c = line.split(',');
  if (!/^\d{4}-\d\d-\d\d$/.test(c[0])) continue;
  const v = c[3] === '' ? null : Number(c[3]);
  byDate.set(c[0], Number.isFinite(v) ? v : null);
}
const dates = [...byDate.keys()].sort();
if (dates.length < 3650) { console.error(`Only ${dates.length} days found; not overwriting`); process.exit(1); }

// Contiguous daily array from the first date to the last, with null for missing days.
const start = dates[0], end = dates[dates.length - 1];
const tmax = [];
for (let t = Date.parse(start + 'T00:00:00Z'); t <= Date.parse(end + 'T00:00:00Z'); t += 864e5) {
  tmax.push(byDate.get(new Date(t).toISOString().slice(0, 10)) ?? null);
}
const out = { station: st.meteostatId, name: st.name, source: 'Meteostat', license: 'CC BY-NC 4.0', updated: new Date().toISOString(), start, end, tmax };
await mkdir('data', { recursive: true });   // the folder may not exist yet in a freshly uploaded repo
await writeFile('data/station-daily.json', JSON.stringify(out) + '\n');
console.log(`Wrote data/station-daily.json: ${tmax.length} days (${start} to ${end}), ${tmax.filter(v => v == null).length} missing`);
const cy = end.slice(0, 4), cur = [...byDate].filter(([d, v]) => d.startsWith(cy) && v != null);
console.log(`${cy}: ${cur.length} days with data, last ${cur.at(-1)?.[0]}, days >= ${cfg.heat.hotDayThresholdC}°C: ${cur.filter(([, v]) => v >= cfg.heat.hotDayThresholdC).length}`);
