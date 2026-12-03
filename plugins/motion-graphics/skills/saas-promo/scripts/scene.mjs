// saas-promo scene: a ~10.8 s kinetic SaaS / startup promo, every frame drawn on one 1920x1080 canvas in headless Chrome.
//
//   0.00  scene 1  glyph flashes + neon shapes (purple / lime) on a dim dot-matrix glyph field
//   0.50  scene 2  the typed word with a cursor; a 3D swirl of cards (halftone first, then the real picture) orbits it
//   3.30  scene 3  painted meadow; cards slide in and build a bento wall; words type inside three cards; zoom into the last
//   6.45  scene 4  dark dot-wave field, a glowing gradient orb, the headline word by word, the subline wipes in
//   8.45  scene 5  glitch into the hero: long-exposure flower on a blue→orange sky, flying symbols, "From …" then "To …"
//
// Long mode (promo.json "chapters"): the same four scene types repeat as beats of 1.5 bars (finale 2 bars):
//   open → wall → orb (intro), then per chapter [open] → wall → orb, then the finale. With "music", the first cut
//   lands on the song's drop and every cut on its bar grid (assets.py measures bpm and drop: manifest "music").
// Each beat carries its own timings (T), texts (TX), colours (COL) and built pieces (L); use(beat) swaps them in.
// window.render(t) draws time t (s); window.DUR is the length; window.CUES / window.SECTIONS feed audio.py
// (render.mjs --cues writes them to build/cues.json); window.PREVIEW_TIMES are the stills for --preview.
// Inputs: /proj/promo.json and /proj/assets/manifest.json.
const W = 1920, H = 1080;
let X, CFG, MAN, TX, COL, T, FONT, DUR = 0, WALLBG = 'meadow', CH = {}, CLIPS = {};
let BEATS = [];
const L = {};
const CUES = [];
let BUF, BUF2, HALF;

/* ------------------------------------------------------------------ helpers */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lin = (t, a, b) => clamp((t - a) / (b - a));
const mix = (a, b, p) => a + (b - a) * p;
const eo3 = x => 1 - (1 - x) ** 3;
const eio3 = x => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const eoX = x => (x >= 1 ? 1 : 1 - 2 ** (-10 * x));
const eoBack = x => { const c = 1.5; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2; };
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (i, j = 0) => { let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function surf(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return { c, g: c.getContext('2d', { willReadFrequently: false }) }; }
function reset(g) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
  g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetX = 0; g.shadowOffsetY = 0;
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
}
function clear(s) { reset(s.g); s.g.clearRect(0, 0, s.c.width, s.c.height); }
const font = (wt, px) => `${wt} ${Math.max(1, Math.round(px))}px ${FONT}`;
const SEG = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const graphemes = s => [...SEG.segment(String(s))].map(x => x.segment);
const splitWords = s => String(s).split(/\s+/).filter(Boolean);
const iw = img => img.naturalWidth || img.width, ih = img => img.naturalHeight || img.height;
function drawCover(g, img, x, y, w, h, fy = 0.35) {
  const s = Math.max(w / iw(img), h / ih(img)), sw = w / s, sh = h / s;
  g.drawImage(img, (iw(img) - sw) / 2, (ih(img) - sh) * fy, sw, sh, x, y, w, h);
}
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('cannot load ' + src)); i.src = src; }); }
// draw `src` (a full frame) blurred via a half-size buffer, so big blurs stay cheap
function soft(g, src, px, alpha = 1, extra = '') {
  reset(g); g.globalAlpha = alpha;
  if (px < 0.4 && !extra) { g.drawImage(src, 0, 0); g.globalAlpha = 1; return; }
  const h = HALF.g, pad = Math.min(60, px * 0.8);
  reset(h); h.clearRect(0, 0, W / 2, H / 2);
  h.filter = `${px >= 0.4 ? `blur(${(px / 2).toFixed(2)}px)` : ''} ${extra}`.trim();
  h.drawImage(src, -pad / 2, -pad / 2, W / 2 + pad, H / 2 + pad);
  h.filter = 'none';
  g.drawImage(HALF.c, 0, 0, W, H); g.globalAlpha = 1;
}
// type `str` one grapheme at a time from t0 (step s each), with a blinking cursor bar after the last letter
function typeText(g, str, t0, step, t, x, y, px, cursor) {
  const gs = graphemes(str), k = t < t0 ? 0 : Math.min(gs.length, Math.floor((t - t0) / step) + 1);
  const s = gs.slice(0, k).join('');
  if (s) g.fillText(s, x, y);
  const done = t > t0 + gs.length * step + 0.08;
  if (t >= t0 - 0.05 && (!done || (t * 2.4) % 1 < 0.62)) {
    const cw = s ? g.measureText(s).width : 0, keep = g.fillStyle;
    g.shadowColor = 'transparent'; g.fillStyle = cursor;
    g.fillRect(x + cw + px * 0.07, y - px * 0.8, Math.max(3, px * 0.075), px * 0.96);
    g.fillStyle = keep;
  }
}
function hexA(c, a) { const n = parseInt(String(c).replace('#', '').padEnd(6, '0').slice(0, 6), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function fitPx(text, wt, px, maxW) { X.font = font(wt, px); const w = X.measureText(text).width; return w > maxW ? px * maxW / w : px; }

/* ------------------------------------------------------------------ defaults */
const DEF_TEXT = {
  typed: 'SaaS.',
  glyphs: '#<@!?*',
  bento: ['Build', 'Ask an AI agent', 'a prototype'],
  headline: 'Make Your Product Impossible to Ignore',
  sub: 'Launch videos that explain your product, earn trust and turn visitors into users',
  from: 'From a rough idea',
  to: 'To a Launch Film',
  labels: ['Ask anything…', 'Approvals', 'Dashboard', 'Launch', 'Analytics', 'Forms'],
  url: '',
};
// Themes re-skin every scene: stage background, ink (text) colours, glass surfaces, shadows, browser chrome, tooltips.
// promo.json "theme": "dark" (default), "light" (editorial off-white) or "neon" (synthwave grid). Its colours are defaults
// that promo.json "colors" overrides.
const THEMES = {
  dark: { name: 'dark', bg: '#060608', ink: '255,255,255', ink2: '#b8bcc9', ink3: '#8f94a3', dots: '190,196,210', dotA: 1,
    surfRGB: '255,255,255', surfBase: 0, line: 'rgba(255,255,255,0.16)', shadow: 0.55, veil: '6,6,9', glowOp: 'lighter', col: {} },
  light: { name: 'light', light: true, bg: '#f3f1ec', ink: '22,24,32', ink2: '#4c5163', ink3: '#7d8294', dots: '70,74,92', dotA: 0.5,
    surfRGB: '255,255,255', surfBase: 0.78, line: 'rgba(22,24,32,0.11)', shadow: 0.16, veil: '243,241,236', glowOp: 'source-over',
    col: { accent: '#4f46e5', orb: ['#818cf8', '#f472b6', '#d946ef', '#fbbf24'], neon: ['#6366f1', '#f472b6'], sky: ['#c7d2fe', '#e9d5ff', '#fed7aa', '#fdba74'], symbols: ['#6366f1', '#ec4899'] } },
  terminal: { name: 'terminal', art: 'crt', bg: '#020a05', ink: '215,255,228', ink2: '#86dcab', ink3: '#4fa673', dots: '51,255,136', dotA: 0.35,
    surfRGB: '8,34,18', surfBase: 0.6, line: 'rgba(51,255,136,0.38)', shadow: 0.6, veil: '2,10,5', glowOp: 'lighter', gridTint: '#33ff88',
    font: 'Menlo, Monaco, "Courier New", monospace',
    col: { accent: '#33ff88', orb: ['#33ff88', '#00e0ff', '#b6ff3b', '#00ff9d'], neon: ['#33ff88', '#ffd23f'], sky: ['#010a04', '#04301a', '#0b5c32', '#17944f'], symbols: ['#33ff88', '#ffd23f'] } },
  aurora: { name: 'aurora', art: 'aurora', bg: '#030a18', ink: '255,255,255', ink2: '#bdd1e7', ink3: '#8aa3bf', dots: '150,200,255', dotA: 0.35,
    surfRGB: '18,36,66', surfBase: 0.42, line: 'rgba(120,220,255,0.3)', shadow: 0.55, veil: '3,10,24', glowOp: 'lighter',
    col: { accent: '#2dd4bf', orb: ['#2dd4bf', '#60a5fa', '#a78bfa', '#34d399'], neon: ['#2dd4bf', '#a78bfa'], sky: ['#020617', '#0c2a4a', '#1d6f7a', '#7dd3c0'], symbols: ['#2dd4bf', '#a78bfa'] } },
  paper: { name: 'paper', light: true, art: 'paper', hard: true, bg: '#f1e9d6', ink: '27,26,23', ink2: '#4a453b', ink3: '#7a7264', dots: '60,50,40', dotA: 0.5,
    surfRGB: '255,252,244', surfBase: 0.82, line: 'rgba(27,26,23,0.85)', shadow: 0.9, veil: '241,233,214', glowOp: 'source-over', gridTint: '#3a342a',
    font: 'Georgia, "Times New Roman", serif',
    col: { accent: '#e4572e', orb: ['#e4572e', '#2e5aac', '#f2b134', '#3a9a7a'], neon: ['#e4572e', '#2e5aac'], sky: ['#f6d7b0', '#f1b58c', '#e98a6a', '#d4604d'], symbols: ['#e4572e', '#2e5aac'] } },
  neon: { name: 'neon', art: 'synth', synth: true, bg: '#07020f', ink: '255,255,255', ink2: '#d8c8f4', ink3: '#a993d2', dots: '210,160,255', dotA: 0.45,
    surfRGB: '34,10,62', surfBase: 0.5, line: 'rgba(255,61,242,0.38)', shadow: 0.6, veil: '7,2,15', glowOp: 'lighter',
    col: { accent: '#ff3df2', orb: ['#ff3df2', '#7c3aed', '#22d3ee', '#f472b6'], neon: ['#ff3df2', '#22d3ee'], sky: ['#0b0326', '#3b0a5e', '#c2185b', '#ff8a3d'], symbols: ['#ff3df2', '#22d3ee'] } },
};
THEMES.light.gridTint = '#2a2d38';
let TH = THEMES.dark;
const ink = (a = 1) => `rgba(${TH.ink},${a})`;
const surfA = a => `rgba(${TH.surfRGB},${Math.min(1, TH.surfBase + a).toFixed(3)})`;
const veil = a => `rgba(${TH.veil},${(+a).toFixed(3)})`;
const DEF_COL = {
  neon: ['#b62bff', '#c8ff1f'],
  orb: ['#16e0c4', '#c4f53b', '#a54dff', '#6b3cff'],
  sky: ['#0d5fc8', '#3f8fe0', '#e9a96a', '#f2861e'],
  symbols: ['#ff6a00', '#2f8bff'],
  accent: '#4f7cff',
};

/* ------------------------------------------------------------------ timeline + sound cues */
function plan() {
  const tg = graphemes(TX.typed), hw = splitWords(TX.headline);
  const step = (s, total, max) => Math.min(max, total / Math.max(1, graphemes(s).length));
  T = {
    glyphEnd: 0.46, type: 0.5, typeStep: Math.min(0.12, 0.5 / Math.max(1, tg.length)),
    cloud: 0.3, cloudOut: 2.85, cut1: 3.3, stack: 3.32, grid: 3.58,
    w0: 4.3, w0Step: step(TX.bento[0], 0.5, 0.09), w1: 4.62, w1Step: step(TX.bento[1], 0.7, 0.07),
    swapA: 5.0, swapB: 5.32, w2: 5.48, w2Step: step(TX.bento[2], 0.42, 0.065), zoom: 5.98, cut2: 6.45,
    orb: 6.38, words: 6.72, wordStep: Math.min(0.14, 0.7 / Math.max(1, hw.length - 1)),
  };
  T.sub = T.words + (hw.length - 1) * T.wordStep + 0.2;
  T.out4 = Math.max(8.2, T.sub + 0.85); T.cut3 = T.out4 + 0.3;
  T.from = T.cut3 + 0.33; T.fromOut = T.cut3 + 0.85; T.to = T.cut3 + 1.05; T.end = T.cut3 + 2.35 + (TX.url && !CFG.ending ? 0.45 : 0) + (CFG.ending ? 2.6 : 0);
}
const cue = (t, k, db, al = 'start', extra = {}) => CUES.push({ t: +t.toFixed(3), k, db, al, ...extra });
function cuesFor(B, next) {   // the sound cues of one beat (globals already swapped in with use(B))
  const v0 = B.i * 11;
  if (B.type === 'open') {
    for (let i = 0; B.t0 + 0.02 + i * 0.08 < T.glyphEnd; i++) cue(B.t0 + 0.02 + i * 0.08, 'glyph', -17, 'start', { v: i });
    L.neon.forEach((e, i) => { if (i % 3 === 0) cue(e.t0, 'blip', -31, 'start', { v: i + v0 }); });
    graphemes(TX.typed).forEach((_, i) => cue(T.type + i * T.typeStep, 'key', -14, 'start', { v: i + v0 }));
    cue(T.cloud + 0.32, 'whoosh', -21, 'peak', { v: B.i });
    if (B.first) cue(T.cut1 - 0.03, 'riser', -19, 'peak', { pre: 2.3 });
    cue(T.cut1 - 0.04, 'deepwhoosh', -17, 'peak', { v: B.i });
    cue(T.cut1, B.first ? 'impact' : 'hit', B.first ? -11 : -19, 'peak', { v: B.i });
  } else if (B.type === 'wall') {
    [0, 1, 2].forEach(i => cue(T.stack + 0.06 + i * 0.08, 'swish', -25, 'peak', { v: i + v0 }));
    L.slots.filter(sl => !sl.stack).forEach(sl => { if (sl.order % 2 === 0) cue(T.grid + sl.order * 0.04 + 0.12, 'tick', -29, 'start', { v: sl.order }); });
    [[TX.bento[0], T.w0, T.w0Step], [TX.bento[1], T.w1, T.w1Step], [TX.bento[2], T.w2, T.w2Step]].forEach(([str, t0, st], j) =>
      graphemes(str).forEach((_, i) => { if (st > 0.05 || i % 2 === 0) cue(t0 + i * st, 'key', -23, 'start', { v: i + j * 7 + v0 }); }));
    if (L.slots.some(sl => sl.swapAt)) { cue(T.swapA + 0.1, 'swish', -24, 'peak', { v: 3 + v0 }); cue(T.swapB + 0.1, 'swish', -24, 'peak', { v: 4 + v0 }); }
    cue(T.cut2 - 0.02, 'reverse', -17, 'peak', { pre: 0.9, v: B.i });
    cue(T.cut2, 'deepwhoosh', -18, 'peak', { v: B.i + 1 }); cue(T.cut2 + 0.03, 'boom', -15, 'peak', { v: B.i });
  } else if (B.type === 'orb') {
    splitWords(TX.headline).forEach((_, i) => cue(T.words + i * T.wordStep, 'tick', -27, 'start', { v: i + v0 }));
    cue(T.sub, 'sparkle', -26, 'start', { v: B.i });
    if (next && next.type !== 'finale') cue(T.cut3 - 0.02, 'reverse', -20, 'peak', { pre: 0.6, v: B.i + 1 });
  } else if (SHOW.includes(B.type)) {
    cue(at(0.05), 'whoosh', -20, 'peak', { v: B.i });
    if (CH.kind || CH.eyebrow) cue(at(0.3), 'key', -26, 'start', { v: v0 + 1 });
    splitWords(CH.title || '').forEach((_, i) => cue(at(0.5 + i * 0.12), 'tick', -27, 'start', { v: v0 + i }));
    (CH.stack || []).forEach((_, j) => cue(at(B.type === 'terminal' ? 2.6 : 1.45) + j * 0.09, 'pop', -28, 'start', { v: j }));
    if (B.type === 'browser') {
      const n = graphemes(CH.url || '').length, st = Math.min(0.045, 0.7 / Math.max(1, n));
      for (let i = 0; i < n; i += 2) cue(at(0.45) + i * st, 'key', -24, 'start', { v: i + v0 });
      if (L.show.shots[1]) cue(at(1.65), 'swish', -24, 'peak', { v: B.i });
    }
    if (B.type === 'phone') L.show.shots.slice(0, 3).forEach((_, i) => cue(at(0.35 + i * 0.2), 'swish', -23, 'peak', { v: i + B.i }));
    if (B.type === 'quote') {
      const n = splitWords(CH.quote || '').length, step = Math.min(0.16, 2.1 / Math.max(1, n));
      cue(at(0.05), 'boom', -20, 'peak', { v: B.i });
      for (let i = 0; i < n; i++) cue(at(0.35) + i * step, 'tick', -26, 'start', { v: i + v0 });
    }
    if (B.type === 'services') (CH.items || []).slice(0, 4).forEach((_, i) => { cue(at(0.7 + i * 0.16), 'swish', -23, 'peak', { v: i + v0 }); cue(at(0.75 + i * 0.16), 'pop', -25, 'start', { v: i }); });
    if (B.type === 'skills') { let k = 0; (CH.groups || []).forEach(gr => (gr.items || []).forEach(() => { if (k % 2 === 0) cue(at(1.15 + k * 0.07), 'pop', -28, 'start', { v: k }); k++; })); }
    if (B.type === 'heatmap') {
      for (let i = 0; i < 8; i++) cue(at(0.7 + i * 0.3), 'tick', -29, 'start', { v: i + v0 });
      cue(at(3.25), 'pop', -21, 'start', { v: B.i }); (CH.stats || []).forEach((_, j) => cue(at(1.6 + j * 0.2), 'sparkle', -27, 'start', { v: j }));
    }
    if (B.type === 'player') {
      const n = Math.max(1, L.show.clips.length), seg = 5.9 / n;
      cue(at(0.45), 'pop', -21, 'start', { v: B.i });
      for (let k = 1; k < n; k++) cue(at(0.45 + k * seg), 'swish', -22, 'peak', { v: k + B.i });
      L.show.shots.slice(0, 5).forEach((_, i) => { if (i % 2 === 0) cue(at(0.95 + i * 0.08), 'tick', -29, 'start', { v: i }); });
    }
    if (B.type === 'carousel') {
      const n = Math.min(5, L.show.shots.length), seg = 5.4 / Math.max(1, n);
      for (let i = 0; i < n; i++) cue(at(0.2 + i * 0.12), 'pop', -25, 'start', { v: i + B.i });
      for (let k = 1; k < n; k++) cue(at(0.6 + k * seg), 'swish', -21, 'peak', { v: k + B.i });
    }
    if (B.type === 'terminal') (CH.points || []).forEach((s, i) => {
      const t0 = at(0.75 + i * 0.62), n = graphemes(s).length, st = Math.min(0.022, 0.42 / Math.max(1, n));
      for (let k = 0; k < n; k += 4) cue(t0 + k * st, 'key', -27, 'start', { v: k + i * 5 + v0 });
      cue(t0 + n * st + 0.02, 'tick', -23, 'start', { v: i });
    });
    if (B.type === 'timeline') {
      const n = L.tl.events.length;
      L.tl.events.forEach((_, i) => { const te = at(0.6) + (i + 0.5) / n * (at(4.7) - at(0.6)) - 0.1; cue(te, 'pop', -22, 'start', { v: i }); cue(te + 0.1, 'swish', -27, 'peak', { v: i }); });
      if (L.tl.stats.length) cue(at(4.85), 'sparkle', -24, 'start', { v: B.i });
    }
    if (next) cue(T.end - 0.02, 'reverse', -21, 'peak', { pre: 0.6, v: B.i });
  } else {
    cue(T.cut3 - 0.02, 'reverse', -19, 'peak', { pre: 0.7 });
    cue(T.cut3, 'glitch', -17, 'start', { max: 0.4 });
    cue(T.cut3 + 0.22, 'impact', -12, 'peak', { v: 1 }); cue(T.cut3 + 0.22, 'hit', -17, 'peak');
    cue(T.cut3 + 0.35, 'sparkle', -22, 'start', { v: 1 });
    splitWords(TX.from).forEach((_, i) => cue(T.from + i * 0.1, 'tick', -28, 'start', { v: i + 3 }));
    cue(T.to, 'boom', -13, 'peak'); cue(T.to, 'hit', -18, 'peak', { v: 1 });
    splitWords(TX.to).forEach((_, i) => cue(T.to + i * 0.15, 'tick', -27, 'start', { v: i + 9 }));
    if (L.logo) cue(T.to + 0.6, 'pop', -22);
    if (TX.url && !CFG.ending) cue(T.to + 0.5, 'tick', -24, 'start', { v: 2 });
    if (CFG.ending) {   // the end card
      const cb = T.to + 1.15, E = CFG.ending;
      cue(cb + 0.05, 'whoosh', -19, 'peak', { v: 7 }); cue(cb + 0.25, 'pop', -22, 'start', { v: 5 }); cue(cb + 0.45, 'sparkle', -24, 'start', { v: 3 });
      splitWords(E.name || '').forEach((_, i) => cue(cb + 0.4 + i * 0.12, 'tick', -25, 'start', { v: i + 20 }));
      if (E.badge) cue(cb + 0.95, 'pop', -25, 'start', { v: 6 });
      (E.links || []).forEach((_, i) => cue(cb + 1.15 + i * 0.12, 'pop', -26, 'start', { v: i + 8 }));
    }
  }
}

/* ------------------------------------------------------------------ beats: the timeline as a list of scenes */
const SPAN = { open: [null, 'cut1'], wall: ['cut1', 'cut2'], orb: ['cut2', 'cut3'], finale: ['cut3', 'end'] };
function mapT(N, type, t0, dur) {   // the classic timeline's times for one scene type, moved to t0 and stretched to dur
  const a = SPAN[type][0] ? N[SPAN[type][0]] : 0, b = N[SPAN[type][1]];
  const k = type === 'finale' ? 1 : dur / (b - a), out = {};
  for (const [key, v] of Object.entries(N)) out[key] = /Step$/.test(key) ? v * k : t0 + (v - a) * k;
  if (type === 'finale') out.end = t0 + dur;
  out.k = k;
  return out;
}
function use(B) { T = B.T; TX = B.TX; COL = B.COL; CH = B.ch || {}; WALLBG = B.bg || 'meadow'; Object.assign(L, B.L || {}); }
const PICK = { open: ['glyphs', 'typedPx', 'neon', 'cloud'], wall: ['slots', 'zoomK', 'px0', 'px1', 'px2'], orb: ['hl'], finale: ['sym', 'fpx'],
  browser: ['show'], phone: ['show'], terminal: ['show'], timeline: ['tl'], carousel: ['show'], player: ['show'], quote: [], services: [], skills: [], heatmap: [] };
const BARS = { open: 1.5, wall: 1.5, orb: 1.5, browser: 2, phone: 2, terminal: 2, timeline: 3, carousel: 3, player: 3, quote: 2, services: 2.5, skills: 3, heatmap: 2.5 };
function beatSpecs() {
  if (!CFG.chapters?.length) {            // classic ~11 s: the template's four scenes, at their own lengths
    plan(); const N = T;
    return [{ type: 'open', t0: 0, dur: N.cut1, first: true }, { type: 'wall', t0: N.cut1, dur: N.cut2 - N.cut1, bg: CFG.wall },
      { type: 'orb', t0: N.cut2, dur: N.cut3 - N.cut2 }, { type: 'finale', t0: N.cut3, dur: N.end - N.cut3 }];
  }
  const bar = MAN.music?.bpm ? 240 / MAN.music.bpm : 2.2, specs = []; let t = 0;
  const add = (type, bars, o = {}) => { specs.push({ type, t0: t, dur: bars * bar, ...o }); t += bars * bar; };
  (CFG.intro || ['open', 'wall', 'orb']).forEach((type, i) => {   // "intro": e.g. ["open", "timeline", "orb"]
    const tl = type === 'timeline' ? { ch: CFG.timeline || {}, tag: null } : {};
    add(type, (type === 'timeline' && CFG.timeline?.bars) || BARS[type], { first: i === 0 && type === 'open', ...(type === 'wall' ? { bg: CFG.wall } : {}), ...tl });
  });
  for (const ch of CFG.chapters) {
    const o = { ch, tag: ch.tag }, style = ch.style || 'wall';   // style: wall (classic), browser, phone, terminal, timeline
    if (ch.typed) add('open', 1.5, o);
    add(style, ch.bars || BARS[style], { ...o, bg: ch.wall });
    if (style === 'wall' && ch.headline) add('orb', 1.5, o);
  }
  add('finale', CFG.ending ? (CFG.ending.bars || 3) : 2);   // an end card needs a bar more
  return specs;
}
function buildBeats(users, phs, classicPool) {
  const baseTX = TX, baseCOL = COL;
  BEATS = beatSpecs().map((B, i) => ({ ...B, i }));
  for (const B of BEATS) {
    const ch = B.ch || {};
    B.TX = { ...baseTX };
    for (const k of ['typed', 'headline', 'sub', 'labels']) if (ch[k]) B.TX[k] = ch[k];
    B.TX.bento = [0, 1, 2].map(i => (ch.bento || [])[i] || baseTX.bento[i]);
    B.COL = { ...baseCOL, ...(ch.colors || {}), ...(ch.orb ? { orb: ch.orb } : {}) };
    TX = B.TX; COL = B.COL; CH = B.ch || {};
    if (SPAN[B.type]) { plan(); B.T = mapT(T, B.type, B.t0, B.dur); }
    else B.T = { t0: B.t0, end: B.t0 + B.dur, s: B.dur / NATIVE[B.type] };
    if (B.type === 'open' && !B.first) { B.T.glyphEnd = B.t0; B.T.type = B.t0 + 0.35; }   // chapter openers: no glyph flashes
    T = B.T; window.bootStage = `beat ${B.i} ${B.type}`;
    if (B.type === 'timeline') buildTimeline(B, users);
    if (['browser', 'phone', 'terminal', 'carousel', 'player'].includes(B.type)) buildShow(B, users);
    if (B.type === 'open') {
      L.glyphs = graphemes(TX.glyphs); L.typedPx = fitPx(TX.typed, 500, 132, 900);
      buildNeon(B.t0, T.k, B.first ? 38 : 22, 5 + B.i);
      buildCloud(B.tag ? poolFor(users, phs, B.tag) : classicPool, 21 + B.i);
    }
    if (B.type === 'wall') {
      const wall = users.filter(c => c.wall);
      buildSlots(B.tag ? [...wall.filter(c => c.tag === B.tag), ...wall.filter(c => c.tag !== B.tag)] : wall, B.tag);
    }
    if (B.type === 'orb') buildHeadline();
    if (B.type === 'finale') buildFinaleText();
    B.L = Object.fromEntries(PICK[B.type].map(k => [k, L[k]]));
  }
  BEATS[BEATS.length - 1].last = true;
  const last = BEATS[BEATS.length - 1];
  DUR = last.t0 + last.dur;
  BEATS.forEach((B, i) => { use(B); cuesFor(B, BEATS[i + 1]); });
  CUES.sort((a, b) => a.t - b.t);
}
function poolFor(users, phs, tag) {   // a chapter's swirl: its own pictures twice as often as the rest
  const mine = users.filter(c => c.tag === tag), rest = users.filter(c => c.tag !== tag), pool = [];
  for (let i = 0; pool.length < 18; i++) {
    if (mine.length) pool.push(mine[i % mine.length]);
    if (i % 2 === 1) pool.push(rest.length ? rest[((i - 1) / 2) % rest.length] : phs[i % phs.length]);
    if (!mine.length && !rest.length) pool.push(phs[i % phs.length]);
  }
  return pool;
}

/* ------------------------------------------------------------------ placeholder UI cards (used when the user gave too few pictures) */
function placeholder(kind, w, h, label, seed) {
  const s = surf(w, h), g = s.g, r = rng(seed), u = Math.min(w, h);
  const lg = (x0, y0, x1, y1, stops) => { const q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => q.addColorStop(o, c)); return q; };
  const blob = (x, y, rad, col) => { const q = g.createRadialGradient(x, y, 0, x, y, rad); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); };
  const center = (txt, px, col, wt = 600) => { g.font = font(wt, fitPx(txt, wt, px, w * 0.8)); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2); g.textAlign = 'left'; };
  switch (kind) {
    case 'search': {
      g.fillStyle = lg(0, 0, w * 0.35, h, [[0, '#18257a'], [0.55, '#4a62de'], [1, '#f0bcd2']]); g.fillRect(0, 0, w, h);
      const pw = w * 0.74, ph = Math.max(26, u * 0.17), px = (w - pw) / 2, py = h * 0.55 - ph / 2;
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.roundRect(px, py, pw, ph, ph / 2); g.fill();
      g.fillStyle = '#8a8fa3'; g.font = font(400, ph * 0.38); g.textBaseline = 'middle'; g.fillText(label, px + ph * 0.5, py + ph / 2);
      g.fillStyle = '#3b5bff'; g.beginPath(); g.arc(px + pw - ph / 2, py + ph / 2, ph * 0.32, 0, 7); g.fill();
      break;
    }
    case 'form': {
      g.fillStyle = '#f6f5f1'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#23242a'; g.font = font(600, u * 0.11); g.textBaseline = 'top'; g.fillText(label, w * 0.08, h * 0.12);
      g.fillStyle = '#dcdbd5'; for (let i = 0; i < 3; i++) g.fillRect(w * 0.08, h * (0.4 + i * 0.1), w * (0.55 - i * 0.12), u * 0.028);
      g.strokeStyle = '#d6d5cf'; g.lineWidth = Math.max(1.5, u * 0.008); g.beginPath(); g.roundRect(w * 0.08, h * 0.72, w * 0.6, h * 0.15, u * 0.04); g.stroke();
      g.fillStyle = '#3b6bff'; g.beginPath(); g.arc(w * 0.85, h * 0.795, u * 0.065, 0, 7); g.fill();
      break;
    }
    case 'aurora':
      g.fillStyle = '#231852'; g.fillRect(0, 0, w, h);
      blob(w * 0.25, h * 0.45, u * 0.95, 'rgba(118,86,255,0.95)'); blob(w * 0.78, h * 0.6, u * 0.7, 'rgba(232,222,255,0.85)');
      center(label, u * 0.16, '#ffffff'); break;
    case 'peach':
      g.fillStyle = lg(0, 0, 0, h, [[0, '#f4b48c'], [0.55, '#e9b6c5'], [1, '#93b8f3']]); g.fillRect(0, 0, w, h);
      blob(w * 0.5, h * 0.55, u * 0.42, 'rgba(255,255,255,0.95)'); break;
    case 'pill': {
      g.fillStyle = '#050507'; g.fillRect(0, 0, w, h);
      const pw = u * 0.2, ph = h * 0.62;
      g.shadowColor = 'rgba(255,190,215,0.9)'; g.shadowBlur = u * 0.25;
      g.fillStyle = lg(0, h * 0.2, 0, h * 0.8, [[0, '#ffffff'], [1, '#ffb0c8']]);
      g.beginPath(); g.roundRect(w / 2 - pw / 2, h / 2 - ph / 2, pw, ph, pw / 2); g.fill(); g.shadowColor = 'transparent';
      break;
    }
    case 'chart': {
      g.fillStyle = lg(0, 0, 0, h, [[0, '#0d1322'], [1, '#18233f']]); g.fillRect(0, 0, w, h);
      g.fillStyle = '#8e9ab8'; g.font = font(500, u * 0.08); g.textBaseline = 'top'; g.fillText(label, w * 0.08, h * 0.08);
      const n = 9, bw = w * 0.84 / n;
      for (let i = 0; i < n; i++) { const bh = h * (0.18 + 0.5 * r()); g.fillStyle = i === 6 ? '#5b8cff' : 'rgba(255,255,255,0.85)'; g.fillRect(w * 0.08 + i * bw + bw * 0.2, h * 0.9 - bh, bw * 0.6, bh); }
      break;
    }
    case 'cream':
      g.fillStyle = '#efebe2'; g.fillRect(0, 0, w, h); blob(w * 0.5, h * 0.5, u * 0.16, 'rgba(105,145,255,0.95)'); break;
    case 'dark': {
      g.fillStyle = lg(0, 0, 0, h, [[0, '#0a0f1e'], [1, '#162248']]); g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(150,180,255,0.9)'; g.lineWidth = Math.max(2, u * 0.012); g.shadowColor = '#7aa2ff'; g.shadowBlur = u * 0.08;
      g.beginPath(); g.ellipse(w / 2, h * 1.25, w * 0.75, h * 0.62, 0, Math.PI, 2 * Math.PI); g.stroke(); g.shadowColor = 'transparent';
      center(label, u * 0.1, '#e8ecff', 500); break;
    }
    case 'letter': {
      g.fillStyle = '#5a3df0'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#e5532d'; g.beginPath(); g.arc(w * 0.55, h * 0.5, u * 0.36, 0, 7); g.fill();
      g.font = font(700, u * 0.3); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(graphemes(label)[0] || 'A', w * 0.55, h * 0.52); g.textAlign = 'left';
      break;
    }
    default: { // 'mountain'
      g.fillStyle = lg(0, 0, 0, h, [[0, '#7fb0e6'], [0.65, '#f3d9c4'], [1, '#e7b48f']]); g.fillRect(0, 0, w, h);
      blob(w * 0.7, h * 0.35, u * 0.3, 'rgba(255,248,230,0.95)');
      const ridge = (base, amp, col, seed2) => { const q = rng(seed2); g.fillStyle = col; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += w / 24) g.lineTo(x, h * base - amp * h * (0.5 + 0.5 * Math.sin(x / w * 7 + q() * 6)) * q()); g.lineTo(w, h); g.fill(); };
      ridge(0.68, 0.3, '#5d6f9e', seed + 1); ridge(0.82, 0.18, '#34446c', seed + 2); ridge(0.95, 0.08, '#1e2946', seed + 3);
    }
  }
  return s.c;
}
const PH_KINDS = ['search', 'aurora', 'cream', 'chart', 'peach', 'form', 'pill', 'dark', 'letter', 'mountain'];

