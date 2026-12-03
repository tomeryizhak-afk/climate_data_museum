// Downloads daily station data (max temperature) from Meteostat's free bulk files and writes data/station-daily.json.
// Runs in GitHub Actions (.github/workflows/fetch-station.yml). Node 20+, no dependencies, no key.
// Meteostat bulk daily CSV columns: date, tavg, tmin, tmax, prcp, snow, wdir, wspd, wpgt, pres, tsun
import { readFile, writeFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

const cfg = JSON.parse(await readFile('config.json', 'utf8'));
const st = cfg.heat?.station;
if (!st?.meteostatId) { console.log('No heat.station.meteostatId in config.json, nothing to do'); process.exit(0); }

const url = `https://bulk.meteostat.net/v2/daily/${st.meteostatId}.csv.gz`;
const r = await fetch(url, { headers: { 'User-Agent': 'climate-dashboard/1.0' } });
if (!r.ok) { console.error(`Meteostat ${r.status} for ${url}`); process.exit(1); }
const txt = gunzipSync(Buffer.from(await r.arrayBuffer())).toString('utf8');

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
await writeFile('data/station-daily.json', JSON.stringify(out) + '\n');
console.log(`Wrote ${tmax.length} days (${start} to ${end}), ${tmax.filter(v => v == null).length} missing`);
