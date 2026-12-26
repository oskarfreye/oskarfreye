// Draws the profile from profile.json (content) and live.json (numbers). No packages, no network.
// node scripts/render.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const save = (path, text) => writeFileSync(new URL(path, root), text);
const { bridge, events, specs, left, right, links } = read('profile.json');
const { year, downloads } = read('live.json');
const count = new Intl.NumberFormat('en-US').format;
const n = value => +value.toFixed(1);
if (left.length !== right.length) throw new Error(`The chip needs as many pins on the left (${left.length}) as on the right (${right.length})`);

/* ---------- Type: text becomes outlines, so images need no fonts ---------- */

const fonts = { bold: read('assets/type/geist-600.json'), text: read('assets/type/geist-400.json'), mono: read('assets/type/azeret-500.json') };

function measure(string, font, size) {
  let pen = 0;
  [...string].forEach((c, i, all) => {
    if (!fonts[font].glyphs[c]) throw new Error(`"${string}" uses "${c}", which has no outline yet. Add it to scripts/extract-type.mjs`);
    pen += fonts[font].glyphs[c][0] + (fonts[font].kern[c + all[i + 1]] ?? 0);
  });
  return pen * size / 1000;
}

function type(string, x, y, { font = 'text', size = 12.5, fill, anchor = 'start', room }) {
  const width = measure(string, font, size);
  if (room && width > room) throw new Error(`"${string}" is ${Math.ceil(width - room)}px too wide for its slot`);
  let pen = 0, d = '';
  [...string].forEach((c, i, all) => {
    d += fonts[font].glyphs[c][1].replace(/M(-?\d+)/g, (_, start) => `M${+start + pen}`);
    pen += fonts[font].glyphs[c][0] + (fonts[font].kern[c + all[i + 1]] ?? 0);
  });
  const start = x - (anchor === 'end' ? width : anchor === 'middle' ? width / 2 : 0);
  return `<path transform="translate(${n(start)} ${n(y)}) scale(${size / 1000})" fill="${fill}" d="${d}"/>`;
}

// Stretching to the exact box, up to half a pixel, is what keeps hairlines out of the seams between slices.
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${body}</svg>\n`;

/* ---------- The year as one wire, on the ship's console ---------- */

const console_ = { panel: '#071321', grid: '#103047', wire: '#F0B23A', spark: '#FFF3D6', ink: '#EAF4FC', soft: '#8FB0C6' };

function signal(phone) {
  const c = console_, w = phone ? 360 : 846, h = 250, mid = 146, swing = 48, edge = phone ? 14 : 20;
  const x0 = phone ? 26 : 44, x1 = w - (phone ? 26 : 44), step = (x1 - x0) / (year.days.length - 1), peak = Math.max(...year.days);
  const out = w - edge;

  // Off the console, down the side, through every day of the year, and out towards the chip.
  let wire = `M${w / 2} 0V4l-8 8H${edge + 8}l-8 8V${mid - 8}l8 8H${x0}`, px = x0, py = mid;
  year.days.forEach((value, i) => {
    const x = x0 + i * step, y = mid + (i % 2 ? 1 : -1) * Math.max(1, value / peak * swing), half = n((px + x) / 2);
    wire += `C${half} ${n(py)} ${half} ${n(y)} ${n(x)} ${n(y)}`;
    [px, py] = [x, y];
  });
  wire += `L${n(Math.min(x1 + 4, out - 8))} ${mid}H${out - 8}l8 8V${h}`;

  const taken = { up: [], down: [] };
  let leads = '', nodes = '', labels = '';
  for (const event of events) {
    const at = event.phone ?? {};
    if (phone && !event.phone) continue;
    const day = Math.round((Date.parse(event.date) - Date.parse(year.from)) / 864e5);
    if (day < 0 || day >= year.days.length) continue;
    const name = (phone && at.name) || event.name, side = (phone && at.side) || event.side, up = side === 'up', x = x0 + day * step;
    nodes += `<circle cx="${n(x)}" cy="${mid}" r="4" fill="${c.panel}" stroke="${c.ink}" stroke-width="1.7"/>`;

    const date = event.when ?? new Date(event.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const note = event.note && !phone ? `${event.note}, ${date}` : date, size = phone ? 13 : 14.5;
    const wide = Math.max(measure(name, 'bold', size), measure(note, 'text', 12));
    const wish = event.lean && !phone ? (event.lean === 'left' ? x + 4 - wide : x - 4) : x - wide / 2;
    const from = Math.max(x0 - 4, Math.min(wish, x1 + 4 - wide)), to = from + wide;
    if (taken[side].some(([a, b]) => from < b + 8 && to > a - 8)) continue; // The dot stays, a crowded label goes.
    taken[side].push([from, to]);
    const anchor = from > x - wide / 2 + 1 ? 'start' : to < x + wide / 2 - 1 ? 'end' : 'middle';
    const tx = anchor === 'start' ? from : anchor === 'end' ? to : x, y = up ? 66 : 221;
    leads += `<path d="M${n(x)} ${mid}V${up ? 89 : 205}" stroke="${c.soft}"/>`;
    labels += type(name, tx, y, { font: 'bold', size, fill: c.ink, anchor }) + type(note, tx, y + 15, { size: 12, fill: c.soft, anchor });
  }

  const grid = `<pattern id="g" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 .5H.5V24" fill="none" stroke="${c.grid}"/></pattern>`
    + `<linearGradient id="f" x2="0" y2="1"><stop stop-color="${c.panel}"/><stop offset=".35" stop-color="${c.panel}" stop-opacity="0"/></linearGradient>`;
  const shape = `M0 0H${w}V${h - 6}a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6Z`;
  const title = `${count(year.total)} contributions in 12 months`;
  // SMIL, because Safari runs no CSS animation inside an image. Images also never learn that a reader prefers
  // reduced motion, so the README asks those readers' browsers for signal.svg#still, which hides the pulse.
  const pulse = `<use id="still" href="#w" stroke="${c.spark}" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="14 986" stroke-dashoffset="1000"><animate attributeName="stroke-dashoffset" from="1000" to="0" dur="10s" repeatCount="indefinite"/></use>`;
  return svg(w, h, `<style>#still:target{display:none}</style><defs>${grid}<path id="w" pathLength="1000" d="${wire}"/></defs><path d="${shape}" fill="${c.panel}"/><path d="${shape}" fill="url(#g)" opacity=".7"/><path d="${shape}" fill="url(#f)"/>`
    + `<g fill="none" stroke-linejoin="round"><use href="#w" stroke="${c.wire}" stroke-width="7" opacity=".1"/>${leads}`
    + `<use href="#w" stroke="${c.wire}" stroke-width="${phone ? 1.2 : 1.4}"/>${pulse}</g>${nodes}`
    + type(title, phone ? 32 : 40, 36, { font: 'bold', size: 15, fill: c.ink })
    + (phone ? '' : type('one swing per day', w - 40, 36, { size: 13, fill: c.soft, anchor: 'end' })) + labels);
}

