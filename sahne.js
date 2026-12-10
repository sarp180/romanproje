// Dönemde Gez: Three.js ile içinde yürünebilen 3B dönem sahnesi.
// Sahne verisi data.js içindeki her durağın `donemSahnesi` alanından gelir;
// her bakış noktasının `tur` alanı aşağıdaki BUILD tablosundan bir mekân kurar.
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const PI = Math.PI;
const EYE = 1.65;

let T, renderer, scene, camera, sky, clock, raf = 0, maxAniso = 4;
let BOX, CYL, CYL6, SPH, HEMI, CONE, ARCH, CROWNS, UP;
let S = null; // açık sahnenin durumu
let G = null; // kurulmakta olan dünya
const WORLDS = new Map();

export async function openScene(stop, ctx) {
  T ??= await import(CDN);
  if (!renderer) setup();
  S = {
    stop, ctx, i: -1, pos: new T.Vector3(), yaw: 0, pitch: 0, fov: 70, fovAnim: 0, vyaw: 0,
    drag: null, pinch: null, pointers: new Map(), keys: new Set(), hold: new Set(),
    motion: false, q: null, spots: [], near: new Set(), cardAuto: null, busy: false, world: null
  };
  $('#period-title').textContent = stop.baslik;
  $('#period-hint').hidden = false;
  $('#period').showModal();
  resize();
  await showPoint(0, false);
  cancelAnimationFrame(raf);
  clock.getDelta();
  loop();
  $('#period-stage').focus();
}

// ---------- Kurulum ----------
function setup() {
  const canvas = $('#period-canvas');
  const small = innerWidth < 760;
  renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // sahne durağan: gölgeler dünya değişince bir kez çizilir
  renderer.toneMapping = T.ACESFilmicToneMapping;
  maxAniso = renderer.capabilities.getMaxAnisotropy();
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(70, 1, 0.1, 1600);
  clock = new T.Clock();
  UP = new T.Vector3(0, 1, 0);

  BOX = new T.BoxGeometry(1, 1, 1);
  CYL = new T.CylinderGeometry(0.5, 0.5, 1, 16);
  CYL6 = new T.CylinderGeometry(0.5, 0.5, 1, 6);
  SPH = new T.SphereGeometry(0.5, 20, 14);
  HEMI = new T.SphereGeometry(0.5, 28, 12, 0, PI * 2, 0, PI / 2);
  CONE = new T.ConeGeometry(0.5, 1, 16);
  ARCH = new T.CylinderGeometry(0.5, 0.5, 1, 18, 1, false, PI / 2, PI).rotateX(PI / 2);
  CROWNS = [1, 2, 3].map(blob);

  sky = new T.Mesh(new T.SphereGeometry(1200, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new T.Color() }, hor: { value: new T.Color() }, bot: { value: new T.Color() }, sun: { value: new T.Vector3(0, 1, 0) }, sunCol: { value: new T.Color() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top, hor, bot, sun, sunCol; varying vec3 vP;
      void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(hor, top, pow(h, 0.55)) : mix(hor, bot, pow(-h, 0.35));
        float s = max(dot(vP, normalize(sun)), 0.0); c += sunCol * (pow(s, 900.0) * 2.0 + pow(s, 12.0) * 0.18);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder = -1;
  scene.add(sky);

  const stage = $('#period-stage');
  new ResizeObserver(resize).observe(stage);
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', onUp);
  stage.addEventListener('wheel', (e) => { e.preventDefault(); S.fov = clamp(S.fov + e.deltaY * 0.04, 35, 85); }, { passive: false });

  const dlg = $('#period');
  dlg.addEventListener('keydown', onKey);
  dlg.addEventListener('keyup', (e) => S?.keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => { S?.keys.clear(); S?.hold.clear(); });

  for (const b of document.querySelectorAll('#period-move [data-mv]')) {
    const mv = b.dataset.mv;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); S.hold.add(mv); $('#period-hint').hidden = true; });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => S.hold.delete(mv));
    b.addEventListener('click', (e) => { if (e.detail === 0) nudge(mv); }); // klavyeyle basıldığında tek adım
  }

  $('#period-spots').addEventListener('click', (e) => {
    const b = e.target.closest('.spot');
    if (!b) return;
    const sp = S.spots[+b.dataset.j];
    sp.kind === 'go' ? showPoint(sp.data.hedef, true) : openCard(sp, b, false);
  });
  $('#period-close').addEventListener('click', () => dlg.close());
  dlg.addEventListener('cancel', (e) => {
    if (!$('#period-card').hidden) { e.preventDefault(); closeCard(true); }
  });
  dlg.addEventListener('close', () => {
    cancelAnimationFrame(raf);
    setMotion(false);
    if (document.fullscreenElement) document.exitFullscreen();
    S?.ctx?.onClose?.();
  });

  const full = $('#period-full');
  full.hidden = !document.fullscreenEnabled;
  full.addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : dlg.requestFullscreen()));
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

// ---------- Bakış ve yürüyüş ----------
function loop() {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  move(dt);
  camera.position.copy(S.pos);
  if (S.motion && S.q) camera.quaternion.copy(S.q);
  else {
    if (!S.drag && Math.abs(S.vyaw) > 1e-4) { S.yaw += S.vyaw; S.vyaw *= 0.9; }
    S.pitch = clamp(S.pitch, -1.35, 1.35);
    camera.rotation.set(S.pitch, S.yaw, 0, 'YXZ');
  }
  camera.fov = S.fov + S.fovAnim;
  camera.updateProjectionMatrix();
  sky.position.copy(camera.position);
  renderer.render(scene, camera);
  placeSpots();
  proximity();
}

const heading = () => {
  if (!S.motion) return S.yaw;
  const v = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  return Math.atan2(-v.x, -v.z);
};

function move(dt) {
  const k = S.keys, h = S.hold;
  let f = 0, st = 0, turn = 0;
  if (k.has('w') || k.has('arrowup') || h.has('fwd')) f += 1;
  if (k.has('s') || k.has('arrowdown') || h.has('back')) f -= 1;
  if (k.has('a')) st -= 1;
  if (k.has('d')) st += 1;
  if (k.has('arrowleft') || k.has('q') || h.has('left')) turn += 1;
  if (k.has('arrowright') || k.has('e') || h.has('right')) turn -= 1;
  if (turn && !S.motion) S.yaw += turn * 1.7 * dt;
  if (f || st) walk(f, st, (k.has('shift') ? 6.5 : 3.4) * dt);
}
function walk(f, st, dist) {
  const yaw = heading();
  let dx = -Math.sin(yaw) * f + Math.cos(yaw) * st;
  let dz = -Math.cos(yaw) * f - Math.sin(yaw) * st;
  const l = Math.hypot(dx, dz) || 1;
  dx = (dx / l) * dist; dz = (dz / l) * dist;
  if (!blocked(S.pos.x + dx, S.pos.z)) S.pos.x += dx;
  if (!blocked(S.pos.x, S.pos.z + dz)) S.pos.z += dz;
}
function nudge(mv) {
  if (mv === 'left') S.yaw += 0.35;
  else if (mv === 'right') S.yaw -= 0.35;
  else walk(mv === 'fwd' ? 1 : -1, 0, 1.2);
}
function blocked(x, z) {
  const W = S.world, b = W.bounds, r = 0.35;
  if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) return true;
  return W.col.some((c) => x > c[0] - r && x < c[1] + r && z > c[2] - r && z < c[3] + r);
}

function onDown(e) {
  if (e.target.closest('button, .period-card')) return;
  e.currentTarget.setPointerCapture(e.pointerId);
  S.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (S.pointers.size === 2) {
    const [a, b] = [...S.pointers.values()];
    S.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: S.fov };
    S.drag = null;
  } else S.drag = { x: e.clientX, y: e.clientY };
  S.vyaw = 0;
  $('#period-hint').hidden = true;
}
function onMove(e) {
  if (!S?.pointers.has(e.pointerId)) return;
  S.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (S.pinch && S.pointers.size === 2) {
    const [a, b] = [...S.pointers.values()];
    S.fov = clamp(S.pinch.fov * (S.pinch.d / Math.hypot(a.x - b.x, a.y - b.y)), 35, 85);
    return;
  }
  if (!S.drag || S.motion) return;
  const k = ((S.fov * PI) / 180 / $('#period-stage').clientHeight) * 1.1;
  const dx = (e.clientX - S.drag.x) * k, dy = (e.clientY - S.drag.y) * k;
  S.yaw += dx; S.pitch += dy; S.vyaw = dx * 0.5;
  S.drag = { x: e.clientX, y: e.clientY };
}
function onUp(e) {
  S?.pointers.delete(e.pointerId);
  if (!S?.pointers.size) { S.drag = null; S.pinch = null; }
}
const MOVE_KEYS = ['w', 'a', 's', 'd', 'q', 'e', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
function onKey(e) {
  if (e.target.closest('.period-card')) return;
  const key = e.key.toLowerCase();
  if (MOVE_KEYS.includes(key)) {
    if (key.startsWith('arrow')) e.preventDefault();
    S.keys.add(key);
    $('#period-hint').hidden = true;
  }
  if (key === '+' || key === '=') S.fov = clamp(S.fov - 5, 35, 85);
  if (key === '-') S.fov = clamp(S.fov + 5, 35, 85);
}

// Cihaz yönelimi: telefonun hareketiyle bakış.
let euler, q0, q1, zee, qTmp;
const onOrient = (e) => {
  if (e.alpha == null) return;
  const o = ((screen.orientation?.angle || 0) * PI) / 180, r = PI / 180;
  euler.set(e.beta * r, e.alpha * r, -e.gamma * r, 'YXZ');
  qTmp.setFromEuler(euler).multiply(q1).multiply(q0.setFromAxisAngle(zee, -o));
  S.q = qTmp;
};
async function setMotion(on) {
  if (!S) return;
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
      S.yaw = Math.atan2(-v.x, -v.z); S.pitch = Math.asin(clamp(v.y, -1, 1));
    }
    S.q = null;
  }
  S.motion = on;
  $('#period-motion').setAttribute('aria-pressed', on);
}

