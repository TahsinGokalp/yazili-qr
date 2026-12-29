import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { drawQR } from '../js/ink.js';

const jsQR = createRequire(import.meta.url)('../vendor/jsQR.js');

/** Even-odd scanline fill of the outline; curves are flattened to their end points. */
function raster({ path, n }, scale = 10) {
  const w = (n + 8) * scale, data = new Uint8ClampedArray(w * w * 4).fill(255);
  const rows = Array.from({ length: w }, () => []);
  for (const sub of path.split('Z').filter(Boolean)) {
    const [start, ...qs] = sub.slice(1).split('Q');
    const pts = [start, ...qs].map((s) => s.split(' ').slice(-2).map((v) => (+v + 4) * scale));
    pts.forEach(([x0, y0], i) => {
      const [x1, y1] = pts[(i + 1) % pts.length];
      const lo = Math.min(y0, y1), hi = Math.max(y0, y1);
      for (let y = Math.ceil(lo - 0.5); y + 0.5 < hi; y++) if (y + 0.5 >= lo) rows[y].push(x0 + ((y + 0.5 - y0) / (y1 - y0)) * (x1 - x0));
    });
  }
  rows.forEach((xs, y) => {
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.ceil(xs[i] - 0.5); x + 0.5 < xs[i + 1]; x++) data.fill(0, (y * w + x) * 4, (y * w + x) * 4 + 3);
  });
  return { data, w };
}

const cases = [
  ['https://github.com/TahsinGokalp', 'Hi! my name is Deniz this is a valid QR code!'],
  ['https://example.com', 'Şeker gibi ÖĞÜN çığ'],
  ['https://example.com/a?b=ş&c=1', 'İZMİR'],
  ['WIFI:T:WPA;S:Ev;P:gizli1234;;', 'Wifi burada'],
  ['x', 'a'],
  ['https://example.com/' + 'u'.repeat(110), 'uzun'],
];
for (const [payload, text] of cases) for (const seed of [1, 2, 3]) {
  test(`${text} / ${payload.slice(0, 30)} / seed ${seed}`, () => {
    const r = drawQR({ payload, text, seed });
    assert.equal(r.error, undefined);
    const { data, w } = raster(r), hit = jsQR(data, w, w);
    assert.ok(hit, 'should be readable');
    assert.equal(new TextDecoder().decode(new Uint8Array(hit.binaryData)), payload);
  });
}

test('every module centre carries the encoded colour', () => {
  for (const pen of [0.26, 0.36]) for (const wobble of [0, 0.3]) {
    const r = drawQR({ payload: 'https://example.com', text: 'Merhaba dünya', pen, wobble });
    const { data, w } = raster(r);
    for (let y = 0; y < r.n; y++) for (let x = 0; x < r.n; x++)
      assert.equal(data[(((y + 4) * 10 + 5) * w + (x + 4) * 10 + 5) * 4] === 0 ? 1 : 0, r.modules[y * r.n + x], `row ${y} column ${x}`);
  }
});

test('reports input that cannot be drawn', () => {
  assert.equal(drawQR({ payload: '', text: 'a' }).error, 'empty');
  assert.equal(drawQR({ payload: 'x'.repeat(200), text: 'a' }).error, 'payload');
  assert.equal(drawQR({ payload: 'x', text: 'w'.repeat(30) }).error, 'text');
  assert.deepEqual(drawQR({ payload: 'x', text: 'a漢' }).skipped, ['漢']);
});