/* ---------- The chip: a 20-pin package cut into one linked image per pin ---------- */

const looks = {
  dark: { ink: '#F0F6FC', soft: '#9198A1', wire: '#F0B23A', spark: '#FFF3D6', body: ['#22303E', '#0F1822'], edge: '#40566B', mark: '#D5E0EA', dim: '#8FA2B5', pin: ['#E8EDF2', '#8695A4'] },
  light: { ink: '#1F2328', soft: '#59636E', wire: '#B47C14', spark: '#F0B23A', body: ['#2E3640', '#14191F'], edge: '#0C1015', mark: '#E4EAF0', dim: '#A3B0BD', pin: ['#DDE3E8', '#87929E'] },
  phone: { ...console_, soft: '#9DB8CB', body: ['#22384C', '#0D1D2C'], edge: '#3F6079', mark: '#D5E6F2', dim: '#8FB0C6', pin: ['#E8EDF2', '#8695A4'] }
};
const wideSheet = { w: 846, row: 44, head: 66, foot: 62, half: 93, pin: 20, trace: 34, ring: 5, name: 16.5, note: 12.5, gap: 14, margin: 8, wire: 20 };
const phoneSheet = { w: 360, row: 48, head: 62, foot: 58, half: 30, pin: 9, trace: 8, ring: 4, name: 13.5, note: 11.5, gap: 6, margin: 8, wire: 14 };