/* ------------------------------------------------------------------ build: scene 1-2 */
function buildGrid() {
  const gw = W + 240, gh = H + 240, cell = 52, r = rng(11);
  const base = surf(gw, gh), hot = [surf(gw, gh), surf(gw, gh), surf(gw, gh)];
  const chars = [...'AEFZKRXH#<>@!?*+=%&$:;/{}[]▷◁□○◇☰✱✦⌘∞≡'];
  for (const s of [base, ...hot]) { s.g.fillStyle = '#fff'; s.g.textAlign = 'center'; s.g.textBaseline = 'middle'; }
  for (let y = cell / 2; y < gh; y += cell) for (let x = cell / 2; x < gw; x += cell) {
    if (r() < 0.42) continue;
    const ch = chars[Math.floor(r() * chars.length)], sz = Math.round(22 + r() * 18);
    base.g.font = `700 ${sz}px Menlo, "Courier New", monospace`; base.g.fillText(ch, x, y);
    if (r() < 0.2) { const s = hot[Math.floor(r() * 3)].g; s.font = base.g.font; s.fillText(ch, x, y); }
  }
  const pat = surf(4, 4); pat.g.fillStyle = '#fff'; pat.g.fillRect(0, 0, 2, 2);   // dot-matrix look
  for (const s of [base, ...hot]) { s.g.globalCompositeOperation = 'destination-in'; s.g.fillStyle = s.g.createPattern(pat.c, 'repeat'); s.g.fillRect(0, 0, gw, gh); s.g.globalCompositeOperation = 'source-over'; }
  if (TH.gridTint) for (const s of [base, ...hot]) { s.g.globalCompositeOperation = 'source-in'; s.g.fillStyle = TH.gridTint; s.g.fillRect(0, 0, gw, gh); s.g.globalCompositeOperation = 'source-over'; }
  L.grid = base.c; L.hot = hot.map(s => s.c);
}
function buildNeon(base = 0, stretch = 1, n = 38, seed = 5) {
  const r = rng(seed), ev = [];
  for (let i = 0; i < n; i++) {
    const t0 = base + stretch * 1.72 * r() ** 1.35, d = 0.1 + r() * 0.3;
    let x, y; do { x = 60 + r() * (W - 120); y = 50 + r() * (H - 100); } while (Math.abs(x - 960) < 380 && Math.abs(y - 540) < 200);
    const k = r(), kind = k < 0.32 ? 'star' : k < 0.58 ? 'hbar' : k < 0.8 ? 'vbar' : 'sq';
    const e = { t0, d, x, y, kind, col: r() < 0.55 ? COL.neon[0] : COL.neon[1], rot: r() < 0.8 ? 0 : (r() - 0.5) * 0.3 };
    if (kind === 'star') e.s = 26 + r() * 50;
    if (kind === 'hbar') { e.w = 110 + r() * 130; e.h = 24 + r() * 26; }
    if (kind === 'vbar') { e.w = 26 + r() * 32; e.h = 90 + r() * 110; }
    if (kind === 'sq') { e.w = e.h = 36 + r() * 56; }
    ev.push(e);
  }
  L.neon = ev.sort((a, b) => a.t0 - b.t0);
}
function halftone(src) {
  const w = src.width, h = src.height, cell = 7;
  const d = src.getContext('2d').getImageData(0, 0, w, h).data;
  const o = surf(w, h); o.g.fillStyle = '#0b0e0b'; o.g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) {
    const i = (Math.min(h - 1, y + 3) * w + Math.min(w - 1, x + 3)) * 4, R = d[i], G = d[i + 1], B = d[i + 2];
    const lum = (0.3 * R + 0.59 * G + 0.11 * B) / 255;
    o.g.fillStyle = `rgb(${Math.round(R * 0.75 + 45)},${Math.round(G * 0.8 + 48)},${Math.round(B * 0.65 + 35)})`;
    o.g.beginPath(); o.g.arc(x + cell / 2, y + cell / 2, cell * 0.56 * Math.sqrt(lum) + 0.5, 0, 6.283); o.g.fill();
  }
  return o.c;
}
function buildCloud(pool, seed = 21) {
  const r = rng(seed), n = 26; L.cloud = [];
  for (let i = 0; i < n; i++) {
    const card = pool[i % pool.length], asp = clamp(card.w / card.h, 0.75, 1.45), base = 118 + r() * 72;
    const w = base * Math.sqrt(asp), h = base / Math.sqrt(asp);
    const th = surf(w * 1.6, h * 1.6); drawCover(th.g, card.img, 0, 0, th.c.width, th.c.height);
    L.cloud.push({ th: th.c, ht: halftone(th.c), w, h, a: (i / n) * Math.PI * 2 + (r() - 0.5) * 0.35, R: 390 + r() * 170, yo: (r() - 0.5) * 90,
      ph: r() * 6.28, t0: T.cloud + i * 0.022 + r() * 0.08, dither: r() < 0.4 ? 0.8 + r() * 0.9 : 0.3 });
  }
}

