// Draws a night (and dawn) city from the last year of GitHub contributions.
// One tower per week: taller and brighter when more got built that week.
// No dependencies. Usage: node scripts/skyline.mjs [--html=saved-contributions.html]

import { mkdir, readFile, writeFile } from 'node:fs/promises';

const USER = process.env.SKYLINE_USER || 'anujk22';
const OUT = 'assets';
const NAME = 'anuj kakumanu';

// Weeks that get a small lit sign on the roof: hackathon placements.
// Shown only while the week is inside the one-year window. Dates marked ~ are estimates.
const EVENTS = [
  { date: '2025-10-11', note: 'triage flow, rutgers health hackathon 2025, 1st' },
  { date: '2026-03-07', note: "~ where's waldo, createru designathon 2026, 2nd" },
  { date: '2026-04-04', note: 'ripple, mtc hackathon 2026, 1st' },
  { date: '2026-07-20', note: '~ reverie, qwen cloud global ai hackathon, top 10' },
  { date: '2026-09-19', note: '~ yonder, the new york city hackathon 2026, 2nd' },
  { date: '2026-10-10', note: '~ rounds, rutgers health hack 2026, 2nd' },
];

const W = 1200, H = 340, STREET = 296;

// ---------- data ----------

async function loadCalendar() {
  const arg = process.argv.find((a) => a.startsWith('--html='));
  let html;
  if (arg) html = await readFile(arg.slice(7), 'utf8');
  else {
    const res = await fetch(`https://github.com/users/${USER}/contributions`, {
      headers: { 'user-agent': 'skyline-readme-generator' },
    });
    if (!res.ok) throw new Error(`contributions page returned ${res.status}`);
    html = await res.text();
  }
  const tips = new Map();
  for (const m of html.matchAll(/<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)) tips.set(m[1], m[2].trim());
  const days = [];
  for (const m of html.matchAll(/<td\b[^>]*>/g)) {
    const tag = m[0];
    const date = /data-date="([\d-]+)"/.exec(tag)?.[1];
    if (!date) continue;
    const id = /\bid="([^"]+)"/.exec(tag)?.[1];
    const level = Number(/data-level="(\d)"/.exec(tag)?.[1] ?? 0);
    const tip = tips.get(id) ?? '';
    const n = /^([\d,]+) contributions?/.exec(tip);
    days.push({ date, count: n ? Number(n[1].replace(/,/g, '')) : /^No contributions/.test(tip) ? 0 : level });
  }
  if (days.length < 300) throw new Error(`only parsed ${days.length} days, page layout may have changed`);
  days.sort((a, b) => (a.date < b.date ? -1 : 1));
  const flat = html.replace(/\s+/g, ' ');
  const total = /([\d,]+) contributions? in the last year/.exec(flat)?.[1]
    ?? days.reduce((s, d) => s + d.count, 0).toLocaleString('en-US');
  return { days, total };
}

function toWeeks(days) {
  const weeks = new Map();
  for (const d of days) {
    const t = new Date(d.date + 'T00:00:00Z');
    const start = new Date(t.getTime() - t.getUTCDay() * 864e5).toISOString().slice(0, 10);
    if (!weeks.has(start)) weeks.set(start, { start, end: start, count: 0 });
    const w = weeks.get(start);
    w.count += d.count;
    w.end = d.date;
  }
  return [...weeks.values()];
}

