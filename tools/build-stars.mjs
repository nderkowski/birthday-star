// Rebuilds stars.js from Wikidata (structured data, CC0 1.0).
// Run with: node tools/build-stars.mjs
// Nothing is written unless every request and every check succeeded.

import { writeFileSync } from 'node:fs';

const SPARQL = 'https://query.wikidata.org/sparql';
const API = 'https://www.wikidata.org/w/api.php';
const AGENT = 'birthday-star-build/0.1 (generic script)';
const LY_TIMES_MAS = 3261.56; // distance in light-years = this / parallax in milliarcseconds
const BATCH = 300;

// Kinds of item that are not stars: planets, brown dwarfs and similar, false detections.
const NOT_A_STAR = new Set(['Q44559', 'Q18611609', 'Q327757', 'Q101600', 'Q1073768', 'Q3132741', 'Q7936582']);

// An older edition of a catalogue is ignored when a newer one measured the same star.
const HIPPARCOS_1997 = 'Q66310660';
const HIPPARCOS_2007 = 'Q28315126';
const GAIA_DR2 = 'Q51905050';
const GAIA_EDR3 = 'Q98668919';
const GAIA_EDR3_SUMMARY = 'Q66061041';
const SPACE = [HIPPARCOS_2007, GAIA_DR2, GAIA_EDR3, GAIA_EDR3_SUMMARY];
const NEWER = {
  [HIPPARCOS_1997]: [HIPPARCOS_2007], [GAIA_DR2]: [GAIA_EDR3, GAIA_EDR3_SUMMARY],
  Q63614970: SPACE, Q29300368: SPACE, // measured from the ground, before the space missions
};

// Double stars whose brightness on Wikidata does not tell what the eye sees.
const MISLEADING = new Set([
  'Q9607724', // Alpha1 Canum Venaticorum, lost in the light of Cor Caroli right beside it
  'Q186463', // 16 Cygni, listed with the brightness of only one of its two stars
]);

const SECOND_COMPONENT = / ([B-Z]|[A-Z][a-z]|[B-Z][A-Z])$|\d[B-Z]$/;
const MACHINE_NAME = /^(TYC|1RXS|2MASS|UCAC|WISE|SCR|SDSS|SIMP|DENIS|LSPM|NLTT|EPIC|UPM|Gaia|EGGR|PM|\*|V\*)|^[a-z]{2,3}0?\d* |^$/;
const ONLY_A_NUMBER = /^(HD|HR|HIP|WD|AC|GJ|Gliese|G|L|LP|LHS|LTT|BD|CD|CPD|LDS|LAWD|V)[ +-]?\d|^BD|^CD/;

const GREEK = Object.fromEntries([...'αβγδεζηθικλμνξοπρστυφχψω'].map((letter, i) => [letter,
  ('Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu Nu Xi Omicron Pi Rho Sigma Tau ' +
   'Upsilon Phi Chi Psi Omega').split(' ')[i]]));

// Everyday names. Each is an English alias of that item on Wikidata.
const FAMILIAR = {
  Q13213: 'Hamal', Q13504: 'Rasalhague', Q13594: 'Caph', Q13259: 'Alderamin', Q14204: 'Zosma',
  Q13215: 'Sheratan', Q13170: 'Diphda', Q13047: 'Zubenelgenubi', Q15698: 'Algorab', Q13219: 'Menkalinan',
  Q13328: 'Aljanah', Q1333626: 'Unukalhai', Q14020: 'Muphrid', Q13597: 'Ruchbah', Q1054991: 'Deneb Algedi',
  Q1052228: 'Cebalrai', Q10288214: 'Alnasl', Q434054: 'Altais', Q1501930: 'Talitha', Q830856: 'Wazn',
  Q14216: 'Tabit', Q611329: 'Edasich', Q1302050: 'Mothallah', Q14197: 'Porrima', Q14022: 'Seginus',
  Q14199: 'Heze',
};

// The usual names of stars that Wikidata lists under a recent or little-known one.
const USUAL = {
  Q86141781: 'Alpha Mensae', Q4357894: '109 Herculis', Q1195622: 'Delta Trianguli', Q8179836: '99 Herculis',
  Q15920617: 'Gliese 486', Q90956012: 'Gliese 367', Q1045802: 'Gliese 436', Q1280098: 'HD 179949', Q1563369: 'HD 52265',
};

