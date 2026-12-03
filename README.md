# Climate Data Museum: live Tel Aviv dashboard

A static site (no build step) that shows live climate data for Tel Aviv next to the exhibit metrics.
English and Hebrew (toggle in the top corner).

## Files
| File | What it is |
|---|---|
| `index.html`, `app.js` | The page and all the live-source adapters |
| `config.json` | Location, refresh rate, hot-day threshold, WAQI token, and on/off switches for every source |
| `data/metrics.json` | The static layer: headline figure, data, sources and fun facts per metric, in English and Hebrew. Edit freely |
| `data/keyed.json` | Written by the GitHub Action for the sources that need private keys. Don't edit by hand |
| `scripts/fetch-keyed.mjs` + `.github/workflows/fetch-keyed.yml` | Scheduled job (every 30 min) for IMS, Ministry of Environmental Protection, Noga and Ember |
| `scripts/fetch-station.mjs` + `.github/workflows/fetch-station.yml` | Daily job: Bet Dagan station max temperatures from Meteostat (no key) → `data/station-daily.json`, used for the hot-days chart. Until it has run, the chart falls back to the Open-Meteo ERA5-Land model (~9 km) |

## Run it locally
Browsers block `fetch()` of local JSON from `file://`, so serve the folder:
```
cd dashboard
python3 -m http.server 8000
```
then open http://localhost:8000.

## Live sources called straight from the browser
Open-Meteo (weather, air quality model, historical archive for hot days), WAQI (station AQI), Our World in Data (renewables CSV),
Hasadna Open Bus Stride (buses reporting in the Tel Aviv bounding box over the last 2 minutes of the feed), CityBikes (Tel-O-Fun),
GBIF (species recorded in the Tel Aviv box). CBS and data.gov.il adapters are ready: add a series ID / resource ID in `config.json`
and set `enabled: true`.

## Switching on the keyed sources
1. Get the keys: IMS (ims.gov.il/en/ObservationDataAPI), Ministry of Environmental Protection air API (on request), Noga (apim-portal.noga-iso.co.il), Ember (api.ember-energy.org).
2. GitHub repo → Settings → Secrets and variables → Actions: add `IMS_TOKEN`, `SVIVA_TOKEN`, `NOGA_KEY`, `EMBER_KEY`.
3. In `config.json`: set `keyed.sviva.station` (e.g. the Levinsky station ID) and `keyed.noga.url` (Production Mix endpoint).
4. Actions tab → "Fetch keyed sources" → Run workflow. The tile flips from "Waiting for key" to live.

The Noga field mapping in `scripts/fetch-keyed.mjs` is a best guess until we see a real response; check it once the key arrives.

## Publish on GitHub Pages
Push this folder to a public repo, then Settings → Pages → Deploy from branch → `main` / root.

## Open questions
- "Hot day" is currently a daily max of 30°C or more (`config.json → heat.hotDayThresholdC`). Agree the definition with Ronit.
- Walkability source: the Times of Israel 15-minute-city link in the Excel is cut off; the label links to the site home page until we have the full URL.
- Credits: WAQI requires attribution to WAQI and the Ministry of Environmental Protection, and non-profits should email them. Open-Meteo, OWID and Ember are CC BY 4.0. The footer and sources table carry these.
