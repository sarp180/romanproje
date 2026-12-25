// Galerideki tablolar: önce kaba bir kompozisyon çizilir, sonra binlerce fırça darbesiyle yağlıboyaya çevrilir.
// Hepsi bu projede kodla üretilir; gerçek bir ressamın eserinin kopyası değildir.
const PI = Math.PI;
const YATAY = new Set(['manzara', 'manzara2', 'deniz', 'kis', 'sehir']);
const ton = (c, v) => `rgb(${c.map((k) => Math.max(0, Math.min(255, Math.round(k + v)))).join(',')})`;

// Tohumdan hep aynı diziyi üreten rastgele sayı üreteci.
export function rng(seed) {
  let a = [...String(seed)].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const tabloBoy = (kind, kucuk) => (kind === 'portre' ? (kucuk ? [576, 768] : [960, 1280]) : YATAY.has(kind) ? [768, 548] : [560, 700]);
export function tabloCiz(kind, r, kucuk = false) {
  const portre = kind === 'portre', [w, h] = tabloBoy(kind, kucuk);
  const c = typeof document === 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  (KOMPOZISYON[kind] || KOMPOZISYON.natur)(g, w, h, r);
  if (portre) {
    firca(g, w, h, r, [[900, 30, 74, 0.8], [6000, 12, 32, 0.78], [22000, 5, 16, 0.72]], (x, y) => { // yüzde darbeler incelir
      const d = Math.hypot((x / w - 0.5) / 0.17, (y / h - 0.4) / 0.19);
      return d < 1 ? 0.3 : d < 1.6 ? 0.3 + (d - 1) * 1.1 : 1;
    });
    portreAyrinti(g, w, h, r);
  } else firca(g, w, h, r, [[700, 26, 62, 0.85], [3600, 11, 30, 0.8], [6000, 5, 15, 0.7]]);
  vernik(g, w, h, r, portre);
  return c;
}

// Fırça darbeleri: rengi alttaki resimden alır, yönü renk sınırlarını izler; boya sırtları hafif ışık ve gölge taşır.
function firca(g, w, h, r, katlar, incelik) {
  const k = w / 960, d = g.getImageData(0, 0, w, h).data; // her kat özgün çizime bakar: ince darbeler ayrıntıyı geri getirir
  for (const [n, gen0, boy0, alfa] of katlar) {
    const L = (x, y) => { const i = ((y | 0) * w + (x | 0)) * 4; return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; };
    g.lineCap = 'round';
    const olcek = Math.max(0.55, k);
    for (let i = 0; i < n; i++) {
      const x = r() * w, y = r() * h, p = ((y | 0) * w + (x | 0)) * 4, m = incelik ? incelik(x, y) : 1;
      if (m < 0.8 && gen0 > 20) continue;
      const gen = gen0 * m, boy = boy0 * m, e = Math.max(2, gen * olcek * 0.7);
      const xa = Math.max(0, x - e), xb = Math.min(w - 1, x + e), ya = Math.max(0, y - e), yb = Math.min(h - 1, y + e);
      const gx = L(xb, y) - L(xa, y), gy = L(x, yb) - L(x, ya), guc = Math.hypot(gx, gy);
      const a = guc > 5 ? Math.atan2(gx, -gy) : Math.sin(x * 0.006 + y * 0.004) * 1.2 + (r() - 0.5) * 0.9;
      const l = boy * olcek * (0.5 + r() * 0.8) * (guc > 34 ? 0.55 : 1), v = (r() - 0.5) * 15;
      const bend = (r() - 0.5) * l * 0.3, cx = Math.cos(a) * l * 0.5, cy = Math.sin(a) * l * 0.5, gw = gen * olcek * (0.5 + r() * 0.7);
      const yol = (ox, oy) => { g.beginPath(); g.moveTo(x - cx + ox, y - cy + oy); g.quadraticCurveTo(x - cy / l * bend * 2 + ox, y + cx / l * bend * 2 + oy, x + cx + ox, y + cy + oy); g.stroke(); };
      g.globalAlpha = alfa;
      g.strokeStyle = `rgb(${d[p] + v | 0},${d[p + 1] + v | 0},${d[p + 2] + v * 0.8 | 0})`;
      g.lineWidth = gw; yol(0, 0);
      if (r() < 0.4) { // boya kabartısı
        g.globalAlpha = 0.1; g.lineWidth = Math.max(0.7, gw * 0.16);
        g.strokeStyle = '#fff'; yol(-gw * 0.24, -gw * 0.3);
        g.strokeStyle = '#000'; yol(gw * 0.26, gw * 0.32);
      }
    }
    g.globalAlpha = 1;
  }
}
// Sararmış vernik, kenar kararması ve ince kraklör.
function vernik(g, w, h, r, portre) {
  g.fillStyle = portre ? 'rgba(150,105,40,.07)' : 'rgba(150,110,40,.12)'; g.fillRect(0, 0, w, h);
  const v = g.createRadialGradient(w / 2, h * 0.45, w * 0.32, w / 2, h / 2, Math.max(w, h) * 0.72);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(22,13,6,.5)');
  g.fillStyle = v; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(25,18,10,.1)'; g.lineWidth = 0.7;
  for (let i = 0; i < 170; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += (r() - 0.5) * 26; y += (r() - 0.5) * 26; g.lineTo(x, y); } g.stroke(); }
}
// Yumuşak ışık ya da gölge lekesi (eliptik).
function leke(g, x, y, rx, ry, renk, a, don = 0) {
  g.save(); g.translate(x, y); g.rotate(don); g.scale(rx, ry);
  const q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  q.addColorStop(0, `rgba(${renk},${a})`); q.addColorStop(0.5, `rgba(${renk},${a * 0.5})`); q.addColorStop(1, `rgba(${renk},0)`);
  g.fillStyle = q; g.beginPath(); g.arc(0, 0, 1, 0, PI * 2); g.fill(); g.restore();
}
const yolla = (g, p) => { g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (const q of p.slice(1)) q.length === 2 ? g.lineTo(...q) : q.length === 4 ? g.quadraticCurveTo(...q) : g.bezierCurveTo(...q); };

