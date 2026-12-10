// Dönemde Gez: Three.js ile 360° sanal dönem sahnesi.
// Sahne verisi data.js içindeki her durağın `donemSahnesi` alanından gelir.
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let T, renderer, scene, camera, mesh, raf = 0;
let S = null; // açık sahnenin durumu

export async function openScene(stop, ctx) {
  T ??= await import(CDN);
  if (!renderer) setup();
  S = {
    stop, ctx, i: 0, lon: 0, lat: 0, fov: 75, fovAnim: 0, vx: 0, drag: null, pinch: null,
    motion: false, q: null, panos: new Map(), spots: [], busy: false
  };
  $('#period-title').textContent = stop.baslik;
  $('#period-hint').hidden = false;
  $('#period').showModal();
  resize();
  await showPoint(0, false);
  cancelAnimationFrame(raf);
  loop();
  $('#period-stage').focus();
}

// ---------- Kurulum ----------
function setup() {
  const canvas = $('#period-canvas');
  renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(75, 1, 1, 1100);
  const geo = new T.SphereGeometry(500, 64, 40);
  geo.scale(-1, 1, 1);
  mesh = new T.Mesh(geo, new T.MeshBasicMaterial());
  scene.add(mesh);

  const stage = $('#period-stage');
  new ResizeObserver(resize).observe(stage);
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', onUp);
  stage.addEventListener('wheel', (e) => { e.preventDefault(); S.fov = clamp(S.fov + e.deltaY * 0.04, 35, 85); }, { passive: false });
  stage.addEventListener('keydown', onKey);

  $('#period-spots').addEventListener('click', (e) => {
    const b = e.target.closest('.spot');
    if (!b) return;
    const sp = S.spots[+b.dataset.j];
    sp.kind === 'go' ? showPoint(sp.data.hedef, true) : openCard(sp, b);
  });
  $('#period-close').addEventListener('click', () => $('#period').close());
  $('#period').addEventListener('cancel', (e) => {
    if (!$('#period-card').hidden) { e.preventDefault(); closeCard(true); }
  });
  $('#period').addEventListener('close', () => {
    cancelAnimationFrame(raf);
    setMotion(false);
    if (document.fullscreenElement) document.exitFullscreen();
    S?.ctx?.onClose?.();
  });

  const full = $('#period-full');
  full.hidden = !document.fullscreenEnabled;
  full.addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : $('#period').requestFullscreen()));
  document.addEventListener('fullscreenchange', () => full.setAttribute('aria-pressed', !!document.fullscreenElement));

  const motion = $('#period-motion');
  motion.hidden = !('DeviceOrientationEvent' in window && matchMedia('(pointer: coarse)').matches);
  motion.addEventListener('click', () => setMotion(!S.motion));
}

function resize() {
  const stage = $('#period-stage');
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

// ---------- Bakış ----------
const dir = (yaw, pitch, r = 1) => new T.Vector3(
  Math.sin(rad(yaw)) * Math.cos(rad(pitch)) * r, Math.sin(rad(pitch)) * r, -Math.cos(rad(yaw)) * Math.cos(rad(pitch)) * r);

function loop() {
  raf = requestAnimationFrame(loop);
  if (S.motion && S.q) camera.quaternion.copy(S.q);
  else {
    if (!S.drag && Math.abs(S.vx) > 0.01) { S.lon += S.vx; S.vx *= 0.92; }
    S.lat = clamp(S.lat, -80, 80);
    camera.lookAt(dir(S.lon, S.lat));
  }
  camera.fov = S.fov + S.fovAnim;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  placeSpots();
}

function onDown(e) {
  if (e.target.closest('button, .period-card')) return;
  const stage = e.currentTarget;
  stage.setPointerCapture(e.pointerId);
  S.pointers ??= new Map();
  S.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (S.pointers.size === 2) {
    const [a, b] = [...S.pointers.values()];
    S.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: S.fov };
    S.drag = null;
  } else S.drag = { x: e.clientX, y: e.clientY };
  S.vx = 0;
  $('#period-hint').hidden = true;
}
function onMove(e) {
  if (!S?.pointers?.has(e.pointerId)) return;
  S.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (S.pinch && S.pointers.size === 2) {
    const [a, b] = [...S.pointers.values()];
    S.fov = clamp(S.pinch.fov * (S.pinch.d / Math.hypot(a.x - b.x, a.y - b.y)), 35, 85);
    return;
  }
  if (!S.drag || S.motion) return;
  const k = (S.fov / $('#period-stage').clientHeight) * 1.1;
  const dx = (e.clientX - S.drag.x) * k, dy = (e.clientY - S.drag.y) * k;
  S.lon -= dx; S.lat += dy; S.vx = -dx * 0.6;
  S.drag = { x: e.clientX, y: e.clientY };
}
function onUp(e) {
  S?.pointers?.delete(e.pointerId);
  if (!S?.pointers?.size) { S.drag = null; S.pinch = null; }
}
function onKey(e) {
  const step = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key];
  if (step) { e.preventDefault(); S.lon += step[0]; S.lat += step[1]; $('#period-hint').hidden = true; }
  if (e.key === '+' || e.key === '=') S.fov = clamp(S.fov - 5, 35, 85);
  if (e.key === '-') S.fov = clamp(S.fov + 5, 35, 85);
}