// ---------- Bakış noktaları ----------
async function showPoint(i, animate) {
  if (S.busy) return;
  S.busy = true;
  const pts = S.stop.donemSahnesi.noktalar;
  const p = pts[i];
  const fade = $('#period-fade');
  const anim = animate && !reduceMotion;
  if (anim) await tween(420, (t) => { S.fovAnim = -22 * t; fade.style.opacity = t; });
  else if (animate) fade.style.opacity = 1;

  const key = `${S.stop.id}-${i}`;
  let W = WORLDS.get(key);
  if (!W) { W = build(p, key); WORLDS.set(key, W); }
  if (S.world) scene.remove(S.world.group);
  scene.add(W.group);
  S.world = W;
  applyEnv(W.env);
  renderer.shadowMap.needsUpdate = true;
  photoBoard(p, W);

  S.i = i;
  S.pos.set(W.start[0], EYE, W.start[1]);
  S.yaw = W.start[2]; S.pitch = 0; S.vyaw = 0;
  $('#period-sub').textContent = `${p.ad} · ${S.stop.zaman} · ${i + 1}/${pts.length}. bakış noktası`;
  closeCard(false);
  buildSpots(p, W);

  if (anim) await tween(520, (t) => { S.fovAnim = 16 * (1 - t); fade.style.opacity = 1 - t; });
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

function applyEnv(env) {
  const u = sky.material.uniforms;
  u.top.value.set(env.sky[0]); u.hor.value.set(env.sky[1]); u.bot.value.set(env.sky[2]);
  u.sun.value.copy(env.sun); u.sunCol.value.set(env.sunCol);
  sky.visible = !env.indoor;
  scene.fog = env.fog ? new T.Fog(env.fog[0], env.fog[1], env.fog[2]) : null;
  scene.background = new T.Color(env.indoor ? '#120d09' : env.sky[1]);
  renderer.toneMappingExposure = env.exposure;
}

function buildSpots(p, W) {
  const anchor = (n) => W.anchors[n] || new T.Vector3(W.start[0] - Math.sin(W.start[2]) * 8, 2, W.start[1] - Math.cos(W.start[2]) * 8);
  S.spots = [
    ...(p.bilgiler || []).map((b) => ({ kind: 'info', at: anchor(b.nesne), data: b, label: b.baslik })),
    ...(p.gecisler || []).map((g) => ({ kind: 'go', at: anchor(g.nesne), data: g, label: g.etiket }))
  ];
  S.near.clear();
  $('#period-spots').innerHTML = S.spots.map((s, j) => `
    <button type="button" class="spot spot-${s.kind}" data-j="${j}" aria-label="${s.kind === 'go' ? 'Geç' : 'Bilgi'}: ${esc(s.label)}">
      <span class="spot-mark"><svg class="icon" aria-hidden="true"><use href="#${s.kind === 'go' ? 'i-step' : 'i-info'}"/></svg></span>
      <span class="spot-label">${esc(s.label)}</span>
    </button>`).join('');
  S.spotEls = [...$('#period-spots').children];
}

function placeSpots() {
  const stage = $('#period-stage');
  const w = stage.clientWidth, h = stage.clientHeight;
  const f = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  const v = new T.Vector3();
  S.spots.forEach((s, j) => {
    const el = S.spotEls[j];
    const dist = camera.position.distanceTo(s.at);
    const front = v.copy(s.at).sub(camera.position).normalize().dot(f) > 0.2;
    v.copy(s.at).project(camera);
    const x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h;
    const show = front && dist < 260 && x > -40 && x < w + 40 && y > -40 && y < h + 40;
    el.style.visibility = show ? 'visible' : 'hidden';
    if (show) {
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.classList.toggle('is-far', dist > 30 && s.at.y < 20);
    }
  });
}

// Bilgi noktasına yaklaşınca kart açılır, uzaklaşınca kendiliğinden kapanır; geçiş halkasına girilince sahne değişir.
function proximity() {
  if (S.busy) return;
  S.spots.forEach((s, j) => {
    const d = Math.hypot(s.at.x - S.pos.x, s.at.z - S.pos.z);
    if (s.kind === 'go') { if (d < 1.3) showPoint(s.data.hedef, true); return; }
    if (d < 3.2 && !S.near.has(j)) {
      S.near.add(j);
      if ($('#period-card').hidden) openCard(s, S.spotEls[j], true);
    } else if (d > 5 && S.near.has(j)) {
      S.near.delete(j);
      if (S.cardAuto === j) closeCard(false);
    }
  });
}

// ---------- Bilgi kartı ----------
function openCard(sp, btn, auto) {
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
  if (!g.src) snapshot(card.querySelector('canvas'), sp.at);
  card.hidden = false;
  $('#period-hint').hidden = true;
  card.querySelector('.period-card-close').addEventListener('click', () => closeCard(true));
  S.cardFrom = btn;
  S.cardAuto = auto ? S.spots.indexOf(sp) : null;
  if (!auto) $('#period-card-title').focus();
}
function closeCard(restoreFocus) {
  const card = $('#period-card');
  S.cardAuto = null;
  if (card.hidden) return;
  card.hidden = true;
  if (restoreFocus) (S.cardFrom?.isConnected ? S.cardFrom : $('#period-stage')).focus();
}
// Kartın görseli: sahnenin o anki karesinden, noktanın çevresi kırpılır.
function snapshot(cv, at) {
  renderer.render(scene, camera);
  const src = renderer.domElement, W = src.width, H = src.height;
  const v = at.clone().project(camera);
  const front = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;
  const sw = Math.min(W, H * 1.2) * 0.75, sh = sw * (cv.height / cv.width);
  const cx = front ? ((v.x + 1) / 2) * W : W / 2, cy = front ? ((1 - v.y) / 2) * H : H / 2;
  cv.getContext('2d').drawImage(src, clamp(cx - sw / 2, 0, W - sw), clamp(cy - sh / 2, 0, H - sh), sw, sh, 0, 0, cv.width, cv.height);
}

// İsteğe bağlı arşiv fotoğrafı: `pano.src` verilmişse, başlangıç noktasının önüne bir sergi panosu olarak konur.
function photoBoard(p, W) {
  if (!p.pano?.src || W.board) return;
  W.board = true;
  new T.TextureLoader().setCrossOrigin('anonymous').load(p.pano.src, (tex) => {
    tex.colorSpace = T.SRGBColorSpace;
    const a = tex.image.width / tex.image.height, h = 1.5, w = h * a;
    const [x, z, yaw] = W.start;
    const g = new T.Group();
    g.position.set(x - Math.sin(yaw) * 3.2 - Math.cos(yaw) * 1.6, 0, z - Math.cos(yaw) * 3.2 + Math.sin(yaw) * 1.6);
    g.rotation.y = yaw + 0.35;
    const frame = new T.Mesh(BOX, M.wood('#3b2a1c'));
    frame.scale.set(w + 0.16, h + 0.16, 0.06); frame.position.y = 1.55;
    const pic = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
    pic.position.set(0, 1.55, 0.035);
    for (const sx of [-1, 1]) { const leg = new T.Mesh(BOX, M.iron()); leg.scale.set(0.05, 1.6, 0.05); leg.position.set(sx * (w / 2 - 0.1), 0.8, -0.05); g.add(leg); }
    for (const m of [frame, pic]) { m.castShadow = true; g.add(m); }
    W.group.add(g);
    renderer.shadowMap.needsUpdate = true;
  });
}

// =====================================================================
// Dünya kurma araçları
// =====================================================================
function rng(seed) {
  let a = [...String(seed)].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const V = (x, y, z) => new T.Vector3(x, y, z);

function build(p, seed) {
  G = { group: new T.Group(), batch: new Map(), col: [], anchors: {}, lamps: [], lights: [], r: rng(seed), night: !!p.gece, bounds: [-50, 50, -50, 50], start: [0, 0, 0], env: null };
  (BUILD[p.tur] || BUILD.ulus)(p);
  for (const g of p.gecisler || []) {
    const a = G.anchors[g.nesne];
    if (!a) continue;
    const ring = new T.Mesh(new T.TorusGeometry(0.95, 0.05, 8, 48).rotateX(PI / 2), M.emit('#b8492c', 1.2));
    ring.position.set(a.x, a.y + 0.03, a.z);
    G.group.add(ring);
  }
  flush();
  lights();
  const W = G;
  G = null;
  return W;
}

// Aynı geometri ve malzemeden çok sayıda parça tek bir InstancedMesh olarak çizilir.
function put(geo, mat, F, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, cast = true) {
  const m = new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), V(sx, sy, sz));
  if (F) m.premultiply(F);
  const key = geo.uuid + mat.uuid + cast;
  let b = G.batch.get(key);
  if (!b) G.batch.set(key, (b = { geo, mat, cast, list: [] }));
  b.list.push(m);
}
const bx = (mat, F, x, y, z, w, h, d, ry = 0, cast = true) => put(BOX, mat, F, x, y, z, w, h, d, 0, ry, 0, cast);
const cyl = (mat, F, x, y, z, r, h, geo = CYL) => put(geo, mat, F, x, y, z, r * 2, h, r * 2);
function flush() {
  for (const b of G.batch.values()) {
    const im = new T.InstancedMesh(b.geo, b.mat, b.list.length);
    b.list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = b.cast; im.receiveShadow = true;
    im.computeBoundingSphere();
    G.group.add(im);
  }
}
// Doku ölçüsü dünyaya göre ayarlanmış tekil kutu (duvar, kaide, zemin).
function wbox(mat, w, h, d, s = 2) {
  const geo = new T.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, (uv.getX(i) * dims[f][0]) / s, (uv.getY(i) * dims[f][1]) / s);
  }
  return new T.Mesh(geo, mat);
}
function place(mesh, F, x, y, z, { cast = true, ry = 0 } = {}) {
  mesh.matrixAutoUpdate = false;
  mesh.matrix.compose(V(x, y, z), new T.Quaternion().setFromAxisAngle(UP, ry), V(1, 1, 1));
  if (F) mesh.matrix.premultiply(F);
  mesh.castShadow = cast; mesh.receiveShadow = true;
  G.group.add(mesh);
  return mesh;
}
const slab = (mat, w, h, d, x, y, z, s = 2, o) => place(wbox(mat, w, h, d, s), null, x, y, z, o);
function plane(mat, w, d, s, x = 0, z = 0, y = 0) {
  const geo = new T.PlaneGeometry(w, d).rotateX(-PI / 2);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / s, (uv.getY(i) * d) / s);
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  G.group.add(m);
  return m;
}
function collide(x, z, w, d, ry = 0) {
  const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
  const hw = (w * c + d * s) / 2, hd = (w * s + d * c) / 2;
  G.col.push([x - hw, x + hw, z - hd, z + hd]);
}
const frameAt = (x, y, z, ry = 0) => new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromAxisAngle(UP, ry), V(1, 1, 1));

// ---------- Ortam ve ışık ----------
function dayEnv(o = {}) {
  G.env = {
    sky: ['#7f9db3', '#e4dccb', '#b3a487'], sun: V(-0.55, 0.62, -0.55).normalize(), sunCol: '#fff1d6',
    fog: ['#ddd4c2', o.fogNear ?? 90, o.fogFar ?? 520], exposure: 0.92, kind: 'day'
  };
}
function nightEnv() {
  G.env = {
    sky: ['#06080f', '#2a2430', '#120e0c'], sun: V(0.4, 0.5, -0.7).normalize(), sunCol: '#000000',
    fog: ['#1d1a20', 20, 170], exposure: 1.15, kind: 'night'
  };
}
function indoorEnv(o = {}) {
  G.env = { sky: ['#000', '#000', '#000'], sun: V(0.2, 1, 0.3).normalize(), sunCol: '#000000', fog: null, exposure: o.exposure ?? 1, kind: 'indoor', indoor: true };
}
function lights() {
  const e = G.env, [sx, sz] = G.start, g = G.group;
  const span = G.shadowSpan || 70, c = G.shadowAt || [sx, sz];
  const hemi = e.kind === 'day' ? new T.HemisphereLight('#e3e8ee', '#8c7a5c', 1.25)
    : e.kind === 'night' ? new T.HemisphereLight('#2b3350', '#1a130e', 0.35)
      : new T.HemisphereLight('#f3e6d0', '#4a3828', G.hemi ?? 0.7);
  g.add(hemi);
  const sun = new T.DirectionalLight(e.kind === 'day' ? '#fff0d8' : e.kind === 'night' ? '#8fa2cc' : '#fff4e0',
    e.kind === 'day' ? 3 : e.kind === 'night' ? 0.35 : G.sunI ?? 1.1);
  sun.position.set(c[0] + e.sun.x * 150, e.sun.y * 150, c[1] + e.sun.z * 150);
  sun.target.position.set(c[0], 0, c[1]);
  sun.castShadow = true;
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -span; sc.right = sc.top = span; sc.near = 10; sc.far = 400;
  sun.shadow.mapSize.set(innerWidth < 760 ? 1024 : 2048, innerWidth < 760 ? 1024 : 2048);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  g.add(sun, sun.target);
  // en yakın lambalar gerçek ışık kaynağı olur; diğerleri yalnızca parlar
  G.lamps.sort((a, b) => Math.hypot(a.x - sx, a.z - sz) - Math.hypot(b.x - sx, b.z - sz))
    .slice(0, G.maxLamps ?? 8)
    .forEach((l) => { const pl = new T.PointLight(l.c || '#ffc985', l.i ?? 30, l.d ?? 24, 1.6); pl.position.copy(l); g.add(pl); });
  for (const L of G.lights) g.add(L);
}

