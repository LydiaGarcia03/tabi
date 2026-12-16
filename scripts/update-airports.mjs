// Builds src/data/airports.json: the world's airports with scheduled flights and an IATA code, for the From / To
// autocomplete of flights (`AirportInput`). Data: OurAirports (https://ourairports.com/data/, public domain), the
// CSV mirrored on GitHub Pages. No API at run time: the app loads the JSON as a lazy chunk, also offline.
// Run manually now and then: `npm run airports:update`, then commit the JSON.

import { writeFile } from 'node:fs/promises'

const SOURCE = 'https://davidmegginson.github.io/ourairports-data/airports.csv'
const REGIONS = 'https://davidmegginson.github.io/ourairports-data/regions.csv'
const OUTPUT = new URL('../src/data/airports.json', import.meta.url)
/** Bigger airports first when two match the same text. */
const SIZE = { large_airport: 0, medium_airport: 1, small_airport: 2 }

/** One CSV line → fields (quoted fields may hold commas and doubled quotes). */
function parseLine(line) {
  const fields = []
  let field = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      fields.push(field)
      field = ''
    } else field += ch
  }
  fields.push(field)
  return fields
}

async function csv(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  const lines = (await response.text()).split(/\r?\n/).filter(Boolean)
  const header = parseLine(lines[0])
  return { rows: lines.slice(1).map(parseLine), col: (name) => header.indexOf(name) }
}

// Region names ("JP-47" → "Okinawa Prefecture"), searched too: "okinawa" finds Naha (OKA).
const regions = await csv(REGIONS)
const regionName = new Map(regions.rows.map((f) => [f[regions.col('code')], f[regions.col('name')]]))

const { rows, col } = await csv(SOURCE)
const [TYPE, NAME, LAT, LNG, COUNTRY, REGION, CITY, SCHEDULED, IATA, KEYWORDS] = [
  'type',
  'name',
  'latitude_deg',
  'longitude_deg',
  'iso_country',
  'iso_region',
  'municipality',
  'scheduled_service',
  'iata_code',
  'keywords',
].map(col)

/** "Paris (Roissy-en-France, Val-d'Oise)" → "Paris": the details go to the searched words. */
const cleanCity = (city) => city.replace(/\s*\(.*\)\s*$/, '').trim()

const byCode = new Map()
for (const f of rows) {
  const code = f[IATA]?.trim().toUpperCase()
  if (!code || !/^[A-Z]{3}$/.test(code) || f[SCHEDULED] !== 'yes' || !(f[TYPE] in SIZE)) continue
  const city = f[CITY].trim()
  // Other words that find it, never shown: the keywords ("Tokyo" for Narita, 成田空港), the city's details, the region.
  const also = [f[KEYWORDS], city !== cleanCity(city) ? city : '', regionName.get(f[REGION]) ?? '']
    .join(' ')
    .replace(/https?:\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const airport = [
    code,
    f[NAME].trim(),
    cleanCity(city) || f[NAME].trim(),
    f[COUNTRY].trim(),
    Math.round(Number(f[LAT]) * 100) / 100,
    Math.round(Number(f[LNG]) * 100) / 100,
    SIZE[f[TYPE]],
    also,
  ]
  const known = byCode.get(code)
  if (!known || airport[6] < known[6]) byCode.set(code, airport)
}

const airports = [...byCode.values()].sort((a, b) => a[6] - b[6] || a[0].localeCompare(b[0]))
// One airport per line: readable diffs when it's updated.
const json = `[\n${airports.map((a) => JSON.stringify(a)).join(',\n')}\n]\n`
await writeFile(OUTPUT, json)
console.log(`${airports.length} airports → src/data/airports.json (${Math.round(json.length / 1024)} kB)`)