// Cihaz yönelimi: telefonun hareketiyle bakış (eski DeviceOrientationControls formülü).
let euler, q0, q1, zee, qTmp;
const onOrient = (e) => {
  if (e.alpha == null) return;
  const o = rad(screen.orientation?.angle || 0);
  euler.set(rad(e.beta), rad(e.alpha), -rad(e.gamma), 'YXZ');
  qTmp.setFromEuler(euler).multiply(q1).multiply(q0.setFromAxisAngle(zee, -o));
  S.q = qTmp;
};
async function setMotion(on) {
  if (!S) return;
  const btn = $('#period-motion');
  if (on) {
    try {
      if (typeof DeviceOrientationEvent.requestPermission === 'function' &&
          (await DeviceOrientationEvent.requestPermission()) !== 'granted') return;
    } catch { return; }
    euler ??= new T.Euler(); q0 ??= new T.Quaternion(); qTmp ??= new T.Quaternion();
    q1 ??= new T.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); zee ??= new T.Vector3(0, 0, 1);
    addEventListener('deviceorientation', onOrient);
  } else {
    removeEventListener('deviceorientation', onOrient);
    if (S.motion) { // bakış yönünü sürükleme moduna aktar
      const v = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      S.lon = deg(Math.atan2(v.x, -v.z)); S.lat = deg(Math.asin(clamp(v.y, -1, 1)));
    }
    S.q = null;
  }
  S.motion = on;
  btn.setAttribute('aria-pressed', on);
}

// ---------- Noktalar ----------
async function showPoint(i, animate) {
  if (S.busy) return;
  S.busy = true;
  const pts = S.stop.donemSahnesi.noktalar;
  const p = pts[i];
  const fade = $('#period-fade');
  const anim = animate && !reduceMotion;
  if (anim) await tween(420, (t) => { S.fovAnim = -24 * t; fade.style.opacity = t; });
  else if (animate) fade.style.opacity = 1;

  if (!S.panos.has(i)) S.panos.set(i, await panorama(p, `${S.stop.id}-${i}`));
  const pano = S.panos.get(i);
  const tex = new T.CanvasTexture(pano);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  mesh.material.map?.dispose();
  mesh.material.map = tex;
  mesh.material.needsUpdate = true;

  S.i = i;
  S.pano = pano;
  S.lon = p.bakis ?? 0; S.lat = 0; S.vx = 0;
  $('#period-sub').textContent = `${p.ad} · ${S.stop.zaman} · ${i + 1}/${pts.length}. bakış noktası`;
  closeCard(false);
  buildSpots(p);

  if (anim) await tween(520, (t) => { S.fovAnim = 18 * (1 - t); fade.style.opacity = 1 - t; });
  S.fovAnim = 0;
  fade.style.opacity = 0;
  S.busy = false;
}

const tween = (ms, fn) => new Promise((res) => {
  const t0 = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    fn(1 - Math.pow(1 - t, 3));
    t < 1 ? requestAnimationFrame(step) : res();
  };
  requestAnimationFrame(step);
});

function buildSpots(p) {
  S.spots = [
    ...(p.bilgiler || []).map((b) => ({ kind: 'info', yaw: b.yaw, pitch: b.pitch ?? 0, data: b, label: b.baslik })),
    ...(p.gecisler || []).map((g) => ({ kind: 'go', yaw: g.yaw, pitch: g.pitch ?? -22, data: g, label: g.etiket }))
  ];
  $('#period-spots').innerHTML = S.spots.map((s, j) => `
    <button type="button" class="spot spot-${s.kind}" data-j="${j}" aria-label="${s.kind === 'go' ? 'Geç' : 'Bilgi'}: ${esc(s.label)}">
      <span class="spot-mark"><svg class="icon" aria-hidden="true"><use href="#${s.kind === 'go' ? 'i-step' : 'i-info'}"/></svg></span>
      <span class="spot-label">${esc(s.label)}</span>
    </button>`).join('');
  S.spotEls = [...$('#period-spots').children];
}

const fwd = () => new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
function placeSpots() {
  const stage = $('#period-stage');
  const w = stage.clientWidth, h = stage.clientHeight, f = fwd();
  S.spots.forEach((s, j) => {
    const el = S.spotEls[j];
    const v = dir(s.yaw, s.pitch, 100);
    const front = v.clone().normalize().dot(f) > 0.15;
    v.project(camera);
    const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h;
    const show = front && x > -40 && x < w + 40 && y > -40 && y < h + 40;
    el.style.visibility = show ? 'visible' : 'hidden';
    if (show) el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  });
}