/* ------------------------------------------------------------------ build: scene 3 */
const SLOTS = [ // x, y, w, h inside a 1600 x 922 box, role, flag
  [0, 0, 610, 200, 'type'],            // the white card: word 3 types here, then the camera zooms into it
  [628, 0, 380, 200, 'img'],
  [1026, 0, 300, 200, 'img'],
  [1344, 0, 256, 200, 'img', 'stack'],
  [0, 218, 610, 440, 'hero'],          // picture + word 1
  [628, 218, 380, 704, 'glass'],       // tall glass card, word 2 typed vertically
  [1026, 218, 300, 440, 'img', 'swapA'],
  [1344, 218, 256, 300, 'img', 'stack'],
  [0, 676, 296, 246, 'img'],
  [314, 676, 296, 246, 'img', 'swapB'],
  [1026, 676, 300, 246, 'img'],
  [1344, 536, 256, 386, 'img', 'stack'],
];
const SLOTS_M = [ // 8 cards (hero + 5 pictures): a chapter with 6-10 pictures of its own
  [0, 0, 610, 200, 'type'],
  [628, 0, 380, 200, 'img'],
  [1026, 0, 574, 296, 'img', 'stack'],
  [0, 218, 610, 440, 'hero'],
  [628, 218, 380, 704, 'glass'],
  [1026, 313, 574, 296, 'img', 'stack'],
  [0, 676, 610, 246, 'img'],
  [1026, 626, 574, 296, 'img', 'stack'],
];
const SLOTS_S = [ // 6 cards (a tall hero + 3 pictures): a chapter with up to 5 pictures of its own
  [0, 0, 610, 200, 'type'],
  [0, 218, 610, 704, 'hero'],
  [628, 0, 380, 922, 'glass'],
  [1026, 0, 574, 296, 'img', 'stack'],
  [1026, 313, 574, 296, 'img', 'stack'],
  [1026, 626, 574, 296, 'img', 'stack'],
];
function buildSlots(users, tag = null) {
  // A chapter's wall shows only its own pictures, on a layout sized to how many it has (12, 8 or 6 cards),
  // so it never fills up with other chapters' pictures. The intro wall (no tag) uses everything on the full layout.
  const own = tag ? users.filter(c => c.tag === tag) : users;
  const layout = !tag || own.length >= 11 ? SLOTS : own.length >= 6 ? SLOTS_M : SLOTS_S;
  const left = own.slice(), ox = 160, oy = 87; let ph = 0;
  let hi = tag ? left.findIndex(c => c.tag === tag && c.w / c.h >= 0.9) : -1;   // the big hero card: the chapter's own picture,
  if (hi < 0) hi = left.findIndex(c => c.w / c.h >= 1.2);                       // else the first landscape picture in the list
  const heroImg = hi >= 0 ? left.splice(hi, 1)[0].img : null;
  const take = asp => {
    if (!left.length) return null;
    const mine = tag && left.some(c => c.tag === tag);        // a chapter's own pictures first, then the rest
    let bi = 0, bd = 1e9; left.forEach((c, i) => { if (mine && c.tag !== tag) return; const d = Math.abs(Math.log(c.w / c.h / asp)); if (d < bd) { bd = d; bi = i; } });
    return left.splice(bi, 1)[0].img;
  };
  const fallback = (w, h, kind) => { ph++; return placeholder(kind || PH_KINDS[ph % PH_KINDS.length], w * 1.5, h * 1.5, TX.labels[ph % TX.labels.length], 100 + ph); };
  L.slots = layout.map(([x, y, w, h, role, flag], i) => {
    const s = { i, x: ox + x, y: oy + y, w, h, cx: ox + x + w / 2, cy: oy + y + h / 2, role, stack: flag === 'stack' };
    if (role === 'hero') s.img = heroImg || take(w / h) || fallback(w, h, 'mountain');
    if (role === 'img') s.img = take(w / h) || fallback(w, h);
    if (flag === 'swapA' || flag === 'swapB') { s.swapAt = flag === 'swapA' ? T.swapA : T.swapB; s.img2 = take(w / h) || fallback(w, h); }
    return s;
  });
  L.slots.filter(s => s.stack).forEach((s, k) => { s.si = k; });
  L.slots.filter(s => !s.stack).sort((a, b) => (b.cx + b.cy) - (a.cx + a.cy)).forEach((s, k) => { s.order = k; });
  const s0 = L.slots[0];
  L.zoomK = W * 1.3 / s0.w;
  const hero = L.slots.find(sl => sl.role === 'hero'), glass = L.slots.find(sl => sl.role === 'glass');
  L.px0 = fitPx(TX.bento[0], 600, 84, hero.w - 90);
  L.px1 = fitPx(TX.bento[1], 500, 62, glass.h - 190);
  L.px2 = fitPx(TX.bento[2], 500, 64, s0.w - 110);
}
function buildMeadow() {
  const MW = 2300, MH = 1300, r = rng(31);
  const sky = surf(MW, MH), g = sky.g;
  let q = g.createLinearGradient(0, 0, 0, MH * 0.62);
  q.addColorStop(0, '#2c6fcf'); q.addColorStop(0.45, '#6aa6e6'); q.addColorStop(0.8, '#b9d6f2'); q.addColorStop(1, '#eaf1f8');
  g.fillStyle = q; g.fillRect(0, 0, MW, MH);
  q = g.createRadialGradient(MW * 0.22, MH * 0.06, 0, MW * 0.22, MH * 0.06, 950); q.addColorStop(0, 'rgba(255,255,255,0.5)'); q.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = q; g.fillRect(0, 0, MW, MH);
  const cl = surf(MW + 300, MH * 0.62), c = cl.g;
  for (let k = 0; k < 9; k++) {
    const cx = (k + 0.25 + r() * 0.5) * (MW + 300) / 9, cy = 150 + r() * 360, sw = 170 + r() * 250, sh = 55 + r() * 70;
    for (let i = 0; i < 46; i++) {
      const dx = (r() - 0.5) * 2, px = cx + dx * sw, py = cy - r() * sh * (1 - Math.abs(dx) * 0.6), rad = 26 + r() * 70 * (1 - Math.abs(dx) * 0.6);
      const pink = py > cy - sh * 0.25, rg = c.createRadialGradient(px, py, 0, px, py, rad);
      rg.addColorStop(0, pink ? 'rgba(250,220,236,0.85)' : 'rgba(255,255,255,0.95)'); rg.addColorStop(0.6, pink ? 'rgba(244,208,230,0.45)' : 'rgba(255,255,255,0.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = rg; c.beginPath(); c.arc(px, py, rad, 0, 7); c.fill();
    }
  }
  const hl = surf(MW, MH), h = hl.g;
  const ridge = (base, amps, seed) => { const rr = rng(seed); const ws = amps.map(a => [a, 0.0014 + rr() * 0.004, rr() * 6.28]); return x => base + ws.reduce((s, [a, f, p]) => s + a * Math.sin(x * f + p), 0); };
  const layer = (fy, stops, grassN, grassLen) => {
    h.beginPath(); h.moveTo(0, MH); for (let x = 0; x <= MW; x += 6) h.lineTo(x, fy(x)); h.lineTo(MW, MH); h.closePath();
    const gq = h.createLinearGradient(0, fy(MW / 2) - 90, 0, MH); stops.forEach(([o, col]) => gq.addColorStop(o, col)); h.fillStyle = gq; h.fill();
    for (let i = 0; i < grassN; i++) {
      const x = r() * MW, y0 = fy(x), y = y0 + 3 + r() * (MH - y0), depth = (y - y0) / (MH - y0 + 1), len = grassLen * (0.35 + depth * 1.5) * (0.5 + r());
      h.strokeStyle = `hsl(${88 + r() * 28},${52 + r() * 28}%,${24 + r() * 32}%)`; h.lineWidth = 0.8 + depth * 2.2;
      h.beginPath(); h.moveTo(x, y); h.lineTo(x + (r() - 0.5) * len * 0.5, y - len); h.stroke();
    }
  };
  const far = ridge(MH * 0.555, [26, 14, 8], 3), mid = ridge(MH * 0.615, [38, 20, 10], 4), near = ridge(MH * 0.7, [44, 22, 9], 5);
  layer(far, [[0, '#93bcab'], [1, '#6f9f86']], 0, 0);
  q = h.createLinearGradient(0, MH * 0.5, 0, MH * 0.66); q.addColorStop(0, 'rgba(235,242,248,0)'); q.addColorStop(0.5, 'rgba(235,242,248,0.35)'); q.addColorStop(1, 'rgba(235,242,248,0)');
  h.fillStyle = q; h.fillRect(0, MH * 0.5, MW, MH * 0.16);
  layer(mid, [[0, '#64b24b'], [1, '#3f8c2e']], 5000, 5);
  layer(near, [[0, '#55c437'], [0.5, '#3aa526'], [1, '#2a861c']], 16000, 14);
  for (let i = 0; i < 700; i++) {
    const x = r() * MW, y0 = near(x), y = y0 + (MH - y0) * (0.3 + 0.7 * r()), d = (y - y0) / (MH - y0);
    h.fillStyle = r() < 0.75 ? 'rgba(255,255,250,0.92)' : (r() < 0.5 ? '#ffd9f0' : '#fff3a0');
    h.beginPath(); h.arc(x, y, 0.8 + d * 3.4 * r(), 0, 7); h.fill();
  }
  L.sky = sky.c; L.clouds = cl.c; L.hills = hl.c;
  L.birds = Array.from({ length: 10 }, () => ({ x: r() * W, y: 70 + r() * 300, vx: -(25 + r() * 40), s: 9 + r() * 8, fr: 9 + r() * 5, ph: r() * 6.28 }));
  L.flies = Array.from({ length: 3 }, (_, i) => ({ x: [260, 1650, 420][i], y: 820 + r() * 140, ph: r() * 6.28 }));
}

/* ------------------------------------------------------------------ build: scene 4-5 */
function buildDots() {
  const sp = 9, pts = [];
  for (let y = 4, j = 0; y < H; y += sp, j++) for (let x = (j % 2) * sp / 2; x < W; x += sp) pts.push(x, y);
  L.dots = new Float32Array(pts);
  L.orbBuf = surf(640, 640);
}
function buildHeadline() {
  const hw = splitWords(TX.headline), r = 190, gap = 50, margin = 150;
  let px = CFG.lang === 'km' ? 56 : 64, spx = CFG.lang === 'km' ? 22 : 24;
  const measure = () => {
    X.font = font(500, px); const sw = X.measureText(' ').width;
    let x = 0; const words = hw.map(s => { const o = { s, x }; x += X.measureText(s).width + sw; return o; });
    X.font = font(400, spx); return { words, textW: x - sw, subW: X.measureText(TX.sub).width };
  };
  let m = measure(); const avail = W - 2 * margin - 2 * r - gap;
  if (Math.max(m.textW, m.subW) > avail) { const k = avail / Math.max(m.textW, m.subW); px *= k; spx *= k; m = measure(); }
  const blockW = 2 * r + gap + Math.max(m.textW, m.subW), ox = (W - blockW) / 2 + r;
  L.hl = { ...m, px, spx, r, ox, tx: ox + r + gap };
}
function buildFlower() {
  L.fb = surf(W / 2, H / 2); L.fb2 = surf(W / 2, H / 2);
  const P = [[-60, 560, 118], [57, 540, 118], [-31, 690, 128], [27, 670, 128], [-6, 730, 116], [-43, 440, 146], [38, 430, 146], [9, 410, 136]];
  L.petals = P.map(([a, len, w], i) => ({ a, len, w, ph: i * 1.7, echo: [[0.1, 0.1], [-0.08, 0.12], [0.045, 0.22], [0, 0.9]] }));
}
function buildFinaleText() {
  const r = rng(77), chars = [...'!@#$%*?<>+^&~/'];
  L.sym = Array.from({ length: 30 }, (_, i) => ({
    ch: i % 9 === 0 ? '✱' : chars[Math.floor(r() * chars.length)], col: COL.symbols[i % 2],
    x0: 900 + (r() - 0.5) * 760, y0: 470 + (r() - 0.5) * 440, vx: (r() - 0.5) * 420, vy: (r() - 0.5) * 300 - 40,
    rot: (r() - 0.5) * 0.8, vr: (r() - 0.5) * 4, sz: i % 9 === 0 ? 90 + r() * 30 : 30 + r() * 44,
    t0: T.cut3 + 0.15 + r() * 0.8, life: 0.45 + r() * 0.5,
  }));
  const fx = CFG.lang === 'km' ? 70 : 80;
  L.fpx = Math.min(fitPx(TX.from, 600, fx, W * 0.8), fitPx(TX.to, 600, fx, W * 0.8));
}

/* ------------------------------------------------------------------ scene 1-2: glyphs, neon, typed word, card swirl */
function star(g, s) { const k = s * 0.12; g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(k, -k, s, 0); g.quadraticCurveTo(k, k, 0, s); g.quadraticCurveTo(-k, k, -s, 0); g.quadraticCurveTo(-k, -k, 0, -s); g.fill(); }
function drawNeon(g, t) {
  for (const e of L.neon) {
    if (t < e.t0 || t > e.t0 + e.d) continue;
    const p = (t - e.t0) / e.d, a = p < 0.12 ? p / 0.12 : p > 0.8 ? (1 - p) / 0.2 : 1;
    g.save(); g.translate(e.x, e.y); g.rotate(e.rot); g.fillStyle = e.col;
    for (const [alpha, blur] of [[a, 60], [a * 0.6, 0]]) {
      g.globalAlpha = alpha; g.shadowColor = blur ? e.col : 'transparent'; g.shadowBlur = blur;
      if (e.kind === 'star') star(g, e.s); else g.fillRect(-e.w / 2, -e.h / 2, e.w, e.h);
      g.globalCompositeOperation = 'lighter';
    }
    g.restore();
  }
}
function drawTypedWord(g, t) {
  if (t < T.type - 0.05) return;
  const px = L.typedPx; g.font = font(500, px); g.fillStyle = ink(); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.shadowColor = TH.light ? veil(0.95) : 'rgba(0,0,0,0.85)'; g.shadowBlur = 40;
  const full = g.measureText(TX.typed).width;
  typeText(g, TX.typed, T.type, T.typeStep, t, 960 - full / 2, 540 + px * 0.36, px, ink());
}
function drawCloud(g, t) {
  const F = 1000, out = lin(t, T.cloudOut, T.cut1), q = out * out * out;
  const spin = 0.75 * t + 2.4 * Math.max(0, t - T.cloudOut) ** 2;
  const cx = 960 + 40 * Math.sin(t * 0.8), cy = 540 + 22 * Math.sin(t * 0.6 + 1);
  const items = [];
  for (const c of L.cloud) {
    const life = t - c.t0; if (life < 0) continue;
    const pin = eoX(clamp(life / 0.7)), a = c.a + spin, R = c.R + 25 * Math.sin(t * 1.3 + c.ph);
    let x = R * Math.cos(a) * 1.12, y = R * Math.sin(a) * 0.5 + c.yo, z = -R * Math.sin(a) * 0.7 + (1 - pin) * 2600;
    z -= q * 1500; x *= 1 + q * 1.6; y *= 1 + q * 1.6;
    if (F + z < 60) continue;
    const k = F / (F + z);
    items.push({ c, sx: cx + x * k, sy: cy + y * k, k, z, life });
  }
  items.sort((p, q2) => q2.z - p.z);
  for (const { c, sx, sy, k, z, life } of items) {
    const w = c.w * k, h = c.h * k, x = sx - w / 2, y = sy - h / 2;
    const real = lin(life, c.dither * 0.6, c.dither);
    if (real < 1) { g.globalAlpha = 1; g.drawImage(c.ht, x, y, w, h); }
    if (real > 0) { g.globalAlpha = real; g.drawImage(c.th, x, y, w, h); }
    g.globalAlpha = 1;
    if (z > 0) { g.fillStyle = veil(clamp(z / 900) * 0.45); g.fillRect(x, y, w, h); }
  }
}
function drawIntro(g, t) {
  reset(g); g.fillStyle = TH.light || TH.art ? TH.bg : '#020203'; g.fillRect(0, 0, W, H); if (TH.art) drawArt(g, t);
  const dx = -110 + 25 * Math.sin(t * 0.5), dy = -110 - t * 8;
  g.globalAlpha = 0.3; g.drawImage(L.grid, dx, dy);
  g.globalAlpha = 0.55; g.drawImage(L.hot[Math.floor(t * 14) % 3], dx, dy); g.globalAlpha = 1;
  drawNeon(g, t);
  drawCloud(g, t);
  if (t < T.glyphEnd) {
    const i = Math.floor(t / 0.08), ch = L.glyphs[i % L.glyphs.length];
    g.font = font(400, 190); g.fillStyle = ink(); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillText(ch, 960 + (hash(i, 1) - 0.5) * 90, 540 + 66 + (hash(i, 2) - 0.5) * 60); g.textAlign = 'left';
  }
  drawTypedWord(g, t);
}

/* ------------------------------------------------------------------ scene 3: meadow + bento wall */
function camMeadow(t) {
  const base = mix(0.95, 1.035, eio3(lin(t, T.cut1, T.zoom)));
  let cx = 960 + mix(-14, 14, lin(t, T.cut1, T.zoom)), cy = 548, k = base;
  const z = lin(t, T.zoom, T.cut2 + 0.05) ** 3;
  if (z > 0) { const s0 = L.slots[0]; cx = mix(cx, s0.cx, z); cy = mix(cy, s0.cy, z); k = base * Math.exp(Math.log(L.zoomK / base) * z); }
  return { cx, cy, k, z };
}
function drawBirds(g, t) {
  g.strokeStyle = '#1b2430'; g.lineCap = 'round';
  for (const b of L.birds) {
    const x = (((b.x + b.vx * t) % (W + 200)) + W + 200) % (W + 200) - 100, y = b.y + 14 * Math.sin(t * 0.9 + b.ph), f = Math.sin(t * b.fr + b.ph), s = b.s;
    g.lineWidth = s * 0.17; g.beginPath(); g.moveTo(x - s, y - f * s * 0.5); g.quadraticCurveTo(x - s * 0.4, y - s * 0.3, x, y); g.quadraticCurveTo(x + s * 0.4, y - s * 0.3, x + s, y - f * s * 0.5); g.stroke();
  }
  for (const b of L.flies) {
    const x = b.x + 40 * Math.sin(0.9 * t + b.ph), y = b.y + 22 * Math.sin(1.7 * t + b.ph), o = Math.abs(Math.sin(t * 14 + b.ph));
    g.fillStyle = '#3c6fe2';
    for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(x + sd * 6 * o, y, 7 * o + 1, 9, sd * 0.4, 0, 7); g.fill(); }
  }
}
function drawGlass(g, x, y, w, h, t) {
  let q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, '#6f9cee'); q.addColorStop(0.55, '#a9c6f6'); q.addColorStop(1, '#f2c4bb');
  g.fillStyle = q; g.fillRect(x, y, w, h);
  const pw = w * 0.62, px = -pw / 2, py = y + 26, ph = h - 52;
  q = g.createLinearGradient(px, 0, px + pw, 0); q.addColorStop(0, 'rgba(255,255,255,0.12)'); q.addColorStop(0.5, 'rgba(255,255,255,0.55)'); q.addColorStop(1, 'rgba(255,255,255,0.12)');
  g.fillStyle = q; g.beginPath(); g.roundRect(px, py, pw, ph, pw / 2); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 2; g.stroke();
  g.strokeStyle = '#ffffff'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(-16, y + h - 82); g.lineTo(16, y + h - 82); g.moveTo(0, y + h - 98); g.lineTo(0, y + h - 66); g.stroke();
  g.save(); g.rotate(-Math.PI / 2);
  const px1 = L.px1; g.font = font(500, px1); g.fillStyle = '#ffffff'; g.shadowColor = 'rgba(25,55,170,0.6)'; g.shadowBlur = 16;
  typeText(g, TX.bento[1], T.w1, T.w1Step, t, -(h / 2) + 130, px1 * 0.36, px1, COL.accent);
  g.restore();
}
function drawSlot(g, s, t) {
  let dx = 0, dy = 0, sc = 1, rot = 0, a = 1;
  if (s.stack) { const p = eoX(lin(t, T.stack + s.si * 0.08, T.stack + s.si * 0.08 + 0.55)); if (p <= 0) return; dx = (1 - p) * 900; }
  else {
    const t0 = T.grid + s.order * 0.04, p = eoX(lin(t, t0, t0 + 0.6)); if (p <= 0) return;
    dx = (1 - p) * 260; dy = (1 - p) * 560; sc = mix(0.75, 1, p); rot = (1 - p) * 0.12; a = clamp(p * 3);
  }
  const w = s.w, h = s.h, x = -w / 2, y = -h / 2;
  g.save(); g.globalAlpha = a; g.translate(s.cx + dx, s.cy + dy); g.rotate(rot); g.scale(sc, sc);
  g.shadowColor = 'rgba(16,40,8,0.30)'; g.shadowBlur = 30; g.shadowOffsetY = 14;
  g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(x, y, w, h, 18); g.fill();
  g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.clip();
  if (s.role === 'img') {
    if (s.swapAt && t > s.swapAt) { const q = eo3(lin(t, s.swapAt, s.swapAt + 0.45)); drawCover(g, s.img, x, y - q * h, w, h); drawCover(g, s.img2, x, y + (1 - q) * h, w, h); }
    else drawCover(g, s.img, x, y, w, h);
  } else if (s.role === 'hero') {
    drawCover(g, s.img, x, y, w, h);
    const q = g.createLinearGradient(0, y + h * 0.3, 0, y + h); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.55, 'rgba(0,0,0,0.42)'); q.addColorStop(1, 'rgba(0,0,0,0.78)');
    g.fillStyle = q; g.fillRect(x, y, w, h);   // a strong shade at the bottom so the typed word reads on any picture
    g.font = font(700, L.px0); g.fillStyle = '#ffffff'; g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 26;
    typeText(g, TX.bento[0], T.w0, T.w0Step, t, x + 40, y + h - 44, L.px0, '#ffffff');
  } else if (s.role === 'glass') drawGlass(g, x, y, w, h, t);
  else {
    g.fillStyle = '#f7f6f2'; g.fillRect(x, y, w, h);
    ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(x + 28 + i * 20, y + 26, 6, 0, 7); g.fill(); });
    g.font = font(500, L.px2); g.fillStyle = '#1d1d22';
    typeText(g, TX.bento[2], T.w2, T.w2Step, t, x + 44, y + h / 2 + 12 + L.px2 * 0.35, L.px2, COL.accent);
  }
  if (WALLBG === 'dark') { g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 2; g.beginPath(); g.roundRect(x + 1, y + 1, w - 2, h - 2, 17); g.stroke(); }   // keep dark cards apart from the dark wall
  g.restore();
}
function drawMeadow(g, t) {
  reset(g);
  const u = t - T.cut1, cam = camMeadow(t), dark = WALLBG === 'dark', dusk = WALLBG === 'dusk';
  const grade = dark ? 1 : eo3(lin(t, T.cut1, T.cut1 + 0.5));
  const bk = (1 + 0.012 * u) * (1 + cam.z * 0.35);
  g.save(); g.translate(960, 540); g.scale(bk, bk);
  if (dark) {     // dark wall: the dot-wave field with two soft glows in the orb colours
    g.translate(-960, -540); g.fillStyle = TH.bg; g.fillRect(-60, -60, W + 120, H + 120); if (TH.art) drawArt(g, t); else drawDots(g, t, 0.8 * TH.dotA);
    for (const [x, y, c] of [[240, 920, COL.orb[0]], [1700, 140, COL.orb[2] || COL.orb[1]]]) {
      const q = g.createRadialGradient(x, y, 0, x, y, 950); q.addColorStop(0, hexA(c, 0.3)); q.addColorStop(1, hexA(c, 0)); g.fillStyle = q; g.fillRect(-60, -60, W + 120, H + 120);
    }
  } else if (L.backdrop) drawCover(g, L.backdrop, -W * 0.56, -H * 0.56, W * 1.12, H * 1.12, 0.5);
  else {
    const f = (grade < 1 ? `saturate(${(0.3 + 0.7 * grade).toFixed(3)}) brightness(${(1.18 - 0.18 * grade).toFixed(3)}) hue-rotate(${(-30 * (1 - grade)).toFixed(1)}deg) ` : '') +
      (dusk ? 'saturate(1.15)' : '');
    if (f) g.filter = f.trim();
    g.drawImage(L.sky, -L.sky.width / 2, -L.sky.height / 2);
    g.drawImage(L.clouds, -L.clouds.width / 2 + 60 - u * 22, -L.sky.height / 2 + 40);
    g.drawImage(L.hills, -L.hills.width / 2, -L.hills.height / 2);
    g.filter = 'none';
    if (dusk) {     // sunset: a warm-to-violet multiply over everything and a glow on the horizon
      const hh = L.sky.height, q = g.createLinearGradient(0, -hh / 2, 0, hh / 2);
      q.addColorStop(0, '#ff8f5c'); q.addColorStop(0.42, '#ffc08e'); q.addColorStop(0.56, '#e79ac2'); q.addColorStop(1, '#6f5a9e');
      g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.85; g.fillStyle = q; g.fillRect(-L.sky.width / 2, -hh / 2, L.sky.width, hh);
      const gl = g.createRadialGradient(300, 20, 0, 300, 20, 800); gl.addColorStop(0, 'rgba(255,190,110,0.55)'); gl.addColorStop(1, 'rgba(255,190,110,0)');
      g.globalCompositeOperation = 'screen'; g.globalAlpha = 1; g.fillStyle = gl; g.fillRect(-L.sky.width / 2, -hh / 2, L.sky.width, hh);
      g.globalCompositeOperation = 'source-over';
    }
    g.translate(-960, -540); drawBirds(g, t);
  }
  g.restore();
  if (grade < 1) {
    const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0, '#d8c4ff'); q.addColorStop(0.5, '#ffd3bd'); q.addColorStop(1, '#fff0b0');
    g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.55 * (1 - grade); g.fillStyle = q; g.fillRect(0, 0, W, H); reset(g);
  }
  g.save(); g.translate(960, 540); g.scale(cam.k, cam.k); g.translate(-cam.cx, -cam.cy);
  for (const s of L.slots) drawSlot(g, s, t);
  g.restore();
}

