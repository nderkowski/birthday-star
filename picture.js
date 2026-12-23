// Draws the picture: Earth in the middle, one ring for every year of light travel, the star near the last ring.
'use strict';
(() => {
  const WIDTH = 1080;
  const HEIGHT = 1350;
  const X = WIDTH / 2;
  const Y = 690;
  const REACH = 380; // radius of the outermost ring
  const DEEP = '#081017';
  const INK = '#0c1720';
  const CHALK = '#ede6d6';
  const MUTED = '#a9b4b5';
  const RING = '#3e5563';
  const BRASS = '226 179 92';
  const DISPLAY = '"Iowan Old Style", "Palatino Linotype", Palatino, "URW Palladio L", P052, "Book Antiqua", Georgia, serif';
  const PLAIN = 'system-ui, sans-serif';

  globalThis.drawPicture = (canvas, { title, name, sub, line1, line2, star, age, stars }) => {
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const c = canvas.getContext('2d');
    const scale = REACH / Math.max(age, star.ly); // pixels per light-year

    const sky = c.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, DEEP);
    sky.addColorStop(1, INK);
    c.fillStyle = sky;
    c.fillRect(0, 0, WIDTH, HEIGHT);

    const circle = (x, y, radius) => {
      c.beginPath();
      c.arc(x, y, radius, 0, 2 * Math.PI);
    };
    // Real distance from Earth, and the real compass direction around the sky (right ascension).
    const place = ({ ly, ra }) => {
      const angle = (-ra * Math.PI) / 180;
      return [X + ly * scale * Math.cos(angle), Y + ly * scale * Math.sin(angle), angle];
    };

    // Years lived are solid rings, years still to come are dashed.
    c.strokeStyle = RING;
    c.lineWidth = 1.5;
    for (let year = 1; year <= Math.max(age, star.ly); year++) {
      c.globalAlpha = year > age || year % 10 === 0 ? 1 : 0.5;
      c.setLineDash(year > age ? [8, 8] : []);
      circle(X, Y, year * scale);
      c.stroke();
    }
    c.setLineDash([]);
    c.globalAlpha = 1;
    c.strokeStyle = CHALK;
    c.lineWidth = 2;
    circle(X, Y, age * scale);
    c.stroke();

    c.fillStyle = CHALK;
    let dots = 0;
    for (const other of stars) {
      const [x, y] = place(other);
      if (other === star || other.mag > 6 || x < 0 || x > WIDTH || y < 270 || y > 1110) continue;
      dots++;
      c.globalAlpha = other.ly <= age ? 0.8 : 0.35;
      circle(x, y, Math.max(1.2, 4.2 - 0.55 * other.mag));
      c.fill();
    }
    c.globalAlpha = 1;

    const [x, y, angle] = place(star);

    // How uncertain the distance is.
    const spread = (9 * Math.PI) / 180;
    c.strokeStyle = `rgb(${BRASS} / 0.35)`;
    c.lineWidth = Math.max(3, 2 * star.err * scale);
    c.beginPath();
    c.arc(X, Y, star.ly * scale, angle - spread, angle + spread);
    c.stroke();

    // The way the light took.
    const path = c.createLinearGradient(x, y, X, Y);
    path.addColorStop(0, `rgb(${BRASS} / 1)`);
    path.addColorStop(1, `rgb(${BRASS} / 0.1)`);
    c.strokeStyle = path;
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.stroke();

    const glow = c.createRadialGradient(x, y, 0, x, y, 90);
    glow.addColorStop(0, `rgb(${BRASS} / 0.9)`);
    glow.addColorStop(0.25, `rgb(${BRASS} / 0.3)`);
    glow.addColorStop(1, `rgb(${BRASS} / 0)`);
    c.fillStyle = glow;
    c.fillRect(x - 90, y - 90, 180, 180);
    c.fillStyle = CHALK;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const length = i % 2 ? 7 : 52;
      const turn = (i * Math.PI) / 4;
      c.lineTo(x + length * Math.cos(turn), y + length * Math.sin(turn));
    }
    c.fill();
    circle(x, y, 9);
    c.fill();

    circle(X, Y, 7);
    c.fill();

    c.textAlign = 'center';
    const write = (text, at, size, family, colour) => {
      c.font = `${size}px ${family}`;
      const wide = c.measureText(text).width;
      if (wide > 940) c.font = `${(size * 940) / wide}px ${family}`;
      c.fillStyle = colour;
      c.fillText(text, X, at);
    };
    // Earth's label goes on the side away from the line, on a dark edge that keeps it clear of the dots.
    const label = y > Y ? Y - 20 : Y + 38;
    c.font = `24px ${PLAIN}`;
    c.strokeStyle = INK;
    c.lineWidth = 12;
    c.lineJoin = 'round';
    c.strokeText('Earth', X, label);
    write('Earth', label, 24, PLAIN, CHALK);
    c.letterSpacing = '6px';
    write(title, 86, 28, PLAIN, MUTED);
    c.letterSpacing = '0px';
    write(name, 180, 88, DISPLAY, CHALK);
    write(sub, 238, 32, PLAIN, MUTED);
    write(line1, 1180, 38, DISPLAY, CHALK);
    write(line2, 1232, 38, DISPLAY, CHALK);
    const legend = dots ? 'Each dot is a real star at its real distance.'
      : star.ly > age ? 'Dashed rings are years still to come.' : '';
    write(`One ring for every year. ${legend}`, 1302, 26, PLAIN, MUTED);
  };
})();
