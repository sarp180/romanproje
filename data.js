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
 * NOT: Alıntıların sayfa numaraları, kullanılan baskıya göre eklenmelidir.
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

  /* Kapanış sekansı: son durakta "Son" düğmesiyle açılır.
   *  anlatilar : yanlarda sırayla beliren bloklar. konum: sol-ust | sag-ust | sol-orta | sag-orta | sol-alt | sag-alt;
   *              durak: arka plandaki kameranın süzüleceği durak numarası.
   *  kapanis   : ekranın ortasında sırayla gelen final cümleleri.
   *  sure      : bir bloğun ve bir cümlenin ekranda kalma süresi (ms). */
  outroSequence: {
    anlatilar: [
      {
        konum: "sol-ust", durak: 2, ust: "Yazar",
        baslik: "Kıyıdan başlayan bir hayat",
        metin: "Sabahattin Ali 1907'de doğdu; çocukluğunun bir bölümü Edremit Körfezi çevresinde geçti. Raif'in Havran'ı, yazarın tanıdığı bir coğrafyadır."
      },
      {
        konum: "sag-orta", durak: 3, ust: "Berlin",
        baslik: "Yabancı bir şehirde açılan pencere",
        metin: "1928–1930 yıllarında dil eğitimi için Almanya'da bulundu. Romandaki savaş sonrası Berlin, bu yılların gözlemlerinden beslenir."
      },
      {
        konum: "sol-alt", durak: 4, ust: "Roman",
        baslik: "Gazete sayfalarından kitaba",
        metin: "Kürk Mantolu Madonna önce bir gazetede tefrika edildi, 1943'te kitap olarak yayımlandı. Yıllar sonra en çok okunan Türk romanlarından biri oldu."
      },
      {
        konum: "sag-ust", durak: 1, ust: "Mekân ve hafıza",
        baslik: "Görünen yüz, saklı defter",
        metin: "Ankara'daki memur hayatı Raif Efendi'nin dışarıya dönük yüzüdür. Defter, bu yüzün ardında kalan mekânları ve duyguları geri çağırır."
      },
      {
        konum: "sol-orta", durak: 6, ust: "Yolculuk",
        baslik: "Her durak bir anı",
        metin: "Haritadaki her nokta bir anıya, her anı bir yere bağlı. Mekânı okumak, karakterin iç dünyasına açılan kapıyı bulmaktır."
      }
    ],
    kapanis: [
      "Bir insanı tanımak, taşıdığı yerleri tanımaktır.",
      "Raif Efendi'nin sessizliği, Berlin'de kalan bir aşkın yankısıydı.",
      "Defter kapandı; mekânlar okurun hafızasında yaşamaya devam ediyor.",
      "Okuduğunu yaşamaya var mısın?"
    ],
    sure: { anlati: 6500, cumle: 4200 }
  },

  duraklar: [
    {
      id: "ankara-sirket",
      theme: "Görünmezlik ve Defter",
      baslik: "Şirket Binası ve Defterin Bulunuşu",
      yer: "Ulus, Ankara",
      zaman: "1930'lar",
      koordinat: [39.9420, 32.8543],
      zoom: 15,
      streetViewEmbedUrl: "https://www.google.com/maps/embed?origin=mfe&pb=!6m7!1m6!2m2!1d39.9420!2d32.8543!3f0!4f0!5f1",
      konumNotu: "Şirketin adresi romanda verilmez; işaret, dönemin iş merkezi Ulus'u gösterir.",
      ozet:
        "İşsiz geçen bir dönemin ardından anlatıcı, eski okul arkadaşı Hamdi'nin aracılığıyla Ankara'da bir şirkete girer. Aynı odayı paylaştığı Raif Efendi, kimsenin dikkatini çekmeyen, alay edilse bile sesini çıkarmayan sessiz bir Almanca mütercimidir. Raif Efendi hastalanıp işe gelemez olunca anlatıcı onu evinde ziyaret eder ve işyerindeki çekmecede saklanan bir defter eline geçer. O gece okumaya başladığında, gri bir memurun ardındaki bilinmeyen hayat açılır.",
      literaryAnalysis:
        "Sabahattin Ali, Ankara'yı neredeyse hiç betimlemez; okur şehri bir dairenin dar odalarından, masalardan ve çekmecelerden tanır. Bu kısıtlı mekân, Raif Efendi'nin dışarıya kapanmış iç dünyasının karşılığıdır. Anlatıcının onu yalnızca masasındaki hâliyle tanıması, mekânın karakteri nasıl gizlediğini gösterir. Defterin bir çekmeceden çıkması da romanın asıl hayatın görünmeyen yerlerde saklandığı düşüncesini mekâna taşır.",
      historicalContext:
        "1923'te başkent olan Ankara, 1930'larda hızla kurulan bir memurlar şehridir. Ticaretin ve resmî işlerin merkezi Ulus'tur; Hermann Jansen'in imar planıyla Yenişehir gibi yeni semtler bu yıllarda biçimlenir. Romandaki şirket, kuruluş dönemi Ankara'sının düzenli, kalabalık ama kişiler arasında mesafeli çalışma hayatını yansıtır.",
      alinti: {
        metin: "Rastladığım insanlar arasında hiçbiri bende Raif Efendi kadar büyük bir tesir bırakmamıştır.",
        kaynak: "Romanın ilk cümlesi"
      },
      gorsel: {
        src: "",
        aciklama: "1930'ların Ulus Meydanı: memurların kalabalık yürüyüşü, tramvay hattı ve yeni başkentin yükselen kâgir binaları.",
        not: "Arşiv fotoğrafı önerisi."
      },
      donemSahnesi: {
        noktalar: [
          {
            "ad": "Ulus Meydanı",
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
        metin: "İnsanlara ne kadar çok muhtaç olursam onlardan kaçmak ihtiyacım da o kadar artıyordu.",
        kaynak: "Baskıdan doğrulanacak"
      },
      gorsel: {
        src: "",
        aciklama: "Havran ovasında zeytinlikler ve arkada Kaz Dağları'nın silueti; kasabanın taş evleri ve eski bir sabunhane yapısı."
      },
      donemSahnesi: {
        noktalar: [
          {
            "ad": "Kasaba",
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
        kaynak: "Baskıdan doğrulanacak"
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
      koordinat: [52.5040, 13.3310],
      zoom: 14,
      streetViewEmbedUrl: "https://www.google.com/maps/embed?origin=mfe&pb=!6m7!1m6!2m2!1d52.5040!2d13.3310!3f0!4f0!5f1",
      konumNotu: "Serginin yeri romanda belirtilmez; işaret, dönemin galeri çevresini temsil eder.",
      ozet:
        "Yeni ressamların eserlerinin sergilendiği bir salonda Raif, kürk mantolu bir kadının otoportresi önünde donakalır. Yüzdeki ifade ona Andrea del Sarto'nun Madonna'sını hatırlatır ve tabloya içinden 'Kürk Mantolu Madonna' adını verir. Günlerce aynı salona dönüp aynı resmin karşısında saatler geçirir. Sonunda bu tuhaf ziyaretçiyi resmin sahibi fark eder: tablonun ressamı da modeli de Maria Puder'dir.",
      literaryAnalysis:
        "Galeri, romanın dönüm noktasıdır: Raif, Maria'yı önce bir tabloda, yani bir imge olarak tanır. Sergi salonu, gerçek kişi ile idealleştirilmiş görüntü arasındaki gerilimi kuran bir eşiktir. 'Madonna' benzetmesi Maria'yı kutsal ve ulaşılmaz bir figüre dönüştürür; roman boyunca Raif'in, bu imge ile kendi istekleri olan gerçek bir kadın arasındaki farkı kabullenmesi zorlaşır.",
      historicalContext:
        "1920'lerin Berlin'inde dışavurumculuk ve 'Yeni Nesnellik' gibi akımlar sergilerde yan yana görülür; galeriler genç sanatçılar için önemli bir görünürlük alanıdır. Kadın ressamların sanat ortamında daha görünür olmaya başladığı bu dönem, bir kadın sanatçının kendi portresini sergilemesini tarihsel olarak anlamlı kılar.",
      alinti: {
        metin: "Basit, hatta belki de hiç güzel olmayan bir resim bende ne müfrit hatıralar bırakmış, ne geniş ümitler doğurmuştu.",
        kaynak: "Baskıdan doğrulanacak"
      },
      gorsel: {
        src: "",
        aciklama: "Andrea del Sarto, 'Harpiler Madonnası' (1517), Uffizi Galerisi. Raif'in portreyi benzettiği tablo.",
        not: "Kamu malı reprodüksiyon kullanılabilir."
      },
      donemSahnesi: {
        noktalar: [
          {
            "ad": "Sergi salonu",
            "tur": "galeri",
            "bilgiler": [
              {
                "nesne": "portre",
                "baslik": "Kürk mantolu kadın",
                "aciklama": "Raif'in önünde günlerce durduğu otoportre. Romanda resmin ressamı da modeli de Maria Puder'dir; Raif ona içinden 'Kürk Mantolu Madonna' adını verir. Sahnedeki tablo temsilîdir."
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
            "tur": "galeri",
            "yakin": true,
            "bilgiler": [
              {
                "nesne": "portre",
                "baslik": "Harpiler Madonnası",
                "aciklama": "Raif, portredeki yüzü Andrea del Sarto'nun 1517 tarihli 'Harpiler Madonnası' tablosundaki Meryem'e benzetir. Bu tablo bugün Floransa'daki Uffizi Galerisi'ndedir."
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
      koordinat: [52.5070, 13.3880],
      zoom: 14,
      streetViewEmbedUrl: "https://www.google.com/maps/embed?origin=mfe&pb=!6m7!1m6!2m2!1d52.5070!2d13.3880!3f0!4f0!5f1",
      konumNotu: "Atlantik'in adresi romanda verilmez; işaret, dönemin eğlence hayatının merkezi Friedrichstraße çevresini gösterir.",
      ozet:
        "Maria'nın geceleri Atlantik adlı bir eğlence yerinde çalıştığını öğrenen Raif, onunla buluşmaya başlar. Kabarenin dumanlı ışığı ile Raif'in kaldığı pansiyonun sessiz odası arasında gidip gelen bir yakınlık kurulur. Bağımsızlığına düşkün, erkeklerin kendisini sahiplenmesine karşı çıkan Maria, Raif'ten bir sevgili değil bir dost ister. Bir kış gecesi ağır hastalanan Maria'ya Raif günlerce bakar; aralarındaki mesafe ancak o zaman kapanır.",
      literaryAnalysis:
        "Kabare ve pansiyon iki karşıt mekândır: Biri gösteri, ışık ve kalabalık; diğeri sessizlik ve iç hesaplaşma. Maria kabarede rol yapan, kendini koruyan bir kadındır; Raif ise pansiyon odasında düşünen, bekleyen bir adamdır. Romanda geleneksel cinsiyet rolleri ters çevrilir: Kararları veren ve mesafeyi belirleyen Maria'dır, edilgen ve kırılgan olan Raif.",
      historicalContext:
        "Weimar Berlin'i kabareleri, dans salonları ve canlı gece hayatıyla tanınır. Bu dönemde kısa saçlı, çalışan ve bağımsızlığını savunan 'Yeni Kadın' tipi kentte görünür hâle gelir. Maria Puder'in kişiliği, dönemin bu toplumsal değişimini yansıtır; Raif'in Türkiye'den getirdiği kadın-erkek anlayışıyla çatışması da buradan doğar.",
      alinti: {
        metin: "Şuna dikkat edin ki, benden herhangi bir şey istediğiniz gün her şey bitmiş demektir.",
        kaynak: "Baskıdan doğrulanacak"
      },
      gorsel: {
        src: "",
        aciklama: "1920'ler Berlin kabaresi: loş sahne ışığı, küçük yuvarlak masalar, duman; karşısında sade bir pansiyon odasının penceresi."
      },
      donemSahnesi: {
        noktalar: [
          {
            "ad": "Kabare salonu",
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
      koordinat: [39.9363, 32.8436],
      zoom: 15,
      streetViewEmbedUrl: "https://www.google.com/maps/embed?origin=mfe&pb=!6m7!1m6!2m2!1d39.9363!2d32.8436!3f0!4f0!5f1",
      konumNotu: "Gar, romandaki ayrılıkları ve dönüşleri simgeleyen temsilî bir duraktır.",
      ozet:
        "Babasının ölüm haberiyle Berlin'den ayrılmak zorunda kalan Raif, Maria'nın peşinden geleceği umuduyla trene biner; ancak mektuplar kesilir ve yıllarca terk edildiğini sanır. Yıllar sonra Ankara'da Berlin'den tanıdığı biriyle karşılaşınca gerçeği öğrenir: Maria onu unutmamış, bir çocuk dünyaya getirirken hayatını kaybetmiştir. Gidişlerin ve gelemeyişlerin eşiği olan gar, romanın vedalaşmalarını toplar. Anlatıcı da defterin son sayfasını kapattığında, kimseye benzemeyen bir insana veda eder.",
      literaryAnalysis:
        "Gar, romanın bekleme ve ayrılık temalarını toplayan bir eşik mekândır. Trenler hem kavuşma umudunu hem de geri dönülmez kopuşları taşır. Romanın çerçeve yapısı da bu eşikte kapanır: Anlatıcının defteri bitirmesi, Raif Efendi'nin hikâyesini ondan devralmak demektir. Okur, baştaki gri memur ile defterdeki tutkulu genç arasındaki mesafeyi burada tamamlar.",
      historicalContext:
        "Ankara Garı, 1937'de mimar Şekip Akalın'ın tasarımıyla açılmış, art deco çizgileriyle Cumhuriyet'in modern yüzünün simgelerinden biri olmuştur. Demiryolu, erken Cumhuriyet döneminde ülkeyi birleştiren modernleşme projesinin parçasıdır. Kürk Mantolu Madonna ilk olarak 1940-41'de Hakikat gazetesinde tefrika edilmiş, 1943'te kitap olarak yayımlanmıştır.",
      alinti: {
        metin: "Yalnız kaçırılan fırsatlar asla akıldan çıkmıyor ve her hatırlayışta insanın içini sızlatıyor.",
        kaynak: "Baskıdan doğrulanacak"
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
            "tur": "gar",
            "bilgiler": [
              {
                "nesne": "cephe",
                "baslik": "1937 binası",
                "aciklama": "Ankara Garı'nın bugünkü binası, mimar Şekip Akalın'ın tasarımıyla 1937'de açıldı; yatay hatlarıyla dönemin modern mimarisini yansıtır."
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
            "tur": "gar",
            "peron": true,
            "bilgiler": [
              {
                "nesne": "peron",
                "baslik": "Bekleyiş",
                "aciklama": "Romanda trenler hep bir ayrılığı ya da gelmeyen birini çağrıştırır. Raif, Berlin'den ayrılırken Maria'nın peşinden geleceğine inanır."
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