function chip(look) {
  const c = looks[look], s = look === 'phone' ? phoneSheet : wideSheet, mid = s.w / 2, rows = left.length, tall = rows * s.row + 28;
  const via = s.half + s.pin + s.trace + s.ring; // Distance from the middle of the chip to the middle of a via.
  const paint = top => `<defs><linearGradient id="b" gradientUnits="userSpaceOnUse" x2="0" y1="${-top}" y2="${tall - top}"><stop stop-color="${c.body[0]}"/><stop offset="1" stop-color="${c.body[1]}"/></linearGradient>`
    + `<linearGradient id="m" x2="0" y2="1"><stop stop-color="${c.pin[0]}"/><stop offset="1" stop-color="${c.pin[1]}"/></linearGradient></defs>`;
  const panel = d => c.panel ? `<path d="${d}" fill="${c.panel}"/>` : '';
  const line = (d, width = 1.8) => `<path d="${d}" fill="none" stroke="${c.wire}" stroke-width="${width}" stroke-linejoin="round"/>`;

  function row(i, side) {
    const pin = (side < 0 ? left : right)[i], X = distance => side < 0 ? mid - distance : distance, y = s.row / 2;
    const anchor = side < 0 ? 'end' : 'start', tx = X(via + s.ring + s.gap), room = mid - via - s.ring - s.gap - s.margin;
    const span = (a, b) => `x="${n(Math.min(X(a), X(b)))}" width="${n(Math.abs(a - b))}"`;
    const last = i === rows - 1, power = pin.power ? (side < 0 && last ? line(`M${X(via)} ${y + s.ring}V${s.row}`) : line(`M${X(via)} 0V${y - s.ring}`)) : '';
    const small = look === 'phone', dip = side < 0 ? i + 1 : rows * 2 - i;
    return svg(mid, s.row, paint(14 + i * s.row) + panel(`M0 0H${mid}V${s.row}H0Z`)
      + `<rect ${span(0, s.half)} height="${s.row}" fill="url(#b)"/><path d="M${X(s.half - .5)} 0V${s.row}" stroke="${c.edge}"/>`
      + `<rect ${span(s.half - 1, s.half + s.pin)} y="${y - 6}" height="12" rx="1.5" fill="url(#m)"/>`
      + line(`M${X(s.half + s.pin)} ${y}H${X(via - s.ring)}`) + power
      + `<circle cx="${X(via)}" cy="${y}" r="${s.ring}" fill="none" stroke="${c.wire}" stroke-width="1.8"/><circle cx="${X(via)}" cy="${y}" r="${s.ring / 2}" fill="${c.spark}"/>`
      + (small ? '' : type(String(dip), X(s.half - 11), y + 3.6, { font: 'mono', size: 10, fill: c.dim, anchor: side < 0 ? 'start' : 'end' }))
      + type((small && pin.phone) || pin.name, tx, y - (small ? 1.5 : 2), { font: 'bold', size: s.name, fill: pin.power ? c.wire : c.ink, anchor, room })
      + type(small ? pin.short : pin.text, tx, y + (small ? 13.5 : 14.5), { size: s.note, fill: c.soft, anchor, room })
      + marking(i, side, X, y));
  }

  // The marking is laid out so that no letter ever crosses a cut.
  function marking(i, side, X, y) {
    const small = look === 'phone', k = small ? .27 : .4, center = rows / 2 - 1, half = (string, size, dy) =>
      type(side < 0 ? string.slice(0, string.length / 2).trimEnd() : string.slice(-Math.floor(string.length / 2)).trimStart(), X(string.includes(' ') ? size * .3 : 0), y + dy, { font: 'mono', size, fill: dy ? c.dim : c.mark, anchor: side < 0 ? 'end' : 'start' });
    if (i === center) return `<g transform="translate(${(side < 0 ? mid : 0) - 123.5 * k} ${y - 92 * k})">` + (side < 0
      ? `<path transform="scale(${k})" fill="${c.mark}" d="M70 136V84H50V68H70V60C70 44 80 35 96 35H118V51H96C91 51 88 54 88 60V68H118V84H88V136H70Z"/>`
      : `<path transform="scale(${k})" fill="#F0B23A" d="M129 52H193V145H129Z"/>`) + '</g>';
    if (small) return '';
    if (i === center + 1) return half('OSKAR FREYE', 12.5, 0);
    if (i === center + 2) return half('DORTMUND', 10, -10) + half(week(), 10, 6);
    return '';
  }

  const head = () => {
    const top = s.head - 14, a = mid - s.half, b = mid + s.half, r = s.w - s.wire, drop = mid + via, y = 20;
    return svg(s.w, s.head, paint(-top) + panel(`M0 ${s.head}V6a6 6 0 0 1 6-6H${s.w - 6}a6 6 0 0 1 6 6V${s.head}Z`)
      + line(`M${r} 0V${y - 8}l-8 8H${drop + 8}l-8 8V${s.head}`)
      + `<path d="M${a} ${s.head}V${top + 8}a8 8 0 0 1 8-8H${b - 8}a8 8 0 0 1 8 8V${s.head}Z" fill="url(#b)"/><path d="M${a + .5} ${s.head}V${top + 8}a7.5 7.5 0 0 1 7.5-7.5H${b - 8}a7.5 7.5 0 0 1 7.5 7.5V${s.head}" fill="none" stroke="${c.edge}"/>`
      + `<path d="M${mid - 11} ${top + .5}a11 11 0 0 0 22 0Z" fill="#000" fill-opacity=".45" stroke="${c.edge}"/>`
      + type('Open source', mid - via - s.ring - s.gap, s.head - 10, { size: s.note + .5, fill: c.wire, anchor: 'end' })
      + type('Products', mid + via + s.ring + s.gap, s.head - 10, { size: s.note + .5, fill: c.wire }));
  };
  const foot = () => {
    const a = mid - s.half, b = mid + s.half, g = mid - via;
    return svg(s.w, s.foot, paint(tall - 14) + panel(`M0 0H${s.w}V${s.foot - 6}a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6Z`)
      + `<path d="M${a} 0V6a8 8 0 0 0 8 8H${b - 8}a8 8 0 0 0 8-8V0Z" fill="url(#b)"/><path d="M${a + .5} 0V6a7.5 7.5 0 0 0 7.5 7.5H${b - 8}a7.5 7.5 0 0 0 7.5-7.5V0" fill="none" stroke="${c.edge}"/>`
      + line(`M${g} 0V26M${g - 14} 26h28M${g - 9} 33h18M${g - 4} 40h8`, 2));
  };
  return { head: head(), foot: foot(), ...Object.fromEntries(left.flatMap((_, i) => [[`l${i + 1}`, row(i, -1)], [`r${i + 1}`, row(i, 1)]])) };
}