/* ------------------------------------------------------------------ scene 4: dot waves, orb, headline */
function drawDots(g, t, a) {
  if (a <= 0) return;
  const B = 6, paths = Array.from({ length: B }, () => new Path2D()), D = L.dots;
  for (let i = 0; i < D.length; i += 2) {
    const x = D[i], y = D[i + 1];
    const ph = x * 0.0105 + y * 0.0165 + 1.7 * Math.sin(x * 0.0041 - y * 0.0063 + t * 0.4) + t * 0.8;
    const v = 0.5 + 0.5 * Math.sin(ph * 1.9 + Math.sin(y * 0.01 + t * 0.3));
    paths[Math.min(B - 1, Math.floor(v * B))].rect(x + 3.6 * Math.sin(ph), y + 3.6 * Math.cos(ph * 0.83 + 0.5), 1.7, 1.7);
  }
  for (let b = 0; b < B; b++) { g.fillStyle = `rgba(${TH.dots},${((0.08 + 0.42 * b / (B - 1)) * a).toFixed(3)})`; g.fill(paths[b]); }
}
function drawOrb(g, x, y, r, t, a) {
  if (r < 1 || a <= 0) return;
  const rot = t * 1.3, o = L.orbBuf.g; reset(o); o.clearRect(0, 0, 640, 640);
  const cg = o.createConicGradient(rot, 320, 320), oc = COL.orb;
  oc.forEach((c, i) => cg.addColorStop(i / oc.length, c)); cg.addColorStop(1, oc[0]);
  o.fillStyle = cg; o.beginPath(); o.arc(320, 320, 200, 0, 7); o.fill();
  const ang = -rot * 0.8 + 2.4, kx = 320 + 46 * Math.cos(ang), ky = 320 + 46 * Math.sin(ang);
  const rg = o.createRadialGradient(kx, ky, 0, kx, ky, 215);
  rg.addColorStop(0, veil(1)); rg.addColorStop(0.55, veil(0.93)); rg.addColorStop(0.82, veil(0.36)); rg.addColorStop(1, veil(0));
  o.save(); o.beginPath(); o.arc(320, 320, 200, 0, 7); o.clip(); o.fillStyle = rg; o.fillRect(0, 0, 640, 640); o.restore();
  const k = r / 200, s = 640 * k;
  g.save(); g.globalCompositeOperation = TH.glowOp; g.globalAlpha = a * (TH.light ? 0.55 : 0.7); g.filter = `blur(${(34 * k).toFixed(1)}px)`;
  g.drawImage(L.orbBuf.c, x - s / 2, y - s / 2, s, s);
  g.filter = 'none'; g.globalCompositeOperation = 'source-over'; g.globalAlpha = a;
  g.drawImage(L.orbBuf.c, x - s / 2, y - s / 2, s, s);
  g.restore();
}
function drawOrbScene(g, t) {
  reset(g); g.fillStyle = TH.bg; g.fillRect(0, 0, W, H);
  if (TH.art) drawArt(g, t); else drawDots(g, t, lin(t, T.orb - 0.1, T.orb + 0.3) * TH.dotA);
  const hl = L.hl, cy = 540, drift = 50 * eio3(lin(t, T.words, T.out4 + 0.3));
  const ox = hl.ox - drift, tx = hl.tx - drift, mv = eio3(lin(t, T.orb + 0.2, T.words + 0.1));
  drawOrb(g, mix(960, ox, mv), cy, hl.r * Math.max(0, eoBack(clamp((t - T.orb) / 0.5))), t, clamp((t - T.orb) / 0.2));
  g.font = font(500, hl.px); g.fillStyle = ink(0.96); g.textBaseline = 'alphabetic';
  hl.words.forEach((w, i) => {
    const t0 = T.words + i * T.wordStep, e = eo3(lin(t, t0, t0 + 0.42)); if (e <= 0) return;
    g.save(); g.globalAlpha = e; if (e < 0.98) g.filter = `blur(${((1 - e) * 12).toFixed(2)}px)`;
    g.fillText(w.s, tx + w.x + (1 - e) * 34, cy + hl.px * 0.18); g.restore();
  });
  const sp = lin(t, T.sub, T.sub + 0.7);
  if (sp > 0) {
    g.font = font(400, hl.spx);
    const q = g.createLinearGradient(tx, 0, tx + hl.subW, 0), edge = sp * 1.25, c1 = hexA(TH.ink2, 1), c0 = hexA(TH.ink2, 0);
    q.addColorStop(0, c1); q.addColorStop(clamp(edge - 0.25), c1); q.addColorStop(clamp(edge), c0); q.addColorStop(1, c0);
    g.fillStyle = q; g.fillText(TX.sub, tx, cy + hl.px * 0.18 + hl.spx * 2.0);
  }
}

/* ------------------------------------------------------------------ scene 5: flower hero, symbols, from → to */
function drawPetal(f, p, ang, alpha) {
  f.save(); f.rotate(ang); f.globalAlpha = alpha;
  const Lp = p.len, w = p.w, path = new Path2D();
  path.moveTo(0, 0); path.bezierCurveTo(-w * 0.95, -Lp * 0.28, -w * 0.78, -Lp * 0.98, 0, -Lp); path.bezierCurveTo(w * 0.78, -Lp * 0.98, w * 0.95, -Lp * 0.28, 0, 0);
  let q = f.createLinearGradient(0, 0, 0, -Lp);
  q.addColorStop(0, 'rgba(14,44,160,0.96)'); q.addColorStop(0.25, 'rgba(40,98,222,0.82)'); q.addColorStop(0.55, 'rgba(126,172,246,0.55)'); q.addColorStop(0.82, 'rgba(226,238,255,0.72)'); q.addColorStop(1, 'rgba(255,255,255,0.9)');
  f.fillStyle = q; f.fill(path);
  q = f.createLinearGradient(-w, 0, w, 0); q.addColorStop(0, 'rgba(255,255,255,0.35)'); q.addColorStop(0.5, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(255,255,255,0.12)');
  f.fillStyle = q; f.fill(path);
  f.strokeStyle = 'rgba(205,225,255,0.75)'; f.lineWidth = 3; f.stroke(path);
  f.strokeStyle = 'rgba(255,255,255,0.22)'; f.lineWidth = 1.6;
  for (let v = -2; v <= 2; v++) { f.beginPath(); f.moveTo(0, -Lp * 0.08); f.quadraticCurveTo(v * w * 0.25, -Lp * 0.55, v * w * 0.18, -Lp * 0.93); f.stroke(); }
  f.restore();
}
function drawFlower(t) {
  const f = L.fb.g; reset(f); f.clearRect(0, 0, W / 2, H / 2);
  f.setTransform(0.5, 0, 0, 0.5, 0, 0);
  const sc = 1 + 0.03 * (t - T.cut3);
  f.translate(870, 760); f.scale(sc, sc); f.rotate(0.02 * Math.sin(t * 0.7));
  f.strokeStyle = '#0b1736'; f.lineCap = 'round'; f.lineWidth = 30;
  f.beginPath(); f.moveTo(0, -20); f.bezierCurveTo(8, 120, 30, 220, 26, 460); f.stroke();
  for (const p of L.petals) {
    const sway = (p.a + 3.2 * Math.sin(t * 1.25 + p.ph)) * Math.PI / 180;
    for (const [da, al] of p.echo) drawPetal(f, p, sway + da, al);
  }
  const o = L.fb2.g; reset(o); o.clearRect(0, 0, W / 2, H / 2);
  o.filter = 'blur(1.4px)'; o.drawImage(L.fb.c, 0, 0);
  o.filter = 'blur(14px)'; o.globalAlpha = 0.28; o.globalCompositeOperation = 'screen'; o.drawImage(L.fb.c, 0, 0);
  reset(o);
}
function drawRain(g, t) {
  const a = lin(t, T.cut3 + 0.05, T.cut3 + 0.2) * (1 - lin(t, T.cut3 + 0.75, T.cut3 + 1.05)); if (a <= 0) return;
  const u = t - T.cut3; g.fillStyle = '#ffffff';
  for (let c = 0; c < 46; c++) {
    if (hash(c, 9) < 0.35) continue;
    const x = 470 + c * 22, sp = 160 + 260 * hash(c, 3), off = hash(c, 4) * 400;
    for (let k = 0; k < 16; k++) {
      const y = 540 + ((k * 36 + off + u * sp) % 560), fy = (y - 540) / 540;
      g.globalAlpha = a * 0.5 * fy * (0.5 + 0.5 * hash(c, k)); g.fillRect(x, y, 2, 11);
    }
  }
  g.globalAlpha = 1;
}
function drawSymbols(g, t) {
  for (const s of L.sym) {
    const p = (t - s.t0) / s.life; if (p <= 0 || p >= 1) continue;
    const dt = t - s.t0;
    g.save(); g.globalAlpha = Math.sin(Math.PI * p) ** 0.7; g.translate(s.x0 + s.vx * dt, s.y0 + s.vy * dt); g.rotate(s.rot + s.vr * dt);
    g.font = `700 ${Math.round(s.sz)}px ${FONT}`; g.fillStyle = s.col; g.shadowColor = s.col; g.shadowBlur = 12;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s.ch, 0, 0); g.restore();
  }
}
function drawLine(g, text, t0, step, t, outT, y, px) {
  const ws = splitWords(text); g.font = font(600, px);
  const sw = g.measureText(' ').width, widths = ws.map(s => g.measureText(s).width);
  let x = 960 - (widths.reduce((a, b) => a + b, 0) + sw * (ws.length - 1)) / 2;
  const out = outT ? lin(t, outT, outT + 0.18) : 0;
  ws.forEach((s, i) => {
    const e = eo3(lin(t, t0 + i * step, t0 + i * step + 0.35)), a = e * (1 - out);
    if (a > 0.003) {
      g.save(); g.globalAlpha = a; const b = (1 - e) * 14 + out * 16; if (b > 0.3) g.filter = `blur(${b.toFixed(2)}px)`;
      const q = g.createLinearGradient(0, y - px, 0, y); q.addColorStop(0, '#ffffff'); q.addColorStop(1, '#dbe6f5');
      g.fillStyle = q; g.shadowColor = 'rgba(4,22,70,0.7)'; g.shadowBlur = 30; g.fillText(s, x, y);
      g.shadowColor = 'rgba(4,22,70,0.55)'; g.shadowBlur = 6; g.shadowOffsetY = 3; g.fillText(s, x, y);
      g.shadowColor = 'rgba(255,255,255,0.5)'; g.shadowBlur = 18; g.shadowOffsetY = 0; g.fillText(s, x, y);
      g.restore();
    }
    x += widths[i] + sw;
  });
}
function drawFinale(g, t) {   // the flower moment, then (with "ending") the personal end card rising over it
  const cb = CFG.ending ? T.to + 1.15 : Infinity;
  if (t < cb) { drawFinaleScene(g, t); return; }
  const q = eio3(lin(t, cb, cb + 0.75));
  clear(BUF2); drawFinaleScene(BUF2.g, t);
  soft(g, BUF2.c, 26 * q, 1);
  reset(g); g.fillStyle = veil(0.64 * q); g.fillRect(0, 0, W, H);
  drawEndCard(g, t, cb);
}
function drawFinaleScene(g, t) {
  reset(g);
  if (L.hero) { const s = 1.04 + 0.025 * (t - T.cut3); g.save(); g.translate(960, 540); g.scale(s, s); drawCover(g, L.hero, -960, -540, W, H, 0.5); g.restore(); }
  else {
    const q = g.createLinearGradient(0, 0, 0, H), c = COL.sky;
    q.addColorStop(0, c[0]); q.addColorStop(0.45, c[1]); q.addColorStop(0.8, c[2]); q.addColorStop(1, c[3]);
    g.fillStyle = q; g.fillRect(0, 0, W, H);
    drawFlower(t); g.drawImage(L.fb2.c, 0, 0, W, H);
  }
  drawRain(g, t); drawSymbols(g, t);
  const y = 545 + L.fpx * 0.35;
  const va = eo3(lin(t, T.from - 0.15, T.from + 0.3));   // a soft dark band, so white words read on white petals
  if (va > 0) {
    g.save(); g.translate(960, y - L.fpx * 0.33); g.scale(1, 0.2);
    const r = g.createRadialGradient(0, 0, 0, 0, 0, 780);
    r.addColorStop(0, `rgba(4,14,44,${(0.6 * va).toFixed(3)})`); r.addColorStop(0.6, `rgba(4,14,44,${(0.32 * va).toFixed(3)})`); r.addColorStop(1, 'rgba(4,14,44,0)');
    g.fillStyle = r; g.fillRect(-800, -800, 1600, 1600); g.restore();
  }
  drawLine(g, TX.from, T.from, 0.1, t, T.fromOut, y, L.fpx);
  drawLine(g, TX.to, T.to, 0.15, t, null, y, L.fpx);
  if (TX.url && !CFG.ending) {
    const p = eo3(lin(t, T.to + 0.45, T.to + 0.8));
    if (p > 0) {
      g.save(); g.globalAlpha = p; g.font = font(500, 34); g.textAlign = 'center'; g.fillStyle = '#ffffff';
      g.shadowColor = 'rgba(4,22,70,0.65)'; g.shadowBlur = 16;
      g.fillText(TX.url, 960, y + (L.logo ? 176 : 78) + (1 - p) * 12); g.restore();
    }
  }
  if (L.logo) {
    const p = eo3(lin(t, T.to + 0.55, T.to + 0.9)), lh = 84, lw = lh * iw(L.logo) / ih(L.logo);
    if (p > 0) {
      const lx = 960 - lw / 2, ly = y + 40 + (1 - p) * 16;
      g.save(); g.globalAlpha = p;
      if (L.logoOpaque) { g.shadowColor = 'rgba(0,20,60,0.3)'; g.shadowBlur = 20; g.beginPath(); g.roundRect(lx, ly, lw, lh, lh * 0.22); g.fill(); g.clip(); g.shadowColor = 'transparent'; }
      g.drawImage(L.logo, lx, ly, lw, lh); g.restore();
    }
  }
}

