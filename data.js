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
      sorular: [
        "Raif'in yıllarca yanlış bir inançla yaşaması, onun Ankara'daki suskun hayatını nasıl açıklıyor?",
        "Roman, Raif'in hikâyesini neden doğrudan değil de bir defter ve bir anlatıcı aracılığıyla aktarıyor?",
        "Defteri okuduktan sonra anlatıcının insanlara bakışı değişiyor. Bu roman senin bakışında neyi değiştirdi?"
      ]
    }
  ]
};