// Chips carry the year and week they were made. This one is made again every night.
function week() {
  const day = new Date(Date.parse(year.from) + (year.days.length - 1) * 864e5);
  day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7));
  const start = Date.UTC(day.getUTCFullYear(), 0, 1);
  return String(day.getUTCFullYear()).slice(2) + String(Math.ceil(((day - start) / 864e5 + 1) / 7)).padStart(2, '0');
}

/* ---------- Files ---------- */

save('assets/signal.svg', signal(false));
save('assets/signal-phone.svg', signal(true));
for (const look of Object.keys(looks)) {
  mkdirSync(new URL(`assets/pinout/${look}/`, root), { recursive: true });
  for (const [name, image] of Object.entries(chip(look))) save(`assets/pinout/${look}/${name}.svg`, image);
}

// GitHub rewrites any source that mentions a color scheme for readers with a fixed theme,
// so width and color scheme must never share one media query.
const attr = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
const cut = (name, width, alt) => `<picture><source media="(max-width: 1011px)" srcset="assets/pinout/phone/${name}.svg"><source media="(prefers-color-scheme: dark)" srcset="assets/pinout/dark/${name}.svg"><img src="assets/pinout/light/${name}.svg" width="${width}" align="top" alt="${attr(alt)}"></picture>`;
const pin = (name, { url, name: title, text }) => `<a href="${attr(url)}">${cut(name, '50%', `${title}: ${text}`)}</a>`;
const fill = text => text.replace('{downloads}', count(downloads));
const projects = side => side.filter(pin => !pin.power);
const list = (title, side) => `| ${title} | What it does |\n| :--- | :--- |\n` + projects(side).map(({ name, url, site, does }) => {
  if (!does) throw new Error(`"${name}" needs a sentence in "does", for the list under the chip`);
  return `| [${name}](${url})${site ? ` · [website](${site})` : ''} | ${does} |`;
}).join('\n');

save('README.md', `<!-- Generated by scripts/render.mjs from profile.json and live.json. Edit those. -->
<a href="${bridge}"><picture><source media="(prefers-reduced-motion: reduce) and (max-width: 600px)" srcset="assets/bridge-phone-still.webp"><source media="(prefers-reduced-motion: reduce)" srcset="assets/bridge-still.webp"><source media="(max-width: 600px)" srcset="assets/bridge-phone.webp"><img src="assets/bridge.webp" width="100%" align="top" alt="Oskar Freye. The bridge of a spaceship above Europe at night, with a link to enter it."></picture></a><picture><source media="(prefers-reduced-motion: reduce) and (max-width: 1011px)" srcset="assets/signal-phone.svg#still"><source media="(prefers-reduced-motion: reduce)" srcset="assets/signal.svg#still"><source media="(max-width: 1011px)" srcset="assets/signal-phone.svg"><img src="assets/signal.svg" width="100%" align="top" alt="${count(year.total)} contributions in 12 months, drawn as one amber wire with a swing per day. Marked on it: ${attr(events.map(event => event.name).join(', '))}."></picture>

My portfolio is a ship's bridge. I built its renderer in Rust and WebGL2, without an engine. **[Step onto the bridge](${bridge})**

## Specifications

Every value links to its source.

| Value | Conditions |
| :--- | :--- |
${specs.map(spec => `| ${fill(spec.value)} | ${spec.conditions} |`).join('\n')}

## Pinout

${projects([...left, ...right]).length} projects on ${left.length + right.length} pins. Every pin is a link.

<p>${cut('head', '100%', '')}
${left.map((_, i) => pin(`l${i + 1}`, left[i]) + pin(`r${i + 1}`, right[i])).join('\n')}
${cut('foot', '100%', '')}</p>

<details>
<summary><b>What each project does</b></summary>
<br>

${list('Product', right)}

${list('Open source', left)}

</details>

${links.map(([title, url]) => `[${title}](${url})`).join(' · ')}
`);