/* ------------------------------------------------------------------ showcase styles: timeline, browser, phone, terminal */
// A chapter picks one with "style"; its texts come from the chapter itself (kind, title, desc, stack, url, points, events,
// stats) and its pictures are the cards tagged with the chapter's "tag", in list order. Times are written for the native
// length (NATIVE) and stretched to the beat with at(x).
const NATIVE = { browser: 4.4, phone: 4.4, terminal: 4.4, timeline: 6.6, carousel: 6.6, player: 6.6, quote: 4.4, services: 5.5, skills: 6.6, heatmap: 5.5 };
const SHOW = Object.keys(NATIVE);
const at = x => T.t0 + x * T.s;
function wrapLines(g, text, maxW) {
  const out = []; let line = '';
  for (const w of splitWords(text)) { const s = line ? line + ' ' + w : w; if (g.measureText(s).width > maxW && line) { out.push(line); line = w; } else line = s; }
  if (line) out.push(line);
  return out;
}
function drawSynth(g, t) {   // neon theme: a synthwave horizon, striped sun, moving grid floor and scanlines
  const hz = 710, sx = 960;
  let q = g.createLinearGradient(0, 0, 0, hz); q.addColorStop(0, '#07020f'); q.addColorStop(0.65, '#1a0634'); q.addColorStop(1, '#45104f');
  g.fillStyle = q; g.fillRect(0, 0, W, hz);
  for (let i = 0; i < 110; i++) { const a = 0.35 * hash(i, 3) * (0.5 + 0.5 * Math.sin(t * 1.4 + i)); g.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`; g.fillRect(hash(i, 1) * W, hash(i, 2) * hz * 0.85, 2, 2); }
  const sr = 190;
  const sg = g.createRadialGradient(sx, hz, 0, sx, hz, 600); sg.addColorStop(0, 'rgba(255,70,170,0.24)'); sg.addColorStop(1, 'rgba(255,70,170,0)'); g.fillStyle = sg; g.fillRect(0, 0, W, H);
  g.save(); g.beginPath(); g.arc(sx, hz, sr, Math.PI, 0); g.clip();
  q = g.createLinearGradient(0, hz - sr, 0, hz); q.addColorStop(0, '#ffd23f'); q.addColorStop(0.55, '#ff5f9e'); q.addColorStop(1, '#b0157a');
  g.globalAlpha = 0.5; g.fillStyle = q; g.fillRect(sx - sr, hz - sr, 2 * sr, sr); g.globalAlpha = 1; g.fillStyle = '#2a0840';
  for (let k = 0; k < 8; k++) { const yy = hz - sr * 0.5 + k * 20 + ((t * 16) % 20); g.fillRect(sx - sr, yy, 2 * sr, 2 + k * 1.3); }
  g.restore();
  q = g.createLinearGradient(0, hz, 0, H); q.addColorStop(0, '#1c0430'); q.addColorStop(1, '#06010c'); g.fillStyle = q; g.fillRect(0, hz, W, H - hz);
  g.save(); g.strokeStyle = 'rgba(255,61,242,0.5)'; g.lineWidth = 2; g.shadowColor = '#ff3df2'; g.shadowBlur = 10;
  g.beginPath();
  for (let i = -26; i <= 26; i++) { g.moveTo(sx + i * 18, hz); g.lineTo(sx + i * 260, H + 40); }
  const ph = (t * 0.55) % 1;
  for (let k = 0; k < 16; k++) { const z = k + 1 - ph, y = hz + 330 / z; if (y < H + 4 && y > hz) { g.moveTo(0, y); g.lineTo(W, y); } }
  g.stroke(); g.restore();
  g.fillStyle = 'rgba(255,120,230,0.85)'; g.fillRect(0, hz - 1, W, 2);
  g.fillStyle = 'rgba(7,2,15,0.45)'; g.fillRect(0, 0, W, H);   // keep the scene behind the content
  g.fillStyle = 'rgba(0,0,0,0.13)'; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);   // scanlines
}
function drawCRT(g, t) {   // terminal theme: phosphor grid, a rolling bright band, scanlines and dark tube corners
  g.save(); g.strokeStyle = 'rgba(51,255,136,0.07)'; g.lineWidth = 1; g.beginPath();
  for (let x = 0; x <= W; x += 48) { g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); }
  for (let y = 0; y <= H; y += 48) { g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); }
  g.stroke(); g.restore();
  const by = ((t * 240) % (H + 500)) - 250, q = g.createLinearGradient(0, by - 160, 0, by + 160);
  q.addColorStop(0, 'rgba(51,255,136,0)'); q.addColorStop(0.5, 'rgba(51,255,136,0.07)'); q.addColorStop(1, 'rgba(51,255,136,0)'); g.fillStyle = q; g.fillRect(0, by - 160, W, 320);
  const gl = g.createRadialGradient(960, 540, 0, 960, 540, 900); gl.addColorStop(0, 'rgba(51,255,136,0.08)'); gl.addColorStop(1, 'rgba(51,255,136,0)'); g.fillStyle = gl; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(0,0,0,0.22)'; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
  const vg = g.createRadialGradient(960, 540, 520, 960, 540, 1200); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
}
function drawAurora(g, t) {   // aurora theme: stars and slow green / teal / violet ribbons, blurred at half size
  for (let i = 0; i < 140; i++) { const a = 0.5 * hash(i, 5) * (0.55 + 0.45 * Math.sin(t * 1.3 + i)); g.fillStyle = `rgba(220,235,255,${a.toFixed(3)})`; g.fillRect(hash(i, 6) * W, hash(i, 7) * H * 0.9, 2, 2); }
  const A = L.aur || (L.aur = surf(W / 2, H / 2)), a = A.g; reset(a); a.clearRect(0, 0, W / 2, H / 2);
  a.setTransform(0.5, 0, 0, 0.5, 0, 0); a.lineCap = 'round';
  [['#34d399', 330, 0.0, 0.55], ['#22d3ee', 420, 1.9, 0.45], ['#a78bfa', 250, 3.7, 0.4]].forEach(([c, base, ph, al], k) => {
    a.beginPath();
    for (let x = -100; x <= W + 100; x += 40) { const y = base + 70 * Math.sin(x * 0.0032 + t * (0.35 + k * 0.08) + ph) + 40 * Math.sin(x * 0.0071 - t * 0.5 + ph * 2); x === -100 ? a.moveTo(x, y) : a.lineTo(x, y); }
    a.strokeStyle = hexA(c, al); a.lineWidth = 120 + 40 * Math.sin(t * 0.7 + k); a.stroke();
  });
  g.save(); g.globalCompositeOperation = 'lighter'; g.filter = 'blur(26px)'; g.globalAlpha = 0.85; g.drawImage(A.c, 0, 0, W, H); g.restore();
  const fl = g.createLinearGradient(0, H * 0.7, 0, H); fl.addColorStop(0, 'rgba(3,10,24,0)'); fl.addColorStop(1, 'rgba(3,10,24,0.7)'); g.fillStyle = fl; g.fillRect(0, 0, W, H);
}
function drawPaper(g, t) {   // paper theme: riso ink blobs, halftone dots and paper fibres
  g.save(); g.globalCompositeOperation = 'multiply';
  for (const [x, y, r, c] of [[300 + 30 * Math.sin(t * 0.3), 860, 520, hexA(COL.accent, 0.22)], [1640 + 30 * Math.cos(t * 0.25), 180, 560, hexA(COL.orb[1] || COL.accent, 0.18)]]) {
    const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(0.7, c); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  }
  if (!L.paperTex) {   // built once: halftone field + fibres
    const P = surf(W, H), p = P.g, r = rng(808);
    for (let y = 0; y < H; y += 14) for (let x = (y / 14) % 2 ? 7 : 0; x < W; x += 14) { const rad = 0.6 + 2.2 * Math.max(0, (x + y) / (W + H) - 0.35); p.fillStyle = 'rgba(60,50,40,0.22)'; p.beginPath(); p.arc(x, y, rad, 0, 7); p.fill(); }
    for (let i = 0; i < 2600; i++) { const x = r() * W, y = r() * H, l = 4 + r() * 18, an = r() * 6.28; p.strokeStyle = `rgba(90,75,55,${(0.05 + r() * 0.08).toFixed(3)})`; p.lineWidth = 0.7; p.beginPath(); p.moveTo(x, y); p.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); p.stroke(); }
    L.paperTex = P.c;
  }
  g.drawImage(L.paperTex, 0, 0); g.restore();
}
function drawArt(g, t) { if (TH.art === 'synth') drawSynth(g, t); else if (TH.art === 'crt') drawCRT(g, t); else if (TH.art === 'aurora') drawAurora(g, t); else if (TH.art === 'paper') drawPaper(g, t); }
function stageBg(g, t, dotA = 0.5) {
  g.fillStyle = TH.bg; g.fillRect(0, 0, W, H);
  if (TH.art) drawArt(g, t); else drawDots(g, t, dotA * TH.dotA);
}
function showBg(g, t) {   // the stage: the theme's background and two soft glows in the chapter's orb colours
  stageBg(g, t, 0.5);
  const c = COL.orb;
  for (const [x, y, col, r] of [[220, 1000, c[0], 950], [1760, 90, c[2] || c[1], 1050]]) {
    const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, hexA(col, TH.light ? 0.38 : 0.3)); q.addColorStop(1, hexA(col, 0)); g.fillStyle = q; g.fillRect(0, 0, W, H);
  }
}
function card(g, img, x, y, w, h, r = 18, fy = 0) {   // a rounded picture with a soft shadow and a thin light rim
  g.save();
  if (TH.hard) { g.shadowColor = `rgba(${TH.ink},0.9)`; g.shadowBlur = 0; g.shadowOffsetX = 9; g.shadowOffsetY = 9; }
  else { g.shadowColor = `rgba(0,0,0,${TH.shadow})`; g.shadowBlur = 40; g.shadowOffsetY = 18; }
  g.fillStyle = '#111'; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.shadowColor = 'transparent';
  g.clip(); drawCover(g, img, x, y, w, h, fy); g.restore();
  g.save(); g.strokeStyle = TH.hard ? ink(0.9) : TH.light ? 'rgba(22,24,32,0.08)' : 'rgba(255,255,255,0.22)'; g.lineWidth = TH.hard ? 3 : 2; g.beginPath(); g.roundRect(x, y, w, h, r); g.stroke(); g.restore();
}
function chips(g, list, x, y, maxW, t0, t) {   // tech pills that pop in one by one, wrapping onto new rows
  g.font = font(500, 22); let cx = x, cy = y;
  list.forEach((s, j) => {
    const w = g.measureText(s).width + 40;
    if (cx + w > x + maxW && cx > x) { cx = x; cy += 60; }
    const p = clamp((t - t0 - j * 0.09) / 0.32);
    if (p > 0) {
      const k = eoBack(p);
      g.save(); g.translate(cx + w / 2, cy + 23); g.scale(k, k); g.globalAlpha = clamp(p * 2);
      g.fillStyle = hexA(COL.accent, 0.14); g.strokeStyle = hexA(COL.accent, 0.85); g.lineWidth = 2;
      g.beginPath(); g.roundRect(-w / 2, -23, w, 46, 23); g.fill(); g.stroke();
      g.fillStyle = ink(0.95); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 0, 1); g.restore();
    }
    cx += w + 14;
  });
  return cy + 46;
}
function panel(g, t, x, y, w, o = {}) {   // eyebrow, title, description and stack chips for one app
  const ch = CH;
  if (ch.kind) {
    g.save(); g.font = font(600, 22); g.letterSpacing = '5px'; g.fillStyle = COL.accent;
    typeText(g, ch.kind.toUpperCase(), at(0.3), Math.min(0.03, 0.5 / graphemes(ch.kind).length), t, x, y, 22, COL.accent); g.restore();
  }
  const tp = fitPx(ch.title || '', 700, o.titlePx || 88, w);
  g.font = font(700, tp); let tx = x;
  splitWords(ch.title || '').forEach((s, i) => {
    const e = eo3(lin(t, at(0.5 + i * 0.12), at(0.92 + i * 0.12))), ww = g.measureText(s + ' ').width;
    if (e > 0) { g.save(); g.globalAlpha = e; if (e < 0.98) g.filter = `blur(${((1 - e) * 12).toFixed(1)}px)`; g.fillStyle = ink(); g.fillText(s, tx + (1 - e) * 30, y + 26 + tp * 0.9); g.restore(); }
    tx += ww;
  });
  let yy = y + 26 + tp * 0.9 + 30;
  if (ch.desc && !o.noDesc) {
    g.font = font(400, 27); const lines = wrapLines(g, ch.desc, w);
    lines.forEach((s, i) => {
      const e = eo3(lin(t, at(0.95 + i * 0.12), at(1.35 + i * 0.12)));
      if (e > 0) { g.save(); g.globalAlpha = e; g.fillStyle = TH.ink2; g.fillText(s, x, yy + 30 + (1 - e) * 14); g.restore(); }
      yy += 40;
    });
    yy += 26;
  }
  if (ch.stack?.length) yy = chips(g, ch.stack, x, o.chipsY || yy, w, at(o.chipsAt || 1.45), t);
  return yy;
}
function buildShow(B, users) {
  const mine = users.filter(c => c.tag && c.tag === B.tag);
  L.show = { shots: mine, clips: CLIPS[B.tag] || [] };
}
function buildTimeline(B, users) {
  const ch = B.ch || {}, byTag = tag => users.find(c => c.tag === tag);
  L.tl = { events: (ch.events || []).map(e => ({ ...e, img: e.tag ? byTag(e.tag)?.img : null })), stats: ch.stats || [] };
}
function drawBrowser(g, t) {
  reset(g); showBg(g, t);
  const S = L.show, main = S.shots[0], extra = S.shots[1], e = eoX(lin(t, at(0), at(0.75)));
  const wx = 100, wy = 200, ww = 1080, wh = 700, bar = 50;
  g.save(); g.globalAlpha = clamp(e * 1.6);
  g.translate(wx + ww / 2, wy + wh / 2 + (1 - e) * 520); g.rotate((1 - e) * -0.06); g.scale(mix(0.85, 1, e), mix(0.85, 1, e)); g.translate(-(wx + ww / 2), -(wy + wh / 2));
  g.shadowColor = `rgba(0,0,0,${TH.shadow})`; g.shadowBlur = 60; g.shadowOffsetY = 26; g.fillStyle = TH.light ? '#ffffff' : '#15161c';
  g.beginPath(); g.roundRect(wx, wy, ww, wh, 20); g.fill(); g.shadowColor = 'transparent';
  g.save(); g.beginPath(); g.roundRect(wx, wy, ww, wh, 20); g.clip();
  g.fillStyle = TH.light ? '#eceef3' : '#1d1e26'; g.fillRect(wx, wy, ww, bar);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(wx + 28 + i * 22, wy + bar / 2, 7, 0, 7); g.fill(); });
  const ux = wx + 120, uw = ww - 240;
  g.fillStyle = TH.light ? '#ffffff' : '#0e0f14'; g.beginPath(); g.roundRect(ux, wy + 10, uw, bar - 20, 15); g.fill();
  g.fillStyle = '#7d8190'; g.beginPath(); g.roundRect(ux + 16, wy + bar / 2 - 5, 10, 9, 2); g.fill();
  g.strokeStyle = '#7d8190'; g.lineWidth = 2; g.beginPath(); g.arc(ux + 21, wy + bar / 2 - 5, 4, Math.PI, 0); g.stroke();
  const url = CH.url || '', ust = Math.min(0.045, 0.7 / Math.max(1, graphemes(url).length)), uEnd = at(0.45) + graphemes(url).length * ust;
  g.font = font(500, 19); g.fillStyle = TH.light ? '#3b3f4c' : '#d9dbe3'; typeText(g, url, at(0.45), ust, t, ux + 38, wy + bar / 2 + 7, 19, COL.accent);
  const py = wy + bar, ph = wh - bar;
  g.fillStyle = TH.light ? '#f7f7f9' : '#0b0c10'; g.fillRect(wx, py, ww, ph);
  const load = lin(t, uEnd, uEnd + 0.3);
  if (load > 0 && load < 1) { g.fillStyle = COL.accent; g.fillRect(wx, py, ww * eo3(load), 4); }
  if (main && t > uEnd + 0.15) {
    const a = eo3(lin(t, uEnd + 0.15, uEnd + 0.5)), sh = ww * ih(main.img) / iw(main.img);
    g.globalAlpha = a;
    if (sh > ph * 1.15) {   // a tall page scrolls
      const sc = eio3(lin(t, uEnd + 0.6, at(4.2))) * Math.min(sh - ph, ph * 1.2);
      g.drawImage(main.img, 0, (ih(main.img) * sc) / sh, iw(main.img), ih(main.img) * ph / sh, wx, py, ww, ph);
    } else { const z = 1 + 0.05 * lin(t, uEnd, at(4.4)); g.save(); g.translate(wx + ww / 2, py + ph / 2); g.scale(z, z); drawCover(g, main.img, -ww / 2, -ph / 2, ww, ph, 0); g.restore(); }
  }
  g.restore(); g.restore();
  if (extra) {   // a second picture floats over the window's corner
    const p = clamp((t - at(1.6)) / 0.45);
    if (p > 0) {
      const asp = iw(extra.img) / ih(extra.img), cw = asp < 1 ? 270 : 440, chh = cw / asp, k = eoBack(p);
      g.save(); g.globalAlpha = clamp(p * 2); g.translate(wx + ww - 170, wy + wh - chh / 2 + 50 + 6 * Math.sin(t * 2)); g.rotate(0.06 + (1 - p) * 0.2); g.scale(k, k);
      card(g, extra.img, -cw / 2, -chh / 2, cw, chh, 22, 0); g.restore();
    }
  }
  panel(g, t, 1260, 300, 560);
}
function drawPhone(g, img, cx, cy, w, h, scrollP) {
  const r = w * 0.16, b = 13;
  g.save(); g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 50; g.shadowOffsetY = 24;
  g.fillStyle = '#0b0b0e'; g.beginPath(); g.roundRect(cx - w / 2, cy - h / 2, w, h, r); g.fill(); g.shadowColor = 'transparent';
  g.strokeStyle = '#34343e'; g.lineWidth = 3; g.stroke();
  const sx = cx - w / 2 + b, sy = cy - h / 2 + b, sw = w - 2 * b, sh = h - 2 * b;
  g.save(); g.beginPath(); g.roundRect(sx, sy, sw, sh, r - b); g.clip();
  if (img) {
    const fullH = sw * ih(img) / iw(img);
    if (fullH > sh * 1.08) { const off = (fullH - sh) * scrollP; g.drawImage(img, 0, ih(img) * off / fullH, iw(img), ih(img) * sh / fullH, sx, sy, sw, sh); }
    else drawCover(g, img, sx, sy, sw, sh, 0);
  } else { g.fillStyle = '#111'; g.fillRect(sx, sy, sw, sh); }
  const gl = g.createLinearGradient(sx, sy, sx + sw, sy + sh); gl.addColorStop(0, 'rgba(255,255,255,0.12)'); gl.addColorStop(0.4, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(sx, sy, sw, sh);
  g.restore();
  g.fillStyle = '#000'; g.beginPath(); g.roundRect(cx - w * 0.16, sy + 14, w * 0.32, 30, 15); g.fill();
  g.restore();
}
function drawPhones(g, t) {
  reset(g); showBg(g, t);
  const shots = L.show.shots.slice(0, 3), n = Math.max(1, shots.length);
  const spots = n === 1 ? [[1420, 560, 0.04]] : n === 2 ? [[1260, 590, -0.07], [1600, 520, 0.06]] : [[1150, 610, -0.08], [1440, 540, 0.02], [1720, 620, 0.09]];
  const pw = n === 3 ? 300 : 340, phh = pw * 2.1;
  spots.forEach(([x, y, rot], i) => {
    const p = eoX(lin(t, at(0.15 + i * 0.2), at(0.9 + i * 0.2))); if (p <= 0) return;
    const bob = 9 * Math.sin(t * 2.1 + i * 1.7);
    g.save(); g.globalAlpha = clamp(p * 1.5); g.translate(x, y + (1 - p) * 760 + bob); g.rotate(rot + (1 - p) * 0.25);
    drawPhone(g, shots[i]?.img, 0, 0, pw, phh, eio3(lin(t, at(1.2 + i * 0.3), at(4.2)))); g.restore();
  });
  panel(g, t, 150, 290, 700);
}
function drawTerminal(g, t) {
  reset(g); showBg(g, t);
  const shot = L.show.shots[0], e = eoX(lin(t, at(0.1), at(0.8)));
  if (shot) {   // the app itself, tilted, on the right
    const p = eoX(lin(t, at(0.25), at(1.0))), cw = 860, chh = Math.min(540, cw * ih(shot.img) / iw(shot.img));
    const q = g.createRadialGradient(1440, 540, 0, 1440, 540, 640); q.addColorStop(0, hexA(COL.orb[0], 0.32 * p)); q.addColorStop(1, hexA(COL.orb[0], 0)); g.fillStyle = q; g.fillRect(0, 0, W, H);
    g.save(); g.globalAlpha = clamp(p * 1.5); g.translate(1440 + (1 - p) * 500, 540 + 6 * Math.sin(t * 1.6)); g.transform(1, -0.05, 0.05, 1, 0, 0); g.rotate(0.02);
    card(g, shot.img, -cw / 2, -chh / 2, cw, chh, 18, 0); g.restore();
  }
  panel(g, t, 110, 130, 820, { titlePx: 72, noDesc: true, chipsY: 840, chipsAt: 2.6 });
  const tx = 110, ty = 300, tw = 880, th = 500;
  g.save(); g.globalAlpha = clamp(e * 1.5); g.translate(-(1 - e) * 420, 0);
  g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 50; g.shadowOffsetY = 22; g.fillStyle = 'rgba(12,13,18,0.94)';
  g.beginPath(); g.roundRect(tx, ty, tw, th, 18); g.fill(); g.shadowColor = 'transparent';
  g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = '#1a1b22'; g.beginPath(); g.roundRect(tx, ty, tw, 46, [18, 18, 0, 0]); g.fill();
  ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(tx + 26 + i * 22, ty + 23, 7, 0, 7); g.fill(); });
  g.font = font(500, 18); g.fillStyle = '#8b8f9c'; g.textAlign = 'center'; g.fillText(CH.term || (CH.title || '') + ' — features', tx + tw / 2, ty + 29); g.textAlign = 'left';
  g.font = '500 25px Menlo, "SF Mono", Consolas, monospace';
  const pts = CH.points || [];
  pts.forEach((s, i) => {
    const t0 = at(0.75 + i * 0.62), st = Math.min(0.022, 0.42 / Math.max(1, graphemes(s).length)), y = ty + 110 + i * 82;
    if (t < t0 - 0.05) return;
    const done = t > t0 + graphemes(s).length * st;
    g.fillStyle = done ? '#4ade80' : COL.accent; g.fillText(done ? '✓' : '›', tx + 34, y);
    g.fillStyle = '#e8e9ef';
    const words = wrapLines(g, s, tw - 120);
    let used = 0;
    words.slice(0, 2).forEach((ln, k) => {
      const tl = t0 + used * st; used += graphemes(ln).length + 1;
      if (t >= tl) typeText(g, ln, tl, st, t, tx + 72, y + k * 34, 25, i === pts.length - 1 && k === Math.min(1, words.length - 1) ? COL.accent : 'rgba(0,0,0,0)');
    });
  });
  g.restore();
}
// carousel: app mockups (or any pictures) one at a time in a 3D carousel, each fully visible with its caption
function carouselPos(t, n) {   // the active card as a float: 0 → n-1, one step per segment
  const seg = 5.4 / n; let act = 0;
  for (let k = 1; k < n; k++) act += eio3(lin(t, at(0.6 + k * seg - 0.28), at(0.6 + k * seg + 0.28)));
  return { act, seg };
}
function drawCarousel(g, t) {
  reset(g); showBg(g, t);
  const shots = L.show.shots.slice(0, 5), n = shots.length, cx = 1330, cy = 500;
  if (n) {
    const { act } = carouselPos(t, n);
    const halo = g.createRadialGradient(cx, cy, 0, cx, cy, 560); halo.addColorStop(0, hexA(COL.accent, 0.22)); halo.addColorStop(1, hexA(COL.accent, 0));
    g.fillStyle = halo; g.fillRect(0, 0, W, H);
    const order = shots.map((_, i) => i).sort((a, b) => Math.abs(b - act) - Math.abs(a - act));
    for (const i of order) {
      const d = i - act, ad = Math.min(Math.abs(d), 1.6), side = Math.sign(d);
      const enter = eoX(lin(t, at(0.05 + i * 0.12), at(0.85 + i * 0.12))); if (enter <= 0) continue;
      const asp = iw(shots[i].img) / ih(shots[i].img), h = 540, w = Math.min(760, h * asp);
      const sc = 1 - 0.27 * ad, sq = 1 - 0.2 * Math.min(ad, 1);
      const far = clamp((2 - Math.abs(d)) / 0.7);   // cards two steps away fade out, so they never reach the text
      if (far <= 0) continue;
      g.save(); g.globalAlpha = clamp(enter * 1.5) * (1 - 0.35 * Math.min(ad, 1.4)) * far;
      g.translate(cx + side * Math.min(ad, 1.25) * 330 + (1 - enter) * 950, cy + 8 * Math.sin(t * 1.7 + i));
      g.transform(sq, -0.07 * side * Math.min(ad, 1), 0, 1, 0, 0); g.scale(sc, sc);
      card(g, shots[i].img, -w / 2, -h / 2, w, h, 28, 0.3);
      if (ad > 0.04) { g.fillStyle = veil(0.5 * Math.min(ad, 1)); g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 28); g.fill(); }
      g.restore();
    }
    const caps = CH.captions || [], ca = eo3(lin(t, at(0.75), at(1.15)));
    caps.slice(0, n).forEach((c, i) => {
      const a = clamp(1 - Math.abs(i - act) * 2.2) * ca; if (a <= 0.01) return;
      g.save(); g.globalAlpha = a; g.font = font(600, 32); g.textAlign = 'center'; g.fillStyle = ink();
      g.shadowColor = TH.light ? 'transparent' : 'rgba(0,0,0,0.6)'; g.shadowBlur = 14; g.fillText(c, cx, cy + 338 + (1 - a) * 12); g.restore();
    });
    const dx = cx - (n * 34) / 2;
    for (let i = 0; i < n; i++) {
      const on = clamp(1 - Math.abs(i - act)), w = 12 + on * 22;
      g.save(); g.globalAlpha = ca; g.fillStyle = on > 0.5 ? COL.accent : ink(0.3);
      g.beginPath(); g.roundRect(dx + i * 34 + (34 - w) / 2, cy + 372, w, 10, 5); g.fill(); g.restore();
    }
  }
  panel(g, t, 130, 290, 620);
}
// player: real footage from the user's films in a video player, with "Now playing", a progress bar and an episode strip
function drawPlayer(g, t) {
  reset(g); showBg(g, t);
  const S = L.show, clips = S.clips, n = Math.max(1, clips.length), seg = 5.9 / n, start = at(0.45);
  const px = 700, py = 120, pw = 1120, ph = 630, e = eoX(lin(t, at(0), at(0.7)));
  const k = clamp(Math.floor((t - start) / seg), 0, n - 1), c0 = start + k * seg, ct = Math.max(0, t - c0), c = clips[k];
  const glow = g.createRadialGradient(px + pw / 2, py + ph / 2, 0, px + pw / 2, py + ph / 2, 760);
  glow.addColorStop(0, hexA(COL.accent, 0.2 * e)); glow.addColorStop(1, hexA(COL.accent, 0)); g.fillStyle = glow; g.fillRect(0, 0, W, H);
  g.save(); g.globalAlpha = clamp(e * 1.4);
  g.translate(px + pw / 2 + (1 - e) * 420, py + ph / 2); g.scale(mix(0.88, 1, e), mix(0.88, 1, e)); g.translate(-(px + pw / 2), -(py + ph / 2));
  g.shadowColor = 'rgba(0,0,0,0.65)'; g.shadowBlur = 60; g.shadowOffsetY = 26; g.fillStyle = '#000';
  g.beginPath(); g.roundRect(px, py, pw, ph, 22); g.fill(); g.shadowColor = 'transparent';
  g.save(); g.beginPath(); g.roundRect(px, py, pw, ph, 22); g.clip();
  if (c && t >= start) g.drawImage(c.frames[Math.min(c.n - 1, Math.floor(ct * c.fps))], px, py, pw, ph);
  else if (S.shots[0]) { drawCover(g, S.shots[0].img, px, py, pw, ph, 0.3); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(px, py, pw, ph); }
  if (t >= start && ct < 0.2) { g.fillStyle = `rgba(0,0,0,${(0.85 * (1 - ct / 0.2)).toFixed(3)})`; g.fillRect(px, py, pw, ph); }   // a dip on every cut
  const sh = g.createLinearGradient(0, py + ph * 0.62, 0, py + ph); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.78)');
  g.fillStyle = sh; g.fillRect(px, py, pw, ph);
  if (c && t >= start) {
    const ta = eo3(clamp(ct / 0.35));
    g.save(); g.globalAlpha = ta; g.font = font(700, 17); g.letterSpacing = '4px'; g.fillStyle = COL.accent; g.fillText('NOW PLAYING', px + 36, py + ph - 92); g.restore();
    g.save(); g.globalAlpha = ta; g.font = font(700, 36); g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 12;
    g.fillText(c.title || '', px + 36 + (1 - ta) * 20, py + ph - 50); g.restore();
    const bx = px + 36, bw = pw - 72, by = py + ph - 26, pr = clamp(ct / seg);
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.roundRect(bx, by, bw, 6, 3); g.fill();
    g.fillStyle = COL.accent; g.beginPath(); g.roundRect(bx, by, Math.max(6, bw * pr), 6, 3); g.fill();
    g.beginPath(); g.arc(bx + bw * pr, by + 3, 9, 0, 7); g.fill();
  }
  const pb = lin(t, start - 0.3, start + 0.25);   // the play button: pulses, then pops away as the film starts
  if (pb < 1) {
    const r = 64 * (1 + 0.06 * Math.sin(t * 9)) * (1 + 0.5 * eo3(pb)), a = 1 - pb;
    g.save(); g.globalAlpha = a * clamp(e * 1.4); g.translate(px + pw / 2, py + ph / 2);
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.fillStyle = '#0b0b0e'; g.beginPath(); g.moveTo(-r * 0.28, -r * 0.4); g.lineTo(r * 0.45, 0); g.lineTo(-r * 0.28, r * 0.4); g.closePath(); g.fill(); g.restore();
  }
  g.restore(); g.restore();
  const thumbs = S.shots.slice(0, 5), tw = 196, th = 110, gap = 20;   // the episode strip under the player
  const sx = px + (pw - (thumbs.length * tw + (thumbs.length - 1) * gap)) / 2, active = c ? c.thumb : -1;
  thumbs.forEach((s, i) => {
    const p = clamp((t - at(0.95 + i * 0.08)) / 0.4); if (p <= 0) return;
    const on = t >= start && i === active, x = sx + i * (tw + gap), y = py + ph + 46 - (on ? 10 : 0), kk = eoBack(p);
    g.save(); g.globalAlpha = clamp(p * 2); g.translate(x + tw / 2, y + th / 2); g.scale(kk, kk);
    card(g, s.img, -tw / 2, -th / 2, tw, th, 12, 0.3);
    if (on) { g.strokeStyle = COL.accent; g.lineWidth = 4; g.beginPath(); g.roundRect(-tw / 2 - 3, -th / 2 - 3, tw + 6, th + 6, 14); g.stroke(); }
    else { g.fillStyle = veil(0.45); g.beginPath(); g.roundRect(-tw / 2, -th / 2, tw, th, 12); g.fill(); }
    g.restore();
  });
  panel(g, t, 110, 300, 520);
}
function drawTimeline(g, t) {
  reset(g); g.fillStyle = TH.bg; g.fillRect(0, 0, W, H); if (TH.art) drawArt(g, t);
  g.globalAlpha = 0.16; g.drawImage(L.grid, -110 + 20 * Math.sin(t * 0.4), -110 - (t - T.t0) * 6); g.globalAlpha = 1;
  const glow = g.createRadialGradient(260, 760, 0, 260, 760, 900); glow.addColorStop(0, hexA(COL.accent, 0.22)); glow.addColorStop(1, hexA(COL.accent, 0)); g.fillStyle = glow; g.fillRect(0, 0, W, H);
  const tl = L.tl, port = L.portrait, x0 = port ? 600 : 170, x1 = 1830, ly = 610;
  if (port) {   // the person, sliding in from the left
    const p = eoX(lin(t, at(0.05), at(0.9))), ph = 1000, pw = ph * iw(port) / ih(port);
    g.save(); g.globalAlpha = clamp(p * 1.4); g.drawImage(port, 30 - (1 - p) * 320, H - ph + 20, pw, ph); g.restore();
  }
  g.save(); g.font = font(600, 22); g.letterSpacing = '6px'; g.fillStyle = COL.accent;
  typeText(g, (CH.eyebrow || 'THE JOURNEY').toUpperCase(), at(0.2), 0.035, t, x0, 170, 22, COL.accent); g.restore();
  const tp = fitPx(CH.title || '', 700, 70, x1 - x0); g.font = font(700, tp); let tx = x0;
  splitWords(CH.title || '').forEach((s, i) => {
    const e = eo3(lin(t, at(0.45 + i * 0.12), at(0.9 + i * 0.12))), ww = g.measureText(s + ' ').width;
    if (e > 0) { g.save(); g.globalAlpha = e; if (e < 0.98) g.filter = `blur(${((1 - e) * 12).toFixed(1)}px)`; g.fillStyle = ink(); g.fillText(s, tx + (1 - e) * 26, 238); g.restore(); }
    tx += ww;
  });
  const n = Math.max(1, tl.events.length), lp = eio3(lin(t, at(0.6), at(4.7)));
  g.fillStyle = ink(0.12); g.fillRect(x0, ly - 1, x1 - x0, 2);
  const lg = g.createLinearGradient(x0, 0, x1, 0); lg.addColorStop(0, COL.accent); lg.addColorStop(1, COL.orb[2] || COL.orb[1]);
  g.save(); g.shadowColor = COL.accent; g.shadowBlur = 18; g.fillStyle = lg; g.fillRect(x0, ly - 2, (x1 - x0) * lp, 4); g.restore();
  tl.events.forEach((ev, i) => {
    const cx = x0 + (i + 0.5) * (x1 - x0) / n, te = at(0.6) + (i + 0.5) / n * (at(4.7) - at(0.6)) - 0.1;
    const p = clamp((t - te) / 0.45); if (p <= 0) return;
    const e = eo3(p), k = eoBack(p);
    const ring = clamp((t - te) / 0.8);
    if (ring < 1) { g.save(); g.strokeStyle = hexA(COL.accent, 0.8 * (1 - ring)); g.lineWidth = 3; g.beginPath(); g.arc(cx, ly, 12 + 30 * ring, 0, 7); g.stroke(); g.restore(); }
    g.save(); g.shadowColor = COL.accent; g.shadowBlur = 20; g.fillStyle = COL.accent; g.beginPath(); g.arc(cx, ly, 11 * k, 0, 7); g.fill();
    g.fillStyle = TH.bg; g.beginPath(); g.arc(cx, ly, 4.5 * k, 0, 7); g.fill(); g.restore();
    if (ev.img) {
      const cw = 236, chh = Math.min(150, cw * ih(ev.img) / iw(ev.img)), pp = clamp((t - te - 0.08) / 0.45), kk = eoBack(pp);
      if (pp > 0) { g.save(); g.globalAlpha = clamp(pp * 2); g.translate(cx, 422 + (1 - pp) * 40 + 4 * Math.sin(t * 1.8 + i)); g.rotate((i % 2 ? 0.035 : -0.035)); g.scale(kk, kk); card(g, ev.img, -cw / 2, -chh / 2, cw, chh, 14, 0.2); g.restore(); }
    }
    g.save(); g.globalAlpha = e; g.textAlign = 'center';
    const yg = g.createLinearGradient(0, 500, 0, 560); yg.addColorStop(0, ink()); yg.addColorStop(1, COL.accent);
    g.font = font(800, 58); g.fillStyle = yg; g.fillText(ev.year || '', cx, 568 - (1 - e) * 24);
    g.font = font(600, 29); g.fillStyle = ink(); g.fillText(ev.title || '', cx, 676 + (1 - e) * 16);
    g.font = font(400, 21); g.fillStyle = TH.ink2;
    wrapLines(g, ev.sub || '', (x1 - x0) / n - 34).slice(0, 3).forEach((s, j) => g.fillText(s, cx, 712 + j * 29 + (1 - e) * 16));
    g.restore();
  });
  let sx = x0;
  tl.stats.forEach((st, j) => {
    const t0 = at(4.85 + j * 0.16), p = clamp((t - t0) / 0.4); if (p <= 0) { return; }
    const v = String(st.value), num = /^\d+$/.test(v) && +v < 1000 ? Math.round(+v * eo3(clamp((t - t0) / 0.7))) : v;
    g.save(); g.globalAlpha = eo3(p); g.font = font(800, 54); g.fillStyle = COL.accent; g.fillText(String(num), sx, 930 + (1 - p) * 20);
    const vw = g.measureText(v).width; g.font = font(500, 22); g.fillStyle = TH.ink3; g.fillText(st.label || '', sx, 966 + (1 - p) * 20);
    const lw = g.measureText(st.label || '').width; g.restore();
    sx += Math.max(vw, lw) + 90;
  });
}

/* ------------------------------------------------------------------ profile styles: quote, services, skills, heatmap */
function eyebrowTitle(g, t, x, y, px = 72) {   // the small typed eyebrow and the big title most profile beats open with
  if (CH.kind) { g.save(); g.font = font(600, 22); g.letterSpacing = '6px'; g.fillStyle = COL.accent; typeText(g, CH.kind.toUpperCase(), at(0.15), Math.min(0.03, 0.5 / graphemes(CH.kind).length), t, x, y, 22, COL.accent); g.restore(); }
  const tp = fitPx(CH.title || '', 800, px, W - 2 * x); g.font = font(800, tp); let tx = x;
  splitWords(CH.title || '').forEach((s, i) => {
    const e = eo3(lin(t, at(0.3 + i * 0.1), at(0.72 + i * 0.1))), ww = g.measureText(s + ' ').width;
    if (e > 0) { g.save(); g.globalAlpha = e; if (e < 0.98) g.filter = `blur(${((1 - e) * 12).toFixed(1)}px)`; g.fillStyle = ink(); g.fillText(s, tx + (1 - e) * 26, y + 20 + tp * 0.92); g.restore(); }
    tx += ww;
  });
  return y + 20 + tp * 0.92;
}
function drawQuote(g, t) {   // kinetic type: each word rises out of its line, highlighted words glow in the accent
  reset(g); showBg(g, t);
  const text = CH.quote || '', hl = (CH.highlight || []).map(s => s.toLowerCase());
  let px = 132, lines;   // as big as fits in at most 3 lines, 1500 px wide
  for (; px > 48; px -= 6) { g.font = font(800, px); lines = wrapLines(g, text, 1500); if (lines.length <= 3 && lines.every(l => g.measureText(l).width <= 1500)) break; }
  g.font = font(800, px);
  const lh = px * 1.12, y0 = 540 - (lines.length * lh) / 2 + px * 0.8;
  const words = splitWords(text), step = Math.min(0.16, 2.1 / Math.max(1, words.length));
  const qm = eoBack(clamp((t - at(0.05)) / 0.5));
  if (qm > 0) { g.save(); g.globalAlpha = 0.9 * clamp(qm); g.font = font(800, 320); g.fillStyle = hexA(COL.accent, 0.35); g.textAlign = 'center'; g.translate(150, y0 - px * 0.2); g.scale(qm, qm); g.fillText('“', 0, 120); g.restore(); }
  let wi = 0;
  lines.forEach((ln, li) => {
    g.font = font(800, px); const ws = splitWords(ln), sw = g.measureText(' ').width;
    let x = 960 - g.measureText(ln).width / 2; const y = y0 + li * lh;
    ws.forEach(w => {
      const t0 = at(0.35) + wi * step, e = eoX(lin(t, t0, t0 + 0.5)), ww = g.measureText(w).width, hot = hl.includes(w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''));
      if (e > 0) {
        g.save(); g.beginPath(); g.rect(x - 10, y - px * 1.0, ww + 20, px * 1.3); g.clip();
        g.translate(0, (1 - e) * px * 1.05);
        if (hot) { const q = g.createLinearGradient(x, 0, x + ww, 0); q.addColorStop(0, COL.accent); q.addColorStop(1, COL.orb[2] || COL.orb[1]); g.fillStyle = q; g.shadowColor = hexA(COL.accent, 0.6); g.shadowBlur = 30; }
        else g.fillStyle = ink();
        g.fillText(w, x, y); g.restore();
        if (hot) { const u = eo3(lin(t, t0 + 0.35, t0 + 0.75)); if (u > 0) { g.fillStyle = COL.accent; g.fillRect(x, y + px * 0.16, ww * u, Math.max(5, px * 0.06)); } }
      }
      x += ww + sw; wi++;
    });
  });
  if (CH.by) { const a = eo3(lin(t, at(0.35) + words.length * step + 0.25, at(0.35) + words.length * step + 0.65)); if (a > 0) { g.save(); g.globalAlpha = a; g.font = font(500, 30); g.fillStyle = TH.ink2; g.textAlign = 'center'; g.fillText('— ' + CH.by, 960, y0 + lines.length * lh + 30); g.restore(); } }
}
function serviceIcon(g, kind, s) {   // generic line icons for the services cards
  const r = s / 2; g.lineWidth = Math.max(3, s * 0.07); g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
  if (kind === 'web') { g.roundRect(-r, -r * 0.75, s, s * 0.75 * 2 * 0.75, r * 0.15); g.moveTo(-r, -r * 0.4); g.lineTo(r, -r * 0.4); g.stroke(); g.beginPath(); [-0.78, -0.6, -0.42].forEach(k => g.arc(r * k, -r * 0.58, s * 0.03, 0, 7)); g.fill(); }
  else if (kind === 'mobile') { g.roundRect(-r * 0.5, -r, r, s, r * 0.18); g.moveTo(-r * 0.15, r * 0.78); g.lineTo(r * 0.15, r * 0.78); g.stroke(); }
  else if (kind === 'api') { for (let i = 0; i < 3; i++) { g.roundRect(-r * 0.85, -r * 0.85 + i * r * 0.6, s * 0.85, r * 0.45, r * 0.1); } g.stroke(); g.beginPath(); for (let i = 0; i < 3; i++) g.arc(r * 0.55, -r * 0.62 + i * r * 0.6, s * 0.035, 0, 7); g.fill(); }
  else if (kind === 'ai') { const st = (cx, cy, k) => { g.moveTo(cx, cy - k); g.quadraticCurveTo(cx + k * 0.15, cy - k * 0.15, cx + k, cy); g.quadraticCurveTo(cx + k * 0.15, cy + k * 0.15, cx, cy + k); g.quadraticCurveTo(cx - k * 0.15, cy + k * 0.15, cx - k, cy); g.quadraticCurveTo(cx - k * 0.15, cy - k * 0.15, cx, cy - k); }; st(-r * 0.15, r * 0.1, r * 0.75); st(r * 0.62, -r * 0.6, r * 0.32); g.stroke(); }
  else { g.arc(0, 0, r * 0.7, 0, 7); g.stroke(); }
}
function drawServices(g, t) {   // "what I build": cards flip in one by one, a spotlight sweeps across them
  reset(g); showBg(g, t);
  eyebrowTitle(g, t, 160, 150);
  const items = (CH.items || []).slice(0, 4), n = items.length || 1, gap = 34, cw = (W - 320 - gap * (n - 1)) / n, ch = 470, y = 350;
  const spot = lin(t, at(1.9), at(4.6)) * (n + 0.6) - 0.3;
  items.forEach((it, i) => {
    const p = clamp((t - at(0.7 + i * 0.16)) / 0.55); if (p <= 0) return;
    const e = eoBack(p), x = 160 + i * (cw + gap), lit = clamp(1 - Math.abs(spot - i - 0.5) * 1.1);
    g.save(); g.translate(x + cw / 2, y + ch / 2 + 6 * Math.sin(t * 1.6 + i) - lit * 12);
    g.transform(clamp(e, 0.02, 1.2), (1 - clamp(p * 1.4)) * 0.25, 0, 1, 0, 0); g.globalAlpha = clamp(p * 2);
    g.shadowColor = hexA(COL.accent, 0.15 + 0.4 * lit); g.shadowBlur = 30 + 40 * lit; g.shadowOffsetY = 18;
    const bg = g.createLinearGradient(0, -ch / 2, 0, ch / 2); bg.addColorStop(0, surfA(0.1 + 0.06 * lit)); bg.addColorStop(1, surfA(0.03));
    g.fillStyle = bg; g.beginPath(); g.roundRect(-cw / 2, -ch / 2, cw, ch, 28); g.fill(); g.shadowColor = 'transparent';
    g.strokeStyle = hexA(COL.accent, 0.25 + 0.6 * lit); g.lineWidth = 2; g.stroke();
    const ic = g.createRadialGradient(0, -ch / 2 + 130, 0, 0, -ch / 2 + 130, 120); ic.addColorStop(0, hexA(COL.accent, 0.35 + 0.3 * lit)); ic.addColorStop(1, hexA(COL.accent, 0));
    g.fillStyle = ic; g.fillRect(-cw / 2, -ch / 2, cw, 260);
    g.save(); g.translate(0, -ch / 2 + 130); g.strokeStyle = ink(); g.fillStyle = ink(); serviceIcon(g, it.icon, 92); g.restore();
    g.textAlign = 'center'; g.font = font(700, fitPx(it.title || '', 700, 40, cw - 50)); g.fillStyle = ink(); g.fillText(it.title || '', 0, 60);
    g.font = font(400, 23); g.fillStyle = TH.ink2; wrapLines(g, it.sub || '', cw - 60).slice(0, 3).forEach((s, j) => g.fillText(s, 0, 112 + j * 33));
    g.restore();
  });
}
function drawSkills(g, t) {   // technologies in columns by area, each tile with the level the person gives it
  reset(g); showBg(g, t);
  const groups = CH.groups || [], total = groups.reduce((a, gr) => a + (gr.items || []).length, 0);
  const bottom = eyebrowTitle(g, t, 160, 120, 68);
  const cp = eo3(lin(t, at(0.7), at(1.5)));
  if (cp > 0) { g.save(); g.globalAlpha = cp; g.font = font(500, 28); g.fillStyle = TH.ink2; g.fillText(`${Math.round(total * cp)} technologies across ${groups.length} areas`, 160, bottom + 52); g.restore(); }
  const n = groups.length || 1, gap = 26, cw = (W - 320 - gap * (n - 1)) / n, y0 = bottom + 110;
  let k = 0;
  groups.forEach((gr, gi) => {
    const x = 160 + gi * (cw + gap), hp = eo3(lin(t, at(0.9 + gi * 0.12), at(1.3 + gi * 0.12)));
    if (hp > 0) { g.save(); g.globalAlpha = hp; g.font = font(700, 26); g.fillStyle = ink(); g.fillText(gr.name || '', x, y0); g.font = font(500, 22); g.fillStyle = COL.accent; g.textAlign = 'right'; g.fillText(String((gr.items || []).length), x + cw, y0); g.restore();
      g.fillStyle = hexA(COL.accent, 0.5 * hp); g.fillRect(x, y0 + 14, cw * hp, 2); }
    (gr.items || []).forEach(([name, level], j) => {
      const p = clamp((t - at(1.15 + k * 0.07)) / 0.35); k++; if (p <= 0) return;
      const yy = y0 + 36 + j * 70, e = eoBack(p), expert = /expert/i.test(level || '');
      g.save(); g.globalAlpha = clamp(p * 2); g.translate(x + cw / 2, yy + 29); g.scale(e, e);
      g.fillStyle = surfA(0.07); g.strokeStyle = TH.line; g.lineWidth = 1.5;
      g.beginPath(); g.roundRect(-cw / 2, -29, cw, 58, 14); g.fill(); g.stroke();
      g.fillStyle = expert ? COL.accent : (COL.orb[2] || COL.orb[1]); g.beginPath(); g.arc(-cw / 2 + 24, 0, 6, 0, 7); g.fill();
      g.font = font(600, fitPx(name, 600, 24, cw - 150)); g.fillStyle = ink(0.95); g.textBaseline = 'middle'; g.fillText(name, -cw / 2 + 42, 1);
      if (level) {
        g.font = font(600, 16); const lw = g.measureText(level).width + 22;
        g.fillStyle = expert ? COL.accent : 'rgba(255,255,255,0)'; g.strokeStyle = expert ? COL.accent : hexA(COL.orb[2] || COL.orb[1], 0.9); g.lineWidth = 1.5;
        g.beginPath(); g.roundRect(cw / 2 - lw - 12, -14, lw, 28, 14); g.fill(); g.stroke();
        g.fillStyle = expert ? (TH.light ? '#ffffff' : '#07120d') : ink(0.9); g.textAlign = 'center'; g.fillText(level, cw / 2 - 12 - lw / 2, 1);
      }
      g.restore();
    });
  });
}
function drawHeatmap(g, t) {   // a year of commits as a contribution calendar, swept in column by column
  reset(g); showBg(g, t);
  const hm = CH.heat || { days: [] }, days = hm.days || [], cols = Math.ceil(days.length / 7), start = new Date(hm.start + 'T00:00:00');
  const bottom = eyebrowTitle(g, t, 160, 140, 68);
  const cell = Math.min(24, (W - 320) / cols - 5), gp = 5, gw = cols * (cell + gp), x0 = (W - gw) / 2, y0 = bottom + 150;
  const lvl = v => (v <= 0 ? 0 : v <= 2 ? 1 : v <= 5 ? 2 : v <= 10 ? 3 : 4);
  const sweep = lin(t, at(0.7), at(3.1)) * (cols + 6);
  g.font = font(500, 18); g.fillStyle = TH.ink3;
  let lastM = -1;
  for (let c = 0; c < cols; c++) {
    const d = new Date(start); d.setDate(d.getDate() + c * 7);
    if (d.getMonth() !== lastM && c < cols - 2) { lastM = d.getMonth(); const a = clamp(sweep - c); if (a > 0) { g.globalAlpha = Math.min(1, a); g.fillText(d.toLocaleString('en', { month: 'short' }), x0 + c * (cell + gp), y0 - 16); } }
  }
  g.globalAlpha = 1;
  let best = 0; days.forEach((v, i) => { if (v > days[best]) best = i; });
  for (let i = 0; i < days.length; i++) {
    const c = Math.floor(i / 7), r = i % 7, a = clamp(sweep - c - r * 0.12); if (a <= 0) continue;
    const L4 = lvl(days[i]), k = eoBack(clamp(a / 0.9)), x = x0 + c * (cell + gp) + cell / 2, y = y0 + r * (cell + gp) + cell / 2;
    g.save(); g.translate(x, y); g.scale(k, k);
    g.fillStyle = L4 === 0 ? ink(TH.light ? 0.08 : 0.07) : hexA(COL.accent, [0, 0.3, 0.55, 0.8, 1][L4]);
    if (L4 >= 3) { g.shadowColor = hexA(COL.accent, 0.8); g.shadowBlur = L4 === 4 ? 16 : 8; }
    g.beginPath(); g.roundRect(-cell / 2, -cell / 2, cell, cell, 5); g.fill(); g.restore();
  }
  const tp = clamp((t - at(3.25)) / 0.4);   // the busiest day gets a tooltip
  if (tp > 0 && days.length) {
    const c = Math.floor(best / 7), r = best % 7, x = x0 + c * (cell + gp) + cell / 2, y = y0 + r * (cell + gp) + cell / 2, d = new Date(start); d.setDate(d.getDate() + best);
    const label = `${days[best]} commits · ${d.toLocaleString('en', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    g.save(); g.globalAlpha = eo3(tp); g.font = font(600, 22); const lw = g.measureText(label).width + 36, bx = clamp(x - lw / 2, 60, W - 60 - lw), by = y0 - 104 + (1 - tp) * 10;
    g.fillStyle = TH.light ? '#16181f' : '#f5f6fa'; g.beginPath(); g.roundRect(bx, by, lw, 48, 12); g.fill();
    g.beginPath(); g.moveTo(x - 10, by + 48); g.lineTo(x + 10, by + 48); g.lineTo(x, by + 60); g.fill();
    g.fillStyle = TH.light ? '#ffffff' : '#0b0c10'; g.textBaseline = 'middle'; g.fillText(label, bx + 18, by + 25);
    g.strokeStyle = ink(); g.lineWidth = 3; g.beginPath(); g.roundRect(x - cell / 2 - 3, y - cell / 2 - 3, cell + 6, cell + 6, 7); g.stroke(); g.restore();
  }
  const sy = y0 + 7 * (cell + gp) + 110;   // the counters
  let sx = x0;
  (CH.stats || []).forEach((st, j) => {
    const t0 = at(1.6 + j * 0.2), p = clamp((t - t0) / 0.4); if (p <= 0) return;
    const v = String(st.value), num = /^\d+$/.test(v) ? Math.round(+v * eo3(clamp((t - t0) / 1.2))) : v;
    g.save(); g.globalAlpha = eo3(p); g.font = font(800, 64); g.fillStyle = COL.accent; g.fillText(String(num), sx, sy + (1 - p) * 20);
    const vw = g.measureText(v).width; g.font = font(500, 24); g.fillStyle = TH.ink3; g.fillText(st.label || '', sx, sy + 42 + (1 - p) * 20);
    const lw = g.measureText(st.label || '').width; g.restore();
    sx += Math.max(vw, lw) + 110;
  });
}

/* ------------------------------------------------------------------ end card ("ending"): who made it and where to find them */
function linkIcon(g, kind, s) {   // simple generic icons (not brand logos), drawn around (0, 0) in a box of size s
  const r = s / 2; g.lineWidth = Math.max(2, s * 0.085); g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath();
  if (kind === 'web') {
    g.arc(0, 0, r * 0.8, 0, 7); g.moveTo(-r * 0.8, 0); g.lineTo(r * 0.8, 0);
    g.moveTo(0, -r * 0.8); g.ellipse(0, 0, r * 0.36, r * 0.8, 0, -Math.PI / 2, Math.PI * 1.5); g.stroke();
  } else if (kind === 'github' || kind === 'code') {
    g.moveTo(-r * 0.35, -r * 0.45); g.lineTo(-r * 0.8, 0); g.lineTo(-r * 0.35, r * 0.45);
    g.moveTo(r * 0.35, -r * 0.45); g.lineTo(r * 0.8, 0); g.lineTo(r * 0.35, r * 0.45);
    g.moveTo(r * 0.12, -r * 0.6); g.lineTo(-r * 0.12, r * 0.6); g.stroke();
  } else if (kind === 'tiktok' || kind === 'music') {
    g.moveTo(r * 0.05, r * 0.42); g.lineTo(r * 0.05, -r * 0.75); g.quadraticCurveTo(r * 0.2, -r * 0.3, r * 0.65, -r * 0.3); g.stroke();
    g.beginPath(); g.arc(-r * 0.22, r * 0.42, r * 0.28, 0, 7); g.fill();
  } else if (kind === 'linkedin') {
    g.roundRect(-r * 0.78, -r * 0.78, r * 1.56, r * 1.56, r * 0.3); g.stroke();
    g.font = `800 ${Math.round(s * 0.5)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('in', 0, r * 0.06);
  } else if (kind === 'mail') {
    g.roundRect(-r * 0.8, -r * 0.55, r * 1.6, r * 1.1, r * 0.15); g.moveTo(-r * 0.75, -r * 0.45); g.lineTo(0, r * 0.1); g.lineTo(r * 0.75, -r * 0.45); g.stroke();
  } else { g.arc(0, 0, r * 0.3, 0, 7); g.fill(); }
}
function drawEndCard(g, t, cb) {
  const E = CFG.ending, u = t - cb, port = L.portrait;
  const gx = port ? 420 : 960, glow = g.createRadialGradient(gx, 680, 0, gx, 680, 900);
  glow.addColorStop(0, hexA(COL.accent, 0.3 * eo3(clamp(u / 0.8)))); glow.addColorStop(1, hexA(COL.accent, 0)); g.fillStyle = glow; g.fillRect(0, 0, W, H);
  if (port) {
    const p = eoX(clamp((u - 0.1) / 0.8)), ph = 980, pw = ph * iw(port) / ih(port);
    g.save(); g.globalAlpha = clamp(p * 1.4); g.drawImage(port, 130 - (1 - p) * 380, H - ph + 40, pw, ph); g.restore();
  }
  const x0 = port ? 760 : 420, colW = port ? 1080 : 1080;
  if (E.eyebrow) {
    g.save(); g.font = font(600, 24); g.letterSpacing = '7px'; g.fillStyle = COL.accent;
    typeText(g, E.eyebrow.toUpperCase(), cb + 0.15, Math.min(0.035, 0.55 / graphemes(E.eyebrow).length), t, x0, 292, 24, COL.accent); g.restore();
  }
  const np = fitPx(E.name || '', 800, 128, colW); g.font = font(800, np); let nx = x0;
  splitWords(E.name || '').forEach((w, i) => {
    const e = eo3(lin(t, cb + 0.35 + i * 0.12, cb + 0.8 + i * 0.12)), ww = g.measureText(w + ' ').width;
    if (e > 0) {
      g.save(); g.globalAlpha = e; if (e < 0.98) g.filter = `blur(${((1 - e) * 14).toFixed(1)}px)`;
      const q = g.createLinearGradient(0, 330, 0, 330 + np); q.addColorStop(0, ink()); q.addColorStop(1, COL.accent);
      g.fillStyle = q; g.fillText(w, nx + (1 - e) * 34, 316 + np * 0.92); g.restore();
    }
    nx += ww;
  });
  const ry = 316 + np * 0.92 + 64, re = eo3(lin(t, cb + 0.7, cb + 1.05));
  if (E.role && re > 0) { g.save(); g.globalAlpha = re; g.font = font(500, 38); g.fillStyle = TH.light ? TH.ink2 : '#e1e4ec'; g.fillText(E.role, x0, ry + (1 - re) * 14); g.restore(); }
  let ly = ry + 50;
  if (E.badge) {
    const bp = clamp((t - cb - 0.95) / 0.35);
    if (bp > 0) {
      g.save(); g.font = font(600, 24); const bw = g.measureText(E.badge).width + 74, k = eoBack(bp);
      g.translate(x0 + bw / 2, ly + 25); g.scale(k, k); g.globalAlpha = clamp(bp * 2);
      g.fillStyle = 'rgba(74,222,128,0.12)'; g.strokeStyle = 'rgba(74,222,128,0.7)'; g.lineWidth = 2;
      g.beginPath(); g.roundRect(-bw / 2, -25, bw, 50, 25); g.fill(); g.stroke();
      const pulse = 0.5 + 0.5 * Math.sin(t * 6);
      g.fillStyle = `rgba(74,222,128,${(0.25 * pulse).toFixed(3)})`; g.beginPath(); g.arc(-bw / 2 + 30, 0, 12, 0, 7); g.fill();
      g.fillStyle = '#4ade80'; g.beginPath(); g.arc(-bw / 2 + 30, 0, 6, 0, 7); g.fill();
      g.fillStyle = TH.light ? '#166534' : '#eafff0'; g.textBaseline = 'middle'; g.fillText(E.badge, -bw / 2 + 52, 1); g.restore();
    }
    ly += 84;
  }
  const links = E.links || [], cw = 520, chh = 68, gap = 18;
  links.slice(0, 6).forEach((lk, i) => {
    const p = clamp((t - cb - 1.15 - i * 0.12) / 0.38); if (p <= 0) return;
    const col = i % 2, row = Math.floor(i / 2), x = x0 + col * (cw + gap), y = ly + row * (chh + gap), k = eoBack(p);
    g.save(); g.globalAlpha = clamp(p * 2); g.translate(x + cw / 2, y + chh / 2); g.scale(k, k);
    g.fillStyle = surfA(0.07); g.strokeStyle = TH.line; g.lineWidth = 2;
    g.beginPath(); g.roundRect(-cw / 2, -chh / 2, cw, chh, 18); g.fill(); g.stroke();
    g.fillStyle = COL.accent; g.beginPath(); g.arc(-cw / 2 + 38, 0, 22, 0, 7); g.fill();
    g.save(); g.translate(-cw / 2 + 38, 0); g.strokeStyle = '#0b0b10'; g.fillStyle = '#0b0b10'; linkIcon(g, lk.icon || 'web', 28); g.restore();
    g.font = font(500, fitPx(lk.text || '', 500, 27, cw - 100)); g.fillStyle = ink(0.95); g.textBaseline = 'middle'; g.fillText(lk.text || '', -cw / 2 + 76, 1);
    g.restore();
  });
}

/* ------------------------------------------------------------------ the frame */
function drawBeat(g, B, t) {
  use(B);
  if (B.type === 'open') {
    const q = lin(t, T.cloudOut + 0.12, T.cut1);
    if (q > 0) { clear(BUF); drawIntro(BUF.g, t); soft(g, BUF.c, 30 * q * q, 1 - 0.75 * q * q); } else drawIntro(g, t);
  } else if (B.type === 'wall') {
    const q = lin(t, T.cut2 - 0.2, T.cut2 + 0.05);
    if (q > 0) { clear(BUF); drawMeadow(BUF.g, t); soft(g, BUF.c, 22 * q * q); } else drawMeadow(g, t);
  } else if (B.type === 'orb') {
    const q = lin(t, T.out4, T.cut3);
    if (q > 0) { clear(BUF); drawOrbScene(BUF.g, t); soft(g, BUF.c, 26 * q * q, 1 - 0.3 * q); } else drawOrbScene(g, t);
  } else if (SHOW.includes(B.type)) {
    const fn = { browser: drawBrowser, phone: drawPhones, terminal: drawTerminal, timeline: drawTimeline, carousel: drawCarousel, player: drawPlayer,
      quote: drawQuote, services: drawServices, skills: drawSkills, heatmap: drawHeatmap }[B.type];
    const q = lin(t, T.end - 0.26, T.end);
    if (q > 0) { clear(BUF); fn(BUF.g, t); soft(g, BUF.c, 24 * q * q, 1 - 0.45 * q); } else fn(g, t);
  } else {
    const q = lin(t, T.cut3, T.cut3 + 0.24);
    if (q < 1) {
      clear(BUF); drawFinale(BUF.g, t);
      soft(g, BUF.c, 18 * (1 - q), 1, `hue-rotate(${Math.round(140 * (1 - q))}deg) saturate(${(1 + 0.6 * (1 - q)).toFixed(2)})`);
      if (q < 0.85) {
        const fi = Math.floor(t * 40);
        for (let k = 0; k < 10; k++) { const yy = hash(fi, k) * H, hh = 6 + hash(fi, k + 20) * 70, dx = (hash(fi, k + 40) - 0.5) * 180; g.drawImage(X.canvas, 0, yy, W, hh, dx, yy, W, hh); }
        for (let k = 0; k < 7; k++) { g.globalAlpha = 0.65; g.fillStyle = COL.neon[k % 2]; g.fillRect(hash(fi, k + 60) * W, hash(fi, k + 70) * H, 20 + hash(fi, k + 80) * 90, 10 + hash(fi, k + 90) * 40); }
        g.globalAlpha = 1;
      }
      if (q > 0.7) { g.fillStyle = `rgba(255,255,255,${(0.35 * (1 - q) / 0.3).toFixed(3)})`; g.fillRect(0, 0, W, H); }
    } else drawFinale(g, t);
  }
}
/* ------------------------------------------------------------------ effects: a post layer over every frame (promo.json "effects") */
// zoom (slow push per scene) · shake (punch + shake on cuts) · chroma (RGB split on cuts) · flash (white flash on cuts)
// leaks (warm light leaks at cuts) · sweep (a light sweep after cuts) · particles (floating dust) · vignette · grain
// glitch (sliced displacement on cuts) · pixel (pixelate transition) · zoomblur (radial blur on cuts) · rays · bokeh · scan (CRT lines)
const FX_ALL = ['zoom', 'shake', 'zoomblur', 'pixel', 'chroma', 'glitch', 'leaks', 'rays', 'sweep', 'bokeh', 'particles', 'vignette', 'scan', 'grain', 'flash'];
let FX = new Set(), FXB = null, GRAIN = [], PARTS = [], BOKEH = [];
function buildFX() {
  FX = new Set(CFG.effects === 'all' ? FX_ALL : (CFG.effects || []));
  if (!FX.size) return;
  FXB = surf(W, H);
  if (FX.has('grain')) for (let k = 0; k < 4; k++) {
    const s2 = surf(256, 256), d = s2.g.createImageData(256, 256), r = rng(900 + k);
    for (let i = 0; i < d.data.length; i += 4) { const v = (68 + r() * 120) | 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    s2.g.putImageData(d, 0, 0); GRAIN.push(s2.c);
  }
  if (FX.has('bokeh')) { const r = rng(77); BOKEH = Array.from({ length: 14 }, (_, i) => ({ x: r() * W, y: r() * H, r: 40 + r() * 110, a: 0.07 + r() * 0.09, ph: r() * 6.28, sp: 0.15 + r() * 0.3, alt: i % 2 })); }
  if (FX.has('particles')) { const r = rng(55); PARTS = Array.from({ length: 70 }, () => ({ x: r() * W, y: r() * H, s: 1 + r() * 3.4, v: 8 + r() * 26, ph: r() * 6.28, alt: r() < 0.5 })); }
}
function cutDelta(t) {   // seconds since (positive) or until (negative) the nearest cut between scenes
  let best = 1e9;
  for (const b of BEATS) { if (b.t0 < 0.01) continue; const d = t - b.t0; if (Math.abs(d) < Math.abs(best)) best = d; }
  return best;
}
function applyFX(g, t) {
  if (!FX.size) return;
  const dc = cutDelta(t);
  let sc = 1, ox = 0, oy = 0;
  if (FX.has('zoom')) { const B = BEATS.find(b => t >= b.t0 && t < b.t0 + b.dur) || BEATS[BEATS.length - 1]; sc *= 1 + 0.025 * clamp((t - B.t0) / B.dur); }
  if (FX.has('shake') && dc >= 0 && dc < 0.35) { const k = (1 - dc / 0.35) ** 2; sc *= 1 + 0.035 * k; ox = Math.sin(t * 90) * 9 * k; oy = Math.cos(t * 77) * 7 * k; }
  if (sc !== 1 || ox || oy) {
    reset(FXB.g); FXB.g.clearRect(0, 0, W, H); FXB.g.drawImage(g.canvas, 0, 0);
    reset(g); g.translate(960 + ox, 540 + oy); g.scale(sc, sc); g.translate(-960, -540); g.drawImage(FXB.c, 0, 0); reset(g);
  }
  if (FX.has('zoomblur') && dc >= 0 && dc < 0.3) {   // radial zoom blur out of each cut
    const k = 1 - dc / 0.3; reset(FXB.g); FXB.g.clearRect(0, 0, W, H); FXB.g.drawImage(g.canvas, 0, 0);
    for (let i = 1; i <= 4; i++) { const z = 1 + i * 0.028 * k; g.save(); g.globalAlpha = 0.22 * k; g.translate(960, 540); g.scale(z, z); g.translate(-960, -540); g.drawImage(FXB.c, 0, 0); g.restore(); }
  }
  if (FX.has('pixel') && Math.abs(dc) < 0.12) {   // the picture breaks into blocks across each cut
    const k = 1 - Math.abs(dc) / 0.12, bs = Math.round(4 + 40 * k), sw = Math.ceil(W / bs), sh = Math.ceil(H / bs), b = FXB.g;
    reset(b); b.clearRect(0, 0, W, H); b.drawImage(g.canvas, 0, 0, sw, sh);
    reset(g); g.imageSmoothingEnabled = false; g.drawImage(FXB.c, 0, 0, sw, sh, 0, 0, W, H); g.imageSmoothingEnabled = true;
  }
  if (FX.has('chroma') && Math.abs(dc) < 0.16) {   // red channel shifted against green + blue
    const d = 11 * (1 - Math.abs(dc) / 0.16), b = FXB.g;
    reset(b); b.drawImage(g.canvas, 0, 0); b.globalCompositeOperation = 'multiply'; b.fillStyle = '#ff0000'; b.fillRect(0, 0, W, H);
    reset(g); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#00ffff'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter'; g.drawImage(FXB.c, d, 0); reset(g);
  }
  if (FX.has('glitch') && Math.abs(dc) < 0.14) {   // sliced, shifted strips and colour blocks around each cut
    const fi = Math.floor(t * 50); reset(FXB.g); FXB.g.clearRect(0, 0, W, H); FXB.g.drawImage(g.canvas, 0, 0);
    for (let k = 0; k < 9; k++) { const yy = hash(fi, k) * H, hh = 4 + hash(fi, k + 20) * 60, dx = (hash(fi, k + 40) - 0.5) * 140; g.drawImage(FXB.c, 0, yy, W, hh, dx, yy, W, hh); }
    for (let k = 0; k < 5; k++) { g.globalAlpha = 0.5; g.fillStyle = COL.neon[k % 2]; g.fillRect(hash(fi, k + 60) * W, hash(fi, k + 70) * H, 20 + hash(fi, k + 80) * 120, 6 + hash(fi, k + 90) * 26); }
    g.globalAlpha = 1;
  }
  if (FX.has('leaks') && dc > -0.3 && dc < 0.9) {
    const p = clamp((dc + 0.3) / 1.2), a = Math.sin(Math.PI * p) * (TH.light ? 0.4 : 0.5), x = mix(-250, W + 250, p);
    g.save(); g.globalCompositeOperation = TH.light ? 'soft-light' : 'screen';
    for (const [dx, dy, c, r] of [[0, 300, '255,150,60', 620], [-380, 820, '255,60,150', 520]]) {
      const q = g.createRadialGradient(x + dx, dy, 0, x + dx, dy, r); q.addColorStop(0, `rgba(${c},${a.toFixed(3)})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(0, 0, W, H);
    }
    g.restore();
  }
  if (FX.has('rays')) {   // slow god rays from the top-left corner
    const a = TH.light ? 0.18 : 0.1;
    g.save(); g.globalCompositeOperation = TH.light ? 'soft-light' : 'screen'; g.translate(-120, -140);
    for (let i = 0; i < 7; i++) {
      g.save(); g.rotate(0.3 + i * 0.12 + 0.04 * Math.sin(t * 0.5 + i));
      const q = g.createLinearGradient(0, 0, 2300, 0); q.addColorStop(0, `rgba(255,255,255,${(a * (0.6 + 0.4 * Math.sin(t + i * 1.7))).toFixed(3)})`); q.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.lineTo(2300, -50 - i * 8); g.lineTo(2300, 50 + i * 8); g.closePath(); g.fill(); g.restore();
    }
    g.restore();
  }
  if (FX.has('sweep') && dc > 0.05 && dc < 0.8) {
    const x = mix(-500, W + 500, eio3((dc - 0.05) / 0.75));
    g.save(); g.globalCompositeOperation = TH.light ? 'soft-light' : 'screen'; g.translate(x, 540); g.rotate(-0.35);
    const q = g.createLinearGradient(-170, 0, 170, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.5, `rgba(255,255,255,${TH.light ? 0.55 : 0.2})`); q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q; g.fillRect(-170, -1400, 340, 2800); g.restore();
  }
  if (FX.has('bokeh')) {   // big soft out-of-focus lights drifting
    g.save(); g.globalCompositeOperation = TH.light ? 'source-over' : 'screen';
    for (const b of BOKEH) {
      const x = b.x + 60 * Math.sin(t * b.sp + b.ph), y = b.y + 40 * Math.cos(t * b.sp * 0.8 + b.ph), c = b.alt ? COL.accent : (COL.orb[2] || COL.orb[1]);
      const q = g.createRadialGradient(x, y, 0, x, y, b.r); q.addColorStop(0, hexA(c, b.a)); q.addColorStop(0.7, hexA(c, b.a * 0.8)); q.addColorStop(1, hexA(c, 0));
      g.fillStyle = q; g.beginPath(); g.arc(x, y, b.r, 0, 7); g.fill();
    }
    g.restore();
  }
  if (FX.has('particles')) {
    g.save(); g.globalCompositeOperation = TH.light ? 'source-over' : 'lighter';
    for (const p of PARTS) {
      const y = (((p.y - t * p.v) % (H + 40)) + H + 40) % (H + 40) - 20, x = p.x + 20 * Math.sin(t * 0.6 + p.ph);
      const a = Math.max(0, (0.25 + 0.35 * Math.sin(t * 2 + p.ph)) * (TH.light ? 0.5 : 0.7));
      g.fillStyle = hexA(p.alt ? COL.accent : (COL.orb[2] || COL.orb[1]), a); g.beginPath(); g.arc(x, y, p.s, 0, 7); g.fill();
    }
    g.restore();
  }
  if (FX.has('vignette')) {
    const q = g.createRadialGradient(960, 540, 430, 960, 540, 1150); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, `rgba(0,0,0,${TH.light ? 0.16 : 0.45})`);
    g.fillStyle = q; g.fillRect(0, 0, W, H);
  }
  if (FX.has('scan')) {   // CRT scanlines with a faint flicker
    g.fillStyle = 'rgba(0,0,0,0.13)'; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
    g.fillStyle = `rgba(255,255,255,${(0.025 * hash(Math.floor(t * 30), 7)).toFixed(3)})`; g.fillRect(0, 0, W, H);
  }
  if (FX.has('flash') && dc >= 0 && dc < 0.14) { g.fillStyle = `rgba(255,255,255,${(0.28 * (1 - dc / 0.14)).toFixed(3)})`; g.fillRect(0, 0, W, H); }
  if (FX.has('grain') && GRAIN.length) {
    const f = Math.floor(t * 24), ox2 = (hash(f, 1) * 256) | 0, oy2 = (hash(f, 2) * 256) | 0;
    g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = TH.light ? 0.1 : 0.14;
    g.fillStyle = g.createPattern(GRAIN[f % GRAIN.length], 'repeat'); g.translate(-ox2, -oy2); g.fillRect(ox2, oy2, W, H); g.restore();
  }
}
function frame(g, t) {
  reset(g); g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  let i = BEATS.findIndex(b => t < b.t0 + b.dur); if (i < 0) i = BEATS.length - 1;
  let B = BEATS[i], N = BEATS[i + 1];
  const P = BEATS[i - 1];
  if (B.type === 'orb' && P && P.type === 'wall' && t < B.t0 + 0.1) { N = B; B = P; }   // the wall runs on under the incoming orb
  drawBeat(g, B, t);
  if (N && N.type === 'orb' && B.type === 'wall' && t > N.t0 - 0.06) {
    clear(BUF2); drawBeat(BUF2.g, N, t); reset(g); g.globalAlpha = eo3(lin(t, N.t0 - 0.06, N.t0 + 0.1)); g.drawImage(BUF2.c, 0, 0); reset(g);
  }
  applyFX(g, t);
  const fo = lin(t, DUR - 0.35, DUR - 0.02);
  if (fo > 0) { reset(g); g.fillStyle = `rgba(0,0,0,${eio3(fo).toFixed(3)})`; g.fillRect(0, 0, W, H); }
}

