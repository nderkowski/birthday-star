# Your birthday star

Some star in the sky is about as many light-years away as you are old. The light you see from it tonight left around the time you were born.

This project is a small free web page that finds that star for anyone.

## What it should do

- Take a birth date.
- Show the star whose distance in light-years best matches the person's age.
- Say where to find it in the sky, and whether it can be seen with the naked eye from where they are (ask which hemisphere; no tracking).
- Say when the next birthday star arrives, and offer an "add to calendar" file for that date.
- Make a good-looking picture that can be saved and shared.

## Rules

- A static page: no server, no accounts, no tracking, no ads.
- Works well on a phone.
- Use only star data that is free for commercial use. List every source, its licence and where you got it.
- Be honest about distances: show how uncertain each one is, and do not claim a match more exact than the data allows.
- Include tests for the date and distance sums.

## How to send work

Fork, then open a pull request. A short note on how to open the page and run the tests is enough.

## Use and credit

MIT licence. I plan to put this on my own website, which also sells sky posters, with credit to whoever built it.

## Open the page

Double-click `index.html`, or copy the folder to any web host, also into a sub-folder. The page needs only `index.html`, `style.css`, `stars.js`, `sums.js`, `picture.js` and `page.js`. It loads nothing from other sites.

## Run the tests

`node --test`

This needs Node 24 and nothing else. The tests cover the dates, the distances, the matching, the calendar file and the star data.

## Rebuild the star data

`node tools/build-stars.mjs`

This asks Wikidata for everything again and rewrites `stars.js`. It takes about four minutes, because it asks slowly on purpose. If any part fails, it writes nothing.

## How the match works

1. The age in days, divided by 365.25, is the distance in light-years that light has covered since the birth.
2. For every star we combine two things: how far its distance is from that number, and how uncertain its distance is (the square root of the sum of both squares). A star fits if the result is one year or less. The smallest result wins.
3. We try four groups in this order and stop at the first one with a star that fits:
   1. stars with a name that people in that half of the world can see with just their eyes (visual magnitude 6 or brighter),
   2. the same, but with only a catalogue number,
   3. fainter stars; the page says whether binoculars or a telescope are needed,
   4. stars that only the other half of the world can see with just their eyes.
4. "Can see" means that the star climbs at least 10 degrees above the horizon as far as 50 degrees north, or 40 degrees south.
5. The next birthday star is the nearest one from the first group that is known to half a light-year or better and whose light from the day of birth has most likely not arrived yet.

The nearest star after the Sun is 4.25 light-years away, so younger children have no star yet. The page says so and shows when their first one arrives. The list ends at age 120.

## How sure it is

- "Give or take" is the uncertainty that comes with the measurement. The true distance is inside that range about two times out of three. We always round it up.
- When Wikidata lists several measurements, we use the most precise one, even if Wikidata marks it as replaced by a newer one. For very bright stars, such as Vega and Arcturus, the newer Gaia values are often worse. We ignore an older catalogue only when a newer edition of it, or a space mission, measured the same star.
- When another good measurement clearly disagrees, the range grows until it covers both.
- No range is ever smaller than 0.01 light-years, about four days either way.
- Stars that are uncertain by more than one light-year are left out. That is why some famous ones, such as Aldebaran, are missing.
- Dates are shown as a range, never as one exact day. The calendar entry has to sit on one day, so it sits on the best guess and gives the range in its text.

## Sources and licence

All star data comes from [Wikidata](https://www.wikidata.org/), which publishes it under [CC0 1.0](https://www.wikidata.org/wiki/Wikidata:Copyright). That means Wikidata itself sets no limits on use, also commercial, but there is an open question about ESA below. It was fetched from https://query.wikidata.org/ on 22 December 2026, and the titles of the references from https://www.wikidata.org/w/api.php. Everything else, such as the page, the picture and the icon, is made by the project's own code.

Wikidata says where each distance came from, and `stars.js` keeps that for every star:

| Stars | Reference given by Wikidata |
|---|---|
| 308 | Gaia Early Data Release 3 |
| 299 | Gaia Data Release 2 |
| 112 | Validation of the new Hipparcos reduction |
| 7 | Accurate masses and radii of normal stars: modern results and applications |
| 1 | The General Catalogue of Trigonometric Stellar Parallaxes, Fourth Edition |
| 2 | The Solar Neighborhood. XVII. Parallax Results from the CTIOPI 0.9 m Program |
| 2 | SIMBAD (one of them as “α Centauri on SIMBAD”) |
| 1 | The Sixth Data Release of the Radial Velocity Experiment (RAVE). II. |
| 1 | Trigonometric parallaxes and proper motions of 134 southern late M, L, and T dwarfs |
| 5 | none given |

**Please read this before using the page on a site that sells things.** Almost all of these distances (719 of 738) were measured by ESA's Gaia and Hipparcos missions, and Wikidata cites them. ESA's own catalogues are CC BY-NC 3.0 IGO and need ESA's permission for commercial use, so this project does not download or use them directly. Whether ESA's terms also cover single values that Wikidata republishes as CC0 is not settled, and we do not claim it is. Please ask ESA: data.licences@esa.int. If the answer is no, only `stars.js` needs replacing; its format is described at the top of the file.