// ---------- Prosedürel dokular ----------
const TEX = new Map();
function tx(name) {
  if (TEX.has(name)) return TEX.get(name);
  const [kind, size = 512] = PAINT[name] ? [name] : [name.split(':')[0]];
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  PAINT[kind](g, size, rng(name));
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = maxAniso;
  TEX.set(name, t);
  return t;
}
function speck(g, s, r, n, cols, sz = 2) {
  for (let i = 0; i < n; i++) { g.fillStyle = cols[(r() * cols.length) | 0]; g.fillRect(r() * s, r() * s, sz * (0.5 + r()), sz * (0.5 + r())); }
}
function blot(g, s, r, n, col, r0, r1) {
  for (let i = 0; i < n; i++) {
    const x = r() * s, y = r() * s, rr = r0 + r() * (r1 - r0);
    for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr);
      gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x + ox - rr, y + oy - rr, rr * 2, rr * 2);
    }
  }
}
function stone(g, s, x, y, w, h, col, rad = 4) {
  for (const ox of [0, x + w > s ? -s : 0].filter((v, i, a) => a.indexOf(v) === i)) {
    const X = x + ox;
    g.fillStyle = col;
    g.beginPath(); g.roundRect(X + 1.5, y + 1.5, w - 3, h - 3, rad); g.fill();
    const gr = g.createLinearGradient(X, y, X, y + h);
    gr.addColorStop(0, 'rgba(255,255,255,.16)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.22)');
    g.fillStyle = gr; g.fill();
  }
}
const shade = (base, v) => `rgb(${base.map((c) => clamp(Math.round(c + v), 0, 255)).join(',')})`;
function courses(g, s, r, rows, wMin, wMax, mortar, base, varAmt, rad) {
  g.fillStyle = mortar; g.fillRect(0, 0, s, s);
  const rh = s / rows;
  for (let j = 0; j < rows; j++) {
    let x = -r() * wMax * s;
    while (x < s) {
      const w = (wMin + r() * (wMax - wMin)) * s;
      stone(g, s, x, j * rh, w, rh, shade(base, (r() - 0.5) * varAmt), rad);
      x += w;
    }
  }
}
const PAINT = {
  plaster(g, s, r) {
    g.fillStyle = '#ebe6dc'; g.fillRect(0, 0, s, s);
    blot(g, s, r, 18, 'rgba(120,100,70,.07)', 40, 160);
    blot(g, s, r, 10, 'rgba(255,255,255,.12)', 30, 120);
    speck(g, s, r, 14000, ['rgba(90,75,55,.10)', 'rgba(255,255,255,.18)', 'rgba(60,50,40,.06)'], 1.6);
    g.strokeStyle = 'rgba(90,75,55,.06)';
    for (let i = 0; i < 30; i++) { const x = r() * s; g.lineWidth = 1 + r() * 3; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - 0.5) * 8, s); g.stroke(); }
  },
  ashlar(g, s, r) { courses(g, s, r, 8, 0.18, 0.34, '#8f8471', [212, 200, 176], 26, 2); speck(g, s, r, 9000, ['rgba(70,60,45,.12)', 'rgba(255,255,255,.12)'], 1.6); },
  brick(g, s, r) { courses(g, s, r, 16, 0.11, 0.13, '#b8ab96', [150, 86, 62], 34, 1); speck(g, s, r, 8000, ['rgba(40,20,10,.15)', 'rgba(255,230,200,.1)'], 1.5); },
  cobble(g, s, r) { courses(g, s, r, 12, 0.07, 0.11, '#4f483e', [150, 140, 122], 40, 10); speck(g, s, r, 6000, ['rgba(0,0,0,.12)', 'rgba(255,255,255,.08)'], 1.5); },
  setts(g, s, r) { courses(g, s, r, 18, 0.05, 0.06, '#3d3a36', [128, 124, 118], 30, 4); speck(g, s, r, 6000, ['rgba(0,0,0,.12)', 'rgba(255,255,255,.08)'], 1.5); },
  slabs(g, s, r) { courses(g, s, r, 4, 0.3, 0.36, '#8d8574', [206, 196, 176], 18, 1); speck(g, s, r, 12000, ['rgba(70,60,45,.10)', 'rgba(255,255,255,.12)'], 1.6); },
  roof(g, s, r) {
    g.fillStyle = '#5a2c1c'; g.fillRect(0, 0, s, s);
    const rows = 10, cols = 12, rh = s / rows, cw = s / cols;
    for (let j = rows - 1; j >= 0; j--) for (let i = 0; i <= cols; i++) {
      const x = i * cw - (j % 2) * cw / 2, y = j * rh, v = (r() - 0.5) * 34;
      const gr = g.createLinearGradient(x, 0, x + cw, 0);
      gr.addColorStop(0, shade([150, 72, 44], v - 25)); gr.addColorStop(0.5, shade([178, 92, 58], v + 8)); gr.addColorStop(1, shade([150, 72, 44], v - 30));
      g.fillStyle = gr; g.beginPath(); g.roundRect(x + 1, y, cw - 2, rh * 1.05, [0, 0, cw / 2, cw / 2]); g.fill();
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + 1, y + rh * 0.92, cw - 2, rh * 0.13);
    }
    speck(g, s, r, 5000, ['rgba(0,0,0,.12)', 'rgba(255,230,200,.08)', 'rgba(80,90,60,.12)'], 2);
  },
  slate(g, s, r) { courses(g, s, r, 20, 0.07, 0.09, '#24272b', [86, 92, 100], 24, 1); },
  wood(g, s, r) {
    const n = 6, pw = s / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = shade([128, 92, 60], (r() - 0.5) * 30); g.fillRect(i * pw, 0, pw, s);
      g.strokeStyle = 'rgba(50,30,15,.22)';
      for (let k = 0; k < 14; k++) { const x0 = i * pw + r() * pw, a = 2 + r() * 4, f = 0.005 + r() * 0.02; g.lineWidth = 0.6 + r() * 1.4; g.beginPath(); for (let y = 0; y <= s; y += 8) g.lineTo(x0 + Math.sin(y * f) * a, y); g.stroke(); }
      g.fillStyle = 'rgba(30,18,8,.55)'; g.fillRect(i * pw, 0, 2, s);
    }
  },
  parquet(g, s, r) {
    const c = 8, cw = s / c;
    for (let i = 0; i < c; i++) for (let j = 0; j < c; j++) {
      const hor = (i + j) % 2 === 0;
      for (let k = 0; k < 4; k++) {
        g.fillStyle = shade([120, 80, 48], (r() - 0.5) * 34);
        hor ? g.fillRect(i * cw, j * cw + (k * cw) / 4, cw, cw / 4) : g.fillRect(i * cw + (k * cw) / 4, j * cw, cw / 4, cw);
        g.strokeStyle = 'rgba(30,18,8,.45)'; g.lineWidth = 1;
        hor ? g.strokeRect(i * cw, j * cw + (k * cw) / 4, cw, cw / 4) : g.strokeRect(i * cw + (k * cw) / 4, j * cw, cw / 4, cw);
      }
    }
    speck(g, s, r, 9000, ['rgba(40,20,5,.12)', 'rgba(255,220,170,.06)'], 1.4);
  },
  grass(g, s, r) {
    g.fillStyle = '#8c8a5a'; g.fillRect(0, 0, s, s);
    blot(g, s, r, 30, 'rgba(70,80,40,.25)', 20, 90);
    blot(g, s, r, 20, 'rgba(170,150,100,.25)', 20, 80);
    for (let i = 0; i < 9000; i++) { const x = r() * s, y = r() * s; g.strokeStyle = r() < 0.5 ? 'rgba(60,70,30,.35)' : 'rgba(190,180,120,.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y - 3 - r() * 6); g.stroke(); }
  },
  gravel(g, s, r) { g.fillStyle = '#b5a88c'; g.fillRect(0, 0, s, s); speck(g, s, r, 26000, ['#9c8f74', '#cfc3a8', '#8a7e66', '#ddd2ba'], 3); blot(g, s, r, 16, 'rgba(90,80,60,.12)', 30, 100); },
  dirt(g, s, r) { g.fillStyle = '#a48c66'; g.fillRect(0, 0, s, s); blot(g, s, r, 40, 'rgba(110,90,60,.25)', 20, 90); blot(g, s, r, 20, 'rgba(200,180,140,.2)', 20, 70); speck(g, s, r, 16000, ['#8a734f', '#bba27a', '#6f5c40'], 2.4); },
  leaf(g, s, r) {
    g.fillStyle = '#7a8456'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 5200; i++) {
      const x = r() * s, y = r() * s, v = (r() - 0.5) * 70;
      g.fillStyle = shade([128, 142, 92], v);
      g.beginPath(); g.ellipse(x, y, 4 + r() * 6, 2 + r() * 3, r() * PI, 0, PI * 2); g.fill();
    }
    blot(g, s, r, 20, 'rgba(20,30,10,.22)', 20, 60);
  },
  bark(g, s, r) {
    g.fillStyle = '#5b4a3a'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 380; i++) { const x = r() * s; g.strokeStyle = r() < 0.5 ? 'rgba(30,22,14,.5)' : 'rgba(150,130,110,.25)'; g.lineWidth = 1 + r() * 4; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= s; y += 16) g.lineTo(x + Math.sin(y * 0.03 + i) * 3, y); g.stroke(); }
  },
  velvet(g, s, r) {
    const gr = g.createLinearGradient(0, 0, s, 0);
    for (let i = 0; i <= 8; i++) gr.addColorStop(i / 8, i % 2 ? '#7a2018' : '#3e0e0a');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    speck(g, s, r, 8000, ['rgba(255,200,180,.05)', 'rgba(0,0,0,.08)'], 1.4);
  },
  wallpaper(g, s, r) {
    g.fillStyle = '#5b2a22'; g.fillRect(0, 0, s, s);
    const n = 4, c = s / n;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const x = i * c + (j % 2) * c / 2, y = j * c;
      g.fillStyle = 'rgba(214,160,96,.22)';
      g.beginPath(); g.moveTo(x, y - c * 0.38); g.quadraticCurveTo(x + c * 0.3, y, x, y + c * 0.38); g.quadraticCurveTo(x - c * 0.3, y, x, y - c * 0.38); g.fill();
      g.strokeStyle = 'rgba(214,160,96,.3)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, c * 0.12, 0, PI * 2); g.stroke();
    }
    speck(g, s, r, 6000, ['rgba(0,0,0,.08)', 'rgba(255,220,180,.04)'], 1.5);
  },
  stripe(g, s) { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#efe6d2' : '#9e3b24'; g.fillRect((i * s) / 8, 0, s / 8, s); } },
  affiche(g, s, r) {
    g.fillStyle = '#d8ccb0'; g.fillRect(0, 0, s, s);
    const cols = ['#9e3b24', '#2b2a28', '#c9a24a', '#3d5a6b', '#e9dfc8', '#7a2a20'];
    for (let i = 0; i < 9; i++) {
      const x = (i % 3) * (s / 3) + 6, y = Math.floor(i / 3) * (s / 3) + 6, w = s / 3 - 12, h = s / 3 - 12;
      g.fillStyle = cols[(r() * cols.length) | 0]; g.fillRect(x, y, w, h);
      g.fillStyle = cols[(r() * cols.length) | 0]; g.fillRect(x + 10, y + 12, w - 20, h * 0.18);
      g.fillStyle = 'rgba(20,18,16,.75)'; for (let k = 0; k < 5; k++) g.fillRect(x + 12, y + h * 0.45 + k * 12, (w - 24) * (0.5 + r() * 0.5), 5);
    }
  },
  dirtwall(g, s, r) { PAINT.plaster(g, s, r); blot(g, s, r, 12, 'rgba(60,45,30,.14)', 60, 200); }
};

// Tablolar (tekrarsız dokular)
function painting(kind) {
  const key = 'p:' + kind;
  if (TEX.has(key)) return TEX.get(key);
  const c = document.createElement('canvas');
  c.width = 512; c.height = 640;
  const g = c.getContext('2d'), r = rng(key), w = 512, h = 640;
  const bg = g.createLinearGradient(0, 0, w, h);
  if (kind === 'portre') {
    bg.addColorStop(0, '#4a3a2a'); bg.addColorStop(1, '#1f1710'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    blot(g, w, r, 8, 'rgba(120,95,60,.18)', 60, 180);
    g.fillStyle = '#20180f'; g.beginPath(); g.ellipse(w / 2, h * 1.02, w * 0.46, h * 0.42, 0, 0, PI * 2); g.fill(); // manto
    for (let i = 0; i < 2600; i++) { // kürk yaka
      const a = PI + r() * PI, rr = w * (0.2 + r() * 0.1), x = w / 2 + Math.cos(a) * rr * 1.05, y = h * 0.66 + Math.sin(a) * rr * 0.32 + 10;
      g.strokeStyle = r() < 0.5 ? 'rgba(160,128,92,.55)' : 'rgba(60,44,28,.6)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 8, y + 6 + r() * 10); g.stroke();
    }
    g.fillStyle = '#d9c4a2'; g.fillRect(w / 2 - 26, h * 0.5, 52, 60); // boyun
    const face = g.createRadialGradient(w / 2 - 14, h * 0.4, 10, w / 2, h * 0.42, 90);
    face.addColorStop(0, '#f0dfc2'); face.addColorStop(1, '#bd9f78');
    g.fillStyle = face; g.beginPath(); g.ellipse(w / 2, h * 0.41, 66, 86, 0, 0, PI * 2); g.fill();
    g.fillStyle = '#1b130c'; g.beginPath(); g.ellipse(w / 2, h * 0.33, 82, 58, 0, PI, 0); g.fill(); // saç
    g.fillRect(w / 2 - 82, h * 0.33, 22, 80); g.fillRect(w / 2 + 60, h * 0.33, 22, 80);
    g.fillStyle = '#2a1d12'; for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + sx * 26, h * 0.4, 11, 5, 0, 0, PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(80,50,30,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, h * 0.42); g.lineTo(w / 2 - 6, h * 0.47); g.lineTo(w / 2 + 3, h * 0.475); g.stroke();
    g.fillStyle = '#8c3a2c'; g.beginPath(); g.ellipse(w / 2, h * 0.505, 15, 5, 0, 0, PI * 2); g.fill();
  } else if (kind === 'manzara' || kind === 'manzara2') {
    const alt = kind === 'manzara2';
    bg.addColorStop(0, alt ? '#c9b98a' : '#a9b8b4'); bg.addColorStop(0.55, '#e3d6b4'); bg.addColorStop(0.56, alt ? '#7d7a4a' : '#6f7a52'); bg.addColorStop(1, '#4b4a2e');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = alt ? '#8a7a5a' : '#7f8c86'; g.beginPath(); g.moveTo(0, h * 0.56);
    for (let x = 0; x <= w; x += 16) g.lineTo(x, h * (0.42 + Math.sin(x * 0.012 + (alt ? 2 : 0)) * 0.06)); g.lineTo(w, h * 0.56); g.fill();
    for (let i = 0; i < 9; i++) { const x = r() * w, y = h * (0.58 + r() * 0.3), rr = 14 + r() * 30; g.fillStyle = shade([60, 70, 40], (r() - 0.5) * 30); g.beginPath(); g.arc(x, y - rr, rr, 0, PI * 2); g.fill(); g.fillRect(x - 3, y - rr, 6, rr); }
  } else if (kind === 'soyut' || kind === 'soyut2') {
    g.fillStyle = kind === 'soyut' ? '#d6c7a3' : '#2f3a3f'; g.fillRect(0, 0, w, h);
    const cols = ['#9e3b24', '#2b2a28', '#c9a24a', '#3d5a6b', '#e9dfc8', '#5d6b3e'];
    for (let i = 0; i < 14; i++) { g.fillStyle = cols[(r() * cols.length) | 0]; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(r() * w, r() * h); g.lineTo(r() * w, r() * h); g.lineTo(r() * w, r() * h); g.fill(); }
    g.globalAlpha = 1;
    g.strokeStyle = '#1c1b18'; g.lineWidth = 6; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(r() * w, r() * h); g.lineTo(r() * w, r() * h); g.stroke(); }
  } else { // natürmort
    bg.addColorStop(0, '#3a3026'); bg.addColorStop(1, '#1d1712'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = '#6b4c30'; g.fillRect(0, h * 0.66, w, h * 0.34);
    g.fillStyle = '#c9b48a'; g.beginPath(); g.ellipse(w * 0.42, h * 0.52, 60, 110, 0, 0, PI * 2); g.fill();
    for (const [x, c] of [[0.6, '#a8402a'], [0.7, '#c9a24a'], [0.3, '#7a8a3a']]) { g.fillStyle = c; g.beginPath(); g.arc(w * x, h * 0.66, 30, 0, PI * 2); g.fill(); }
  }
  speck(g, w, r, 14000, ['rgba(255,240,210,.05)', 'rgba(0,0,0,.07)'], 2);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  TEX.set(key, t);
  return t;
}
function clockFace() {
  if (TEX.has('clock')) return TEX.get('clock');
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f1ead9'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#1c1b18'; g.lineWidth = 8; g.beginPath(); g.arc(128, 128, 118, 0, PI * 2); g.stroke();
  for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; g.lineWidth = i % 3 ? 4 : 9; g.beginPath(); g.moveTo(128 + Math.sin(a) * 96, 128 - Math.cos(a) * 96); g.lineTo(128 + Math.sin(a) * 112, 128 - Math.cos(a) * 112); g.stroke(); }
  g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(-1.05) * 58, 128 - Math.cos(-1.05) * 58); g.stroke();
  g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(1.05) * 88, 128 - Math.cos(1.05) * 88); g.stroke();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; TEX.set('clock', t); return t;
}

// ---------- Malzemeler ----------
const MAT = new Map();
const mat = (key, make) => (MAT.has(key) ? MAT.get(key) : (MAT.set(key, make()), MAT.get(key)));
const std = (o) => new T.MeshStandardMaterial({ roughness: 0.88, metalness: 0, ...o });
const texd = (name, color, o = {}) => mat(name + color + JSON.stringify(o), () => std({ map: tx(name), bumpMap: tx(name), bumpScale: o.bump ?? 1.2, color, ...o.extra }));
const M = {
  plaster: (c = '#ddd2bb') => texd('plaster', c, { bump: 0.6 }),
  stone: (c = '#d8ccb2') => texd('ashlar', c, { bump: 1.6 }),
  brick: (c = '#ffffff') => texd('brick', c, { bump: 1.6 }),
  cobble: (c = '#ffffff') => texd('cobble', c, { bump: 2.5 }),
  setts: (c = '#ffffff') => texd('setts', c, { bump: 2 }),
  slabs: (c = '#ffffff') => texd('slabs', c, { bump: 1.4 }),
  roof: (c = '#ffffff') => texd('roof', c, { bump: 2.2 }),
  slate: (c = '#ffffff') => texd('slate', c, { bump: 1.4, extra: { roughness: 0.7 } }),
  wood: (c = '#ffffff') => texd('wood', c, { bump: 0.8, extra: { roughness: 0.75 } }),
  parquet: (c = '#ffffff') => texd('parquet', c, { bump: 0.6, extra: { roughness: 0.55 } }),
  grass: (c = '#ffffff') => texd('grass', c, { bump: 1 }),
  gravel: (c = '#ffffff') => texd('gravel', c, { bump: 1.6 }),
  dirt: (c = '#ffffff') => texd('dirt', c, { bump: 1.4 }),
  leaf: (c = '#ffffff') => texd('leaf', c, { bump: 2.5 }),
  bark: (c = '#ffffff') => texd('bark', c, { bump: 3 }),
  velvet: (c = '#ffffff') => texd('velvet', c, { bump: 0.4, extra: { roughness: 0.95 } }),
  wallpaper: (c = '#ffffff') => texd('wallpaper', c, { bump: 0.3 }),
  stripe: () => texd('stripe', '#ffffff', { bump: 0 }),
  affiche: () => texd('affiche', '#ffffff', { bump: 0.3 }),
  paint: (c) => mat('paint' + c, () => std({ color: c, roughness: 0.6 })),
  iron: (c = '#2d2b28') => mat('iron' + c, () => std({ color: c, roughness: 0.55, metalness: 0.6 })),
  gold: () => mat('gold', () => std({ color: '#c9a04a', roughness: 0.32, metalness: 1 })),
  bronze: () => mat('bronze', () => std({ color: '#5d4a33', roughness: 0.45, metalness: 0.85 })),
  glass: () => mat('glass', () => std({ color: '#55616a', roughness: 0.1, metalness: 0.5 })),
  glassLit: () => mat('glassLit', () => std({ color: '#3a2c18', emissive: '#ffc77a', emissiveIntensity: 0.8, roughness: 0.3 })),
  emit: (c, i = 2) => mat('emit' + c + i, () => std({ color: c, emissive: c, emissiveIntensity: i })),
  canvas: (kind) => mat('canvas' + kind, () => std({ map: painting(kind), roughness: 0.7 })),
  clock: () => mat('clock', () => std({ map: clockFace(), roughness: 0.5 }))
};