const MUST_HAVE = ['Sirius', 'Vega', 'Arcturus', 'Fomalhaut', 'Alpha Centauri', 'Proxima Centauri'];

// ---------- Fetching ----------

const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));
const fail = (message) => { throw new Error(message); };

async function getJson(url, options = {}) {
  for (let attempt = 1; attempt <= 6; attempt++) {
    await wait(2);
    let pause = 5;
    try {
      const answer = await fetch(url, {
        ...options,
        headers: { 'User-Agent': AGENT, ...options.headers },
        signal: AbortSignal.timeout(65_000),
      });
      if (answer.ok) return JSON.parse(await answer.text()); // a cut-off answer fails to parse
      if (answer.status === 429) pause = Number(answer.headers.get('retry-after')) || 20;
      console.error(`  HTTP ${answer.status}, attempt ${attempt} of 6`);
    } catch (error) {
      console.error(`  ${error.message}, attempt ${attempt} of 6`);
    }
    await wait(pause);
  }
  return fail('Wikidata did not answer. Nothing was written.');
}

const lastPart = (uri) => uri.replace(/^.*[/#]/, '');

async function query(sparql) {
  const json = await getJson(SPARQL, {
    method: 'POST',
    headers: { Accept: 'application/sparql-results+json' },
    body: new URLSearchParams({ query: sparql }),
  });
  return json.results.bindings.map((row) => Object.fromEntries(
    Object.entries(row).map(([key, cell]) => [key, cell.type === 'uri' ? lastPart(cell.value) : cell.value])));
}

async function listIds(what, sparql) {
  const rows = await query(sparql);
  if (!rows.length) fail(`The list of ${what} came back empty.`);
  console.log(`${what}: ${rows.length}`);
  return rows;
}

// The rangeSafe hint makes the brightness lists quick enough. On the parallax list it returns nothing.
const LISTS = {
  bright: `SELECT DISTINCT ?s WHERE { ?s wdt:P1215 ?m . hint:Prior hint:rangeSafe true . FILTER(?m <= 6.5)
    ?s wdt:P2214 ?p . FILTER(?p >= 24) }`,
  near: 'SELECT DISTINCT ?s WHERE { ?s wdt:P2214 ?p . FILTER(?p >= 90) }',
  systems: `SELECT DISTINCT ?s ?part WHERE { ?s wdt:P1215 ?m . hint:Prior hint:rangeSafe true . FILTER(?m <= 6.5)
    ?s wdt:P527 ?part . ?part wdt:P2214 ?p . FILTER(?p >= 24) FILTER NOT EXISTS { ?s p:P2214 ?any } }`,
};

const DETAILS = {
  name: `SELECT ?s ?en ?mul ?links WHERE { VALUES ?s { IDS } ?s wikibase:sitelinks ?links .
    OPTIONAL { ?s rdfs:label ?en FILTER(LANG(?en) = "en") } OPTIONAL { ?s rdfs:label ?mul FILTER(LANG(?mul) = "mul") } }`,
  parallax: `SELECT ?s ?plx ?up ?lo ?src WHERE { VALUES ?s { IDS } ?s p:P2214 ?st . ?st psv:P2214 ?v .
    ?v wikibase:quantityAmount ?plx .
    OPTIONAL { ?v wikibase:quantityUpperBound ?up ; wikibase:quantityLowerBound ?lo }
    OPTIONAL { ?st prov:wasDerivedFrom/pr:P248 ?src } }`,
  // Q4892529 is the visual (V) band, the one that matches what eyes see.
  brightness: `SELECT ?s ?mag ?rank WHERE { VALUES ?s { IDS } ?s p:P1215 ?st .
    ?st wikibase:rank ?rank ; ps:P1215 ?mag ; pq:P1227 wd:Q4892529 }`,
  position: `SELECT ?s ?ra ?dec ?con WHERE { VALUES ?s { IDS } OPTIONAL { ?s wdt:P6257 ?ra } OPTIONAL { ?s wdt:P6258 ?dec }
    OPTIONAL { ?s wdt:P59/rdfs:label ?con FILTER(LANG(?con) = "en") } }`,
  kind: 'SELECT ?s ?kind WHERE { VALUES ?s { IDS } ?s wdt:P31 ?kind }',
};

async function fetchItems(ids) {
  const items = new Map(ids.map((id) => [id, { id, name: [], parallax: [], brightness: [], position: [], kind: [] }]));
  for (const [detail, sparql] of Object.entries(DETAILS)) {
    for (let i = 0; i < ids.length; i += BATCH) {
      const batch = ids.slice(i, i + BATCH);
      const rows = await query(sparql.replace('IDS', batch.map((id) => `wd:${id}`).join(' ')));
      if (!rows.length) fail(`No ${detail} arrived for a whole batch.`);
      for (const row of rows) items.get(row.s)[detail].push(row);
      if (detail === 'name') {
        const lost = batch.filter((id) => !items.get(id).name.length);
        if (lost.length) fail(`No answer for ${lost.join(', ')}.`);
      }
      console.log(`${detail}: ${Math.min(i + BATCH, ids.length)} of ${ids.length}`);
    }
  }
  return items;
}

async function fetchTitles(ids) {
  const titles = {};
  for (let i = 0; i < ids.length; i += 50) {
    const params = { action: 'wbgetentities', ids: ids.slice(i, i + 50).join('|'), props: 'labels', format: 'json' };
    const json = await getJson(`${API}?${new URLSearchParams(params)}`);
    if (!json.entities) fail('The titles of the distance references did not arrive.');
    for (const [id, { labels }] of Object.entries(json.entities)) {
      titles[id] = (labels?.en ?? labels?.mul ?? Object.values(labels ?? {})[0])?.value ?? id;
    }
  }
  return titles;
}

// ---------- Choosing ----------

const isStar = (item) => !item.kind.some((row) => NOT_A_STAR.has(row.kind));

function brightness(item) {
  const preferred = item.brightness.filter((row) => row.rank === 'PreferredRank');
  const usable = preferred.length ? preferred : item.brightness.filter((row) => row.rank !== 'DeprecatedRank');
  const sorted = usable.map((row) => Number(row.mag)).sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function tidyName(label) {
  return label
    .replace(/ system$/, '').replace(/ (A|AB)$/, '').replace(/(\d)A$/, '$1')
    .replace(/^[α-ω]/, (letter) => GREEK[letter] ?? letter)
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (digit) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(digit));
}

// Picks the most precise measurement, whatever its rank on Wikidata: newer values are marked as better
// there, but Gaia is often worse than Hipparcos for very bright stars.
function distance(rows) {
  const sources = new Set(rows.map((row) => row.src));
  const usable = rows
    .filter((row) => !NEWER[row.src]?.some((newer) => sources.has(newer)))
    .map((row) => ({ plx: Number(row.plx), err: (Number(row.up) - Number(row.lo)) / 2, src: row.src ?? '' }))
    .filter(({ plx, err }) => plx > 0 && err > 0 && err / plx <= 0.1);
  if (!usable.length) return null;

  const best = usable.reduce((a, b) => (b.err / b.plx < a.err / a.plx ? b : a));
  const ly = LY_TIMES_MAS / best.plx;
  let err = ly * best.err / best.plx;
  // When another good measurement clearly disagrees, the range grows until it covers both.
  for (const other of usable) {
    if (Math.abs(other.plx - best.plx) > 3 * Math.hypot(other.err, best.err)) {
      err = Math.max(err, Math.abs(LY_TIMES_MAS / other.plx - ly));
    }
  }
  return { ly, err: Math.max(err, 0.01), src: best.src };
}

function degreesApart(a, b) {
  const rad = Math.PI / 180;
  const cos = Math.sin(a.dec * rad) * Math.sin(b.dec * rad) +
    Math.cos(a.dec * rad) * Math.cos(b.dec * rad) * Math.cos((a.ra - b.ra) * rad);
  return Math.acos(Math.min(1, Math.max(-1, cos))) / rad;
}

function chooseStars(items, ids, partsOf) {
  const dropped = {};
  const drop = (why) => { dropped[why] = (dropped[why] ?? 0) + 1; };
  const found = [];

  for (const id of ids) {
    const item = items.get(id);
    if (!isStar(item)) { drop('not a star'); continue; }
    if (MISLEADING.has(id)) { drop('misleading brightness'); continue; }
    const mag = brightness(item);
    if (mag === undefined) { drop('no visual brightness'); continue; }
    const label = item.name[0].en ?? item.name[0].mul ?? '';
    if (SECOND_COMPONENT.test(label)) { drop('second star of a pair'); continue; }
    if (MACHINE_NAME.test(label)) { drop('survey number instead of a name'); continue; }

    let measured = item;
    if (partsOf.has(id)) {
      const parts = partsOf.get(id).map((part) => items.get(part))
        .filter((part) => isStar(part) && brightness(part) !== undefined)
        .sort((a, b) => brightness(a) - brightness(b));
      if (!parts.length) { drop('no usable distance'); continue; }
      measured = parts[0];
    }
    const far = distance(measured.parallax);
    if (!far) { drop('no usable distance'); continue; }
    if (far.err > 1) { drop('distance too uncertain'); continue; }
    if (far.ly > 125) { drop('too far'); continue; }
    if (mag > 14 || (mag > 6.5 && far.ly > 36)) { drop('too faint'); continue; }

    const place = item.position.find((row) => row.ra && row.dec && row.con);
    if (!place) { drop('no position'); continue; }
    const tidy = tidyName(label);
    found.push({
      id, name: FAMILIAR[id] ?? tidy, also: FAMILIAR[id] ? tidy : USUAL[id] ?? '', named: ONLY_A_NUMBER.test(label) ? 0 : 1,
      con: place.con, ra: Number(place.ra), dec: Number(place.dec), mag, ...far, links: Number(item.name[0].links),
    });
  }

  // One entry per star system: the brightest, then the best known. The rest only keeps the order steady.
  found.sort((a, b) => a.mag.toFixed(1) - b.mag.toFixed(1) || b.links - a.links || a.err - b.err ||
    a.id.localeCompare(b.id));
  const kept = [];
  for (const star of found) {
    const sameSystem = (other) => Math.abs(other.ly - star.ly) < 5 && degreesApart(other, star) < 0.5;
    if (kept.some(sameSystem)) drop('same system as a brighter star');
    else kept.push(star);
  }
  console.log('dropped:', dropped);
  return kept.sort((a, b) => a.ly - b.ly);
}

// ---------- Writing ----------

function fileText(stars, titles, built) {
  const round = (value, digits) => Number(value.toFixed(digits));
  const rows = stars.map((s) => JSON.stringify([s.id, s.name, s.also, s.named, s.con,
    round(s.ra, 2), round(s.dec, 2), round(s.mag, 2), round(s.ly, 3), round(s.err, 3), s.src]));
  return `// Generated by tools/build-stars.mjs on ${built} from Wikidata (CC0 1.0). Do not edit by hand.
//
// refs: Wikidata id of a distance reference -> its title.
// rows: one star per line, nearest first:
//   Wikidata id, name, other name or '', 1 if it has a name or 0 if only a catalogue number, constellation,
//   right ascension and declination in degrees, visual magnitude (smaller is brighter),
//   distance and its uncertainty in light-years, id of the distance reference or ''.
globalThis.STARS = {
  refs: ${JSON.stringify(titles, null, 2).replace(/\n/g, '\n  ')},
  rows: [
    ${rows.join(',\n    ')},
  ],
};
`;
}

const started = Date.now();
const bright = await listIds('bright stars', LISTS.bright);
const near = await listIds('near stars', LISTS.near);
const systems = await listIds('parts of systems', LISTS.systems);

const partsOf = new Map();
for (const { s, part } of systems) partsOf.set(s, [...(partsOf.get(s) ?? []), part]);
const ids = [...new Set([...bright, ...near, ...systems].map((row) => row.s))];
const items = await fetchItems([...new Set([...ids, ...systems.map((row) => row.part)])]);

const noParallax = ids.filter((id) => !partsOf.has(id) && !items.get(id).parallax.length);
if (noParallax.length) fail(`No distance arrived for ${noParallax.join(', ')}.`);

const stars = chooseStars(items, ids, partsOf);
if (stars.length < 600) fail(`Only ${stars.length} stars were left. Expected at least 600.`);
const missing = MUST_HAVE.filter((name) => !stars.some((star) => star.name === name));
if (missing.length) fail(`Missing: ${missing.join(', ')}.`);

const perReference = {};
for (const { src } of stars) perReference[src] = (perReference[src] ?? 0) + 1;
const titles = await fetchTitles(Object.keys(perReference).filter(Boolean).sort());

writeFileSync(new URL('../stars.js', import.meta.url), fileText(stars, titles, new Date().toLocaleDateString('sv-SE')));
console.log(`stars: ${stars.length}, seen without help: ${stars.filter((star) => star.mag <= 6).length}`);
for (const [id, count] of Object.entries(perReference).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${count}  ${id ? `${titles[id]} (${id})` : 'no reference given'}`);
}
console.log(`Wrote stars.js in ${Math.round((Date.now() - started) / 1000)} seconds.`);
