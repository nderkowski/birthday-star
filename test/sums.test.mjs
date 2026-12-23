import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import '../sums.js';

const B = globalThis.BirthdayStar;
const day = (y, m, d) => B.dayNumber(y, m, d);
const star = (more) => ({
  id: 'Q1', name: 'Test', also: '', named: true, con: 'Leo', ra: 0, dec: 0, mag: 3, ly: 30, err: 0.1, ref: '', ...more,
});

test('only real dates count', () => {
  for (const [y, m, d] of [[2000, 2, 29], [2024, 2, 29], [1999, 12, 31]]) assert.notEqual(day(y, m, d), null);
  for (const [y, m, d] of [[1900, 2, 29], [2023, 2, 29], [2024, 4, 31], [2024, 13, 1], [2024, 0, 1], [2024, 1, 0]]) {
    assert.equal(day(y, m, d), null, `${y}-${m}-${d}`);
  }
});

test('every day from 1900 to 2100 survives the round trip', () => {
  const last = day(2100, 12, 31);
  for (let n = day(1900, 1, 1); n <= last; n++) {
    const { y, m, d } = B.dayParts(n);
    assert.equal(day(y, m, d), n);
  }
});

test('today is the date on the device, in any time zone', () => {
  const sums = fileURLToPath(new URL('../sums.js', import.meta.url));
  const code = `require(${JSON.stringify(sums)});
    const at = (h, min) => BirthdayStar.dateText(BirthdayStar.todayNumber(new Date(2026, 11, 22, h, min)));
    console.log(at(0, 1), at(12, 0), at(23, 59));`;
  for (const TZ of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'America/New_York', 'UTC']) {
    const out = execFileSync(process.execPath, ['-e', code], { env: { ...process.env, TZ }, encoding: 'utf8' });
    assert.equal(out.trim(), '22 December 2026 22 December 2026 22 December 2026', TZ);
  }
});

test('the birth date is checked with a clear answer', () => {
  const today = day(2026, 12, 22);
  const check = (d, m, y) => B.checkBirth({ d, m, y }, today);
  assert.deepEqual(check('14', '3', '1990'), { ok: true, birth: day(1990, 3, 14) });
  assert.deepEqual(check('22', '12', '2026'), { ok: true, birth: today });
  assert.equal(check('29', '2', '2000').ok, true);

  const bad = [
    [['', '3', '1990'], 'day', /Enter a day/], [['14', '', '1990'], 'month', /Enter a day/],
    [['14', '3', ''], 'year', /Enter a day/], [['x', '3', '1990'], 'day', /Enter a day/],
    [['14', '3', '90'], 'year', /all four digits/], [['31', '4', '1990'], 'day', /There is no 31 April\./],
    [['29', '2', '1990'], 'day', /1990 had no 29 February/], [['23', '12', '2026'], 'year', /still to come/],
    [['14', '3', '0090'], 'year', /goes back 120 years/],
  ];
  for (const [[d, m, y], field, message] of bad) {
    const answer = check(d, m, y);
    assert.equal(answer.ok, false);
    assert.equal(answer.field, field, `${d} ${m} ${y}`);
    assert.match(answer.message, message);
  }
});

test('the oldest date is 120 years ago to the day', () => {
  const today = day(2026, 12, 22);
  assert.equal(B.checkBirth({ d: '22', m: '12', y: '1906' }, today).ok, true);
  assert.match(B.checkBirth({ d: '21', m: '12', y: '1906' }, today).message, /Try 22 December 1906 or later/);
});

test('one light-year is 365.25 days', () => {
  assert.equal(B.ageOf(0, 365.25 * 40), 40);
  assert.equal(B.ageOf(day(2000, 2, 29), day(2004, 2, 29)), 4);
  const sharp = star({ ly: 20, err: 0 });
  assert.equal(B.leftRange(sharp, 10000).best, 10000 - 7305);
  assert.equal(B.arriveRange(sharp, 10000).best, 10000 + 7305);
});

test('ranges hold the best guess and are never narrower than the uncertainty', () => {
  for (const err of [0.01, 0.07, 0.3, 1]) {
    for (const ly of [4.4, 25.04, 118.543]) {
      for (const range of [B.leftRange(star({ ly, err }), 20000), B.arriveRange(star({ ly, err }), 20000)]) {
        assert.ok(range.from <= range.best && range.best <= range.to);
        assert.ok(range.to - range.from >= 2 * err * 365.25);
      }
    }
  }
});

test('the ends of a range are the distance plus and minus the uncertainty, to the day', () => {
  // 20 light-years are 7305 days, 0.1 light-years are 36.525 days.
  const s = star({ ly: 20, err: 0.1 });
  assert.deepEqual(B.leftRange(s, 10000), { from: 2658, best: 2695, to: 2732 });
  assert.deepEqual(B.arriveRange(s, 10000), { from: 17268, best: 17305, to: 17342 });
});

