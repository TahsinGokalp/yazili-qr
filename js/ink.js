// Turns text + payload into one ink outline that is both handwriting and a QR code.
import { VERSIONS, sizeOf, capacity, encodeSteered, functionModules } from './qr.js';
import { glyph, polyline, ORNAMENTS, FIGURES } from './font.js';

function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Free horizontal runs for handwriting, in reading order, for letters drawn at
 * `scale`. `locked` columns on the right hold the payload and cannot be steered.
 */
function slotOptions(n, scale, locked) {
  const tall = 4 * scale, pitch = Math.max(6, Math.round(5.5 * scale + 0.4));
  const room = n - 9, lines = Math.floor((room - tall - 1) / pitch) + 1;
  if (lines < 1) return [];
  const build = (ys) => {
    const out = [{ x: 9, y: 0, w: n - 18, scale: scale === 1 ? 1 : 0 }];
    for (const y of ys) {
      const hit = y + tall >= n - 9 && y <= n - 5; // alignment pattern rows
      out.push({ x: 9, y, w: Math.min(n - 10 - locked, hit ? n - 20 : 99), scale });
    }
    return out;
  };
  const spread = (from, to, k) => Array.from({ length: k }, (_, i) => Math.round(k > 1 ? from + ((to - from) * i) / (k - 1) : (from + to) / 2));
  const last = n - 1 - tall;
  const options = [build(spread(9, last, lines))];
  // Same lines, but only the last one next to the alignment pattern
  const above = n - 10 - tall, k = Math.floor((above - 9) / pitch) + 1;
  if (above >= 9 && last - above >= pitch) options.push(build([...spread(9, above, k), last]));
  if (above >= 9) options.push(build(spread(9, above, k)));
  return options;
}

const LETTER = 2, WORD = 5;
const measure = (word, scale) => [...word].reduce((s, c) => s + Math.ceil(glyph(c)[0] * scale) + LETTER, -LETTER);

function flow(words, list, start) {
  const rows = list.map(() => []);
  let s = start, used = 0;
  for (const word of words) for (;;) {
    if (s >= list.length) return null;
    const slot = list[s], w = slot.scale ? measure(word, slot.scale) : Infinity;
    const need = rows[s].length ? used + WORD - 1 + w : w;
    if (need <= slot.w) { rows[s].push(word); used = need; break; }
    s++; used = 0;
  }
  return rows;
}

function layout(words, n, scale, locked) {
  let best = null;
  for (const list of slotOptions(n, scale, locked)) for (let start = 0; start < list.length; start++) {
    const rows = flow(words, list, start);
    if (!rows) continue;
    const filled = rows.map((r, i) => (r.length ? i : -1)).filter((i) => i >= 0);
    const middle = (filled[0] + filled[filled.length - 1]) / 2;
    const cost = Math.abs(middle - list.length / 2) - list.length * 0.1;
    if (!best || cost < best.cost) best = { cost, list, rows };
  }
  return best;
}

function place(strokes, defs, x, y, kind, scale = 1) {
  for (const def of defs) strokes.push({
    kind, scale, pts: polyline(def, 0.2 / scale).map(([a, b]) => [a * scale + x, b * scale + y]) });
}

