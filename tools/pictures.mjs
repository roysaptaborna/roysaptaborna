// Draws every picture in the README, in light and dark, from the website's own colours, fonts and
// project list. Usage: node tools/pictures.mjs <folder of the website>   (Node 24 or newer)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadType } from './type.mjs';

const site = path.resolve(process.argv[2] ?? '.');
const out = path.resolve(import.meta.dirname, '../assets');
const text = await loadType(site);
const { projects } = await import(pathToFileURL(path.join(site, 'src/data/site.ts')));

/* ---------- Colours: the Paper and Ink themes, read from the stylesheet ---------- */
const css = fs.readFileSync(path.join(site, 'src/styles/global.css'), 'utf8');
const tokens = (selector) => {
  const from = css.indexOf(`${selector} {`);
  return Object.fromEntries([...css.slice(from, css.indexOf('}', from)).matchAll(/--([\w-]+):\s*(#[0-9a-f]{3,8})/g)].map((m) => [m[1], m[2]]));
};
const paper = tokens(':root');
const themes = { light: paper, dark: { ...paper, ...tokens(":root[data-mode='dark']") } };

/* ---------- Pieces ---------- */
const line = (c, font, string, x, y, size, fill, tracking) => `<path fill="${c[fill]}" d="${text(font, string, x, y, size, tracking).d}"/>`;
const width = (font, string, size, tracking) => text(font, string, 0, 0, size, tracking).width;
const wrap = (font, string, size, max) => string.split(' ').reduce((lines, word) => {
  const last = lines.at(-1);
  if (last !== undefined && width(font, `${last} ${word}`, size) <= max) lines[lines.length - 1] = `${last} ${word}`;
  else lines.push(word);
  return lines;
}, []);
const svg = (w, h, body, style = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${style && `<style>${style}</style>`}${body}</svg>\n`;
const sheet = (c, w, h) => `<rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="12" fill="${c.bg}" stroke="${c === themes.dark ? c['border-2'] : c.border}"/>`;
const save = (name, draw) => { for (const [theme, c] of Object.entries(themes)) fs.writeFileSync(path.join(out, `${name}-${theme}.svg`), draw(c)); };

/* ---------- The graph: a corner of roysaptaborna.com/graph, with its real connections ---------- */
const nodes = {
  prototyping: [38, 22, 'upcoming'], strategy: [84, 58, 'tag', '#strategy'], design: [164, 26, 'tag', '#design'],
  writing: [140, 104, 'page', 'writing'], ai: [226, 76, 'tag', '#ai'], building: [196, 150, 'tag', '#building'],
  summarisation: [272, 142, 'essay'], corner: [262, 206, 'essay'], decisions: [212, 214, 'essay'],
  home: [44, 154, 'page', 'home'], projects: [62, 232, 'page', 'projects'], grayy: [150, 250, 'project', 'Grayy'],
  labs: [104, 304, 'project', 'Grayy Labs'], prowl: [30, 324, 'project', 'Prowl'], pawse: [186, 330, 'project', 'Pawse'],
};
const edges = [
  ['home', 'writing'], ['home', 'projects'], ['writing', 'strategy'], ['writing', 'design'], ['writing', 'ai'], ['writing', 'building'],
  ['strategy', 'prototyping'], ['ai', 'summarisation'], ['building', 'corner'], ['building', 'decisions'], ['decisions', 'corner'],
  ['summarisation', 'grayy'], ['decisions', 'grayy'], ['projects', 'grayy'], ['projects', 'labs'], ['labs', 'prowl'], ['labs', 'pawse'],
];
const graph = (c, dx, dy, k, label) => {
  const at = (id) => [dx + nodes[id][0] * k, dy + nodes[id][1] * k];
  const fill = { page: 'text-2', tag: 'c-growth', project: 'c-execution', essay: 'accent' };
  const n = (v) => +v.toFixed(1), n2 = (v) => +v.toFixed(2);
  const order = Object.keys(nodes);
  const lines = edges.map(([a, b], i) => {
    const [x1, y1] = at(a), [x2, y2] = at(b);
    return `<path class="ln" pathLength="1" style="animation-delay:${n2(0.15 + i * 0.03)}s" d="M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}" stroke="${c['border-2']}"/>`;
  });
  const dots = order.map((id, i) => {
    const [x, y] = at(id), [, , type, name] = nodes[id];
    const r = { page: 6.5, project: 7, essay: 5.5, tag: 5, upcoming: 5 }[type];
    const dot = type === 'upcoming'
      ? `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${c.bg}" stroke="${c['text-3']}" stroke-width="1.2" stroke-dasharray="2 2"/>`
      : `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${c[fill[type]]}" stroke="${c.bg}" stroke-width="2"/>`;
    const t = name && text('medium', name, x - width('medium', name, label) / 2, y + r + label + 1, label).d;
    return `<g class="nd" style="animation-delay:${n2(0.05 + i * 0.035)}s">${dot}${t ? `<path fill="${c['text-2']}" stroke="${c.bg}" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke" d="${t}"/>` : ''}</g>`;
  });
  return `<g fill="none">${lines.join('')}</g>${dots.join('')}`;
};

/* ---------- The hero ---------- */
const motion = `@media (prefers-reduced-motion:no-preference){`
  + `.mk{animation:mk .6s .5s cubic-bezier(.3,.7,.2,1) backwards}@keyframes mk{from{transform:scaleX(0)}}`
  + `.ln{stroke-dasharray:1;animation:ln .5s ease-out backwards}@keyframes ln{from{stroke-dashoffset:1}}`
  + `.nd{animation:nd .35s ease-out backwards}@keyframes nd{from{opacity:0}}`
  + `.hd{animation:nd .4s .9s ease-out backwards}}.mk{transform-box:fill-box;transform-origin:0 50%}`;
/** The site's highlighter: a flat stroke with slightly uneven edges. */
const marker = (c, x, y, w, size) => {
  const t = y - size * 0.98, b = y + size * 0.36;
  return `<path class="mk" fill="${c.mark}" d="M${x - 4} ${t + 1.5}Q${x + w * 0.4} ${t - 1.5} ${x + w + 4} ${t + 0.5}L${x + w + 5} ${b - 1}Q${x + w * 0.5} ${b + 1.5} ${x - 3} ${b}Z"/>`;
};
const statement = (c, lines, marked, x, y, size, leading) => lines.map((l, i) => {
  const from = l.indexOf(marked), yy = y + i * leading;
  const mark = from < 0 ? '' : marker(c, x + (from ? width('sans', l.slice(0, from), size) : 0), yy, width('sans', marked, size), size);
  return mark + line(c, 'sans', l, x, yy, size, 'text');
}).join('');
const TAGLINE = 'Building, writing and thinking about products.';

save('hero', (c) => svg(846, 384,
  sheet(c, 846, 384)
  + line(c, 'title', 'Saptaborna Roy', 42, 128, 70, 'text', -0.03)
  + line(c, 'sans', TAGLINE, 45, 170, 18.5, 'text-2')
  + statement(c, ['From understanding what people need', 'to figuring out what is actually worth building.'], 'actually worth building.', 45, 262, 17, 29)
  + graph(c, 536, 14, 1, 11.5)
  + `<g class="hd"><g transform="rotate(-2 440 346)">${line(c, 'hand', 'a map of my website', 338, 350, 24, 'hand-red')}</g>`
  + `<path d="M514 340C531 334 542 319 549 300M541.500 304.500L549.500 299L553.500 308" fill="none" stroke="${c['hand-red']}" stroke-width="1.600" stroke-linecap="round" stroke-linejoin="round"/></g>`,
  motion));

save('hero-small', (c) => svg(400, 620,
  sheet(c, 400, 620)
  + line(c, 'title', 'Saptaborna Roy', 27, 80, 49, 'text', -0.03)
  + line(c, 'sans', TAGLINE, 29, 112, 15.5, 'text-2')
  + statement(c, ['From understanding what people need', 'to figuring out what is', 'actually worth building.'], 'actually worth building.', 29, 162, 16, 26)
  + graph(c, 36, 236, 1.05, 12.5)
  + `<g class="hd" transform="rotate(-2 300 560)">${line(c, 'hand', 'a map of my website', 224, 552, 22, 'hand-red')}</g>`,
  motion));

/* ---------- Project cards ---------- */
/** Logos that already spell the project's name, and where the line of their lettering is (0 is the top, 1 the bottom). */
const spelled = { grayy: 0.693, labs: 0.796 };
/** A project's logo from the website, `h` tall and standing on `y`. Not every project has one. */
const mark = (c, slug, x, y, h) => {
  const file = path.join(site, 'src/assets/marks', `${slug}.svg`);
  if (!fs.existsSync(file)) return { body: '', width: 0 };
  const [, box, body] = fs.readFileSync(file, 'utf8').match(/viewBox="([^"]+)">(.*)<\/svg>/s);
  const [bx, by, bw, bh] = box.split(' ').map(Number), k = h / bh;
  return { body: `<g color="${c.text}" transform="translate(${x} ${y - h}) scale(${k.toFixed(5)}) translate(${-bx} ${-by})">${body}</g>`, width: bw * k + 11 };
};
const about = {
  grayy: 'An AI-native reading platform that makes complex subjects easier to explore and understand.',
  labs: 'Open source tools for people building with AI. Prowl and Pawse both began inside Grayy.',
  prowl: 'A product manager for your coding agent. It asks first whether something is worth building.',
  pawse: 'A guard for AI chats. It pauses the bot and shows real help when somebody may be in danger.',
};
const tone = { Beta: 'info', Live: 'ok', Experimental: 'plum', Prototype: 'plum' };
for (const p of projects) {
  if (!about[p.slug]) throw new Error(`Write a line for ${p.name} in tools/pictures.mjs`);
  save(p.slug, (c) => {
    const W = 420, H = 172, x = 26;
    const full = spelled[p.slug], logo = full ? mark(c, p.slug, x, 53 + 33 * (1 - full), 33) : mark(c, p.slug, x, 57, 28);
    const pillX = x + logo.width + (full ? 3 : width('name', p.name, 30) + 14), label = width('mono', p.status, 11.5);
    const link = p.url.replace(/^https:\/\/(github\.com\/)?/, ''), linkW = width('sans', link, 14.5);
    return svg(W, H,
      sheet(c, W, H)
      + logo.body
      + (full ? '' : line(c, 'name', p.name, x + logo.width, 53, 30, 'text'))
      + `<rect x="${pillX.toFixed(1)}" y="32" width="${(label + 16).toFixed(1)}" height="23" rx="5" fill="${c[`${tone[p.status]}-soft`]}"/>`
      + line(c, 'mono', p.status, pillX + 8, 47.5, 11.5, tone[p.status])
      + wrap('sans', about[p.slug], 15, W - 2 * x).map((l, i) => line(c, 'sans', l, x, 86 + i * 23, 15, 'text-2')).join('')
      + line(c, 'sans', link, x, 147, 14.5, 'accent')
      + `<path transform="translate(${(x + linkW + 7).toFixed(1)} 137)" d="M0 9L9 0M2 0H9V7" fill="none" stroke="${c.accent}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`);
  });
}

/* ---------- Headings and the handwritten link ---------- */
for (const h of ['Projects', 'Writing']) save(h.toLowerCase(), (c) => svg(Math.ceil(width('name', h, 30)) + 4, 40, line(c, 'name', h, 1, 29, 30, 'text')));

save('spec', (c) => {
  const string = 'What does everything on my website do?', w = width('hand', string, 27);
  let wave = `M4 38`;
  for (let i = 0; i < Math.floor(w / 6); i++) wave += `q1.500 ${i % 2 ? 2.4 : -2.4} 3 0t3 0`;
  return svg(Math.ceil(w) + 12, 56, `<g transform="rotate(-1.2 ${(w / 2).toFixed(0)} 28)">${line(c, 'hand', string, 4, 31, 27, 'hand-red')}<path d="${wave}" fill="none" stroke="${c['hand-red']}" stroke-width="1"/></g>`);
});
