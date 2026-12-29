// QR encoder (error level L, versions 2-6) that can steer its own modules.
//
// After the payload and its terminator, the remaining data bits are ignored by
// readers. Every module is an affine function (over GF(2)) of those free bits,
// so we can ask for wanted module colours in priority order and solve for them.
// The payload itself is never altered.

const SPEC = { // data codewords per block, ecc codewords per block, blocks
  2: [34, 10, 1], 3: [55, 15, 1], 4: [80, 20, 1], 5: [108, 26, 1], 6: [68, 18, 2],
};
export const VERSIONS = Object.keys(SPEC).map(Number);
export const sizeOf = (v) => 17 + 4 * v;
export const capacity = (v) => SPEC[v][0] * SPEC[v][2] - 2; // bytes, byte mode

const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = EXP[i + 255] = x; LOG[x] = i;
  x <<= 1; if (x & 256) x ^= 0x11d;
}
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function generator(n) {
  let g = [1];
  for (let i = 0; i < n; i++) {
    const next = new Array(g.length + 1).fill(0);
    g.forEach((c, j) => { next[j] ^= c; next[j + 1] ^= mul(c, EXP[i]); });
    g = next;
  }
  return g.slice(1);
}

function ecc(data, gen) {
  const rem = new Uint8Array(gen.length);
  for (const d of data) {
    const f = d ^ rem[0];
    rem.copyWithin(0, 1); rem[rem.length - 1] = 0;
    if (f) for (let j = 0; j < gen.length; j++) rem[j] ^= mul(gen[j], f);
  }
  return rem;
}

const MASKS = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** Fixed modules: 0/1 value, or -1 for data modules. Format bits depend on mask. */
export function functionModules(v, mask = 0) {
  const n = sizeOf(v), f = new Int8Array(n * n).fill(-1);
  const set = (r, c, d) => { if (r >= 0 && c >= 0 && r < n && c < n) f[r * n + c] = d ? 1 : 0; };
  for (const [R, C] of [[0, 0], [0, n - 7], [n - 7, 0]])
    for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) {
      const e = Math.max(Math.abs(r - 3), Math.abs(c - 3));
      set(R + r, C + c, e === 3 || e <= 1);
    }
  for (let i = 8; i < n - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++)
    set(n - 7 + r, n - 7 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  // Format information: level L is 01
  const d = (1 << 3) | mask;
  let rem = d;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
  const bits = ((d << 10) | rem) ^ 0x5412, b = (i) => (bits >> i) & 1;
  for (let i = 0; i <= 5; i++) set(i, 8, b(i));
  set(7, 8, b(6)); set(8, 8, b(7)); set(8, 7, b(8));
  for (let i = 9; i < 15; i++) set(8, 14 - i, b(i));
  for (let i = 0; i < 8; i++) set(8, n - 1 - i, b(i));
  for (let i = 8; i < 15; i++) set(n - 15 + i, 8, b(i));
  set(n - 8, 8, 1);
  return f;
}

function dataPath(v) {
  const n = sizeOf(v), f = functionModules(v), out = [];
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let i = 0; i < n; i++) {
      const r = up ? n - 1 - i : i;
      for (const c of [right, right - 1]) if (f[r * n + c] < 0) out.push(r * n + c);
    }
  }
  return out;
}

/**
 * wants: [{ cell, dark, weight }] sorted by priority (most important first).
 * Returns { n, version, mask, modules, missed }.
 */