function compose({ words, n, scale, locked, figure, ornaments, tight, random }) {
  const plan = layout(words, n, scale, locked);
  if (!plan) return null;
  const strokes = [];
  let last = '';
  const ornament = (x, y) => {
    const pool = ORNAMENTS.filter((o) => o !== last);
    last = pool[Math.floor(random() * pool.length)];
    place(strokes, glyph(last).slice(1), x, y, 'art');
  };
  plan.list.forEach((slot, i) => {
    const row = plan.rows[i];
    if (!row.length) {
      if (!ornaments) return;
      const count = Math.floor((slot.w + 3) / 8);
      const pad = Math.floor((slot.w - (count * 8 - 3)) / 2);
      const drop = Math.round(slot.scale ? 2 * slot.scale - 2 : 0);
      for (let k = 0; k < count; k++) ornament(slot.x + pad + k * 8, slot.y + drop);
      return;
    }
    let spare = slot.w - row.reduce((s, w) => s + measure(w, scale) + WORD - 1, 1 - WORD);
    const lone = ornaments && !tight && spare >= 8;
    // Without the reserve the right side is noisy: hug the left
    let x = slot.x + (tight ? 0 : lone ? Math.floor((spare - 7) / 3) : Math.floor(spare / 2));
    for (const word of row) {
      for (const c of word) {
        const g = glyph(c);
        place(strokes, g.slice(1), x, slot.y, 'text', scale);
        x += Math.ceil(g[0] * scale) + LETTER;
      }
      x += WORD - 1 - LETTER;
    }
    if (lone) ornament(Math.min(x + 1, slot.x + slot.w - 5), slot.y + Math.round(2 * scale - 2));
  });
  const f = FIGURES[figure];
  const room = n - 18; // rows 9 .. n-10, columns 0..5
  if (f && f.h < room) {
    const count = Math.max(1, Math.floor((room + 1) / (f.h + 3)));
    const slack = (room - (count * (f.h + 3) - 3)) / (count + 1);
    for (let k = 0; k < count; k++) place(strokes, f.strokes, 0, 9 + Math.floor(slack * (k + 1)) + k * (f.h + 3), 'art');
  }
  return strokes;
}

function distances(strokes, n) {
  const d = new Float32Array(n * n).fill(99);
  for (const s of strokes) for (const [x, y] of s.pts)
    for (let r = Math.max(0, Math.round(y) - 3); r <= Math.min(n - 1, Math.round(y) + 3); r++)
      for (let c = Math.max(0, Math.round(x) - 3); c <= Math.min(n - 1, Math.round(x) + 3); c++) {
        const e = Math.hypot(c - x, r - y);
        if (e < d[r * n + c]) d[r * n + c] = e;
      }
  return d;
}

/** What the drawing would like every module to be, most important first. */
function wishes(strokes, n, random) {
  const text = distances(strokes.filter((s) => s.kind === 'text'), n);
  const art = distances(strokes.filter((s) => s.kind === 'art'), n);
  const out = [];
  for (let cell = 0; cell < n * n; cell++) {
    const t = text[cell], a = art[cell], d = Math.min(t, a), k = t <= a ? 3 : 0.6; // legible letters matter most
    let dark = false, weight;
    if (d < 0.3) { dark = true; weight = 3 * k; }
    else if (d < 0.5) weight = 0.3;
    else if (d < 1.1) weight = 4 * k;
    else if (d < 1.7) weight = 2.5 * k;
    else weight = 1;
    out.push({ cell, dark, weight, order: weight + random() * 0.4 });
  }
  return out.sort((p, q) => q.order - p.order);
}

/** Bend strokes so they pass around light centres and through dark ones. */
function bend(strokes, modules, n, wobble, random) {
  const KEEP = 0.5;
  for (const s of strokes) {
    if (s.pts.length < 2) continue;
    const phase = random() * 6.28, phase2 = random() * 6.28;
    const home = s.pts.map(([x, y]) => [
      x + wobble * Math.sin(y * 1.3 + phase), y + wobble * Math.sin(x * 1.1 + phase2)]);
    let pts = home.map((p) => p.slice());
    const closed = Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 1e-6;
    const L = pts.length;
    for (let it = 0; it < 60; it++) {
      const next = pts.map((p, i) => {
        const a = pts[i ? i - 1 : closed ? L - 2 : 0], b = pts[i < L - 1 ? i + 1 : closed ? 1 : L - 1];
        let x = p[0] + 0.3 * ((a[0] + b[0]) / 2 - p[0]) + 0.12 * (home[i][0] - p[0]);
        let y = p[1] + 0.3 * ((a[1] + b[1]) / 2 - p[1]) + 0.12 * (home[i][1] - p[1]);
        const c = Math.round(x), r = Math.round(y);
        if (c >= 0 && r >= 0 && c < n && r < n) {
          const dx = x - c, dy = y - r, d = Math.hypot(dx, dy);
          if (modules[r * n + c]) { x -= dx * 0.25; y -= dy * 0.25; }
          else if (d < KEEP) {
            // Slide sideways, off the line of travel
            let tx = b[0] - a[0], ty = b[1] - a[1];
            const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
            const side = -dx * ty + dy * tx;
            const sign = Math.abs(side) > 0.02 ? Math.sign(side) : ((r + c) % 2 ? 1 : -1);
            const f = (KEEP - d) * 0.6;
            x += -ty * sign * f; y += tx * sign * f;
          }
        }
        return [x, y];
      });
      if (closed) next[L - 1] = next[0].slice();
      pts = next;
    }
    s.pts = pts;
  }
}