// ---------- Bileşenler ----------
// Çatı gövdesi: alt dikdörtgenden üstte içe çekilmiş dikdörtgene (ya da mahyaya) uzanan dört yüz.
function roofGeo(w, d, h, ix, iz) {
  const a = w / 2, b = d / 2, c = Math.max(a - ix, 0), e = Math.max(b - iz, 0);
  const B = [[-a, 0, b], [a, 0, b], [a, 0, -b], [-a, 0, -b]];
  const P = [[-c, h, e], [c, h, e], [c, h, -e], [-c, h, -e]];
  const pos = [], uv = [], geo = new T.BufferGeometry();
  const quad = (p, side) => {
    for (const t of [[p[0], p[1], p[2]], [p[0], p[2], p[3]]]) for (const v of t) {
      pos.push(...v);
      uv.push(side ? v[2] / 1.6 : v[0] / 1.6, (v[1] + (side ? a - Math.abs(v[0]) : b - Math.abs(v[2]))) / 1.4);
    }
  };
  quad([B[0], B[1], P[1], P[0]], false); quad([B[2], B[3], P[3], P[2]], false);
  const sideStart = pos.length / 3;
  quad([B[1], B[2], P[2], P[1]], true); quad([B[3], B[0], P[0], P[3]], true);
  const sideEnd = pos.length / 3;
  if (c > 0 && e > 0) quad([P[0], P[1], P[2], P[3]], false);
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.addGroup(0, sideStart, 0); geo.addGroup(sideStart, sideEnd - sideStart, 1); geo.addGroup(sideEnd, pos.length / 3 - sideEnd, 0);
  geo.computeVertexNormals();
  return geo;
}

function windowAt(Ff, u, v, ww, wh, o = {}, z0 = 0) {
  const lit = G.night && G.r() < 0.42;
  const fr = M.paint(o.frame || '#efe9dc'), trim = o.trimMat || M.plaster(o.trim || '#eee6d6'), t = 0.08;
  bx(lit ? M.glassLit() : M.glass(), Ff, u, v + wh / 2, z0 + 0.02, ww, wh, 0.04, 0, false);
  if (o.arch) {
    put(ARCH, trim, Ff, u, v + wh, z0 + 0.03, ww + 0.36, ww + 0.36, 0.08);
    put(ARCH, lit ? M.glassLit() : M.glass(), Ff, u, v + wh, z0 + 0.06, ww, ww, 0.04, 0, 0, 0, false);
  }
  bx(fr, Ff, u, v + wh + t / 2, z0 + 0.05, ww + 2 * t, t, 0.1, 0, false);
  bx(fr, Ff, u, v - t / 2, z0 + 0.05, ww + 2 * t, t, 0.1, 0, false);
  bx(fr, Ff, u - ww / 2 - t / 2, v + wh / 2, z0 + 0.05, t, wh, 0.1, 0, false);
  bx(fr, Ff, u + ww / 2 + t / 2, v + wh / 2, z0 + 0.05, t, wh, 0.1, 0, false);
  bx(fr, Ff, u, v + wh * 0.68, z0 + 0.05, ww, 0.05, 0.06, 0, false);
  bx(fr, Ff, u, v + wh * 0.34, z0 + 0.05, 0.05, wh * 0.68, 0.06, 0, false);
  bx(trim, Ff, u, v - 0.12, z0 + 0.12, ww + 0.34, 0.09, 0.26); // denizlik
  if (o.pediment) {
    put(BOX, trim, Ff, u - ww / 4 - 0.08, v + wh + 0.32, z0 + 0.09, ww / 2 + 0.5, 0.12, 0.18, 0, 0, 0.32);
    put(BOX, trim, Ff, u + ww / 4 + 0.08, v + wh + 0.32, z0 + 0.09, ww / 2 + 0.5, 0.12, 0.18, 0, 0, -0.32);
  } else if (!o.arch) bx(trim, Ff, u, v + wh + 0.2, z0 + 0.07, ww + 0.42, 0.22, 0.14); // lento
  if (o.shutters) for (const s of [-1, 1]) {
    bx(M.wood(o.shutters), Ff, u + s * (ww / 2 + t + ww * 0.25), v + wh / 2, z0 + 0.05, ww * 0.48, wh, 0.05);
    bx(M.wood(o.shutters), Ff, u + s * (ww / 2 + t + ww * 0.25), v + wh / 2, z0 + 0.09, ww * 0.36, 0.06, 0.03, 0, false);
  }
}
function doorAt(Ff, u, dw, dh, o = {}) {
  const wood = M.wood(o.door || '#5a3a24'), trim = M.plaster(o.trim || '#eee6d6');
  bx(M.paint('#1b1612'), Ff, u, dh / 2, 0.01, dw + 0.1, dh, 0.02, 0, false);
  for (const s of [-1, 1]) {
    bx(wood, Ff, u + (s * dw) / 4, dh * 0.4, 0.05, dw / 2 - 0.03, dh * 0.8, 0.06);
    for (const y of [0.18, 0.5]) bx(wood, Ff, u + (s * dw) / 4, dh * y, 0.09, dw / 2 - 0.25, dh * 0.22, 0.03, 0, false);
  }
  bx(M.glass(), Ff, u, dh * 0.9, 0.03, dw, dh * 0.18, 0.03, 0, false);
  bx(trim, Ff, u, dh + 0.18, 0.1, dw + 0.6, 0.3, 0.2);
  for (const s of [-1, 1]) bx(trim, Ff, u + s * (dw / 2 + 0.14), dh / 2, 0.08, 0.22, dh, 0.16);
  bx(M.stone(), Ff, u, 0.09, 0.45, dw + 0.8, 0.18, 0.7);
  if (o.canopy) {
    bx(M.iron(), Ff, u, dh + 0.55, 0.75, dw + 1.4, 0.08, 1.5);
    for (const s of [-1, 1]) put(BOX, M.iron(), Ff, u + s * (dw / 2 + 0.5), dh + 0.25, 0.45, 0.05, 0.7, 0.05, -0.9, 0, 0);
  }
}
function shopAt(Ff, u, sw, fh, o = {}) {
  const gw = sw - 0.7, gh = fh * 0.62, base = 0.55;
  bx(M.wood('#3e2a1c'), Ff, u, base / 2, 0.06, gw + 0.2, base, 0.12);
  bx(G.night && G.r() < 0.6 ? M.glassLit() : M.glass(), Ff, u, base + gh / 2, 0.03, gw, gh, 0.04, 0, false);
  for (let k = 0; k <= 3; k++) bx(M.wood('#3e2a1c'), Ff, u - gw / 2 + (k * gw) / 3, base + gh / 2, 0.07, 0.09, gh, 0.1, 0, false);
  bx(M.wood('#3e2a1c'), Ff, u, base + gh + 0.05, 0.07, gw + 0.2, 0.1, 0.12);
  bx(M.paint(o.sign || '#2b2620'), Ff, u, base + gh + 0.42, 0.06, gw + 0.2, 0.6, 0.1);
  bx(M.gold(), Ff, u, base + gh + 0.42, 0.12, gw * 0.55, 0.16, 0.02, 0, false);
  if (o.awning) put(BOX, M.stripe(), Ff, u, base + gh - 0.05, 0.75, gw + 0.1, 0.05, 1.5, 0.42, 0, 0);
}
function balconyAt(Ff, u, v, bw) {
  const iron = M.iron();
  bx(M.stone('#cfc2a6'), Ff, u, v, 0.5, bw, 0.16, 1.0);
  for (const s of [-1, 1]) put(BOX, M.stone('#cfc2a6'), Ff, u + s * (bw / 2 - 0.25), v - 0.25, 0.25, 0.18, 0.4, 0.4, 0.5, 0, 0);
  bx(iron, Ff, u, v + 1.0, 0.96, bw, 0.05, 0.05, 0, false);
  bx(iron, Ff, u, v + 0.15, 0.96, bw, 0.04, 0.04, 0, false);
  for (const s of [-1, 1]) bx(iron, Ff, u + (s * bw) / 2, v + 1.0, 0.5, 0.05, 0.05, 0.95, 0, false);
  const n = Math.floor(bw / 0.13);
  for (let k = 0; k <= n; k++) bx(iron, Ff, u - bw / 2 + (k * bw) / n, v + 0.58, 0.96, 0.022, 0.85, 0.022, 0, false);
  for (const s of [-1, 1]) for (let k = 1; k < 7; k++) bx(iron, Ff, u + (s * bw) / 2, v + 0.58, 0.96 - k * 0.135, 0.022, 0.85, 0.022, 0, false);
}

// Cephe ayrıntılı bina. Ön yüz yerel +z yönündedir; ry ile döndürülür.
function building(o) {
  const { x, z, w, d, h, ry = 0 } = o;
  const y0 = o.y || 0;
  const floors = o.floors || Math.max(1, Math.round((h - 0.6) / 3.4));
  const F = frameAt(x, y0, z, ry);
  const wall = o.wallMat || M.plaster(o.color || '#d9cdb5');
  const trim = M.plaster(o.trim || '#efe8da');
  place(wbox(wall, w, h, d, 3), F, 0, h / 2, 0);
  const pl = o.plinth ?? 0.9;
  if (pl) place(wbox(M.stone(o.plinthColor), w + 0.14, pl, d + 0.14, 2), F, 0, pl / 2, 0);
  if (o.roof !== 'none') {
    bx(trim, F, 0, h - 0.2, 0, w + 0.26, 0.4, d + 0.26);
    bx(trim, F, 0, h + 0.06, 0, w + 0.5, 0.14, d + 0.5);
  }
  const fh = (h - (o.roof === 'flat' ? 1.1 : 0.7)) / floors;
  for (let f = 1; f < floors; f++) bx(trim, F, 0, f * fh + 0.02, 0, w + 0.08, 0.16, d + 0.08);
  for (const face of o.faces || ['front']) facade(F, face, w, d, fh, floors, o);
  roof(F, w, d, h, o, wall);
  collide(x, z, w, d, ry);
}
function facade(F, face, w, d, fh, floors, o) {
  const ang = { front: 0, back: PI, left: -PI / 2, right: PI / 2 }[face];
  const fb = face === 'front' || face === 'back';
  const len = fb ? w : d, half = fb ? d / 2 : w / 2;
  const Ff = F.clone().multiply(new T.Matrix4().makeRotationY(ang)).multiply(new T.Matrix4().makeTranslation(0, 0, half));
  const n = Math.max(1, Math.round(len / (o.bay || 3.2))), bw = len / n;
  const mid = Math.floor(n / 2);
  for (let i = 0; i < n; i++) {
    const u = -len / 2 + (i + 0.5) * bw;
    for (let f = 0; f < floors; f++) {
      const ground = f === 0;
      if (ground && face === 'front' && i === mid && o.door !== false) { doorAt(Ff, u, Math.min(1.8, bw * 0.55), Math.min(fh * 0.82, 3.1), { canopy: o.canopy, trim: o.trim, door: o.doorColor }); continue; }
      if (ground && o.shops && face === 'front') { shopAt(Ff, u, bw, fh, { awning: G.r() < 0.6, sign: ['#2b2620', '#3d2a1f', '#22303a', '#4a1f18'][(G.r() * 4) | 0] }); continue; }
      const ww = Math.min(o.winW || 1.25, bw * 0.52), wh = fh * (o.winH || 0.56);
      const v = f * fh + (ground ? Math.max(fh * 0.3, (o.plinth ?? 0.9) + 0.3) : fh * 0.24);
      const balc = !ground && o.balcony?.includes(f) && (i === mid || (n > 4 && (i === 1 || i === n - 2)));
      windowAt(Ff, u, balc ? f * fh + 0.12 : v, ww, balc ? wh + (v - f * fh) - 0.12 : wh, {
        arch: (o.arch && ground) || o.archAll, pediment: o.pediment === f, shutters: o.shutters, frame: o.frameColor, trim: o.trim
      });
      if (balc) balconyAt(Ff, u, f * fh + 0.05, Math.min(bw * 0.8, 2.6));
    }
  }
  if (o.cumba && face === 'front') { // Anadolu evinde üst kata taşan cumba
    const cw = Math.min(3.4, len * 0.45), cd = 0.75, cy = fh * 1.5;
    place(wbox(M.plaster(o.color || '#ece5d6'), cw, fh * 0.98, cd, 3), Ff, 0, cy + 0.05, cd / 2);
    bx(M.wood('#6b4a2f'), Ff, 0, fh + 0.03, cd / 2, cw + 0.1, 0.12, cd + 0.1);
    for (const s of [-1, 0, 1]) put(BOX, M.wood('#6b4a2f'), Ff, s * (cw / 2 - 0.2), fh - 0.32, 0.3, 0.12, 0.7, 0.12, 0.75, 0, 0);
    for (const s of [-1, 0, 1]) windowAt(Ff, s * (cw / 3), fh + fh * 0.22, cw / 3 - 0.35, fh * 0.55, { frame: '#6b4a2f', trim: o.trim }, cd);
  }
}
function roof(F, w, d, h, o, wall) {
  const type = o.roof || 'hip';
  if (type === 'none') return;
  const ov = o.eave ?? 0.45;
  if (type === 'flat') {
    const trim = M.plaster(o.trim || '#efe8da');
    for (const [px, pz, pw, pd] of [[0, d / 2, w + 0.3, 0.3], [0, -d / 2, w + 0.3, 0.3], [w / 2, 0, 0.3, d], [-w / 2, 0, 0.3, d]]) bx(trim, F, px, h + 0.4, pz, pw, 0.8, pd);
    return;
  }
  const rm = o.roofMat || M.roof(o.roofColor || '#ffffff');
  if (type === 'mansard') {
    const sl = M.slate();
    place(new T.Mesh(roofGeo(w + 0.2, d + 0.2, 3.2, 0.9, 0.9), [sl, sl]), F, 0, h + 0.13, 0);
    place(new T.Mesh(roofGeo(w - 1.6, d - 1.6, 1.3, Math.min(w, d) / 2 - 1, Math.min(w, d) / 2 - 1), [sl, sl]), F, 0, h + 3.33, 0);
    const n = Math.max(1, Math.round(w / (o.bay || 3.2)));
    for (let i = 0; i < n; i++) { // çatı pencereleri
      const u = -w / 2 + (i + 0.5) * (w / n);
      bx(M.plaster(o.trim || '#efe8da'), F, u, h + 1.55, d / 2 - 0.35, 1.2, 1.7, 1.0);
      bx(G.night && G.r() < 0.3 ? M.glassLit() : M.glass(), F, u, h + 1.5, d / 2 + 0.16, 0.7, 1.05, 0.04, 0, false);
      bx(sl, F, u, h + 2.45, d / 2 - 0.35, 1.4, 0.14, 1.2);
    }
  } else {
    const W = w + ov * 2, D = d + ov * 2, rh = o.roofH || Math.min(w, d) * 0.34;
    const ix = type === 'gable' ? 0 : Math.min(W, D) / 2, iz = Math.min(W, D) / 2;
    place(new T.Mesh(roofGeo(W, D, rh, ix, type === 'gable' ? D / 2 : iz), [rm, type === 'gable' ? wall : rm]), F, 0, h + 0.13, 0);
    if (ov > 0.3) bx(M.wood('#5b4230'), F, 0, h + 0.06, 0, W - 0.1, 0.12, D - 0.1); // saçak altı
  }
  const nc = o.chimneys ?? 2;
  for (let k = 0; k < nc; k++) {
    const cx = (G.r() - 0.5) * w * 0.6, cz = (G.r() - 0.5) * d * 0.4;
    place(wbox(M.brick(), 0.6, 2.6, 0.6, 1), F, cx, h + 1.4, cz);
    bx(M.stone(), F, cx, h + 2.75, cz, 0.8, 0.12, 0.8);
  }
}

