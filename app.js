/* Climate Data Museum: live Tel Aviv dashboard.
   Reads config.json, data/metrics.json (static layer) and data/keyed.json (written by the GitHub Action),
   then calls the browser-safe live sources directly. No build step, no libraries. */
{
const VERSION = '2026-12-03i';
console.info('[CDM] dashboard version ' + VERSION);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svgNS = 'http://www.w3.org/2000/svg';

const T = {
  en: {
    title: "Tel Aviv's climate, right now", lede: 'Live readings from open data feeds, next to the numbers that tell the longer story. Updated every few minutes.',
    heatTitle: 'Hot days per year in Tel Aviv', liveH: 'Live gauges', liveP: 'Each tile calls its source straight from this page. Tiles marked "waiting for key" switch on once the key is added.',
    enH: "Israel's power is still mostly fossil", enP: 'Share of electricity from renewables, Israel compared with the EU. Our World in Data, yearly.',
    exH: 'The exhibits', exP: 'The headline numbers, fun facts and sources for each metric. Edit them in data/metrics.json.',
    srcH: 'Sources and status', srcP: 'Where every live number comes from. Please keep these credits visible.',
    thSrc: 'Source', thWhat: 'Feeds', thSt: 'Status', thLic: 'Credit / licence',
    howH: 'How to switch on IMS, Ministry of Environment, Noga and Ember',
    howB: '<p>These four need private keys, so the browser never sees them. A scheduled GitHub Action (<code>.github/workflows/fetch-keyed.yml</code>) fetches them every 30 minutes and writes <code>data/keyed.json</code>, which this page reads.</p><ol><li>Get the key: IMS (ims.gov.il/en/ObservationDataAPI), Ministry of Environmental Protection air API (air.sviva.gov.il, on request), Noga (apim-portal.noga-iso.co.il), Ember (api.ember-energy.org).</li><li>In the GitHub repository: Settings → Secrets and variables → Actions → New secret, named <code>IMS_TOKEN</code>, <code>SVIVA_TOKEN</code>, <code>NOGA_KEY</code> or <code>EMBER_KEY</code>.</li><li>For the Ministry, put a station ID in <code>config.json</code> under keyed.sviva.station; for Noga, paste the Production Mix endpoint under keyed.noga.url.</li><li>Run the workflow once from the Actions tab. The tile switches from "waiting for key" to live.</li></ol>',
    all: 'All', live: 'Live', stale: 'Station last reported at', updated: 'updated', wait: 'Waiting for key', err: "Couldn't load", load: 'Loading…', off: 'Not set up', demo: 'Example value',
    ready: 'Ready, not configured', dailyJob: 'Waiting for the daily GitHub job', source: 'Source',
    notice: 'This preview can\'t call outside data sources, so the live tiles and charts show example values (marked "Example value"). Open the site from GitHub Pages or a local web server to see real live data.',
    noData: 'No data yet', hotDays: n => `${n} hot days`, soFar: 'so far', lastBar: 'The lighter last bar is this year so far.', thresholdSub: (th, a, b, m) => `Days with a high of ${th}°C or more, ${a}–${b}. ${m.kind === 'station' ? `Measured at the ${L(m.name)} weather station (${m.source})${m.fill ? ` through ${dateStr(m.fill.stationEnd)}; after that, ERA5-Land model estimates for the same spot (the station feed hasn't updated since)` : m.stationEnd ? ` through ${dateStr(m.stationEnd)} (the station feed hasn't updated since)` : ''}.` : `Modelled for Tel Aviv by ${m.name || 'ERA5'} (${m.source || 'Open-Meteo'}); station data will replace it once the daily job runs.`}`, gapNote: 'Pale bars mark years with missing days.', through: d => `Data through ${d}.`, gapTip: n => `only ${n} days recorded`, filledTip: n => `${n} days estimated by ERA5-Land`,
    // tiles
    weather: 'Temperature now', weatherSub: (f, h) => `Feels like ${f}°C · today's high ${h}°C`,
    waqi: 'Air quality index (stations)', waqiSub: (lvl, pm, st) => `${lvl}${pm != null ? ` · PM2.5 index ${pm}` : ''} · ${st}`,
    airModel: 'Fine particles PM2.5 (model)', airModelSub: (p10, no2, eu) => `PM10 ${p10} · NO₂ ${no2} μg/m³ · European AQI ${eu}`,
    buses: 'Buses on the road', busesSub: t => `reporting in the Tel Aviv area at ${t}`, national: n => `${n} across Israel`,
    bikes: 'Tel-O-Fun bikes free', bikesSub: (n, e) => `across ${n} stations${e ? ` · ${e} e-bikes` : ''}`,
    nature: 'Species seen in the city', natureSub: (n, d) => `${n} observations around Tel Aviv in the past ${d} days (GBIF)`,
    hotdays: 'Hot days this year', hotdaysYear: y => `Hot days in ${y}`, hotSubYear: (th, y, avg, a, b) => `days ≥ ${th}°C in ${y}. In ${a}–${b}: ${avg} a year on average`, hotSub: (th, y, end, avg, a, b) => `days ≥ ${th}°C in ${y} through ${end}. Same stretch in ${a}–${b}: ${avg} on average`,
    renew: 'Renewable electricity', renewSub: (y, eu) => `of Israel's electricity in ${y}${eu != null ? ` (EU ${eu}%)` : ''}`,
    ims: 'IMS station temperature', imsSub: (st, rh) => `${st}${rh != null ? ` · humidity ${rh}%` : ''}`,
    sviva: 'Ministry air station PM2.5', svivaSub: s => s,
    noga: 'Renewables on the grid now', nogaSub: 'Noga, Israel\'s grid operator',
    ember: 'Renewables, latest month', emberSub: m => `Ember monthly generation data, ${m}`,
    cbs: 'CBS series', gov: 'data.gov.il dataset',
    aqi: ['Good', 'Moderate', 'Unhealthy for sensitive groups', 'Unhealthy', 'Very unhealthy', 'Hazardous'],
    israel: 'Israel', eu: 'EU',
    foot: 'Built for the Climate Data Museum. Data: Open-Meteo (CC BY 4.0), World Air Quality Index project and the Israeli Ministry of Environmental Protection, Our World in Data (CC BY 4.0), Hasadna Open Bus Stride, CityBikes, GBIF, CBS, data.gov.il, IMS, Noga, Ember (CC BY 4.0).'
  },
  he: {
    title: 'האקלים של תל אביב, עכשיו', lede: 'נתונים חיים ממקורות מידע פתוחים, לצד המספרים שמספרים את הסיפור הארוך. מתעדכן כל כמה דקות.',
    heatTitle: 'ימים חמים בשנה בתל אביב', liveH: 'מדדים חיים', liveP: 'כל אריח פונה למקור שלו ישירות מהדף. אריחים שמסומנים "ממתין למפתח" יופעלו כשיתווסף מפתח.',
    enH: 'החשמל בישראל עדיין בעיקר מדלק מאובנים', enP: 'חלק החשמל מאנרגיה מתחדשת, ישראל לעומת האיחוד האירופי. Our World in Data, שנתי.',
    exH: 'התערוכה', exP: 'המספר המרכזי, עובדות מעניינות ומקורות לכל מדד. עורכים אותם בקובץ data/metrics.json.',
    srcH: 'מקורות ומצב', srcP: 'מאיפה מגיע כל מספר חי. נא להשאיר את הקרדיטים גלויים.',
    thSrc: 'מקור', thWhat: 'מזין', thSt: 'מצב', thLic: 'קרדיט / רישיון',
    howH: 'איך מפעילים את השירות המטאורולוגי, המשרד להגנת הסביבה, נגה ו-Ember',
    howB: '<p>ארבעת המקורות האלה דורשים מפתחות פרטיים, ולכן הדפדפן לא רואה אותם. פעולת GitHub מתוזמנת (<code>.github/workflows/fetch-keyed.yml</code>) מושכת אותם כל 30 דקות וכותבת את <code>data/keyed.json</code>, שהדף קורא.</p><ol><li>משיגים מפתח: השירות המטאורולוגי (ims.gov.il/en/ObservationDataAPI), ה-API של איכות האוויר במשרד להגנת הסביבה (air.sviva.gov.il, לפי בקשה), נגה (apim-portal.noga-iso.co.il), Ember (api.ember-energy.org).</li><li>במאגר ב-GitHub: Settings ← Secrets and variables ← Actions ← New secret, בשם <code>IMS_TOKEN</code>, <code>SVIVA_TOKEN</code>, <code>NOGA_KEY</code> או <code>EMBER_KEY</code>.</li><li>למשרד להגנת הסביבה, מזינים מספר תחנה ב-<code>config.json</code> תחת keyed.sviva.station; לנגה, מדביקים את כתובת Production Mix תחת keyed.noga.url.</li><li>מריצים את ה-workflow פעם אחת מלשונית Actions. האריח יעבור מ"ממתין למפתח" לנתון חי.</li></ol>',
    all: 'הכול', live: 'חי', stale: 'עדכון אחרון מהתחנה:', updated: 'עודכן', wait: 'ממתין למפתח', err: 'הטעינה נכשלה', load: 'טוען…', off: 'לא הוגדר', demo: 'ערך לדוגמה',
    ready: 'מוכן, לא הוגדר', dailyJob: 'ממתין לעבודה היומית ב-GitHub', source: 'מקור',
    notice: 'התצוגה המקדימה הזאת לא יכולה לפנות למקורות מידע חיצוניים, ולכן האריחים והגרפים מציגים ערכים לדוגמה (מסומנים "ערך לדוגמה"). פתחו את האתר מ-GitHub Pages או משרת מקומי כדי לראות נתונים חיים.',
    noData: 'אין עדיין נתונים', hotDays: n => `${n} ימים חמים`, soFar: 'עד כה', lastBar: 'העמודה הבהירה האחרונה היא השנה עד כה.', thresholdSub: (th, a, b, m) => `ימים שבהם הטמפרטורה המרבית הגיעה ל-\u2066${th}°C\u2069 ומעלה, \u2066${a}–${b}\u2069. ${m.kind === 'station' ? `נמדד בתחנה המטאורולוגית ${L(m.name)} (${m.source})${m.fill ? ` עד ${dateStr(m.fill.stationEnd)}; משם והלאה הערכות של מודל ERA5-Land לאותה נקודה (התחנה לא התעדכנה מאז)` : m.stationEnd ? ` עד ${dateStr(m.stationEnd)} (התחנה לא התעדכנה מאז)` : ''}.` : `לפי מודל ${m.name || 'ERA5'} לתל אביב (${m.source || 'Open-Meteo'}); נתוני תחנה יחליפו אותו כשהעבודה היומית תרוץ.`}`, gapNote: 'עמודות בהירות מסמנות שנים עם ימים חסרים.', through: d => `נתונים עד ${d}.`, gapTip: n => `נרשמו רק ${n} ימים`, filledTip: n => `${n} ימים לפי הערכת ERA5-Land`,
    weather: 'הטמפרטורה עכשיו', weatherSub: (f, h) => `מורגשת ${f}°C · המרבית היום ${h}°C`,
    waqi: 'מדד איכות האוויר (תחנות)', waqiSub: (lvl, pm, st) => `${lvl}${pm != null ? ` · מדד PM2.5 ${pm}` : ''} · ${st}`,
    airModel: 'חלקיקים עדינים PM2.5 (מודל)', airModelSub: (p10, no2, eu) => `PM10 ${p10} · NO₂ ${no2} מק"ג/מ"ק · מדד אירופי ${eu}`,
    buses: 'אוטובוסים בדרכים', busesSub: t => `מדווחים באזור תל אביב ב-${t}`, national: n => `${n} בכל הארץ`,
    bikes: 'אופני תל-אופן פנויים', bikesSub: (n, e) => `ב-${n} תחנות${e ? ` · ${e} חשמליים` : ''}`,
    nature: 'מינים שנצפו בעיר', natureSub: (n, d) => `${n} תצפיות באזור תל אביב ב-${d} הימים האחרונים (GBIF)`,
    hotdays: 'ימים חמים השנה', hotdaysYear: y => `ימים חמים ב-${y}`, hotSubYear: (th, y, avg, a, b) => `ימים של ${th}°C ומעלה ב-${y}. ב-\u2066${a}–${b}\u2069: ${avg} בשנה בממוצע`, hotSub: (th, y, end, avg, a, b) => `ימים של ${th}°C ומעלה ב-${y} עד ${end}. באותה תקופה ב-\u2066${a}–${b}\u2069: ${avg} בממוצע`,
    renew: 'חשמל מתחדש', renewSub: (y, eu) => `מהחשמל בישראל ב-${y}${eu != null ? ` (באיחוד האירופי ${eu}%)` : ''}`,
    ims: 'טמפרטורה בתחנת השירות המטאורולוגי', imsSub: (st, rh) => `${st}${rh != null ? ` · לחות ${rh}%` : ''}`,
    sviva: 'PM2.5 בתחנת המשרד להגנת הסביבה', svivaSub: s => s,
    noga: 'אנרגיה מתחדשת ברשת עכשיו', nogaSub: 'נגה, מנהל מערכת החשמל',
    ember: 'מתחדשות, החודש האחרון', emberSub: m => `נתוני ייצור חודשיים של Ember, ${m}`,
    cbs: 'סדרת הלמ"ס', gov: 'מאגר data.gov.il',
    aqi: ['טוב', 'בינוני', 'לא בריא לרגישים', 'לא בריא', 'לא בריא מאוד', 'מסוכן'],
    israel: 'ישראל', eu: 'האיחוד האירופי',
    foot: 'נבנה עבור מוזיאון נתוני האקלים. נתונים: Open-Meteo (CC BY 4.0), פרויקט World Air Quality Index והמשרד להגנת הסביבה, Our World in Data (CC BY 4.0), הסדנא לידע ציבורי (Open Bus Stride), CityBikes, GBIF, הלמ"ס, data.gov.il, השירות המטאורולוגי, נגה, Ember (CC BY 4.0).'
  }
};

let lang = 'en', CFG = null, MET = { metrics: [] }, KEYED = { sources: {} }, cat = 'all', demo = false;
const S = {};          // tile id -> state
const series = { heat: null, renew: null };
const t = (k, ...a) => { const v = T[lang][k] ?? T.en[k] ?? k; return typeof v === 'function' ? v(...a) : v; };
const L = o => o == null ? '' : typeof o === 'string' ? o : (o[lang] ?? o.en ?? '');
const fmt = (n, d = 0) => n == null || isNaN(n) ? '–' : Number(n).toLocaleString(lang === 'he' ? 'he-IL' : 'en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });
const tz = () => CFG?.location?.timezone || 'Asia/Jerusalem';
const dayStr = d => new Intl.DateTimeFormat('en-CA', { timeZone: tz() }).format(d);       // YYYY-MM-DD, local
// Feeds send times in many shapes (ISO, ISO with both an offset and a Z, Unix seconds). Never let one bad value throw.
const toDate = v => {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(v) ? null : v;
  if (typeof v === 'number' || /^\d{9,13}$/.test(String(v))) { const n = Number(v); const d = new Date(n < 1e11 ? n * 1000 : n); return isNaN(d) ? null : d; }
  let d = new Date(v); if (!isNaN(d)) return d;
  d = new Date(String(v).replace(/([+-]\d\d:?\d\d)Z$/, '$1').replace(' ', 'T')); return isNaN(d) ? null : d;
};
const timeStr = v => { const d = toDate(v); try { return d ? new Intl.DateTimeFormat(lang === 'he' ? 'he-IL' : 'en-GB', { timeZone: tz(), hour: '2-digit', minute: '2-digit' }).format(d) : ''; } catch { return ''; } };
const dateStr = s => { const d = toDate(String(s ?? '').slice(0, 10) + 'T12:00:00Z'); try { return d ? new Intl.DateTimeFormat(lang === 'he' ? 'he-IL' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d) : String(s ?? ''); } catch { return String(s ?? ''); } };

// Small localStorage cache for slow, slow-changing feeds (history, yearly data). Safe if storage is unavailable.
const cache = {
  get(k, maxAgeMs) { try { const v = JSON.parse(localStorage.getItem('cdm-' + k)); if (v && Date.now() - v.t < maxAgeMs) return v.d; } catch { } return null; },
  set(k, d) { try { localStorage.setItem('cdm-' + k, JSON.stringify({ t: Date.now(), d })); } catch { } }
};
async function getJSON(url, ms = 15000) {
  const c = new AbortController(); const tm = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
  finally { clearTimeout(tm); }
}
// Site files: look in data/ first, then the site root (in case a manual upload flattened the folders).
async function getSiteJSON(name, ms = 15000) {
  try { return await getJSON(`data/${name}?ts=${Date.now()}`, ms); }
  catch (e) { try { const r = await getJSON(`${name}?ts=${Date.now()}`, ms); console.warn(`[CDM] ${name} found at the site root, not in data/`); return r; } catch { throw e; } }
}
async function getText(url, ms = 20000) {
  const c = new AbortController(); const tm = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text(); }
  finally { clearTimeout(tm); }
}

/* ---------- tiles: definitions ---------- */
const SRC = {
  openMeteo: { name: 'Open-Meteo', url: 'https://open-meteo.com/', lic: 'CC BY 4.0' },
  waqi: { name: 'World Air Quality Index (aqicn.org)', url: 'https://aqicn.org/city/israel/tel-aviv/', lic: 'WAQI project + Israeli Ministry of Environmental Protection' },
  owid: { name: 'Our World in Data', url: 'https://ourworldindata.org/grapher/share-electricity-renewables', lic: 'CC BY 4.0' },
  stride: { name: 'Hasadna Open Bus Stride', url: 'https://open-bus-stride-api.hasadna.org.il/docs', lic: 'Ministry of Transport open data via Hasadna' },
  citybikes: { name: 'CityBikes', url: 'https://citybik.es/', lic: 'CityBikes API' },
  gbif: { name: 'GBIF', url: 'https://www.gbif.org/', lic: 'CC0 / CC BY per dataset' },
  meteostat: { name: 'Meteostat (station data)', url: 'https://meteostat.net/', lic: 'CC BY-NC 4.0; data from NOAA, DWD and national services' },
  ims: { name: 'Israel Meteorological Service', url: 'https://ims.gov.il/en/ObservationDataAPI', lic: 'IMS terms of use' },
  sviva: { name: 'Ministry of Environmental Protection (air.sviva.gov.il)', url: 'https://air.sviva.gov.il/', lic: 'Gov.il terms' },
  noga: { name: 'Noga ISO', url: 'https://apim-portal.noga-iso.co.il/', lic: 'Noga terms' },
  ember: { name: 'Ember', url: 'https://ember-energy.org/', lic: 'CC BY 4.0' },
  cbs: { name: 'Central Bureau of Statistics', url: 'https://www.cbs.gov.il/', lic: 'CBS terms' },
  dataGovIl: { name: 'data.gov.il', url: 'https://data.gov.il/', lic: 'Gov open data' }
};
const TILES = [
  { id: 'weather', src: 'openMeteo', cfg: 'openMeteo', fast: true },
  { id: 'waqi', src: 'waqi', cfg: 'waqi', fast: true },
  { id: 'airModel', src: 'openMeteo', cfg: 'openMeteo', fast: true },
  { id: 'hotdays', src: 'openMeteo', cfg: 'openMeteo' },
  { id: 'renew', src: 'owid', cfg: 'owid' },
  { id: 'buses', src: 'stride', cfg: 'stride', fast: true },
  { id: 'bikes', src: 'citybikes', cfg: 'citybikes', fast: true },
  { id: 'nature', src: 'gbif', cfg: 'gbif' },
  { id: 'ims', src: 'ims', keyed: 'ims' },
  { id: 'sviva', src: 'sviva', keyed: 'sviva' },
  { id: 'noga', src: 'noga', keyed: 'noga' },
  { id: 'ember', src: 'ember', keyed: 'ember' },
  { id: 'cbs', src: 'cbs', cfg: 'cbs' },
  { id: 'dataGovIl', src: 'dataGovIl', cfg: 'dataGovIl' }
];
const tileOn = d => d.keyed ? CFG.keyed?.[d.keyed]?.enabled !== false : CFG[d.cfg]?.enabled !== false;
const shown = () => TILES.filter(d => tileOn(d) && !((d.id === 'cbs' || d.id === 'dataGovIl') && !CFG[d.cfg]?.enabled));

/* each loader returns {val, sub, at, raw?} or throws */
const LOAD = {
  async weather() {
    const { lat, lon } = CFG.location;
    const r = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m&daily=temperature_2m_max&forecast_days=1&timezone=${encodeURIComponent(tz())}`);
    return { n: r.current.temperature_2m, f: r.current.apparent_temperature, h: r.daily.temperature_2m_max[0], at: Date.now() };
  },
  async airModel() {
    const { lat, lon } = CFG.location;
    const r = await getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm2_5,pm10,nitrogen_dioxide,european_aqi`);
    const c = r.current; return { pm25: c.pm2_5, pm10: c.pm10, no2: c.nitrogen_dioxide, eu: c.european_aqi, at: Date.now() };
  },
  async waqi() {
    const w = CFG.waqi; const r = await getJSON(`https://api.waqi.info/feed/${encodeURIComponent(w.feed)}/?token=${encodeURIComponent(w.token)}`);
    if (r.status !== 'ok') throw new Error(String(r.data));
    const d = r.data; return { aqi: Number(d.aqi), pm: d.iaqi?.pm25?.v ?? null, station: d.city?.name || w.feed, at: d.time?.iso || (d.time?.s && d.time?.tz ? d.time.s.replace(' ', 'T') + d.time.tz : null) || (d.time?.v ? d.time.v * 1000 : Date.now()) };
  },
  async buses() {
    // Stride stores the national SIRI feed as one "snapshot" per minute, each holding every bus position in Israel.
    // Take the newest fully loaded snapshot and count the distinct rides inside the Tel Aviv box.
    const api = 'https://open-bus-stride-api.hasadna.org.il';
    const snaps = await getJSON(`${api}/siri_snapshots/list?limit=10&order_by=id%20desc`, 20000);
    const done = (snaps || []).filter(x => /loaded|success|done/i.test(String(x.etl_status)) && (x.num_successful_parse_vehicle_locations || 0) > 0);
    const snap = done[0] || (snaps || [])[1];
    if (!snap) throw new Error('no loaded snapshot');
    const b = CFG.location.bbox;
    const inBox = v => v.lat >= b.latMin && v.lat <= b.latMax && v.lon >= b.lonMin && v.lon <= b.lonMax;
    const box = `&lat__greater_or_equal=${b.latMin}&lat__lower_or_equal=${b.latMax}&lon__greater_or_equal=${b.lonMin}&lon__lower_or_equal=${b.lonMax}`;
    const url = extra => `${api}/siri_vehicle_locations/list?siri_snapshot_ids=${snap.id}${extra}&limit=15000`;
    let list;
    try { list = await getJSON(url(box), 25000); }
    catch (e) { console.warn('[CDM] buses: area filter failed, filtering in the browser instead', e); list = await getJSON(url(''), 30000); }
    list = (Array.isArray(list) ? list : []).filter(inBox);
    const ids = new Set(list.map(v => v.siri_ride__vehicle_ref || v.siri_ride__id || v.siri_ride_stop_id || v.id));
    const lim = Date.now() + 5 * 60000;
    const at = Math.max(0, ...list.map(v => toDate(v.recorded_at_time)?.getTime() || 0).filter(x => x <= lim)) || toDate(snap.etl_end_time) || Date.now();
    console.info(`[CDM] buses: snapshot ${snap.snapshot_id}, ${list.length} positions in the box, ${ids.size} distinct buses, ${snap.num_successful_parse_vehicle_locations} nationwide`);
    return { n: ids.size, national: snap.num_successful_parse_vehicle_locations ?? null, at };
  },
  async bikes() {
    let id = CFG.citybikes.networkId, r;
    try { r = await getJSON(`https://api.citybik.es/v2/networks/${encodeURIComponent(id)}`); }
    catch (e) {
      const all = await getJSON('https://api.citybik.es/v2/networks?fields=id,name,location');
      const hit = all.networks.find(n => /tel[ -]?aviv/i.test(n.location?.city || '') || /tel-o-fun/i.test(n.name || ''));
      if (!hit) throw e; r = await getJSON(`https://api.citybik.es/v2/networks/${hit.id}`);
    }
    const st = r.network.stations || [];
    const free = st.reduce((s, x) => s + (x.free_bikes || 0), 0);
    const eb = st.reduce((s, x) => s + (x.extra?.ebikes || 0), 0);
    const lim = Date.now() + 5 * 60000; const at = Math.max(0, ...st.map(x => toDate(x.timestamp)?.getTime() || 0).filter(x => x <= lim));
    return { n: free, stations: st.length, eb, at: at || Date.now() };
  },
  async nature() {
    const b = CFG.location.bbox, days = CFG.gbif.days || 365;
    const to = dayStr(new Date()), from = dayStr(new Date(Date.now() - days * 864e5));
    let r = cache.get('gbif-' + days, 6 * 36e5);
    if (!r) { const j = await getJSON(`https://api.gbif.org/v1/occurrence/search?decimalLatitude=${b.latMin},${b.latMax}&decimalLongitude=${b.lonMin},${b.lonMax}&eventDate=${from},${to}&limit=0&facet=speciesKey&facetLimit=5000`, 20000); r = { count: j.count, facets: [{ counts: { length: j.facets?.[0]?.counts?.length ?? 0 } }] }; cache.set('gbif-' + days, r); }
    return { n: r.facets?.[0]?.counts?.length ?? 0, obs: r.count, days, at: Date.now() };
  },
  async hotdays() {
    const H = CFG.heat, { lat, lon } = CFG.location, y0 = H.trendStartYear;
    // 1) Real station data (written daily by the GitHub Action). 2) Fallback: Open-Meteo reanalysis model.
    try {
      const st = await getSiteJSON('station-daily.json');
      if (st?.tmax?.length > 3650 && st.start) {
        series.heatMeta = { kind: 'station', name: { en: st.name || H.station?.name, he: H.station?.name_he || st.name }, source: st.source || 'Meteostat' };
        const s0 = new Date(st.start + 'T12:00:00Z').getTime();
        const allT = st.tmax.map((_, i) => new Date(s0 + i * 864e5).toISOString().slice(0, 10));
        const keep = allT.map((d, i) => +d.slice(0, 4) >= y0 ? i : -1).filter(i => i >= 0);
        let last = keep.length - 1; while (last > 0 && st.tmax[keep[last]] == null) last--;
        const times = keep.slice(0, last + 1).map(i => allT[i]), vals = keep.slice(0, last + 1).map(i => st.tmax[i]);
        const stationEnd = times[times.length - 1];
        // Station files can stop updating. Fill the days since then with ERA5-Land model estimates at the station, clearly labelled.
        const fillTo = dayStr(new Date(Date.now() - 6 * 864e5));
        let fillFrom = null;
        if (H.fillGapsWithModel && stationEnd < dayStr(new Date(Date.now() - 10 * 864e5))) {
          fillFrom = new Date(Date.parse(stationEnd + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
          try {
            const slat = H.station?.lat ?? lat, slon = H.station?.lon ?? lon, key = `fill-${slat}-${slon}-${fillFrom}`;
            let f = cache.get(key, 24 * 36e5);
            if (!f) {
              const r = await getJSON(`https://archive-api.open-meteo.com/v1/archive?latitude=${slat}&longitude=${slon}&start_date=${fillFrom}&end_date=${fillTo}&daily=temperature_2m_max&models=era5_land&timezone=${encodeURIComponent(tz())}`, 25000);
              f = { time: r.daily.time, tmax: r.daily.temperature_2m_max }; cache.set(key, f);
            }
            f.time.forEach((d, i) => { if (f.tmax[i] != null && d >= fillFrom && d <= fillTo) { times.push(d); vals.push(f.tmax[i]); } });
            series.heatMeta.fill = { from: fillFrom, to: times[times.length - 1], stationEnd };
          } catch (e) { console.warn('[CDM] hot days: could not fill the gap after the station data', e); fillFrom = null; series.heatMeta.stationEnd = stationEnd; }
        }
        return heatFrom(times, vals, times[times.length - 1], series.heatMeta.fill ? fillFrom : null);
      }
    } catch (e) { console.info('[CDM] hot days: no station file yet, using the model fallback'); }
    const model = H.fallbackModel || 'era5_land';
    const end = dayStr(new Date(Date.now() - 6 * 864e5)), key = `archive-${model}-${lat}-${lon}-${y0}`;
    let d = cache.get(key, 24 * 36e5);   // 40 years of daily data changes once a day: fetch it at most daily
    if (!d) {
      const r = await getJSON(`https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${y0}-01-01&end_date=${end}&daily=temperature_2m_max&models=${encodeURIComponent(model)}&timezone=${encodeURIComponent(tz())}`, 30000);
      d = { start: r.daily.time[0], tmax: r.daily.temperature_2m_max, end: r.daily.time[r.daily.time.length - 1] };
      cache.set(key, d);
    }
    series.heatMeta = { kind: 'model', name: model === 'era5_land' ? 'ERA5-Land (~9 km)' : model, source: 'Open-Meteo' };
    const s0 = new Date(d.start + 'T12:00:00Z').getTime();
    const times = d.tmax.map((_, i) => new Date(s0 + i * 864e5).toISOString().slice(0, 10));
    return heatFrom(times, d.tmax, d.end);
  },
  async renew() {
    let R = cache.get('owid-v2', 24 * 36e5);   // yearly data: fetch at most daily
    if (!R) {
      // The full CSV (all countries, every year). Tomer verified it loads in the browser; it's cached for a day.
      const txt = await getText('https://ourworldindata.org/grapher/share-electricity-renewables.csv?useColumnShortNames=true', 30000);
      const rows = csv(txt).filter(r => r.length > 2); const h = rows.shift().map(x => x.trim());
      const yi = h.findIndex(x => /^year$/i.test(x)), ei = h.findIndex(x => /^entity$/i.test(x));
      let vi = h.findIndex(x => /renew/i.test(x)); if (vi < 0) vi = h.length - 1;
      const num = x => (x == null || String(x).trim() === '') ? NaN : Number(x);   // empty cell = missing, not 0
      const pick = name => rows.filter(r => r[ei] === name).map(r => ({ y: num(r[yi]), v: num(r[vi]) })).filter(p => isFinite(p.y) && isFinite(p.v)).sort((a, b) => a.y - b.y);
      R = { il: pick('Israel'), eu: pick(CFG.owid.compareEntity || 'European Union (27)') };
      if (R.il.length < 3) throw new Error(`unexpected OWID format (columns: ${h.join(', ')})`);
      cache.set('owid-v2', R);
    }
    const { il, eu } = R;
    series.renew = { il, eu };
    const last = il[il.length - 1], euL = eu.find(p => p.y === last.y);
    return { v: last.v, y: last.y, eu: euL?.v ?? null, at: Date.now() };
  },
  async cbs() {
    const c = CFG.cbs; const r = await getJSON(`https://apis.cbs.gov.il/series/data/list?id=${encodeURIComponent(c.seriesId)}&format=json&lang=en&last=1`);
    const obs = r?.DataSet?.Series?.[0]?.obs?.[0] ?? r?.DataSet?.Series?.[0]?.obs; const o = Array.isArray(obs) ? obs[0] : obs;
    if (!o) throw new Error('no data'); return { v: o.Value, p: o.TimePeriod, at: Date.now() };
  },
  async dataGovIl() {
    const c = CFG.dataGovIl; const r = await getJSON(`https://data.gov.il/api/3/action/datastore_search?resource_id=${encodeURIComponent(c.resourceId)}&limit=1&sort=_id%20desc`);
    const rec = r.result?.records?.[0]; if (!rec) throw new Error('no data'); return { v: rec[c.valueField], at: Date.now() };
  }
};

function heatFrom(times, tmax, end, fillFrom = null) {
  if (CFG.heat.showCurrentYear === false) {   // complete years only: cut everything from 1 Jan of this year
    const cutoff = dayStr(new Date()).slice(0, 4) + '-01-01';
    const n = times.findIndex(d => d >= cutoff);
    if (n >= 0) { times = times.slice(0, n); tmax = tmax.slice(0, n); }
    end = times[times.length - 1];
    if (series.heatMeta) { series.heatMeta.fill = null; series.heatMeta.stationEnd = null; }
  }
  const th = CFG.heat.hotDayThresholdC, byY = {}, cov = {}, filled = {}, md = end.slice(5);
  const sameStretch = {}, stretchCov = {};
  times.forEach((d, i) => {
    const y = +d.slice(0, 4), v = tmax[i]; if (v == null || !isFinite(v)) return;
    byY[y] = (byY[y] || 0) + (v >= th ? 1 : 0); cov[y] = (cov[y] || 0) + 1;
    if (fillFrom && d >= fillFrom) filled[y] = (filled[y] || 0) + 1;
    if (d.slice(5) <= md) { sameStretch[y] = (sameStretch[y] || 0) + (v >= th ? 1 : 0); stretchCov[y] = (stretchCov[y] || 0) + 1; }
  });
  const years = Object.keys(byY).map(Number).sort((a, b) => a - b), cur = +end.slice(0, 4);
  // A past year with under 90% of its days recorded would undercount: mark it as incomplete.
  const fullOnly = CFG.heat.showCurrentYear === false;
  series.heat = years.map(y => ({ y, n: byY[y], partial: !fullOnly && y === cur, gap: y !== cur && cov[y] < 329, days: cov[y], filled: filled[y] || 0 }));
  const full = years.filter(y => (fullOnly || y !== cur) && cov[y] >= 329);
  const base = full.slice(0, 10);
  const avg = base.length ? base.reduce((s, y) => s + ((fullOnly ? byY[y] : sameStretch[y]) || 0), 0) / base.length : null;
  series.heatEnd = CFG.heat.showCurrentYear === false ? null : end;
  return { n: byY[cur] ?? 0, y: cur, end, avg, a: base[0], b: base[base.length - 1], at: Date.now() };
}

function csv(txt) {
  const out = []; let row = [], f = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) { if (c === '"') { if (txt[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); out.push(row); row = []; f = ''; } else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); out.push(row); }
  return out;
}

/* ---------- keyed sources (from data/keyed.json) ---------- */
function keyedState(id) {
  const k = KEYED.sources?.[id];
  if (!k) return { st: 'wait' };
  return { st: 'live', d: k, at: k.updated };
}

/* ---------- tile view ---------- */
function aqiLevel(a) { const i = a <= 50 ? 0 : a <= 100 ? 1 : a <= 150 ? 2 : a <= 200 ? 3 : a <= 300 ? 4 : 5; return { i, txt: t('aqi')[i], cls: i === 0 ? 'live' : i === 1 ? 'demo' : 'err' }; }

function view(id) { try { return viewRaw(id); } catch (e) { console.error('[CDM] view', id, e); return { val: '–', sub: '', label: T[lang][id] && typeof T[lang][id] === 'string' ? T[lang][id] : id }; } }
function viewRaw(id) {
  const s = S[id] || { st: 'load' }, d = s.d || {};
  let val = '–', sub = '';
  if (s.st === 'live' || s.st === 'demo') {
    switch (id) {
      case 'weather': val = `${fmt(d.n, 1)}°C`; sub = t('weatherSub', fmt(d.f, 1), fmt(d.h, 1)); break;
      case 'waqi': { const l = aqiLevel(d.aqi); val = fmt(d.aqi); sub = t('waqiSub', `<span class="lvl st ${l.cls}">${esc(l.txt)}</span>`, d.pm, esc(d.station)); break; }
      case 'airModel': val = `${fmt(d.pm25, 1)} μg/m³`; sub = t('airModelSub', fmt(d.pm10, 1), fmt(d.no2, 1), fmt(d.eu)); break;
      case 'buses': val = fmt(d.n); sub = t('busesSub', timeStr(d.at)) + (d.national ? ` · ${t('national', fmt(d.national))}` : ''); break;
      case 'bikes': val = fmt(d.n); sub = t('bikesSub', fmt(d.stations), d.eb ? fmt(d.eb) : 0); break;
      case 'nature': val = fmt(d.n); sub = t('natureSub', fmt(d.obs), fmt(d.days)); break;
      case 'hotdays': val = fmt(d.n); sub = d.avg == null ? '' : CFG.heat.showCurrentYear === false ? t('hotSubYear', CFG.heat.hotDayThresholdC, d.y, fmt(d.avg, 1), d.a, d.b) : t('hotSub', CFG.heat.hotDayThresholdC, d.y, dateStr(d.end), fmt(d.avg, 1), d.a, d.b); break;
      case 'renew': val = `${fmt(d.v, 1)}%`; sub = t('renewSub', d.y, d.eu != null ? fmt(d.eu, 1) : null); break;
      case 'ims': { const v = d.values || {}; val = `${fmt(v.TD, 1)}°C`; sub = t('imsSub', esc(d.stationName || CFG.keyed.ims.stationName), v.RH != null ? fmt(v.RH) : null); break; }
      case 'sviva': { const v = d.values || {}; val = `${fmt(v['PM2.5'] ?? v.PM25, 1)} μg/m³`; sub = esc([d.stationName, ...Object.entries(v).filter(([k]) => !/PM2\.?5/.test(k)).slice(0, 3).map(([k, x]) => `${k} ${fmt(x, 1)}`)].filter(Boolean).join(' · ')); break; }
      case 'noga': val = `${fmt(d.renewablePct, 1)}%`; sub = t('nogaSub'); break;
      case 'ember': val = `${fmt(d.renewablePct, 1)}%`; sub = t('emberSub', esc(d.month)); break;
      case 'cbs': val = `${esc(d.v)}${esc(CFG.cbs.unit || '')}`; sub = `${esc(L({ en: CFG.cbs.label, he: CFG.cbs.label_he }))} · ${esc(d.p)}`; break;
      case 'dataGovIl': val = esc(d.v); sub = esc(L({ en: CFG.dataGovIl.label, he: CFG.dataGovIl.label_he })); break;
    }
  }
  const label = id === 'hotdays' && CFG.heat.showCurrentYear === false ? t('hotdaysYear', S.hotdays?.d?.y ?? '') : id === 'cbs' ? L({ en: CFG.cbs.label, he: CFG.cbs.label_he }) : id === 'dataGovIl' ? L({ en: CFG.dataGovIl.label, he: CFG.dataGovIl.label_he }) : t(id);
  return { val, sub, label };
}
function statusHtml(id) {
  const s = S[id] || { st: 'load' };
  const at = toDate(s.at), def = TILES.find(x => x.id === id);
  const stale = s.st === 'live' && def?.fast && at && Date.now() - at.getTime() > 2 * 36e5;   // live feeds older than 2 hours
  const txt = stale ? `${t('stale')} ${timeStr(at)}` : s.st === 'live' ? `${t('live')}${at ? ` · ${t('updated')} ${timeStr(at)}` : ''}` : t(s.st);
  const msg = s.st === 'err' ? `${t('err')}: ${s.msg || ''}` : '';
  return `<span class="st ${stale ? 'demo' : s.st}" title="${esc(msg)}">${esc(txt)}</span>`;
}
const srcOf = d => d.id === 'hotdays' && series.heatMeta?.kind === 'station' ? SRC.meteostat : SRC[d.src];
function renderTiles() {
  $('#tiles').innerHTML = shown().map(d => {
    const v = view(d.id), src = srcOf(d);
    return `<article class="tile" id="t-${d.id}"><div class="lab">${esc(v.label)}</div><div class="val">${v.val}</div><div class="sub">${v.sub}</div>
      <div class="src">${statusHtml(d.id)} · <a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(src.name)}</a></div></article>`;
  }).join('');
}
function renderNow() {
  const items = [['weather', d => `${fmt(d.n, 1)}°C`, 'weather'], ['waqi', d => fmt(d.aqi), 'waqi'], ['buses', d => fmt(d.n), 'buses'], ['bikes', d => fmt(d.n), 'bikes'], ['renew', d => `${fmt(d.v, 1)}%`, 'renew']];
  $('#now').innerHTML = items.filter(([id]) => shown().some(x => x.id === id)).map(([id, f, k]) => {
    const s = S[id]; const ok = s && (s.st === 'live' || s.st === 'demo');
    return `<div><b>${ok ? f(s.d) : '–'}</b><span>${esc(t(k))}${s?.st === 'demo' ? ` · ${esc(t('demo'))}` : ''}</span></div>`;
  }).join('');
}

/* ---------- charts ---------- */
const ro = new ResizeObserver(() => { safe(drawHeat); safe(drawRenew); });
function tipAt(fig, html, x, y) {
  const tip = fig.querySelector('.tip'); tip.innerHTML = html; tip.style.opacity = 1;
  const W = fig.clientWidth, w = tip.offsetWidth; tip.style.left = Math.min(Math.max(0, x - w / 2), W - w) + 'px'; tip.style.top = Math.max(0, y - 44) + 'px';
}
function drawHeat() {
  const fig = $('#heatFig'), s = fig.querySelector('svg'), data = series.heat; const W = fig.clientWidth, H = fig.clientHeight;
  const th = CFG?.heat?.hotDayThresholdC ?? 33;
  if (!data || !data.length) { s.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="currentColor" opacity=".7" font-size="15">${esc(S.hotdays?.st === 'err' ? t('err') : t('load'))}</text>`; return; }
  const hm = series.heatMeta || {}; $('#heatSub').textContent = t('thresholdSub', th, data[0].y, data[data.length - 1].y, hm) + (series.heatEnd ? ` ${t('through', dateStr(series.heatEnd))}` : '') + (data[data.length - 1].partial ? ` ${t('lastBar')}` : '') + (data.some(d => d.gap) ? ` ${t('gapNote')}` : '') + (demo ? ` ${t('demo')}.` : '');
  const m = { l: 34, r: 8, t: 22, b: 26 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
  const max = Math.max(5, ...data.map(d => d.n)); const step = max > 60 ? 20 : max > 25 ? 10 : 5; const top = Math.ceil(max / step) * step;
  const bw = iw / data.length, gap = Math.min(2, bw * 0.2);
  const X = i => m.l + i * bw, Y = v => m.t + ih - v / top * ih;
  let g = '';
  for (let v = 0; v <= top; v += step) g += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" opacity=".18"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="currentColor" opacity=".75">${v}</text>`;
  const every = W < 520 ? 10 : 5;
  const maxI = data.reduce((bi, d, i) => d.n > data[bi].n && !d.partial && !d.gap ? i : bi, 0);
  data.forEach((d, i) => {
    const h = Math.max(0, ih - (Y(d.n) - m.t)), x = X(i) + gap / 2, w = Math.max(1, bw - gap), r = Math.min(4, w / 2);
    const col = d.partial || d.gap ? 'var(--heatSoft)' : 'var(--heat)';
    if (h <= 0 && d.partial) g += `<rect x="${x}" y="${m.t + ih - 2}" width="${w}" height="2" fill="${col}"/><text x="${X(i) + bw / 2}" y="${m.t + ih - 6}" text-anchor="middle" font-size="12" fill="currentColor">0</text>`;
    if (h > 0) g += `<path d="M${x},${m.t + ih} v${-(h - r)} q0,${-r} ${r},${-r} h${w - 2 * r} q${r},0 ${r},${r} v${h - r} z" fill="${col}"/>`;
    if (d.y % every === 0) g += `<text x="${X(i) + bw / 2}" y="${H - 6}" text-anchor="middle" font-size="12" fill="currentColor" opacity=".75">${d.y}</text>`;
  });
  const md = data[maxI], ax = Math.min(Math.max(X(maxI) + bw / 2, m.l + 30), W - m.r - 30); g += `<text x="${ax}" y="${Y(md.n) - 6}" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">${md.y}: ${md.n}</text>`;
  data.forEach((d, i) => g += `<rect class="hit" data-i="${i}" x="${X(i)}" y="${m.t}" width="${bw}" height="${ih}" fill="transparent"/>`);
  s.innerHTML = g;
  s.onpointermove = e => { const i = e.target.dataset?.i; if (i == null) return; const d = data[i]; tipAt(fig, `<b>${d.y}</b>: ${esc(t('hotDays', d.n))}${d.partial ? ` (${esc(t('soFar'))})` : ''}${d.gap ? ` (${esc(t('gapTip', d.days))})` : ''}${d.filled ? ` · ${esc(t('filledTip', d.filled))}` : ''}`, X(+i) + bw / 2, Y(d.n)); };
  s.onpointerleave = () => fig.querySelector('.tip').style.opacity = 0;
}
function drawRenew() {
  const fig = $('#enFig'), s = fig.querySelector('svg'), R = series.renew; const W = fig.clientWidth, H = fig.clientHeight;
  $('#enLegend').innerHTML = `<span><i style="background:var(--heat)"></i>${esc(t('israel'))}</span><span><i style="background:var(--eu)"></i>${esc(t('eu'))}</span>${demo ? `<span class="st demo">${esc(t('demo'))}</span>` : ''}`;
  if (!R) { s.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="currentColor" opacity=".7" font-size="15">${esc(S.renew?.st === 'err' ? t('err') : t('load'))}</text>`; return; }
  const from = 2000, il = R.il.filter(p => p.y >= from), eu = R.eu.filter(p => p.y >= from);
  const ys = [...il, ...eu].map(p => p.y), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const top = Math.ceil(Math.max(10, ...il.map(p => p.v), ...eu.map(p => p.v)) / 10) * 10, rtl = false;
  const m = { l: 36, r: W < 520 ? 44 : 64, t: 14, b: 26 }; if (rtl) [m.l, m.r] = [m.r, m.l];
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const X = y => { const f = (y - y0) / Math.max(1, y1 - y0); return rtl ? m.l + iw - f * iw : m.l + f * iw; }, Y = v => m.t + ih - v / top * ih;
  let g = '';
  for (let v = 0; v <= top; v += top > 50 ? 20 : 10) g += `<line x1="${m.l}" x2="${m.l + iw}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" opacity=".14"/><text x="${rtl ? m.l + iw + 6 : m.l - 6}" y="${Y(v) + 4}" text-anchor="${rtl ? 'start' : 'end'}" font-size="12" fill="currentColor" opacity=".7">${v}%</text>`;
  const every = W < 520 ? 10 : 5;
  for (let y = Math.ceil(y0 / every) * every; y <= y1; y += every) g += `<text x="${X(y)}" y="${H - 6}" text-anchor="middle" font-size="12" fill="currentColor" opacity=".7">${y}</text>`;
  const line = (pts, col, name) => {
    if (!pts.length) return '';
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.y).toFixed(1)},${Y(p.v).toFixed(1)}`).join('');
    const l = pts[pts.length - 1];
    return `<path d="${d}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/><circle cx="${X(l.y)}" cy="${Y(l.v)}" r="4" fill="${col}" stroke="var(--panel)" stroke-width="2"/><text x="${X(l.y) + (rtl ? -8 : 8)}" y="${Y(l.v) + 4}" text-anchor="${rtl ? 'end' : 'start'}" font-size="13" font-weight="700" fill="currentColor">${fmt(l.v, 0)}%${W < 520 ? '' : ' ' + esc(name)}</text>`;
  };
  g += line(eu, 'var(--eu)', t('eu')) + line(il, 'var(--heat)', t('israel'));
  g += `<line id="xh" y1="${m.t}" y2="${m.t + ih}" stroke="currentColor" opacity="0"/><rect x="${m.l}" y="${m.t}" width="${iw}" height="${ih}" fill="transparent" id="enHit"/>`;
  s.innerHTML = g;
  const xh = s.querySelector('#xh');
  s.onpointermove = e => {
    const b = s.getBoundingClientRect(), px = e.clientX - b.left; let f = (px - m.l) / iw; if (rtl) f = 1 - f;
    const y = Math.round(y0 + Math.min(1, Math.max(0, f)) * (y1 - y0)); const a = il.find(p => p.y === y), c = eu.find(p => p.y === y);
    xh.setAttribute('x1', X(y)); xh.setAttribute('x2', X(y)); xh.setAttribute('opacity', .4);
    tipAt(fig, `<b>${y}</b> · ${esc(t('israel'))} ${a ? fmt(a.v, 1) + '%' : '–'} · ${esc(t('eu'))} ${c ? fmt(c.v, 1) + '%' : '–'}`, X(y), Y(Math.max(a?.v ?? 0, c?.v ?? 0)));
  };
  s.onpointerleave = () => { fig.querySelector('.tip').style.opacity = 0; xh.setAttribute('opacity', 0); };
}

/* ---------- exhibit labels ---------- */
function renderLabels() {
  const cats = [...new Map(MET.metrics.map(m => [m.category.en, m.category])).values()];
  $('#cats').innerHTML = [{ en: 'all', label: t('all') }, ...cats.map(c => ({ en: c.en, label: L(c) }))]
    .map(c => `<button class="chip-btn" type="button" data-cat="${esc(c.en)}" aria-pressed="${cat === c.en}">${esc(c.label)}</button>`).join('');
  $('#labels').innerHTML = MET.metrics.filter(m => cat === 'all' || m.category.en === cat).map(m => {
    const live = (m.live || []).map(id => id === 'heatTrend' ? 'hotdays' : id === 'owid' ? 'renew' : id).filter(id => shown().some(x => x.id === id));
    const chips = live.map(id => { const v = view(id); const ok = ['live', 'demo'].includes(S[id]?.st); return `<span>${esc(v.label)}: ${ok ? v.val : esc(t(S[id]?.st || 'load'))}</span>`; }).join('');
    return `<article class="label"><div class="cat">${esc(L(m.category))}</div><h3>${esc(L(m.title))}</h3>
      <div class="big">${esc(m.headline?.value)}</div><p class="hl">${esc(L(m.headline?.label))}</p>
      <p class="dat">${esc(L(m.data))}</p>
      ${(m.facts || []).map(f => `<div class="fact">${esc(L(f))} ${f.source ? `<a href="${esc(f.source)}" target="_blank" rel="noopener">${esc(t('source'))}</a>` : ''}</div>`).join('')}
      ${chips ? `<div class="livechips">${chips}</div>` : ''}
      <div class="srcs">${(m.sources || []).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join(' · ')}</div></article>`;
  }).join('');
}

/* ---------- sources table ---------- */
function renderSources() {
  const rows = Object.entries(SRC).map(([k, s]) => {
    const tiles = TILES.filter(d => srcOf(d) === s);
    const on = tiles.filter(d => shown().includes(d));
    const st = on.length ? statusHtml(on[0].id) : `<span class="st off">${esc(k === 'meteostat' ? t('dailyJob') : t('ready'))}</span>`;
    return `<tr><td><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a></td><td>${esc(tiles.map(d => view(d.id).label).join(', '))}</td><td>${st}</td><td>${esc(s.lic)}</td></tr>`;
  });
  $('#srcRows').innerHTML = rows.join('');
}

function renderAll() {
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
  document.title = t('title');
  document.querySelectorAll('[data-t]').forEach(el => { const v = t(el.dataset.t); if (el.dataset.html) el.innerHTML = v; else el.textContent = v; });
  $('#lang').textContent = lang === 'he' ? 'English' : 'עברית';
  $('#notice').textContent = t('notice'); $('#notice').hidden = !demo;
  $('#foot').textContent = t('foot') + (MET.updated ? ` · ${MET.updated}` : '') + ` · v${VERSION}`;
  [renderNow, renderTiles, renderLabels, renderSources, drawHeat, drawRenew].forEach(safe);
}
function safe(fn) { try { fn(); } catch (e) { console.error('[CDM] render', fn.name, e); } }

/* ---------- loading ---------- */
async function runTile(d) {
  if (d.keyed) { S[d.id] = keyedState(d.keyed); return; }
  if (!S[d.id]) S[d.id] = { st: 'load' };
  try { const r = await Promise.race([LOAD[d.id](), new Promise((_, no) => setTimeout(() => no(new Error('timed out')), 45000))]); S[d.id] = { st: 'live', d: r, at: r.at }; }
  catch (e) { S[d.id] = { st: 'err', msg: String(e?.message || e) }; console.warn('[CDM]', d.id, e); }
  if (!demo) { safe(renderNow); safe(renderTiles); safe(renderSources); if (d.id === 'hotdays') safe(drawHeat); if (d.id === 'renew') safe(drawRenew); }
}
async function loadKeyed() { try { KEYED = await getSiteJSON('keyed.json', 10000); } catch { KEYED = { sources: {} }; } }

/* Preview fallback: if every browser-direct source fails (e.g. a sandbox that blocks outside calls), show clearly marked example values. */
function useDemo() {
  demo = true;
  const ex = { weather: { n: 21.4, f: 21.0, h: 23.1 }, waqi: { aqi: 62, pm: 62, station: 'Tel Aviv' }, airModel: { pm25: 14.2, pm10: 31.5, no2: 18.7, eu: 38 },
    buses: { n: 1240, at: Date.now() }, bikes: { n: 612, stations: 238, eb: 0 }, nature: { n: 1180, obs: 21400, days: 365 } };
  for (const [k, d] of Object.entries(ex)) if (S[k]?.st !== 'live') S[k] = { st: 'demo', d };
  if (S.hotdays?.st !== 'live') {
    const y0 = CFG.heat.trendStartYear, cy = new Date().getFullYear();
    series.heat = []; for (let y = y0; y <= cy; y++) series.heat.push({ y, n: Math.max(0, Math.round(6 + (y - y0) * 0.55 + 7 * Math.sin(y * 1.7))), partial: y === cy });
    const last = series.heat[series.heat.length - 1];
    const early = series.heat.slice(0, 10); S.hotdays = { st: 'demo', d: { n: last.n, y: cy, end: dayStr(new Date(Date.now() - 6 * 864e5)), avg: early.reduce((a, d) => a + d.n, 0) / early.length * 0.95, a: y0, b: y0 + 9 } };
  }
  if (S.renew?.st !== 'live') {
    const il = [0.1, 0.1, 0.1, 0.1, 0.2, 0.2, 0.3, 0.3, 0.4, 0.5, 0.6, 0.9, 1.1, 1.6, 2.2, 2.6, 2.6, 3.6, 4.3, 5.8, 7.8, 9.0, 10.2, 11.4, 14.0];
    const eu = [14.9, 14.6, 13.6, 13.9, 14.9, 15.0, 15.8, 16.5, 17.6, 19.8, 21.1, 22.0, 24.6, 26.6, 28.3, 29.3, 29.7, 30.3, 32.1, 34.2, 37.4, 37.6, 38.9, 44.3, 47.4];
    series.renew = { il: il.map((v, i) => ({ y: 2000 + i, v })), eu: eu.map((v, i) => ({ y: 2000 + i, v })) };
    S.renew = { st: 'demo', d: { v: 14.0, y: 2024, eu: 47.4 } };
  }
}

async function boot() {
  try { lang = localStorage.getItem('cdm-lang') || ''; } catch { }
  [CFG, MET] = await Promise.all([getJSON('config.json?ts=' + Date.now()), getSiteJSON('metrics.json').catch(() => ({ metrics: [] }))]);
  lang = lang || CFG.defaultLanguage || 'en';
  await loadKeyed();
  renderAll();
  const ds = shown();
  await Promise.all(ds.map(runTile));
  const direct = ds.filter(d => !d.keyed);
  // Example values are only for previews that can't reach the internet (e.g. the Claude artifact), never on the real site.
  const realSite = /github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname) || location.protocol === 'file:';
  if (!realSite && direct.length && direct.every(d => S[d.id]?.st === 'err')) useDemo();
  renderAll();
  ro.observe($('#heatFig')); ro.observe($('#enFig'));
  if (!demo) setInterval(async () => { await loadKeyed(); await Promise.all(shown().filter(d => d.fast || d.keyed).map(runTile)); renderAll(); }, (CFG.refreshMinutes || 10) * 60000);
}

$('#lang').addEventListener('click', () => { lang = lang === 'he' ? 'en' : 'he'; try { localStorage.setItem('cdm-lang', lang); } catch { } renderAll(); });
$('#cats').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; cat = b.dataset.cat; renderLabels(); });
boot().catch(e => { console.error('[CDM] boot', e); const local = location.protocol === 'file:'; document.querySelector('#tiles').innerHTML = `<p class="notice">Something went wrong while starting the dashboard (${esc(e.message)}). ${local ? 'You opened index.html straight from disk: run a local web server in this folder, e.g. <code>python3 -m http.server</code>, then open http://localhost:8000.' : 'Check that config.json and the data folder are in the site, then reload. The browser console (F12) has details.'}</p>`; });
}
