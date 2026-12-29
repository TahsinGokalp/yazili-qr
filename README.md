# Yazılı QR

El yazısı ve küçük çizimlerden oluşan, telefonla okunan QR kod üretir. Her şey tarayıcıda çalışır; bağlantı ve yazı hiçbir sunucuya gönderilmez. Yalnız arayüz yazı tipi Google Fonts'tan gelir.

## Çalıştırma

```bash
npm start   # http://localhost:8766
npm test    # Node 20+, kurulum gerektirmez
```

Framework ve derleme adımı yoktur.

## Nasıl çalışıyor

1. **Yerleşim** (`js/ink.js`): Tek çizgili harfler (`js/font.js`) QR ızgarasına oturtulur ve her karenin koyu mu açık mı olması istendiği çıkarılır.
2. **Kodlama** (`js/qr.js`): Bağlantıdan sonra kalan dolgu bitlerini okuyucular yok sayar. Bu bitler, GF(2) üzerinde denklem çözülerek kareleri istenen renge getirecek şekilde seçilir. Bağlantı değişmez, hata düzeltme payı harcanmaz.
3. **Çizim** (`js/ink.js`): Denetlenemeyen kareler için çizgiler açık merkezlerin çevresinden dolanır, koyu merkezlerden geçer. Sonuç tek bir vektör yoldur.
4. **Denetim** (`js/app.js`): Her çizim jsQR ile iki boyutta okutulur, sonuç ekranda gösterilir.

## Sınırlar

- Sürüm 2-6, hata düzeltme düzeyi L, en çok 134 bayt bağlantı.
- Bağlantının kendi bitleri sağ tarafta sabittir. Bağlantı uzadıkça sağdaki dağınık noktalar artar.
- Nokta tabanlı kodlar düz karelerden daha az dayanıklıdır; OpenCV'nin klasik çözücüsü çoğunu okuyamaz. Basmadan önce telefonla dene.

`vendor/jsQR.js`: [jsQR 1.4.0](https://github.com/cozmo/jsQR), Apache-2.0.