function blob(seed) {
  const geo = new T.SphereGeometry(0.5, 18, 14), p = geo.attributes.position, v = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 9 + seed) * Math.sin(v.y * 7 + seed * 2) * Math.sin(v.z * 8 + seed * 3);
    v.multiplyScalar(1 + n * 0.22 + Math.sin(v.y * 14 + seed) * 0.05);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}
function tree(x, z, s = 1, kind = 'yaprak') {
  const r = G.r, bark = M.bark(kind === 'zeytin' ? '#b8ad9c' : '#ffffff');
  const leaf = M.leaf(kind === 'zeytin' ? '#d4dcc6' : kind === 'cinar' ? '#c3cf9a' : G.night ? '#9aa680' : '#b8c08e');
  const th = (kind === 'zeytin' ? 1.4 : 2.6) * s, tr = (kind === 'zeytin' ? 0.22 : 0.17) * s;
  if (kind === 'zeytin') {
    put(CYL, bark, null, x, th / 2, z, tr * 2, th, tr * 2, 0.18, 0, 0.12);
    put(CYL, bark, null, x + 0.25 * s, th * 0.8, z, tr * 1.3, th * 0.8, tr * 1.3, 0, 0, -0.5);
  } else {
    cyl(bark, null, x, th / 2, z, tr, th);
    for (const a of [0.8, 2.9, 4.8]) put(CYL, bark, null, x + Math.cos(a) * 0.5 * s, th + 0.5 * s, z + Math.sin(a) * 0.5 * s, tr, 1.4 * s, tr, Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6);
  }
  const cy = kind === 'zeytin' ? th + 0.9 * s : th + 1.8 * s;
  const n = kind === 'zeytin' ? 5 : 6, R = kind === 'zeytin' ? 1.3 : 1.6;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * PI * 2 + r(), rr = (k ? 0.9 : 0) * s, sc = (R + r() * 0.7) * s * (k ? 1 : 1.3);
    const flat = kind === 'zeytin' ? 0.6 : 0.85;
    put(CROWNS[(r() * 3) | 0], leaf, null, x + Math.cos(a) * rr, cy + (r() - 0.3) * s * 0.9, z + Math.sin(a) * rr, sc * 1.7, sc * 1.7 * flat, sc * 1.7, 0, r() * 6, 0);
  }
  collide(x, z, tr * 2 + 0.2, tr * 2 + 0.2);
}
function sapling(x, z) {
  const bark = M.bark(), wood = M.wood('#8a6a48');
  cyl(bark, null, x, 1.3, z, 0.05, 2.6, CYL6);
  for (let k = 0; k < 3; k++) put(CROWNS[k], M.leaf('#b8c08e'), null, x + (k - 1) * 0.25, 2.6 + k * 0.2, z + (k % 2) * 0.2, 0.9, 0.8, 0.9);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * PI * 2; cyl(wood, null, x + Math.cos(a) * 0.35, 0.8, z + Math.sin(a) * 0.35, 0.035, 1.6, CYL6); }
  for (const y of [0.5, 1.4]) put(CYL, wood, null, x, y, z, 0.78, 0.04, 0.78);
  collide(x, z, 0.8, 0.8);
}
function lamp(x, z, o = {}) {
  const iron = M.iron(), h = o.h || 4.2, lit = G.night || o.lit;
  cyl(iron, null, x, 0.35, z, 0.14, 0.7);
  cyl(iron, null, x, h / 2, z, 0.06, h, CYL6);
  for (const y of [0.9, h - 0.4]) cyl(iron, null, x, y, z, 0.09, 0.08);
  bx(iron, null, x, h + 0.02, z, 0.5, 0.05, 0.5);
  put(CYL6, lit ? M.emit('#ffd59a', 3) : M.glass(), null, x, h + 0.33, z, 0.4, 0.55, 0.4, 0, 0, 0, false);
  put(CONE, iron, null, x, h + 0.75, z, 0.62, 0.35, 0.62);
  if (lit) G.lamps.push(Object.assign(V(x, h + 0.3, z), { i: o.i ?? 16, d: 24 }));
  collide(x, z, 0.3, 0.3);
}
function bench(x, z, ry = 0) {
  const F = frameAt(x, 0, z, ry), wood = M.wood('#9a7650'), iron = M.iron();
  for (let k = 0; k < 4; k++) bx(wood, F, 0, 0.45, -0.18 + k * 0.12, 1.8, 0.04, 0.1);
  for (let k = 0; k < 3; k++) bx(wood, F, 0, 0.62 + k * 0.13, -0.32, 1.8, 0.1, 0.04);
  for (const s of [-0.8, 0.8]) { bx(iron, F, s, 0.22, 0, 0.06, 0.44, 0.55); bx(iron, F, s, 0.7, -0.33, 0.06, 0.6, 0.05); }
  collide(x, z, 1.9, 0.8, ry);
}
function curbRect(x0, x1, z0, z1, h = 0.16) {
  const st = M.stone('#bdb3a0');
  slab(st, x1 - x0, h, 0.25, (x0 + x1) / 2, h / 2, z0, 2);
  slab(st, x1 - x0, h, 0.25, (x0 + x1) / 2, h / 2, z1, 2);
  slab(st, 0.25, h, z1 - z0, x0, h / 2, (z0 + z1) / 2, 2);
  slab(st, 0.25, h, z1 - z0, x1, h / 2, (z0 + z1) / 2, 2);
}
function sidewalk(x0, x1, z0, z1) {
  slab(M.slabs('#e6dccb'), x1 - x0, 0.15, z1 - z0, (x0 + x1) / 2, 0.075, (z0 + z1) / 2, 2.4);
  const edge = x0 < 0 ? x1 : x0;
  slab(M.stone('#b8ae9b'), 0.26, 0.17, z1 - z0, edge, 0.085, (z0 + z1) / 2, 2);
}
function hill(x, z, R, H, color = '#b4a47c') {
  const geo = new T.ConeGeometry(R, H, 48, 6, true), p = geo.attributes.position, r = G.r;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < H / 2 - 0.1 && y > -H / 2 + 0.1) { p.setX(i, p.getX(i) * (1 + (r() - 0.5) * 0.12)); p.setZ(i, p.getZ(i) * (1 + (r() - 0.5) * 0.12)); } }
  geo.computeVertexNormals();
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 30, uv.getY(i) * 8);
  const m = new T.Mesh(geo, M.grass(color));
  m.scale.y = 1; m.position.set(x, H / 2 - 0.2, z);
  m.receiveShadow = true; m.castShadow = true;
  G.group.add(m);
}
function ridge(z, w, H, color = '#9a9a82', x = 0) {
  const geo = new T.PlaneGeometry(w, 360, 160, 30).rotateX(-PI / 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), pz = p.getZ(i), t = clamp((180 - pz) / 360, 0, 1);
    const n = 0.55 + 0.3 * Math.sin(px * 0.006 + 1.3) + 0.18 * Math.sin(px * 0.019 + 0.4) + 0.08 * Math.sin(px * 0.05 + pz * 0.03);
    p.setY(i, H * n * Math.pow(Math.sin(t * PI * 0.5), 1.4));
  }
  geo.computeVertexNormals();
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 40, uv.getY(i) * 10);
  const m = new T.Mesh(geo, M.grass(color));
  m.position.set(x, -1, z - 180);
  m.receiveShadow = true;
  G.group.add(m);
}
function minaret(x, z, h = 22, y0 = 0) {
  const st = M.stone('#ddd3bf');
  place(wbox(st, 2.2, 2.6, 2.2, 2), null, x, y0 + 1.3, z);
  cyl(st, null, x, y0 + 2.6 + h / 2, z, 0.85, h);
  cyl(st, null, x, y0 + 2.6 + h * 0.72, z, 1.25, 0.35);
  for (let k = 0; k < 16; k++) { const a = (k / 16) * PI * 2; cyl(M.iron(), null, x + Math.cos(a) * 1.2, y0 + 3.15 + h * 0.72, z + Math.sin(a) * 1.2, 0.03, 0.9, CYL6); }
  cyl(st, null, x, y0 + 2.6 + h + 0.6, z, 0.7, 1.2);
  put(CONE, M.slate('#7d8590'), null, x, y0 + 2.6 + h + 3.2, z, 1.5, 4, 1.5);
  cyl(M.gold(), null, x, y0 + 2.6 + h + 5.6, z, 0.06, 1.2, CYL6);
}
function mosque(x, z, ry = 0, s = 1) {
  const F = frameAt(x, 0, z, ry), st = M.stone('#ddd3bf'), lead = M.slate('#8a929b');
  place(wbox(st, 16 * s, 9 * s, 16 * s, 2.5), F, 0, 4.5 * s, 0);
  cyl(st, F, 0, 9.6 * s, 0, 5.6 * s, 1.4 * s);
  put(HEMI, lead, F, 0, 10.3 * s, 0, 12 * s, 9 * s, 12 * s);
  cyl(M.gold(), F, 0, 15.6 * s, 0, 0.08, 1.4 * s, CYL6);
  bx(st, F, 0, 2.8 * s, 9.6 * s, 16 * s, 0.6 * s, 3.2 * s); // son cemaat yeri saçağı
  for (let k = 0; k < 5; k++) { cyl(st, F, -6.4 * s + k * 3.2 * s, 1.3 * s, 10.9 * s, 0.25 * s, 2.6 * s); put(HEMI, lead, F, -6.4 * s + k * 3.2 * s, 3.1 * s, 9.6 * s, 2.6 * s, 1.6 * s, 2.6 * s); }
  for (let k = -1; k <= 1; k++) windowAt(F.clone().multiply(new T.Matrix4().makeTranslation(0, 0, 8 * s)), k * 4 * s, 4 * s, 1.1 * s, 2.4 * s, { arch: true, trim: '#e7dfcd' });
  collide(x, z + 1.5 * s, 16 * s, 19 * s, ry);
  minaret(x + Math.cos(ry) * 9.5 * s + Math.sin(ry) * 7 * s, z - Math.sin(ry) * 9.5 * s + Math.cos(ry) * 7 * s, 22 * s);
}
function track(x, z0, z1, y = 0) {
  const len = z1 - z0, zc = (z0 + z1) / 2, iron = M.iron('#4a4540'), wood = M.wood('#5e4b3a');
  slab(M.gravel('#8a8070'), 3.6, 0.3, len, x, y + 0.15, zc, 2, { cast: false });
  for (const s of [-0.72, 0.72]) { bx(iron, null, x + s, y + 0.42, zc, 0.08, 0.14, len); bx(iron, null, x + s, y + 0.36, zc, 0.16, 0.03, len, 0, false); }
  for (let zz = z0 + 0.3; zz < z1; zz += 0.68) bx(wood, null, x, y + 0.33, zz, 2.5, 0.12, 0.24, 0, false);
}
function painting3d(F, u, v, w, h, kind, z0 = 0) {
  const gold = M.gold(), b = Math.max(0.09, w * 0.08);
  bx(gold, F, u, v, z0 + 0.04, w + 2 * b, h + 2 * b, 0.08);
  bx(M.paint('#6f5326'), F, u, v, z0 + 0.09, w + b * 0.5, h + b * 0.5, 0.03, 0, false);
  put(BOX, M.canvas(kind), F, u, v, z0 + 0.11, w, h, 0.01, 0, 0, 0, false);
  bx(M.paint('#efe6d4'), F, u + w / 2 - 0.12, v - h / 2 - b - 0.14, z0 + 0.02, 0.24, 0.12, 0.02, 0, false); // künye etiketi
}
function room(x0, x1, z0, z1, h, o) {
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  plane(o.floor, w, d, o.floorS || 2.4, cx, cz, 0);
  slab(o.ceil, w, 0.3, d, cx, h + 0.15, cz, 3, { cast: false });
  for (const [x, z, sw, sd] of [[cx, z0 - 0.15, w + 0.6, 0.3], [cx, z1 + 0.15, w + 0.6, 0.3], [x0 - 0.15, cz, 0.3, d], [x1 + 0.15, cz, 0.3, d]])
    slab(o.wall, sw, h, sd, x, h / 2, z, 2.4, { cast: false });
  G.bounds = [x0 + 0.4, x1 - 0.4, z0 + 0.4, z1 - 0.4];
}
// Duvarın oda içine bakan yüzü için çerçeve (iç cephe öğeleri buna göre yerleşir).
const wallFrame = (side, x0, x1, z0, z1) => ({
  n: frameAt((x0 + x1) / 2, 0, z0, 0), s: frameAt((x0 + x1) / 2, 0, z1, PI),
  w: frameAt(x0, 0, (z0 + z1) / 2, PI / 2), e: frameAt(x1, 0, (z0 + z1) / 2, -PI / 2)
})[side];