// ---------- Kürk mantolu kadın ----------
// Romandaki tarif (s. 55-56): soluk, beyzî ve hafifçe sola dönük yüz; yere bakan siyah gözler; kısa siyah kaşlar; koyu kumral
// saçlar; dolgun, alttaki daha iri dudaklar; öne kıvrık sivri çene; yaban kedisi kürkü. Birimler 1024 x 1365 tuvale göredir.
const YUZ = [[404, 372], [376, 412, 372, 470, 380, 512], [368, 548, 372, 588, 384, 626], [396, 676, 420, 716, 452, 744], [470, 757, 492, 756, 512, 742], [566, 716, 612, 672, 634, 610], [652, 552, 656, 470, 640, 400], [610, 330, 456, 318, 404, 372]];
function kedi(g, x, y, l, a, renk, en) {
  g.strokeStyle = renk; g.lineWidth = en;
  g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.6, x + Math.cos(a + 0.35) * l, y + Math.sin(a + 0.35) * l); g.stroke();
}
function kurk(g, r, n, kat) {
  // Yaka iki geniş kanat hâlinde boynu sarar, omuzlardan aşağı iner. Tüy yönü boyundan dışa ve aşağıya doğrudur.
  for (let i = 0; i < n; i++) {
    const t = r(), x = 60 + r() * 900, y = 712 + Math.pow(t, 0.8) * 640;
    const omuz = 792 + Math.pow(Math.abs(x - 530) / 430, 2.3) * 330, bosluk = Math.hypot((x - 530) / 80, (y - 742) / 62) < 1;
    if (y < omuz - 84 * Math.exp(-Math.pow((Math.abs(x - 530) - 170) / 120, 2)) || bosluk) continue;
    const a = Math.atan2(y - 640, (x - 530) * 1.25) + (r() - 0.5) * 0.7;
    const serit = Math.sin(Math.hypot(x - 530, (y - 700) * 0.8) * 0.06 + Math.sin(x * 0.017) * 2.2) * Math.sin(x * 0.031 + y * 0.013) * 1.5, isik = Math.max(0, 1 - Math.hypot(x - 330, y - 850) / 420);
    const ic = Math.abs(x - 530) < 34 + (y - 850) * 0.05 && y > 850; // önde kavuşan kenar
    const b = kat === 0 ? [62, 47, 35] : [112, 88, 64].map((q, j) => q - Math.max(0, Math.min(1, serit)) * [58, 48, 34][j]);
    kedi(g, x, y, 16 + r() * 22, a, ton(b, isik * 66 + (r() - 0.5) * 56 - (ic ? 50 : 0) - Math.max(0, y - 1150) * 0.14), 1.3 + r() * 2);
  }
}
const KOMPOZISYON = {
  portre(g, W, H, r) {
    g.save(); g.scale(W / 1024, H / 1365);
    const bg = g.createLinearGradient(0, 0, 1024, 1365);
    bg.addColorStop(0, '#5a4a30'); bg.addColorStop(0.5, '#3b3022'); bg.addColorStop(1, '#1c1510');
    g.fillStyle = bg; g.fillRect(0, 0, 1024, 1365);
    leke(g, 250, 420, 430, 520, '134,110,66', 0.55); leke(g, 860, 520, 330, 520, '18,14,12', 0.6); leke(g, 200, 200, 300, 260, '96,96,66', 0.35);
    // saç: arka kütle
    g.fillStyle = '#2a1b13';
    yolla(g, [[512, 228], [396, 218, 316, 300, 306, 430], [298, 560, 306, 690, 344, 822], [470, 870, 640, 870, 734, 830], [764, 700, 772, 540, 742, 410], [716, 292, 630, 226, 512, 228]]); g.fill();
    // boyun: gölgede ama donuk beyaz
    g.fillStyle = '#a88d72'; yolla(g, [[452, 700], [452, 860], [640, 880], [626, 640]]); g.fill();
    leke(g, 560, 742, 130, 74, '48,28,20', 0.85); leke(g, 484, 822, 60, 60, '214,190,160', 0.5);
    // yüz
    g.save(); yolla(g, YUZ); g.fillStyle = '#d9bf9f'; g.fill(); g.clip();
    leke(g, 452, 420, 150, 110, '248,232,206', 0.85);           // geniş alın
    leke(g, 420, 590, 78, 74, '246,224,196', 0.7);              // sola bakan yanak
    leke(g, 560, 600, 84, 84, '214,160,130', 0.42);             // sağ yanak, hafif pembe
    leke(g, 656, 540, 118, 300, '74,42,28', 0.95); leke(g, 610, 660, 90, 90, '88,50,36', 0.55);              // sağdaki gölge yüzü
    leke(g, 640, 690, 130, 100, '66,40,28', 0.75, -0.6);        // çene altı gölgesi
    leke(g, 372, 440, 34, 130, '120,86,62', 0.45);
    leke(g, 486, 700, 74, 26, '110,72,54', 0.34);               // alt dudağın altı
    leke(g, 480, 730, 34, 18, '246,222,194', 0.75);             // sivri çene ışığı
    // göz çukurları ve şiş gözkapakları
    leke(g, 420, 512, 56, 34, '104,68,54', 0.62); leke(g, 556, 514, 72, 38, '96,60,48', 0.66);
    leke(g, 418, 512, 40, 17, '226,198,170', 0.85); leke(g, 552, 513, 52, 19, '216,184,154', 0.85);
    // uzun ince burun
    leke(g, 505, 560, 22, 86, '112,74,54', 0.6, 0.2); leke(g, 463, 560, 11, 88, '255,240,216', 0.75, 0.16);
    leke(g, 446, 618, 20, 15, '252,232,206', 0.7); leke(g, 478, 634, 38, 11, '88,48,36', 0.6);
    g.restore();
    // ağız: üst dudak ince, alt dudak dolgun
    g.fillStyle = '#7a443a'; yolla(g, [[414, 672], [430, 662, 446, 651], [456, 656, 466, 653], [494, 660, 520, 671], [466, 677, 414, 672]]); g.fill();
    g.fillStyle = '#a0675a'; yolla(g, [[416, 673], [466, 680, 519, 672], [500, 704, 464, 707], [432, 704, 416, 673]]); g.fill();
    leke(g, 452, 691, 26, 8, '222,168,148', 0.5); leke(g, 505, 680, 30, 26, '92,48,40', 0.4);
    // alnı çevreleyip kürke inen saç
    g.fillStyle = '#33211a';
    yolla(g, [[520, 240], [420, 232, 330, 300, 318, 430], [306, 560, 320, 700, 352, 830], [388, 800, 398, 740, 390, 680], [366, 610, 362, 540, 374, 470], [386, 410, 436, 368, 500, 352], [560, 350, 610, 366, 634, 420], [656, 500, 652, 590, 632, 640], [630, 720, 664, 800, 724, 836], [768, 700, 776, 520, 744, 408], [716, 292, 630, 236, 520, 240]]); g.fill();
    for (let i = 0; i < 900; i++) { // tel tel saç: ayrımdan iki yana dökülür
      const sol = r() < 0.5, t = r(), a0 = r();
      const x0 = 510 + (sol ? -1 : 1) * a0 * 60, y0 = 246 + a0 * 30;
      const dalga = Math.sin(t * 9) * 5, x1 = (sol ? 316 + t * 62 : 750 - t * 92) + dalga, y1 = 470 + r() * 60, x2 = (sol ? 352 + t * 52 : 714 - t * 78) - dalga, y2 = 700 + r() * 130;
      const isik = sol ? Math.exp(-Math.pow((t - 0.45) / 0.25, 2)) : 0.25 * Math.exp(-Math.pow((t - 0.5) / 0.3, 2));
      const p = (r() - 0.5) * 26; g.strokeStyle = `rgb(${48 + isik * 58 + p | 0},${33 + isik * 40 + p * 0.8 | 0},${25 + isik * 27 + p * 0.6 | 0})`; g.globalAlpha = 0.6; g.lineWidth = 1.6 + r() * 2.4;
      g.beginPath(); g.moveTo(x0, y0); g.bezierCurveTo(sol ? 400 - t * 30 : 640 + t * 40, 262 + t * 40, x1, y1 - 130, x1, y1); g.bezierCurveTo(x1 + (sol ? -22 : 24), y1 + (y2 - y1) * 0.35, x2 + (sol ? 24 : -26), y1 + (y2 - y1) * 0.6, x2, y2); g.stroke();
    }
    g.globalAlpha = 1;
    kurk(g, r, 9000, 0); kurk(g, r, 24000, 1);
    leke(g, 548, 800, 130, 62, '14,8,6', 0.55);
    g.restore();
  },
  manzara(g, w, h, r) { dogal(g, w, h, r, ['#8fa6b0', '#e8d8b0'], [122, 134, 124], [104, 112, 62], false); },
  manzara2(g, w, h, r) { dogal(g, w, h, r, ['#c98f5a', '#f2d692'], [128, 96, 82], [134, 116, 54], true); },
  deniz(g, w, h, r) { // fırtınadan sonra deniz ve yelkenli
    const s = g.createLinearGradient(0, 0, 0, h * 0.56); s.addColorStop(0, '#5f6f78'); s.addColorStop(0.7, '#c9b88e'); s.addColorStop(1, '#efd9a2'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) leke(g, r() * w, r() * h * 0.4, 70 + r() * 130, 24 + r() * 40, r() < 0.5 ? '70,78,86' : '236,214,170', 0.45);
    const d = g.createLinearGradient(0, h * 0.55, 0, h); d.addColorStop(0, '#7f9088'); d.addColorStop(0.3, '#3f5a5a'); d.addColorStop(1, '#17292c'); g.fillStyle = d; g.fillRect(0, h * 0.55, w, h);
    for (let i = 0; i < 520; i++) { const t = r(), y = h * (0.56 + t * 0.44), x = r() * w, l = 10 + t * 70; g.strokeStyle = Math.abs(x - w * 0.62) < 50 + t * 70 && r() < 0.6 ? 'rgba(250,222,160,.6)' : r() < 0.35 ? 'rgba(190,208,200,.4)' : 'rgba(14,34,38,.45)'; g.lineWidth = 1.5 + t * 6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 3 - t * 8, x + l, y); g.stroke(); }
    leke(g, w * 0.62, h * 0.5, 120, 60, '255,236,180', 0.8);
    const X = w * 0.4, Y = h * 0.66, k = h / 548;
    g.fillStyle = '#2a1c14'; yolla(g, [[X - 60 * k, Y - 14 * k], [X, Y + 2 * k, X + 74 * k, Y - 18 * k], [X + 56 * k, Y + 14 * k], [X - 44 * k, Y + 14 * k]]); g.fill();
    g.fillStyle = '#efe0ba'; yolla(g, [[X + 6 * k, Y - 190 * k], [X + 8 * k, Y - 24 * k], [X - 58 * k, Y - 26 * k], [X - 40 * k, Y - 120 * k, X + 6 * k, Y - 190 * k]]); g.fill();
    g.fillStyle = '#c7a878'; yolla(g, [[X + 14 * k, Y - 168 * k], [X + 74 * k, Y - 90 * k, X + 70 * k, Y - 28 * k], [X + 14 * k, Y - 24 * k]]); g.fill();
  },
  kis(g, w, h, r) { // karlı köy yolu
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#8593a4'); s.addColorStop(0.42, '#e6cfae'); s.addColorStop(0.5, '#e9e4da'); s.addColorStop(1, '#a9b4c4'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { const x = r() * w; g.fillStyle = `rgba(92,98,110,${0.25 + r() * 0.3})`; g.beginPath(); g.ellipse(x, h * 0.47, 26 + r() * 46, 12 + r() * 30, 0, 0, PI * 2); g.fill(); }
    g.fillStyle = '#e4e4e4'; g.fillRect(0, h * 0.49, w, h * 0.06);
    g.fillStyle = '#9b9ca4'; yolla(g, [[w * 0.5, h * 0.5], [w * 0.54, h * 0.5], [w * 0.62, h * 0.7, w * 0.84, h], [w * 0.3, h], [w * 0.44, h * 0.7, w * 0.5, h * 0.5]]); g.fill();
    for (let i = 0; i < 60; i++) leke(g, r() * w, h * (0.55 + r() * 0.45), 40 + r() * 70, 6 + r() * 12, r() < 0.5 ? '255,250,240' : '116,130,158', 0.45);
    for (const [x, y, k] of [[0.66, 0.5, 1], [0.8, 0.53, 1.35]]) { const X = w * x, Y = h * y, a = 52 * k; g.fillStyle = '#5a4336'; g.fillRect(X, Y - a * 0.6, a * 1.3, a * 0.7); g.fillStyle = '#f0ece4'; yolla(g, [[X - a * 0.16, Y - a * 0.55], [X + a * 0.65, Y - a * 1.2], [X + a * 1.46, Y - a * 0.55]]); g.fill(); g.fillStyle = '#ffc765'; g.fillRect(X + a * 0.3, Y - a * 0.38, a * 0.2, a * 0.24); g.fillRect(X + a * 0.8, Y - a * 0.38, a * 0.2, a * 0.24); }
    for (const [x, k] of [[0.08, 1.5], [0.2, 1], [0.34, 0.6], [0.95, 1.6]]) dal(g, w * x, h * (0.56 + k * 0.12), 74 * k, -PI / 2, 9 * k, r, '#3c302a', 5);
  },
  sehir(g, w, h, r) { // akşamüstü ıslak cadde
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#4b5062'); s.addColorStop(0.5, '#e0a765'); s.addColorStop(0.6, '#8f6a4a'); s.addColorStop(1, '#241c1e'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    leke(g, w * 0.5, h * 0.5, w * 0.26, h * 0.26, '255,220,150', 0.9);
    for (const yon of [-1, 1]) for (let i = 7; i >= 0; i--) { const t = i / 7, x = w / 2 + yon * (w * 0.07 + Math.pow(1 - t, 1.7) * w * 0.46), en = 26 + (1 - t) * 130, boy = h * (0.12 + (1 - t) * 0.6), taban = h * (0.58 + (1 - t) * 0.22); g.fillStyle = ton([98, 78, 68], -(1 - t) * 52 + (r() - 0.5) * 12); g.fillRect(yon < 0 ? x - en : x, taban - boy, en, boy); for (let k = 0; k < 9 * (1.3 - t); k++) if (r() < 0.6) { g.fillStyle = 'rgba(255,204,120,.85)'; g.fillRect((yon < 0 ? x - en : x) + r() * en * 0.86, taban - boy * (0.14 + r() * 0.72), 3 + (1 - t) * 7, 5 + (1 - t) * 11); } }
    for (let i = 0; i < 150; i++) { const x = w * (0.2 + r() * 0.6), y = h * (0.62 + r() * 0.36); g.strokeStyle = r() < 0.5 ? 'rgba(255,200,120,.32)' : 'rgba(40,34,50,.4)'; g.lineWidth = 2 + r() * 5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y + 16 + r() * 50); g.stroke(); }
    for (const [x, y, k] of [[0.44, 0.64, 0.7], [0.56, 0.66, 0.85], [0.36, 0.72, 1.3], [0.4, 0.725, 1.25], [0.68, 0.74, 1.4]]) { const X = w * x, Y = h * y; g.fillStyle = '#17110f'; g.beginPath(); g.ellipse(X, Y, 9 * k, 26 * k, 0, 0, PI * 2); g.fill(); g.beginPath(); g.arc(X, Y - 30 * k, 6 * k, 0, PI * 2); g.fill(); g.beginPath(); g.arc(X + 3 * k, Y - 36 * k, 21 * k, PI, 0); g.fill(); }
  },
  figur(g, w, h, r) { // pencere kenarında, sırtı yarı dönük okuyan kadın
    const s = g.createLinearGradient(0, 0, w, 0); s.addColorStop(0, '#7a6a48'); s.addColorStop(0.4, '#40331f'); s.addColorStop(1, '#17110c'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    leke(g, w * 0.08, h * 0.26, w * 0.4, h * 0.42, '248,226,170', 0.95);
    g.fillStyle = '#3a2a1e'; g.fillRect(w * 0.16, 0, w * 0.025, h * 0.62);
    g.fillStyle = '#5e2320'; yolla(g, [[w * 0.36, h * 0.46], [w * 0.24, h * 0.62, w * 0.2, h], [w * 0.92, h], [w * 0.86, h * 0.6, w * 0.66, h * 0.44], [w * 0.5, h * 0.4, w * 0.36, h * 0.46]]); g.fill();
    leke(g, w * 0.33, h * 0.62, w * 0.12, h * 0.2, '206,96,70', 0.75, 0.3); leke(g, w * 0.76, h * 0.74, w * 0.24, h * 0.3, '26,8,8', 0.8);
    g.fillStyle = '#c69b74'; yolla(g, [[w * 0.45, h * 0.34], [w * 0.44, h * 0.47], [w * 0.57, h * 0.47], [w * 0.57, h * 0.34]]); g.fill();
    g.fillStyle = '#dab58c'; g.beginPath(); g.ellipse(w * 0.46, h * 0.29, w * 0.09, h * 0.098, 0.2, 0, PI * 2); g.fill();
    leke(g, w * 0.4, h * 0.28, w * 0.07, h * 0.08, '255,236,204', 0.85); g.strokeStyle = 'rgba(48,26,18,.9)'; g.lineWidth = 4; for (const [x0, y0, l] of [[0.39, 0.292, 0.032], [0.455, 0.296, 0.042], [0.385, 0.268, 0.032], [0.455, 0.27, 0.05]]) { g.beginPath(); g.moveTo(w * x0, h * y0); g.quadraticCurveTo(w * (x0 + l / 2), h * (y0 + (y0 > 0.28 ? 0.008 : -0.006)), w * (x0 + l), h * y0); g.stroke(); } leke(g, w * 0.43, h * 0.312, w * 0.016, h * 0.026, '150,96,66', 0.8); leke(g, w * 0.43, h * 0.349, w * 0.028, h * 0.009, '140,48,40', 1); leke(g, w * 0.53, h * 0.33, w * 0.06, h * 0.08, '92,52,34', 0.7);
    g.fillStyle = '#26170f'; yolla(g, [[w * 0.38, h * 0.24], [w * 0.4, h * 0.15, w * 0.52, h * 0.155], [w * 0.65, h * 0.18, w * 0.63, h * 0.31], [w * 0.6, h * 0.4, w * 0.54, h * 0.37], [w * 0.56, h * 0.27, w * 0.48, h * 0.235], [w * 0.42, h * 0.22, w * 0.38, h * 0.24]]); g.fill();
    g.fillStyle = '#efe2c2'; yolla(g, [[w * 0.25, h * 0.69], [w * 0.36, h * 0.655], [w * 0.48, h * 0.69], [w * 0.47, h * 0.77], [w * 0.36, h * 0.735], [w * 0.25, h * 0.77]]); g.fill();
    leke(g, w * 0.44, h * 0.755, w * 0.05, h * 0.022, '226,184,146', 1, 0.3); leke(g, w * 0.27, h * 0.75, w * 0.045, h * 0.02, '238,202,160', 1, -0.3);
  },
  cicek(g, w, h, r) { // vazoda şakayıklar
    const s = g.createLinearGradient(0, 0, w, h); s.addColorStop(0, '#5a5236'); s.addColorStop(1, '#1a130e'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5c4027'; g.fillRect(0, h * 0.76, w, h * 0.24); leke(g, w * 0.66, h * 0.84, w * 0.3, h * 0.05, '16,9,6', 0.85);
    g.fillStyle = '#3e5a66'; yolla(g, [[w * 0.42, h * 0.52], [w * 0.3, h * 0.66, w * 0.4, h * 0.83], [w * 0.6, h * 0.83], [w * 0.7, h * 0.66, w * 0.58, h * 0.52]]); g.fill();
    leke(g, w * 0.42, h * 0.66, w * 0.05, h * 0.1, '206,226,226', 0.75);
    for (let i = 0; i < 44; i++) { const a = r() * PI * 2; g.save(); g.translate(w * 0.5 + Math.cos(a) * w * 0.3 * r(), h * 0.36 + Math.sin(a) * h * 0.2 * r()); g.rotate(a); g.fillStyle = ton([66, 82, 42], (r() - 0.5) * 50); g.beginPath(); g.ellipse(0, 0, 34, 11, 0, 0, PI * 2); g.fill(); g.restore(); }
    for (const [x, y, R, c] of [[0.36, 0.32, 60, [214, 128, 122]], [0.6, 0.27, 66, [238, 218, 190]], [0.5, 0.42, 70, [190, 62, 54]], [0.72, 0.42, 48, [222, 158, 128]], [0.27, 0.45, 46, [236, 210, 172]], [0.48, 0.18, 44, [204, 92, 84]]]) for (let k = 0; k < 34; k++) { const t = 1 - k / 34, a = k * 2.4; g.fillStyle = ton(c, (1 - t) * 16 - Math.sin(a + 0.8) * 30 - t * 14); g.beginPath(); g.ellipse(w * x + Math.cos(a) * R * t * 0.75, h * y + Math.sin(a) * R * t * 0.7, R * 0.36, R * 0.24, a, 0, PI * 2); g.fill(); }
    for (let i = 0; i < 7; i++) leke(g, w * (0.2 + r() * 0.6), h * (0.8 + r() * 0.1), 14, 7, '222,140,130', 0.95, r() * 3);
  },
  natur(g, w, h, r) { // sürahi, elma ve üzüm
    const s = g.createLinearGradient(0, 0, w, h); s.addColorStop(0, '#574a34'); s.addColorStop(1, '#18110c'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d8cbb0'; g.fillRect(0, h * 0.68, w, h * 0.32); for (let i = 0; i < 9; i++) leke(g, r() * w, h * (0.76 + r() * 0.2), 90, 12, r() < 0.5 ? '120,100,78' : '255,246,224', 0.5, 0.2);
    g.fillStyle = '#7c4a2c'; yolla(g, [[w * 0.32, h * 0.26], [w * 0.14, h * 0.5, w * 0.26, h * 0.72], [w * 0.52, h * 0.72], [w * 0.62, h * 0.5, w * 0.44, h * 0.26]]); g.fill();
    leke(g, w * 0.3, h * 0.48, w * 0.06, h * 0.13, '248,190,130', 0.75); leke(g, w * 0.5, h * 0.55, w * 0.1, h * 0.2, '34,14,8', 0.7);
    for (const [x, y, R, c] of [[0.6, 0.7, 46, [176, 52, 36]], [0.75, 0.72, 42, [206, 160, 62]], [0.47, 0.76, 40, [148, 152, 62]]]) { g.fillStyle = ton(c, 0); g.beginPath(); g.arc(w * x, h * y, R, 0, PI * 2); g.fill(); leke(g, w * x - R * 0.35, h * y - R * 0.4, R * 0.55, R * 0.5, '255,236,196', 0.7); leke(g, w * x + R * 0.45, h * y + R * 0.4, R * 0.8, R * 0.7, '24,8,6', 0.65); }
    for (let i = 0; i < 26; i++) { const x = w * (0.8 + (r() - 0.5) * 0.2), y = h * (0.8 + (r() - 0.5) * 0.12); g.fillStyle = ton([62, 40, 74], (r() - 0.5) * 30); g.beginPath(); g.arc(x, y, 14, 0, PI * 2); g.fill(); leke(g, x - 4, y - 5, 6, 6, '216,200,230', 0.7); }
  }
};
// Fırça pasından sonra yüz hatlarının ince yerleri yeniden vurulur; ifade fırça izlerinde kaybolmasın.
function portreAyrinti(g, W, H, r) {
  g.save(); g.scale(W / 1024, H / 1365); g.lineCap = 'round'; g.lineJoin = 'round';
  // kısa siyah kaşlar
  for (const [x0, y0, x1, y1, tepe] of [[448, 484, 386, 484, 466], [508, 484, 602, 490, 464]]) for (let i = 0; i < 46; i++) {
    const t = i / 45, x = x0 + (x1 - x0) * t, y = (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * tepe + t * t * y1, yon = x1 < x0 ? -1 : 1;
    g.strokeStyle = `rgba(28,17,13,${0.75 - t * 0.4})`; g.lineWidth = 3.4 - t * 1.6; g.beginPath(); g.moveTo(x, y + 4); g.lineTo(x + yon * (9 + r() * 5), y - 3 + t * 5); g.stroke();
  }
  // yere bakan gözler: ağır kapaklar, altında koyu iris, ıslak küçük ışık
  for (const [x, y, en, yon] of [[418, 529, 33, -1], [552, 531, 42, 1]]) {
    g.fillStyle = 'rgba(196,170,146,.95)'; yolla(g, [[x - en, y - 1], [x, y + 13, x + en, y - 1], [x, y + 21, x - en, y - 1]]); g.fill();
    g.fillStyle = '#120c0a'; g.beginPath(); g.ellipse(x - 5, y + 8, en * 0.42, 8.5, 0, 0, PI * 2); g.fill();
    g.fillStyle = 'rgba(240,226,206,.85)'; g.beginPath(); g.arc(x - 11, y + 8, 2, 0, PI * 2); g.fill();
    g.strokeStyle = '#1a100d'; g.lineWidth = 5; g.beginPath(); g.moveTo(x - en - 2, y - 2); g.quadraticCurveTo(x, y + 11, x + en + 3, y - 3); g.stroke(); // kirpik çizgisi
    g.strokeStyle = 'rgba(26,16,13,.5)'; g.lineWidth = 1.5; for (let k = 0; k < 15; k++) { const t = k / 14, xx = x - en + t * en * 2, yy = y - 1 + Math.sin(t * PI) * 6; g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + (t - 0.5) * 9, yy + 4.5 + (yon > 0 ? t : 1 - t) * 2); g.stroke(); }
    g.strokeStyle = 'rgba(86,50,40,.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - en * 0.95, y - 16); g.quadraticCurveTo(x, y - 33, x + en, y - 14); g.stroke(); // kapak kıvrımı
    g.strokeStyle = 'rgba(120,78,62,.2)'; g.lineWidth = 5; g.beginPath(); g.moveTo(x - en * 0.8, y + 24); g.quadraticCurveTo(x, y + 35, x + en * 0.8, y + 22); g.stroke();
    leke(g, x - 4, y - 9, en * 0.7, 7, '244,222,196', 0.55);
  }
  // burun kanatları ve ağız çizgisi
  g.strokeStyle = 'rgba(84,42,32,.5)'; g.lineWidth = 4.5; g.beginPath(); g.moveTo(430, 628); g.quadraticCurveTo(440, 638, 453, 634); g.stroke();
  g.beginPath(); g.moveTo(474, 634); g.quadraticCurveTo(494, 636, 496, 614); g.stroke();
  g.strokeStyle = 'rgba(66,22,20,.9)'; g.lineWidth = 3.6; g.beginPath(); g.moveTo(412, 673); g.quadraticCurveTo(440, 672, 464, 677); g.quadraticCurveTo(496, 674, 522, 670); g.stroke();
  leke(g, 412, 674, 9, 7, '70,32,26', 0.6); leke(g, 523, 672, 11, 8, '70,32,26', 0.6);
  leke(g, 456, 694, 22, 6, '244,186,164', 0.5);
  // saçın alna düşen birkaç teli ve yakanın en üst tüyleri
  for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(52,32,23,${0.35 + r() * 0.4})`; g.lineWidth = 1.4 + r() * 1.4; const x = 398 + r() * 22; g.beginPath(); g.moveTo(470 + r() * 40, 352); g.quadraticCurveTo(x, 372, x - 26, 450 + r() * 60); g.stroke(); }
  kurk(g, r, 7000, 1);
  g.restore();
}
function dogal(g, w, h, r, gok, dag, cayir, aksam) {
  const s = g.createLinearGradient(0, 0, 0, h * 0.55); s.addColorStop(0, gok[0]); s.addColorStop(1, gok[1]); g.fillStyle = s; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) leke(g, r() * w, h * (0.06 + r() * 0.3), 60 + r() * 120, 14 + r() * 26, aksam ? '255,206,140' : '252,244,226', 0.5);
  for (let k = 0; k < 3; k++) { g.fillStyle = ton(dag, 34 - k * 26); g.beginPath(); g.moveTo(0, h * 0.6); for (let x = 0; x <= w; x += 12) g.lineTo(x, h * (0.4 + k * 0.055 + Math.sin(x * (0.007 + k * 0.004) + k * 2.1 + (aksam ? 2 : 0)) * 0.05 + Math.sin(x * 0.031 + k) * 0.012)); g.lineTo(w, h * 0.6); g.fill(); }
  const c = g.createLinearGradient(0, h * 0.54, 0, h); c.addColorStop(0, ton(cayir, 46)); c.addColorStop(1, ton(cayir, -48)); g.fillStyle = c; g.fillRect(0, h * 0.54, w, h);
  g.fillStyle = aksam ? '#f0c07c' : '#c4d0d2'; yolla(g, [[w * 0.56, h * 0.56], [w * 0.5, h * 0.62, w * 0.62, h * 0.7], [w * 0.7, h * 0.8, w * 0.38, h], [w * 0.62, h], [w * 0.84, h * 0.8, w * 0.7, h * 0.68], [w * 0.58, h * 0.6, w * 0.6, h * 0.56]]); g.fill();
  for (let i = 0; i < 260; i++) { const t = r(); g.strokeStyle = ton(cayir, (r() - 0.4) * 90 - t * 30); g.globalAlpha = 0.6; g.lineWidth = 2 + t * 3; const x = r() * w, y = h * (0.6 + t * 0.4); if (Math.abs(x - w * 0.62) < 40 + t * 40) continue; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 10, y - 6 - t * 18); g.stroke(); }
  g.globalAlpha = 1;
  for (const [x, y, k] of [[0.3, 0.6, 0.5], [0.78, 0.61, 0.6], [0.12, 0.72, 1.3], [0.22, 0.68, 0.9], [0.92, 0.74, 1.5]]) {
    const X = w * x, Y = h * y, R = 52 * k; g.fillStyle = '#3a2c1e'; g.fillRect(X - 4 * k, Y - R * 1.3, 8 * k, R * 1.4);
    for (let i = 0; i < 60; i++) { const a = r() * PI * 2, d = Math.sqrt(r()) * R; g.fillStyle = ton(aksam ? [150, 92, 38] : [84, 100, 48], -Math.sin(a) * 26 - Math.cos(a) * 16 + (r() - 0.5) * 34); g.beginPath(); g.ellipse(X + Math.cos(a) * d, Y - R * 1.9 + Math.sin(a) * d * 0.95, R * 0.2, R * 0.14, r() * 3, 0, PI * 2); g.fill(); }
    leke(g, X + R * 0.6, Y + 5 * k, R * 1.1, R * 0.16, '26,24,14', 0.7);
  }
}
function dal(g, x, y, l, a, en, r, renk, n) {
  const x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l; g.strokeStyle = renk; g.lineWidth = en; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke();
  if (n) for (let k = 0; k < 3; k++) dal(g, x + (x1 - x) * (0.6 + k * 0.2), y + (y1 - y) * (0.6 + k * 0.2), l * (0.5 + r() * 0.24), a + (r() - 0.5) * 1.7, en * 0.55, r, renk, n - 1);
}

// Bu dosya sahne.js tarafından arka plan işçisi olarak da açılır; istenen tabloyu boyayıp geri yollar.
if (typeof document === 'undefined') self.onmessage = ({ data: { kind, tohum, kucuk } }) => {
  let resim = null;
  try { resim = tabloCiz(kind, rng(tohum), kucuk).transferToImageBitmap(); } catch { /* sahne.js kendisi çizer */ }
  self.postMessage({ kind, resim }, resim ? [resim] : []);
};
