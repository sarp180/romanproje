# Okuduğunu Yaşamaya Var Mısın? — Romanın Mekân Yolculuğu

Statik site; derleme gerekmez.

| Dosya | Görev |
|---|---|
| `data.js` | **Tüm roman içeriği.** Yeni roman = yalnızca bu dosyayı değiştir. |
| `index.html` | İskelet |
| `styles.css` | Tasarım (mobil öncelikli + baskı posteri) |
| `app.js` | Harita, duraklar, not defteri, QR, poster |

## Yerelde açmak
`index.html` dosyasına çift tıklamak yeterli. (QR kodlar telefonda ancak site yayınlandığında çalışır.)

## Yayınlamak (ör. GitHub Pages)
1. Bu klasörü bir GitHub deposuna yükle → Settings → Pages → Branch: `main` / root.
2. Verilen adresi `data.js` içindeki `siteUrl` alanına yaz (ör. `"https://kullanici.github.io/romanproje/"`).
3. Posteri yeniden yazdır; QR kodlar artık yeni adrese gider.

## Harita altlığı
CARTO Positron artık ücretsiz bir anahtar istiyor: https://carto.com/basemaps/apikey → anahtarı `data.js` → `cartoKey` alanına yaz. Boş bırakılırsa OpenStreetMap altlığı soluk tonda kullanılır.

## Kullanım
- `?durak=3` → doğrudan 3. durak. `?durak=3&sv` → 3. durağın 360° görünümü açık gelir. `?poster` → doğrudan poster önizlemesi.
- Üst köşedeki ay/güneş düğmesi koyu temayı açar; seçim tarayıcıda hatırlanır. Site varsayılan olarak açık temayla açılır.
- 360° görünüm site içinde açılır; bir noktada sokak çekimi yoksa "Uydu" sekmesine geçilebilir.
- "Dönemde Gez (Sanal Sahne)": Her durakta romanın dönemine ait, içinde yürünebilen bir 3B mekân açılır (`?durak=3&donem` ile doğrudan). Fareyle ya da parmakla sürükleyerek bakılır; W A S D, ok tuşları ya da ekrandaki düğmelerle yürünür (Shift ile daha hızlı). Telefonda cihaz hareketiyle de bakılabilir. Bilgi noktalarına yaklaşınca ya da tıklayınca tarihî açıklama ve romandan alıntı içeren kart açılır; kırmızı halkalar diğer bakış noktasına geçirir. Mekânlar `sahne.js` içinde Three.js ile kurulur ve Three.js yalnızca sahne açıldığında yüklenir.
- Sahne verisi `data.js` → `donemSahnesi` alanındadır. Arşiv fotoğrafı eklemek için bir bilgi noktasına `gorsel: { src, aciklama, kaynak, sayfa }`, bakış noktasına sergi panosu olarak koymak için `pano: { src, kaynak }` ekleyin. Fotoğrafları depoda bir klasöre (ör. `arsiv/`) koymak, her ağda açılmalarını sağlar.
- Klavye: ← / → duraklar arasında geçiş.
- Öğrenci notları yalnız o cihazın tarayıcısında (`localStorage`) saklanır.
- Poster: "Sergi Posteri (A3/A4)" → boyut seç → "Yazdır / PDF" → yazdırma penceresinde "PDF olarak kaydet", kenar boşluğu "Yok".

## Yeni roman eklemek
`data.js` içindeki `kitap` ve `duraklar` dizisini doldur. Her durak: `baslik, yer, zaman, koordinat [enlem, boylam], zoom, ozet, alinti {metin, kaynak}, gorsel {src, aciklama}, sorular []`. Durak sayısı serbesttir.
