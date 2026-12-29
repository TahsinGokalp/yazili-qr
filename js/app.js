import { drawQR, toSVG } from './ink.js';

const T = {
  tr: {
    title: 'Yazılı QR', canvas: 'Yazıdan oluşan QR kod', payload: 'Okutunca açılacak bağlantı',
    payloadHint: 'Kısa bağlantı daha temiz sonuç verir.', text: "QR'ın içindeki yazı", figure: 'Soldaki çizim',
    cat: 'Kedi', heart: 'Kalp', flower: 'Çiçek', smile: 'Gülen yüz', none: 'Yok', ink: 'Mürekkep',
    pen: 'Kalem kalınlığı', wobble: 'El titremesi', ornaments: 'Boş yerlere küçük çizimler',
    png: 'PNG indir', svg: 'SVG indir', reroll: 'Yeniden çiz',
    ok: 'Kod denendi, okunuyor.', bad: 'Kod okunamadı. Yeniden çiz ya da kalem kalınlığını değiştir.',
    eEmpty: 'Okutunca açılacak bağlantıyı yaz.', ePayload: 'Bağlantı çok uzun. Kısaltılmış bir bağlantı kullan.',
    eText: 'Yazı sığmadı. Daha kısa yaz ya da uzun kelimeyi böl.', skipped: 'Çizilemeyen karakterler atlandı:',
    sample: 'Merhaba beni okut!', colors: ['Siyah', 'Mavi', 'Kırmızı', 'Yeşil', 'Mor'],
  },
  en: {
    title: 'Handwritten QR', canvas: 'QR code made of handwriting', payload: 'Link to open when scanned',
    payloadHint: 'Shorter links look cleaner.', text: 'Writing inside the QR', figure: 'Drawing on the left',
    cat: 'Cat', heart: 'Heart', flower: 'Flower', smile: 'Smiley', none: 'None', ink: 'Ink',
    pen: 'Pen thickness', wobble: 'Hand wobble', ornaments: 'Small drawings in empty spots',
    png: 'Download PNG', svg: 'Download SVG', reroll: 'Redraw',
    ok: 'Tested: the code scans.', bad: 'The code did not scan. Redraw it or change the pen thickness.',
    eEmpty: 'Enter the link to open when scanned.', ePayload: 'The link is too long. Use a shortened one.',
    eText: 'The writing does not fit. Shorten it or split the long word.', skipped: 'Skipped characters that cannot be drawn:',
    sample: 'Hello, please scan me!', colors: ['Black', 'Blue', 'Red', 'Green', 'Purple'],
  },
};
const INKS = ['#1a1822', '#1f3f94', '#8f1d22', '#12502f', '#4f2380'];
const FIGS = ['cat', 'heart', 'flower', 'smile', 'none'];
const $ = (id) => document.getElementById(id);

const state = {
  lang: (navigator.language || 'tr').startsWith('tr') ? 'tr' : 'en',
  payload: 'https://github.com/TahsinGokalp', text: '', figure: 'cat', ink: INKS[0], pen: 30, wobble: 12, ornaments: true, seed: 1,
};
state.text = T[state.lang].sample;
let current = null;

const radios = (host, name, values, body) => {
  host.innerHTML = values.map((v) => `<label><input type="radio" name="${name}" value="${v}"${state[name] === v ? ' checked' : ''}>${body(v)}</label>`).join('');
  host.addEventListener('change', (e) => { state[name] = e.target.value; render(); });
};
radios($('figures'), 'figure', FIGS, (v) => `<span data-i18n="${v}"></span>`);
radios($('inks'), 'ink', INKS, (v) => `<span style="--c:${v}"></span>`);

function translate() {
  const t = T[state.lang];
  document.documentElement.lang = state.lang;
  document.title = t.title;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t[el.dataset.i18n]; });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => el.setAttribute('aria-label', t[el.dataset.i18nAria]));
  document.querySelectorAll('#inks input').forEach((el, i) => el.setAttribute('aria-label', t.colors[i]));
  document.querySelectorAll('[data-lang]').forEach((el) => el.setAttribute('aria-pressed', el.dataset.lang === state.lang));
}

function rasterize(result, ink, width) {
  const total = result.n + 8, canvas = document.createElement('canvas');
  canvas.width = canvas.height = width;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, width);
  ctx.scale(width / total, width / total); ctx.translate(4, 4);
  ctx.fillStyle = ink; ctx.fill(new Path2D(result.path), 'evenodd');
  return canvas;
}

function scans(result) {
  return [600, 360].every((w) => {
    const { data } = rasterize(result, state.ink, w).getContext('2d').getImageData(0, 0, w, w);
    const hit = window.jsQR(data, w, w);
    return hit && new TextDecoder().decode(new Uint8Array(hit.binaryData)) === state.payload.trim();
  });
}

function render() {
  const t = T[state.lang], status = $('status');
  const result = drawQR({ ...state, payload: state.payload.trim(), pen: state.pen / 100, wobble: state.wobble / 100 });
  current = result.error ? null : result;
  $('png').disabled = $('svg').disabled = !current;
  $('qr').classList.toggle('stale', !current);
  if (!current) {
    status.dataset.state = 'bad';
    status.textContent = { empty: t.eEmpty, payload: t.ePayload, text: t.eText }[result.error];
    return;
  }
  $('qr').innerHTML = toSVG(result, state.ink);
  const ok = scans(result);
  status.dataset.state = ok ? 'ok' : 'bad';
  status.textContent = (ok ? t.ok : t.bad) + (result.skipped.length ? ` ${t.skipped} ${result.skipped.join(' ')}` : '');
}

let timer;
const later = () => { clearTimeout(timer); timer = setTimeout(render, 180); };
for (const id of ['payload', 'text', 'pen', 'wobble']) {
  $(id).value = state[id];
  $(id).addEventListener('input', (e) => { state[id] = e.target.type === 'range' ? +e.target.value : e.target.value; later(); });
}
$('ornaments').checked = state.ornaments;
$('ornaments').addEventListener('change', (e) => { state.ornaments = e.target.checked; render(); });
$('reroll').addEventListener('click', () => { state.seed++; render(); });
document.querySelectorAll('[data-lang]').forEach((el) => el.addEventListener('click', () => {
  if (state.text === T[state.lang].sample) $('text').value = state.text = T[el.dataset.lang].sample;
  state.lang = el.dataset.lang; translate(); render();
}));

function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
$('png').addEventListener('click', () => current && rasterize(current, state.ink, 2048).toBlob((b) => save(b, 'yazili-qr.png')));
$('svg').addEventListener('click', () => current && save(new Blob([toSVG(current, state.ink)], { type: 'image/svg+xml' }), 'yazili-qr.svg'));

translate();
render();