/* ------------------------------------------------------------------ boot */
export async function boot() {
  X = document.getElementById('c').getContext('2d');
  window.bootStage = 'config';
  const cfgName = new URLSearchParams(location.search).get('cfg') || 'promo.json';   // render.mjs --config
  CFG = await (await fetch('/proj/' + encodeURIComponent(cfgName), { cache: 'no-store' })).json();
  MAN = await (await fetch('/proj/assets/manifest.json', { cache: 'no-store' })).json();
  TX = { ...DEF_TEXT, ...(CFG.text || {}) };
  TX.bento = [0, 1, 2].map(i => (CFG.text?.bento || [])[i] || DEF_TEXT.bento[i]);
  TH = THEMES[CFG.theme] || THEMES.dark;
  COL = { ...DEF_COL, ...TH.col, ...(CFG.colors || {}) };
  FONT = CFG.lang === 'km' ? '"Kantumruy", sans-serif' : TH.font ? `${TH.font}, "Kantumruy"` : 'system-ui, -apple-system, "Helvetica Neue", Arial, "Kantumruy", sans-serif';
  window.bootStage = 'fonts';
  await Promise.all(['400', '500', '600', '700'].map(w => document.fonts.load(`${w} 40px "Kantumruy"`)));
  BUF = surf(W, H); BUF2 = surf(W, H); HALF = surf(W / 2, H / 2);
  window.bootStage = 'pictures';
  const users = [];
  for (const c of MAN.cards || []) users.push({ img: await loadImg('/proj/assets/' + c.src), w: c.w, h: c.h, wall: c.wall !== false, tag: c.tag || null });
  for (const k of ['hero', 'backdrop', 'logo', 'portrait']) if (MAN[k]) L[k] = await loadImg('/proj/assets/' + MAN[k]);
  window.bootStage = 'clips';   // frame sequences for player chapters
  for (const [tag, list] of Object.entries(MAN.clips || {}))
    CLIPS[tag] = await Promise.all(list.map(async c => ({ ...c, frames: await Promise.all(Array.from({ length: c.n }, (_, i) => loadImg(`/proj/assets/${c.dir}/f_${String(i + 1).padStart(3, '0')}.jpg`))) })));
  if (L.logo) { const s = surf(8, 8); s.g.drawImage(L.logo, 0, 0, 8, 8); L.logoOpaque = s.g.getImageData(0, 0, 1, 1).data[3] > 250; }   // no transparency: show it as a rounded app icon
  const nPh = Math.max(6, 14 - users.length), pool = [];
  const phs = Array.from({ length: nPh }, (_, i) => ({ img: placeholder(PH_KINDS[i % PH_KINDS.length], 300, 230, TX.labels[i % TX.labels.length], 40 + i), w: 300, h: 230 }));
  for (let i = 0; i < Math.max(users.length, phs.length); i++) { if (users[i]) pool.push(users[i]); if (phs[i] && (i % 2 === 0 || users.length < 8)) pool.push(phs[i]); }
  const steps = { buildGrid, buildMeadow, buildDots, buildFlower, buildBeats: () => buildBeats(users, phs, pool), buildFX };
  for (const [k, f] of Object.entries(steps)) { window.bootStage = k; const t0 = performance.now(); f(); (window.bootTimes ||= {})[k] = Math.round(performance.now() - t0); }
  window.bootStage = 'done';
  const fin = BEATS[BEATS.length - 1], w1 = BEATS[1];
  window.DUR = DUR;
  window.CUES = CUES;
  window.BEATS = BEATS.map(b => ({ type: b.type, t0: +b.t0.toFixed(3), dur: +b.dur.toFixed(3), tag: b.tag || null }));
  window.SECTIONS = CFG.chapters?.length
    ? { intro: 0, meadow: w1.t0, orb: w1.t0 + 0.55 * (fin.t0 - w1.t0), fin: fin.t0 + 0.2, end: DUR }
    : { intro: 0, meadow: BEATS[1].t0, orb: BEATS[2].t0, fin: fin.t0 + 0.2, end: DUR };
  window.PREVIEW_TIMES = CFG.chapters?.length
    ? [...BEATS.map(b => b.t0 + b.dur * { open: 0.6, wall: 0.72, orb: 0.75, finale: 0.3, browser: 0.72, phone: 0.72, terminal: 0.8, timeline: 0.86, carousel: 0.55, player: 0.7, quote: 0.8, services: 0.75, skills: 0.85, heatmap: 0.85 }[b.type]), DUR - 0.7]
    : [0.30, 1.10, 2.30, 3.10, 3.62, 4.55, 5.75, 6.25, 7.20, DUR - 2.85, DUR - 1.75, DUR - 0.6];
  window.render = async t => { frame(X, t); };
}