function blur(f, size, sigma) {
  const R = Math.ceil(sigma * 2.5), k = [];
  for (let i = -R; i <= R; i++) k.push(Math.exp((-i * i) / (2 * sigma * sigma)));
  const sum = k.reduce((a, b) => a + b), tmp = new Float32Array(f.length), out = new Float32Array(f.length);
  for (const [src, dst, sx, sy] of [[f, tmp, 1, 0], [tmp, out, 0, 1]])
    for (let y = R; y < size - R; y++) for (let x = R; x < size - R; x++) {
      let v = 0;
      for (let i = -R; i <= R; i++) v += k[i + R] * src[(y + i * sy) * size + x + i * sx];
      dst[y * size + x] = v / sum;
    }
  return out;
}

const MARGIN = 1;
const SCALES = [2.5, 2, 1.75, 1.5, 1.25, 1];

/** Ink coverage, RES samples per module, module centres at (c + .5 + MARGIN) * RES. */
function paint(strokes, qr, pen, dot, RES) {
  const { n, modules } = qr, size = (n + 2 * MARGIN) * RES + 1;
  const f = new Float32Array(size * size);
  const px = (v) => (v + 0.5 + MARGIN) * RES;
  const stamp = (x, y, rad, put) => {
    const X = px(x), Y = px(y), R = rad * RES;
    for (let j = Math.max(0, Math.floor(Y - R - 1)); j <= Math.min(size - 1, Y + R + 1); j++)
      for (let i = Math.max(0, Math.floor(X - R - 1)); i <= Math.min(size - 1, X + R + 1); i++)
        put(j * size + i, Math.max(0, Math.min(1, R - Math.hypot(i - X, j - Y) + 0.5)));
  };
  const add = (i, v) => { if (v > f[i]) f[i] = v; };
  const cut = (i, v) => { if (1 - v < f[i]) f[i] = 1 - v; };
  const fixed = functionModules(qr.version, qr.mask);
  const inFinder = (r, c) => (r < 7 && (c < 7 || c >= n - 7)) || (r >= n - 7 && c < 7);
  const inAlign = (r, c) => Math.abs(r - n + 7) <= 2 && Math.abs(c - n + 7) <= 2;

  for (const s of strokes) {
    const thick = pen * s.scale ** 0.6, w = s.pts.length === 1 ? thick * 1.25 : thick;
    for (let i = 0; i < s.pts.length; i++) {
      const [x, y] = s.pts[i], q = s.pts[i + 1];
      stamp(x, y, w, add);
      if (q) stamp((x + q[0]) / 2, (y + q[1]) / 2, w, add);
    }
  }
  const near = distances(strokes, n);
  const isolated = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const cell = r * n + c;
    if (inFinder(r, c) || inAlign(r, c)) continue;
    if (modules[cell]) {
      const stray = near[cell] > 0.45;
      stamp(c, r, stray ? dot : Math.max(dot, 0.3), add);
      if (stray && fixed[cell] < 0) isolated.push(cell);
    }
  }
  // Neighbouring strays join into little squiggles
  const set = new Set(isolated);
  for (const cell of isolated) for (const [dr, dc] of [[0, 1], [1, 0]]) {
    const r = Math.floor(cell / n), c = cell % n;
    if (c + dc < n && set.has(cell + dr * n + dc)) for (let t = 0; t <= 1; t += 0.1) stamp(c + dc * t, r + dr * t, 0.17, add);
  }
  for (let cell = 0; cell < n * n; cell++) if (!modules[cell]) stamp(cell % n, Math.floor(cell / n), 0.29, cut);

  const g = blur(f, size, RES * 0.13);
  // Finder and alignment patterns: crisp rounded squares, never bent
  const box = (cx, cy, half, rad, i, j) => {
    const qx = Math.abs(i - px(cx)) / RES - half + rad, qy = Math.abs(j - px(cy)) / RES - half + rad;
    return rad - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0);
  };
  const cov = (d) => Math.max(0, Math.min(1, d * RES * 0.5 + 0.5));
  const eye = (cx, cy, outer, inner, core) => {
    const R = Math.ceil((outer + 0.5) * RES);
    for (let j = Math.max(0, px(cy) - R | 0); j <= Math.min(size - 1, px(cy) + R); j++)
      for (let i = Math.max(0, px(cx) - R | 0); i <= Math.min(size - 1, px(cx) + R); i++) {
        const o = box(cx, cy, outer, 0.6, i, j);
        const v = Math.max(Math.min(cov(o), 1 - cov(box(cx, cy, inner, 0.35, i, j))), cov(box(cx, cy, core, core > 1 ? 0.45 : 0.4, i, j)));
        const k = j * size + i;
        g[k] = o > 0 ? v : Math.max(v, g[k]);
      }
  };
  eye(3, 3, 3.5, 2.5, 1.5); eye(n - 4, 3, 3.5, 2.5, 1.5); eye(3, n - 4, 3.5, 2.5, 1.5);
  eye(n - 7, n - 7, 2.5, 1.5, 0.52);
  return { g, size, strays: isolated.length };
}

