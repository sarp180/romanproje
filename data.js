/*
 * ROMAN VERİSİ — Yeni bir roman için yalnızca bu dosyayı değiştirin.
 * Harita rotası, durak sayısı, QR kodlar ve sergi posteri buradan otomatik üretilir.
 *
 * Alanlar:
 *  siteUrl     : Sitenin yayınlandığı adres (ör. "https://kullanici.github.io/romanproje/").
 *                Boş bırakılırsa QR kodlar sayfanın açıldığı adresi kullanır.
 *  cartoKey    : CARTO Positron harita altlığı için ücretsiz anahtar (https://carto.com/basemaps/apikey).
 *                Boşsa OpenStreetMap altlığı sade/soluk tonda kullanılır.
 *  kitap.kunye : Kapaktaki künye şeridi (dönemler ve kısa okuma rehberi).
 *  theme       : Durağın edebî teması; durak başlığının üstünde görünür (ör. "Yabancılaşma").
 *  donemSahnesi: "Dönemde Gez" 3B sahnesi. Her bakış noktası (noktalar[]) ayrı bir mekândır:
 *                tur: ulus | kasaba | park | cadde | galeri | kabare | gar  (sahne.js içindeki mekân kurgusu)
 *                yakin / zeytin / gece / peron: aynı türün farklı hâli
 *                bilgiler[]: { nesne (mekândaki nokta adı), baslik, aciklama,
 *                              gorsel: { src, aciklama, kaynak, sayfa } }  (isteğe bağlı arşiv fotoğrafı)
 *                an: { baslik, sayfa, metin }  (sahnede canlandırılan roman anı; açılışta altyazı, sahnede altın işaret olarak görünür)
 *                gecisler[]: { hedef (nokta sırası), nesne, etiket }
 *                pano: { src, kaynak }  (isteğe bağlı: başlangıçta bir sergi panosuna doku olarak konan dönem fotoğrafı)
 *                Dış adresteki görsel için CORS izni gerekir; en sağlamı fotoğrafı depoya (ör. arsiv/) koymaktır.
 *  koordinat   : [enlem, boylam]
 *  streetViewEmbedUrl: Site içinde açılan 360° sokak görünümünün gömme adresi.
 *                Google Haritalar'da sokak görünümünü aç > Paylaş > "Harita yerleştirin" > src="..." içindeki adres.
 *                Boşsa koordinata en yakın sokak görünümü kullanılır. "Uydu" sekmesi her zaman koordinattan üretilir.
 *  zoom        : Durağa geçince haritanın yakınlaşma düzeyi (5 = ülke, 15 = sokak)
 *  konumNotu   : Romanda kesin adresi verilmeyen mekânlar için açıklama (boş bırakılabilir)
 *  literaryAnalysis : Metindeki mekân — yazarın mekânı kurgulama biçimi ve karakter psikolojisine etkisi.
 *  historicalContext: Gerçek mekân — dönemin tarihsel ve kentsel dokusu.
 *  alinti.kaynak: Sayfa numarası baskıya göre değişir; kendi baskınızla karşılaştırıp ekleyin (ör. "s. 54, YKY 2023").
 *  gorsel.not  : Görseli bulacak kişiye not (sitede gösterilmez).
 *  gorsel.src  : İsteğe bağlı görsel yolu (ör. "gorseller/berlin.jpg"). Boşsa açıklama, levha olarak gösterilir.
 *
 * NOT: Alıntılar ve sayfa numaraları romanın 1943 tarihli ilk baskısıyla (Vikikaynak taraması) karşılaştırıldı.
 *      Başka bir baskı kullanılırsa sayfa numaraları ve kaynakca.birincil.baski alanı birlikte değiştirilmelidir.
 */