test('a named star you can see beats a closer faint one', () => {
  const seen = star({ ly: 30.8 });
  const faint = star({ id: 'Q2', mag: 9, ly: 30 });
  assert.equal(B.findStar([seen, faint], 30, 'N').star, seen);
});

test('a faint star is used when no easy star fits', () => {
  const far = star({ ly: 31.2 });
  const numbered = star({ id: 'Q2', named: false, ly: 32 });
  const faint = star({ id: 'Q3', mag: 9, ly: 30.5 });
  const near = star({ id: 'Q4', ly: 5 });
  const found = B.findStar([near, faint, far, numbered], 30, 'N');
  assert.equal(found.star, faint);
  assert.equal(found.group, 2);
  assert.equal(B.findStar([star({ ly: 20 }), star({ ly: 40 })], 30, 'N').state, 'none');
});

test('uncertainty counts against a star', () => {
  const vague = star({ ly: 30, err: 0.9 });
  const sharp = star({ id: 'Q2', ly: 30.5, err: 0.1 });
  assert.equal(B.findStar([vague, sharp], 30, 'N').star, sharp);
});

test('the half of the world decides what is offered', () => {
  const southern = star({ dec: -60 });
  assert.equal(B.group(southern, 'S'), 0);
  assert.equal(B.group(southern, 'N'), 3);
  assert.equal(B.group(star({ dec: -60, mag: 9 }), 'N'), null);
  assert.equal(B.group(star({ dec: 40 }), 'S'), 0);
  assert.equal(B.group(star({ dec: 41 }), 'S'), 3);
  assert.equal(B.group(star({ dec: -30 }), 'N'), 0);
  assert.equal(B.group(star({ dec: -31 }), 'N'), 3);
  const faint = star({ id: 'Q2', mag: 9, ly: 30.9 });
  assert.equal(B.findStar([southern, faint], 30, 'N').star, faint, 'the other half comes last');
  assert.equal(B.findStar([southern], 30, 'N').star, southern);
});

test('younger than the nearest star means waiting', () => {
  const list = [star({ ly: 4.25, mag: 11 }), star({ id: 'Q2', ly: 4.4 })];
  assert.equal(B.findStar(list, 0, 'N').state, 'waiting');
  assert.equal(B.findStar(list, 4.24, 'N').state, 'waiting');
  assert.equal(B.findStar(list, 4.25, 'N').state, 'match');
  assert.equal(B.firstStar(list), list[1]);
});

test('the next star is most likely still to come and is never the current one', () => {
  const current = star({ ly: 30.5 });
  const maybeHere = star({ id: 'Q2', ly: 30.2, err: 0.3 });
  const vague = star({ id: 'Q3', ly: 31, err: 0.6 });
  const faint = star({ id: 'Q4', ly: 31, mag: 7 });
  const next = star({ id: 'Q5', ly: 32 });
  const list = [star({ id: 'Q6', ly: 35 }), current, maybeHere, vague, faint, next];
  assert.equal(B.findNext(list, 30, 'N', current), next);
  assert.ok(B.arriveRange(next, 0).from > 30 * 365.25);
});

test('dates read as days when the range is short and as months when it is long', () => {
  const text = (from, to) => B.betweenText({ from: day(...from), to: day(...to) });
  assert.equal(text([1990, 3, 3], [1990, 3, 11]), 'between 3 and 11 March 1990');
  assert.equal(text([1990, 2, 28], [1990, 3, 8]), 'between 28 February and 8 March 1990');
  assert.equal(text([1989, 12, 28], [1990, 1, 5]), 'between 28 December 1989 and 5 January 1990');
  assert.equal(text([1990, 3, 3], [1990, 10, 11]), 'between March and October 1990');
  assert.equal(text([1989, 11, 3], [1990, 7, 11]), 'between November 1989 and July 1990');
  assert.equal(text([1990, 3, 1], [1990, 5, 2]), 'between 1 March and 2 May 1990', '62 days');
  assert.equal(text([1990, 3, 1], [1990, 5, 3]), 'between March and May 1990', '63 days');
});

test('the uncertainty is rounded up, never down', () => {
  assert.equal(B.distanceText({ ly: 36.721, err: 0.22 }), '36.7 light-years away, give or take 0.3');
  assert.equal(B.distanceText({ ly: 25.044, err: 0.071 }), '25.04 light-years away, give or take 0.08');
  assert.equal(B.distanceText({ ly: 20, err: 0.07 }), '20.00 light-years away, give or take 0.07');
  assert.equal(B.distanceText({ ly: 20, err: 0.3 }), '20.0 light-years away, give or take 0.3');
});

