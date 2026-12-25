(() => {
  'use strict';

  const D = window.STORYMAP;
  const stops = D.duraklar;
  const N = stops.length;
  const $ = (s, r = document) => r.querySelector(s);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ACCENT = '#9E3B24';
  let current = 0;
  let layer = 'olay'; // seçilen okuma katmanı duraklar arasında korunur
  const pad2 = (n) => String(n).padStart(2, '0');
  const people = Object.fromEntries((D.karakterler || []).map((k) => [k.id, k]));
  // İki durak arası kuş uçuşu mesafe (km), koordinatlardan hesaplanır.
  const km = (a, b) => {
    const R = 6371, r = Math.PI / 180, dl = (b[0] - a[0]) * r, dn = (b[1] - a[1]) * r;
    const h = Math.sin(dl / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dn / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };
  const cityOf = (n) => stops[n - 1]?.sehir || '';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  const baseUrl = D.siteUrl || location.href.split(/[?#]/)[0];
  const stopUrl = (n) => `${baseUrl}?durak=${n}`;
  // Anahtarsız Google gömme adresleri: 360° panorama ve yedek uydu görünümü.
  const panoEmbed = (s) => s.streetViewEmbedUrl ||
    `https://www.google.com/maps/embed?origin=mfe&pb=!6m7!1m6!2m2!1d${s.koordinat[0]}!2d${s.koordinat[1]}!3f0!4f0!5f1`;
  const satEmbed = (s) => `https://www.google.com/maps/embed?origin=mfe&pb=!1m4!2m1!1s${s.koordinat[0]},${s.koordinat[1]}!5e1!6i17`;
  const mapsLink = (s) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${s.koordinat[0]},${s.koordinat[1]}`;
  // QR'lar ancak herkese açık bir adreste telefondan açılır.
  const isLocalFile = !D.siteUrl && (location.protocol === 'file:' || /^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname));

  // ---------- Notlar (localStorage) ----------
  const noteKey = (n) => `storymap:${D.kitap.id}:${stops[n - 1].id}`;
  const store = {
    get(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }
  };

  // ---------- Başlık ----------
  document.title = `${D.kitap.ad} · ${D.proje.altBaslik}`;
  $('#book-title').textContent = D.kitap.ad;
  $('#book-author').textContent = D.kitap.yazar;

  // ---------- Harita ----------
  // CARTO Positron artık anahtar istiyor; anahtar yoksa OSM altlığı CSS ile Positron tonuna yaklaştırılır.
  const tiles = () => D.cartoKey
    ? L.tileLayer(`https://{s}.basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(D.cartoKey)}`, {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd', maxZoom: 19
      })
    : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19, className: 'tiles-fallback'
      });
  const pin = (label, cls = '') => L.divIcon({
    className: 'pin-wrap',
    html: `<span class="pin ${cls}">${label}</span>`,
    iconSize: null
  });
  const route = stops.map((s) => s.koordinat);
  const routeBounds = () => L.latLngBounds(route);

  // Birbirine çok yakın duraklar uzak görünümde tek işaretçide toplanır (ör. "3 · 4 · 5").
  const groups = [];
  stops.forEach((s, i) => {
    const g = groups.find((g) => km(g.at, s.koordinat) < 30);
    g ? g.nums.push(i + 1) : groups.push({ at: s.koordinat, nums: [i + 1] });
  });
  // Rota iki katman: soluk bir iz ve üstünde terakota noktalı yol (renkler CSS'ten, temaya uyar).
  const addRoute = (m) => {
    L.polyline(route, { className: 'route-track', color: '#1C1B18', weight: 5, opacity: 0.08, lineCap: 'round', lineJoin: 'round', interactive: false }).addTo(m);
    L.polyline(route, { className: 'route-line', color: ACCENT, weight: 2, opacity: 0.9, dashArray: '0.1 7', lineCap: 'round', interactive: false }).addTo(m);
  };

  function createMap() {
    const map = L.map('map', { zoomControl: false, worldCopyJump: true });
    new ResizeObserver(() => map.invalidateSize()).observe($('#map'));
    const mapToggle = $('#map-toggle');
    mapToggle.addEventListener('click', () => {
      const open = $('#app').classList.toggle('map-open');
      mapToggle.setAttribute('aria-expanded', open);
      mapToggle.querySelector('span').textContent = open ? 'Haritayı küçült' : 'Haritayı büyüt';
    });
    L.control.zoom({ position: 'bottomright', zoomInTitle: 'Yakınlaş', zoomOutTitle: 'Uzaklaş' }).addTo(map);
    tiles().addTo(map);
    addRoute(map);

    const singles = L.layerGroup(stops.map((s, i) =>
      L.marker(s.koordinat, { icon: pin(i + 1), alt: `${i + 1}. durak: ${s.baslik}`, riseOnHover: true })
        .bindTooltip(`<span class="pin-tip-no">Olay ${pad2(i + 1)}</span>${esc(s.baslik)}`, { direction: 'top', offset: [0, -20], className: 'pin-tip' })
        .on('click', () => go(i + 1))
    ));
    const grouped = L.layerGroup(groups.map((g) =>
      L.marker(g.at, { icon: pin(g.nums.join(' · '), g.nums.length > 1 ? 'pin-group' : ''), title: g.nums.map((n) => `${n}. ${stops[n - 1].baslik}`).join(', ') })
        .on('click', () => go(g.nums.includes(current) ? current : g.nums[0]))
    ));
    const singleMarkers = singles.getLayers();
    const syncLayers = () => {
      const far = map.getZoom() < 9;
      map[far ? 'addLayer' : 'removeLayer'](grouped);
      map[far ? 'removeLayer' : 'addLayer'](singles);
      markActive();
    };
    const markActive = () => {
      singleMarkers.forEach((m, i) => {
        m.getElement()?.querySelector('.pin').classList.toggle('is-active', i + 1 === current);
        m.setZIndexOffset(i + 1 === current ? 1000 : 0);
      });
      grouped.getLayers().forEach((m, gi) => {
        m.getElement()?.querySelector('.pin').classList.toggle('is-active', groups[gi].nums.includes(current));
      });
    };
    map.on('zoomend', syncLayers);

    // Şehir seçici: romanın geçtiği şehirler arasında geçiş. Tek olaylı şehirde o olaya gider, çok olaylıda şehri çerçeveler.
    const cities = [...new Set(stops.map((s) => s.sehir).filter(Boolean))];
    const cityBar = new (L.Control.extend({
      onAdd() {
        const d = L.DomUtil.create('div', 'city-bar');
        d.setAttribute('role', 'group');
        d.setAttribute('aria-label', 'Şehirler');
        d.innerHTML = cities.map((c) => {
          const ns = stops.map((s, i) => (s.sehir === c ? i + 1 : 0)).filter(Boolean);
          return `<button type="button" data-city="${esc(c)}" aria-pressed="false">${esc(c)} <span>${ns.length}</span></button>`;
        }).join('');
        L.DomEvent.disableClickPropagation(d);
        d.addEventListener('click', (e) => {
          const b = e.target.closest('[data-city]');
          if (!b) return;
          const ns = stops.map((s, i) => (s.sehir === b.dataset.city ? i + 1 : 0)).filter(Boolean);
          if (ns.includes(current)) map.flyToBounds(L.latLngBounds(ns.map((n) => stops[n - 1].koordinat)).pad(0.5), { maxZoom: 15, duration: reduceMotion ? 0 : 1.2 });
          else go(ns[0]);
        });
        return d;
      }
    }))({ position: 'bottomleft' }).addTo(map).getContainer();
    function syncCities() {
      cityBar.querySelectorAll('[data-city]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.city === cityOf(current)));
    }
    // Şehir değiştiğinde haritada kısa bir yolculuk işareti.
    const journeyEl = L.DomUtil.create('p', 'journey', map.getContainer());
    journeyEl.setAttribute('aria-hidden', 'true');
    let journeyT;
    function journey(a, b) {
      journeyEl.innerHTML = `<span>${esc(a)}</span><span class="journey-line" aria-hidden="true"></span><span>${esc(b)}</span>`;
      journeyEl.classList.remove('is-on'); void journeyEl.offsetWidth; journeyEl.classList.add('is-on');
      clearTimeout(journeyT);
      journeyT = setTimeout(() => journeyEl.classList.remove('is-on'), 2600);
    }

    // Haritanın köşesindeki arşiv etiketi: aktif durağın yeri ve dönemi.
    const archive = new (L.Control.extend({
      onAdd() { const d = L.DomUtil.create('div', 'archive-label'); d.setAttribute('aria-hidden', 'true'); return d; }
    }))({ position: 'topleft' }).addTo(map).getContainer();
    const setArchive = (n) => {
      const s = stops[n - 1];
      archive.innerHTML = n
        ? `<span class="archive-no">Kayıt ${String(n).padStart(2, '0')}</span><span class="archive-place">${esc(s.yer)}</span><span class="archive-time">${esc(s.zaman)}</span>`
        : `<span class="archive-no">${N} durak</span><span class="archive-place">${esc(D.kitap.ad)}</span><span class="archive-time">${esc((D.kitap.kunye?.donemler || [D.kitap.donem]).join(' · '))}</span>`;
    };
    // Kapak görünümünde rota, sol üstteki arşiv etiketinin altında kalmasın.
    const coverPad = { paddingTopLeft: [32, 96], paddingBottomRight: [56, 32] };
    map.fitBounds(routeBounds(), coverPad);
    syncLayers();

    return {
      setArchive, journey,
      show(n, animate) {
        if (n === 0) map.flyToBounds(routeBounds(), { ...coverPad, animate, duration: 1.4 });
        else {
          const s = stops[n - 1];
          animate ? map.flyTo(s.koordinat, s.zoom || 14, { duration: 1.6 }) : map.setView(s.koordinat, s.zoom || 14, { animate: false });
        }
        markActive();
        syncCities();
      }
    };
  }
  // Harita kütüphanesi hiçbir adresten yüklenemezse duraklar haritasız okunmaya devam eder.
  function createNoMap() {
    $('#map').innerHTML = '<p class="map-missing">Harita yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile; durakları haritasız da okuyabilirsin.</p>';
    $('#map-toggle').hidden = true;
    return { setArchive() {}, journey() {}, show() {} };
  }
  const mapView = window.L ? createMap() : createNoMap();

  // ---------- Hikâye paneli ----------
  const story = $('#story');


  const coverHTML = () => `
    <article class="cover">
      <h1 class="cover-title">${esc(D.kitap.ad)}</h1>
      <p class="cover-byline">${esc(D.kitap.yazar)} <span aria-hidden="true">·</span> ${esc(D.kitap.yil)}</p>
      <dl class="kunye">
        <div><dt>Dönem</dt><dd>${esc((D.kitap.kunye?.donemler || [D.kitap.donem]).join(' · '))}</dd></div>
        <div><dt>Rota</dt><dd>${N} durak · ${groups.length} yer</dd></div>
        ${D.kitap.kunye?.rehber ? `<div class="kunye-wide"><dt>Mekân okuma rehberi</dt><dd>${esc(D.kitap.kunye.rehber)}</dd></div>` : ''}
        <div class="kunye-wide"><dt>Rota çizelgesi</dt><dd>Alt çubuktaki dolu noktalar gezdiğin, altı işaretli noktalar not yazdığın durakları gösterir.</dd></div>
      </dl>
      <p class="lede">${esc(D.kitap.giris)}</p>
      <h2 class="section-title">Duraklar</h2>
      <ol class="toc">
        ${stops.map((s, i) => `
          <li><button type="button" data-go="${i + 1}">
            <span class="toc-num">${i + 1}</span>
            <span class="toc-text"><span class="toc-title">${esc(s.baslik)}</span><span class="toc-place">${esc(s.yer)}</span></span>
          </button></li>`).join('')}
      </ol>
      ${charactersHTML()}
      ${sourcesHTML()}
      <p class="cover-export"><button class="text-link" type="button" data-export>Araştırma verisini indir (CSV)</button> <span>Bu cihazdaki tüm durak notları, sorularla birlikte tek dosyada.</span></p>
      <p class="colophon">${esc(D.proje.baslik)} ${esc(D.proje.altBaslik)}. ${esc(D.proje.kurum)}.</p>
    </article>`;

  const charactersHTML = () => (D.karakterler?.length ? `
      <section class="people" aria-labelledby="people-title">
        <h2 class="section-title" id="people-title">Karakterler</h2>
        <p class="section-note">Bilgiler durak özetlerinden derlenmiştir; romanın bütün kişi kadrosu değildir.</p>
        <ul class="people-list">
          ${D.karakterler.map((k) => `
          <li class="person">
            <h3 class="person-name">${esc(k.ad)}</h3>
            <p class="person-role">${esc(k.rol)}</p>
            <p class="person-text">${esc(k.aciklama)}</p>
            ${k.iliskiler?.length ? `<ul class="person-rel">${k.iliskiler.map((r) => `<li><span>${esc(people[r.kisi]?.ad || r.kisi)}</span> ${esc(r.metin)}</li>`).join('')}</ul>` : ''}
            <p class="person-stops"><span class="label">Olaylar</span>${k.duraklar.map((n) => `<button class="chip" type="button" data-go="${n}" title="${esc(stops[n - 1].baslik)}">${pad2(n)}</button>`).join('')}</p>
          </li>`).join('')}
        </ul>
      </section>` : '');

  const sourcesHTML = () => {
    const K = D.kaynakca;
    if (!K) return '';
    return `
      <section class="sources" aria-labelledby="sources-title">
        <h2 class="section-title" id="sources-title">Kaynakça ve yöntem</h2>
        <dl class="sources-list">
          <div><dt>Birincil kaynak</dt><dd><cite>${esc(K.birincil.eser)}</cite>${K.birincil.baski ? ` Kullanılan baskı: ${esc(K.birincil.baski)}.` : ''}<span class="sources-note">${esc(K.birincil.not)}</span></dd></div>
          ${(K.diger || []).map((x) => `<div><dt>${esc(x.tur)}</dt><dd>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.metin)}</a>` : esc(x.metin)}</dd></div>`).join('')}
        </dl>
        <h3 class="sources-sub">Metin türleri</h3>
        <ul class="types">
          <li><span class="src-tag src-roman">Roman alıntısı</span> Romanın kendi cümleleri.</li>
          <li><span class="src-tag src-yorum">Araştırma yorumu</span> Proje ekibinin mekân ve karakter okuması.</li>
          <li><span class="src-tag src-tarih">Tarihsel bilgi</span> Gerçek mekân ve dönem hakkında bilgi.</li>
          <li><span class="src-tag src-konum">Konum notu</span> Romanda adresi verilmeyen yerler için işaretin neyi temsil ettiği.</li>
        </ul>
      </section>`;
  };

  // Durağın sonunda bir sonraki olaya köprü: şehir değişiyorsa yolculuk ve mesafe gösterilir.
  const nextHTML = (n) => {
    if (n >= N) return `
      <aside class="next-stop is-end">
        <p class="next-label">Defterin son sayfası</p>
        <p class="next-text">Bütün olayları, karakterleri ve kaynakçayı kapakta bir arada görebilirsin.</p>
        <button class="btn btn-ghost" type="button" data-go="0">Kapağa dön</button>
      </aside>`;
    const a = stops[n - 1], b = stops[n];
    const move = a.sehir !== b.sehir ? `${esc(a.sehir)} → ${esc(b.sehir)} · yaklaşık ${(Math.round(km(a.koordinat, b.koordinat) / 10) * 10).toLocaleString('tr-TR')} km` : `${esc(b.sehir)} içinde`;
    return `
      <aside class="next-stop">
        <p class="next-label">Sonraki olay</p>
        <button class="next-go" type="button" data-go="${n + 1}">
          <span class="next-no">${pad2(n + 1)}</span>
          <span class="next-body"><span class="next-title">${esc(b.baslik)}</span><span class="next-move">${move} · ${esc(b.zaman)}</span></span>
          <svg class="icon" aria-hidden="true"><use href="#i-next"/></svg>
        </button>
      </aside>`;
  };

  const stopHTML = (n) => {
    const s = stops[n - 1];
    const g = s.gorsel || {};
    const hasCtx = Boolean(s.literaryAnalysis || s.historicalContext);
    return `
    <article class="stop">
      <p class="stop-file"><span>Olay ${pad2(n)} / ${pad2(N)}</span><span>${esc([s.sehir, s.ulke].filter(Boolean).join(', '))}</span><span class="stamp">${esc(s.zaman)}</span></p>
      <header class="stop-head">
        <span class="stop-num" aria-hidden="true">${n}</span>
        <div>
          ${s.theme ? `<p class="stop-theme">${esc(s.theme)}</p>` : ''}
          <h1 class="stop-title"><span class="sr-only">${n}. durak: </span>${esc(s.baslik)}</h1>
          <p class="stop-meta">${esc(s.yer)} <span aria-hidden="true">·</span> ${esc(s.zaman)}</p>
        </div>
      </header>

      <div class="scene-actions">
        <button class="btn scene-btn" type="button" id="sv-open" aria-haspopup="dialog">
          <svg class="icon" aria-hidden="true"><use href="#i-pano"/></svg><span>360° Sokak Görünümü</span>
        </button>
        ${s.donemSahnesi?.noktalar?.length ? `
        <button class="btn scene-btn scene-btn-era" type="button" id="era-open" aria-haspopup="dialog">
          <svg class="icon" aria-hidden="true"><use href="#i-era"/></svg><span>Dönemde Gez (3B)</span>
        </button>` : ''}
      </div>

      ${s.karakterler?.length ? `
      <details class="stop-people">
        <summary><span class="label">Bu olaydaki karakterler</span> ${s.karakterler.map((id) => esc(people[id]?.ad || id)).join(', ')}</summary>
        <ul>${s.karakterler.map((id) => people[id] ? `<li><strong>${esc(people[id].ad)}</strong> <span>${esc(people[id].rol)}</span></li>` : '').join('')}</ul>
      </details>` : ''}

      ${hasCtx ? `
      <div class="layers" role="tablist" aria-label="Okuma katmanı">
        <button type="button" role="tab" id="tab-olay" aria-controls="panel-olay" aria-selected="${layer === 'olay'}" tabindex="${layer === 'olay' ? 0 : -1}">Olay ve Alıntı</button>
        <button type="button" role="tab" id="tab-baglam" aria-controls="panel-baglam" aria-selected="${layer === 'baglam'}" tabindex="${layer === 'baglam' ? 0 : -1}">Edebî ve Tarihsel Bağlam</button>
      </div>` : ''}
      <div class="layer-panel" role="${hasCtx ? 'tabpanel' : 'presentation'}" id="panel-olay" aria-labelledby="tab-olay"${hasCtx && layer !== 'olay' ? ' hidden' : ''}>
        <p class="lede">${esc(s.ozet)}</p>

        ${s.alinti?.metin ? `
        <blockquote class="quote">
          <span class="src-tag src-roman">Roman alıntısı</span>
          <p>${esc(s.alinti.metin)}</p>
          <footer>— ${esc(D.kitap.yazar)}, <cite>${esc(D.kitap.ad)}</cite>${s.alinti.kaynak ? ` <span aria-hidden="true">·</span> ${esc(s.alinti.kaynak)}` : ''}</footer>
        </blockquote>` : ''}

        ${g.src || g.aciklama ? `
        <figure class="plate${g.src ? ' has-img' : ''}">
          ${g.src ? `<img src="${esc(g.src)}" alt="${esc(g.aciklama)}" loading="lazy">` : ''}
          <figcaption><span class="plate-no">Levha ${n}${g.src ? '.' : ' · Gözünde canlandır:'}</span> ${esc(g.aciklama)}</figcaption>
        </figure>` : ''}

        ${s.konumNotu ? `<p class="note"><span class="src-tag src-konum">Konum notu</span> ${esc(s.konumNotu)}</p>` : ''}
      </div>
      ${hasCtx ? `
      <div class="layer-panel" role="tabpanel" id="panel-baglam" aria-labelledby="tab-baglam"${layer !== 'baglam' ? ' hidden' : ''}>
        ${s.literaryAnalysis ? `
        <section class="context">
          <span class="src-tag src-yorum">Araştırma yorumu</span>
          <h2 class="context-title">Metindeki mekân</h2>
          <p class="context-text">${esc(s.literaryAnalysis)}</p>
        </section>` : ''}
        ${s.historicalContext ? `
        <section class="context">
          <span class="src-tag src-tarih">Tarihsel bilgi</span>
          <h2 class="context-title">Gerçek mekân</h2>
          <p class="context-text">${esc(s.historicalContext)}</p>
        </section>` : ''}
      </div>` : ''}

      ${nextHTML(n)}

      <section class="questions" aria-labelledby="q-title">
        <h2 class="section-title" id="q-title">Düşün, çıkar, yaz</h2>
        <ol class="q-list">${s.sorular.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>
        <label class="notebook-label" for="notebook">Defterin</label>
        <textarea class="notebook" id="notebook" rows="6" placeholder="Cevaplarını buraya yaz. Bu cihazda, yalnızca senin tarayıcında saklanır." spellcheck="true"></textarea>
        <p class="notebook-status" id="notebook-status" aria-live="polite"></p>
        <button class="text-link" type="button" data-export>Araştırma verisini indir (CSV)</button>
      </section>

      <section class="share">
        <div class="share-actions">
        <button class="btn btn-ghost" type="button" id="qr-toggle" aria-expanded="false" aria-controls="qr-panel">
          <svg class="icon" aria-hidden="true"><use href="#i-qr"/></svg><span>Bu durağın QR kodu</span>
        </button>
        </div>
        <div class="qr-panel" id="qr-panel" hidden>
          <div class="qr" id="qr"></div>
          <div class="qr-info">
            <p>Telefon kamerasıyla okut; doğrudan bu durak açılır.</p>
            <p class="qr-url">${esc(stopUrl(n))}</p>
            <button class="btn btn-ghost btn-small" type="button" id="copy-link">
              <svg class="icon" aria-hidden="true"><use href="#i-link"/></svg><span>Bağlantıyı kopyala</span>
            </button>
            ${isLocalFile ? '<p class="warn">Sayfa şu an bu bilgisayardan açılıyor; bu QR kod telefonda çalışmaz. Siteyi yayınlayıp <code>data.js</code> içindeki <code>siteUrl</code> alanını doldur.</p>' : ''}
          </div>
        </div>
      </section>
    </article>`;
  };

  // Henüz yazılmamış son not: sayfa kapanırken ya da durak değişirken hemen kaydedilir.
  let saveNote = null;
  addEventListener('pagehide', () => saveNote?.());
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveNote?.(); });

  const bindStop = (n) => {
    const ta = $('#notebook');
    const status = $('#notebook-status');
    const key = noteKey(n);
    ta.value = store.get(key);
    let t;
    const save = () => {
      clearTimeout(t);
      saveNote = null;
      const ok = store.set(key, ta.value) && store.set(`${key}:zaman`, new Date().toISOString());
      status.textContent = ok
        ? `Kaydedildi · ${new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`
        : 'Bu tarayıcı notları saklayamıyor (gizli sekme olabilir). Notunu başka bir yere kopyala.';
      status.classList.toggle('is-error', !ok);
      updateTimeline();
    };
    ta.addEventListener('input', () => {
      clearTimeout(t);
      saveNote = save;
      t = setTimeout(save, 400);
    });

    const tabs = [...story.querySelectorAll('[role="tab"]')];
    const selectTab = (t, focus) => {
      layer = t.id.replace('tab-', '');
      tabs.forEach((b) => {
        const on = b === t;
        b.setAttribute('aria-selected', on);
        b.tabIndex = on ? 0 : -1;
        $('#' + b.getAttribute('aria-controls')).hidden = !on;
      });
      if (focus) t.focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => selectTab(t));
      t.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        e.stopPropagation();
        selectTab(tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length], true);
      });
    });

    $('#sv-open').addEventListener('click', () => openViewer(n));
    $('#era-open')?.addEventListener('click', (e) => openEra(n, e.currentTarget));

    const toggle = $('#qr-toggle');
    const panel = $('#qr-panel');
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', open);
      panel.hidden = !open;
      if (open && !panel.dataset.ready) {
        makeQR($('#qr'), stopUrl(n), 168);
        panel.dataset.ready = '1';
      }
    });
    $('#copy-link').addEventListener('click', async (e) => {
      const label = e.currentTarget.querySelector('span');
      try { await navigator.clipboard.writeText(stopUrl(n)); label.textContent = 'Kopyalandı'; }
      catch { label.textContent = 'Kopyalanamadı, adresi elle seç'; }
      setTimeout(() => { label.textContent = 'Bağlantıyı kopyala'; }, 2200);
    });
  };

  const makeQR = (el, text, size) => {
    if (!window.QRCode) { el.classList.add('qr-missing'); el.textContent = text; return; } // kütüphane yüklenemediyse adres yazıyla gösterilir
    new QRCode(el, { text, width: size, height: size, colorDark: '#260D12', colorLight: '#F0E9DE', correctLevel: QRCode.CorrectLevel.M });
  };

  // ---------- Gezinme ----------
  const ticks = $('#ticks');
  ticks.innerHTML = stops.map((s, i) => `<li><button type="button" data-go="${i + 1}"><span class="tl-node"></span><span class="tl-note"></span></button></li>`).join('');
  const visitedKey = `storymap:${D.kitap.id}:gezilen`;
  const visited = new Set((() => { try { return JSON.parse(store.get(visitedKey) || '[]'); } catch { return []; } })());
  const updateTimeline = () => {
    ticks.querySelectorAll('button').forEach((b, i) => {
      const n = i + 1;
      const seen = visited.has(stops[i].id);
      const note = store.get(noteKey(n)).trim() !== '';
      b.classList.toggle('is-visited', seen);
      b.classList.toggle('has-note', note);
      b.classList.toggle('is-active', n === current);
      b.toggleAttribute('aria-current', n === current);
      const label = `${n}. durak: ${stops[i].baslik}${seen ? ', gezildi' : ''}${note ? ', not yazıldı' : ''}`;
      b.setAttribute('aria-label', label);
      b.title = label;
    });
  };

  function go(n, { initial = false, pop = false } = {}) {
    saveNote?.();
    n = Math.max(0, Math.min(N, n | 0));
    const changed = n !== current || initial;
    if (!initial && n && current && cityOf(n) !== cityOf(current)) mapView.journey(cityOf(current), cityOf(n));
    current = n;

    story.innerHTML = n === 0 ? coverHTML() : stopHTML(n);
    if (n > 0) bindStop(n);
    story.scrollTop = 0;
    if (changed && !reduceMotion && !initial) {
      story.classList.remove('is-entering');
      void story.offsetWidth;
      story.classList.add('is-entering');
    }

    $('#prev').disabled = n === 0;
    $('#next').disabled = n === N;
    $('#next-label').textContent = n === 0 ? 'Yolculuğa başla' : 'Sonraki';
    $('#count').textContent = n === 0 ? `${N} olay` : `${n} / ${N} · ${cityOf(n)}`;
    if (n) { visited.add(stops[n - 1].id); store.set(visitedKey, JSON.stringify([...visited])); }
    updateTimeline();
    mapView.setArchive(n);

    // Her durak tarayıcı geçmişine yazılır: telefonun geri tuşu siteden çıkarmaz, önceki durağa döner.
    const url = new URL(location.href);
    n ? url.searchParams.set('durak', n) : url.searchParams.delete('durak');
    if (!initial) for (const k of ['sv', 'donem', 'poster']) url.searchParams.delete(k);
    if (!pop) history[initial || !changed ? 'replaceState' : 'pushState'](null, '', url);
    $('#announce').textContent = n ? `${n}. durak, ${N} duraktan: ${stops[n - 1].baslik}, ${stops[n - 1].yer}` : 'Giriş';

    mapView.show(n, !reduceMotion && !initial);
  }
  const stopFromUrl = () => parseInt(new URLSearchParams(location.search).get('durak'), 10) || 0;
  addEventListener('popstate', () => {
    if (intro.open) return;
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    if (!poster.hidden) closePoster();
    go(stopFromUrl(), { pop: true });
  });

  $('#prev').addEventListener('click', () => go(current - 1));
  $('#next').addEventListener('click', () => go(current + 1));
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-go]');
    if (t) go(+t.dataset.go);
  });
  document.addEventListener('keydown', (e) => {
    if (viewer.open || $('#period').open || $('#intro').open) return;
    if (!$('#poster').hidden) { if (e.key === 'Escape') closePoster(); return; }
    if (e.target.closest('input, textarea, select, [contenteditable]') || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight') go(current + 1);
    if (e.key === 'ArrowLeft') go(current - 1);
  });


  // ---------- Açılış sekansı ----------
  // Koyu kırmızı ilk ekran; dokununca sarı metinler sırayla sağa sola süzülür, ortada cümleler gelir,
  // ekran kararır ve 1. durak açılır. Her adım bir öncekinin bitmesini bekler: ekranda aynı anda tek metin olur.
  const intro = $('#intro');
  const I = D.introSequence;
  const EASE = 'cubic-bezier(0.33, 0, 0.2, 1)';
  let introRun = 0;
  const live = new Set();
  // Hareket Web Animations ile: sayfanın genel "hareketi azalt" CSS kuralı bunu kapatmaz.
  // Hareket azaltılmışsa kayma yapılmaz, yalnızca solma kalır; sıra ve süreler aynıdır.
  function play(el, frames, ms, easing = EASE) {
    const a = el.animate(frames, { duration: ms, easing, fill: 'forwards' });
    live.add(a);
    return a.finished.finally(() => live.delete(a));
  }
  const pause = (ms, id) => new Promise((res, rej) => setTimeout(() => (id === introRun ? res() : rej(new Error('iptal'))), ms));
  const alive = (id) => { if (id !== introRun) throw new Error('iptal'); };

  function openIntro() {
    $('#intro-book').textContent = `${D.kitap.ad} · ${D.kitap.yazar}`;
    $('#intro-title').textContent = I.baslik || D.proje.baslik;
    intro.showModal();
    $('#intro-go').focus();
  }

  async function playIntro() {
    if (intro.classList.contains('is-playing')) return;
    const id = ++introRun;
    intro.classList.add('is-playing');
    const t = I.sure || {}, box = $('#intro-drifts'), line = $('#intro-line'), start = $('#intro-start');
    const rows = [0.36, 0.58, 0.42, 0.54, 0.38, 0.6];
    try {
      await play(start, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: reduceMotion ? 'scale(1)' : 'scale(0.97)' }], 900);
      alive(id);
      start.hidden = true;
      await pause(250, id);

      for (const [i, k] of (I.kayanlar || []).entries()) {
        const el = document.createElement('p');
        el.className = 'intro-drift';
        el.style.top = `${rows[i % rows.length] * 100}%`;
        el.textContent = k.metin;
        box.replaceChildren(el);
        const d = reduceMotion ? 0 : (k.yon === 'sola' ? -1 : 1) * Math.min(innerWidth * 0.1, 150);
        const x = (v) => `translate(calc(-50% + ${v}px), -50%)`;
        await play(el, [
          { opacity: 0, transform: x(-d), offset: 0 },
          { opacity: 1, transform: x(-d * 0.4), offset: 0.24 },
          { opacity: 1, transform: x(d * 0.4), offset: 0.76 },
          { opacity: 0, transform: x(d), offset: 1 }
        ], t.kayan || 4400, 'linear');
        alive(id);
        el.remove();
        await pause(200, id);
      }

      const lines = I.ortada || [];
      for (const [i, c] of lines.entries()) {
        const last = i === lines.length - 1; // son cümle açılış başlığının harfleriyle döner
        line.textContent = c;
        line.classList.toggle('is-final', last);
        const y = (v) => `translate(-50%, calc(-50% + ${reduceMotion ? 0 : v}px))`;
        await play(line, [{ opacity: 0, transform: y(14) }, { opacity: 1, transform: y(0) }], 1000);
        alive(id);
        await pause((t.cumle || 2400) * (last ? 1.5 : 1), id);
        await play(line, [{ opacity: 1, transform: y(0) }, { opacity: 0, transform: y(-8) }], last ? 1300 : 800);
        alive(id);
        await pause(200, id);
      }
      await finishIntro(id, 1600);
    } catch { /* atlandı */ }
  }

  // Kararma; arkada harita ve 1. durak hazırlanır, sonra siyah perde açılır.
  async function finishIntro(id, dark) {
    intro.dataset.closing = '';
    await play($('.intro-veil', intro), [{ opacity: 0 }, { opacity: 1 }], dark, 'ease-in-out');
    alive(id);
    go(1, { initial: true });
    intro.classList.add('is-leaving');
    await pause(120, id);
    await play(intro, [{ opacity: 1 }, { opacity: 0 }], 1100, 'ease-out');
    alive(id);
    intro.close();
    intro.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    intro.className = 'intro';
    delete intro.dataset.closing;
    $('#intro-start').hidden = false;
    $('#intro-drifts').replaceChildren();
    $('#intro-line').textContent = '';
    $('#story').focus({ preventScroll: true });
  }

  function skipIntro() {
    if ('closing' in intro.dataset) return;
    const id = ++introRun;
    live.forEach((a) => a.cancel());
    $('#intro-drifts').replaceChildren();
    $('#intro-line').textContent = '';
    finishIntro(id, 700).catch(() => {});
  }

  $('#intro-go').addEventListener('click', playIntro);
  intro.addEventListener('click', (e) => { if (!e.target.closest('.intro-skip')) playIntro(); });
  $('#intro-skip').addEventListener('click', skipIntro);
  intro.addEventListener('cancel', (e) => { e.preventDefault(); skipIntro(); });

  // ---------- Sergi posteri ----------
  const poster = $('#poster');
  const page = $('#poster-page');
  const stage = $('#poster-stage');
  const sizeStyle = document.createElement('style');
  document.head.append(sizeStyle);
  let posterMap;

  const buildPoster = () => {
    page.innerHTML = `
      <header class="p-head">
        <div class="p-head-main">
          <h1 class="p-title">${esc(D.kitap.ad)}</h1>
          <p class="p-byline">${esc(D.kitap.yazar)} <span aria-hidden="true">·</span> ${esc(D.kitap.yil)} <span aria-hidden="true">·</span> ${esc(D.kitap.donem)}</p>
        </div>
        <div class="p-head-side">
          <p class="p-project">${esc(D.proje.baslik)}</p>
          <p class="p-sub">${esc(D.proje.altBaslik)}</p>
        </div>
      </header>
      <p class="p-lede">${esc(D.kitap.giris)}</p>
      <div class="p-map" id="poster-map"></div>
      <ol class="p-grid">
        ${stops.map((s, i) => `
          <li class="p-stop">
            <div class="p-stop-head">
              <span class="p-num">${i + 1}</span>
              <div>
                <h2 class="p-stop-title">${esc(s.baslik)}</h2>
                <p class="p-stop-meta">${esc(s.yer)} · ${esc(s.zaman)}</p>
              </div>
            </div>
            ${s.alinti?.metin ? `<p class="p-quote">${esc(s.alinti.metin)}${s.alinti.kaynak ? `<span class="p-quote-src">${esc(s.alinti.kaynak)}</span>` : ''}</p>` : ''}
            <div class="p-qr-row">
              <div class="p-qr" data-qr="${i + 1}"></div>
              <p class="p-qr-cap">Okut,<br>${i + 1}. durağa git</p>
            </div>
          </li>`).join('')}
      </ol>
      <footer class="p-foot">
        <span>${esc(D.proje.kurum)}</span>
        <span>Harita: © OpenStreetMap katkıcıları${D.cartoKey ? ', © CARTO' : ''}</span>
      </footer>`;
    page.querySelectorAll('[data-qr]').forEach((el) => makeQR(el, stopUrl(+el.dataset.qr), 256));

    if (!window.L) return;
    posterMap = L.map('poster-map', {
      zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false,
      doubleClickZoom: false, boxZoom: false, keyboard: false, touchZoom: false, zoomSnap: 0.25
    });
    tiles().addTo(posterMap);
    addRoute(posterMap);
    groups.forEach((g) => L.marker(g.at, { icon: pin(g.nums.join(' · '), g.nums.length > 1 ? 'pin-group' : ''), interactive: false }).addTo(posterMap));
  };

  const setSize = (size) => {
    page.dataset.size = size;
    sizeStyle.textContent = `@page { size: ${size} portrait; margin: 0; }`;
    fitStage();
    if (posterMap) { posterMap.invalidateSize(); posterMap.fitBounds(routeBounds(), { padding: [40, 40] }); }
  };

  // Önizleme, poster sayfasını gerçek mm boyutunda kurar ve ekrana sığdırmak için ölçekler.
  const fitStage = () => {
    page.style.transform = '';
    const w = page.offsetWidth, h = page.offsetHeight;
    const scale = Math.min(1, (stage.clientWidth - 32) / w);
    page.style.transform = `scale(${scale})`;
    stage.style.setProperty('--stage-h', `${h * scale + 48}px`);
  };

  const openPoster = () => {
    poster.hidden = false;
    $('#app').inert = true;
    document.body.classList.add('poster-open');
    if (!page.childElementCount) {
      buildPoster();
      if (isLocalFile) $('#print-poster').insertAdjacentHTML('beforebegin', '<p class="warn poster-warn">QR kodlar bu bilgisayarın adresini gösteriyor, telefonda açılmaz. Siteyi yayınlayıp <code>data.js</code> → <code>siteUrl</code> alanını doldurun.</p>');
    }
    setSize(poster.querySelector('input[name="size"]:checked').value);
    $('#close-poster').focus();
  };
  const closePoster = () => {
    poster.hidden = true;
    $('#app').inert = false;
    document.body.classList.remove('poster-open');
    $('#open-poster').focus();
  };

  $('#open-poster').addEventListener('click', openPoster);
  $('#close-poster').addEventListener('click', closePoster);
  $('#print-poster').addEventListener('click', () => window.print());
  poster.querySelectorAll('input[name="size"]').forEach((r) => r.addEventListener('change', () => setSize(r.value)));
  addEventListener('resize', () => { if (!poster.hidden) fitStage(); });
  // Not: Ctrl+P de posteri açar ama harita karoları yüklenmeden baskı başlayabilir; en sağlıklısı "Yazdır / PDF" butonu.
  addEventListener('beforeprint', () => { if (poster.hidden) openPoster(); });

  // ---------- Araştırma verisi (CSV) ----------
  // Excel'in Türkçe ayarı için ';' ayırıcı ve UTF-8 BOM; '=' vb. ile başlayan hücreler formül sayılmasın diye "'" eklenir.
  const csvCell = (v) => {
    let t = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return `"${t.replace(/"/g, '""')}"`;
  };
  const buildCSV = () => {
    const head = ['Kitap', 'Yazar', 'Durak No', 'Durak', 'Mekân', 'Sorular', 'Öğrenci Yanıtı / Notu', 'Son Kayıt'];
    const rows = stops.map((s, i) => {
      const key = noteKey(i + 1);
      const zaman = store.get(`${key}:zaman`);
      return [D.kitap.ad, D.kitap.yazar, i + 1, s.baslik, s.yer,
        s.sorular.map((q, k) => `${k + 1}) ${q}`).join(' '),
        store.get(key), zaman ? new Date(zaman).toLocaleString('tr-TR') : ''];
    });
    return '\uFEFF' + [head, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
  };
  const downloadCSV = () => {
    const blob = new Blob([buildCSV()], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${D.kitap.id}-arastirma-verisi-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  document.addEventListener('click', (e) => { if (e.target.closest('[data-export]')) downloadCSV(); });

  // ---------- 360° görüntüleyici ----------
  const viewer = $('#viewer');
  const frame = $('#viewer-frame');
  let viewerStop = null;
  const showMode = (mode) => {
    const s = stops[viewerStop - 1];
    frame.src = mode === 'sat' ? satEmbed(s) : panoEmbed(s);
    frame.title = `${s.baslik}: ${mode === 'sat' ? 'uydu görünümü' : '360° sokak görünümü'}`;
  };
  function openViewer(n) {
    viewerStop = n;
    const s = stops[n - 1];
    $('#viewer-title').textContent = s.baslik;
    $('#viewer-sub').textContent = `Olay ${pad2(n)} · ${s.yer} · bugünkü görünüm`;
    $('#viewer-external').href = mapsLink(s);
    viewer.querySelector('input[value="pano"]').checked = true;
    showMode('pano');
    viewer.showModal();
    $('#viewer-close').focus();
  }
  viewer.querySelectorAll('input[name="sv-mode"]').forEach((r) => r.addEventListener('change', () => showMode(r.value)));
  $('#viewer-close').addEventListener('click', () => viewer.close());
  viewer.addEventListener('close', () => { frame.src = 'about:blank'; $('#sv-open')?.focus(); });
  viewer.addEventListener('click', (e) => { if (e.target === viewer) viewer.close(); });

  // ---------- Dönemde Gez (Three.js sahnesi; ilk açılışta yüklenir) ----------
  async function openEra(n, btn) {
    const label = btn.querySelector('span');
    const text = label.textContent;
    btn.setAttribute('aria-busy', 'true');
    label.textContent = 'Sahne hazırlanıyor…';
    try {
      const m = await import('./sahne.js?v=15');
      await m.openScene(stops[n - 1], { kitap: D.kitap.ad, yazar: D.kitap.yazar, onClose: () => btn.isConnected && btn.focus() });
      label.textContent = text;
    } catch (err) {
      console.error(err);
      label.textContent = location.protocol === 'file:'
        ? '3B sahne dosyadan açılamaz; siteyi internet adresinden aç'
        : 'Sahne açılamadı; bağlantını kontrol edip yeniden dene';
      setTimeout(() => { label.textContent = text; }, 4000);
    } finally {
      btn.removeAttribute('aria-busy');
    }
  }

  // ---------- Tema (varsayılan koyu; açık tema seçilebilir) ----------
  const themeBtn = $('#theme-toggle');
  const applyTheme = (dark) => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    themeBtn.setAttribute('aria-pressed', dark);
    themeBtn.setAttribute('aria-label', dark ? 'Açık temaya geç' : 'Koyu temaya geç');
    $('meta[name="theme-color"]').content = dark ? '#171614' : '#F7F4EF';
  };
  applyTheme(document.documentElement.dataset.theme === 'dark');
  themeBtn.addEventListener('click', () => {
    const dark = document.documentElement.dataset.theme !== 'dark';
    applyTheme(dark);
    store.set('storymap:tema', dark ? 'dark' : 'light');
  });

  // ---------- Başlangıç ----------
  const params = new URLSearchParams(location.search);
  go(stopFromUrl(), { initial: true });
  // Açılış yalnızca sitenin ana adresinde oynar; QR ya da durak bağlantısıyla gelen doğrudan durağa iner.
  if (D.introSequence && !['durak', 'poster', 'sv', 'donem'].some((k) => params.has(k))) openIntro();
  if (params.has('poster')) openPoster();
  else if (params.has('sv') && current) openViewer(current);
  else if (params.has('donem') && current && stops[current - 1].donemSahnesi) openEra(current, $('#era-open'));
})();