window.STORYMAP = {
  siteUrl: "https://sarp180.github.io/romanproje/",
  cartoKey: "",

  proje: {
    baslik: "Okuduğunu Yaşamaya Var Mısın?",
    altBaslik: "Dijital StoryMap ile Romanın Mekân Yolculuğu",
    kurum: "TÜBİTAK Öğrenci Araştırma Projesi"
  },

  kitap: {
    id: "kurk-mantolu-madonna",
    ad: "Kürk Mantolu Madonna",
    yazar: "Sabahattin Ali",
    yil: 1943,
    donem: "1920'lerin Berlin'i ve 1930'ların Ankara'sı",
    kunye: {
      donemler: ["1920'ler Berlin", "1930'lar Ankara"],
      rehber: "Her durakta önce olayı ve alıntıyı oku, sonra mekâna dön: Bu yer karakter hakkında ne söylüyor, onu nasıl değiştiriyor?"
    },
    giris:
      "Ankara'da sıradan bir memur sanılan Raif Efendi'nin defteri, okurunu Edremit Körfezi'nden enflasyon yıllarının Berlin'ine uzanan bir yolculuğa çıkarır. Bu harita, defterin sayfalarında geçen mekânları sırasıyla izler: her durakta bölümün özeti, romandan bir alıntı ve senin cevaplayacağın sorular var."
  },

  /* Açılış sekansı: site ilk açıldığında oynar (durak bağlantısıyla gelindiğinde atlanır).
   *  baslik  : koyu kırmızı ilk ekrandaki büyük yazı.
   *  kayanlar: sağa ya da sola süzülerek geçen sarı metinler. yon: "saga" | "sola"
   *  ortada  : ekranın ortasında sırayla gelen cümleler; sonuncusundan sonra ekran kararır ve 1. durak açılır.
   *  sure    : bir kayan metnin geçiş süresi ve bir orta cümlenin tam görünür kaldığı süre (ms). Metinler hep sırayla, tek tek gelir. */
  introSequence: {
    baslik: "Okuduğunu Yaşamaya Var Mısın?",
    kayanlar: [
      { yon: "saga", metin: "Ankara'da bir daire, bir masa ve kimsenin merak etmediği bir adam." },
      { yon: "sola", metin: "Bir çekmecenin dibinde, sararmış sayfalı bir defter bekliyor." },
      { yon: "saga", metin: "Körfezin zeytinlikleri, sabun kokan avlular, içine kapanık bir çocukluk." },
      { yon: "sola", metin: "Enflasyon yıllarının Berlin'i: ıslak kaldırımlar, sisli ıhlamurlar." },
      { yon: "saga", metin: "Bir sergi salonunda, kürk mantolu bir kadının portresi." },
      { yon: "sola", metin: "Loş bir salonda bir şarkı, bir isim: Maria Puder." }
    ],
    ortada: [
      "Bazı insanlar bütün ömürlerini tek bir mevsimde yaşar.",
      "Raif Efendi'nin sessizliği, Berlin'de kalan bir aşkın yankısıdır.",
      "Bir insanı tanımak, taşıdığı yerleri tanımaktır.",
      "Bazı yerler, terk edildikten sonra da içimizde kalır.",
      "Defter açılıyor; mekânlar hafızanda yeniden yaşamaya başlıyor.",
      "Okuduğunu Yaşamaya Var Mısın?"
    ],
    sure: { kayan: 4000, cumle: 2000 }
  },

  /* Karakterler: yalnızca durak özetlerinde geçen kişiler ve oradaki bilgiler. duraklar: göründükleri olay numaraları.
   * Kaynakça: sitede kullanılan kaynaklar. Alıntı sayfa numaraları "baski" alanındaki baskıya aittir. */
  karakterler: [
    {
      id: "raif", ad: "Raif Efendi", rol: "Defterin yazarı",
      aciklama: "Ankara'daki şirkette kimsenin dikkatini çekmeyen sessiz bir Almanca mütercimi. Defterinde Havran'daki çocukluğunu ve Berlin'deki gençlik yıllarını anlatır.",
      iliskiler: [
        { kisi: "maria", metin: "Berlin'de bağlandığı ressam; Maria ondan bir sevgili değil bir dost ister." },
        { kisi: "baba", metin: "Ticareti ve sabunculuğu öğrensin diye onu Almanya'ya gönderir." },
        { kisi: "anlatici", metin: "Şirkette aynı odayı paylaşır; defteri onun eline geçer." }
      ],
      duraklar: [1, 2, 3, 4, 5, 6]
    },
    {
      id: "maria", ad: "Maria Puder", rol: "Ressam, Kürk Mantolu Madonna",
      aciklama: "Sergideki kürk mantolu kadın otoportresinin hem ressamı hem modeli. Geceleri Atlantik'te çalışır; bağımsızlığına düşkündür, erkeklerin kendisini sahiplenmesine karşı çıkar.",
      iliskiler: [
        { kisi: "raif", metin: "Önce dostluk, sonra hastalık günlerinde kapanan bir mesafe; ayrılıktan sonra mektuplar kesilir." }
      ],
      duraklar: [4, 5, 6]
    },
    {
      id: "anlatici", ad: "Anlatıcı", rol: "Çerçeve anlatıcı",
      aciklama: "İşsiz geçen bir dönemin ardından Ankara'daki şirkete girer. Raif Efendi'yi ziyaret ettiğinde defter eline geçer ve okuru defterin içine o götürür.",
      iliskiler: [
        { kisi: "raif", metin: "Oda arkadaşı; defterin ilk okuru." },
        { kisi: "hamdi", metin: "Eski okul arkadaşı; işe girmesine aracı olur." }
      ],
      duraklar: [1, 6]
    },
    {
      id: "hamdi", ad: "Hamdi", rol: "Anlatıcının okul arkadaşı",
      aciklama: "Anlatıcının Ankara'daki şirkete girmesine aracılık eden eski okul arkadaşı.",
      iliskiler: [ { kisi: "anlatici", metin: "Eski okul arkadaşı." } ],
      duraklar: [1]
    },
    {
      id: "baba", ad: "Raif'in babası", rol: "Havran'da aile reisi",
      aciklama: "Zeytinlikleri ve sabun işi olan varlıklı bir aile reisi. Ölüm haberi Raif'in Berlin'den ayrılmasına yol açar.",
      iliskiler: [ { kisi: "raif", metin: "Oğlunu ticaret öğrensin diye Almanya'ya gönderir." } ],
      duraklar: [2, 6]
    },
    {
      id: "doppke", ad: "Frau Döppke", rol: "Berlin'deki pansiyondan tanıdık",
      aciklama: "Raif onu pansiyonda dul Frau van Tiedemann olarak tanır; sonradan Herr Döppke ile evlenir. On yıl sonra Ankara'da Raif'e Maria'nın öldüğünü o anlatır.",
      iliskiler: [
        { kisi: "raif", metin: "Berlin'de aynı pansiyonda kalırlar." },
        { kisi: "maria", metin: "Akrabası." }
      ],
      duraklar: [6]
    }
  ],

  kaynakca: {
    birincil: {
      eser: "Sabahattin Ali, Kürk Mantolu Madonna. Kitap olarak ilk baskı: 1943.",
      baski: "Remzi Kitabevi, İstanbul, 1943",
      not: "Alıntılar ve sayfa numaraları bu baskıyla karşılaştırıldı, yazım günümüze uyarlandı. Başka baskılarda sayfalar değişir."
    },
    diger: [
      { tur: "Romanın metni", metin: "Vikikaynak, 1943 baskısının taranmış metni.", url: "https://tr.wikisource.org/wiki/K%C3%BCrk_Mantolu_Madonna" },
      { tur: "Enflasyon yılları", metin: "Michael Kunzel, \"Die Inflation\", LeMO, Deutsches Historisches Museum.", url: "https://www.dhm.de/lemo/kapitel/weimarer-republik/innenpolitik/inflation-1923" },
      { tur: "Ulus ve Zafer Anıtı", metin: "\"Ulus Meydanı\", Vikipedi.", url: "https://tr.wikipedia.org/wiki/Ulus_Meydan%C4%B1" },
      { tur: "Ankara imar planı", metin: "\"Hermann Jansen\", Vikipedi.", url: "https://tr.wikipedia.org/wiki/Hermann_Jansen" },
      { tur: "Ankara Garı", metin: "\"Ankara Garı\", Vikipedi.", url: "https://tr.wikipedia.org/wiki/Ankara_Gar%C4%B1" },
      { tur: "Zafer Sütunu", metin: "\"Berlin Victory Column\", Wikipedia (İngilizce).", url: "https://en.wikipedia.org/wiki/Berlin_Victory_Column" },
      { tur: "Harpiler Madonnası", metin: "\"Madonna of the Harpies\", Wikipedia (İngilizce).", url: "https://en.wikipedia.org/wiki/Madonna_of_the_Harpies" },
      { tur: "Harita verisi", metin: "© OpenStreetMap katkıcıları, ODbL lisansıyla.", url: "https://www.openstreetmap.org/copyright" },
      { tur: "Bugünkü görünüm", metin: "Google Haritalar Sokak Görünümü, gömülü görünüm olarak.", url: "" },
      { tur: "Dönem sahneleri", metin: "Proje kapsamında üretilmiş temsilî üç boyutlu canlandırmalar; arşiv fotoğrafı değildir.", url: "" },
      { tur: "3B modeller", metin: "Sahnelerdeki mobilya ve eşya modelleri (büst, avize, konsol, bitkiler, bavul, kasalar, sepetler): Poly Haven, CC0 lisanslı.", url: "https://polyhaven.com/models" },
      { tur: "Yazılım", metin: "Leaflet (harita) ve Three.js (üç boyutlu sahne), açık kaynak kütüphaneler.", url: "" }
    ]
  },

  duraklar: [
    {
      id: "ankara-sirket",
      theme: "Görünmezlik ve Defter",
      baslik: "Şirket Binası ve Defterin Bulunuşu",
      yer: "Ulus, Ankara",
      zaman: "1930'lar",
      sehir: "Ankara",
      ulke: "Türkiye",
      karakterler: ["anlatici", "raif", "hamdi"],
      koordinat: [39.9420, 32.8543],
      zoom: 15,
      streetViewEmbedUrl: "https://www.google.com/maps/embed?origin=mfe&pb=!6m7!1m6!2m2!1d39.9420!2d32.8543!3f0!4f0!5f1",
      konumNotu: "Şirketin adresi romanda verilmez; işaret, dönemin iş merkezi Ulus'u gösterir.",
      ozet:
        "İşsiz geçen bir dönemin ardından anlatıcı, eski okul arkadaşı Hamdi'nin aracılığıyla Ankara'da bir şirkete girer. Aynı odayı paylaştığı Raif Efendi, kimsenin dikkatini çekmeyen, alay edilse bile sesini çıkarmayan sessiz bir Almanca mütercimidir. Raif Efendi hastalanıp işe gelemez olunca anlatıcı onu evinde ziyaret eder ve işyerindeki çekmecede saklanan bir defter eline geçer. O gece okumaya başladığında, gri bir memurun ardındaki bilinmeyen hayat açılır.",
      literaryAnalysis:
        "Sabahattin Ali, Ankara'yı birkaç kısa sokak betimlemesi dışında az anlatır; okur şehri daha çok bir dairenin dar odalarından, masalardan ve çekmecelerden tanır. Bu kısıtlı mekân, Raif Efendi'nin dışarıya kapanmış iç dünyasının karşılığıdır. Anlatıcının onu yalnızca masasındaki hâliyle tanıması, mekânın karakteri nasıl gizlediğini gösterir. Defterin bir çekmeceden çıkması da romanın asıl hayatın görünmeyen yerlerde saklandığı düşüncesini mekâna taşır.",
      historicalContext:
        "1923'te başkent olan Ankara, 1930'larda hızla kurulan bir memurlar şehridir. Ticaretin ve resmî işlerin merkezi Ulus'tur; Hermann Jansen'in 1932 tarihli imar planı bu yıllarda şehrin gelişmesine yön verir. Romandaki şirket, kuruluş dönemi Ankara'sının düzenli, kalabalık ama kişiler arasında mesafeli çalışma hayatını yansıtır.",
      alinti: {
        metin: "Şimdiye kadar tesadüf ettiğim insanlardan bir tanesi benim üzerimde belki en büyük tesiri yapmıştır.",
        kaynak: "Romanın ilk cümlesi, s. 5"
      },
      gorsel: {
        src: "",
        aciklama: "1930'ların Ulus Meydanı: ortada Zafer Anıtı, çevresinde işe yürüyen memurlar ve yeni başkentin yükselen kâgir binaları.",
        not: "Arşiv fotoğrafı önerisi."
      },
      donemSahnesi: {
        noktalar: [
          {
            "ad": "Ulus Meydanı",
            "an": { "baslik": "Kızıl akşamüstü", "sayfa": "6-7", "metin": "Akşam güneşi yeni taş binaları ve camlarını kızıla boyar. İnşaattan dönen işçiler, yorgun ve kambur, meydandan geçer." },
            "tur": "ulus",
            "bilgiler": [
              {
                "nesne": "kale",
                "baslik": "Ankara Kalesi",
                "aciklama": "Eski Ankara, kalenin eteklerine kurulmuş küçük bir Anadolu şehriydi. 1923'te başkent olunca resmî ve ticari hayat kalenin altındaki Ulus çevresinde toplandı."
              },
              {
                "nesne": "han",
                "baslik": "Yeni iş binaları",
                "aciklama": "1920'ler ve 1930'larda Ulus'ta bankalar, oteller ve iş hanları yükseldi. Raif Efendi'nin mütercim olarak çalıştığı türden şirketler bu yeni iş merkezlerinde yer alıyordu."
              }
            ],
            "gecisler": [
              {
                "hedef": 1,
                "nesne": "cadde",
                "etiket": "Şirketin caddesine yürü"
              }
            ]
          },
          {
            "ad": "Şirketin bulunduğu cadde",
            "an": { "baslik": "Raif'in gece yürüyüşü", "sayfa": "34-35", "metin": "Karanlık, soğuk ve rüzgârlı bir gece; hava kar getirecek gibidir. Raif Efendi boş caddede tek başına yürür." },
            "tur": "ulus",
            "yakin": true,
            "bilgiler": [
              {
                "nesne": "fidan",
                "baslik": "Memurlar şehri",
                "aciklama": "Kuruluş yıllarının Ankara'sında nüfusun önemli bir bölümü devlet memurları ve şirket çalışanlarıydı. Yeni dikilen fidanlar, şehrin henüz kurulmakta olduğunu hatırlatıyordu."
              }
            ],
            "gecisler": [
              {
                "hedef": 0,
                "nesne": "meydan",
                "etiket": "Meydana dön"
              }
            ]
          }
        ]
      },
      sorular: [
        "Anlatıcı, Raif Efendi'yi ilk tanıdığında onu nasıl değerlendiriyor? Bu ilk izlenim, defteri okuduktan sonra nasıl değişiyor?",
        "Bir insanın hayatını bir çekmecede, bir defterin içinde saklaması onun kişiliği hakkında ne düşündürüyor?",
        "Çevrende sessiz ve 'görünmez' sandığın biri var mı? Onu gerçekten tanımak için hangi soruyu sorardın?"
      ]
    },
    {
      id: "havran-cocukluk",
      theme: "Sığınak ve Hafıza",
      baslik: "Çocukluk Yılları",
      yer: "Havran, Edremit Körfezi",
      zaman: "1900'ler – 1920'ler",
      sehir: "Havran",
      ulke: "Türkiye",
      karakterler: ["raif", "baba"],
      koordinat: [39.5583, 27.0983],
      zoom: 12,
      streetViewEmbedUrl: "https://www.google.com/maps/embed?origin=mfe&pb=!6m7!1m6!2m2!1d39.5583!2d27.0983!3f0!4f0!5f1",
      konumNotu: "",
      ozet:
        "Defterin ilk sayfaları Edremit Körfezi'ne bakan Havran'a götürür. Raif, zeytinlikleri ve sabun işi olan varlıklı bir ailenin içine kapanık oğludur; kitaplarla, hayallerle ve resim merakıyla büyür. Babası, ticaretin inceliklerini ve sabunculuğu öğrensin diye onu Almanya'ya gönderir. Taşra kasabasının ağır, değişmeyen düzeni ile içindeki taşkın düş dünyası arasındaki çatlak, Raif'in bütün hayatına yayılacak yalnızlığın ilk izidir.",
      literaryAnalysis:
        "Havran, romanda ayrıntılı bir manzaradan çok, Raif'in kişiliğinin kaynağı olarak işlev görür. Değişmeyen kasaba düzeni ile içe dönük çocuğun hayal dünyası arasındaki karşıtlık, sonraki bütün mekânlarda tekrar eder. Taşranın sessizliği, Raif'in duygularını dile getirememesinin ilk sahnesidir; Berlin'deki özgürlük duygusu da ancak bu sıkışmışlıkla birlikte anlam kazanır.",
      historicalContext:
        "Edremit Körfezi çevresi, zeytin ve zeytinyağı üretimiyle bilinir; zeytinyağından sabun yapımı bölgenin köklü geçim kaynaklarındandır. Raif'in babasının işi bu yerel ekonomiyle örtüşür. Sabahattin Ali'nin çocukluğunun bir bölümünün Edremit'te geçtiği bilinir; Havran'ın romana girmesi yazarın tanıdığı bir coğrafyayı kullandığını düşündürür.",
      alinti: {
        metin: "Zaten küçükten beri hakikatten ziyade hayal dünyasında yaşayan sessiz bir çocuktum.",
        kaynak: "Raif Efendi'nin defteri, s. 48"
      },
      gorsel: {
        src: "",
        aciklama: "Havran ovasında zeytinlikler ve arkada Kaz Dağları'nın silueti; kasabanın taş evleri ve eski bir sabunhane yapısı."
      },
      donemSahnesi: {
        noktalar: [
          {
            "ad": "Kasaba",
            "an": { "baslik": "Fahriye'nin feneri", "sayfa": "60", "metin": "Ramazan gecesi Fahriye, siyah feracesiyle annesinin yanında teravihe gider. Raif karşıda durup elindeki fenerin ışığını izler." },
            "tur": "kasaba",
            "bilgiler": [
              {
                "nesne": "cami",
                "baslik": "Taş evler ve cami",
                "aciklama": "Havran, Edremit Körfezi'nin iç kesiminde küçük bir kasabadır. Raif'in çocukluğu bu ağır, değişmeyen taşra düzeninde geçer."
              },
              {
                "nesne": "dag",
                "baslik": "Kaz Dağları",
                "aciklama": "Körfezin kuzeyinde yükselen Kaz Dağları (antik adıyla İda), bölgenin iklimini ve çevresindeki zeytinlikleri besler."
              }
            ],
            "gecisler": [
              {
                "hedef": 1,
                "nesne": "patika",
                "etiket": "Zeytinliklere çık"
              }
            ]
          },
          {
            "ad": "Zeytinlikler",
            "an": { "baslik": "Ağaç altında bir hayalci", "sayfa": "59", "metin": "Sıcak yaz günlerinde küçük Raif zeytin ağaçlarının altına uzanır, okuduğu romanların kahramanı olduğunu hayal eder." },
            "tur": "kasaba",
            "zeytin": true,
            "bilgiler": [
              {
                "nesne": "zeytin",
                "baslik": "Zeytin ve sabun",
                "aciklama": "Edremit Körfezi çevresinde zeytinyağı ve zeytinyağından sabun üretimi yüzyıllardır sürer. Raif'in babası da bu işle uğraşır ve oğlunu sabunculuğu öğrenmesi için Almanya'ya gönderir."
              }
            ],
            "gecisler": [
              {
                "hedef": 0,
                "nesne": "patika",
                "etiket": "Kasabaya in"
              }
            ]
          }
        ]
      },
      sorular: [
        "Raif'in çocukluğundaki hangi özellikler, Berlin'de ve Ankara'da karşılaştığımız yetişkin Raif'i açıklıyor?",
        "Babanın Raif'ten beklentisi ile Raif'in kendi istekleri arasındaki çatışmayı romandan bir örnekle göster.",
        "Taşra ile büyük şehir arasındaki karşıtlık, romanın başka hangi yerlerinde karşına çıkıyor?"
      ]
    },
    {
      id: "berlin-tiergarten",
      theme: "Yabancılaşma",
      baslik: "Tiergarten ve Sokaklar",
      yer: "Berlin, Almanya",
      zaman: "1920'lerin başı",
      sehir: "Berlin",
      ulke: "Almanya",
      karakterler: ["raif"],
      koordinat: [52.5145, 13.3501],
      zoom: 14,
      streetViewEmbedUrl: "https://www.google.com/maps/embed?origin=mfe&pb=!6m7!1m6!2m2!1d52.5145!2d13.3501!3f0!4f0!5f1",
      konumNotu: "",
      ozet:
        "Birinci Dünya Savaşı'nın ardından enflasyonun kasıp kavurduğu Berlin, Raif için hem özgürlük hem de derin bir yabancılık demektir. İş öğrenme sorumluluğunu ikinci plana iterek boş saatlerini müzelerde, kitapçılarda ve şehrin parklarında geçirir. Tiergarten'in ağaçlı yolları, kimseyle konuşmadan yürüdüğü uzun saatlerin sahnesidir. Kalabalık bir şehrin ortasında, ne aradığını bilmeden bir şeyi beklemektedir.",
      literaryAnalysis:
        "Berlin, Raif için ilk kez 'görülmeden' var olabildiği bir mekândır. Kalabalık şehir, taşrada baskı olan yalnızlığı bir özgürlüğe çevirir. Parkta ve sokaklarda amaçsız yürüyüşler, karakterin iç sesinin yükseldiği anlardır; mekân genişledikçe Raif'in iç dünyası da açılır. Ancak bu genişlik, aynı zamanda köksüzlük ve yabancılık duygusunu da beraberinde getirir.",
      historicalContext:
        "Birinci Dünya Savaşı'ndan yenik çıkan Almanya'da Weimar Cumhuriyeti dönemi yaşanmaktadır; 1923'te para değerini neredeyse tamamen yitirir. Bu bunalıma rağmen Berlin, sanat, tiyatro ve gece hayatıyla Avrupa'nın en canlı şehirlerinden biridir. Tiergarten, şehrin ortasındaki büyük park olarak bu kalabalığın içindeki nefes alma alanıdır. Sabahattin Ali'nin kendisi de 1928-1930 yılları arasında dil öğrenimi için Almanya'da bulunmuştur.",
      alinti: {
        metin: "Tamamen yalnızım... Ama Berlin'de değil... Bütün dünyada yalnızım... Küçükten beri...",
        kaynak: "Raif'in Maria'ya cevabı, s. 81"
      },
      gorsel: {
        src: "",
        aciklama: "1920'lerde Tiergarten: kışın çıplak ağaçlar arasında uzanan geniş yürüyüş yolu, uzakta Zafer Sütunu.",
        not: "Dönem kartpostalı önerisi."
      },
      donemSahnesi: {
        noktalar: [
          {
            "ad": "Tiergarten yolu",
            "an": { "baslik": "Islak bir sabah", "sayfa": "67", "metin": "Soğuk ve rutubetli bir Berlin sabahı. Çayırlar ve banklar sırılsıklamdır; Raif parkta tek başına dolaşır." },
            "tur": "park",
            "bilgiler": [
              {
                "nesne": "sutun",
                "baslik": "Zafer Sütunu",
                "aciklama": "Raif'in Berlin'de olduğu yıllarda Zafer Sütunu (Siegessäule), parkın kenarındaki Königsplatz'ta, Reichstag binasının önünde duruyordu. Bugünkü yerine, parkın ortasına 1939'da taşındı."
              },
              {
                "nesne": "agaclar",
                "baslik": "Kentin ortasında bir orman",
                "aciklama": "Bir zamanlar av alanı olan Tiergarten, 1920'lerde Berlinlilerin yürüyüş yeriydi. Raif'in kimseyle konuşmadan saatlerce dolaştığı yerler böyle parklardır."
              }
            ],
            "gecisler": [
              {
                "hedef": 1,
                "nesne": "cikis",
                "etiket": "Şehir sokaklarına çık"
              }
            ]
          },
          {
            "ad": "Şehir sokakları",
            "an": { "baslik": "Yılbaşı gecesi", "sayfa": "123-124", "metin": "Kar ağır ağır yağar. Raif, kürk mantolu Maria'nın koluna girmiş, onu sokaklarda yavaş yavaş yürütür." },
            "tur": "cadde",
            "bilgiler": [
              {
                "nesne": "cephe",
                "baslik": "Enflasyon yılları",
                "aciklama": "1923'te Alman markı neredeyse tamamen değerini yitirdi; fiyatlar gün içinde birkaç kez değişebiliyordu. Yabancı parayla yaşayanlar için hayat ucuz, Berlinliler için ağırdı."
              }
            ],
            "gecisler": [
              {
                "hedef": 0,
                "nesne": "park",
                "etiket": "Parka dön"
              }
            ]
          }
        ]
      },
      sorular: [
        "Berlin, Raif'e Havran'ın veremediği neyi veriyor? Bu özgürlüğün bir bedeli var mı?",
        "Savaş sonrası Almanya'nın ekonomik bunalımı, karakterlerin hayatına romanda nasıl yansıyor?",
        "Yalnızlık ile özgürlük aynı anda yaşanabilir mi? Raif'in deneyiminden yola çıkarak tartış."
      ]
    },
    {
      id: "berlin-galeri",
      theme: "İmge ve Bakış",
      baslik: "Sanat Galerisi ve Madonna Portresi",
      yer: "Berlin, Almanya",
      zaman: "1920'lerin başı",
      sehir: "Berlin",
      ulke: "Almanya",
      karakterler: ["raif", "maria"],
      koordinat: [52.5040, 13.3310],
      zoom: 14,
      streetViewEmbedUrl: "https://www.google.com/maps/embed?origin=mfe&pb=!6m7!1m6!2m2!1d52.5040!2d13.3310!3f0!4f0!5f1",
      konumNotu: "Serginin yeri romanda belirtilmez; işaret, dönemin galeri çevresini temsil eder.",
      ozet:
        "Yeni ressamların eserlerinin sergilendiği bir salonda Raif, kürk mantolu bir kadının otoportresi önünde donakalır. Bir gazete yazısı portredeki yüzü Andrea del Sarto'nun Madonna'sına benzetir ve ondan şaka yollu 'Kürk Mantolu Madonna' diye söz eder; bu ad Raif'in zihnine yerleşir. Günlerce aynı salona dönüp aynı resmin karşısında saatler geçirir. Sonunda bu tuhaf ziyaretçiyi resmin sahibi fark eder: tablonun ressamı da modeli de Maria Puder'dir.",
      literaryAnalysis:
        "Galeri, romanın dönüm noktasıdır: Raif, Maria'yı önce bir tabloda, yani bir imge olarak tanır. Sergi salonu, gerçek kişi ile idealleştirilmiş görüntü arasındaki gerilimi kuran bir eşiktir. 'Madonna' benzetmesi Maria'yı kutsal ve ulaşılmaz bir figüre dönüştürür; roman boyunca Raif'in, bu imge ile kendi istekleri olan gerçek bir kadın arasındaki farkı kabullenmesi zorlaşır.",
      historicalContext:
        "1920'lerin Berlin'inde dışavurumculuk ve 'Yeni Nesnellik' gibi akımlar sergilerde yan yana görülür; galeriler genç sanatçılar için önemli bir görünürlük alanıdır. Kadın ressamların sanat ortamında daha görünür olmaya başladığı bu dönem, bir kadın sanatçının kendi portresini sergilemesini tarihsel olarak anlamlı kılar.",
      alinti: {
        metin: "Basit, hatta belki de hiç güzel olmayan bir resim bende ne müfrit intibalar bırakmış, ne geniş ümitler doğurmuştu.",
        kaynak: "s. 72"
      },
      gorsel: {
        src: "",
        aciklama: "Andrea del Sarto, 'Harpiler Madonnası' (1517), Uffizi Galerisi. Gazete yazısının portreyi benzettiği tablo; Raif ertesi gün bir albümde bulup karşılaştırır (s. 58).",
        not: "Kamu malı reprodüksiyon kullanılabilir."
      },
      donemSahnesi: {
        noktalar: [
          {
            "ad": "Sergi salonu",
            "an": { "baslik": "Portrenin karşısında", "sayfa": "55", "metin": "Raif salonu gezerken bir portrenin önünde olduğu yere çakılır kalır. Ziyaretçiler çevresinden gelip geçer." },
            "tur": "galeri",
            "bilgiler": [
              {
                "nesne": "portre",
                "baslik": "Kürk mantolu kadın",
                "aciklama": "Raif'in önünde günlerce durduğu otoportre. Romanda resmin ressamı da modeli de Maria Puder'dir. 'Kürk Mantolu Madonna' adı bir gazete yazısından gelir; Raif bu adı benimser. Sahnedeki tablo temsilîdir."
              },
              {
                "nesne": "tablolar",
                "baslik": "Yeni ressamlar",
                "aciklama": "1920'lerin Berlin'inde dışavurumculuk ve Yeni Nesnellik gibi akımlar sergilerde yan yana görülürdü; genç ressamlar için sergiler görünür olmanın başlıca yoluydu."
              }
            ],
            "gecisler": [
              {
                "hedef": 1,
                "nesne": "portre-on",
                "etiket": "Portreye yaklaş"
              }
            ]
          },
          {
            "ad": "Portrenin önünde",
            "an": { "baslik": "Kürk mantolu kadın", "sayfa": "55-56", "metin": "Yaban kedisi kürkü, soluk ve hafifçe sola dönük bir yüz, yere bakan siyah gözler. Tablo, romandaki tarife göre yeniden çizildi." },
            "tur": "galeri",
            "yakin": true,
            "bilgiler": [
              {
                "nesne": "portre",
                "baslik": "Harpiler Madonnası",
                "aciklama": "Bir gazete yazısı, portredeki yüzü Andrea del Sarto'nun 1517 tarihli 'Harpiler Madonnası' tablosundaki Meryem'e benzetir; Raif de tablonun kopyasını bulunca bu benzerliğe hak verir. Tablo bugün Floransa'daki Uffizi Galerisi'ndedir."
              }
            ],
            "gecisler": [
              {
                "hedef": 0,
                "nesne": "salon",
                "etiket": "Salona dön"
              }
            ]
          }
        ]
      },
      sorular: [
        "Raif neden tablonun karşısına her gün yeniden dönüyor? Resimde aradığı şey nedir?",
        "Bir sanat eserinin bir insanın hayatını değiştirmesi mümkün mü? Romandan ve kendi deneyiminden örnek ver.",
        "'Kürk Mantolu Madonna' adı, Maria'nın kişiliğinin hangi iki yönünü bir araya getiriyor?"
      ]
    },
    {
      id: "berlin-atlantik",
      theme: "Maske ve Mahremiyet",
      baslik: "Atlantik Kabaresi ve Pansiyon",
      yer: "Berlin, Almanya",
      zaman: "1920'lerin başı",
      sehir: "Berlin",
      ulke: "Almanya",
      karakterler: ["raif", "maria"],
      koordinat: [52.4994, 13.3536],
      zoom: 14,
      streetViewEmbedUrl: "https://www.google.com/maps/embed?origin=mfe&pb=!6m7!1m6!2m2!1d52.4994!2d13.3536!3f0!4f0!5f1",
      konumNotu: "Atlantik'in adresi romanda verilmez. Raif, Maria'yı Nollendorf Meydanı'ndan kabarenin kapısına kadar izler (s. 70-71); işaret bu meydanı gösterir.",
      ozet:
        "Maria'nın geceleri Atlantik adlı bir eğlence yerinde çalıştığını öğrenen Raif, onunla buluşmaya başlar. Kabarenin dumanlı ışığı ile Raif'in kaldığı pansiyonun sessiz odası arasında gidip gelen bir yakınlık kurulur. Bağımsızlığına düşkün, erkeklerin kendisini sahiplenmesine karşı çıkan Maria, Raif'ten bir sevgili değil bir dost ister. Bir kış gecesi ağır hastalanan Maria'ya Raif günlerce bakar; aralarındaki mesafe ancak o zaman kapanır.",
      literaryAnalysis:
        "Kabare ve pansiyon iki karşıt mekândır: Biri gösteri, ışık ve kalabalık; diğeri sessizlik ve iç hesaplaşma. Maria kabarede rol yapan, kendini koruyan bir kadındır; Raif ise pansiyon odasında düşünen, bekleyen bir adamdır. Romanda geleneksel cinsiyet rolleri ters çevrilir: Kararları veren ve mesafeyi belirleyen Maria'dır, edilgen ve kırılgan olan Raif.",
      historicalContext:
        "Weimar Berlin'i kabareleri, dans salonları ve canlı gece hayatıyla tanınır. Bu dönemde kısa saçlı, çalışan ve bağımsızlığını savunan 'Yeni Kadın' tipi kentte görünür hâle gelir. Maria Puder'in kişiliği, dönemin bu toplumsal değişimini yansıtır; Raif'in Türkiye'den getirdiği kadın-erkek anlayışıyla çatışması da buradan doğar.",
      alinti: {
        metin: "Şuna dikkat edin ki, benden herhangi bir şey istediğiniz gün her şey bitmiş demektir.",
        kaynak: "Maria'nın Raif'e sözü, s. 86"
      },
      gorsel: {
        src: "",
        aciklama: "1920'ler Berlin kabaresi: loş sahne ışığı, küçük yuvarlak masalar, duman; karşısında sade bir pansiyon odasının penceresi."
      },
      donemSahnesi: {
        noktalar: [
          {
            "ad": "Kabare salonu",
            "an": { "baslik": "Keman çalan Maria", "sayfa": "73", "metin": "Salon kararır, projektör yere yumurta biçimli bir daire düşürür. Beyaz tuvaletiyle Maria, keman çalarak ışığın içine girer." },
            "tur": "kabare",
            "bilgiler": [
              {
                "nesne": "sahne",
                "baslik": "Sahne",
                "aciklama": "Weimar Berlin'inin kabarelerinde şarkı, dans ve hiciv bir aradaydı. Romanda Maria'nın geceleri çalıştığı Atlantik de böyle bir eğlence yeridir."
              },
              {
                "nesne": "masalar",
                "baslik": "Masalar",
                "aciklama": "Raif, Maria'yı görmek için bu salona gelir; kalabalığın, müziğin ve dumanın içinde yine kenarda, sessiz bir izleyici olarak kalır."
              }
            ],
            "gecisler": [
              {
                "hedef": 1,
                "nesne": "kapi",
                "etiket": "Gece sokağına çık"
              }
            ]
          },
          {
            "ad": "Gece sokağı",
            "an": { "baslik": "Atlantik'in ışıkları", "sayfa": "69-71", "metin": "İnce yağmur şehrin ışığıyla turuncuya boyanır. Mavi ampullü levha yanıp söner; kapıda kırmızı kasketli dev kapıcı bekler." },
            "tur": "cadde",
            "gece": true,
            "bilgiler": [
              {
                "nesne": "cephe",
                "baslik": "Yeni Kadın",
                "aciklama": "1920'lerde çalışan, kısa saçlı ve bağımsızlığını savunan 'Yeni Kadın' tipi Berlin sokaklarında görünür hâle geldi. Maria Puder bu kuşağın bir temsilcisidir."
              }
            ],
            "gecisler": [
              {
                "hedef": 0,
                "nesne": "kapi",
                "etiket": "Kabareye dön"
              }
            ]
          }
        ]
      },
      sorular: [
        "Maria, kadın-erkek ilişkileri hakkında nasıl düşünüyor? Bu görüşler 1920'ler için neden dikkat çekicidir?",
        "Raif ile Maria'nın ilişkisinde kim daha güçlü, kim daha kırılgan? Görüşünü metinden kanıtla destekle.",
        "Kabare ve pansiyon, iki karakterin iç dünyaları için birer simge olarak okunabilir mi?"
      ]
    },
    {
      id: "ankara-gar",
      theme: "Eşik ve Veda",
      baslik: "Tren Garı ve Veda",
      yer: "Ankara Garı",
      zaman: "1920'ler – 1930'lar",
      sehir: "Ankara",
      ulke: "Türkiye",
      karakterler: ["raif", "maria", "doppke", "baba", "anlatici"],
      koordinat: [39.9363, 32.8436],
      zoom: 15,
      streetViewEmbedUrl: "https://www.google.com/maps/embed?origin=mfe&pb=!6m7!1m6!2m2!1d39.9363!2d32.8436!3f0!4f0!5f1",
      konumNotu: "Raif, Frau Döppke'yi ve küçük kızı Haziran 1933'te Ankara istasyonundan uğurlar (s. 169-172). O tarihte eski istasyon kullanılıyordu; 3B sahnede canlandırılan bugünkü bina 1937'de açılmıştır.",
      ozet:
        "Babasının ölüm haberi gelince Raif, Berlin'den ayrılmak zorunda kalır. Ondan önce Prag'a giden Maria, tren kalkarken 'Nereye çağırırsan gelirim!' der; ancak bir süre sonra mektuplar kesilir ve Raif yıllarca terk edildiğini sanır. On yıl sonra Ankara'da, Berlin'deki pansiyondan tanıdığı Frau Döppke'yi trene bindirirken gerçeği öğrenir: Maria bir kız çocuğu dünyaya getirdikten bir hafta sonra ölmüştür ve vagonun penceresinden bakan küçük kız Raif'in kızıdır. Anlatıcı da defterin son sayfasını kapattığında, kimseye benzemeyen bir insana veda eder.",
      literaryAnalysis:
        "Gar, romanın bekleme ve ayrılık temalarını toplayan bir eşik mekândır. Trenler hem kavuşma umudunu hem de geri dönülmez kopuşları taşır. Romanın çerçeve yapısı da bu eşikte kapanır: Anlatıcının defteri bitirmesi, Raif Efendi'nin hikâyesini ondan devralmak demektir. Okur, baştaki gri memur ile defterdeki tutkulu genç arasındaki mesafeyi burada tamamlar.",
      historicalContext:
        "Ankara Garı, 1937'de mimar Şekip Akalın'ın tasarımıyla açılmış, art deco çizgileriyle Cumhuriyet'in modern yüzünün simgelerinden biri olmuştur. Demiryolu, erken Cumhuriyet döneminde ülkeyi birleştiren modernleşme projesinin parçasıdır. Kürk Mantolu Madonna ilk olarak 1940-41'de Hakikat gazetesinde tefrika edilmiş, 1943'te kitap olarak yayımlanmıştır.",
      alinti: {
        metin: "Yalnız kaçırılan fırsatlar asla akıldan çıkmıyor ve her hatırlayışta insanın içini sızlatıyor.",
        kaynak: "Raif Efendi'nin defteri, s. 164"
      },
      gorsel: {
        src: "",
        aciklama: "1937'de açılan Ankara Garı'nın modernist cephesi ve peronda bekleyen yolcular.",
        not: "Arşiv fotoğrafı önerisi."
      },
      donemSahnesi: {
        noktalar: [
          {
            "ad": "Gar cephesi",
            "an": { "baslik": "Ağaçlara dokunan çocuk", "sayfa": "169", "metin": "Küçük kız birkaç adım önden gider, yol kenarındaki ağaçlara dokunur. Arkasından Frau Döppke ile Raif yürür." },
            "tur": "gar",
            "bilgiler": [
              {
                "nesne": "cephe",
                "baslik": "1937 binası",
                "aciklama": "Ankara Garı'nın bugünkü binası, mimar Şekip Akalın'ın tasarımıyla 1937'de açıldı; yatay hatlarıyla dönemin modern mimarisini yansıtır. Raif'in 1933'te küçük kızı uğurladığı yer, bu binadan önceki eski istasyondur."
              },
              {
                "nesne": "tren",
                "baslik": "Demiryolu ve Cumhuriyet",
                "aciklama": "Erken Cumhuriyet döneminde demiryolu ağı hızla genişletildi; tren, Anadolu'yu yeni başkente bağlayan modernleşmenin simgesiydi."
              }
            ],
            "gecisler": [
              {
                "hedef": 1,
                "nesne": "peron",
                "etiket": "Perona geç"
              }
            ]
          },
          {
            "ad": "Peron",
            "an": { "baslik": "Kalkan tren", "sayfa": "170-172", "metin": "Küçük kız vagonun penceresinden bakar, tren ağır ağır hareket eder. Raif peronda el sallar ve tek başına kalır." },
            "tur": "gar",
            "peron": true,
            "bilgiler": [
              {
                "nesne": "peron",
                "baslik": "Bekleyiş",
                "aciklama": "Romanın iki büyük ayrılığı da bir tren penceresinde yaşanır: Maria Berlin'den Prag'a giderken ve Raif, kızı olduğunu yeni öğrendiği çocuğu Ankara'dan uğurlarken."
              }
            ],
            "gecisler": [
              {
                "hedef": 0,
                "nesne": "gar",
                "etiket": "Gar binasına dön"
              }
            ]
          }
        ]
      },
      sorular: [
        "Raif'in yıllarca yanlış bir inançla yaşaması, onun Ankara'daki suskun hayatını nasıl açıklıyor?",
        "Roman, Raif'in hikâyesini neden doğrudan değil de bir defter ve bir anlatıcı aracılığıyla aktarıyor?",
        "Defteri okuduktan sonra anlatıcının insanlara bakışı değişiyor. Bu roman senin bakışında neyi değiştirdi?"
      ]
    }
  ]
};
