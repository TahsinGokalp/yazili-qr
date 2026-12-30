<p align="center">
  <img src="docs/hello.png" alt="A QR code whose dots form the handwritten words 'Hello, scan me!' and a cat" width="420">
</p>

<h1 align="center">Yazılı QR · Handwritten QR</h1>

<p align="center">
  <b>A QR code you can read, and so can your phone.</b><br>
  <i>Hem senin hem telefonunun okuyabildiği QR kod.</i>
</p>

<p align="center">
  <a href="https://tahsingokalp.github.io/yazili-qr/">Try it · Dene</a> ·
  <a href="#english">English</a> ·
  <a href="#türkçe">Türkçe</a>
</p>

---

## English

Type a link and a short message. The message becomes the QR code: handwritten letters and small doodles take the place of the usual black squares. The codes above and below are real, so point your camera at one.

<p align="center">
  <img src="docs/selam.png" alt="Blue handwritten QR code that reads 'Selam, beni okut!'" width="300">
  <img src="docs/afiyet.png" alt="Red handwritten QR code that reads 'Afiyet olsun'" width="300">
</p>

### What it does

- **Writes your message into the code**, in upper and lower case, Turkish letters included.
- **Draws beside it.** Pick a cat, hearts, flowers or smileys for the left side. Small doodles can fill the empty spots.
- **Lets you change the look.** Five ink colours, pen thickness and hand wobble. "Redraw" gives you another version.
- **Tests every drawing.** The page scans its own code at two sizes and tells you whether it worked.
- **Exports PNG and SVG.**
- **Keeps your input in the browser.** The link and the message are never uploaded. Only the interface font comes from Google Fonts.

### How it works

No frameworks, no build step, no server.

1. **Lay out.** Single-stroke letters are placed on the QR grid. This gives a wish list: which modules should be dark and which should be light.
2. **Solve.** A QR code has padding after its data, and scanners ignore it. Every module depends on those padding bits through XOR, so the wish list becomes a system of linear equations. Solving it, most important modules first, turns much of the code into your message. The link stays exactly as you typed it, and no error correction is used up.
3. **Bend.** Some modules cannot be chosen. Strokes curve around the centres that must stay light, and a dot marks the ones that must be dark.
4. **Ink.** Strokes and dots are merged, softened and traced into a single vector outline.

### Good to know

- Short links and short messages look best. The bits of the link itself cannot be moved, and they show up as scattered dots on the right.
- The link can be up to 134 bytes. The message box takes 60 characters, but long words or long messages may not fit.
- These codes are less forgiving than plain square ones. Test with a few phones before you print, and do not print them too small.

### Run locally

```bash
npm start   # needs Python 3, serves http://localhost:8766
npm test    # needs Node 20 or newer, nothing to install
```

---

## Türkçe

Bir bağlantı ve kısa bir yazı gir. Yazın QR kodun kendisi olur: bildiğimiz siyah karelerin yerini el yazısı harfler ve küçük çizimler alır. Bu sayfadaki kodlar gerçek, kameranı tutup deneyebilirsin.

<p align="center">
  <img src="docs/site.png" alt="Yazılı QR arayüzü: solda kareli defter üstünde QR kod, sağda ayarlar" width="760">
</p>

### Neler yapıyor

- **Yazını kodun içine yazar.** Büyük ve küçük harf, Türkçe karakterler dahil.
- **Yanına çizim ekler.** Sol tarafa kedi, kalp, çiçek ya da gülen yüz seçebilirsin. Boş yerleri küçük çizimler doldurabilir.
- **Görünümü değiştirir.** Beş mürekkep rengi, kalem kalınlığı ve el titremesi var. "Yeniden çiz" başka bir çizim verir.
- **Her çizimi dener.** Sayfa kendi kodunu iki boyutta okutur ve sonucu söyler.
- **PNG ve SVG indirir.**
- **Yazdıkların tarayıcıda kalır.** Bağlantı ve yazı hiçbir yere gönderilmez. Yalnız arayüzün yazı tipi Google Fonts'tan gelir.

### Nasıl çalışıyor

Framework yok, derleme adımı yok, sunucu yok.

1. **Yerleştirme.** Tek çizgili harfler QR ızgarasına oturtulur. Böylece hangi karenin koyu, hangisinin açık olması istendiği belli olur.
2. **Çözme.** QR kodda verinin arkasında, okuyucuların yok saydığı dolgu bitleri vardır. Her kare bu bitlere XOR ile bağlıdır, yani istek listesi bir doğrusal denklem sistemidir. Sistem en önemli kareden başlayarak çözülünce kodun büyük bölümü yazına dönüşür. Bağlantın değişmez, hata düzeltme payı da harcanmaz.
3. **Bükme.** Bazı kareler seçilemez. Çizgiler açık kalması gereken merkezlerin çevresinden dolanır, koyu olması gerekenlere nokta konur.
4. **Mürekkep.** Çizgiler ve noktalar birleştirilir, yumuşatılır ve tek bir vektör şekle dönüştürülür.

### Bilmen gerekenler

- En iyi sonucu kısa bağlantı ve kısa yazı verir. Bağlantının kendi bitleri yerinden oynatılamaz; sağ tarafta dağınık noktalar olarak görünür.
- Bağlantı en çok 134 bayt olabilir. Yazı kutusu 60 karakter alır ama uzun kelimeler ve uzun yazılar sığmayabilir.
- Bu kodlar düz kareli QR kadar dayanıklı değildir. Bastırmadan önce birkaç telefonla dene ve çok küçük basma.

### Yerelde çalıştırma

```bash
npm start   # Python 3 ister, http://localhost:8766 adresinde açılır
npm test    # Node 20 ya da üstünü ister, kurulum gerekmez
```

---

## License · Lisans

[MIT](LICENSE). QR reading in the browser uses [jsQR](https://github.com/cozmo/jsQR), under [Apache-2.0](vendor/jsQR-LICENSE).