/** Marching squares at level .5, returned as closed polygons in module units (0..n). */
function contours(g, size, RES) {
  const next = new Map(), at = (x, y) => g[y * size + x];
  const pt = new Map();
  const edge = (x, y, dir) => { // dir 0: (x,y)-(x+1,y), 1: (x,y)-(x,y+1)
    const id = (y * size + x) * 2 + dir;
    if (!pt.has(id)) {
      const a = at(x, y), b = dir ? at(x, y + 1) : at(x + 1, y), t = (0.5 - a) / (b - a);
      pt.set(id, [(x + (dir ? 0 : t)) / RES - MARGIN, (y + (dir ? t : 0)) / RES - MARGIN]);
    }
    return id;
  };
  for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
    const k = (at(x, y) > 0.5) | ((at(x + 1, y) > 0.5) << 1) | ((at(x + 1, y + 1) > 0.5) << 2) | ((at(x, y + 1) > 0.5) << 3);
    if (k === 0 || k === 15) continue;
    const T = () => edge(x, y, 0), R = () => edge(x + 1, y, 1), B = () => edge(x, y + 1, 0), L = () => edge(x, y, 1);
    const link = (a, b) => next.set(a, b); // ink on a consistent side
    switch (k) {
      case 1: link(L(), T()); break; case 2: link(T(), R()); break;
      case 3: link(L(), R()); break; case 4: link(R(), B()); break;
      case 5: link(L(), T()); link(R(), B()); break; case 6: link(T(), B()); break;
      case 7: link(L(), B()); break; case 8: link(B(), L()); break;
      case 9: link(B(), T()); break; case 10: link(T(), R()); link(B(), L()); break;
      case 11: link(B(), R()); break; case 12: link(R(), L()); break;
      case 13: link(R(), T()); break; case 14: link(T(), L()); break;
    }
  }
  const polys = [];
  while (next.size) {
    const first = next.keys().next().value, poly = [];
    for (let id = first; next.has(id);) { poly.push(pt.get(id)); const to = next.get(id); next.delete(id); id = to; }
    if (poly.length > 6) polys.push(poly);
  }
  return polys;
}