// =====================================================================
// Mekânlar
// =====================================================================
const BUILD = {
  // 1930'lar Ankara, Ulus: meydan, taş iş hanları, anıt, uzakta kale.
  ulus(p) {
    dayEnv({ fogFar: 620 });
    if (p.yakin) return ulusCadde();
    const r = G.r;
    plane(M.dirt('#cdb894'), 900, 900, 5);
    plane(M.cobble('#d8cfbf'), 130, 130, 2.2, 0, 0, 0.01);
    plane(M.slabs('#f0e8d8'), 62, 62, 2.6, 0, 0, 0.16);
    slab(M.stone('#cfc4ad'), 62.4, 0.16, 62.4, 0, 0.07, 0, 2, { cast: false });
    curbRect(-31.2, 31.2, -31.2, 31.2, 0.2);
    // anıt
    const st = M.stone('#cdbfa2');
    slab(st, 10, 0.5, 10, 0, 0.4, -4); slab(st, 8, 0.5, 8, 0, 0.9, -4); slab(st, 3.4, 4.6, 5.2, 0, 3.45, -4, 1.5);
    bx(st, null, 0, 5.9, -4, 3.9, 0.3, 5.7);
    const br = M.bronze();
    bx(br, null, 0, 7.4, -4, 1.0, 1.1, 2.7); // at gövdesi
    for (const [lx, lz] of [[-0.3, -5], [0.3, -5], [-0.3, -3], [0.3, -3]]) cyl(br, null, lx, 6.5, lz, 0.1, 1.2, CYL6);
    put(BOX, br, null, 0, 8.2, -5.4, 0.5, 1.0, 0.6, 0.6, 0, 0);
    cyl(br, null, 0, 8.5, -3.8, 0.3, 1.3); put(SPH, br, null, 0, 9.35, -3.8, 0.42, 0.42, 0.42);
    collide(0, -4, 10, 10);
    for (const [lx, lz] of [[-5.5, 1.5], [5.5, 1.5], [-5.5, -9.5], [5.5, -9.5]]) lamp(lx, lz, { h: 4.8 });
    // kuzey: büyük taş han
    building({ x: 0, z: -48, w: 34, d: 14, h: 14, floors: 3, wallMat: M.stone('#e0d1b0'), trim: '#efe5d0', arch: true, archAll: false, pediment: 1, roof: 'hip', roofH: 4, bay: 3.4, canopy: true, plinth: 1.2 });
    building({ x: -30, z: -47, w: 22, d: 13, h: 11, floors: 3, color: '#e6d2ac', roof: 'hip', shutters: null, bay: 3.2 });
    building({ x: 30, z: -47, w: 22, d: 13, h: 12, floors: 3, color: '#dcc8a8', roof: 'hip', arch: true, bay: 3.2 });
    // batı ve doğu
    building({ x: -48, z: -20, w: 24, d: 13, h: 11, ry: PI / 2, floors: 3, color: '#eadbc0', roof: 'hip', bay: 3.2 });
    building({ x: -48, z: 8, w: 22, d: 13, h: 9.5, ry: PI / 2, floors: 2, wallMat: M.stone('#d9c7a2'), roof: 'hip', arch: true, bay: 3.4 });
    building({ x: -47, z: 34, w: 20, d: 12, h: 10, ry: PI / 2, floors: 3, color: '#e3cfb0', roof: 'hip' });
    building({ x: 48, z: -24, w: 30, d: 13, h: 12, ry: -PI / 2, floors: 3, color: '#e8d8bb', roof: 'flat', bay: 3, winW: 1.5 });
    building({ x: 48, z: 26, w: 28, d: 13, h: 10, ry: -PI / 2, floors: 3, color: '#dbc6a4', roof: 'hip' });
    // güney: eski şehrin alçak evleri, arkada kale tepesi
    for (let k = 0; k < 7; k++) {
      const hx = -54 + k * 17 + r() * 4;
      building({ x: hx, z: 52 + r() * 6, w: 10 + r() * 4, d: 9, h: 6.5, ry: PI, floors: 2, color: ['#efe6d3', '#e8d6b6', '#e2cfae'][k % 3], roof: 'hip', eave: 0.7, cumba: k % 2 === 0, shutters: '#7a5a3c', bay: 3, chimneys: 1 });
    }
    hill(-30, 230, 150, 60, '#c2b083');
    hill(60, 260, 110, 38, '#bba97c');
    const castle = (cx, cy, cz) => {
      const cst = M.stone('#b4a68c');
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * PI * 2, a2 = ((k + 1) / 12) * PI * 2, R = 24;
        const x1 = cx + Math.cos(a) * R, z1 = cz + Math.sin(a) * R, x2 = cx + Math.cos(a2) * R, z2 = cz + Math.sin(a2) * R;
        const len = Math.hypot(x2 - x1, z2 - z1), ang = Math.atan2(-(z2 - z1), x2 - x1);
        place(wbox(cst, len, 7, 2.4, 2.5), null, (x1 + x2) / 2, cy + 3.5, (z1 + z2) / 2, { ry: ang });
        const F = frameAt((x1 + x2) / 2, cy + 7, (z1 + z2) / 2, ang);
        for (let m = -4; m <= 4; m++) bx(cst, F, m * (len / 9), 0.5, 0, 0.8, 1, 2.4);
        cyl(cst, null, x1, cy + 5, z1, 2.6, 10);
        for (let m = 0; m < 8; m++) { const b = (m / 8) * PI * 2; bx(cst, null, x1 + Math.cos(b) * 2.4, cy + 10.5, z1 + Math.sin(b) * 2.4, 0.9, 1, 0.9); }
      }
    };
    castle(-30, 58, 230);
    for (let k = 0; k < 14; k++) { // yamaçtaki evler
      const hx = -30 + (r() - 0.5) * 170, hz = 150 + r() * 50;
      const hy = Math.max(0, 60 * (1 - Math.hypot(hx + 30, hz - 230) / 150)) - 0.4;
      building({ x: hx, z: hz, y: hy, w: 8 + r() * 3, d: 7, h: 5.5, ry: PI + (r() - 0.5) * 0.4, floors: 2, color: '#ece2cc', roof: 'hip', eave: 0.6, chimneys: 1, plinth: 0.6 });
    }
    mosque(110, 140, PI, 1);
    for (let k = -2; k <= 2; k++) { sapling(k * 12, 30.2); sapling(k * 12 + 6, -30.2); }
    for (const zz of [-24, -12, 12, 24]) { sapling(-30.2, zz); sapling(30.2, zz); }
    G.anchors = { kale: V(-30, 70, 230), han: V(0, 9, -40.6), cadde: V(38, 0.2, 0) };
    G.start = [0, 22, 0];
    G.bounds = [-40, 44, -39, 44];
    G.shadowSpan = 75;
  },
  // Şirketin bulunduğu cadde: kaldırım, korumalı fidanlar, yeni yapılar.
  kasaba(p) {
    dayEnv({ fogNear: 160, fogFar: 1100 });
    const r = G.r;
    plane(M.grass('#c4b98a'), 1400, 1400, 5);
    ridge(-380, 1800, 190, '#a7a58a');
    if (p.zeytin) return zeytinlik();
    plane(M.cobble('#e0d4c0'), 10, 110, 2, 0, 4, 0.02);
    plane(M.cobble('#e0d4c0'), 34, 28, 2, 0, -52, 0.02);
    plane(M.dirt('#cbb38c'), 4, 60, 3, 0, 84, 0.015);
    const cols = ['#f1ebde', '#ece0c6', '#e9d9bd', '#f4efe4'];
    for (let k = 0; k < 6; k++) {
      const zz = 46 - k * 12.5;
      for (const s of [-1, 1]) {
        const w = 10 + r() * 2.5, d = 8.5;
        building({ x: s * (5 + d / 2 + 0.2), z: zz + (r() - 0.5) * 1.5, w, d, h: 6.6, ry: -s * PI / 2, floors: 2, color: cols[(k + (s > 0)) % 4], roof: 'hip', eave: 0.75, roofH: 2.4, cumba: (k + (s > 0)) % 2 === 0, shutters: ['#6d4b30', '#5a5e48', '#7a5a3c'][k % 3], bay: 3.2, winW: 0.95, winH: 0.6, plinth: 1.1, plinthColor: '#c9bda4', chimneys: 1, trim: '#f3ede0', doorColor: '#5e3c22' });
      }
    }
    mosque(0, -72, 0, 0.85);
    tree(-10, -46, 1.9, 'cinar');
    bench(-10, -42.5, PI);
    // çeşme
    const st = M.stone('#d6cab2');
    slab(st, 3.2, 2.8, 1.0, 11, 1.4, -48); bx(st, null, 11, 2.95, -48, 3.6, 0.3, 1.3);
    put(ARCH, M.paint('#3a332b'), null, 11, 1.6, -47.48, 1.2, 1.2, 0.04, 0, 0, 0, false);
    bx(M.paint('#3a332b'), null, 11, 1.1, -47.49, 1.2, 1.0, 0.03, 0, false);
    slab(st, 2.2, 0.5, 0.8, 11, 0.25, -47.1);
    collide(11, -47.8, 3.4, 1.8);
    for (let k = 0; k < 60; k++) { const a = r() * PI * 2, R = 30 + r() * 90; const tx_ = Math.cos(a) * R, tz = Math.sin(a) * R; if (Math.abs(tx_) > 16) tree(tx_, tz, 0.9 + r() * 0.5, 'zeytin'); }
    G.anchors = { cami: V(0, 8, -66), dag: V(-180, 120, -470), patika: V(0, 0.2, 58) };
    G.start = [0, 44, 0];
    G.bounds = [-16, 16, -60, 62];
    G.shadowSpan = 80; G.shadowAt = [0, 0];
  },
  // Tiergarten: çakıllı ağaçlı yol, sonunda Zafer Sütunu ve Reichstag.
  park() {
    dayEnv({ fogFar: 480 });
    const r = G.r;
    plane(M.grass('#b8bc8c'), 900, 900, 4);
    plane(M.gravel('#e6dcc6'), 14, 190, 3, 0, -32, 0.02);
    const circle = new T.Mesh(new T.CircleGeometry(28, 64).rotateX(-PI / 2), M.gravel('#e6dcc6'));
    circle.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 18; });
    circle.position.set(0, 0.025, -152); circle.receiveShadow = true; G.group.add(circle);
    for (const s of [-1, 1]) for (let zz = 56; zz > -122; zz -= 6) bx(M.leaf('#8f9a6a'), null, s * 8.1, 0.5, zz, 0.9, 1.0, 4.6);
    for (const s of [-1, 1]) for (let zz = 52; zz > -122; zz -= 10) tree(s * 11.5, zz + r() * 2, 1.25 + r() * 0.3);
    for (let k = 0; k < 150; k++) {
      const tx_ = (r() < 0.5 ? -1 : 1) * (17 + r() * 110), tz = 70 - r() * 220;
      tree(tx_, tz, 1 + r() * 0.6);
    }
    for (let zz = 40; zz > -120; zz -= 20) { bench(-7.2, zz, PI / 2); bench(7.2, zz - 10, -PI / 2); lamp(-7.3, zz - 10); lamp(7.3, zz); }
    // Zafer Sütunu
    const stn = M.stone('#d6c6a6'), red = M.stone('#a2645a');
    slab(stn, 13, 2, 13, 0, 1, -152); slab(red, 9.5, 2.6, 9.5, 0, 3.3, -152);
    cyl(red, null, 0, 8.4, -152, 3.6, 7.6);
    for (let k = 0; k < 16; k++) { const a = (k / 16) * PI * 2; cyl(stn, null, Math.cos(a) * 4.35, 8.4, -152 + Math.sin(a) * 4.35, 0.32, 7.6); }
    cyl(stn, null, 0, 12.6, -152, 4.9, 0.8);
    cyl(stn, null, 0, 28, -152, 1.6, 30);
    for (const y of [18, 25, 32]) cyl(M.gold(), null, 0, y, -152, 1.85, 1);
    bx(stn, null, 0, 43.6, -152, 4, 1.2, 4);
    const gold = M.gold();
    put(CONE, gold, null, 0, 46.6, -152, 1.8, 4.8, 1.8);
    put(SPH, gold, null, 0, 49.3, -152, 0.9, 0.9, 0.9);
    for (const s of [-1, 1]) put(BOX, gold, null, s * 1.2, 48.2, -152.3, 0.2, 3.4, 1.6, 0, 0, s * 0.45);
    collide(0, -152, 13, 13);
    // Reichstag
    const rs = M.stone('#cbbb9b');
    slab(rs, 136, 26, 78, 0, 13, -262, 4);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) slab(rs, 16, 36, 16, sx * 60, 18, -262 + sz * 31, 4);
    for (let k = 0; k < 6; k++) cyl(rs, null, -12.5 + k * 5, 10, -221.5, 1.1, 16);
    slab(rs, 34, 3, 6, 0, 19.5, -221.5, 3);
    put(BOX, rs, null, -9, 23, -221.5, 19, 1.4, 6, 0, 0, 0.32); put(BOX, rs, null, 9, 23, -221.5, 19, 1.4, 6, 0, 0, -0.32);
    cyl(rs, null, 0, 31, -262, 15, 10);
    put(HEMI, mat('dome', () => std({ color: '#6d7a80', roughness: 0.35, metalness: 0.7, wireframe: false })), null, 0, 36, -262, 30, 22, 30);
    G.anchors = { sutun: V(0, 36, -152), agaclar: V(-12.5, 5, 6), cikis: V(0, 0.2, 54) };
    G.start = [0, 40, 0];
    G.bounds = [-7.6, 7.6, -124, 58];
    G.shadowSpan = 90; G.shadowAt = [0, -30];
  },
  // Berlin caddesi: beş katlı cepheler, vitrinler, tramvay rayları; gece hâli de var.
  cadde(p) {
    G.night ? nightEnv() : dayEnv({ fogFar: 420 });
    const r = G.r;
    plane(M.setts(G.night ? '#b8b0a6' : '#d8d0c4'), 16, 420, 1.6, 0, 0, 0.01);
    for (const s of [-1, 1]) sidewalk(s < 0 ? -13 : 7, s < 0 ? -7 : 13, -210, 210);
    for (const x of [-2.92, -1.48, 1.48, 2.92]) bx(M.iron('#6b655c'), null, x, 0.03, 0, 0.09, 0.05, 420, 0, false);
    const cols = ['#e2d6bf', '#d6c8ad', '#e8ddc9', '#cdbfa6', '#ddd0b6', '#c9b89a'];
    for (const s of [-1, 1]) {
      let zz = 200;
      while (zz > -200) {
        const w = 15 + r() * 6, h = 18 + r() * 3.5, zc = zz - w / 2;
        if (!(zc < -70 && zc > -92)) building({ x: s * (13 + 7), z: zc, w, d: 14, h, ry: -s * PI / 2, floors: 5, color: cols[(r() * cols.length) | 0], trim: '#efe6d4', roof: 'mansard', shops: true, balcony: [1, 2], pediment: 1, bay: 3.1, plinth: 0, chimneys: 2 });
        zz -= w;
      }
    }
    for (let zz = 190; zz > -200; zz -= 18) { lamp(-7.4, zz, { h: 5 }); lamp(7.4, zz - 9, { h: 5 }); }
    // ilan sütunu
    const lx = 9.8, lz = -10;
    cyl(M.paint('#2f3a33'), null, lx, 0.25, lz, 0.82, 0.5);
    put(CYL, M.affiche(), null, lx, 1.95, lz, 1.4, 2.9, 1.4);
    cyl(M.paint('#2f3a33'), null, lx, 3.5, lz, 0.85, 0.2);
    put(HEMI, M.paint('#2f3a33'), null, lx, 3.6, lz, 1.6, 0.7, 1.6);
    collide(lx, lz, 1.5, 1.5);
    if (G.night) { // kabarenin girişi
      const F = frameAt(-13, 0, -14, PI / 2);
      bx(M.emit('#ffcf8a', 2.4), F, 0, 4.0, 0.25, 5, 0.7, 0.3);
      bx(M.iron(), F, 0, 3.4, 1.4, 6, 0.1, 2.8);
      for (let k = -5; k <= 5; k++) put(SPH, M.emit('#ffe2b0', 3), F, k * 0.5, 3.3, 2.75, 0.12, 0.12, 0.12, 0, 0, 0, false);
      G.lamps.push(Object.assign(V(-11, 3, -14), { i: 40, d: 18, c: '#ffb96a' }));
      G.anchors = { cephe: V(13, 9, -28), kapi: V(-11.4, 0.2, -14) };
      G.start = [-5, -4, 0.5];
    } else {
      G.anchors = { cephe: V(-13, 10, -26), park: V(0, 0.2, -64) };
      G.start = [0, 10, 0];
    }
    G.bounds = [-12.6, 12.6, -190, 190];
    G.shadowSpan = 60; G.shadowAt = [0, -10];
  },
  // Sergi salonu: parke, lambri, tepe ışığı, yaldız çerçeveli tablolar.
  galeri(p) {
    indoorEnv({ exposure: 1.05 });
    G.hemi = 0.9; G.sunI = 1.4;
    const X0 = -8, X1 = 8, Z0 = -14, Z1 = 14, H = 6.2;
    room(X0, X1, Z0, Z1, H, { floor: M.parquet('#d9c2a0'), wall: M.plaster('#c8c4ae'), ceil: M.plaster('#ece4d2') });
    const wood = M.wood('#7a5a3c'), trim = M.plaster('#efe8d8');
    for (const side of ['n', 's', 'w', 'e']) {
      const F = wallFrame(side, X0, X1, Z0, Z1), len = side === 'n' || side === 's' ? 16 : 28;
      bx(wood, F, 0, 0.55, 0.03, len, 1.1, 0.06, 0, false);
      bx(wood, F, 0, 1.12, 0.06, len, 0.08, 0.12, 0, false);
      bx(trim, F, 0, 3.9, 0.04, len, 0.1, 0.08, 0, false);
      bx(trim, F, 0, H - 0.2, 0.12, len, 0.4, 0.24, 0, false);
    }
    // tepe ışığı ve kasetler
    bx(M.emit('#f6eedc', 1.1), null, 0, H + 0.02, 0, 7, 0.05, 20, 0, false);
    for (let k = -5; k <= 5; k++) bx(trim, null, 0, H - 0.1, k * 2, 7.4, 0.2, 0.18, 0, false);
    for (const s of [-1, 1]) bx(trim, null, s * 3.6, H - 0.1, 0, 0.18, 0.2, 20.4, 0, false);
    // portre
    const N = wallFrame('n', X0, X1, Z0, Z1);
    painting3d(N, 0, 2.5, 1.5, 2.0, 'portre');
    for (const s of [-1, 1]) { cyl(M.gold(), null, s * 1.2, 0.5, -12.4, 0.05, 1.0, CYL6); put(SPH, M.gold(), null, s * 1.2, 1.04, -12.4, 0.12, 0.12, 0.12); bx(M.gold(), null, s * 1.2, 0.03, -12.4, 0.36, 0.05, 0.36); }
    put(CYL, M.velvet('#ffffff'), null, 0, 0.9, -12.4, 0.05, 2.4, 0.05, 0, 0, PI / 2);
    collide(0, -12.4, 2.6, 0.4);
    const spot = new T.SpotLight('#ffe7c4', 60, 12, 0.36, 0.6, 1.4);
    spot.position.set(0, 5.6, -9); spot.target.position.set(0, 2.5, -14); G.lights.push(spot, spot.target);
    painting3d(N, -5, 2.4, 1.6, 1.2, 'manzara'); painting3d(N, 5, 2.4, 1.2, 1.5, 'natur');
    const Wf = wallFrame('w', X0, X1, Z0, Z1), Ef = wallFrame('e', X0, X1, Z0, Z1), Sf = wallFrame('s', X0, X1, Z0, Z1);
    [['manzara2', 1.8, 1.3], ['soyut', 1.3, 1.7], ['natur', 1.2, 1.5], ['manzara', 2.0, 1.4]].forEach(([k, w, h], i) => painting3d(Wf, -9 + i * 6, 2.5, w, h, k));
    [['soyut2', 1.4, 1.8], ['manzara', 1.8, 1.2], ['soyut', 1.2, 1.2], ['manzara2', 1.6, 1.2]].forEach(([k, w, h], i) => painting3d(Ef, -9 + i * 6, 2.5, w, h, k));
    painting3d(Sf, -5, 2.4, 1.6, 1.2, 'manzara2'); painting3d(Sf, 5, 2.4, 1.2, 1.6, 'soyut2');
    // kapı
    bx(M.paint('#2a221b'), Sf, 0, 1.6, 0.02, 2.2, 3.2, 0.04, 0, false);
    for (const s of [-1, 1]) bx(trim, Sf, s * 1.25, 1.65, 0.08, 0.3, 3.3, 0.16);
    bx(trim, Sf, 0, 3.4, 0.1, 3, 0.35, 0.2);
    for (const zz of [-2, 5]) { // banklar
      const F = frameAt(0, 0, zz);
      bx(M.velvet('#a3453a'), F, 0, 0.47, 0, 0.8, 0.12, 2.8);
      bx(wood, F, 0, 0.39, 0, 0.86, 0.06, 2.9);
      for (const sx of [-0.33, 0.33]) for (const sz of [-1.3, 1.3]) bx(wood, F, sx, 0.19, sz, 0.08, 0.38, 0.08);
      collide(0, zz, 1, 3);
    }
    for (const zz of [-8, 0, 8]) G.lamps.push(Object.assign(V(0, 5.4, zz), { i: 14, d: 18, c: '#fff0d8' }));
    G.anchors = { portre: V(0, 2.5, -13.7), tablolar: V(-7.7, 2.5, -3), 'portre-on': V(0, 0.2, -7.5), salon: V(0, 0.2, 6.8) };
    G.start = p.yakin ? [0, -9.8, 0] : [0, 10.5, 0];
    G.shadowSpan = 18; G.shadowAt = [0, 0];
  },
  // Atlantik: sahne, kadife perdeler, yuvarlak masalar, bar.
  kabare() {
    indoorEnv({ exposure: 1.15 });
    G.hemi = 0.28; G.sunI = 0.35; G.maxLamps = 12;
    const X0 = -11, X1 = 11, Z0 = -10, Z1 = 10, H = 5.6;
    room(X0, X1, Z0, Z1, H, { floor: M.wood('#6a4a32'), wall: M.wallpaper('#ffffff'), ceil: M.plaster('#4a3626') });
    G.bounds = [X0 + 0.5, X1 - 0.5, -3.6, Z1 - 0.5];
    const dark = M.wood('#4a3020'), vel = M.velvet('#ffffff'), gold = M.gold();
    for (const side of ['s', 'w', 'e']) { const F = wallFrame(side, X0, X1, Z0, Z1), len = side === 's' ? 22 : 20; bx(dark, F, 0, 0.6, 0.03, len, 1.2, 0.06, 0, false); bx(gold, F, 0, 1.22, 0.05, len, 0.05, 0.08, 0, false); }
    // sahne
    slab(M.wood('#5b3b26'), 17, 0.9, 6.2, 0, 0.45, -7);
    bx(gold, null, 0, 0.88, -3.9, 17, 0.06, 0.08, 0, false);
    for (let k = -8; k <= 8; k++) put(SPH, M.emit('#ffe0a8', 3), null, k, 0.95, -4.05, 0.12, 0.12, 0.12, 0, 0, 0, false);
    for (const s of [-1, 1]) { slab(M.plaster('#6b4a34'), 1.2, H, 1.0, s * 9.1, H / 2, -4.2); bx(gold, null, s * 8.5, H / 2, -3.7, 0.08, H, 0.08, 0, false); }
    slab(M.plaster('#6b4a34'), 19.4, 1.1, 1.0, 0, H - 0.55, -4.2);
    for (const s of [-1, 1]) for (let k = 0; k < 12; k++) cyl(vel, null, s * (5.4 + k * 0.25), 0.9 + 2.0, -4.6 - (k % 2) * 0.12, 0.17, 4.0);
    for (let k = 0; k < 34; k++) cyl(vel, null, -8.3 + k * 0.5, H - 1.5, -4.75, 0.2, 1.0);
    bx(vel, null, 0, 2.9, -9.85, 16, 4.6, 0.1);
    // kuyruklu piyano
    const pf = frameAt(-4.5, 0.9, -7.2, 0.5), lac = M.paint('#111014');
    bx(lac, pf, 0, 0.75, 0, 1.5, 0.35, 2.0); put(CYL, lac, pf, 0.25, 0.75, -0.7, 1.4, 0.35, 1.0);
    for (const [lx, lz] of [[-0.6, 0.8], [0.6, 0.8], [0, -0.9]]) bx(lac, pf, lx, 0.3, lz, 0.1, 0.6, 0.1);
    bx(M.paint('#f0ead8'), pf, 0, 0.62, 1.02, 1.3, 0.06, 0.14);
    cyl(M.iron(), null, 1.2, 1.7, -5.6, 0.02, 1.6, CYL6); put(SPH, M.iron(), null, 1.2, 2.55, -5.6, 0.12, 0.16, 0.12);
    const spot = new T.SpotLight('#ffd9a0', 120, 18, 0.42, 0.5, 1.4);
    spot.position.set(0, 5.2, 4); spot.target.position.set(0, 1.2, -7); spot.castShadow = false; G.lights.push(spot, spot.target);
    // masalar
    const cloth = M.plaster('#f0e6d4'), iron = M.iron();
    for (const zz of [-1.6, 2.4, 6.4]) for (const xx of [-7.5, -3.7, 0, 3.7, 7.5]) {
      if (xx === 0 && zz === 6.4) continue;
      if (xx === 7.5 && zz > 0) continue;
      const tx_ = xx + (G.r() - 0.5) * 0.4, tz = zz + (G.r() - 0.5) * 0.4;
      cyl(iron, null, tx_, 0.37, tz, 0.05, 0.74, CYL6); cyl(iron, null, tx_, 0.02, tz, 0.28, 0.04);
      cyl(cloth, null, tx_, 0.76, tz, 0.5, 0.04); put(CYL, cloth, null, tx_, 0.66, tz, 1.04, 0.2, 1.04);
      cyl(M.gold(), null, tx_, 0.88, tz, 0.06, 0.2, CYL6);
      put(CONE, M.emit('#ffb867', 1.6), null, tx_, 1.07, tz, 0.3, 0.22, 0.3, 0, 0, 0, false);
      for (let c = 0; c < 3; c++) {
        const a = (c / 3) * PI * 2 + G.r(), cx = tx_ + Math.cos(a) * 0.85, cz = tz + Math.sin(a) * 0.85;
        const CF = frameAt(cx, 0, cz, -a - PI / 2), bw = M.wood('#3a2416');
        put(CYL, bw, CF, 0, 0.46, 0, 0.44, 0.05, 0.44);
        for (const [lx, lz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) bx(bw, CF, lx, 0.23, lz, 0.035, 0.46, 0.035);
        bx(bw, CF, 0, 0.75, 0.21, 0.4, 0.5, 0.04);
      }
      collide(tx_, tz, 1.1, 1.1);
    }
    // bar
    const bf = frameAt(9.8, 0, 3.2, -PI / 2);
    place(wbox(dark, 8, 1.1, 1.0, 1.5), bf, 0, 0.55, 0.3);
    bx(M.stone('#2a2522'), bf, 0, 1.12, 0.3, 8.2, 0.06, 1.15);
    for (const y of [1.6, 2.2, 2.8]) bx(dark, bf, 0, y, -0.95, 7.6, 0.05, 0.3);
    for (let k = 0; k < 40; k++) {
      const y = [1.6, 2.2, 2.8][k % 3] + 0.17, u = -3.6 + (k / 40) * 7.2;
      put(CYL6, mat('bottle' + (k % 4), () => std({ color: ['#3d5a3a', '#6b3a1e', '#2a3a4a', '#a88a4a'][k % 4], roughness: 0.15, metalness: 0.3 })), bf, u, y, -0.95, 0.1, 0.3, 0.1);
    }
    collide(9.8, 3.2, 1.6, 8);
    for (const [x, z] of [[-4, 2], [4, 2], [-4, 7], [4, 7]]) {
      cyl(M.gold(), null, x, H - 0.3, z, 0.02, 0.6, CYL6);
      for (let k = 0; k < 6; k++) { const a = (k / 6) * PI * 2; put(SPH, M.emit('#ffd8a0', 2.6), null, x + Math.cos(a) * 0.4, H - 0.75, z + Math.sin(a) * 0.4, 0.14, 0.14, 0.14, 0, 0, 0, false); }
      cyl(M.gold(), null, x, H - 0.72, z, 0.45, 0.04);
      G.lamps.push(Object.assign(V(x, H - 0.9, z), { i: 9, d: 14, c: '#ffc78a' }));
    }
    for (const s of [-1, 1]) for (const zz of [-1, 5]) { G.lamps.push(Object.assign(V(s * 10.5, 2.4, zz), { i: 3, d: 6, c: '#ffb070' })); put(HEMI, M.emit('#ffc27a', 2), null, s * 10.85, 2.3, zz, 0.4, 0.3, 0.2, 0, 0, s * PI / 2, false); }
    // giriş kapısı
    const Sf = wallFrame('s', X0, X1, Z0, Z1);
    bx(M.wood('#3a2416'), Sf, 0, 1.3, 0.04, 2, 2.6, 0.06, 0, false);
    bx(gold, Sf, 0, 2.75, 0.06, 2.4, 0.12, 0.08, 0, false);
    put(BOX, M.emit('#ffe0b0', 2.5), Sf, 0, 3.05, 0.06, 1.2, 0.22, 0.04, 0, 0, 0, false);
    G.anchors = { sahne: V(0, 2.6, -7), masalar: V(-3.7, 1.3, 2.4), kapi: V(0, 0.2, 9.1) };
    G.start = [0, 6.8, 0];
    G.shadowSpan = 16; G.shadowAt = [0, 0];
  },
  // Ankara Garı: 1937 binası (cephe) ya da peron.
  gar(p) {
    dayEnv({ fogFar: 520 });
    if (p.peron) return peron();
    const r = G.r, stn = M.stone('#ddd0b4'), trim = M.plaster('#efe6d2');
    plane(M.dirt('#c9b58e'), 900, 900, 5);
    plane(M.slabs('#ece3d2'), 150, 46, 2.6, 0, 12, 0.02);
    plane(M.cobble('#d4cab8'), 220, 14, 2, 0, 42, 0.015);
    curbRect(-75, 75, -11, 35, 0.14);
    // orta kütle
    slab(stn, 27, 18, 16, 0, 9, -18, 3);
    for (let k = 0; k < 9; k++) slab(stn, 0.7, 13.2, 0.9, -11.2 + k * 2.8, 7.8, -9.6, 1.5);
    for (let k = 0; k < 8; k++) bx(M.glass(), null, -9.8 + k * 2.8, 7.8, -9.97, 2.1, 12.6, 0.05, 0, false);
    for (let k = 0; k < 8; k++) for (let m = 1; m < 6; m++) bx(M.iron(), null, -9.8 + k * 2.8, 1.5 + m * 2.1, -9.92, 2.1, 0.06, 0.06, 0, false);
    slab(stn, 27.6, 3.4, 1.2, 0, 16.2, -9.4, 2);
    put(CYL, M.clock(), null, 0, 16.2, -8.75, 2.6, 0.1, 2.6, PI / 2, 0, 0);
    cyl(M.iron(), null, 0, 16.2, -8.8, 1.42, 0.06);
    slab(trim, 22, 0.45, 5.4, 0, 4.4, -7.2, 2);
    for (let k = 0; k < 3; k++) slab(stn, 18 - k * 0.6, 0.18, 1.2 - k * 0.3, 0, 0.09 + k * 0.18, -8.6 - k * 0.25, 2);
    collide(0, -18, 27, 16);
    // kanatlar
    for (const s of [-1, 1]) building({ x: s * 39, z: -16, w: 52, d: 12, h: 10.5, floors: 2, wallMat: M.plaster('#e6dac0'), trim: '#efe6d2', roof: 'flat', bay: 2.6, winW: 1.7, winH: 0.5, door: false, plinth: 1.0, chimneys: 0 });
    for (const s of [-1, 1]) {
      cyl(M.paint('#efeae0'), null, s * 11, 8, 4, 0.1, 16, CYL6);
      put(BOX, M.paint('#b3261e'), null, s * 11 + 1.3, 14.6, 4, 2.6, 1.7, 0.03, 0, 0, 0, true);
      collide(s * 11, 4, 0.4, 0.4);
    }
    for (let xx = -66; xx <= 66; xx += 12) if (Math.abs(xx) > 14) { tree(xx, 30, 0.9 + r() * 0.3); }
    for (const xx of [-24, -12, 12, 24]) lamp(xx, 22, { h: 5 });
    // yandaki hat ve lokomotif
    track(78, -120, 120); track(84, -120, 120);
    for (let zz = -60; zz < 60; zz += 2.5) cyl(M.iron(), null, 70, 0.7, zz, 0.03, 1.4, CYL6);
    bx(M.iron(), null, 70, 1.35, 0, 0.05, 0.05, 120, 0, false);
    loco(78, -6);
    G.col.push([69.6, 70.4, -60, 60]);
    G.anchors = { cephe: V(0, 12.4, -9), tren: V(78, 3.6, -6), peron: V(0, 0.2, -6.4) };
    G.start = [0, 26, 0];
    G.bounds = [-74, 69, -7.2, 34];
    G.shadowSpan = 85; G.shadowAt = [10, -5];
  }
};

