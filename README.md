# Okuduğunu Yaşamaya Var Mısın? — Romanın Mekân Yolculuğu

Statik site; derleme gerekmez.

| Dosya | Görev |
|---|---|
| `data.js` | **Tüm roman içeriği.** Yeni roman = yalnızca bu dosyayı değiştir. |
| `index.html` | İskelet |
| `styles.css` | Tasarım (mobil öncelikli + baskı posteri) |
| `app.js` | Harita, duraklar, not defteri, QR, poster |

## Yerelde açmak
`index.html` dosyasına çift tıklayınca harita, duraklar ve poster açılır. 3B dönem sahneleri ise tarayıcı güvenliği nedeniyle dosyadan açılmaz; yayındaki adresten ya da bir yerel sunucudan (ör. `npx serve`) açın. QR kodlar her zaman yayındaki adrese gider.

## Yayınlamak (ör. GitHub Pages)
1. Bu klasörü bir GitHub deposuna yükle → Settings → Pages → Branch: `main` / root.
2. Verilen adresi `data.js` içindeki `siteUrl` alanına yaz (ör. `"https://kullanici.github.io/romanproje/"`).
3. Posteri yeniden yazdır; QR kodlar artık yeni adrese gider.

## Harita altlığı
CARTO Positron artık ücretsiz bir anahtar istiyor: https://carto.com/basemaps/apikey → anahtarı `data.js` → `cartoKey` alanına yaz. Boş bırakılırsa OpenStreetMap altlığı soluk tonda kullanılır.

## Kullanım
- `?durak=3` → doğrudan 3. durak. `?durak=3&sv` → 3. durağın 360° görünümü açık gelir. `?poster` → doğrudan poster önizlemesi.
- Site koyu temayla açılır. Üst köşedeki güneş/ay düğmesi açık temaya geçirir; seçim tarayıcıda hatırlanır.
- 360° görünüm site içinde açılır; bir noktada sokak çekimi yoksa "Uydu" sekmesine geçilebilir.
- "Dönemde Gez (Sanal Sahne)": Her durakta romanın dönemini canlandıran, sabit noktalardan 360° bakılan bir 3B mekân açılır (`?durak=3&donem` ile doğrudan). Fareyle, parmakla ya da ok tuşlarıyla etrafa bakılır; tekerlek, iki parmak ya da +/- ile yakınlaşılır. Telefonda cihaz hareketiyle de bakılabilir. Bilgi noktalarına tıklayınca tarihî açıklama ve romandan alıntı içeren kart açılır; kırmızı halkalar diğer bakış noktasına geçirir. Güneş düğmesi sahneyi aydınlatır (projeksiyon ve aydınlık salonlar için). On iki mekânın her biri romandan bir anı canlandırır: sahne açılırken sayfa numarasıyla kısa bir altyazı görünür, altın işarete tıklanınca aynı metin kart olarak açılır (metinler `data.js` içindeki `an` alanındadır; sayfa numaraları 1943 baskısına göredir). Yavaş cihazlarda görüntü kalitesi kendiliğinden düşer; işletim sisteminde "hareketi azalt" açıksa sahne durağan gösterilir. Mekânlar `sahne.js` içinde Three.js ile kurulur; hava, ışık, insan figürleri ve görüntü efektleri `canli.js`, galerideki tablolar `tablo.js` dosyasındadır ve Three.js yalnızca sahne açıldığında yüklenir.
- Sahne verisi `data.js` → `donemSahnesi` alanındadır. Arşiv fotoğrafı eklemek için bir bilgi noktasına `gorsel: { src, aciklama, kaynak, sayfa }`, bakış noktasına sergi panosu olarak koymak için `pano: { src, kaynak }` ekleyin. Fotoğrafları depoda bir klasöre (ör. `arsiv/`) koymak, her ağda açılmalarını sağlar.
- Klavye: ← / → duraklar arasında geçiş. Tarayıcının geri tuşu önceki durağa döner.
- Öğrenci notları yalnız o cihazın tarayıcısında (`localStorage`) saklanır.
- Poster: "Sergi Posteri (A3/A4)" → boyut seç → "Yazdır / PDF" → yazdırma penceresinde "PDF olarak kaydet", kenar boşluğu "Yok".

## Alıntılar ve kaynaklar
Alıntılar romanın 1943 tarihli ilk baskısıyla (Remzi Kitabevi, [Vikikaynak taraması](https://tr.wikisource.org/wiki/K%C3%BCrk_Mantolu_Madonna)) karşılaştırıldı; sayfa numaraları bu baskıya aittir, yazım günümüze uyarlandı. Başka bir baskı kullanılacaksa `data.js` içinde her `alinti.kaynak` ile `kaynakca.birincil.baski` birlikte değiştirilmelidir.

## Yeni roman eklemek
`data.js` içindeki `kitap` ve `duraklar` dizisini doldur. Her durak: `baslik, yer, zaman, koordinat [enlem, boylam], zoom, ozet, alinti {metin, kaynak}, gorsel {src, aciklama}, sorular []`. Durak sayısı serbesttir.
