// Sets text as vector outlines, so the pictures look the same everywhere without loading a font.
// HarfBuzz does the spacing and kerning, fontkitten draws the letters. Both come with the website.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

/** WOFF2 to plain SFNT, without the outlines: HarfBuzz only needs the spacing tables. */
function sfnt(buf) {
  const KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];
  let p = 48;
  const base128 = () => { let v = 0, b; do { b = buf[p++]; v = v * 128 + (b & 127); } while (b & 128); return v; };
  const list = [];
  for (let i = 0; i < buf.readUInt16BE(12); i++) {
    const flags = buf[p++], known = flags & 63, version = flags >> 6;
    let tag = KNOWN[known];
    if (known === 63) { tag = buf.toString('latin1', p, p + 4); p += 4; }
    let length = base128();
    const outline = tag === 'glyf' || tag === 'loca';
    if (outline ? version !== 3 : version !== 0) length = base128();
    list.push({ tag, length, outline });
  }
  const raw = zlib.brotliDecompressSync(buf.subarray(p, p + buf.readUInt32BE(20)));
  let at = 0;
  const tables = list.map((t) => ({ ...t, data: raw.subarray(at, (at += t.length)) })).filter((t) => !t.outline).sort((a, b) => (a.tag < b.tag ? -1 : 1));
  const head = Buffer.alloc(12 + 16 * tables.length);
  head.writeUInt32BE(0x00010000, 0);
  head.writeUInt16BE(tables.length, 4);
  let offset = head.length;
  const body = [];
  tables.forEach((t, i) => {
    head.write(t.tag, 12 + i * 16, 'latin1');
    head.writeUInt32BE(offset, 12 + i * 16 + 8);
    head.writeUInt32BE(t.data.length, 12 + i * 16 + 12);
    const padded = Buffer.alloc(Math.ceil(t.data.length / 4) * 4);
    t.data.copy(padded);
    body.push(padded);
    offset += padded.length;
  });
  return Buffer.concat([head, ...body]);
}

/** The font at one weight and optical size. fontkitten doesn't do this for WOFF2, so move the points here. */
function vary(font, buf, axes) {
  font.getGlyph(0).path; // reads the outlines
  const at = new font.constructor(new font.stream.constructor(buf), font.fvar.axis.map((a) => axes[a.axisTag.trim()] ?? a.defaultValue));
  const Point = font._transformedGlyphs.find((g) => g.points)?.points[0].constructor;
  const move = (id, points) => {
    const all = [...points, ...Array.from({ length: 4 }, () => new Point(false, true, 0, 0))];
    at._variationProcessor.transformPoints(id, all);
    return all.slice(0, -4);
  };
  at._transformedGlyphs = font._transformedGlyphs.map((g, id) => {
    if (g.points) return { ...g, points: move(id, g.points.map((p) => p.copy())) };
    if (!g.components) return g;
    const moved = move(id, g.components.map((c) => new Point(true, true, c.dx, c.dy)));
    return { ...g, components: g.components.map((c, i) => Object.assign(Object.create(Object.getPrototypeOf(c)), c, { dx: moved[i].x, dy: moved[i].y })) };
  });
  return at;
}

export async function loadType(site) {
  const modules = path.join(site, 'node_modules');
  const { create } = await import(pathToFileURL(path.join(modules, 'fontkitten/dist/index.js')));
  const hb = await createRequire(path.join(site, 'package.json'))('harfbuzzjs');
  const face = (file, axes) => {
    const buf = fs.readFileSync(path.join(modules, file));
    const letters = axes ? vary(create(buf), buf, axes) : create(buf);
    const f = hb.createFace(hb.createBlob(sfnt(buf)), 0);
    const spacing = hb.createFont(f);
    spacing.setScale(f.upem, f.upem);
    if (axes) spacing.setVariations(axes);
    return { letters, spacing, upem: f.upem };
  };
  const fonts = {
    title: face('@fontsource-variable/newsreader/files/newsreader-latin-opsz-normal.woff2', { opsz: 72, wght: 450 }),
    name: face('@fontsource-variable/newsreader/files/newsreader-latin-opsz-normal.woff2', { opsz: 36, wght: 500 }),
    sans: face('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', { wght: 400 }),
    medium: face('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', { wght: 500 }),
    mono: face('@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2', { wght: 500 }),
    hand: face('@fontsource/caveat/files/caveat-latin-500-normal.woff2'),
  };
  /** One line of text: its path data, starting at x on the baseline y, and its width. */
  return function text(font, string, x, y, size, tracking = 0) {
    const { letters, spacing, upem } = fonts[font];
    const buffer = hb.createBuffer();
    buffer.addText(string);
    buffer.guessSegmentProperties();
    hb.shape(spacing, buffer);
    const k = size / upem, n = (v) => +v.toFixed(2);
    let pen = x, d = '';
    for (const g of buffer.json()) {
      if (g.g === 0) throw new Error(`No letter in "${font}" for something in "${string}"`);
      for (const { command, args } of letters.getGlyph(g.g).path.commands) {
        d += { moveTo: 'M', lineTo: 'L', quadraticCurveTo: 'Q', bezierCurveTo: 'C', closePath: 'Z' }[command];
        d += args.map((v, i) => n(i % 2 ? y - (v + g.dy) * k : pen + (v + g.dx) * k)).join(' ');
      }
      pen += g.ax * k + tracking * size;
    }
    buffer.destroy();
    return { d, width: pen - x - tracking * size };
  };
}