function ulusCadde() {
  const r = G.r;
  plane(M.dirt('#cdb894'), 600, 600, 5);
  plane(M.cobble('#d8cfbf'), 12, 260, 2.2, 0, -30, 0.01);
  for (const s of [-1, 1]) sidewalk(s < 0 ? -10 : 6, s < 0 ? -6 : 10, -160, 100);
  const cols = ['#eadbc0', '#e3cfb0', '#dcc8a8', '#efe6d3', '#e6d2ac'];
  for (const s of [-1, 1]) {
    let zz = 92;
    while (zz > -150) {
      const w = 12 + r() * 7, zc = zz - w / 2;
      if (!(zc < -40 && zc > -56)) {
        const modern = r() < 0.25;
        building({ x: s * (10 + 6.5), z: zc, w, d: 13, h: modern ? 12 : 8 + r() * 3.5, ry: -s * PI / 2, floors: modern ? 4 : 3, color: cols[(r() * cols.length) | 0], roof: modern ? 'flat' : 'hip', eave: 0.6, winW: modern ? 1.7 : 1.2, arch: !modern && r() < 0.4, bay: modern ? 2.6 : 3.2, canopy: modern, chimneys: modern ? 0 : 2 });
      }
      zz -= w + (r() < 0.3 ? 3 : 0.4);
    }
  }
  for (const s of [-1, 1]) for (let zz = 80; zz > -150; zz -= 10) if (!(zz < -38 && zz > -58)) sapling(s * 7.6, zz + (s > 0 ? 0 : 5));
  for (let zz = 75; zz > -150; zz -= 22) { lamp(-6.4, zz, { h: 4.6 }); lamp(6.4, zz - 11, { h: 4.6 }); }
  hill(-120, -320, 160, 70, '#c2b083');
  G.anchors = { fidan: V(7.6, 2.2, 30), meydan: V(0, 0.2, 58) };
  G.start = [0, 44, 0];
  G.bounds = [-9.6, 9.6, -150, 62];
  G.shadowSpan = 70; G.shadowAt = [0, 10];
}

