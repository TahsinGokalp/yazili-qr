# Güvenlik

- **Korunan veriler:** Kullanıcının girdiği bağlantı ve yazı. Wi-Fi parolası gibi gizli bilgi içerebilir; tarayıcıdan çıkmaz, saklanmaz.
- **Roller ve sınırları:** Hesap ve rol yok.
- **Dış servisler:** Yalnız arayüz yazı tipi için Google Fonts. Kullanıcı girdisi gönderilmez.
- **Bozulmaması gerekenler:** Kullanıcı girdisi sayfaya HTML olarak yazılmaz (`textContent` kullanılır). Girdi hiçbir isteğe eklenmez.
- **Bilerek kabul edilen riskler:** Üretilen kodun açtığı adres denetlenmez.
- **Kapsam dışı:** Barındırma ayarları (belirlenecek).