// ---------- Bilgi kartı ----------
function openCard(sp, btn) {
  const b = sp.data, s = S.stop, card = $('#period-card');
  const g = b.gorsel || {};
  const quote = s.alinti?.metin;
  card.innerHTML = `
    <button type="button" class="period-card-close" aria-label="Kartı kapat"><svg class="icon" aria-hidden="true"><use href="#i-close"/></svg></button>
    <figure class="period-card-fig">
      ${g.src ? `<img src="${esc(g.src)}" alt="${esc(g.aciklama || b.baslik)}">` : '<canvas width="640" height="380" aria-hidden="true"></canvas>'}
      <figcaption>${g.src
        ? `${esc(g.aciklama || '')}${g.kaynak ? ` <span>${g.sayfa ? `<a href="${esc(g.sayfa)}" target="_blank" rel="noopener noreferrer">${esc(g.kaynak)}</a>` : esc(g.kaynak)}</span>` : ''}`
        : 'Sahneden ayrıntı · temsilî canlandırma'}</figcaption>
    </figure>
    <h3 class="period-card-title" id="period-card-title" tabindex="-1">${esc(b.baslik)}</h3>
    <p class="period-card-meta">${esc(s.yer)} · ${esc(s.zaman)}</p>
    <p class="period-card-text">${esc(b.aciklama)}</p>
    ${quote ? `<blockquote class="period-card-quote"><p>${esc(quote)}</p><footer>— ${esc(S.ctx.yazar)}, <cite>${esc(S.ctx.kitap)}</cite>${s.alinti.kaynak ? ` · ${esc(s.alinti.kaynak)}` : ''}</footer></blockquote>` : ''}`;
  if (!g.src) cropInto(card.querySelector('canvas'), sp.yaw, sp.pitch);
  card.hidden = false;
  $('#period-hint').hidden = true;
  card.querySelector('.period-card-close').addEventListener('click', () => closeCard(true));
  S.cardFrom = btn;
  $('#period-card-title').focus();
}
function closeCard(restoreFocus) {
  const card = $('#period-card');
  if (card.hidden) return;
  card.hidden = true;
  if (restoreFocus) (S.cardFrom?.isConnected ? S.cardFrom : $('#period-stage')).focus();
}
function cropInto(cv, yaw, pitch) {
  const W = S.pano.width, H = S.pano.height, c = cv.getContext('2d');
  const sw = (54 / 360) * W, sh = sw * (cv.height / cv.width);
  const sx = ((((yaw / 360 - 0.25) % 1) + 1) % 1) * W - sw / 2;
  const sy = clamp((0.5 - pitch / 180) * H - sh / 2, 0, H - sh);
  for (const o of [-W, 0, W]) c.drawImage(S.pano, sx + o, sy, sw, sh, 0, 0, cv.width, cv.height);
}

// ---------- Panorama ----------
async function panorama(p, seed) {
  const W = innerWidth < 760 ? 2048 : 4096, H = W / 2;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  paint(ctx, W, H, p, seed);
  if (p.pano?.src) {
    try { overlayPhoto(ctx, W, H, await loadImage(p.pano.src), p.pano); }
    catch { /* görsel yüklenemezse çizim panorama kalır */ }
  }
  return cv;
}
const loadImage = (src) => new Promise((res, rej) => {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => res(img);
  img.onerror = rej;
  img.src = src;
});
// Arşiv fotoğrafını panoramanın içine, kenarları yumuşatılmış sepya bir pano olarak yerleştirir.
function overlayPhoto(ctx, W, H, img, o) {
  const span = o.genislik || 110, D = W / 360;
  const w = span * D, h = Math.min(w * (img.height / img.width), H * 0.62);
  const off = document.createElement('canvas');
  off.width = w; off.height = h;
  const c = off.getContext('2d');
  c.filter = 'sepia(0.75) contrast(0.95) brightness(1.02)';
  c.drawImage(img, 0, 0, w, h);
  c.filter = 'none';
  c.globalCompositeOperation = 'destination-in';
  const fx = c.createLinearGradient(0, 0, w, 0);
  fx.addColorStop(0, 'rgba(0,0,0,0)'); fx.addColorStop(0.12, '#000'); fx.addColorStop(0.88, '#000'); fx.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = fx; c.fillRect(0, 0, w, h);
  const fy = c.createLinearGradient(0, 0, 0, h);
  fy.addColorStop(0, 'rgba(0,0,0,0)'); fy.addColorStop(0.1, '#000'); fy.addColorStop(0.9, '#000'); fy.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = fy; c.fillRect(0, 0, w, h);
  const x = ((((( o.yaw || 0) / 360 - 0.25) % 1) + 1) % 1) * W - w / 2;
  const y = H / 2 - h * 0.62;
  for (const off2 of [-W, 0, W]) ctx.drawImage(off, x + off2, y);
}

