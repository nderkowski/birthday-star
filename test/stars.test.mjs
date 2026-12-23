import test from 'node:test';
import assert from 'node:assert/strict';
import '../stars.js';
import '../sums.js';

const B = globalThis.BirthdayStar;
const data = globalThis.STARS;
const stars = B.readStars(data);
const byName = (name) => stars.find((star) => star.name === name);

const CONSTELLATIONS = new Set(('Andromeda,Antlia,Apus,Aquarius,Aquila,Ara,Aries,Auriga,Boötes,Caelum,Camelopardalis,' +
  'Cancer,Canes Venatici,Canis Major,Canis Minor,Capricornus,Carina,Cassiopeia,Centaurus,Cepheus,Cetus,Chamaeleon,' +
  'Circinus,Columba,Coma Berenices,Corona Australis,Corona Borealis,Corvus,Crater,Crux,Cygnus,Delphinus,Dorado,Draco,' +
  'Equuleus,Eridanus,Fornax,Gemini,Grus,Hercules,Horologium,Hydra,Hydrus,Indus,Lacerta,Leo,Leo Minor,Lepus,Libra,' +
  'Lupus,Lynx,Lyra,Mensa,Microscopium,Monoceros,Musca,Norma,Octans,Ophiuchus,Orion,Pavo,Pegasus,Perseus,Phoenix,' +
  'Pictor,Pisces,Piscis Austrinus,Puppis,Pyxis,Reticulum,Sagitta,Sagittarius,Scorpius,Sculptor,Scutum,Serpens,' +
  'Sextans,Taurus,Telescopium,Triangulum,Triangulum Australe,Tucana,Ursa Major,Ursa Minor,Vela,Virgo,Volans,' +
  'Vulpecula').split(','));

test('every row is complete and sensible', () => {
  assert.equal(CONSTELLATIONS.size, 88);
  assert.ok(stars.length >= 600, `${stars.length} stars`);
  assert.equal(new Set(stars.map((star) => star.id)).size, stars.length, 'ids are unique');
  assert.equal(new Set(stars.map((star) => star.name)).size, stars.length, 'names are unique');
  for (const star of stars) {
    const { id, name, con, ra, dec, mag, ly, err, ref } = star;
    assert.match(id, /^Q\d+$/);
    assert.ok(name && name === name.trim(), id);
    assert.ok(CONSTELLATIONS.has(con), `${name}: ${con}`);
    assert.ok(ra >= 0 && ra <= 360 && dec >= -90 && dec <= 90, name);
    assert.ok(mag >= -1.5 && mag <= 14, name);
    assert.ok(ly > 4 && ly <= 125, name);
    assert.ok(err >= 0.01 && err <= 1, name);
    assert.ok(ref === '' || data.refs[ref], `${name}: ${ref}`);
  }
});

test('well-known stars are at their known distances', () => {
  const known = {
    Sirius: [8.6, 0.1], Vega: [25, 0.3], Arcturus: [36.7, 0.6], Fomalhaut: [25.1, 0.3], 'Alpha Centauri': [4.37, 0.06],
    'Proxima Centauri': [4.25, 0.02], "Barnard's Star": [5.96, 0.02], Procyon: [11.46, 0.1], Altair: [16.7, 0.2],
    Pollux: [33.8, 0.4], Capella: [42.9, 0.5], Rasalhague: [48.6, 1.2], Regulus: [79.3, 1],
  };
  for (const [name, [ly, room]] of Object.entries(known)) {
    const star = byName(name);
    assert.ok(star, `${name} is in the data`);
    assert.ok(Math.abs(star.ly - ly) <= room, `${name}: ${star.ly}, known ${ly}`);
  }
});

test('there are no planets and no star system twice', () => {
  const rad = Math.PI / 180;
  for (const [i, a] of stars.entries()) {
    assert.doesNotMatch(a.name, / [b-h]$/);
    for (const b of stars.slice(i + 1)) {
      if (Math.abs(a.ly - b.ly) >= 5) continue;
      const cos = Math.sin(a.dec * rad) * Math.sin(b.dec * rad) +
        Math.cos(a.dec * rad) * Math.cos(b.dec * rad) * Math.cos((a.ra - b.ra) * rad);
      assert.ok(Math.acos(Math.min(1, cos)) / rad > 0.49, `${a.name} and ${b.name}`);
    }
  }
});

test('every age up to 120 has a star that fits and a next one, in both halves of the world', () => {
  for (const half of ['N', 'S']) {
    for (let age = 0; age < 4.245; age += 0.05) {
      assert.equal(B.findStar(stars, age, half).state, 'waiting');
      assert.ok(B.findNext(stars, age, half), `next at age ${age} ${half}`);
    }
    for (let step = 85; step <= 2400; step++) {
      const age = step / 20;
      const { state, star } = B.findStar(stars, age, half);
      assert.equal(state, 'match', `age ${age} ${half}`);
      assert.ok(B.miss(star, age) <= 1);
      assert.ok(B.findNext(stars, age, half, star), `next at age ${age} ${half}`);
    }
  }
});

test('a 25-year-old gets Vega', () => {
  assert.equal(B.findStar(stars, 25, 'N').star.name, 'Vega');
  assert.equal(B.findStar(stars, 25, 'S').star.name, 'Vega');
});

test('the first star of all is Alpha Centauri', () => {
  assert.equal(B.firstStar(stars).name, 'Alpha Centauri');
});
