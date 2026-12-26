// Turns the site fonts into outline tables, so the renderer needs no font files and no packages.
// Only needed again for a new weight or character:
//   npm install --no-save fontkit wawoff2 && node scripts/extract-type.mjs <folder with the woff2 files>
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const load = createRequire(process.env.FONTKIT_FROM ?? import.meta.url);
const fontkit = load('fontkit'), { decompress } = load('wawoff2');
const dir = process.argv[2];
const chars = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), '·', '’', 'ő', 'ö', 'ü'];
const cuts = [['geist-600', 'geist-latin', 600], ['geist-400', 'geist-latin', 400], ['azeret-500', 'azeret-mono-latin', 500]];
// Contours start at an absolute point and continue relative to it, so moving a letter only touches its starts.
function outline(commands, r) {
  let x = 0, y = 0, d = '';
  for (const { command, args } of commands) {
    if (command === 'closePath') { d += 'z'; continue; }
    const points = args.map((v, i) => r(i % 2 ? -v : v));
    d += command === 'moveTo' ? `M${points.join(' ')}`
      : { lineTo: 'l', quadraticCurveTo: 'q', bezierCurveTo: 'c' }[command] + points.map((v, i) => v - (i % 2 ? y : x)).join(' ').replaceAll(' -', '-');
    [x, y] = points.slice(-2);
  }
  return d;
}

for (const [name, file, wght] of cuts) {
  // fontkit cannot vary a compressed font, so unpack it first.
  const font = fontkit.create(Buffer.from(await decompress(readFileSync(`${dir}/${file}.woff2`)))).getVariation({ wght });
  const k = 1000 / font.unitsPerEm, r = n => Math.round(n * k), glyphs = {}, kern = {};
  for (const c of chars) {
    const [g] = font.glyphsForString(c);
    if (!g || g.id === 0) continue;
    glyphs[c] = [r(g.advanceWidth), outline(g.path.commands, r)];
  }
  const set = Object.keys(glyphs);
  for (const a of set) for (const b of set) {
    const run = font.layout(a + b);
    if (run.glyphs.length !== 2) continue;
    const delta = r(run.positions[0].xAdvance - run.glyphs[0].advanceWidth);
    if (delta) kern[a + b] = delta;
  }
  writeFileSync(new URL(`../assets/type/${name}.json`, import.meta.url), JSON.stringify({ glyphs, kern }));
  console.log(name, set.length, 'glyphs', Object.keys(kern).length, 'kerning pairs');
}