// ---------- helpers ----------

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
function rng(seed) {
  let a = typeof seed === 'string' ? hash(seed) : seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f = (n) => Math.round(n * 10) / 10;
const rect = (x, y, w, h) => `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}z`;

// 5-wide lowercase dot font, rows 0-8 (baseline at row 6, descender below).
const GLYPHS = {
  a: ['', '', '.###.', '....#', '.####', '#...#', '.####'],
  n: ['', '', '#.##.', '##..#', '#...#', '#...#', '#...#'],
  u: ['', '', '#...#', '#...#', '#...#', '#..##', '.##.#'],
  j: ['...#.', '', '..##.', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  k: ['#....', '#....', '#..#.', '#.#..', '##...', '#.#..', '#..#.'],
  m: ['', '', '##.#.', '#.#.#', '#.#.#', '#.#.#', '#.#.#'],
  ' ': ['', '', '', '', '', '', ''],
};

function moonPhase(date) {
  const known = Date.UTC(2000, 0, 6, 18, 14);
  const days = (date.getTime() - known) / 864e5;
  const p = (days / 29.530588853) % 1;
  return p < 0 ? p + 1 : p;
}
function moonPath(cx, cy, r, p) {
  const rx = f(r * Math.abs(Math.cos(2 * Math.PI * p)));
  const waxing = p < 0.5;
  const outer = waxing ? 1 : 0;
  const crescent = p < 0.25 || p > 0.75;
  const term = waxing ? (crescent ? 0 : 1) : (crescent ? 1 : 0);
  return `M${cx} ${cy - r}A${r} ${r} 0 0 ${outer} ${cx} ${cy + r}A${rx} ${r} 0 0 ${term} ${cx} ${cy - r}z`;
}

// ---------- palettes ----------

const THEMES = {
  dark: {
    sky: ['#02040a', '#060b1c', '#101a3d'],
    haze: '#2a3a7a', hazeOpacity: 0.35,
    stars: true,
    far: '#0d1531', farWindow: '#3a4f8f',
    front: ['#060a17', '#070c1b', '#080e20'], rim: '#2b3d78',
    cool: '#9db8ff', warm: '#ffcf8f', litScale: 1,
    name: '#dfe8ff', nameDim: '#6d82bd',
    moon: '#e9efff', moonShadow: '#141c3a', moonHalo: '#7d97ff',
    street: ['#070b18', '#02030a'], reflect: 0.38,
    rain: '#a9bcff', rainOpacity: [0.05, 0.2],
    legend: '#3c4d80', sign: '#ffb067', beacon: '#ff5d7a',
  },
  light: {
    sky: ['#d9e0f0', '#ebe9f2', '#f8e4da'],
    haze: '#f6d3c4', hazeOpacity: 0.8,
    stars: false,
    far: '#c6cde2', farWindow: '#e4e8f3',
    front: ['#232c4b', '#262f50', '#29335a'], rim: '#56679b',
    cool: '#c9d6f7', warm: '#f3c98d', litScale: 0.55,
    name: '#1b2440', nameDim: '#6a7699',
    moon: '#ffffff', moonShadow: '#e2e6f1', moonHalo: '#ffffff',
    street: ['#d3d7e6', '#e6e8f1'], reflect: 0.22,
    rain: '#56648c', rainOpacity: [0.05, 0.14],
    legend: '#6a7699', sign: '#e8893a', beacon: '#e0435f',
  },
};

// ---------- drawing ----------

function draw(theme, weeks, total, now) {
  const T = THEMES[theme];
  const out = [];
  const max = Math.max(1, ...weeks.map((w) => w.count));
  const peak = weeks.reduce((a, b) => (b.count > a.count ? b : a), weeks[0]);
  const slot = W / weeks.length;

  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t d">`);
  out.push(`<title id="t">${NAME}</title>`);
  out.push(`<desc id="d">A city at ${theme === 'dark' ? 'night' : 'dawn'}. Each of the ${weeks.length} towers is one week of GitHub contributions over the last year (${total} in total); busier weeks are taller and have more lit windows.</desc>`);
  out.push(`<style>
@keyframes tw{0%,100%{opacity:1}50%{opacity:.25}}
@keyframes fl{0%,100%{opacity:1}45%{opacity:1}50%{opacity:.15}55%{opacity:1}}
@keyframes bl{0%,80%,100%{opacity:.15}86%,94%{opacity:1}}
@keyframes rn{from{transform:translate(0,0)}to{transform:translate(-70px,${H + 40}px)}}
@keyframes tr{0%{transform:translateX(-160px)}45%,100%{transform:translateX(${W + 20}px)}}
@keyframes sg{0%,100%{opacity:.85}50%{opacity:1}}
.tw{animation:tw 5s ease-in-out infinite}
.fl{animation:fl 9s steps(1) infinite}
.bl{animation:bl 2.4s linear infinite}
.rn{animation:rn 1.4s linear infinite}
.sg{animation:sg 4s ease-in-out infinite}
.tr{animation:tr 26s linear infinite;animation-delay:-3s}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>`);
  out.push(`<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.sky[0]}"/><stop offset=".55" stop-color="${T.sky[1]}"/><stop offset="1" stop-color="${T.sky[2]}"/></linearGradient>
<linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.haze}" stop-opacity="0"/><stop offset="1" stop-color="${T.haze}" stop-opacity="${T.hazeOpacity}"/></linearGradient>
<radialGradient id="halo"><stop offset="0" stop-color="${T.moonHalo}" stop-opacity=".22"/><stop offset="1" stop-color="${T.moonHalo}" stop-opacity="0"/></radialGradient>
<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<mask id="rm" maskUnits="userSpaceOnUse" x="0" y="${STREET}" width="${W}" height="${H - STREET}"><rect x="0" y="${STREET}" width="${W}" height="${H - STREET}" fill="url(#fade)"/></mask>
<clipPath id="card"><rect width="${W}" height="${H}" rx="14"/></clipPath>
<linearGradient id="street" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.street[0]}"/><stop offset="1" stop-color="${T.street[1]}"/></linearGradient>
<filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>`);
  out.push(`<g clip-path="url(#card)">`);
  out.push(`<rect width="${W}" height="${H}" fill="url(#sky)"/>`);

  // stars
  if (T.stars) {
    const r = rng('stars');
    let still = '', twinkle = '';
    for (let i = 0; i < 110; i++) {
      const x = f(r() * W), y = f(r() * 200), rad = f(0.3 + r() * 0.9), o = f(0.15 + r() * 0.55);
      const c = `<circle cx="${x}" cy="${y}" r="${rad}" fill="#c8d6ff" opacity="${o}"`;
      if (r() < 0.18) twinkle += `${c} class="tw" style="animation-delay:-${f(r() * 5)}s"/>`;
      else still += `${c}/>`;
    }
    out.push(`<g>${still}${twinkle}</g>`);
  }

  // moon, in tonight's phase
  const p = moonPhase(now);
  const mx = 1098, my = 74, mr = 17;
  out.push(`<circle cx="${mx}" cy="${my}" r="95" fill="url(#halo)"/>`);
  out.push(`<circle cx="${mx}" cy="${my}" r="${mr}" fill="${T.moonShadow}" opacity=".7"/>`);
  out.push(`<path d="${moonPath(mx, my, mr, p)}" fill="${T.moon}" opacity=".92"/>`);

  // name, set in dots like a lit sign
  {
    const step = 7.2, dot = 2.05, x0 = 62, y0 = 52;
    let x = x0, solid = '';
    for (const ch of NAME) {
      const g = GLYPHS[ch];
      g.forEach((row, ry) => [...row].forEach((c, rx) => {
        if (c !== '#') return;
        const cx = f(x + rx * step), cy = f(y0 + ry * step);
        solid += `<circle cx="${cx}" cy="${cy}" r="${dot}"/>`;
      }));
      x += (ch === ' ' ? 3 : 6) * step;
    }
    out.push(`<g fill="${T.name}"${theme === 'dark' ? ' filter="url(#glow)"' : ''}>${solid}</g>`);
  }

  // horizon haze
  out.push(`<rect y="150" width="${W}" height="${STREET - 150}" fill="url(#haze)"/>`);

  // far skyline: procedural, no data, gives depth
  {
    const r = rng('far');
    let d = '', win = '';
    for (let x = -10; x < W; ) {
      const w = 18 + r() * 34, h = 30 + r() * 95;
      d += rect(x, STREET - h, w, h);
      for (let wy = STREET - h + 6; wy < STREET - 6; wy += 9)
        for (let wx = x + 4; wx < x + w - 4; wx += 7) if (r() < 0.05) win += rect(wx, wy, 2, 3);
      x += w + r() * 4;
    }
    out.push(`<path d="${d}" fill="${T.far}"/><path d="${win}" fill="${T.farWindow}" opacity=".6"/>`);
  }

  // towers, one per week
  const city = [];
  let bodies = '', rims = '', cool = '', warm = '', flick = '', extras = '';
  weeks.forEach((wk, i) => {
    const r = rng(wk.start);
    const t = wk.count / max;
    const gap = 2 + r() * 3;
    const bw = slot - gap;
    const x = i * slot + gap / 2;
    const h = wk.count === 0 ? 10 + r() * 16 : 34 + Math.sqrt(t) * 178 + r() * 10;
    const top = STREET - h;
    const shape = r();
    let roof = top, roofL = x, roofR = x + bw;
    const fill = T.front[Math.floor(r() * T.front.length)];
    let body = rect(x, top, bw, h);
    if (h > 70 && shape < 0.35) {
      const inset = bw * (0.18 + r() * 0.12), sh = 8 + r() * 18;
      body += rect(x + inset, top - sh, bw - inset * 2, sh);
      roof = top - sh; roofL = x + inset; roofR = x + bw - inset;
    } else if (h > 50 && shape < 0.6) {
      const tw = bw * 0.35, th = 5 + r() * 5;
      body += rect(x + bw * (0.15 + r() * 0.4), top - th, tw, th);
    }
    bodies += `<path d="${body}" fill="${fill}"/>`;
    rims += rect(x + bw - 1, top, 1, h);

    // windows
    const lit = wk.count === 0 ? 0 : Math.min(0.78, 0.1 + 0.62 * Math.sqrt(t)) * T.litScale;
    const cols = Math.max(1, Math.floor((bw - 4) / 5));
    const ox = x + (bw - (cols * 5 - 2)) / 2;
    for (let wy = top + 6; wy < STREET - 5; wy += 7) {
      for (let c = 0; c < cols; c++) {
        if (r() >= lit) continue;
        const wx = ox + c * 5;
        const roll = r();
        if (roll < 0.03) flick += `<rect x="${f(wx)}" y="${f(wy)}" width="3" height="3.5" fill="${T.cool}" class="fl" style="animation-delay:-${f(r() * 9)}s"/>`;
        else if (roll < 0.2) warm += rect(wx, wy, 3, 3.5);
        else cool += rect(wx, wy, 3, 3.5);
      }
    }

    // the busiest week gets an antenna and an aircraft light
    const hasSign = wk.count > 0 && EVENTS.some((e) => e.date >= wk.start && e.date <= wk.end);
    const hasMast = wk === peak && wk.count > 0;
    const rw = roofR - roofL;
    if (hasMast) {
      const ax = f(hasSign ? roofR - 2 : roofL + rw / 2);
      extras += `<rect x="${ax - 0.6}" y="${f(roof - 26)}" width="1.2" height="26" fill="${T.rim}"/>`;
      extras += `<circle cx="${ax}" cy="${f(roof - 27)}" r="2" fill="${T.beacon}" class="bl"/>`;
    }
    // hackathon weeks get a small sign on the roof
    if (hasSign) {
      const cx = hasMast ? roofL + Math.min(7, rw / 2 - 1) : roofL + rw / 2;
      const sw = hasMast ? Math.min(12, rw - 4) : 14, sy = roof - 11;
      extras += `<rect x="${f(cx - 0.5)}" y="${f(sy + 6)}" width="1" height="5" fill="${T.rim}"/>`;
      extras += `<g class="sg" filter="url(#glow)"><rect x="${f(cx - sw / 2)}" y="${f(sy)}" width="${f(sw)}" height="6" rx="1" fill="${T.sign}"/></g>`;
    }
  });
  city.push(bodies);
  city.push(`<path d="${rims}" fill="${T.rim}" opacity=".55"/>`);
  city.push(`<g filter="url(#glow)"><path d="${cool}" fill="${T.cool}" opacity=".85"/><path d="${warm}" fill="${T.warm}" opacity=".9"/></g>`);
  city.push(flick, extras);
  {
    const ty = STREET - 16, cars = 4, cw = 34;
    let train = '', lights = '';
    for (let c = 0; c < cars; c++) {
      train += rect(c * (cw + 2), ty - 7, cw, 7);
      for (let k = 0; k < 6; k++) lights += rect(c * (cw + 2) + 3 + k * 5.2, ty - 5, 3, 2.4);
    }
    city.push(`<path d="M0 ${ty}h${W}" stroke="${T.rim}" stroke-width="1" opacity=".5"/>`);
    city.push(`<g class="tr"><path d="${train}" fill="${T.front[0]}"/><path d="${lights}" fill="${T.warm}" opacity=".95"/><circle cx="${cars * (cw + 2)}" cy="${ty - 4}" r="1.6" fill="#fff"/></g>`);
  }
  out.push(`<g id="city">${city.join('')}</g>`);

  // wet street with a soft reflection of the city
  out.push(`<rect y="${STREET}" width="${W}" height="${H - STREET}" fill="url(#street)"/>`);
  out.push(`<g mask="url(#rm)" opacity="${T.reflect}"><use href="#city" transform="matrix(1 0 0 -0.55 0 ${f(STREET * 1.55)})"/></g>`);

  // rain
  {
    const r = rng('rain');
    let drops = '';
    for (let i = 0; i < 90; i++) {
      const x = f(r() * (W + 120)), y = f(-40 - r() * 20), len = 10 + r() * 14;
      const o = f(T.rainOpacity[0] + r() * (T.rainOpacity[1] - T.rainOpacity[0]));
      drops += `<line x1="${x}" y1="${y}" x2="${f(x - len * 0.2)}" y2="${f(y + len)}" opacity="${o}" class="rn" style="animation-duration:${f(1 + r() * 0.9)}s;animation-delay:-${f(r() * 2)}s"/>`;
    }
    out.push(`<g stroke="${T.rain}" stroke-width=".7" stroke-linecap="round">${drops}</g>`);
  }

  out.push(`<text x="${W - 24}" y="${H - 14}" text-anchor="end" fill="${T.legend}" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="14" letter-spacing=".5">one tower per week · ${total} contributions in the last year</text>`);
  out.push('</g></svg>');
  return out.join('\n');
}

const { days, total } = await loadCalendar();
const weeks = toWeeks(days);
const now = new Date(days.at(-1).date + 'T04:00:00Z');
await mkdir(OUT, { recursive: true });
for (const theme of Object.keys(THEMES)) {
  const svg = draw(theme, weeks, total, now);
  await writeFile(`${OUT}/skyline-${theme}.svg`, svg);
  console.log(`${OUT}/skyline-${theme}.svg  ${(svg.length / 1024).toFixed(1)} KB`);
}