function zeytinlik() {
  const r = G.r;
  plane(M.dirt('#cfb894'), 3.2, 120, 2.5, 0, -20, 0.02);
  for (const zw of [-4, -20, -36, -52]) for (const s of [-1, 1]) { // kuru taş seki duvarları
    slab(M.stone('#c2b496'), 38, 0.8, 0.9, s * 21.6, 0.4, zw, 1.2);
    collide(s * 21.6, zw, 38, 0.9);
  }
  for (let row = 0; row < 5; row++) for (let k = -5; k <= 5; k++) {
    if (k === 0) continue;
    const zz = 10 - row * 16 + (r() - 0.5) * 3, xx = k * 6.2 + (r() - 0.5) * 2;
    if (Math.abs(xx - 4.6) < 3 && Math.abs(zz + 10) < 4) continue;
    tree(xx, zz - 4, 1 + r() * 0.35, 'zeytin');
  }
  tree(4.6, -10, 1.35, 'zeytin');
  building({ x: -16, z: -28, w: 5, d: 4, h: 3, floors: 1, wallMat: M.stone('#c8b99a'), roof: 'gable', roofH: 1.4, eave: 0.3, door: true, plinth: 0, chimneys: 0, bay: 5, winW: 0.6 });
  for (let k = 0; k < 120; k++) { const a = r() * PI * 2, R = 45 + r() * 120; tree(Math.cos(a) * R, Math.sin(a) * R - 20, 0.9 + r() * 0.4, 'zeytin'); }
  G.anchors = { zeytin: V(4.6, 2.4, -10), patika: V(0, 0.2, 26) };
  G.start = [0, 14, 0];
  G.bounds = [-40, 40, -70, 30];
  G.shadowSpan = 60; G.shadowAt = [0, -10];
}

function peron() {
  const r = G.r, iron = M.iron('#3a3632');
  plane(M.gravel('#9c9078'), 600, 600, 3, 0, 0, -1.0);
  slab(M.slabs('#ddd3c0'), 9, 1.0, 200, 0, -0.5, -20, 2.4);
  for (const s of [-1, 1]) bx(M.stone('#f0ead8'), null, s * 4.3, 0.005, -20, 0.35, 0.02, 200, 0, false);
  for (const s of [-1, 1]) track(s * 8.6, -140, 100, -1.0);
  // saçak
  for (let zz = -92; zz <= 44; zz += 9) {
    cyl(iron, null, 0, 2.3, zz, 0.15, 4.6);
    cyl(iron, null, 0, 0.12, zz, 0.28, 0.24);
    for (const s of [-1, 1]) put(BOX, iron, null, s * 1.4, 4.2, zz, 3.0, 0.12, 0.12, 0, 0, s * 0.32);
    collide(0, zz, 0.4, 0.4);
  }
  slab(M.plaster('#e2d8c4'), 8, 0.25, 142, 0, 4.75, -24, 2);
  for (const s of [-1, 1]) bx(M.wood('#6e5338'), null, s * 4.0, 4.45, -24, 0.06, 0.6, 142, 0, false);
  // saat ve banklar
  bx(iron, null, 0, 3.55, -6, 0.3, 0.5, 0.3);
  for (const s of [-1, 1]) { cyl(M.paint('#22201c'), null, 0, 3.0, -6 + s * 0.13, 0.5, 0.16); put(CYL, M.clock(), null, 0, 3.0, -6 + s * 0.22, 0.88, 0.02, 0.88, PI / 2, 0, 0); }
  for (let zz = -80; zz < 40; zz += 18) { bench(-1.6, zz + 4, PI / 2); bench(1.6, zz + 13, -PI / 2); }
  for (const zz of [-30, 12]) { const F = frameAt(-2.6, 0, zz, 0.2); for (const [a, b, c] of [[0.5, 0.3, 0.8], [0.4, 0.35, 0.55], [0.3, 0.75, 0.45]]) bx(M.wood('#6e5236'), F, 0, b, 0, c, a, 0.5); collide(-2.6, zz, 1, 1); }
  // tren
  loco(8.6, -46, -1.0);
  for (let k = 0; k < 3; k++) coach(8.6, -33 + k * 21, -1.0);
  // istasyon binası (sol hattın ötesinde)
  building({ x: -21, z: -20, w: 140, d: 10, h: 10, y: -1, ry: PI / 2, floors: 2, wallMat: M.plaster('#e6dac0'), roof: 'flat', bay: 3, winW: 1.6, door: false, chimneys: 0 });
  G.anchors = { peron: V(0, 3.0, -6), gar: V(0, 0.2, 22) };
  G.start = [-1.6, 11, 0];
  G.bounds = [-3.9, 3.9, -96, 48];
  G.shadowSpan = 70; G.shadowAt = [0, -20];
}

function loco(x, z, y = 0) {
  const black = M.iron('#1c1b1a'), red = M.paint('#7a2a20'), brass = M.gold();
  const F = frameAt(x, y + 0.45, z);
  bx(black, F, 0, 0.6, 2, 2.4, 0.3, 13);
  for (const s of [-1, 1]) for (const zz of [-3, -1, 1]) put(CYL, red, F, s * 1.0, 0.5, zz, 1.7, 0.15, 1.7, 0, 0, PI / 2);
  for (const s of [-1, 1]) bx(black, F, s * 1.0, 0.5, -1, 0.08, 0.12, 4.2);
  put(CYL, black, F, 0, 2.0, -1.5, 2.0, 7.5, 2.0, PI / 2, 0, 0);
  for (const zz of [-4.6, -2.8, 0, 1.6]) put(CYL, brass, F, 0, 2.0, zz, 2.06, 0.12, 2.06, PI / 2, 0, 0);
  put(CYL, black, F, 0, 2.0, -5.3, 2.2, 0.4, 2.2, PI / 2, 0, 0);
  cyl(black, F, 0, 3.4, -4.4, 0.32, 1.2);
  put(HEMI, brass, F, 0, 2.95, -1.2, 0.9, 0.7, 0.9);
  put(HEMI, black, F, 0, 2.95, 0.8, 0.8, 0.6, 0.8);
  place(wbox(black, 2.7, 2.7, 2.8, 1), F, 0, 2.3, 3.6);
  for (const s of [-1, 1]) bx(M.glass(), F, s * 1.36, 2.8, 3.6, 0.04, 0.8, 1.0, 0, false);
  bx(black, F, 0, 3.75, 3.6, 3.1, 0.15, 3.3);
  place(wbox(black, 2.6, 2.0, 5, 1), F, 0, 1.6, 7.8);
  for (const s of [-1, 1]) for (const zz of [6.3, 9.3]) put(CYL, red, F, s * 1.0, 0.1, zz, 0.9, 0.12, 0.9, 0, 0, PI / 2);
  for (const s of [-1, 1]) cyl(brass, F, s * 0.8, 0.9, -5.6, 0.15, 0.3);
  put(CYL, M.emit('#fff1c8', 1.5), F, 0, 2.6, -5.52, 0.4, 0.05, 0.4, PI / 2, 0, 0);
  G.col.push([x - 1.6, x + 1.6, z - 6, z + 11]);
}
function coach(x, z, y = 0) {
  const body = M.wood('#5a3a28'), F = frameAt(x, y + 0.45, z);
  place(wbox(body, 2.9, 2.6, 19, 1.5), F, 0, 2.1, 0);
  put(CYL, M.paint('#3c3a36'), F, 0, 3.4, 0, 3.0, 19.1, 0.9, PI / 2, 0, 0);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 9; k++) {
      bx(M.paint('#e7dcc4'), F, s * 1.46, 2.5, -8 + k * 2, 0.02, 1.0, 1.36, 0, false);
      bx(M.glass(), F, s * 1.485, 2.5, -8 + k * 2, 0.02, 0.85, 1.2, 0, false);
    }
    bx(M.gold(), F, s * 1.47, 1.7, 0, 0.02, 0.06, 18.6, 0, false);
  }
  for (const zz of [-6.5, 6.5]) {
    bx(M.iron(), F, 0, 0.55, zz, 2.2, 0.4, 3);
    for (const s of [-1, 1]) for (const dz of [-0.9, 0.9]) put(CYL, M.iron(), F, s * 0.95, 0.1, zz + dz, 0.9, 0.12, 0.9, 0, 0, PI / 2);
  }
}