// Prosedürel gravür panorama: sepya zemin, mürekkep çizgi ve tarama.
function paint(ctx, W, H, p, seed) {
  let a = [...seed].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261) >>> 0;
  const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const D = W / 360, k = W / 4096;
  const X = (yaw) => ((((yaw / 360 - 0.25) % 1) + 1) % 1) * W;
  const Y = (pitch) => (0.5 - pitch / 180) * H;
  const at = (yaw, fn) => { for (const o of [-W, 0, W]) { ctx.save(); ctx.translate(X(yaw) + o, 0); fn(); ctx.restore(); } };
  const night = !!p.gece;
  const C = night
    ? { sky0: '#140f0b', sky1: '#33261b', g0: '#2a2019', g1: '#120d09', ink: '#090705', fill: '#2a2119', fill2: '#211a14', win: '#e9c27a', winOff: '#1a140f', hatch: 'rgba(0,0,0,.35)' }
    : { sky0: '#c9b48d', sky1: '#efe4cb', g0: '#cfb990', g1: '#957c58', ink: '#2b241b', fill: '#d2bf98', fill2: '#bba57e', win: '#4a3e2f', winOff: '#4a3e2f', hatch: 'rgba(43,36,27,.22)' };

  const hatch = (x, y, w, h, step = 7, col = C.hatch, ang = 1) => {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.strokeStyle = col; ctx.lineWidth = 1.2 * k; ctx.beginPath();
    for (let i = -h; i < w + h; i += step * k) { ctx.moveTo(x + i, y); ctx.lineTo(x + i - h * ang, y + h); }
    ctx.stroke(); ctx.restore();
  };
  const ink = (wd = 2) => { ctx.strokeStyle = C.ink; ctx.lineWidth = wd * k; };

  const outdoor = () => {
    let gr = ctx.createLinearGradient(0, 0, 0, Y(0));
    gr.addColorStop(0, C.sky0); gr.addColorStop(1, C.sky1);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Y(0));
    gr = ctx.createLinearGradient(0, Y(0), 0, H);
    gr.addColorStop(0, C.g0); gr.addColorStop(1, C.g1);
    ctx.fillStyle = gr; ctx.fillRect(0, Y(0), W, H - Y(0));
    // zeminde ufka doğru sıklaşan kısa gravür çizgileri (çim, toprak, kaldırım izi)
    ctx.strokeStyle = night ? 'rgba(0,0,0,.35)' : 'rgba(43,36,27,.16)'; ctx.lineWidth = 1.3 * k;
    ctx.beginPath();
    for (let i = 0; i < 1400; i++) {
      const t = Math.pow(r(), 1.7), y = Y(-1) + (H * 0.42) * t, x = r() * W, l = (6 + t * 46) * k;
      ctx.moveTo(x, y); ctx.lineTo(x + l, y + (r() - 0.5) * 2 * k);
    }
    ctx.stroke();
    if (!night) { // ince bulut çizgileri
      ctx.strokeStyle = 'rgba(43,36,27,.12)'; ctx.lineWidth = 1.5 * k;
      for (let i = 0; i < 26; i++) {
        const y = Y(14 + r() * 40), x = r() * W, l = (40 + r() * 140) * k;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x + l * 0.3, y - 6 * k, x + l * 0.7, y + 4 * k, x + l, y); ctx.stroke();
      }
    } else { // yıldızsız, sisli gece
      for (let i = 0; i < 6; i++) { const g = ctx.createRadialGradient(r() * W, Y(8), 0, r() * W, Y(8), 260 * k); g.addColorStop(0, 'rgba(233,194,122,.08)'); g.addColorStop(1, 'rgba(233,194,122,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, Y(-5)); }
    }
  };
  const hills = (base, amp, col, seedOff) => {
    ctx.beginPath(); ctx.moveTo(0, Y(-0.5));
    const ph = [r() * 6, r() * 6, r() * 6];
    for (let x = 0; x <= W; x += 8 * k) {
      const t = (x / W) * Math.PI * 2;
      const y = Y(base + amp * (0.55 * Math.sin(t * 2 + ph[0]) + 0.3 * Math.sin(t * 5 + ph[1]) + 0.15 * Math.sin(t * 11 + ph[2] + seedOff)));
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, Y(-0.5)); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
    ink(1.6); ctx.stroke();
  };
  const building = (yaw, wDeg, hDeg, o = {}) => at(yaw, () => {
    const bw = wDeg * D, bh = hDeg * D, base = Y(o.base ?? -1.5), x = -bw / 2, y = base - bh;
    ctx.fillStyle = o.fill || C.fill; ctx.fillRect(x, y, bw, bh);
    hatch(x, y, bw, bh, o.dense ? 5 : 9);
    const fl = o.floors || 3, cols = Math.max(2, Math.round(bw / ((o.bay || 34) * k)));
    const fh = bh / (fl + 0.4), ww = (bw / cols) * 0.42, wh = fh * 0.52;
    for (let f = 0; f < fl; f++) for (let c = 0; c < cols; c++) {
      const wx = x + (c + 0.5) * (bw / cols) - ww / 2, wy = y + fh * 0.35 + f * fh + (fh - wh) * 0.3;
      ctx.fillStyle = night ? (r() < 0.45 ? C.win : C.winOff) : C.win;
      ctx.fillRect(wx, wy, ww, wh);
      if (night && ctx.fillStyle === C.win) { const g = ctx.createRadialGradient(wx + ww / 2, wy + wh / 2, 0, wx + ww / 2, wy + wh / 2, ww * 2); g.addColorStop(0, 'rgba(233,194,122,.25)'); g.addColorStop(1, 'rgba(233,194,122,0)'); ctx.fillStyle = g; ctx.fillRect(wx - ww * 2, wy - ww * 2, ww * 5, wh + ww * 4); }
    }
    ink(2.2); ctx.strokeRect(x, y, bw, bh);
    ctx.fillStyle = C.ink; ctx.fillRect(x - 3 * k, y, bw + 6 * k, 4 * k); // korniş
    if (o.roof === 'pitched') { ctx.beginPath(); ctx.moveTo(x - 6 * k, y); ctx.lineTo(0, y - bh * 0.32); ctx.lineTo(x + bw + 6 * k, y); ctx.closePath(); ctx.fillStyle = o.roofFill || C.fill2; ctx.fill(); ink(2); ctx.stroke(); hatch(x, y - bh * 0.32, bw, bh * 0.32, 5); }
    if (o.roof === 'dome') { ctx.beginPath(); ctx.arc(0, y, bw * 0.28, Math.PI, 0); ctx.fillStyle = C.fill2; ctx.fill(); ink(2); ctx.stroke(); }
  });
  const tree = (yaw, pitchBase, size, olive) => at(yaw, () => {
    const R = size * D / 2, by = Y(pitchBase);
    ctx.fillStyle = C.ink; ctx.fillRect(-R * 0.08, by - R * 0.9, R * 0.16, R * 0.9);
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) { const t = (i / 24) * Math.PI * 2, rr = R * (0.85 + r() * 0.25); ctx.lineTo(Math.cos(t) * rr, by - R * 1.5 + Math.sin(t) * rr * 0.85); }
    ctx.closePath(); ctx.fillStyle = olive ? (night ? '#2c2a20' : '#a49a74') : (night ? '#231c15' : '#9d8b64'); ctx.fill();
    ink(1.6); ctx.stroke();
    ctx.save(); ctx.clip(); hatch(-R, by - R * 2.5, R * 2, R * 2, 4, 'rgba(43,36,27,.3)', -1); ctx.restore();
  });
  const minaret = (yaw, h) => at(yaw, () => {
    const w = 1.1 * D, base = Y(-1), top = base - h * D;
    ctx.fillStyle = C.fill; ctx.fillRect(-w / 2, top, w, base - top); ink(1.8); ctx.strokeRect(-w / 2, top, w, base - top);
    ctx.fillStyle = C.ink; ctx.fillRect(-w * 0.9, top + (base - top) * 0.28, w * 1.8, 3 * k);
    ctx.beginPath(); ctx.moveTo(-w / 2, top); ctx.lineTo(0, top - 3.2 * D); ctx.lineTo(w / 2, top); ctx.closePath(); ctx.fillStyle = C.fill2; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(4.5 * D, base - 3.5 * D, 3.4 * D, Math.PI, 0); ctx.fillStyle = C.fill2; ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.fill; ctx.fillRect(1 * D, base - 3.5 * D, 7 * D, 3.5 * D); ctx.strokeRect(1 * D, base - 3.5 * D, 7 * D, 3.5 * D);
  });
  const road = (vy, spread) => {
    for (const v of [vy, vy + 180]) at(v, () => {
      ctx.beginPath(); ctx.moveTo(-0.6 * D, Y(0)); ctx.lineTo(0.6 * D, Y(0)); ctx.lineTo(spread * D, H); ctx.lineTo(-spread * D, H); ctx.closePath();
      ctx.fillStyle = night ? 'rgba(0,0,0,.25)' : 'rgba(255,248,232,.28)'; ctx.fill(); ink(1.4); ctx.stroke();
      ctx.setLineDash([10 * k, 14 * k]); ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(0, H); ctx.stroke(); ctx.setLineDash([]);
    });
  };
  const lamp = (yaw, h) => at(yaw, () => {
    const base = Y(-6), top = base - h * D;
    ink(2); ctx.beginPath(); ctx.moveTo(0, base); ctx.lineTo(0, top); ctx.stroke();
    ctx.fillStyle = night ? C.win : C.ink; ctx.fillRect(-0.5 * D, top - 1 * D, 1 * D, 1.2 * D);
    if (night) { const g = ctx.createRadialGradient(0, top, 0, 0, top, 5 * D); g.addColorStop(0, 'rgba(233,194,122,.35)'); g.addColorStop(1, 'rgba(233,194,122,0)'); ctx.fillStyle = g; ctx.fillRect(-5 * D, top - 5 * D, 10 * D, 10 * D); }
  });
  const interior = (wall, ceil, floor) => {
    ctx.fillStyle = ceil; ctx.fillRect(0, 0, W, Y(28));
    ctx.fillStyle = wall; ctx.fillRect(0, Y(28), W, Y(-14) - Y(28));
    const gr = ctx.createLinearGradient(0, Y(-14), 0, H); gr.addColorStop(0, floor); gr.addColorStop(1, C.g1);
    ctx.fillStyle = gr; ctx.fillRect(0, Y(-14), W, H - Y(-14));
    ink(2.4); ctx.beginPath(); ctx.moveTo(0, Y(28)); ctx.lineTo(W, Y(28)); ctx.moveTo(0, Y(-14)); ctx.lineTo(W, Y(-14)); ctx.stroke();
    ctx.strokeStyle = 'rgba(43,36,27,.25)'; ctx.lineWidth = 1.2 * k;
    for (let i = 1; i < 14; i++) { const y = Y(-14) + (H - Y(-14)) * Math.pow(i / 14, 1.6); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    for (let yw = -180; yw < 180; yw += 30) at(yw, () => { ctx.fillStyle = 'rgba(43,36,27,.18)'; ctx.fillRect(-1.2 * D, Y(28), 2.4 * D, Y(-14) - Y(28)); });
    for (let yw = -150; yw < 180; yw += 60) at(yw, () => {
      const y = Y(34); ink(1.4); ctx.beginPath(); ctx.moveTo(0, Y(60)); ctx.lineTo(0, y); ctx.stroke();
      const g = ctx.createRadialGradient(0, y, 0, 0, y, 7 * D); g.addColorStop(0, 'rgba(255,226,160,.55)'); g.addColorStop(1, 'rgba(255,226,160,0)');
      ctx.fillStyle = g; ctx.fillRect(-7 * D, y - 7 * D, 14 * D, 14 * D);
      ctx.fillStyle = '#f2d9a0'; ctx.beginPath(); ctx.arc(0, y, 0.9 * D, 0, Math.PI * 2); ctx.fill();
    });
  };
  const frame = (yaw, pitch, wDeg, hDeg, kind) => at(yaw, () => {
    const w = wDeg * D, h = hDeg * D, x = -w / 2, y = Y(pitch) - h / 2, b = Math.max(6 * k, w * 0.06);
    ctx.fillStyle = '#7d6038'; ctx.fillRect(x - b, y - b, w + 2 * b, h + 2 * b);
    ink(2); ctx.strokeRect(x - b, y - b, w + 2 * b, h + 2 * b); ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = kind === 'portre' ? '#3b3026' : '#d8c6a0'; ctx.fillRect(x, y, w, h);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    if (kind === 'portre') { // kürk mantolu kadın: soluk yüz, koyu manto, kürk yaka
      ctx.fillStyle = '#5a4a3a'; ctx.beginPath(); ctx.ellipse(0, y + h * 0.95, w * 0.48, h * 0.42, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8a7660'; ctx.beginPath(); ctx.ellipse(0, y + h * 0.62, w * 0.3, h * 0.09, 0, 0, Math.PI * 2); ctx.fill();
      hatch(x, y + h * 0.5, w, h * 0.2, 3, 'rgba(30,22,16,.45)', 0.4);
      ctx.fillStyle = '#e6d6b8'; ctx.beginPath(); ctx.ellipse(0, y + h * 0.4, w * 0.16, h * 0.15, 0, 0, Math.PI * 2); ctx.fill(); ink(1.4); ctx.stroke();
      ctx.fillStyle = '#2a2018'; ctx.beginPath(); ctx.ellipse(0, y + h * 0.3, w * 0.19, h * 0.1, 0, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(43,36,27,.7)'; ctx.lineWidth = 1.4 * k; ctx.beginPath();
      ctx.moveTo(-w * 0.07, y + h * 0.4); ctx.lineTo(-w * 0.03, y + h * 0.4); ctx.moveTo(w * 0.03, y + h * 0.4); ctx.lineTo(w * 0.07, y + h * 0.4); ctx.stroke();
    } else if (kind === 'manzara') {
      ctx.fillStyle = '#b8a47e'; ctx.fillRect(x, y + h * 0.6, w, h * 0.4); ink(1.4);
      ctx.beginPath(); ctx.moveTo(x, y + h * 0.6); ctx.quadraticCurveTo(x + w * 0.3, y + h * 0.35, x + w * 0.55, y + h * 0.55); ctx.quadraticCurveTo(x + w * 0.8, y + h * 0.4, x + w, y + h * 0.58); ctx.stroke();
    } else { // dışavurumcu kompozisyon
      ctx.fillStyle = '#9e3b24'; ctx.beginPath(); ctx.moveTo(x + w * 0.1, y + h * 0.9); ctx.lineTo(x + w * 0.45, y + h * 0.15); ctx.lineTo(x + w * 0.7, y + h * 0.85); ctx.fill();
      ctx.fillStyle = '#3b3026'; ctx.fillRect(x + w * 0.55, y + h * 0.2, w * 0.3, h * 0.35);
      hatch(x, y, w, h, 6, 'rgba(43,36,27,.25)');
    }
    ctx.restore();
  });
  const grain = () => {
    const n = Math.round((W * H) / 260);
    for (let i = 0; i < n; i++) { ctx.fillStyle = r() < 0.5 ? 'rgba(43,36,27,.06)' : 'rgba(255,248,232,.06)'; ctx.fillRect(r() * W, r() * H, 1.4 * k, 1.4 * k); }
    let g = ctx.createLinearGradient(0, 0, 0, H * 0.18); g.addColorStop(0, 'rgba(30,22,16,.35)'); g.addColorStop(1, 'rgba(30,22,16,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H * 0.18);
    g = ctx.createLinearGradient(0, H * 0.82, 0, H); g.addColorStop(0, 'rgba(30,22,16,0)'); g.addColorStop(1, 'rgba(30,22,16,.45)'); ctx.fillStyle = g; ctx.fillRect(0, H * 0.82, W, H * 0.18);
  };
  const ring = (n, from, to, fn) => { for (let i = 0; i < n; i++) fn(from + ((to - from) * (i + r() * 0.6)) / n); };

  switch (p.tur) {
    case 'ulus': { // 1930'lar Ankara: kale, minare, alçak yeni binalar, fidanlar
      outdoor();
      hills(4, 3, night ? '#2a2019' : '#c6b18a', 0);
      at(-120, () => { ink(2); ctx.fillStyle = C.fill2; const y = Y(7.5); ctx.fillRect(-14 * D, y, 28 * D, Y(3) - y); ctx.strokeRect(-14 * D, y, 28 * D, Y(3) - y); for (let i = -14; i < 14; i += 2.4) ctx.fillRect(i * D, y - 1.2 * D, 1.2 * D, 1.2 * D); });
      minaret(140, 15);
      road(0, p.yakin ? 70 : 40);
      const near = p.yakin ? 1.5 : 1;
      ring(6, 20, 110, (yw) => building(yw, (9 + r() * 7) * near, (7 + r() * 6) * near, { floors: 2 + Math.round(r()), roof: r() < 0.4 ? 'pitched' : null }));
      ring(6, -110, -20, (yw) => building(yw, (9 + r() * 7) * near, (7 + r() * 6) * near, { floors: 2 + Math.round(r()), roof: r() < 0.4 ? 'pitched' : null }));
      ring(5, 200, 320, (yw) => building(yw, 8 + r() * 6, 5 + r() * 4, { floors: 2, roof: 'pitched' }));
      for (let yw = -60; yw <= 60; yw += 15) if (Math.abs(yw) > 8) tree(yw, -5, 3.5, false);
      break;
    }
    case 'kasaba': { // Havran: dağlar, zeytinlik, kiremitli evler
      outdoor();
      hills(14, 6, night ? '#2a2019' : '#bfae8c', 1);
      hills(6, 3, night ? '#231b14' : '#c9b48c', 2);
      if (!p.zeytin) {
        ring(9, -35, 35, (yw) => building(yw, 5 + r() * 4, 3.5 + r() * 2.5, { floors: 2, roof: 'pitched', roofFill: '#a9805c', bay: 22 }));
        minaret(8, 11);
        ring(14, 60, 300, (yw) => tree(yw, -2 - r() * 4, 2.5 + r() * 2.5, true));
      } else {
        for (let row = 0; row < 3; row++) ring(22, -180, 180, (yw) => tree(yw, -3 - row * 7, 3 + row * 2.2, true));
      }
      break;
    }
    case 'park': { // Tiergarten: ağaçlı yol, uzakta sütun
      outdoor();
      road(0, 34);
      at(0, () => { const base = Y(0.2), top = base - 16 * D; ctx.fillStyle = C.fill2; ctx.fillRect(-0.6 * D, top, 1.2 * D, base - top); ink(1.8); ctx.strokeRect(-0.6 * D, top, 1.2 * D, base - top); ctx.fillRect(-1.6 * D, base - 2 * D, 3.2 * D, 2 * D); ctx.beginPath(); ctx.arc(0, top - 0.8 * D, 0.8 * D, 0, Math.PI * 2); ctx.fillStyle = C.ink; ctx.fill(); });
      ring(26, -175, 175, (yw) => { if (Math.abs(yw) > 10 && Math.abs(Math.abs(yw) - 180) > 10) tree(yw, -1 - r() * 3, 6 + r() * 6, false); });
      for (const s of [-1, 1]) for (let i = 1; i < 6; i++) tree(s * (8 + i * i * 2.2), -2 - i * 2.5, 4 + i * 2.5, false);
      lamp(-24, 9); lamp(24, 9);
      break;
    }
    case 'cadde': { // Berlin caddesi: iki yanda yüksek cepheler
      outdoor();
      road(0, 40);
      for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
        const yw = s * (14 + i * 9), h = 10 + i * 3.6;
        building(yw, 9.2, h, { floors: 5, dense: night, fill: i % 2 ? C.fill : C.fill2, bay: 26 });
        building(s * 180 - s * (14 + i * 9), 9.2, h, { floors: 5, dense: night, fill: i % 2 ? C.fill2 : C.fill, bay: 26 });
      }
      lamp(-12, 8); lamp(12, 8); lamp(168, 8); lamp(-168, 8);
      break;
    }
    case 'galeri': { // sergi salonu
      interior(night ? '#3a2f25' : '#e2d3b4', night ? '#211a14' : '#b9a684', night ? '#3b2d21' : '#a98e66');
      if (p.yakin) {
        frame(0, 4, 26, 34, 'portre');
        frame(-55, 5, 16, 12, 'manzara'); frame(55, 5, 14, 18, 'soyut');
        frame(180, 5, 20, 14, 'manzara');
      } else {
        frame(0, 4, 13, 17, 'portre');
        [-40, 40, -80, 80, 130, -130, 180].forEach((yw, i) => frame(yw, 5, 10 + (i % 3) * 3, 9 + ((i + 1) % 3) * 3, i % 2 ? 'soyut' : 'manzara'));
        at(-90, () => { ctx.fillStyle = '#5a4634'; ctx.fillRect(-9 * D, Y(-14) + 4 * D, 18 * D, 3 * D); ink(2); ctx.strokeRect(-9 * D, Y(-14) + 4 * D, 18 * D, 3 * D); });
      }
      break;
    }
    case 'kabare': { // Atlantik: sahne, perdeler, masalar
      interior('#4a3427', '#24180f', '#3a2a1e');
      at(0, () => {
        const top = Y(24), bot = Y(-10);
        ctx.fillStyle = '#2b1d14'; ctx.fillRect(-26 * D, top, 52 * D, bot - top);
        const g = ctx.createRadialGradient(0, Y(2), 0, 0, Y(2), 22 * D); g.addColorStop(0, 'rgba(255,214,150,.55)'); g.addColorStop(1, 'rgba(255,214,150,0)');
        ctx.fillStyle = g; ctx.fillRect(-26 * D, top, 52 * D, bot - top);
        for (const s of [-1, 1]) {
          ctx.fillStyle = '#6b2a1c'; ctx.fillRect(s > 0 ? 14 * D : -26 * D, top, 12 * D, bot - top);
          ctx.strokeStyle = 'rgba(20,10,6,.55)'; ctx.lineWidth = 2 * k;
          for (let i = 0; i < 7; i++) { const x0 = (s > 0 ? 14 : -26) * D + i * 1.7 * D; ctx.beginPath(); ctx.moveTo(x0, top); ctx.quadraticCurveTo(x0 + s * 0.8 * D, (top + bot) / 2, x0, bot); ctx.stroke(); }
        }
        ctx.fillStyle = '#6b2a1c'; ctx.fillRect(-26 * D, top, 52 * D, 4 * D);
        ctx.fillStyle = '#1a120c'; ctx.fillRect(-28 * D, bot, 56 * D, 3 * D);
        for (let i = -12; i <= 12; i += 3) { ctx.fillStyle = '#f2d39a'; ctx.beginPath(); ctx.arc(i * D, bot, 0.5 * D, 0, Math.PI * 2); ctx.fill(); }
      });
      ring(11, 40, 320, (yw) => at(yw, () => {
        const y = Y(-20 - r() * 12), rw = 4 * D;
        ctx.fillStyle = '#e8dcc4'; ctx.beginPath(); ctx.ellipse(0, y, rw, rw * 0.35, 0, 0, Math.PI * 2); ctx.fill(); ink(1.6); ctx.stroke();
        ctx.fillStyle = '#1a120c'; ctx.fillRect(-0.3 * D, y, 0.6 * D, 5 * D);
        const g = ctx.createRadialGradient(0, y - 1.5 * D, 0, 0, y - 1.5 * D, 4 * D); g.addColorStop(0, 'rgba(255,214,150,.6)'); g.addColorStop(1, 'rgba(255,214,150,0)');
        ctx.fillStyle = g; ctx.fillRect(-4 * D, y - 5.5 * D, 8 * D, 8 * D);
      }));
      break;
    }
    case 'gar': { // Ankara Garı: yatay hatlı cephe ya da peron
      outdoor();
      if (!p.peron) {
        ctx.fillStyle = night ? C.g0 : '#d9c7a2'; ctx.fillRect(0, Y(-2), W, H);
        building(-48, 54, 10, { floors: 2, bay: 18 }); building(48, 54, 10, { floors: 2, bay: 18 });
        at(0, () => {
          const w = 30 * D, h = 22 * D, base = Y(-1.5), x = -w / 2, y = base - h;
          ctx.fillStyle = C.fill; ctx.fillRect(x, y, w, h); hatch(x, y, w, h, 9);
          ink(2.2); ctx.strokeRect(x, y, w, h);
          for (let i = 1; i < 8; i++) { ctx.beginPath(); ctx.moveTo(x + (w * i) / 8, y + h * 0.28); ctx.lineTo(x + (w * i) / 8, base - h * 0.08); ctx.stroke(); }
          ctx.fillStyle = C.win; ctx.fillRect(x + w * 0.06, y + h * 0.3, w * 0.88, h * 0.55);
          for (let i = 1; i < 8; i++) { ctx.fillStyle = C.fill; ctx.fillRect(x + (w * i) / 8 - 1.5 * k, y + h * 0.3, 3 * k, h * 0.55); }
          ctx.fillStyle = C.fill2; ctx.fillRect(x - 2 * D, y - 2 * D, w + 4 * D, 2 * D); ctx.strokeRect(x - 2 * D, y - 2 * D, w + 4 * D, 2 * D);
          ctx.beginPath(); ctx.arc(0, y + h * 0.15, 2 * D, 0, Math.PI * 2); ctx.fillStyle = '#efe4cb'; ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, y + h * 0.15); ctx.lineTo(0, y + h * 0.15 - 1.4 * D); ctx.moveTo(0, y + h * 0.15); ctx.lineTo(1 * D, y + h * 0.15); ctx.stroke();
        });
        ring(8, 120, 240, (yw) => tree(yw, -2, 4 + r() * 3, false));
      } else {
        // raylar ve peron saçağı
        for (const off of [-9, -4, 4, 9]) at(0, () => { ink(2); ctx.beginPath(); ctx.moveTo(off * 0.06 * D, Y(0)); ctx.lineTo(off * 7 * D, H); ctx.stroke(); });
        at(0, () => { ctx.strokeStyle = 'rgba(43,36,27,.35)'; ctx.lineWidth = 2 * k; for (let i = 1; i < 18; i++) { const t = Math.pow(i / 18, 1.8), y = Y(0) + (H - Y(0)) * t, s = 0.6 + t * 60; ctx.beginPath(); ctx.moveTo(-s * D, y); ctx.lineTo(s * D, y); ctx.stroke(); } });
        ctx.fillStyle = C.fill2; ctx.fillRect(0, Y(30), W, Y(24) - Y(30)); ink(2);
        ctx.beginPath(); ctx.moveTo(0, Y(24)); ctx.lineTo(W, Y(24)); ctx.stroke(); hatch(0, Y(30), W, Y(24) - Y(30), 6);
        for (let yw = -170; yw < 180; yw += 20) if (Math.abs(yw) > 14) at(yw, () => { ctx.fillStyle = C.ink; ctx.fillRect(-0.35 * D, Y(24), 0.7 * D, Y(-12) - Y(24)); });
        at(70, () => { const y = Y(6), w = 60 * D, h = 9 * D; ctx.fillStyle = C.fill2; ctx.fillRect(-w / 2, y, w, h); ink(2); ctx.strokeRect(-w / 2, y, w, h); for (let i = 0; i < 14; i++) { ctx.fillStyle = C.win; ctx.fillRect(-w / 2 + (i + 0.3) * (w / 14), y + h * 0.2, (w / 14) * 0.5, h * 0.35); } });
        lamp(110, 10); lamp(-110, 10);
      }
      break;
    }
    default: outdoor();
  }
  grain();
}