function toPath(polys) {
  const f = (v) => +v.toFixed(2);
  return polys.map((poly) => {
    // Every other contour point is enough; quadratic midpoints keep it smooth
    const p = poly.filter((_, i) => i % 2 === 0), n = p.length;
    const mid = (i) => [(p[i % n][0] + p[(i + 1) % n][0]) / 2, (p[i % n][1] + p[(i + 1) % n][1]) / 2];
    let d = `M${f(mid(0)[0])} ${f(mid(0)[1])}`;
    for (let i = 1; i <= n; i++) { const m = mid(i); d += `Q${f(p[i % n][0])} ${f(p[i % n][1])} ${f(m[0])} ${f(m[1])}`; }
    return d + 'Z';
  }).join('');
}

export function splitText(text) {
  const skipped = new Set();
  const words = text.trim().split(/\s+/).map((w) => [...w.normalize('NFC')].filter((c) => {
    if (c === '️') return false;
    if (glyph(c)) return true;
    skipped.add(c); return false;
  }).join('')).filter(Boolean);
  return { words, skipped: [...skipped] };
}

/**
 * options: { payload, text, figure, ornaments, pen (module units), wobble, seed, version (0 = auto) }
 * Returns { path, n, version, strays, skipped } or { error: 'empty' | 'payload' | 'text' }.
 */
export function drawQR(options) {
  const { payload, text, figure = 'cat', ornaments = true, pen = 0.3, wobble = 0.12, seed = 1, version = 0, dot = 0.33 } = options;
  const { words, skipped } = splitText(text);
  if (!payload) return { error: 'empty' };
  const bytes = new TextEncoder().encode(payload).length;
  const fits = VERSIONS.filter((v) => bytes <= capacity(v) && (!version || v === version));
  if (!fits.length) return { error: 'payload' };
  let best = null;
  for (const v of fits) {
    const n = sizeOf(v);
    // Payload bits fill two-column strips from the right edge inwards
    const strip = 2 * Math.ceil(((bytes + 2) * 8 * (v === 6 ? 2 : 1)) / (2 * (n - 9)));
    for (const locked of [strip, strip >> 1, 0]) for (const scale of SCALES) {
      const random = rng(seed + v * 101);
      const strokes = compose({ words, n, scale, locked, figure, ornaments, tight: locked < strip, random });
      if (!strokes) continue;
      const qr = encodeSteered(payload, v, wishes(strokes, n, random));
      // Few broken wishes, large letters
      const cost = qr.penalty / (n * n) - 14 * (scale / n) + v * 0.05 + (v === 6 ? 0.1 : 0);
      if (!best || cost < best.cost) best = { cost, qr, strokes, random, scale };
    }
  }
  if (!best) return { error: 'text' };
  const { qr, strokes, random } = best, RES = 10;
  bend(strokes, qr.modules, qr.n, wobble, random);
  const { g, size, strays } = paint(strokes, qr, pen, dot, RES);
  return { path: toPath(contours(g, size, RES)), n: qr.n, version: qr.version, scale: best.scale, modules: qr.modules, strays, skipped };
}

export function toSVG({ path, n }, ink = '#1a1822', paper = '#ffffff') {
  const q = 4, s = n + 2 * q;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-q} ${-q} ${s} ${s}" width="${s * 24}" height="${s * 24}">`
    + `<rect x="${-q}" y="${-q}" width="${s}" height="${s}" fill="${paper}"/><path d="${path}" fill="${ink}" fill-rule="evenodd"/></svg>`;
}
