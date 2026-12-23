// The sums and the wording that comes from them: dates, matching, uncertainty, when to look, the calendar file.
// No page code here, so the tests can load it in Node.
'use strict';
(() => {
  const DAYS_PER_YEAR = 365.25; // a light-year is the distance light travels in 365.25 days
  const MAX_AGE = 120;
  const FITS = 1; // years
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
    'October', 'November', 'December'];

  // ---------- Dates ----------
  // A date is a whole number of days since 1 January 1970. There is no clock time in it, so no time zone either.

  function dayNumber(y, m, d) {
    const date = new Date(0);
    date.setUTCFullYear(y, m - 1, d);
    const exists = date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
    return exists ? date.getTime() / 86400000 : null;
  }

  function dayParts(day) {
    const date = new Date(day * 86400000);
    return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
  }

  // The date on the device's own calendar.
  function todayNumber(now = new Date()) {
    return dayNumber(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }

  function dateText(day) {
    const { y, m, d } = dayParts(day);
    return `${d} ${MONTHS[m - 1]} ${y}`;
  }

  // Takes the three boxes of the form as text.
  function checkBirth({ d, m, y }, today) {
    const bad = (field, message) => ({ ok: false, field, message });
    const whole = (text) => /^\d+$/.test(text);
    const empty = [['day', d], ['month', m], ['year', y]].find(([, text]) => !whole(text));
    if (empty) return bad(empty[0], 'Enter a day, a month and a year, like 14 March 1990.');
    if (y.length < 4) return bad('year', 'Use all four digits of the year, like 1990.');

    const birth = dayNumber(Number(y), Number(m), Number(d));
    if (birth === null) {
      return bad('day', Number(m) === 2 && Number(d) === 29
        ? `${y} had no 29 February. Check the day or the year.`
        : `There is no ${Number(d)} ${MONTHS[m - 1]}. Check the day and month.`);
    }
    if (birth > today) return bad('year', 'That date is still to come. Try one that has already happened.');
    if (ageOf(birth, today) > MAX_AGE) {
      const first = dateText(today - MAX_AGE * DAYS_PER_YEAR);
      return bad('year', `Our star list goes back ${MAX_AGE} years. Try ${first} or later.`);
    }
    return { ok: true, birth };
  }

  // Age in years of 365.25 days: also the distance in light-years that light has covered since the birth.
  function ageOf(birth, today) {
    return (today - birth) / DAYS_PER_YEAR;
  }

  // ---------- Matching ----------

  function readStars(data) {
    return data.rows.map(([id, name, also, named, con, ra, dec, mag, ly, err, ref]) =>
      ({ id, name, also, named: named === 1, con, ra, dec, mag, ly, err, ref }));
  }

  // How far a star is from matching, in years. Counts both the gap and the uncertainty.
  function miss(star, age) {
    return Math.hypot(star.ly - age, star.err);
  }

  const nakedEye = (star) => star.mag <= 6;

  // True if the star climbs at least 10 degrees up as far as 50 degrees north, or 40 degrees south.
  const seenFrom = (star, half) => (half === 'N' ? star.dec >= -30 : star.dec <= 40);

  // 0 is tried first. null means the star is never offered.
  function group(star, half) {
    if (!seenFrom(star, half)) return nakedEye(star) ? 3 : null;
    if (!nakedEye(star)) return 2;
    return star.named ? 0 : 1;
  }

  const least = (list, value) => list.reduce((a, b) => (b && (!a || value(b) < value(a)) ? b : a), null);

  function findStar(stars, age, half) {
    if (age < least(stars, (star) => star.ly).ly) return { state: 'waiting' };
    for (const wanted of [0, 1, 2, 3]) {
      const star = least(stars.filter((s) => group(s, half) === wanted), (s) => miss(s, age));
      if (star && miss(star, age) <= FITS) return { state: 'match', star, group: wanted };
    }
    return { state: 'none' };
  }

  // The nearest easy star whose light from the day of birth is most likely still on its way.
  function findNext(stars, age, half, current) {
    return least(stars.filter((star) => group(star, half) === 0 && star.err <= 0.5 &&
      star.ly - star.err > age && star !== current), (star) => star.ly);
  }

  // For children younger than the nearest star is far.
  function firstStar(stars) {
    return least(stars.filter(nakedEye), (star) => star.ly);
  }

  // ---------- Date ranges ----------

  // When the light arriving today set out.
  function leftRange(star, today) {
    return {
      from: today - Math.ceil((star.ly + star.err) * DAYS_PER_YEAR),
      best: today - Math.round(star.ly * DAYS_PER_YEAR),
      to: today - Math.floor((star.ly - star.err) * DAYS_PER_YEAR),
    };
  }

  // When light that set out on the day of birth arrives.
  function arriveRange(star, birth) {
    return {
      from: birth + Math.floor((star.ly - star.err) * DAYS_PER_YEAR),
      best: birth + Math.round(star.ly * DAYS_PER_YEAR),
      to: birth + Math.ceil((star.ly + star.err) * DAYS_PER_YEAR),
    };
  }

  // ---------- Wording ----------

  // Days when the range is short, only months when it is long.
  function betweenText({ from, to }) {
    const a = dayParts(from);
    const b = dayParts(to);
    const day = to - from <= 62;
    const text = ({ y, m, d }, withMonth, withYear) =>
      [day && d, withMonth && MONTHS[m - 1], withYear && y].filter(Boolean).join(' ');
    const sameYear = a.y === b.y;
    return `between ${text(a, !(sameYear && a.m === b.m), !sameYear)} and ${text(b, true, true)}`;
  }

  // The uncertainty is always rounded up.
  function distanceText({ ly, err }) {
    const digits = err >= 0.095 ? 1 : 2;
    const up = Math.ceil(err * 10 ** digits - 1e-6) / 10 ** digits;
    return `${ly.toFixed(digits)} light-years away, give or take ${up.toFixed(digits)}`;
  }

  // The age people count in birthdays, with one decimal, rounded down.
  function ageText(birth, today) {
    const { y, m, d } = dayParts(birth);
    const birthday = (year) => dayNumber(year, m, d) ?? dayNumber(year, 3, 1); // born on 29 February
    let years = dayParts(today).y - y;
    if (birthday(y + years) > today) years--;
    const last = birthday(y + years);
    const tenths = Math.floor((10 * (today - last)) / (birthday(y + years + 1) - last));
    return `${years}.${tenths}`;
  }

  function halfYearText(years) {
    const halves = Math.round(years * 2);
    return halves % 2 ? `${(halves - 1) / 2} and a half` : `${halves / 2}`;
  }

  function gapText(birth, range) {
    if (birth >= range.from && birth <= range.to) return 'You were born inside that window.';
    const months = Math.round(Math.abs(range.best - birth) / (DAYS_PER_YEAR / 12));
    const gap = months < 2 ? 'a few weeks' : `about ${months} months`;
    return `Our best guess is ${gap} ${range.best < birth ? 'before' : 'after'} you were born.`;
  }

  function brightnessText(mag) {
    if (mag <= 1.5) return 'One of the brightest stars in the sky. You can see it even from a city.';
    if (mag <= 3) return 'Bright. You can see it from most towns.';
    if (mag <= 4.5) return 'Medium bright. Go somewhere away from street lights.';
    if (mag <= 6) {
      return 'Faint. You can see it with just your eyes, but only under a really dark sky, far from towns. ' +
        'Binoculars help.';
    }
    if (mag <= 9) return 'Too faint for your eyes alone. Binoculars will show it from a dark place.';
    if (mag <= 11.5) return 'Too faint for your eyes alone. You need a small telescope.';
    return 'Too faint for your eyes alone. You need a large telescope, the kind an astronomy club has.';
  }

  // How much of the reader's half of the world sees the star at least 10 degrees up.
  function reachText(star, half) {
    const north = half === 'N';
    const limit = north ? 80 + star.dec : 80 - star.dec;
    const [near, far] = north ? ['north', 'south'] : ['south', 'north'];
    if (!seenFrom(star, half)) {
      if (limit <= 0) return `Not from the ${near}ern half. You would need to be ${far} of the equator.`;
      const cities = north && Math.abs(limit - 19) < 2 ? ', the latitude of Mexico City and Mumbai' : '';
      return `Not from most of the ${near}ern half. You would need to be ${far} of about ` +
        `${Math.floor(limit)} degrees ${near}${cities}.`;
    }
    const step = Math.floor(limit / 5) * 5;
    const places = north
      ? { 50: 'Vancouver or Frankfurt', 55: 'Copenhagen or Moscow', 60: 'Oslo or Helsinki' }[step]
      : { 40: 'Melbourne or Auckland', 45: 'Christchurch or Hobart', 50: 'Dunedin or Invercargill' }[step];
    if (!places) return `It climbs high enough to see from almost everywhere in the ${near}ern half.`;
    return `You can see it as far ${near} as about ${step} degrees (${places}). Farther ${near} it stays too low.`;
  }

  // The evening when the star is highest around 9. The Sun is at right ascension 0 on 20 March.
  function bestEvening(star) {
    const share = (((star.ra / 15 - 9) % 24) + 24) % 24 / 24;
    const { m, d } = dayParts(dayNumber(2026, 3, 20) + Math.round(share * DAYS_PER_YEAR));
    return `${d <= 10 ? 'Early' : d <= 20 ? 'Mid' : 'Late'} ${MONTHS[m - 1]}`;
  }

  function heightText(star, half) {
    const latitude = half === 'N' ? 40 : -35;
    const height = 90 - Math.abs(latitude - star.dec);
    const side = star.dec < latitude ? 'south' : 'north';
    if (height > 75) return 'almost overhead';
    if (height >= 45) return `high in the ${side}`;
    if (height >= 25) return `about halfway up in the ${side}`;
    return `low in the ${side}`;
  }

  // ---------- Calendar file (RFC 5545) ----------

  // Lines may be 75 bytes long at most. Longer ones continue on the next line after a space.
  function fold(line) {
    const bytes = (text) => new TextEncoder().encode(text).length;
    let out = '';
    let used = 0;
    for (const letter of line) {
      if (used + bytes(letter) > 75) {
        out += '\r\n ';
        used = 1;
      }
      out += letter;
      used += bytes(letter);
    }
    return out;
  }

  function calendarFile({ star, range, now }) {
    const plain = (day) => {
      const { y, m, d } = dayParts(day);
      return `${y}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}`;
    };
    const escape = (text) => text.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
    const story = `Light that left ${star.name} around the day you were born reaches Earth about now. ` +
      `Best guess: ${dateText(range.best)}. Most likely it is ${betweenText(range)} ` +
      `(about two chances in three), because we only know the distance this well: ${distanceText(star)}. ` +
      `${star.name} is in the constellation ${star.con}.`;
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//birthday-star//Your birthday star//EN',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:${star.id}-${plain(range.best)}@birthday-star.invalid`,
      `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`,
      `DTSTART;VALUE=DATE:${plain(range.best)}`,
      `DTEND;VALUE=DATE:${plain(range.best + 1)}`,
      `SUMMARY:${escape(`${star.name} becomes your birthday star (best guess)`)}`,
      `DESCRIPTION:${escape(story)}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
      'END:VCALENDAR',
    ].map((line) => `${fold(line)}\r\n`).join('');
  }

  globalThis.BirthdayStar = {
    dayNumber, dayParts, todayNumber, dateText, checkBirth, ageOf,
    readStars, miss, group, findStar, findNext, firstStar,
    leftRange, arriveRange, betweenText, distanceText, ageText, halfYearText, gapText,
    brightnessText, reachText, bestEvening, heightText, calendarFile,
  };
})();