export function encodeSteered(text, version, wants) {
  const [nd, ne, nb] = SPEC[version];
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > capacity(version)) return null;
  const n = sizeOf(version), path = dataPath(version), gen = generator(ne);

  const base = new Uint8Array(nd * nb);
  let len = 0;
  const push = (val, count) => {
    for (let i = count - 1; i >= 0; i--, len++) base[len >> 3] |= ((val >> i) & 1) << (7 - (len & 7));
  };
  push(4, 4); push(bytes.length, 8); bytes.forEach((x) => push(x, 8));
  const fixedBits = Math.min(len + 4, nd * nb * 8); // terminator

  // Position in the interleaved stream of codeword i in block b
  const dataPos = (b, i) => i * nb + b, eccPos = (b, i) => nd * nb + i * nb + b;
  const codewordBits = (nd + ne) * nb * 8;
  const vars = nd * nb * 8 - fixedBits + (path.length - codewordBits);
  const W = Math.ceil(vars / 32) || 1;
  const coef = Array.from({ length: path.length }, () => new Uint32Array(W));
  const constant = new Uint8Array(path.length);
  const flip = (bit, k) => { coef[bit][k >> 5] ^= 1 << (k & 31); };

  for (let b = 0; b < nb; b++) {
    const block = base.slice(b * nd, (b + 1) * nd), e = ecc(block, gen);
    for (let i = 0; i < nd; i++) for (let k = 0; k < 8; k++) constant[dataPos(b, i) * 8 + k] = (block[i] >> (7 - k)) & 1;
    for (let i = 0; i < ne; i++) for (let k = 0; k < 8; k++) constant[eccPos(b, i) * 8 + k] = (e[i] >> (7 - k)) & 1;
  }
  let k = 0;
  for (let bit = fixedBits; bit < nd * nb * 8; bit++, k++) {
    const cw = bit >> 3, b = Math.floor(cw / nd), unit = new Uint8Array(nd);
    unit[cw % nd] = 1 << (7 - (bit & 7));
    flip(dataPos(b, cw % nd) * 8 + (bit & 7), k);
    ecc(unit, gen).forEach((x, i) => { for (let j = 0; j < 8; j++) if ((x >> (7 - j)) & 1) flip(eccPos(b, i) * 8 + j, k); });
  }
  for (let bit = codewordBits; bit < path.length; bit++, k++) flip(bit, k); // remainder bits

  const bitOf = new Int32Array(n * n).fill(-1);
  path.forEach((cell, i) => { bitOf[cell] = i; });
  const maskByte = (cell) => {
    let m = 0;
    for (let i = 0; i < 8; i++) if (MASKS[i](Math.floor(cell / n), cell % n)) m |= 1 << i;
    return m;
  };

  // Greedy elimination; the right-hand side carries all 8 masks at once.
  const pivots = [], penalty = new Float64Array(8);
  for (const { cell, dark, weight } of wants) {
    const bit = bitOf[cell];
    if (bit < 0) continue;
    const row = coef[bit].slice();
    let rhs = (dark ? 255 : 0) ^ (constant[bit] ? 255 : 0) ^ maskByte(cell);
    for (const p of pivots) if ((row[p.w] >>> p.s) & 1) {
      for (let i = 0; i < W; i++) row[i] ^= p.row[i];
      rhs ^= p.rhs;
    }
    const w = row.findIndex((x) => x !== 0);
    if (w >= 0) pivots.push({ row, rhs, w, s: 31 - Math.clz32(row[w]) });
    else for (let i = 0; i < 8; i++) if ((rhs >> i) & 1) penalty[i] += weight * (dark ? 1 : 1.3);
  }
  let mask = 0;
  for (let i = 1; i < 8; i++) if (penalty[i] < penalty[mask]) mask = i;

  const x = new Uint32Array(W);
  const parity = (row) => {
    let a = 0;
    for (let i = 0; i < W; i++) a ^= row[i] & x[i];
    a ^= a >>> 16; a ^= a >>> 8; a ^= a >>> 4; a ^= a >>> 2; a ^= a >>> 1;
    return a & 1;
  };
  for (let i = pivots.length - 1; i >= 0; i--) {
    const p = pivots[i];
    if (parity(p.row) !== ((p.rhs >> mask) & 1)) x[p.w] ^= 1 << p.s;
  }
  const modules = Uint8Array.from(functionModules(version, mask), (d) => (d > 0 ? 1 : 0));
  path.forEach((cell, i) => {
    modules[cell] = constant[i] ^ parity(coef[i]) ^ (MASKS[mask](Math.floor(cell / n), cell % n) ? 1 : 0);
  });
  return { n, version, mask, modules, penalty: penalty[mask], freeBits: vars };
}
