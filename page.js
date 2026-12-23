// Connects the form, the sums and the picture. Nothing here sends or stores anything.
'use strict';
(() => {
  const B = globalThis.BirthdayStar;
  const { refs } = globalThis.STARS;
  const stars = B.readStars(globalThis.STARS);
  const $ = (id) => document.getElementById(id);
  const say = (id, text) => { $(id).textContent = text; };

  let addresses = []; // of the picture and the calendar file now on the page
  let shared = null; // the picture as a file, ready before the tap so that Safari accepts it

  function addressOf(blob) {
    const address = URL.createObjectURL(blob);
    addresses.push(address);
    return address;
  }

  function clearResult() {
    $('result').hidden = true;
    $('poster').removeAttribute('src');
    $('save').removeAttribute('href');
    $('share').hidden = true;
    say('share-error', '');
    addresses.forEach((address) => URL.revokeObjectURL(address));
    addresses = [];
    shared = null;
  }

  // ---------- The form ----------

  function readForm() {
    const half = document.querySelector('input[name="half"]:checked');
    const today = B.todayNumber();
    const date = { d: $('day').value.trim(), m: $('month').value, y: $('year').value.trim() };
    const check = B.checkBirth(date, today);

    for (const id of ['day', 'month', 'year']) $(id).setAttribute('aria-invalid', String(check.field === id));
    say('date-error', check.ok ? '' : check.message);
    say('half-error', half ? '' : 'Choose north or south, so we can say what you can see.');
    if (!check.ok) $(check.field).focus();
    else if (!half) document.querySelector('input[name="half"]').focus();
    return check.ok && half ? { birth: check.birth, today, half: half.value } : null;
  }

  // ---------- The results ----------

  const lightArrives = (star, range) => `${star.name} is ${B.distanceText(star)}. Light that left it around ` +
    `the day you were born most likely gets here ${B.betweenText(range)}.`;

  function showFacts(star, { birth, today, half }) {
    const left = B.leftRange(star, today);
    say('left', `The light reaching us tonight most likely set out ${B.betweenText(left)}. ${B.gapText(birth, left)}`);
    say('where', `In the constellation ${star.con}. To find the exact spot, search a star-map app for “${star.name}”` +
      `${star.also ? ` or “${star.also}”` : ''}.`);
    const otherHalf = B.group(star, half) === 3;
    const see = [B.brightnessText(star.mag), B.reachText(star, half)];
    say('see', (otherHalf ? see.reverse() : see).join(' '));
    $('when-row').hidden = otherHalf;
    say('when', `${B.bestEvening(star)}, around 9 in the evening, once it is dark. ` +
      `Then it is ${B.heightText(star, half)}, seen from about ` +
      `${half === 'N' ? '40 degrees north (New York, Madrid, Beijing)' : '35 degrees south (Sydney, Cape Town, Buenos Aires)'}. ` +
      'A month either side is good too.');
    return left;
  }

  function showNext(star, birth, title) {
    $('next').hidden = !star;
    if (!star) return;
    const range = B.arriveRange(star, birth);
    say('next-title', title);
    say('next-text', lightArrives(star, range));
    say('calendar-note', `The calendar entry sits on our best guess, ${B.dateText(range.best)}. ` +
      'Someone could work out the birth date from it, so take care with shared calendars.');
    const file = B.calendarFile({ star, range, now: new Date() });
    $('calendar').href = addressOf(new Blob([file], { type: 'text/calendar;charset=utf-8' }));
  }

  function showPicture({ star, age, title, line1, line2, note }) {
    const sub = `in ${star.con}, ${B.distanceText(star)}`;
    const canvas = document.createElement('canvas');
    globalThis.drawPicture(canvas, { title, name: star.name, sub, line1, line2, star, age, stars });
    $('poster').alt = `Rings of light around Earth, one for every year, with ${star.name} near the last ring. ` +
      `${star.name}, ${sub}. ${line1} ${line2}`;
    say('picture-note', note);
    const plainName = star.name.normalize('NFD').replace(/[^\w ]/g, '').replace(/ /g, '-').toLowerCase();
    const search = addresses;
    canvas.toBlob((blob) => {
      if (search !== addresses) return; // a newer search has started
      const file = new File([blob], `birthday-star-${plainName}.png`, { type: 'image/png' });
      const address = addressOf(file);
      $('poster').src = address;
      $('save').href = address;
      $('save').download = file.name;
      shared = file;
      $('share').hidden = !navigator.canShare?.({ files: [file] });
    }, 'image/png');
  }

  function showMatch({ star }, age, asked) {
    say('kicker', 'Your birthday star');
    say('name', star.name);
    say('also', star.also ? `Also called ${star.also}.`
      : star.named ? '' : 'It has no everyday name, only a catalogue number.');
    say('story', `${star.name} is ${B.distanceText(star)}. You are ${B.ageText(asked.birth, asked.today)} years old. A light-year is how far ` +
      'light travels in one year, so its light has been on the way for about as long as you have been alive.');
    const left = showFacts(star, asked);
    showPicture({
      star,
      age: Math.floor(age * 10) / 10, // the exact age could be measured from the rings
      title: 'MY BIRTHDAY STAR',
      line1: `The light that reached us on ${B.dateText(asked.today)}`,
      line2: `most likely set out ${B.betweenText(left)}.`,
      note: 'The picture gives away your age, but not your exact birth date.',
    });
    showNext(B.findNext(stars, age, asked.half, star), asked.birth, 'Your next birthday star');
  }

  function showWaiting(age, { birth, today, half }) {
    const star = B.firstStar(stars);
    const visible = B.findNext(stars, age, half);
    const range = B.arriveRange(star, birth);
    say('kicker', '');
    say('name', birth === today ? 'Welcome to the world' : 'No birthday star yet');
    say('also', '');
    say('story', 'Even from the nearest star after the Sun, light needs more than 4 years to get here. So no starlight ' +
      `arriving tonight is as young as you are. Your first birthday star will be ${star.name}, ` +
      `when you are about ${B.halfYearText(star.ly)}.`);
    showPicture({
      star,
      age,
      title: 'MY FIRST BIRTHDAY STAR',
      line1: 'Its light from around the day I was born',
      line2: `most likely gets here ${B.betweenText(range)}.`,
      note: 'Someone could work out the birth date from the dates in this picture, so share it with care.',
    });
    showNext(star, birth, 'Your first birthday star');
    say('next-more', visible === star ? '' : `${star.name} cannot be seen from most of your half of the world. ` +
      `The first one you can see from there is ${visible.name}, when you are about ${B.halfYearText(visible.ly)}.`);
  }

  function showNone(age, { birth, half }) {
    say('kicker', '');
    say('name', 'No good match');
    say('also', '');
    say('story', 'We could not find a star that fits your age well enough. We would rather say so than guess.');
    showNext(B.findNext(stars, age, half), birth, 'Your next birthday star');
  }

  function showSource(star) {
    say('source', !star ? '' : star.ref
      ? `This star’s distance comes from “${refs[star.ref]}”, through Wikidata.`
      : 'Wikidata does not say where this star’s distance came from.');
  }

  $('form').addEventListener('submit', (event) => {
    event.preventDefault();
    clearResult();
    const asked = readForm();
    if (!asked) return;

    const age = B.ageOf(asked.birth, asked.today);
    const found = B.findStar(stars, age, asked.half);
    $('facts').hidden = found.state !== 'match';
    $('picture').hidden = found.state === 'none';
    say('next-more', '');
    if (found.state === 'match') showMatch(found, age, asked);
    else if (found.state === 'waiting') showWaiting(age, asked);
    else showNone(age, asked);
    showSource(found.state === 'waiting' ? B.firstStar(stars) : found.star);

    $('result').hidden = false;
    $('name').focus({ preventScroll: true });
    $('result').scrollIntoView();
  });

  $('share').addEventListener('click', async () => {
    say('share-error', '');
    try {
      await navigator.share({ files: [shared], title: 'My birthday star' });
    } catch (error) {
      if (error.name !== 'AbortError') say('share-error', 'Sharing did not work here. Use “Save picture” instead.');
    }
  });

  $('no-script').hidden = true;
})();