test('ages change on the birthday and are rounded down', () => {
  const age = (birth, today) => B.ageText(day(...birth), day(...today));
  assert.equal(age([2001, 12, 22], [2026, 12, 21]), '24.9');
  assert.equal(age([2001, 12, 22], [2026, 12, 22]), '25.0');
  assert.equal(age([2000, 2, 29], [2027, 2, 28]), '26.9');
  assert.equal(age([2000, 2, 29], [2027, 3, 1]), '27.0');
  assert.equal(age([1990, 6, 15], [2026, 12, 22]), '36.5');
  assert.equal(age([1990, 4, 10], [2026, 12, 22]), '36.7');
});

test('years are rounded to halves in words', () => {
  assert.equal(B.halfYearText(8.6), '8 and a half');
  assert.equal(B.halfYearText(4.1), '4');
});

test('the gap to the birth date is put in words', () => {
  const range = { from: 1000, best: 1100, to: 1200 };
  assert.equal(B.gapText(1000, range), 'You were born inside that window.');
  assert.equal(B.gapText(1210, { ...range, best: 1180 }), 'Our best guess is a few weeks before you were born.');
  assert.equal(B.gapText(1300, range), 'Our best guess is about 7 months before you were born.');
  assert.equal(B.gapText(900, range), 'Our best guess is about 7 months after you were born.');
});

// Right ascension and declination in degrees.
const SIRIUS = star({ ra: 101.29, dec: -16.72, mag: -1.46 });
const VEGA = star({ ra: 279.23, dec: 38.78, mag: 0.03 });
const FOMALHAUT = star({ ra: 344.41, dec: -29.62, mag: 1.16 });

test('when and where to look', () => {
  assert.equal(B.bestEvening(SIRIUS), 'Mid February');
  assert.equal(B.bestEvening(VEGA), 'Mid August');
  assert.equal(B.bestEvening(FOMALHAUT), 'Mid October');
  assert.equal(B.heightText(VEGA, 'N'), 'almost overhead');
  assert.equal(B.heightText(VEGA, 'S'), 'low in the north');
  assert.equal(B.heightText(SIRIUS, 'N'), 'about halfway up in the south');
  assert.equal(B.heightText(SIRIUS, 'S'), 'high in the north');
});

test('how far north or south it can be seen', () => {
  assert.match(B.reachText(VEGA, 'N'), /almost everywhere in the northern half/);
  assert.match(B.reachText(VEGA, 'S'), /as far south as about 40 degrees \(Melbourne or Auckland\)/);
  assert.match(B.reachText(FOMALHAUT, 'N'), /as far north as about 50 degrees \(Vancouver or Frankfurt\)/);
  assert.match(B.reachText(FOMALHAUT, 'S'), /almost everywhere in the southern half/);
  assert.match(B.reachText(star({ dec: -60.83 }), 'N'), /south of about 19 degrees north, the latitude of Mexico City and Mumbai/);
  assert.match(B.reachText(star({ dec: 85 }), 'S'), /north of the equator/);
});

test('brightness says what is needed', () => {
  assert.match(B.brightnessText(-1.46), /even from a city/);
  assert.match(B.brightnessText(5.9), /just your eyes/);
  assert.match(B.brightnessText(7), /Binoculars will show it/);
  assert.match(B.brightnessText(10), /small telescope/);
  assert.match(B.brightnessText(13), /large telescope/);
});

function calendar(more, birth) {
  const s = star(more);
  const range = B.arriveRange(s, birth);
  const text = B.calendarFile({ star: s, range, now: new Date(Date.UTC(2026, 11, 22, 21, 30, 5, 123)) });
  const value = (name) => text.replace(/\r\n /g, '').split('\r\n').find((line) => line.startsWith(name)).slice(name.length);
  return { text, value, range };
}

test('the calendar file is a valid all-day event that states the range', () => {
  const { text, value, range } = calendar({ name: 'Xi Boötis; a, b\\c', con: 'Boötes', ly: 22, err: 0.05 }, day(2005, 5, 4));
  assert.ok(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.ok(text.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n'));
  assert.doesNotMatch(text.replace(/\r\n/g, ''), /[\r\n]/);
  for (const line of text.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.equal(value('DTSTAMP:'), '20261222T213005Z');
  assert.equal(value('SUMMARY:'), 'Xi Boötis\\; a\\, b\\\\c becomes your birthday star (best guess)');
  assert.ok(value('DESCRIPTION:').includes(`Most likely it is ${B.betweenText(range)} (about two chances in three)`));
  assert.ok(value('DESCRIPTION:').includes('give or take 0.05'));
});

test('the calendar event lasts one day, also at the end of a month', () => {
  const ends = [[[2028, 2, 28], '20280228', '20280229'], [[2028, 2, 29], '20280229', '20280301'],
    [[2027, 2, 28], '20270228', '20270301'], [[2027, 12, 31], '20271231', '20280101']];
  for (const [best, start, end] of ends) {
    const { value } = calendar({ ly: 20, err: 0.01 }, day(...best) - 7305);
    assert.equal(value('DTSTART;VALUE=DATE:'), start);
    assert.equal(value('DTEND;VALUE=DATE:'), end);
  }
});
