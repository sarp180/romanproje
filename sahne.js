// Dönemde Gez: Three.js ile sabit bakış noktalarından 360° incelenen 3B dönem sahnesi.
// Sahne verisi data.js içindeki her durağın `donemSahnesi` alanından gelir;
// her bakış noktasının `tur` alanı aşağıdaki BUILD tablosundan bir mekân kurar.
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
// GLTFLoader 'three' adını index.html'deki import map ile aynı CDN dosyasına çözer (tek Three kopyası).
const GLTF_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const PI = Math.PI;
const EYE = 1.65;

let T, renderer, scene, camera, sky, clock, raf = 0, maxAniso = 4;
let BOX, CYL, CYL5, CYL6, SPH, HEMI, CONE, ARCH, POINTED, PLANE, TORUS, CROWNS, UP, pmrem;
let TAPER, BASE, LANT, HEXCONE, LIMB;
const ENVS = new Map();
let S = null; // açık sahnenin durumu
let G = null; // kurulmakta olan dünya
const WORLDS = new Map();
const MODELS = new Map(); // hazır model kaynakları (assets/modeller, CC0), sahneler arasında paylaşılır
let gltf = null;

export async function openScene(stop, ctx) {
  T ??= await import(CDN);
  if (!renderer) setup();
  S = {
    stop, ctx, i: -1, pos: new T.Vector3(), yaw: 0, pitch: 0, ty: 0, tp: 0, fov: 70, tf: 70, fovAnim: 0, vyaw: 0,
    drag: null, pinch: null, pointers: new Map(), keys: new Set(),
    motion: false, q: null, spots: [], near: new Set(), cardAuto: null, busy: false, world: null
  };
  $('#period-title').textContent = stop.baslik;
  // Bakış noktaları arasında doğrudan geçiş; gezilen noktalar işaretlenir.
  S.seen = new Set();
  const nav = $('#period-points');
  if (nav) nav.replaceChildren(...stop.donemSahnesi.noktalar.map((p, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.p = i; b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `<span class="pp-no">${i + 1}</span>`;
    b.append(p.ad);
    return b;
  }));
  if (nav) nav.onclick = (e) => { const b = e.target.closest('[data-p]'); if (b && +b.dataset.p !== S.i) showPoint(+b.dataset.p, true); };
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
  // Menzil sisi, her pikselde: sis bakış eksenindeki derinliğe değil gerçek uzaklığa bağlı, kamera dönünce zemin tonu değişmez.
  for (const k of ['fog_pars_vertex', 'fog_pars_fragment']) T.ShaderChunk[k] = T.ShaderChunk[k].replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vFogPos;');
  T.ShaderChunk.fog_vertex = T.ShaderChunk.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z;\n\tvFogPos = mvPosition.xyz;');
  T.ShaderChunk.fog_fragment = T.ShaderChunk.fog_fragment.replaceAll('vFogDepth', 'length( vFogPos )');
  renderer = new T.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true });
  renderer.setPixelRatio(small ? Math.min(devicePixelRatio, 1.5) : Math.min(Math.max(devicePixelRatio, 1.25), 2)); // masaüstünde hafif süper örnekleme: kenarlar keskin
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
  CYL5 = null;
  ARCH = new T.CylinderGeometry(0.5, 0.5, 1, 18, 1, false, PI / 2, PI).rotateX(PI / 2);
  CROWNS = [1, 2, 3].map(blob);
  PLANE = new T.PlaneGeometry(1, 1);
  TORUS = new T.TorusGeometry(0.5, 0.1, 8, 24);
  TAPER = new T.CylinderGeometry(0.035, 0.05, 1, 12);      // incelen fener direği
  BASE = new T.CylinderGeometry(0.4, 0.5, 1, 16);           // kaide
  LANT = new T.CylinderGeometry(0.3, 0.2, 1, 6, 1, true);   // aşağı daralan altıgen fener camı
  HEXCONE = new T.ConeGeometry(0.5, 1, 6);
  LIMB = new T.CylinderGeometry(0.6, 1, 1, 8).translate(0, 0.5, 0); // tabanından büyüyen dal
  const sh = new T.Shape(); // sivri kemer
  sh.moveTo(-0.5, 0); sh.quadraticCurveTo(-0.5, 0.62, 0, 0.95); sh.quadraticCurveTo(0.5, 0.62, 0.5, 0); sh.lineTo(-0.5, 0);
  POINTED = new T.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.5);
  pmrem = new T.PMREMGenerator(renderer);

  sky = new T.Mesh(new T.SphereGeometry(1200, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new T.Color() }, hor: { value: new T.Color() }, bot: { value: new T.Color() }, sun: { value: new T.Vector3(0, 1, 0) }, sunCol: { value: new T.Color() }, cloud: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top, hor, bot, sun, sunCol; uniform float cloud; varying vec3 vP;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { v += a * n2(p); p = p * 2.07 + 13.1; a *= 0.5; } return v; }
      void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(hor, top, pow(h, 0.55)) : mix(hor, bot, pow(-h, 0.35));
        vec3 sd = normalize(sun); float s = max(dot(vP, sd), 0.0), cov = 0.0;
        if (h > 0.0 && cloud > 0.0) { // katmanlı bulut örtüsü: güneş tarafında altın kenarlı, karşı tarafta koyu
          vec2 uv = vP.xz / (h + 0.18) * 1.6;
          float d = fbm(uv), d2 = fbm(uv * 2.3 + 4.0);
          cov = smoothstep(0.78 - cloud * 0.42, 1.02 - cloud * 0.3, d * 0.75 + d2 * 0.35) * smoothstep(0.0, 0.12, h);
          vec3 shade = mix(top * 0.7, hor * 0.62, 0.55) * (0.75 + 0.35 * d2);
          shade += sunCol * pow(s, 5.0) * 0.55 * (1.0 - d2);
          c = mix(c, shade, cov);
        }
        c += sunCol * (pow(s, 900.0) * 2.0 * (1.0 - cov) + pow(s, 10.0) * 0.22);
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
  stage.addEventListener('wheel', (e) => { e.preventDefault(); S.tf = clamp(S.tf + e.deltaY * 0.04, FOV_MIN, FOV_MAX); }, { passive: false });

  const dlg = $('#period');
  dlg.addEventListener('keydown', onKey);
  dlg.addEventListener('keyup', (e) => S?.keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => S?.keys.clear());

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

// ---------- Bakış: sabit konumdan 360° ----------
// Kamera bakış noktasında sabit durur; yalnızca baş çevrilir (sürükleme, ok tuşları, telefon hareketi) ve yakınlaşılır.
const FOV_MIN = 30, FOV_MAX = 80, PITCH = 1.3;
function loop() {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  look(dt);
  camera.position.copy(S.pos);
  if (S.motion && S.q) camera.quaternion.copy(S.q);
  else camera.rotation.set(S.pitch, S.yaw, 0, 'YXZ');
  camera.fov = S.fov + S.fovAnim;
  camera.updateProjectionMatrix();
  sky.position.copy(camera.position);
  renderer.render(scene, camera);
  placeSpots();
}
// Hedef açıya yumuşak yaklaşma: sürükleme bırakılınca hafif süzülür, klavyeyle akıcı döner.
function look(dt) {
  const k = S.keys;
  S.ty += ((k.has('arrowleft') ? 1 : 0) - (k.has('arrowright') ? 1 : 0)) * 1.5 * dt;
  S.tp += ((k.has('arrowup') ? 1 : 0) - (k.has('arrowdown') ? 1 : 0)) * 1.0 * dt;
  if (!S.drag && Math.abs(S.vyaw) > 1e-4) { S.ty += S.vyaw; S.vyaw *= 0.9; }
  S.tp = clamp(S.tp, -PITCH, PITCH);
  const a = reduceMotion ? 1 : 1 - Math.exp(-dt * 13);
  S.yaw += (S.ty - S.yaw) * a;
  S.pitch += (S.tp - S.pitch) * a;
  S.fov += (S.tf - S.fov) * a;
}

function onDown(e) {
  if (e.target.closest('button, .period-card')) return;
  e.currentTarget.setPointerCapture(e.pointerId);
  S.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (S.pointers.size === 2) {
    const [a, b] = [...S.pointers.values()];
    S.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: S.tf };
    S.drag = null;
  } else S.drag = { x: e.clientX, y: e.clientY };
  S.vyaw = 0;
}
function onMove(e) {
  if (!S?.pointers.has(e.pointerId)) return;
  S.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (S.pinch && S.pointers.size === 2) {
    const [a, b] = [...S.pointers.values()];
    S.tf = clamp(S.pinch.fov * (S.pinch.d / Math.hypot(a.x - b.x, a.y - b.y)), FOV_MIN, FOV_MAX);
    return;
  }
  if (!S.drag || S.motion) return;
  const k = ((S.fov * PI) / 180 / $('#period-stage').clientHeight) * 1.1;
  const dx = (e.clientX - S.drag.x) * k, dy = (e.clientY - S.drag.y) * k;
  S.ty += dx; S.tp = clamp(S.tp + dy, -PITCH, PITCH); S.vyaw = dx * 0.35;
  S.drag = { x: e.clientX, y: e.clientY };
}
function onUp(e) {
  S?.pointers.delete(e.pointerId);
  if (!S?.pointers.size) { S.drag = null; S.pinch = null; }
}
const LOOK_KEYS = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
function onKey(e) {
  if (e.target.closest('.period-card')) return;
  const key = e.key.toLowerCase();
  if (LOOK_KEYS.includes(key)) {
    e.preventDefault();
    S.keys.add(key);
  }
  if (key === '+' || key === '=') S.tf = clamp(S.tf - 6, FOV_MIN, FOV_MAX);
  if (key === '-') S.tf = clamp(S.tf + 6, FOV_MIN, FOV_MAX);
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
      S.yaw = S.ty = Math.atan2(-v.x, -v.z); S.pitch = S.tp = Math.asin(clamp(v.y, -1, 1));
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
  // Modeller en fazla kısa bir süre beklenir; yavaş bağlantıda sahne açılır, kalanlar indikçe eklenir.
  await Promise.race([placeModels(W), new Promise((r) => setTimeout(r, 1500))]);
  if (S.world) scene.remove(S.world.group);
  scene.add(W.group);
  S.world = W;
  applyEnv(W.env);
  renderer.shadowMap.needsUpdate = true;
  photoBoard(p, W);

  S.i = i;
  S.pos.set(W.start[0], EYE, W.start[1]);
  S.yaw = S.ty = W.start[2]; S.pitch = S.tp = W.start[3] ?? 0; S.vyaw = 0;
  syncWorld(W, true);
  $('#period-sub').textContent = `${[S.stop.sehir, S.stop.ulke].filter(Boolean).join(', ') || S.stop.yer} · ${S.stop.zaman} · ${i + 1}/${pts.length}. bakış noktası`;
  S.seen.add(i);
  $('#period-points')?.querySelectorAll('[data-p]').forEach((b) => { const k = +b.dataset.p; b.setAttribute('aria-pressed', k === i); b.classList.toggle('is-seen', S.seen.has(k)); });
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
  u.sun.value.copy(env.sun); u.sunCol.value.set(env.sunCol); u.cloud.value = env.cloud || 0;
  sky.visible = !env.indoor;
  scene.fog = env.fog ? new T.FogExp2(env.fog[0], env.fog[1]) : null;
  scene.background = new T.Color(env.indoor ? '#120d09' : env.sky[1]);
  scene.environment = envFor(env);
  scene.environmentIntensity = env.envI ?? 0.5;
  renderer.toneMappingExposure = env.exposure;
}
// Yansımalar için gökyüzünden (ya da iç mekânın ışık renklerinden) üretilen çevre haritası.
function envFor(env) {
  const cols = env.envSky || env.sky, key = cols.join() + env.sunCol;
  if (ENVS.has(key)) return ENVS.get(key);
  const es = new T.Scene(), m = sky.clone();
  m.material = sky.material.clone();
  const u = m.material.uniforms;
  u.top.value.set(cols[0]); u.hor.value.set(cols[1]); u.bot.value.set(cols[2]);
  u.sun.value.copy(env.sun); u.sunCol.value.set(env.envSky ? '#000000' : env.sunCol);
  m.position.set(0, 0, 0); m.visible = true;
  es.add(m);
  const t = pmrem.fromScene(es, 0, 0.1, 3000).texture;
  ENVS.set(key, t);
  return t;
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
  G = { group: new T.Group(), batch: new Map(), col: [], anchors: {}, lamps: [], lights: [], models: [], r: rng(seed), night: !!p.gece, bounds: [-50, 50, -50, 50], start: [0, 0, 0], env: null };
  (BUILD[p.tur] || BUILD.ulus)(p);
  flush();
  lights();
  const W = G;
  G = null;
  return W;
}

// ---------- Hazır modeller ----------
// Kurulum eşzamanlıdır: model() yalnızca yerleşimi kaydeder, placeModels() modelleri indirip dünyaya ekler.
// y: tabanın oturacağı yükseklik; hang: modelin üstünün asılacağı tavan yüksekliği; s: ölçek.
function model(id, x, z, o = {}) { G.models.push({ id, x, z, ...o }); }
function loadModel(id) {
  if (!MODELS.has(id)) MODELS.set(id, (async () => {
    gltf ??= new (await import(GLTF_URL)).GLTFLoader();
    const g = await gltf.loadAsync(`assets/modeller/${id}/${id}.gltf`);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      for (const m of [].concat(o.material)) for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) m[k].anisotropy = maxAniso;
    });
    return g.scene;
  })());
  return MODELS.get(id);
}
function placeModels(W) {
  W.ready ??= Promise.all(W.models.map(async (m) => {
    let src;
    try { src = await loadModel(m.id); } catch (err) { console.warn('Model yüklenemedi:', m.id, err); return; }
    const obj = src.clone();
    obj.scale.setScalar(m.s ?? 1);
    obj.rotation.y = m.ry ?? 0;
    obj.updateMatrixWorld(true);
    const b = new T.Box3().setFromObject(obj);
    obj.position.set(m.x - (b.min.x + b.max.x) / 2, m.hang != null ? m.hang - b.max.y : (m.y ?? 0) - b.min.y, m.z - (b.min.z + b.max.z) / 2);
    W.group.add(obj);
    if (renderer) renderer.shadowMap.needsUpdate = true;
  }));
  return W.ready;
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
// Bulutlu akşamüstü: alçak ve sıcak güneş, soğuk ortam ışığı, sisli derinlik; sokak lambaları yanmaya başlamış.
function dayEnv(o = {}) {
  G.env = {
    sky: ['#34404f', '#b39279', '#2c2621'], sun: V(-0.74, 0.17, -0.62).normalize(), sunCol: '#ffb276',
    fog: ['#6e6259', (o.fog ?? 0.003) * 1.2], exposure: 0.82, kind: 'day', envI: 0.38, cloud: 0.8,
    envSky: ['#4a5462', '#9a826e', '#2e2620']
  };
  G.dusk = true;
}
function nightEnv() {
  G.env = {
    sky: ['#06080f', '#2a2430', '#120e0c'], sun: V(0.4, 0.5, -0.7).normalize(), sunCol: '#000000',
    fog: ['#1d1a20', 0.011], exposure: 1.15, kind: 'night', envI: 0.3, envSky: ['#0c0f18', '#4a3626', '#1a120c']
  };
}
function indoorEnv(o = {}) {
  G.env = {
    sky: ['#000', '#000', '#000'], sun: V(0.2, 1, 0.3).normalize(), sunCol: '#000000', fog: o.fog || null,
    exposure: o.exposure ?? 1, kind: 'indoor', indoor: true, envSky: o.envSky || ['#8a7458', '#5a4632', '#24180e'], envI: o.envI ?? 0.35
  };
}
function lights() {
  const e = G.env, [sx, sz] = G.start, g = G.group;
  const span = e.indoor ? G.shadowSpan || 20 : 85, c = G.shadowAt || [sx, sz]; // dış mekânda gölge kutusu her bakış yönünü kapsar
  const hemi = e.kind === 'day' ? new T.HemisphereLight('#7f8ca3', '#33291f', 0.5)
    : e.kind === 'night' ? new T.HemisphereLight('#2b3350', '#1a130e', 0.28)
      : new T.HemisphereLight('#f3e6d0', '#4a3828', G.hemi ?? 0.7);
  g.add(hemi);
  const sun = new T.DirectionalLight(e.kind === 'day' ? '#ffc28e' : e.kind === 'night' ? '#8fa2cc' : '#fff4e0',
    e.kind === 'day' ? 2.3 : e.kind === 'night' ? 0.35 : G.sunI ?? 1.1);
  sun.position.set(c[0] + e.sun.x * 150, e.sun.y * 150, c[1] + e.sun.z * 150);
  sun.target.position.set(c[0], 0, c[1]);
  sun.castShadow = true;
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -span; sc.right = sc.top = span; sc.near = 10; sc.far = 400;
  const sm = innerWidth < 760 || e.indoor ? 2048 : 4096;
  sun.shadow.mapSize.set(sm, sm);
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.025; sun.shadow.radius = 2;
  g.add(sun, sun.target);
  G.sunL = sun; G.span = span; G.follow = !e.indoor;
  // Sabit sayıda nokta ışık; yürüdükçe en yakın lambalara taşınır (sayı değişmez, gölgelendirici yeniden derlenmez).
  G.pool = Array.from({ length: Math.min(G.lamps.length, G.maxLamps ?? 8) }, () => { const pl = new T.PointLight('#ffc985', 0, 24, 1.6); g.add(pl); return pl; });
  assignLamps(G, sx, sz);
  if (G.follow) aimShadow(G, sx, sz);
  for (const L of G.lights) g.add(L);
}
function assignLamps(W, x, z) {
  W.poolAt = [x, z];
  [...W.lamps].sort((a, b) => Math.hypot(a.x - x, a.z - z) - (a.pri || 0) - Math.hypot(b.x - x, b.z - z) + (b.pri || 0)) // pri: uzakta da yanık kalması gereken lamba
    .slice(0, W.pool.length)
    .forEach((l, i) => { const pl = W.pool[i]; pl.color.set(l.c || '#ffc985'); pl.intensity = l.i ?? 30; pl.distance = l.d ?? 24; pl.position.copy(l); });
}
// Güneş gölgesini oyuncunun çevresine taşır; merkez gölge dokusunun piksel ızgarasına oturtulur ki gölge kenarları kaymasın.
function aimShadow(W, x, z) {
  const sun = W.sunL, dir = W.env.sun, texel = (2 * W.span) / sun.shadow.mapSize.x;
  const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(dir, V(0, 0, 0), UP));
  const c = V(x, 0, z).applyQuaternion(q.clone().invert());
  c.x = Math.round(c.x / texel) * texel; c.y = Math.round(c.y / texel) * texel;
  c.applyQuaternion(q);
  sun.target.position.copy(c); sun.position.copy(c).addScaledVector(dir, 150);
  sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
  W.shadowC = [x, z];
  renderer.shadowMap.needsUpdate = true;
}
function syncWorld(W, force) {
  const x = S.pos.x, z = S.pos.z;
  if (W.pool.length && (force || Math.hypot(x - W.poolAt[0], z - W.poolAt[1]) > 2.5)) assignLamps(W, x, z);
  if (W.follow && (force || Math.hypot(x - W.shadowC[0], z - W.shadowC[1]) > W.span * 0.25)) aimShadow(W, x, z);
}

// ---------- Prosedürel dokular ----------
const TEX = new Map();
const BIG = new Set(['plaster', 'ashlar', 'moloz', 'cobble', 'setts', 'slabs', 'wood', 'herring', 'roof', 'marble', 'parquet']);
const SMALL = new Set(['pencere', 'penlit', 'vitrin', 'vitlit', 'gecepen']);
function tx(name) {
  if (TEX.has(name)) return TEX.get(name);
  const [kind, arg] = name.split(':');
  const size = BIG.has(kind) && innerWidth >= 760 ? 1024 : SMALL.has(kind) ? 256 : 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  PAINT[kind](g, size, rng(name), arg);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = maxAniso;
  TEX.set(name, t);
  return t;
}
// Yumuşatılmış kopya (kenarları döşenerek bulanıklaştırılır ki tekrar ederken dikiş oluşmasın).
function soft(name) {
  const key = 's:' + name;
  if (TEX.has(key)) return TEX.get(key);
  const src = tx(name).image, n = src.width, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  g.filter = `blur(${(n / 512) * 1.4}px)`;
  for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) g.drawImage(src, ox, oy);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = maxAniso;
  TEX.set(key, t);
  return t;
}
// Pürüzlülük haritası: dokunun açık yerleri daha parlak, koyu derz ve kir daha mat olur.
function rough(name, lo, hi) {
  const key = `r:${name}:${lo}:${hi}`;
  if (TEX.has(key)) return TEX.get(key);
  const src = soft(name).image, c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
  for (let i = 0; i < a.length; i += 4) {
    const l = (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) / 255;
    a[i] = a[i + 1] = a[i + 2] = (hi - l * (hi - lo)) * 255; a[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = maxAniso;
  TEX.set(key, t);
  return t;
}
function speck(g, s, r, n, cols, sz = 2) {
  const k = s / 512;
  n = Math.round(n * k * k);
  for (let i = 0; i < n; i++) { g.fillStyle = cols[(r() * cols.length) | 0]; g.fillRect(r() * s, r() * s, sz * k * (0.5 + r()), sz * k * (0.5 + r())); }
}
function blot(g, s, r, n, col, r0, r1) {
  const k = s / 512;
  for (let i = 0; i < n; i++) {
    const x = r() * s, y = r() * s, rr = (r0 + r() * (r1 - r0)) * k;
    for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr);
      gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x + ox - rr, y + oy - rr, rr * 2, rr * 2);
    }
  }
}
// Eskitme: ince sıva çatlakları, yağmur akıntıları, yosun ve toz lekeleri.
function age(g, s, r, o = {}) {
  const k = s / 512;
  g.lineCap = 'round';
  for (let i = 0; i < (o.cracks ?? 5); i++) {
    let x = r() * s, y = r() * s;
    g.strokeStyle = 'rgba(45,35,25,.38)'; g.lineWidth = (0.6 + r() * 0.8) * k;
    g.beginPath(); g.moveTo(x, y);
    for (let j = 0; j < 12; j++) { x += (r() - 0.5) * 24 * k; y += (3 + r() * 12) * k; g.lineTo(x, y); }
    g.stroke();
  }
  for (let i = 0; i < (o.streaks ?? 8); i++) {
    const x = r() * s, y = r() * s, w = (3 + r() * 12) * k, h = (60 + r() * 220) * k;
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, `rgba(70,58,40,${o.streakA ?? 0.14})`); gr.addColorStop(1, 'rgba(70,58,40,0)');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
  }
  if (o.moss) blot(g, s, r, o.moss, 'rgba(88,100,56,.22)', 6, 22);
  if (o.dust) blot(g, s, r, o.dust, 'rgba(190,175,145,.16)', 20, 80);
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
      stone(g, s, x, j * rh, w, rh, shade(base, (r() - 0.5) * varAmt), (rad * s) / 512);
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
    age(g, s, r, { cracks: 9, streaks: 20, streakA: 0.2, dust: 6 });
    for (let i = 0; i < 5; i++) { // dökülmüş sıvanın altından görünen tuğla
      const x = r() * s, y = r() * s, w = (20 + r() * 50) * (s / 512), h = (12 + r() * 30) * (s / 512);
      g.fillStyle = 'rgba(150,104,80,.35)'; g.beginPath(); g.ellipse(x, y, w, h, r() * 3, 0, PI * 2); g.fill();
      g.strokeStyle = 'rgba(70,55,40,.3)'; g.lineWidth = 1.5 * (s / 512); g.stroke();
    }
  },
  ashlar(g, s, r) { courses(g, s, r, 8, 0.18, 0.34, '#8f8471', [212, 200, 176], 26, 2); speck(g, s, r, 9000, ['rgba(70,60,45,.12)', 'rgba(255,255,255,.12)'], 1.6); age(g, s, r, { cracks: 3, streaks: 10, moss: 8 }); },
  moloz(g, s, r) { courses(g, s, r, 7, 0.09, 0.24, '#b5a88f', [200, 188, 162], 48, 18); speck(g, s, r, 9000, ['rgba(70,60,45,.14)', 'rgba(255,255,255,.12)'], 1.8); age(g, s, r, { cracks: 0, streaks: 6, moss: 22 }); },
  brick(g, s, r) { courses(g, s, r, 16, 0.11, 0.13, '#b8ab96', [150, 86, 62], 34, 1); speck(g, s, r, 8000, ['rgba(40,20,10,.15)', 'rgba(255,230,200,.1)'], 1.5); age(g, s, r, { cracks: 0, streaks: 6, moss: 6 }); },
  cobble(g, s, r) { courses(g, s, r, 12, 0.07, 0.11, '#4f483e', [150, 140, 122], 40, 10); speck(g, s, r, 6000, ['rgba(0,0,0,.12)', 'rgba(255,255,255,.08)'], 1.5); },
  setts(g, s, r) { courses(g, s, r, 18, 0.05, 0.06, '#3d3a36', [128, 124, 118], 30, 4); speck(g, s, r, 6000, ['rgba(0,0,0,.12)', 'rgba(255,255,255,.08)'], 1.5); },
  slabs(g, s, r) { courses(g, s, r, 4, 0.3, 0.36, '#8d8574', [206, 196, 176], 18, 1); speck(g, s, r, 12000, ['rgba(70,60,45,.10)', 'rgba(255,255,255,.12)'], 1.6); age(g, s, r, { cracks: 6, streaks: 0, moss: 10, dust: 8 }); },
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
    blot(g, s, r, 26, 'rgba(38,32,24,.2)', 20, 90); // yılların isi ve likeni
    blot(g, s, r, 14, 'rgba(96,98,62,.16)', 10, 50);
    speck(g, s, r, 5000, ['rgba(0,0,0,.12)', 'rgba(255,230,200,.08)', 'rgba(80,90,60,.12)'], 2);
    blot(g, s, r, 26, 'rgba(96,104,60,.28)', 6, 24); blot(g, s, r, 14, 'rgba(210,200,170,.22)', 4, 14); // yosun ve liken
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
    blot(g, s, r, 14, 'rgba(150,140,125,.18)', 20, 90); // güneşte grileşme
    age(g, s, r, { cracks: 4, streaks: 5 });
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
  dirtwall(g, s, r) { PAINT.plaster(g, s, r); blot(g, s, r, 12, 'rgba(60,45,30,.14)', 60, 200); },
  herring(g, s, r) { // balıksırtı parke
    const n = 8, cw = s / n, ph = s / 16;
    for (let i = 0; i < n; i++) {
      const dir = i % 2 ? 1 : -1, x0 = i * cw;
      for (let y = -2 * cw; y < s + cw; y += ph) {
        g.fillStyle = shade([128, 86, 52], (r() - 0.5) * 40);
        g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + cw, y + dir * cw * 0.5); g.lineTo(x0 + cw, y + dir * cw * 0.5 + ph); g.lineTo(x0, y + ph); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(30,18,8,.5)'; g.lineWidth = 1.2; g.stroke();
        g.strokeStyle = 'rgba(60,35,15,.16)'; g.lineWidth = 0.8;
        for (let q = 0.25; q < 1; q += 0.25) { g.beginPath(); g.moveTo(x0 + 2, y + ph * q); g.lineTo(x0 + cw - 2, y + ph * q + dir * cw * 0.5); g.stroke(); }
      }
    }
    speck(g, s, r, 9000, ['rgba(40,20,5,.10)', 'rgba(255,220,170,.06)'], 1.4);
    blot(g, s, r, 10, 'rgba(255,235,200,.08)', 40, 120);
  },
  marble(g, s, r) {
    g.fillStyle = '#ece8e0'; g.fillRect(0, 0, s, s);
    blot(g, s, r, 20, 'rgba(180,170,155,.25)', 30, 120);
    const k = s / 512;
    for (let i = 0; i < 26; i++) {
      let x = r() * s, y = r() * s;
      g.strokeStyle = `rgba(110,100,90,${0.15 + r() * 0.3})`; g.lineWidth = (0.5 + r() * 2) * k;
      g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 20; j++) { x += (r() - 0.3) * 30 * k; y += (r() - 0.5) * 30 * k; g.lineTo(x, y); }
      g.stroke();
    }
  },
  cini(g, s) { // kobalt ve turkuaz çini kuşağı
    g.fillStyle = '#f1ede2'; g.fillRect(0, 0, s, s);
    const n = 4, c = s / n;
    for (let i = 0; i < n; i++) {
      const x = i * c + c / 2, y = s / 2;
      g.fillStyle = '#1f4f8a'; g.beginPath(); g.moveTo(x, y - c * 0.36); g.lineTo(x + c * 0.4, y); g.lineTo(x, y + c * 0.36); g.lineTo(x - c * 0.4, y); g.fill();
      g.fillStyle = '#3aa3a0'; g.beginPath(); g.ellipse(x, y, c * 0.24, c * 0.13, 0, 0, PI * 2); g.fill();
      g.fillStyle = '#f1ede2'; g.beginPath(); g.arc(x, y, c * 0.06, 0, PI * 2); g.fill();
      g.fillStyle = '#b53a2a'; for (const dx of [-0.5, 0.5]) { g.beginPath(); g.arc(x + dx * c, y, c * 0.08, 0, PI * 2); g.fill(); }
    }
    g.fillStyle = '#1f4f8a'; g.fillRect(0, 0, s, s * 0.1); g.fillRect(0, s * 0.9, s, s * 0.1);
    g.strokeStyle = 'rgba(60,60,60,.25)'; g.lineWidth = 2;
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * c, 0); g.lineTo(i * c, s); g.stroke(); }
  },
  panjur(g, s, r) { // ahşap kepenk: eğik lamlar
    g.fillStyle = '#d8d2c6'; g.fillRect(0, 0, s, s);
    const n = 16, h = s / n;
    for (let i = 0; i < n; i++) {
      const gr = g.createLinearGradient(0, i * h, 0, (i + 1) * h);
      gr.addColorStop(0, '#f4efe6'); gr.addColorStop(0.7, '#cfc7b8'); gr.addColorStop(1, '#6f665a');
      g.fillStyle = gr; g.fillRect(s * 0.09, i * h, s * 0.82, h);
    }
    g.fillStyle = '#e8e2d6'; g.fillRect(0, 0, s * 0.09, s); g.fillRect(s * 0.91, 0, s * 0.09, s);
    speck(g, s, r, 5000, ['rgba(60,50,40,.12)', 'rgba(255,255,255,.12)'], 1.5);
    age(g, s, r, { cracks: 3, streaks: 5 });
  },
  damask(g, s, r) {
    g.fillStyle = '#e4ddcf'; g.fillRect(0, 0, s, s);
    const n = 4, c = s / n;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const x = i * c + (j % 2) * c / 2, y = j * c;
      g.fillStyle = 'rgba(90,80,60,.22)';
      g.beginPath(); g.moveTo(x, y - c * 0.38); g.quadraticCurveTo(x + c * 0.3, y, x, y + c * 0.38); g.quadraticCurveTo(x - c * 0.3, y, x, y - c * 0.38); g.fill();
      g.strokeStyle = 'rgba(90,80,60,.3)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, c * 0.12, 0, PI * 2); g.stroke();
    }
    speck(g, s, r, 6000, ['rgba(0,0,0,.05)', 'rgba(255,255,255,.06)'], 1.5);
    blot(g, s, r, 8, 'rgba(120,100,70,.08)', 60, 160);
  },
  leather(g, s, r) {
    g.fillStyle = '#e6d6c2'; g.fillRect(0, 0, s, s);
    blot(g, s, r, 30, 'rgba(90,60,30,.18)', 10, 60);
    g.strokeStyle = 'rgba(70,45,25,.3)';
    for (let i = 0; i < 40; i++) { const x = r() * s, y = r() * s; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + r() * 30, y + (r() - 0.5) * 20, x + 20 + r() * 40, y + (r() - 0.5) * 10); g.stroke(); }
    speck(g, s, r, 8000, ['rgba(60,40,20,.12)', 'rgba(255,240,220,.1)'], 1.4);
  },
  boya(g, s, r) { // eski boya: ince kir, küçük kabarma ve dökülmeler
    g.fillStyle = '#f2f0ec'; g.fillRect(0, 0, s, s);
    blot(g, s, r, 12, 'rgba(120,110,95,.10)', 20, 90);
    speck(g, s, r, 7000, ['rgba(90,80,70,.08)', 'rgba(255,255,255,.2)'], 1.4);
    for (let i = 0; i < 50; i++) { g.fillStyle = 'rgba(80,70,60,.22)'; g.beginPath(); g.ellipse(r() * s, r() * s, 1 + r() * 4, 1 + r() * 2.5, r() * PI, 0, PI * 2); g.fill(); }
    age(g, s, r, { cracks: 3, streaks: 4 });
  },
  pas(g, s, r) { // dökme demirde pas ve aşınma
    g.fillStyle = '#efece6'; g.fillRect(0, 0, s, s);
    speck(g, s, r, 9000, ['rgba(80,70,60,.12)', 'rgba(255,255,255,.14)'], 1.6);
    blot(g, s, r, 30, 'rgba(160,96,50,.22)', 4, 26);
    blot(g, s, r, 12, 'rgba(60,50,40,.15)', 20, 70);
  },
  kir(g, s, r) { // cephe dibinde toprak sıçraması ve nem
    g.clearRect(0, 0, s, s);
    const gr = g.createLinearGradient(0, s, 0, 0);
    gr.addColorStop(0, 'rgba(48,40,28,.5)'); gr.addColorStop(0.35, 'rgba(48,40,28,.16)'); gr.addColorStop(1, 'rgba(48,40,28,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) {
      const x = r() * s, w = 6 + r() * 30, h = s * (0.15 + r() * 0.45);
      const g2 = g.createLinearGradient(0, s, 0, s - h); g2.addColorStop(0, 'rgba(48,40,28,.22)'); g2.addColorStop(1, 'rgba(48,40,28,0)');
      g.fillStyle = g2; g.fillRect(x, s - h, w, h);
    }
    g.fillStyle = 'rgba(80,92,50,.3)';
    for (let i = 0; i < 900; i++) g.fillRect(r() * s, s - r() * r() * s * 0.25, 2, 2);
  },
  akinti(g, s, r) { // korniş altından inen yağmur izleri
    g.clearRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) {
      const x = r() * s, w = 2 + r() * 14, h = s * (0.2 + r() * 0.8);
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, `rgba(55,46,32,${0.1 + r() * 0.2})`); gr.addColorStop(1, 'rgba(55,46,32,0)');
      g.fillStyle = gr; g.fillRect(x, 0, w, h);
    }
    const t = g.createLinearGradient(0, 0, 0, s * 0.25); t.addColorStop(0, 'rgba(55,46,32,.25)'); t.addColorStop(1, 'rgba(55,46,32,0)');
    g.fillStyle = t; g.fillRect(0, 0, s, s * 0.25);
  },
  hol(g, s, r) { // garın yüksek camının ardındaki bekleme holü
    const bg = g.createLinearGradient(0, 0, 0, s); bg.addColorStop(0, '#5a5248'); bg.addColorStop(1, '#2a241e');
    g.fillStyle = bg; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 4; i++) { const x = s * (0.15 + i * 0.23), gr = g.createRadialGradient(x, s * 0.3, 0, x, s * 0.3, s * 0.12); gr.addColorStop(0, 'rgba(255,225,170,.5)'); gr.addColorStop(1, 'rgba(255,225,170,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }
    speck(g, s, r, 3000, ['rgba(0,0,0,.08)', 'rgba(255,255,255,.04)'], 2);
    const rf = g.createLinearGradient(0, 0, s, s); rf.addColorStop(0, 'rgba(230,236,240,.35)'); rf.addColorStop(0.5, 'rgba(230,236,240,.06)'); rf.addColorStop(1, 'rgba(230,236,240,.18)');
    g.fillStyle = rf; g.fillRect(0, 0, s, s);
  },
  pencere: (g, s, r, a) => windowPaint(g, s, r, +a || 0, false),
  penlit: (g, s, r, a) => windowPaint(g, s, r, +a || 0, true),
  vitrin: (g, s, r) => shopPaint(g, s, r, false),
  vitlit: (g, s, r) => shopPaint(g, s, r, true),
  gecepen(g, s, r) { // kabarenin camından görülen gece sokağı
    const bg = g.createLinearGradient(0, 0, 0, s); bg.addColorStop(0, '#0b0e18'); bg.addColorStop(1, '#2a2018');
    g.fillStyle = bg; g.fillRect(0, 0, s, s);
    g.fillStyle = '#05060a';
    for (let i = 0; i < 5; i++) { const x = (i * s) / 5, h = s * (0.35 + r() * 0.3); g.fillRect(x, s * 0.6 - h, s / 5 - 4, h + s); }
    for (let i = 0; i < 26; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,200,120,.7)' : 'rgba(255,200,120,.2)'; g.fillRect(r() * s, r() * s * 0.55, 5, 8); }
    for (let i = 0; i < 3; i++) {
      const x = r() * s, y = s * (0.6 + r() * 0.2), gr = g.createRadialGradient(x, y, 0, x, y, s * 0.2);
      gr.addColorStop(0, 'rgba(255,210,140,.7)'); gr.addColorStop(1, 'rgba(255,210,140,0)');
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
    }
  }
};
// Pencerenin ardındaki loş oda: perde, tül ya da stor; camda gökyüzü yansıması.
function windowPaint(g, s, r, v, lit) {
  const bg = g.createLinearGradient(0, 0, 0, s);
  if (lit) { bg.addColorStop(0, '#f3c98a'); bg.addColorStop(1, '#8a5428'); } else { bg.addColorStop(0, '#433a31'); bg.addColorStop(0.6, '#2a231d'); bg.addColorStop(1, '#17120e'); }
  g.fillStyle = bg; g.fillRect(0, 0, s, s);
  g.fillStyle = lit ? 'rgba(90,50,20,.35)' : 'rgba(0,0,0,.3)';
  g.fillRect(s * (0.3 + r() * 0.2), s * 0.62, s * 0.3, s * 0.38);
  g.fillRect(s * (0.2 + r() * 0.4), s * 0.22, s * 0.16, s * 0.2);
  if (lit) { const lg = g.createRadialGradient(s * 0.5, s * 0.15, 0, s * 0.5, s * 0.15, s * 0.45); lg.addColorStop(0, 'rgba(255,240,200,.85)'); lg.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = lg; g.fillRect(0, 0, s, s); }
  const cols = [[[244, 240, 230], true], [[201, 164, 106], false], [[138, 58, 42], false], [[225, 218, 200], false]];
  const [c, lace] = cols[v % 4], rgb = (a) => `rgba(${c.join(',')},${a})`;
  if (v % 4 === 3) { // yarı inik stor
    const h = s * (0.3 + r() * 0.25);
    g.fillStyle = rgb(0.95); g.fillRect(0, 0, s, h);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, h - 4, s, 4);
  } else for (const side of [0, 1]) {
    const w = s * (0.2 + r() * 0.12), x0 = side ? s - w : 0;
    for (let k = 0; k < 6; k++) {
      const gx = x0 + (k / 6) * w, gr = g.createLinearGradient(gx, 0, gx + w / 6, 0);
      gr.addColorStop(0, rgb(lace ? 0.55 : 0.85)); gr.addColorStop(0.5, rgb(lace ? 0.85 : 1)); gr.addColorStop(1, rgb(lace ? 0.55 : 0.75));
      g.fillStyle = gr; g.fillRect(gx, 0, w / 6 + 1, s);
    }
    if (lace) { g.fillStyle = 'rgba(255,255,255,.3)'; for (let y = 6; y < s; y += 10) for (let x = x0 + 3; x < x0 + w; x += 10) g.fillRect(x, y, 2, 2); }
  }
  const rf = g.createLinearGradient(0, 0, s, s);
  rf.addColorStop(0, 'rgba(255,255,255,.16)'); rf.addColorStop(0.45, 'rgba(255,255,255,.03)'); rf.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rf; g.fillRect(0, 0, s, s);
}
// Dükkân vitrini: raflar ve mallar.
function shopPaint(g, s, r, lit) {
  const bg = g.createLinearGradient(0, 0, 0, s);
  if (lit) { bg.addColorStop(0, '#e8bf86'); bg.addColorStop(1, '#7a4a24'); } else { bg.addColorStop(0, '#3d342b'); bg.addColorStop(1, '#1a1511'); }
  g.fillStyle = bg; g.fillRect(0, 0, s, s);
  for (const y of [0.3, 0.55, 0.8]) {
    for (let x = 6; x < s - 10; x += 8 + r() * 18) {
      const hh = 8 + r() * 26;
      g.globalAlpha = lit ? 0.9 : 0.55;
      g.fillStyle = shade([160, 130, 90], (r() - 0.5) * 120);
      g.fillRect(x, s * y - hh, 6 + r() * 12, hh);
    }
    g.globalAlpha = 1;
    g.fillStyle = lit ? 'rgba(80,45,20,.7)' : 'rgba(10,8,6,.7)'; g.fillRect(0, s * y, s, s * 0.025);
  }
  const rf = g.createLinearGradient(0, 0, s, s);
  rf.addColorStop(0, 'rgba(255,255,255,.18)'); rf.addColorStop(0.5, 'rgba(255,255,255,.02)'); rf.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rf; g.fillRect(0, 0, s, s);
}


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
  } else if (kind === 'deniz') { // fırtınalı deniz ve yelkenli
    bg.addColorStop(0, '#8d8a7a'); bg.addColorStop(0.5, '#cbbd94'); bg.addColorStop(0.52, '#3d4b48'); bg.addColorStop(1, '#1f2a28');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    blot(g, w, r, 12, 'rgba(60,60,58,.28)', 40, 140);
    for (let i = 0; i < 260; i++) { const y = h * (0.53 + r() * 0.45); g.strokeStyle = r() < 0.3 ? 'rgba(230,220,190,.35)' : 'rgba(20,30,28,.35)'; g.lineWidth = 2 + r() * 3; g.beginPath(); const x0 = r() * w; g.moveTo(x0, y); g.lineTo(x0 + 20 + r() * 60, y + (r() - 0.5) * 6); g.stroke(); }
    g.fillStyle = '#2a2018'; g.beginPath(); g.moveTo(w * 0.36, h * 0.6); g.lineTo(w * 0.6, h * 0.6); g.lineTo(w * 0.56, h * 0.63); g.lineTo(w * 0.4, h * 0.63); g.fill();
    g.fillStyle = '#e4d8b8'; g.beginPath(); g.moveTo(w * 0.48, h * 0.32); g.lineTo(w * 0.48, h * 0.59); g.lineTo(w * 0.36, h * 0.59); g.fill();
    g.fillStyle = '#cdbf9c'; g.beginPath(); g.moveTo(w * 0.5, h * 0.36); g.lineTo(w * 0.5, h * 0.59); g.lineTo(w * 0.6, h * 0.59); g.fill();
  } else if (kind === 'figur') { // koyu zeminde oturan kadın
    bg.addColorStop(0, '#3b2f24'); bg.addColorStop(1, '#16110c'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    blot(g, w, r, 10, 'rgba(110,85,55,.2)', 50, 170);
    g.fillStyle = '#5a1e1a'; g.beginPath(); g.ellipse(w * 0.5, h * 0.82, w * 0.36, h * 0.3, 0, 0, PI * 2); g.fill();
    g.fillStyle = '#3a1512'; g.beginPath(); g.ellipse(w * 0.5, h * 0.55, w * 0.17, h * 0.17, 0, 0, PI * 2); g.fill();
    const fc = g.createRadialGradient(w * 0.48, h * 0.3, 6, w * 0.5, h * 0.32, 60); fc.addColorStop(0, '#ead6b4'); fc.addColorStop(1, '#9c7d5a');
    g.fillStyle = fc; g.beginPath(); g.ellipse(w * 0.5, h * 0.32, 44, 58, 0.1, 0, PI * 2); g.fill();
    g.fillStyle = '#20150d'; g.beginPath(); g.ellipse(w * 0.5, h * 0.26, 56, 40, 0, PI, 0); g.fill();
    g.fillStyle = '#d8c3a0'; g.beginPath(); g.ellipse(w * 0.42, h * 0.68, 30, 18, 0.4, 0, PI * 2); g.fill();
  } else if (kind === 'sehir') { // akşamüstü ıslak cadde
    bg.addColorStop(0, '#6e6558'); bg.addColorStop(0.55, '#b39a72'); bg.addColorStop(0.56, '#3a342c'); bg.addColorStop(1, '#221d18');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) { const x = i * 60 - 20 + r() * 20, bh = h * (0.25 + r() * 0.25); g.fillStyle = shade([70, 60, 50], (r() - 0.5) * 30); g.fillRect(x, h * 0.56 - bh, 58, bh); }
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(240,200,120,.75)'; g.fillRect(r() * w, h * (0.2 + r() * 0.3), 4, 6); }
    for (let i = 0; i < 120; i++) { const x = r() * w; g.strokeStyle = 'rgba(230,190,120,.22)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, h * 0.6); g.lineTo(x + (r() - 0.5) * 6, h * (0.62 + r() * 0.3)); g.stroke(); }
    for (let i = 0; i < 6; i++) { const x = r() * w; g.fillStyle = '#15110d'; g.fillRect(x, h * 0.6, 10, 36); g.beginPath(); g.arc(x + 5, h * 0.6 - 6, 7, 0, PI * 2); g.fill(); }
  } else if (kind === 'cicek') { // vazoda çiçekler
    bg.addColorStop(0, '#2f2820'); bg.addColorStop(1, '#130f0b'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4b3826'; g.fillRect(0, h * 0.74, w, h * 0.26);
    g.fillStyle = '#6f6a5a'; g.beginPath(); g.ellipse(w * 0.5, h * 0.64, 58, 90, 0, 0, PI * 2); g.fill();
    for (let i = 0; i < 26; i++) { const a = r() * PI * 2, rr = r() * 130; g.fillStyle = ['#c9a27a', '#e6dcc4', '#9c3b2c', '#d0b45c', '#b9745a'][(r() * 5) | 0]; g.beginPath(); g.arc(w * 0.5 + Math.cos(a) * rr, h * 0.33 + Math.sin(a) * rr * 0.7, 14 + r() * 18, 0, PI * 2); g.fill(); }
    for (let i = 0; i < 18; i++) { g.fillStyle = 'rgba(60,75,40,.7)'; g.beginPath(); g.ellipse(w * 0.5 + (r() - 0.5) * 240, h * 0.38 + (r() - 0.5) * 180, 18, 7, r() * 3, 0, PI * 2); g.fill(); }
  } else if (kind === 'kis') { // karlı köy yolu
    bg.addColorStop(0, '#a7a497'); bg.addColorStop(0.5, '#d9d3c2'); bg.addColorStop(1, '#bdb6a2'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(90,85,75,.5)'; g.beginPath(); g.moveTo(w * 0.45, h * 0.5); g.lineTo(w * 0.55, h * 0.5); g.lineTo(w * 0.9, h); g.lineTo(w * 0.1, h); g.fill();
    g.strokeStyle = '#3a3128';
    for (let i = 0; i < 7; i++) { const x = r() * w, y = h * (0.5 + r() * 0.1); g.lineWidth = 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 140 - r() * 90); g.stroke(); g.lineWidth = 2; for (let j = 0; j < 9; j++) { const yy = y - 40 - r() * 160; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + (r() - 0.5) * 90, yy - 30 - r() * 40); g.stroke(); } }
    g.fillStyle = '#5a4a3a'; g.fillRect(w * 0.66, h * 0.42, 80, 60); g.fillStyle = '#e8e2d4'; g.beginPath(); g.moveTo(w * 0.64, h * 0.42); g.lineTo(w * 0.66 + 40, h * 0.34); g.lineTo(w * 0.66 + 92, h * 0.42); g.fill();
  } else { // natürmort
    bg.addColorStop(0, '#3a3026'); bg.addColorStop(1, '#1d1712'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = '#6b4c30'; g.fillRect(0, h * 0.66, w, h * 0.34);
    g.fillStyle = '#c9b48a'; g.beginPath(); g.ellipse(w * 0.42, h * 0.52, 60, 110, 0, 0, PI * 2); g.fill();
    for (const [x, c] of [[0.6, '#a8402a'], [0.7, '#c9a24a'], [0.3, '#7a8a3a']]) { g.fillStyle = c; g.beginPath(); g.arc(w * x, h * 0.66, 30, 0, PI * 2); g.fill(); }
  }
  speck(g, w, r, 14000, ['rgba(255,240,210,.05)', 'rgba(0,0,0,.07)'], 2);
  if (!kind.startsWith('soyut')) { // eski tablolar: sararmış vernik, kenar kararması, kraklör
    g.fillStyle = 'rgba(150,110,40,.14)'; g.fillRect(0, 0, w, h);
    const vg = g.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.85); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(30,20,8,.35)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(25,18,10,.16)'; g.lineWidth = 0.8;
    for (let i = 0; i < 260; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += (r() - 0.5) * 26; y += (r() - 0.5) * 26; g.lineTo(x, y); } g.stroke(); }
  }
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
const texd = (name, color, o = {}) => mat(name + color + JSON.stringify(o), () => std({
  map: tx(name), bumpMap: soft(name), bumpScale: (o.bump ?? 1.2) * 0.75,
  roughnessMap: rough(name, ...(o.rough || [0.62, 1])), roughness: 1, color, ...o.extra
}));
const decal = (name) => mat(name, () => std({ map: tx(name), transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, roughness: 1 }));
const M = {
  plaster: (c = '#ddd2bb') => texd('plaster', c, { bump: 0.8 }),
  stone: (c = '#d8ccb2') => texd('ashlar', c, { bump: 1.8, rough: [0.55, 1] }),
  moloz: (c = '#ffffff') => texd('moloz', c, { bump: 2.6, rough: [0.6, 1] }),
  brick: (c = '#ffffff') => texd('brick', c, { bump: 1.6 }),
  cobble: (c = '#ffffff') => texd('cobble', c, { bump: 2.6, rough: [0.22, 0.9] }),
  setts: (c = '#ffffff') => texd('setts', c, { bump: 2, rough: [0.2, 0.85] }),
  slabs: (c = '#ffffff') => texd('slabs', c, { bump: 1.4, rough: [0.3, 0.9] }),
  roof: (c = '#d6bcac') => texd('roof', c, { bump: 2.4, rough: [0.5, 0.95] }), // solmuş, isli kiremit
  slate: (c = '#ffffff') => texd('slate', c, { bump: 1.4, rough: [0.32, 0.8] }),
  wood: (c = '#ffffff') => texd('wood', c, { bump: 0.9, rough: [0.4, 0.85] }),
  parquet: (c = '#ffffff') => texd('parquet', c, { bump: 0.6, rough: [0.22, 0.6] }),
  herring: (c = '#ffffff') => texd('herring', c, { bump: 0.7, rough: [0.2, 0.55] }),
  marble: (c = '#ffffff') => texd('marble', c, { bump: 0.2, rough: [0.06, 0.28] }),
  grass: (c = '#ffffff') => texd('grass', c, { bump: 1.2 }),
  gravel: (c = '#ffffff') => texd('gravel', c, { bump: 1.8 }),
  dirt: (c = '#ffffff') => texd('dirt', c, { bump: 1.5 }),
  leaf: (c = '#ffffff') => texd('leaf', c, { bump: 2.5, rough: [0.5, 0.9] }),
  foliage: (c = '#ffffff') => mat('foliage' + c, () => std({ map: leafCard(), color: c, alphaTest: 0.42, side: T.DoubleSide, roughness: 0.82 })),
  bark: (c = '#ffffff') => texd('bark', c, { bump: 3 }),
  velvet: (c = '#ffffff') => texd('velvet', c, { bump: 0.4, rough: [0.85, 1] }),
  wallpaper: (c = '#ffffff') => texd('wallpaper', c, { bump: 0.3, rough: [0.5, 0.9] }),
  damask: (c = '#ffffff') => texd('damask', c, { bump: 0.3, rough: [0.45, 0.85] }),
  cini: () => texd('cini', '#ffffff', { bump: 0.3, rough: [0.12, 0.4] }),
  panjur: (c = '#ffffff') => texd('panjur', c, { bump: 1.2, rough: [0.5, 0.9] }),
  leather: (c = '#ffffff') => texd('leather', c, { bump: 0.8, rough: [0.35, 0.75] }),
  stripe: () => texd('stripe', '#ffffff', { bump: 0.2 }),
  affiche: () => texd('affiche', '#ffffff', { bump: 0.3 }),
  paint: (c) => texd('boya', c, { bump: 0.35, rough: [0.38, 0.85] }),
  iron: (c = '#2d2b28') => texd('pas', c, { bump: 0.6, rough: [0.35, 0.85], extra: { metalness: 0.65 } }),
  gold: () => texd('pas', '#c9a04a', { bump: 0.25, rough: [0.18, 0.5], extra: { metalness: 1 } }),
  bronze: () => texd('pas', '#5d4a33', { bump: 0.4, rough: [0.3, 0.65], extra: { metalness: 0.85 } }),
  glass: () => mat('glass', () => std({ color: '#7d8a92', roughness: 0.05, metalness: 0.7, envMapIntensity: 1.4 })),
  win: (v = 0) => mat('win' + v, () => std({ map: tx('pencere:' + v), roughness: 0.04, metalness: 0.2, envMapIntensity: 2.4 })),
  winLit: (v = 0) => mat('winlit' + v, () => std({ map: tx('penlit:' + v), emissive: '#ffffff', emissiveMap: tx('penlit:' + v), emissiveIntensity: 0.7, roughness: 0.08 })),
  vitrin: () => mat('vitrin', () => std({ map: tx('vitrin'), roughness: 0.04, metalness: 0.2, envMapIntensity: 2.4 })),
  vitrinLit: () => mat('vitrinlit', () => std({ map: tx('vitlit'), emissive: '#ffffff', emissiveMap: tx('vitlit'), emissiveIntensity: 0.6, roughness: 0.08 })),
  glassLit: () => M.winLit(0),
  mirror: () => mat('mirror', () => std({ color: '#d4d8d8', roughness: 0.03, metalness: 1, envMapIntensity: 1.6 })),
  kir: () => decal('kir'),
  akinti: () => decal('akinti'),
  emit: (c, i = 2) => mat('emit' + c + i, () => std({ color: c, emissive: c, emissiveIntensity: i })),
  canvas: (kind) => mat('canvas' + kind, () => std({ map: painting(kind), roughnessMap: rough('boya', 0.45, 0.8), roughness: 1, bumpMap: tx('boya'), bumpScale: 0.6 })),
  clock: () => mat('clock', () => std({ map: clockFace(), roughness: 0.35 }))
};
// Dönem tabelası: yazılı levha dokusu (isteğe bağlı ışıklı).
function signMat(text, bg = '#2b2620', fg = '#e9d9b0', lit = false) {
  return mat('sign' + text + bg + lit, () => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 192;
    const g = c.getContext('2d'), r = rng(text);
    g.fillStyle = bg; g.fillRect(0, 0, 1024, 192);
    g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(16, 16, 992, 160);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 108;
    do { size -= 4; g.font = `600 ${size}px Georgia, "Times New Roman", serif`; } while (g.measureText(text).width > 920 && size > 36);
    g.fillText(text, 512, 100);
    for (let i = 0; i < 1600; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.06)'; g.fillRect(r() * 1024, r() * 192, 2, 2); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = maxAniso;
    return std(lit ? { map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 1.3, roughness: 0.4 } : { map: t, roughness: 0.7, bumpMap: tx('boya'), bumpScale: 0.3 });
  });
}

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
  const lit = G.r() < (G.night ? 0.42 : G.dusk ? 0.22 : 0), vv = (G.r() * 4) | 0;
  const fr = M.paint(o.frame || '#efe9dc'), trim = o.trimMat || M.plaster(o.trim || '#eee6d6'), t = 0.08;
  const gm = lit ? M.winLit(vv) : M.win(vv);
  bx(gm, Ff, u, v + wh / 2, z0 + 0.02, ww, wh, 0.04, 0, false);
  if (o.arch || o.pointed) {
    const AG = o.pointed ? POINTED : ARCH;
    put(AG, trim, Ff, u, v + wh, z0 + 0.03, ww + 0.36, ww + 0.36, 0.08);
    put(AG, gm, Ff, u, v + wh, z0 + 0.06, ww, ww, 0.04, 0, 0, 0, false);
  }
  bx(fr, Ff, u, v + wh + t / 2, z0 + 0.05, ww + 2 * t, t, 0.1, 0, false);
  bx(fr, Ff, u, v - t / 2, z0 + 0.05, ww + 2 * t, t, 0.1, 0, false);
  bx(fr, Ff, u - ww / 2 - t / 2, v + wh / 2, z0 + 0.05, t, wh, 0.1, 0, false);
  bx(fr, Ff, u + ww / 2 + t / 2, v + wh / 2, z0 + 0.05, t, wh, 0.1, 0, false);
  bx(fr, Ff, u, v + wh * 0.68, z0 + 0.05, ww, 0.05, 0.06, 0, false);
  bx(fr, Ff, u, v + wh * 0.34, z0 + 0.05, 0.05, wh * 0.68, 0.06, 0, false);
  bx(trim, Ff, u, v - 0.12, z0 + 0.12, ww + 0.34, 0.09, 0.26); // denizlik
  if (v > 1.5) put(PLANE, M.akinti(), Ff, u, v - 0.75, z0 + 0.014, ww + 0.25, 1.2, 1, 0, 0, 0, false); // denizlik altından inen kir
  if (o.surround) { // profilli pencere pervazı
    for (const sg of [-1, 1]) bx(trim, Ff, u + sg * (ww / 2 + 0.2), v + wh / 2, z0 + 0.06, 0.18, wh + 0.36, 0.1, 0, false);
    bx(trim, Ff, u, v + wh + 0.13, z0 + 0.06, ww + 0.58, 0.16, 0.1, 0, false);
  }
  if (o.panel) bx(trim, Ff, u, v - 0.62, z0 + 0.04, ww * 0.86, 0.66, 0.06, 0, false); // pencere altı aynası
  if (o.pediment) {
    put(BOX, trim, Ff, u - ww / 4 - 0.08, v + wh + 0.32, z0 + 0.09, ww / 2 + 0.5, 0.12, 0.18, 0, 0, 0.32);
    put(BOX, trim, Ff, u + ww / 4 + 0.08, v + wh + 0.32, z0 + 0.09, ww / 2 + 0.5, 0.12, 0.18, 0, 0, -0.32);
  } else if (o.segment) put(ARCH, trim, Ff, u, v + wh + 0.3, z0 + 0.1, ww + 0.7, 0.62, 0.18); // basık kemerli alınlık
  else if (o.hood) { // konsollu düz alınlık
    bx(trim, Ff, u, v + wh + 0.44, z0 + 0.16, ww + 0.72, 0.15, 0.34);
    for (const sg of [-1, 1]) bx(trim, Ff, u + sg * (ww / 2 + 0.24), v + wh + 0.22, z0 + 0.12, 0.14, 0.32, 0.22);
  } else if (!o.arch && !o.pointed) bx(trim, Ff, u, v + wh + 0.2, z0 + 0.07, ww + 0.42, 0.22, 0.14); // lento
  if (o.flowers && v > 2 && G.r() < 0.35) { // pencere önünde sardunya saksısı
    bx(M.wood('#6b4a30'), Ff, u, v - 0.02, z0 + 0.28, ww * 0.9, 0.2, 0.22);
    const bc = ['#b3261e', '#d4506a', '#c8402c', '#f0e6dc'][(G.r() * 4) | 0];
    for (let k = 0; k < 7; k++) {
      const bu = u - ww * 0.4 + (k / 6) * ww * 0.8;
      put(SPH, M.leaf('#a8b880'), Ff, bu, v + 0.14, z0 + 0.3, 0.26, 0.2, 0.24, 0, 0, 0, false);
      if (k % 2 === 0) put(SPH, M.paint(bc), Ff, bu + 0.04, v + 0.26, z0 + 0.34, 0.13, 0.12, 0.13, 0, 0, 0, false);
    }
  }
  if (o.shutters) for (const s of [-1, 1]) {
    bx(M.panjur(o.shutters), Ff, u + s * (ww / 2 + t + ww * 0.25), v + wh / 2, z0 + 0.05, ww * 0.48, wh, 0.05);
    for (const y of [0.15, 0.85]) bx(M.iron(), Ff, u + s * (ww / 2 + t + 0.04), v + wh * y, z0 + 0.08, 0.1, 0.04, 0.03, 0, false); // menteşe
  }
}
function doorAt(Ff, u, dw, dh, o = {}) {
  if (o.z) Ff = Ff.clone().multiply(new T.Matrix4().makeTranslation(0, 0, o.z));
  const wood = M.wood(o.door || '#5a3a24'), trim = M.plaster(o.trim || '#eee6d6');
  bx(M.paint('#1b1612'), Ff, u, dh / 2, 0.01, dw + 0.1, dh, 0.02, 0, false);
  for (const s of [-1, 1]) {
    bx(wood, Ff, u + (s * dw) / 4, dh * 0.4, 0.05, dw / 2 - 0.03, dh * 0.8, 0.06);
    for (const y of [0.18, 0.5]) bx(wood, Ff, u + (s * dw) / 4, dh * y, 0.09, dw / 2 - 0.25, dh * 0.22, 0.03, 0, false);
  }
  bx(M.glass(), Ff, u, dh * 0.9, 0.03, dw, dh * 0.18, 0.03, 0, false);
  bx(trim, Ff, u, dh + 0.18, 0.1, dw + 0.6, 0.3, 0.2);
  for (const s of [-1, 1]) bx(trim, Ff, u + s * (dw / 2 + 0.14), dh / 2, 0.08, 0.22, dh, 0.16);
  if (o.step !== false) bx(M.stone(), Ff, u, 0.09, 0.45, dw + 0.8, 0.18, 0.7);
  if (o.canopy) {
    bx(M.iron(), Ff, u, dh + 0.55, 0.75, dw + 1.4, 0.08, 1.5);
    for (const s of [-1, 1]) put(BOX, M.iron(), Ff, u + s * (dw / 2 + 0.5), dh + 0.25, 0.45, 0.05, 0.7, 0.05, -0.9, 0, 0);
  }
}
function shopAt(Ff, u, sw, fh, o = {}) {
  const gw = sw - 0.7, gh = fh * 0.62, base = 0.55;
  bx(M.wood('#3e2a1c'), Ff, u, base / 2, 0.06, gw + 0.2, base, 0.12);
  bx(G.r() < (G.night ? 0.6 : G.dusk ? 0.45 : 0) ? M.vitrinLit() : M.vitrin(), Ff, u, base + gh / 2, 0.03, gw, gh, 0.04, 0, false);
  for (let k = 0; k <= 3; k++) bx(M.wood('#3e2a1c'), Ff, u - gw / 2 + (k * gw) / 3, base + gh / 2, 0.07, 0.09, gh, 0.1, 0, false);
  bx(M.wood('#3e2a1c'), Ff, u, base + gh + 0.05, 0.07, gw + 0.2, 0.1, 0.12);
  put(BOX, o.text ? signMat(o.text, o.sign) : M.paint(o.sign || '#2b2620'), Ff, u, base + gh + 0.42, 0.06, gw + 0.2, 0.6, 0.1);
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
  const fh = (h - (o.roof === 'flat' ? 1.1 : 0.7)) / floors;
  if (o.stoneGround) { // taş zemin kat, üstte sıvalı kat
    place(wbox(M.moloz(o.stoneColor), w, fh, d, 2.2), F, 0, fh / 2, 0);
    place(wbox(wall, w, h - fh, d, 3), F, 0, fh + (h - fh) / 2, 0);
  } else place(wbox(wall, w, h, d, 3), F, 0, h / 2, 0);
  const pl = o.stoneGround ? 0 : o.plinth ?? 0.9;
  if (pl) place(wbox(M.stone(o.plinthColor), w + 0.14, pl, d + 0.14, 2), F, 0, pl / 2, 0);
  if (o.cini) place(wbox(M.cini(), w + 0.04, 0.5, d + 0.04, 0.5), F, 0, h - 0.72, 0, { cast: false });
  if (o.roof !== 'none') {
    bx(trim, F, 0, h - 0.2, 0, w + 0.26, 0.4, d + 0.26);
    bx(trim, F, 0, h + 0.06, 0, w + 0.5, 0.14, d + 0.5);
  }
  for (let f = 1; f < floors; f++) bx(trim, F, 0, f * fh + 0.02, 0, w + 0.08, 0.16, d + 0.08);
  for (const face of o.faces || ['front']) facade(F, face, w, d, fh, floors, o, h);
  if (o.roof !== 'flat' && o.roof !== 'none') for (const s of [-1, 1]) { // yağmur iniş boruları
    const pm = M.iron('#6a655d');
    cyl(pm, F, s * (w / 2 - 0.16), h / 2, d / 2 + 0.1, 0.055, h, CYL6);
    for (let y = 1.2; y < h; y += 2) bx(pm, F, s * (w / 2 - 0.16), y, d / 2 + 0.05, 0.16, 0.04, 0.1, 0, false);
    put(CONE, pm, F, s * (w / 2 - 0.16), h - 0.1, d / 2 + 0.1, 0.22, 0.25, 0.22, PI, 0, 0, false);
  }
  roof(F, w, d, h, o, wall);
  collide(x, z, w, d, ry);
}
function facade(F, face, w, d, fh, floors, o, h) {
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
      if (ground && face === 'front' && i === mid && o.door !== false) {
        const dh = Math.min(fh * 0.82, 3.1);
        doorAt(Ff, u, Math.min(1.8, bw * 0.55), dh, { canopy: o.canopy, trim: o.trim, door: o.doorColor });
        if (o.doorSign) put(BOX, signMat(o.doorSign, '#1f3a2e'), Ff, u, dh + 0.9, 0.14, Math.min(len * 0.6, 6.4), 0.6, 0.06);
        continue;
      }
      if (ground && o.shops && face === 'front') { shopAt(Ff, u, bw, fh, { awning: G.r() < 0.6, sign: ['#2b2620', '#3d2a1f', '#22303a', '#4a1f18'][(G.r() * 4) | 0], text: o.signs ? o.signs[(G.r() * o.signs.length) | 0] : null }); continue; }
      const ww = Math.min(o.winW || 1.25, bw * 0.52), wh = fh * (o.winH || 0.56);
      const v = f * fh + (ground ? Math.max(fh * 0.3, (o.plinth ?? 0.9) + 0.3) : fh * 0.24);
      const balc = !ground && o.balcony?.includes(f) && (i === mid || (n > 4 && (i === 1 || i === n - 2)));
      windowAt(Ff, u, balc ? f * fh + 0.12 : v, ww, balc ? wh + (v - f * fh) - 0.12 : wh, {
        arch: (o.arch && ground) || o.archAll, pointed: o.pointed && f < 2, pediment: o.pediment === f, shutters: o.shutters, frame: o.frameColor, trim: o.trim, flowers: o.flowers,
        segment: o.gz && f === 2, hood: o.gz && f > 2, surround: o.gz && !ground, panel: o.gz && !ground && !balc
      });
      if (balc) balconyAt(Ff, u, f * fh + 0.05, Math.min(bw * 0.8, 2.6));
    }
  }
  const trimM = M.plaster(o.trim || '#efe8da');
  if (o.rustic) { // zemin katta kesme taş ayaklar ve kuşak
    for (let i = 0; i <= n; i++) bx(M.stone(o.rusticColor || '#d6c8aa'), Ff, -len / 2 + i * bw, fh / 2, 0.07, 0.6, fh, 0.14);
    bx(M.stone(o.rusticColor || '#d6c8aa'), Ff, 0, fh - 0.16, 0.08, len + 0.1, 0.32, 0.16);
    if (o.gz) for (let i = 0; i <= n; i++) for (let y = 0.55; y < fh - 0.4; y += 0.5) bx(M.paint('#3e362c'), Ff, -len / 2 + i * bw, y, 0.143, 0.6, 0.035, 0.01, 0, false); // bosaj derzleri
  }
  if (o.erker && face === 'front' && n > 2) { // üst katlarda cepheden taşan cumba (Erker)
    const ui = n - 2, u = -len / 2 + (ui + 0.5) * bw, ew = bw * 0.82, ed = 0.95, y0 = fh, y1 = floors * fh - 0.15;
    const wallM = o.wallMat || M.plaster(o.color || '#d9cdb5');
    place(wbox(wallM, ew, y1 - y0, ed, 3), Ff, u, (y0 + y1) / 2, ed / 2);
    put(BOX, trimM, Ff, u, y0 - 0.25, ed * 0.4, ew, 0.5, ed * 0.8); // taşıyıcı konsol
    put(BOX, trimM, Ff, u, y0 - 0.6, 0.25, ew * 0.7, 0.3, 0.5);
    for (let f = 1; f < floors; f++) {
      bx(trimM, Ff, u, f * fh + 0.02, ed / 2, ew + 0.1, 0.16, ed + 0.1);
      windowAt(Ff, u, f * fh + fh * 0.24, Math.min(1.25, ew * 0.5), fh * 0.56, { frame: o.frameColor, trim: o.trim, surround: true, panel: true, hood: true }, ed);
    }
    bx(trimM, Ff, u, y1 + 0.08, ed / 2, ew + 0.3, 0.18, ed + 0.3);
    put(HEMI, M.slate('#6f8378'), Ff, u, y1 + 0.17, ed / 2, ew * 0.9, 0.9, ed * 1.2); // bakır kubbecik
  }
  if (o.tower && face === 'front') { // köşe kulesi
    const tx0 = len / 2 - 1.5, wallM = o.wallMat || M.plaster(o.color || '#d9cdb5');
    put(CYL, wallM, Ff, tx0, (fh + h) / 2, 0.9, 3.4, h - fh, 3.4);
    for (let f = 1; f < floors; f++) windowAt(Ff, tx0, f * fh + fh * 0.24, 0.9, fh * 0.56, { frame: o.frameColor, trim: o.trim, surround: true }, 2.6);
    put(CYL, trimM, Ff, tx0, h + 0.1, 0.9, 3.8, 0.3, 3.8);
    put(CYL, wallM, Ff, tx0, h + 1.0, 0.9, 3.0, 1.6, 3.0);
    put(HEMI, M.slate('#6f8378'), Ff, tx0, h + 1.8, 0.9, 3.4, 3.6, 3.4);
    put(CYL, M.slate('#6f8378'), Ff, tx0, h + 4.0, 0.9, 0.7, 1.0, 0.7);
    put(CONE, M.slate('#6f8378'), Ff, tx0, h + 5.0, 0.9, 0.7, 1.2, 0.7);
    cyl(M.gold(), Ff, tx0, h + 5.9, 0.9, 0.04, 0.8, CYL6);
  }
  if (o.pilasters) for (let i = 0; i <= n; i++) bx(trimM, Ff, -len / 2 + i * bw, (fh + h - 0.4) / 2, 0.06, 0.4, h - 0.4 - fh, 0.12);
  if (o.consoles) for (let u = -len / 2 + 0.45; u < len / 2; u += 0.9) bx(trimM, Ff, u, h - 0.58, 0.14, 0.16, 0.34, 0.28);
  // eskime: dipte kir ve nem, korniş altından inen yağmur izleri
  const zb = (o.plinth ?? 0.9) && !o.stoneGround ? 0.075 : 0.012;
  const segs = Math.max(1, Math.round(len / 6)), sl = len / segs;
  for (let k = 0; k < segs; k++) {
    const u = -len / 2 + (k + 0.5) * sl, fl = k % 2 ? -1 : 1;
    put(PLANE, M.kir(), Ff, u, 0.95, zb, sl * fl, 1.9, 1, 0, 0, 0, false);
    put(PLANE, M.akinti(), Ff, u, h - 1.9, 0.012, sl * fl, 2.6, 1, 0, 0, 0, false);
  }
  if (o.cumba && face === 'front') { // üst kata taşan ahşap cumba
    const cw = Math.min(3.4, len * 0.45), cd = 0.75, cy = fh * 1.5;
    place(wbox(o.cumbaWood ? M.wood('#a8845e') : M.plaster(o.color || '#ece5d6'), cw, fh * 0.98, cd, o.cumbaWood ? 1.6 : 3), Ff, 0, cy + 0.05, cd / 2);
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
  const rm = o.roofMat || M.roof(o.roofColor || '#d6bcac'); // solmuş, isli kiremit
  if (type === 'mansard') {
    const sl = M.slate();
    place(new T.Mesh(roofGeo(w + 0.2, d + 0.2, 3.2, 0.9, 0.9), [sl, sl]), F, 0, h + 0.13, 0);
    place(new T.Mesh(roofGeo(w - 1.6, d - 1.6, 1.3, Math.min(w, d) / 2 - 1, Math.min(w, d) / 2 - 1), [sl, sl]), F, 0, h + 3.33, 0);
    const n = Math.max(1, Math.round(w / (o.bay || 3.2)));
    for (let i = 0; i < n; i++) { // çatı pencereleri
      const u = -w / 2 + (i + 0.5) * (w / n);
      bx(M.plaster(o.trim || '#efe8da'), F, u, h + 1.55, d / 2 - 0.35, 1.2, 1.7, 1.0);
      bx(G.r() < (G.night ? 0.3 : G.dusk ? 0.18 : 0) ? M.winLit(i % 4) : M.win(i % 4), F, u, h + 1.5, d / 2 + 0.16, 0.7, 1.05, 0.04, 0, false);
      bx(sl, F, u, h + 2.45, d / 2 - 0.35, 1.4, 0.14, 1.2);
    }
  } else {
    const W = w + ov * 2, D = d + ov * 2, rh = o.roofH || Math.min(w, d) * 0.34;
    const ix = type === 'gable' ? 0 : Math.min(W, D) / 2, iz = Math.min(W, D) / 2;
    place(new T.Mesh(roofGeo(W, D, rh, ix, type === 'gable' ? D / 2 : iz), [rm, type === 'gable' ? wall : rm]), F, 0, h + 0.13, 0);
    if (ov > 0.3) bx(M.wood('#5b4230'), F, 0, h + 0.06, 0, W - 0.1, 0.12, D - 0.1); // saçak altı
    if (o.brackets) for (let u = -w / 2 + 0.6; u < w / 2; u += 1.2) for (const s of [-1, 1]) bx(M.wood('#5b4230'), F, u, h - 0.12, s * (d / 2 + ov * 0.45), 0.12, 0.34, ov * 0.9); // saçak konsolları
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
// Yaprak kartı dokusu: saydam zemin üzerinde üst üste binen tek tek yapraklar.
let LEAFCARD = null;
function leafCard() {
  if (LEAFCARD) return LEAFCARD;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'), r = rng('yaprak-karti');
  for (let i = 0; i < 1500; i++) {
    const a = r() * PI * 2, d = Math.pow(r(), 0.6) * 230, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d * 0.9;
    const l = 10 + r() * 14, t = r() * PI * 2, k = 0.55 + r() * 0.45;
    g.save(); g.translate(x, y); g.rotate(t);
    g.fillStyle = `rgb(${(96 + r() * 70) * k | 0},${(118 + r() * 66) * k | 0},${(58 + r() * 40) * k | 0})`;
    g.beginPath(); g.ellipse(0, 0, l, l * 0.42, 0, 0, PI * 2); g.fill();
    g.strokeStyle = 'rgba(30,40,18,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke();
    g.restore();
  }
  LEAFCARD = new T.CanvasTexture(c); LEAFCARD.colorSpace = T.SRGBColorSpace; LEAFCARD.anisotropy = maxAniso;
  return LEAFCARD;
}
// Ağacın tacı yakındaki bir binaya (büyük çarpışma kutusu) taşacaksa tac daraltılır; sığmıyorsa ağaç dikilmez.
function treeRoom(x, z) {
  let d = Infinity;
  for (const [a, b, c, e] of G.col) {
    if ((b - a) * (e - c) < 4) continue;
    d = Math.min(d, Math.hypot(Math.max(a - x, 0, x - b), Math.max(c - z, 0, z - e)));
  }
  return d;
}
function tree(x, z, s = 1, kind = 'yaprak') {
  const reach = (kind === 'zeytin' ? 2.6 : 4.8) * s, room = treeRoom(x, z);
  if (room < 1.6) return;
  const hs = clamp((room - 0.3) / reach, 0.42, 1); // tacın yatay ölçeği
  const r = G.r, bark = M.bark(kind === 'zeytin' ? '#a89d8c' : '#8e8478');
  const tones = kind === 'zeytin' ? ['#b7c2a6', '#a3b092', '#c4ccb4'] : kind === 'cinar' ? ['#a9b47a', '#96a46c', '#b8b884'] : ['#93a068', '#7f8f5a', '#a6a872'];
  const inner = M.leaf(kind === 'zeytin' ? '#7d876c' : '#5d6a40');
  const clumps = [];
  if (kind === 'zeytin') {
    const th = 1.4 * s;
    put(LIMB, bark, null, x, 0, z, 0.26 * s, th, 0.26 * s, 0.16, 0, 0.1);
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7 + r(), tilt = (0.5 + r() * 0.35) * hs, len = (1.1 + r() * 0.5) * s;
      put(LIMB, bark, null, x, th * 0.9, z, 0.12 * s, len, 0.12 * s, Math.sin(a) * tilt, 0, -Math.cos(a) * tilt);
      clumps.push([x + Math.cos(a) * Math.sin(tilt) * len, th * 0.9 + Math.cos(tilt) * len + 0.3 * s, z + Math.sin(a) * Math.sin(tilt) * len, 0.95 * s]);
    }
    clumps.push([x, th + 1.3 * s, z, 1.1 * s]);
  } else {
    const th = (2.8 + r() * 0.8) * s;
    put(LIMB, bark, null, x, 0, z, 0.38 * s, th, 0.38 * s);
    for (const a of [0, 2.1, 4.2]) put(LIMB, bark, null, x + Math.cos(a) * 0.12 * s, 0, z + Math.sin(a) * 0.12 * s, 0.14 * s, 0.5 * s, 0.14 * s, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); // kök çıkıntıları
    const nb = 5 + ((r() * 2) | 0);
    for (let k = 0; k < nb; k++) { // ana dallar ve uçlarında yaprak kümeleri
      const a = (k / nb) * PI * 2 + r() * 0.6, tilt = (0.45 + r() * 0.4) * hs, len = (2.2 + r() * 1.2) * s, y0 = th * (0.82 + r() * 0.18);
      put(LIMB, bark, null, x, y0, z, 0.15 * s, len, 0.15 * s, Math.sin(a) * tilt, 0, -Math.cos(a) * tilt);
      const ex = x + Math.cos(a) * Math.sin(tilt) * len, ey = y0 + Math.cos(tilt) * len, ez = z + Math.sin(a) * Math.sin(tilt) * len;
      for (let j = 0; j < 2; j++) {
        const b = a + (j ? 0.7 : -0.7), t2 = tilt + 0.25 * hs, l2 = len * 0.45;
        put(LIMB, bark, null, ex, ey - 0.15 * s, ez, 0.07 * s, l2, 0.07 * s, Math.sin(b) * t2, 0, -Math.cos(b) * t2);
        clumps.push([ex + Math.cos(b) * Math.sin(t2) * l2, ey + Math.cos(t2) * l2, ez + Math.sin(b) * Math.sin(t2) * l2, (1.15 + r() * 0.5) * s]);
      }
      clumps.push([ex, ey + 0.4 * s, ez, (1.3 + r() * 0.4) * s]);
    }
    clumps.push([x, th + 3.0 * s, z, 1.9 * s]);
  }
  for (const [cx, cy, cz, R0] of clumps) {
    const R = R0 * (0.55 + 0.45 * hs);
    put(CROWNS[(r() * 3) | 0], inner, null, cx, cy, cz, R * 1.45, R * 1.2, R * 1.45, 0, r() * 6, 0); // gölgeli iç hacim
    const n = 7 + ((r() * 3) | 0);
    for (let k = 0; k < n; k++) {
      const m = M.foliage(tones[(r() * 3) | 0]), sz = R * (1.5 + r() * 0.6);
      put(PLANE, m, null, cx + (r() - 0.5) * R, cy + (r() - 0.4) * R * 0.8, cz + (r() - 0.5) * R, sz, sz, sz, r() * PI, r() * PI, r() * PI);
    }
  }
  collide(x, z, 0.6 * s, 0.6 * s);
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
  const iron = M.iron('#22201d'), h = o.h || 4.2, lit = G.night || G.dusk || o.lit;
  put(BASE, iron, null, x, 0.06, z, 0.52, 0.12, 0.52);
  put(BASE, iron, null, x, 0.42, z, 0.34, 0.62, 0.34);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * PI * 2; bx(iron, null, x + Math.cos(a) * 0.15, 0.42, z + Math.sin(a) * 0.15, 0.03, 0.5, 0.03, -a); } // yivler
  put(SPH, iron, null, x, 0.8, z, 0.24, 0.1, 0.24);
  put(TAPER, iron, null, x, 0.8 + (h - 0.8) / 2, z, 1, h - 0.8, 1);
  for (const y of [1.5, h - 0.6]) put(TORUS, iron, null, x, y, z, 0.13, 0.13, 0.25, PI / 2, 0, 0);
  bx(iron, null, x, h - 0.85, z, 0.86, 0.03, 0.03); // merdiven dayama kolu
  for (const sx of [-1, 1]) put(SPH, iron, null, x + sx * 0.43, h - 0.85, z, 0.06, 0.06, 0.06);
  const ly = h + 0.04, gh = 0.64;
  put(CYL6, iron, null, x, ly, z, 0.46, 0.05, 0.46);
  put(SPH, iron, null, x, ly - 0.06, z, 0.12, 0.12, 0.12);
  put(LANT, lit ? M.emit('#ffc982', 2.2) : M.glass(), null, x, ly + gh / 2 + 0.03, z, 1, gh, 1, 0, 0, 0, false);
  for (let k = 0; k < 6; k++) { // fener kafesinin köşe çubukları
    const a = (k / 6) * PI * 2;
    put(BOX, iron, null, x + Math.cos(a) * 0.25, ly + gh / 2 + 0.03, z + Math.sin(a) * 0.25, 0.022, gh + 0.04, 0.022, Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15);
  }
  put(CYL6, iron, null, x, ly + gh + 0.05, z, 0.7, 0.04, 0.7);
  put(HEXCONE, iron, null, x, ly + gh + 0.22, z, 0.72, 0.32, 0.72);
  put(CYL, iron, null, x, ly + gh + 0.42, z, 0.07, 0.12, 0.07);
  put(SPH, iron, null, x, ly + gh + 0.52, z, 0.1, 0.1, 0.1);
  if (lit) G.lamps.push(Object.assign(V(x, ly + gh / 2, z), { i: o.i ?? 20, d: 22 }));
  collide(x, z, 0.4, 0.4);
}
function bench(x, z, ry = 0) {
  const F = frameAt(x, 0, z, ry), wood = M.wood('#6f5034'), iron = M.iron('#1d1c1a');
  for (let k = 0; k < 5; k++) bx(wood, F, 0, 0.445, -0.2 + k * 0.096, 1.9, 0.035, 0.078);
  for (let k = 0; k < 3; k++) put(BOX, wood, F, 0, 0.62 + k * 0.12, -0.31 - k * 0.028, 1.9, 0.085, 0.03, -0.24, 0, 0);
  for (const sx of [-0.86, 0.86]) {
    put(BOX, iron, F, sx, 0.22, 0.17, 0.05, 0.47, 0.05, 0.16, 0, 0);           // ön ayak
    put(BOX, iron, F, sx, 0.5, -0.27, 0.05, 1.02, 0.05, -0.24, 0, 0);          // arka ayak ve sırt
    bx(iron, F, sx, 0.41, -0.04, 0.05, 0.04, 0.52);                            // oturak taşıyıcı
    put(BOX, iron, F, sx, 0.66, 0.02, 0.05, 0.035, 0.42, 0.12, 0, 0);          // kolçak
    put(TORUS, iron, F, sx, 0.6, 0.22, 0.13, 0.13, 0.13, 0, PI / 2, 0);        // kolçak kıvrımı
    put(TORUS, iron, F, sx, 0.2, -0.05, 0.16, 0.16, 0.16, 0, PI / 2, 0);       // yan süs
    for (const sz of [0.21, -0.38]) put(SPH, iron, F, sx, 0.02, sz, 0.08, 0.05, 0.1);
  }
  bx(iron, F, 0, 0.21, 0, 0.04, 0.42, 0.04);
  collide(x, z, 1.95, 0.85, ry);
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
// Kale tepesi: tepesi düz, yamaçları kıvrımlı arazi. hY(x, z) yükseklik verir; evler ve surlar yamaca oturur.
function tepe(cx, cz, R, H, top, color) {
  const sm = (t) => t * t * (3 - 2 * t);
  const hY = (x, z) => {
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) * (1 + 0.12 * Math.sin(Math.atan2(dz, dx) * 3 + 0.7));
    const t = clamp((R - d) / (R - top), 0, 1), e = t * (1 - t) * 4;
    return H * sm(t) + e * (2.4 * Math.sin(x * 0.09 + 1.1) * Math.sin(z * 0.07) + 1.2 * Math.sin(x * 0.23 + z * 0.19)) + (t >= 1 ? 0.6 * Math.sin(x * 0.2) * Math.cos(z * 0.17) : 0);
  };
  const n = 110, geo = new T.PlaneGeometry(R * 2.3, R * 2.3, n, n).rotateX(-PI / 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, hY(p.getX(i) + cx, p.getZ(i) + cz) - 0.05);
  geo.computeVertexNormals();
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * R * 0.45, uv.getY(i) * R * 0.45);
  const m = new T.Mesh(geo, M.grass(color));
  m.position.set(cx, 0, cz); m.receiveShadow = true; m.castShadow = true;
  G.group.add(m);
  return hY;
}
// Ankara Kalesi: kayalık düzlüğü saran iç kale, sık aralı beşgen (pruva biçimli) burçlar, devşirme mermer bloklar,
// en yüksek noktada Akkale; yamaçta ikinci sur ve kerpiç-ahşap eski Ankara evleri.
function kale(cx, cz, hY) {
  const st = M.moloz('#93887a'), sp = M.stone('#ddd6c8'), r = G.r;
  if (!CYL5) CYL5 = new T.CylinderGeometry(0.5, 0.5, 1, 5);
  const ring = (rx, rz, N, h, from, to, tower) => {
    const pts = [];
    for (let k = 0; k <= N; k++) {
      const a = from + (k / N) * (to - from), q = 1 + 0.08 * Math.sin(k * 2.3);
      const x = cx + Math.cos(a) * rx * q, z = cz + Math.sin(a) * rz * q;
      pts.push({ x, z, a, y: hY(x, z) });
    }
    for (let k = 0; k < N; k++) {
      const A = pts[k], B = pts[k + 1], len = Math.hypot(B.x - A.x, B.z - A.z), ang = Math.atan2(-(B.z - A.z), B.x - A.x);
      const base = Math.min(A.y, B.y) - 2, top = Math.max(A.y, B.y) + h, mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
      place(wbox(st, len + 0.6, top - base, 2.4, 2.6), null, mx, (base + top) / 2, mz, { ry: ang });
      const F = frameAt(mx, top, mz, ang);
      for (let m = -len / 2 + 0.6; m < len / 2 - 0.3; m += 1.5) bx(st, F, m, 0.55, -0.7, 0.8, 1.1, 1.0);
      for (let j = 0; j < 3; j++) bx(sp, F, (r() - 0.5) * (len - 2), -2 - r() * (h - 3), -1.22, 0.8 + r() * 1.4, 0.4 + r() * 0.4, 0.06, 0, false); // devşirme mermer
      for (let j = 0; j < 2; j++) bx(M.paint('#1d1914'), F, (r() - 0.5) * (len - 3), -1.6, -1.22, 0.22, 0.7, 0.04, 0, false); // mazgal
    }
    if (tower) for (let k = 0; k <= N; k++) {
      const P = pts[k], base = P.y - 2.5, top = P.y + h + 2.6, ox = Math.cos(P.a) * 1.6, oz = Math.sin(P.a) * 1.6;
      put(CYL5, st, null, P.x + ox, (base + top) / 2, P.z + oz, tower, top - base, tower, 0, PI / 2 - P.a, 0);
      for (let m = 0; m < 5; m++) { const b = PI / 2 - P.a + (m / 5) * PI * 2 + PI / 5; bx(st, null, P.x + ox + Math.sin(b) * tower * 0.36, top + 0.5, P.z + oz + Math.cos(b) * tower * 0.36, 0.9, 1, 0.9, -b); }
    }
    return pts;
  };
  // kayalık: düzlüğün kenarında andezit kaya çıkıntıları
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * PI * 2 + r() * 0.3, x = cx + Math.cos(a) * 33, z = cz + Math.sin(a) * 25, g = blob(k * 3.1).scale(7 + r() * 5, 4 + r() * 3, 6 + r() * 4);
    place(new T.Mesh(g, M.stone('#7a7164')), null, x, hY(x, z) - 1.2, z, { ry: r() * PI });
  }
  const inner = ring(30, 22, 14, 8.5, 0, PI * 2, 6.4);
  ring(48, 40, 9, 5.5, PI * 1.05, PI * 1.95, 5.2); // yamaçtaki dış sur (şehre bakan yüz)
  // Akkale: en yüksek köşede kare kule
  const T0 = inner.reduce((a, b) => (b.z < a.z && b.x < cx ? b : a), inner[0]), ty = T0.y + 15;
  place(wbox(st, 8, ty - T0.y + 2, 8, 2.6), null, T0.x, (T0.y - 2 + ty) / 2, T0.z);
  for (let m = 0; m < 4; m++) for (let j = -2; j <= 2; j++) { const b = (m * PI) / 2; bx(st, null, T0.x + Math.cos(b) * 3.7 - Math.sin(b) * j * 1.5, ty + 0.55, T0.z + Math.sin(b) * 3.7 + Math.cos(b) * j * 1.5, 0.9, 1.1, 0.9, b); }
  for (const yy of [ty - 4, ty - 8]) bx(M.paint('#1d1914'), null, T0.x, yy, T0.z - 4.03, 0.3, 1.1, 0.06, 0, false);
  // şehre bakan kale kapısı
  const gi = inner.reduce((a, b) => (b.z < a.z ? b : a), inner[0]), F = frameAt(gi.x, gi.y, gi.z - 1.3, 0);
  put(ARCH, M.paint('#15110d'), F, 0, 3.2, 0, 3.2, 3.2, 0.1, 0, 0, 0, false);
  bx(M.paint('#15110d'), F, 0, 1.6, 0, 3.2, 3.2, 0.1, 0, false);
  put(ARCH, sp, F, 0, 3.2, -0.05, 4.2, 4.2, 0.12);
  // yamaca tırmanan eski Ankara evleri: taş zemin, kerpiç/ahşap üst kat, cumba, solmuş kiremit
  const cols = ['#c9b48e', '#bfa883', '#d4c3a0', '#b8a07c', '#cbb593'], placed = [];
  for (let k = 0; k < 60; k++) {
    const a = PI * 1.12 + r() * PI * 0.76, d = 42 + r() * 44, x = cx + Math.cos(a) * d * 1.05, z = cz + Math.sin(a) * d * 0.9;
    if (Math.hypot(x - cx, z - cz) < 38 || placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 11)) continue; // evler üst üste binmez
    placed.push([x, z]);
    const w = 6 + r() * 3, y0 = hY(x + Math.cos(a) * 3.5, z + Math.sin(a) * 3.5) - 1.1;
    building({ x, z, y: y0, w, d: 6.5, h: 5.8 + r() * 1.2, ry: PI / 2 - a + (r() - 0.5) * 0.35, floors: 2, color: cols[k % cols.length], stoneGround: true, stoneColor: '#b7aa94', roof: 'hip', eave: 0.7, chimneys: 1, cumba: r() < 0.5, cumbaWood: r() < 0.5, shutters: r() < 0.3 ? '#5b4a36' : undefined, door: r() < 0.5 });
  }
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
// Oymalı yaldız çerçeve (1890-1910): dış silme, koyu kasetta, iç yaldız pervaz, köşe ve orta süsler.
function frame1900(F, u, v, w, h, kind, lit = true) {
  const gold = M.gold(), dark = M.paint('#4a3519'), b = Math.max(0.16, w * 0.12), big = kind === 'portre';
  bx(gold, F, u, v, 0.05, w + 2 * b, h + 2 * b, 0.1);
  for (const sy of [-1, 1]) bx(gold, F, u, v + sy * (h / 2 + b - 0.03), 0.12, w + 2 * b, 0.06, 0.08, 0, false); // dış silme
  for (const sx of [-1, 1]) bx(gold, F, u + sx * (w / 2 + b - 0.03), v, 0.12, 0.06, h + 2 * b, 0.08, 0, false);
  bx(dark, F, u, v, 0.11, w + b * 1.1, h + b * 1.1, 0.02, 0, false); // kasetta
  for (const sy of [-1, 1]) bx(gold, F, u, v + sy * (h / 2 + 0.02), 0.13, w + 0.08, 0.04, 0.04, 0, false); // iç pervaz
  for (const sx of [-1, 1]) bx(gold, F, u + sx * (w / 2 + 0.02), v, 0.13, 0.04, h + 0.08, 0.04, 0, false);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { // köşe süsleri
    put(BOX, gold, F, u + sx * (w / 2 + b * 0.55), v + sy * (h / 2 + b * 0.55), 0.15, b * 1.05, b * 1.05, 0.08, 0, 0, PI / 4);
    put(HEMI, gold, F, u + sx * (w / 2 + b * 0.55), v + sy * (h / 2 + b * 0.55), 0.18, b * 0.7, b * 0.7, b * 0.5, PI / 2, 0, 0);
  }
  for (const sy of [-1, 1]) put(HEMI, gold, F, u, v + sy * (h / 2 + b * 0.55), 0.14, b * (big ? 2.6 : 1.5), b * 0.9, b * 0.6, PI / 2, 0, 0); // deniz kabuğu orta süsler
  for (const sx of [-1, 1]) put(HEMI, gold, F, u + sx * (w / 2 + b * 0.55), v, 0.14, b * 0.9, b * 1.5, b * 0.6, PI / 2, 0, 0);
  if (big) put(SPH, gold, F, u, v + h / 2 + b * 1.05, 0.12, b * 2.2, b * 1.2, 0.1); // kartuş
  put(BOX, M.canvas(kind), F, u, v, 0.125, w, h, 0.01, 0, 0, 0, false);
  if (lit) { // pirinç tablo lambası: diğer eserlerde çok loş, portrede belirgin
    const y = v + h / 2 + b + 0.3, brass = M.gold();
    for (const sx of [-0.22, 0.22]) bx(brass, F, u + sx * w, y + 0.05, 0.16, 0.022, 0.022, 0.3, 0, false);
    put(CYL, brass, F, u, y, 0.32, 0.08, w * 0.62, 0.08, 0, 0, PI / 2, false);
    bx(M.emit('#ffdcaa', big ? 2.4 : 1.4), F, u, y - 0.04, 0.33, w * 0.58, 0.012, 0.03, 0, false);
    G.lamps.push(Object.assign(V(u, y - 0.3, 0.6).applyMatrix4(F), big ? { i: 9, d: 6, c: '#ffd9a6', pri: 99 } : { i: G.picI || 2, d: 4.6, c: '#ffd2a0' }));
  }
}
function painting3d(F, u, v, w, h, kind, z0 = 0, panel = true) {
  const gold = M.gold(), b = Math.max(0.09, w * 0.08);
  bx(gold, F, u, v, z0 + 0.04, w + 2 * b, h + 2 * b, 0.08);
  bx(M.paint('#6f5326'), F, u, v, z0 + 0.09, w + b * 0.5, h + b * 0.5, 0.03, 0, false);
  put(BOX, M.canvas(kind), F, u, v, z0 + 0.11, w, h, 0.01, 0, 0, 0, false);
  bx(M.paint('#efe6d4'), F, u + w / 2 - 0.12, v - h / 2 - b - 0.14, z0 + 0.02, 0.24, 0.12, 0.02, 0, false); // künye etiketi
  if (G.pictureLights) {
    const y = v + h / 2 + b + 0.22, brass = M.gold();
    for (const sx of [-0.25, 0.25]) bx(brass, F, u + sx * w, y + 0.06, z0 + 0.14, 0.025, 0.025, 0.26, 0, false);
    put(CYL, brass, F, u, y, z0 + 0.28, 0.07, w * 0.7, 0.07, 0, 0, PI / 2, false);
    bx(M.emit('#ffdcaa', 2.4), F, u, y - 0.035, z0 + 0.29, w * 0.66, 0.012, 0.03, 0, false);
    G.lamps.push(Object.assign(V(u, y - 0.25, z0 + 0.55).applyMatrix4(F), { i: kind === 'portre' ? 7 : G.picI || 5, d: 4.5, c: '#ffd9a6', pri: kind === 'portre' ? 99 : 0 }));
  }
  if (panel) { // duvardaki çıtalı pano
    const tr = M.plaster('#efe8d8'), pw = w + 2 * b + 1.0, ph = h + 2 * b + 1.0;
    for (const sy of [-1, 1]) bx(tr, F, u, v + (sy * ph) / 2, z0 + 0.03, pw + 0.06, 0.06, 0.05, 0, false);
    for (const sx of [-1, 1]) bx(tr, F, u + (sx * pw) / 2, v, z0 + 0.03, 0.06, ph, 0.05, 0, false);
  }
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
// Mekân öğeleri
// =====================================================================
const TR = ['ECZANE', 'KIRTASİYE', 'TERZİHANE', 'LOKANTA', 'KİTAPÇI', 'SAATÇİ', 'BERBER', 'KUNDURACI', 'MANİFATURA', 'FOTOĞRAFHANE', 'PASTAHANE', 'ATTAR'];
const DE = ['CAFÉ', 'BÄCKEREI', 'TABAK', 'BUCHHANDLUNG', 'UHREN', 'APOTHEKE', 'KONDITOREI', 'HUTMACHER', 'PHOTOGRAPHIE', 'DELIKATESSEN', 'SCHNEIDEREI', 'WEINSTUBE'];

// Ahşap elektrik ve telgraf direkleri, aralarında teller.
function poles(x, z0, z1, step = 26) {
  const wood = M.wood('#7a6048'), zs = [];
  for (let z = z0; z >= z1; z -= step) {
    cyl(wood, null, x, 4, z, 0.13, 8, CYL6);
    bx(wood, null, x, 7.5, z, 1.8, 0.12, 0.12);
    for (const dx of [-0.75, -0.25, 0.25, 0.75]) cyl(M.paint('#e8e2d4'), null, x + dx, 7.65, z, 0.05, 0.16, CYL6);
    collide(x, z, 0.35, 0.35);
    zs.push(z);
  }
  for (let i = 1; i < zs.length; i++) for (const dx of [-0.75, -0.25, 0.25, 0.75]) bx(M.iron('#222222'), null, x + dx, 7.72, (zs[i - 1] + zs[i]) / 2, 0.035, 0.035, step, 0, false);
}
// Taş bahçe duvarı; kiremit örtülü, isteğe bağlı ahşap kapılı.
function gardenWall(x, z, len, ry, gate) {
  const F = frameAt(x, 0, z, ry), st = M.moloz('#d6cab2'), h = 2.1;
  if (gate) {
    const gw = 1.3, side = (len - gw) / 2;
    for (const s of [-1, 1]) place(wbox(st, side, h, 0.6, 2), F, s * (gw / 2 + side / 2), h / 2, 0);
    bx(M.wood('#6b4a2f'), F, 0, 1.0, 0.05, gw, 2.0, 0.08);
    for (let k = 0; k < 6; k++) bx(M.wood('#5a3e26'), F, -gw / 2 + 0.11 + k * 0.215, 1.0, 0.1, 0.03, 1.9, 0.02, 0, false);
    place(new T.Mesh(roofGeo(gw + 0.8, 1.0, 0.45, 0, 0.5), [M.roof(), M.roof()]), F, 0, 2.18, 0);
  } else place(wbox(st, len, h, 0.6, 2), F, 0, h / 2, 0);
  bx(M.roof(), F, 0, h + 0.06, 0, len + 0.1, 0.12, 0.8);
  collide(x, z, len, 0.6, ry);
}
// Birinci Ulusal Mimarlık üslubunda kubbeli köşe kulesi.
function kule(x, z, h) {
  const st = M.stone('#e2d3b2');
  place(wbox(st, 4.4, h, 4.4, 3), null, x, h / 2, z);
  place(wbox(M.cini(), 4.44, 0.5, 4.44, 0.5), null, x, h - 0.7, z, { cast: false });
  bx(M.plaster('#efe5d0'), null, x, h + 0.1, z, 5, 0.25, 5);
  cyl(st, null, x, h + 0.9, z, 1.9, 1.4);
  put(HEMI, M.slate('#8a929b'), null, x, h + 1.6, z, 4.2, 3.2, 4.2);
  cyl(M.gold(), null, x, h + 3.4, z, 0.05, 1.0, CYL6);
  for (let f = 0; f < 3; f++) windowAt(frameAt(x, 0, z + 2.2), 0, 2 + f * 4.6, 0.8, 1.7, { pointed: true, trim: '#efe5d0' });
  collide(x, z, 4.4, 4.4);
}
// Zafer Sütunu: kırmızı granit kaide ve sütunlu galeri, yivli gövde, yaldızlı top namlusu halkaları, kanatlı Viktorya.
function siegessaule(cx, cz) {
  const stn = M.stone('#d6c6a6'), red = M.stone('#a2645a'), gold = M.gold();
  slab(stn, 13, 2, 13, cx, 1, cz); slab(red, 9.5, 2.6, 9.5, cx, 3.3, cz);
  cyl(red, null, cx, 8.4, cz, 3.6, 7.6);
  for (let k = 0; k < 16; k++) { const a = (k / 16) * PI * 2; cyl(stn, null, cx + Math.cos(a) * 4.35, 8.4, cz + Math.sin(a) * 4.35, 0.32, 7.6); }
  cyl(stn, null, cx, 12.6, cz, 4.9, 0.8);
  for (let t = 0; t < 4; t++) {
    const y0 = 13 + t * 7.5, R = 1.6 - t * 0.06;
    cyl(stn, null, cx, y0 + 3.75, cz, R, 7.5);
    for (let f = 0; f < 20; f++) { const a = (f / 20) * PI * 2; cyl(stn, null, cx + Math.cos(a) * R, y0 + 3.75, cz + Math.sin(a) * R, 0.09, 7.4, CYL6); }
    if (t) {
      cyl(gold, null, cx, y0, cz, R + 0.25, 1.1);
      for (let f = 0; f < 12; f++) { const a = (f / 12) * PI * 2; put(CYL, gold, null, cx + Math.cos(a) * (R + 0.45), y0, cz + Math.sin(a) * (R + 0.45), 0.36, 0.9, 0.36, 0, PI - a, PI / 2); }
    }
  }
  bx(stn, null, cx, 43.6, cz, 4, 1.2, 4);
  cyl(gold, null, cx, 44.6, cz, 0.9, 0.8);
  put(CONE, gold, null, cx, 47.2, cz, 1.7, 4.4, 1.7);
  cyl(gold, null, cx, 49.6, cz, 0.42, 1.2);
  put(SPH, gold, null, cx, 50.6, cz, 0.85, 0.95, 0.85);
  for (const s of [-1, 1]) put(BOX, gold, null, cx + s * 1.3, 50, cz + 0.55, 0.15, 4.2, 1.8, -0.35, 0, s * 0.5);
  put(CYL, gold, null, cx + 0.9, 51.2, cz, 0.18, 2.0, 0.18, 0, 0, -0.5);
  put(TORUS, gold, null, cx + 1.45, 52.3, cz, 1.0, 1.0, 1.0, PI / 2, 0, 0);
  collide(cx, cz, 13, 13);
}
// Çim ve ot öbekleri (duvar dipleri, kaldırım kenarları).
// Parkta yere düşmüş yapraklar.
function leaves(x0, x1, z0, z1, n) {
  const r = G.r, cols = ['#b08a4a', '#9a7a3a', '#c2a060', '#8a6a3a'];
  for (let i = 0; i < n; i++) put(BOX, M.paint(cols[i % 4]), null, x0 + r() * (x1 - x0), 0.035, z0 + r() * (z1 - z0), 0.12, 0.005, 0.08, 0, r() * 6, 0, false);
}
// Taş bordürlü çiçek tarhı.
function flowerBed(x, z, w, l) {
  const r = G.r;
  slab(M.stone('#cfc4ad'), w + 0.3, 0.3, l + 0.3, x, 0.15, z, 2, { cast: false });
  slab(M.dirt('#8a6a48'), w, 0.32, l, x, 0.16, z, 2, { cast: false });
  const cols = ['#b3261e', '#e0b040', '#d4506a', '#f0e6dc'];
  for (let i = 0; i < w * l * 4; i++) {
    const fx = x + (r() - 0.5) * w * 0.9, fz = z + (r() - 0.5) * l * 0.9;
    put(SPH, M.leaf('#9aa86a'), null, fx, 0.4, fz, 0.32, 0.24, 0.32, 0, 0, 0, false);
    if (r() < 0.6) put(SPH, M.paint(cols[(r() * 4) | 0]), null, fx + 0.05, 0.52, fz, 0.12, 0.1, 0.12, 0, 0, 0, false);
  }
  collide(x, z, w + 0.3, l + 0.3);
}
// Gazete ve tütün kulübesi: sekizgen gövde, ilan kaplı, sivri çatı.
function kiosk(x, z, ry = 0) {
  const F = frameAt(x, 0, z, ry), green = M.paint('#3a4a3c');
  put(CYL, green, F, 0, 0.5, 0, 2.2, 1.0, 2.2);
  put(CYL, M.affiche(), F, 0, 1.7, 0, 2.1, 1.4, 2.1);
  put(CYL, green, F, 0, 2.5, 0, 2.4, 0.2, 2.4);
  put(CONE, green, F, 0, 3.05, 0, 2.7, 0.9, 2.7);
  put(SPH, M.gold(), F, 0, 3.6, 0, 0.18, 0.18, 0.18);
  bx(M.vitrin(), F, 0, 1.5, 1.06, 1.0, 0.7, 0.04, 0, false);
  bx(M.wood('#7a5a3c'), F, 0, 1.12, 1.2, 1.3, 0.06, 0.35);
  for (let k = 0; k < 6; k++) bx(M.paint(['#efe6d0', '#e8dcc0'][k % 2]), F, -0.5 + k * 0.2, 1.17, 1.22, 0.17, 0.02, 0.24, 0, false); // gazeteler
  collide(x, z, 2.4, 2.4);
}
// Pişmiş toprak saksı, içinde çalı.
function saksi(x, z, s = 1) {
  put(CYL, M.brick('#d08a64'), null, x, 0.28 * s, z, 0.5 * s, 0.56 * s, 0.5 * s);
  put(CYL, M.brick('#c07a54'), null, x, 0.58 * s, z, 0.58 * s, 0.06 * s, 0.58 * s);
  put(CROWNS[(G.r() * 3) | 0], M.leaf('#a3ae7c'), null, x, 0.85 * s, z, 0.7 * s, 0.6 * s, 0.7 * s);
  if (G.r() < 0.6) for (let k = 0; k < 4; k++) put(SPH, M.paint('#b3261e'), null, x + (G.r() - 0.5) * 0.4 * s, 1.0 * s, z + (G.r() - 0.5) * 0.4 * s, 0.1, 0.08, 0.1, 0, 0, 0, false);
  collide(x, z, 0.6 * s, 0.6 * s);
}
// Toprak küp.
function kup(x, z) {
  put(SPH, M.brick('#c88660'), null, x, 0.45, z, 0.7, 0.85, 0.7);
  put(CYL, M.brick('#b8765a'), null, x, 0.88, z, 0.36, 0.14, 0.36);
  collide(x, z, 0.7, 0.7);
}
// Duvar dibine istiflenmiş odun.
function odun(x, z, ry) {
  const F = frameAt(x, 0, z, ry), r = G.r;
  for (let row = 0; row < 4; row++) for (let k = 0; k < 7 - row; k++) put(CYL, M.bark('#c8b49a'), F, -0.9 + k * 0.26 + row * 0.13, 0.12 + row * 0.22, 0, 0.24, 0.9 + r() * 0.2, 0.24, PI / 2, 0, 0);
  collide(x, z, 1, 2, ry);
}
// Bahçe kapısı üstünde asma çardağı.
function asma(x, z, ry, w) {
  const F = frameAt(x, 0, z, ry), wood = M.wood('#6b4a30');
  for (const s of [-1, 1]) bx(wood, F, s * w * 0.6, 1.5, 1.2, 0.1, 3.0, 0.1);
  for (let k = -1; k <= 1; k++) bx(wood, F, k * w * 0.4, 3.0, 0.6, 0.08, 0.08, 1.6);
  for (let k = 0; k < 6; k++) put(CROWNS[k % 3], M.leaf('#a6b47a'), F, (G.r() - 0.5) * w * 1.4, 3.1 + G.r() * 0.3, 0.2 + G.r() * 1.0, 1.0, 0.45, 0.9);
  for (let k = 0; k < 4; k++) { // üzüm salkımı: sapı ve aşağı doğru incelen küçük taneler
    const cx = (G.r() - 0.5) * w, cz = 0.5 + G.r() * 0.8, gm = M.paint('#4a3346');
    bx(M.wood('#5a4a30'), F, cx, 3.0, cz, 0.015, 0.12, 0.015, 0, false);
    for (let j = 0; j < 9; j++) { const t = j / 9, rr = 0.07 * (1 - t); put(SPH, gm, F, cx + Math.cos(j * 2.4) * rr, 2.92 - t * 0.24, cz + Math.sin(j * 2.4) * rr, 0.055, 0.055, 0.055, 0, 0, 0, false); }
  }
}
// Duvara yaslanmış bisiklet.
function bisiklet(x, z, ry) {
  const F = frameAt(x, 0, z, ry + PI / 2), iron = M.iron('#2a2826');
  for (const s of [-0.55, 0.55]) put(TORUS, iron, F, s, 0.35, 0, 0.7, 0.7, 0.35, 0, 0, 0, false);
  put(BOX, iron, F, -0.15, 0.55, 0, 0.75, 0.04, 0.04, 0, 0, 0.5, false);
  put(BOX, iron, F, 0.2, 0.6, 0, 0.75, 0.04, 0.04, 0, 0, -0.4, false);
  bx(iron, F, -0.15, 0.62, 0, 0.04, 0.5, 0.04, 0, false);
  bx(iron, F, 0.45, 0.72, 0, 0.04, 0.6, 0.04, 0, false);
  bx(M.leather('#4a3020'), F, -0.18, 0.88, 0, 0.22, 0.05, 0.12, 0, false);
  bx(iron, F, 0.45, 1.02, 0, 0.04, 0.04, 0.5, 0, false);
  collide(x, z, 0.5, 1.4, ry);
}
function hydrant(x, z) {
  const m = M.paint('#7a2a20');
  cyl(m, null, x, 0.4, z, 0.12, 0.8); put(HEMI, m, null, x, 0.8, z, 0.26, 0.2, 0.26);
  put(CYL, m, null, x, 0.55, z, 0.1, 0.4, 0.1, 0, 0, PI / 2);
  collide(x, z, 0.3, 0.3);
}
// Kaldırımda kahve masası ve iki sandalye.
function cafeTable(x, z) {
  const iron = M.iron();
  cyl(iron, null, x, 0.37, z, 0.04, 0.74, CYL6); cyl(M.marble(), null, x, 0.76, z, 0.36, 0.03);
  cyl(M.glass(), null, x + 0.1, 0.83, z, 0.04, 0.1);
  for (const s of [-1, 1]) {
    const CF = frameAt(x, 0, z + s * 0.6, s > 0 ? 0 : PI);
    put(CYL, M.wood('#3a2416'), CF, 0, 0.46, 0, 0.4, 0.04, 0.4);
    for (const [qx, qz] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]]) bx(iron, CF, qx, 0.23, qz, 0.03, 0.46, 0.03);
    bx(M.wood('#3a2416'), CF, 0, 0.72, 0.19, 0.36, 0.45, 0.03);
  }
  collide(x, z, 0.9, 1.7);
}
// Kabare masasında bardaklar, şişe, kül tablası.
function tableSet(x, z) {
  const r = G.r, gl = mat('kadeh', () => std({ color: '#e8eef0', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.45, envMapIntensity: 2 }));
  for (let k = 0; k < 2 + ((r() * 2) | 0); k++) {
    const a = r() * PI * 2, gx = x + Math.cos(a) * 0.28, gz = z + Math.sin(a) * 0.28;
    put(CYL, gl, null, gx, 0.85, gz, 0.07, 0.14, 0.07, 0, 0, 0, false);
    put(CYL, M.paint('#b8862e'), null, gx, 0.82, gz, 0.06, 0.07, 0.06, 0, 0, 0, false);
  }
  if (r() < 0.5) put(CYL6, mat('bottle1', () => std({ color: '#6b3a1e', roughness: 0.12, metalness: 0.3 })), null, x - 0.2, 0.93, z + 0.1, 0.08, 0.3, 0.08, 0, 0, 0, false);
  put(CYL, M.gold(), null, x + 0.22, 0.79, z - 0.15, 0.14, 0.02, 0.14, 0, 0, 0, false);
}
// Ayaklı portmanto, üstünde palto ve şapka.
function vestiyer(x, z) {
  const w = M.wood('#3a2416');
  cyl(w, null, x, 0.9, z, 0.03, 1.8, CYL6);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * PI * 2; put(BOX, w, null, x + Math.cos(a) * 0.18, 0.12, z + Math.sin(a) * 0.18, 0.4, 0.04, 0.04, 0, -a, 0.3); }
  put(CYL, M.velvet('#2a2a30'), null, x + 0.12, 1.2, z, 0.34, 0.9, 0.22, 0, 0, 0.08);
  put(CYL, M.velvet('#4a3a2a'), null, x, 1.84, z, 0.3, 0.1, 0.3); put(CYL, M.velvet('#4a3a2a'), null, x, 1.92, z, 0.2, 0.14, 0.2);
  collide(x, z, 0.5, 0.5);
}
// Galeri girişinde katalog kürsüsü.
function kursu(x, z, ry) {
  const F = frameAt(x, 0, z, ry), w = M.wood('#7a5234'), dk = M.wood('#4a3020');
  bx(dk, F, 0, 0.04, 0, 0.56, 0.08, 0.46);                                  // kaide
  put(BASE, w, F, 0, 0.12, 0, 0.42, 0.08, 0.36);
  cyl(w, F, 0, 0.55, 0, 0.07, 0.86);                                        // tornalı gövde
  for (const y of [0.3, 0.8]) cyl(dk, F, 0, y, 0, 0.09, 0.05);
  put(BOX, w, F, 0, 1.04, 0, 0.62, 0.05, 0.46, 0.3, 0, 0);                  // eğik tabla
  put(BOX, dk, F, 0, 1.0, 0.23, 0.62, 0.06, 0.03, 0.3, 0, 0);               // defter tutucu çıta
  for (const s of [-1, 1]) put(BOX, M.paint('#e6dcc6'), F, s * 0.14, 1.075, -0.01, 0.27, 0.015, 0.36, 0.3, 0, s * -0.06, false); // açık defter
  put(BOX, M.paint('#3a1c18'), F, 0, 1.065, -0.01, 0.58, 0.01, 0.4, 0.3, 0, 0, false);
  collide(x, z, 0.7, 0.6, ry);
}
function bekciSandalye(x, z, ry) {
  const F = frameAt(x, 0, z, ry), w = M.wood('#4a2e1a');
  bx(M.velvet('#7a2e26'), F, 0, 0.46, 0, 0.45, 0.06, 0.45);
  for (const [qx, qz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) bx(w, F, qx, 0.22, qz, 0.04, 0.44, 0.04);
  bx(w, F, 0, 0.8, -0.21, 0.45, 0.6, 0.04);
  collide(x, z, 0.6, 0.6, ry);
}
// Peronda bagaj el arabası.
function yukArabasi(x, z, ry) {
  const F = frameAt(x, 0, z, ry), wood = M.wood('#7a5a3c'), iron = M.iron();
  bx(wood, F, 0, 0.5, 0, 1.1, 0.08, 2.2);
  for (const s of [-1, 1]) put(CYL, iron, F, s * 0.5, 0.25, 0.6, 0.5, 0.08, 0.5, 0, 0, PI / 2);
  for (const s of [-1, 1]) bx(iron, F, s * 0.5, 0.3, -0.8, 0.05, 0.5, 0.05);
  bx(iron, F, 0, 1.0, -1.15, 1.0, 0.05, 0.05); for (const s of [-1, 1]) bx(iron, F, s * 0.5, 0.75, -1.12, 0.05, 0.55, 0.05);
  bavul(x, 0.54, z - 0.4, ry, 0.8, 0.45, 0.3, '#d8c0a0');
  bavul(x, 0.54, z + 0.45, ry + 0.1, 0.7, 0.4, 0.28, '#c8a888');
  bavul(x, 0.98, z, ry - 0.1, 0.6, 0.32, 0.22, '#e8d2b4');
  collide(x, z, 1.4, 2.6, ry);
}
// Deri bavul: kayışlar, tutamak, pirinç köşeler.
function bavul(x, y, z, ry, w, h, d, c) {
  const F = frameAt(x, y, z, ry);
  bx(M.leather(c), F, 0, h / 2, 0, w, h, d);
  for (const s of [-0.3, 0.3]) bx(M.leather('#6a4428'), F, s * w, h / 2, 0, 0.05, h + 0.01, d + 0.01, 0, false);
  bx(M.iron('#3a3020'), F, 0, h + 0.04, 0, w * 0.25, 0.05, 0.05, 0, false);
  for (const sx of [-1, 1]) for (const sy of [0, 1]) bx(M.gold(), F, sx * (w / 2 - 0.02), 0.03 + sy * (h - 0.06), 0, 0.05, 0.06, d + 0.02, 0, false);
}

// =====================================================================
// Mekânlar
// =====================================================================
const BUILD = {
  // 1930'lar Ankara, Ulus: kesme taş kamu ve iş binaları, taş meydan, anıt, kale silüeti.
  ulus(p) {
    dayEnv({ fog: 0.0026 });
    if (p.yakin) return ulusCadde();
    const r = G.r;
    plane(M.dirt('#cdb894'), 900, 900, 5);
    plane(M.cobble('#d8cfbf'), 130, 130, 2.2, 0, 0, 0.01);
    plane(M.slabs('#f0e8d8'), 62, 62, 3.2, 0, 0, 0.16);
    slab(M.stone('#cfc4ad'), 62.4, 0.16, 62.4, 0, 0.07, 0, 2, { cast: false });
    curbRect(-31.2, 31.2, -31.2, 31.2, 0.2);
    for (const s of [-1, 1]) { // meydanı bölen taş bantlar
      bx(M.stone('#c2b69c'), null, s * 7, 0.165, 0, 0.6, 0.02, 62, 0, false);
      bx(M.stone('#c2b69c'), null, 0, 0.165, s * 7 - 4, 62, 0.02, 0.6, 0, false);
    }
    // anıt
    const st = M.stone('#cdbfa2');
    slab(st, 10, 0.5, 10, 0, 0.4, -4); slab(st, 8, 0.5, 8, 0, 0.9, -4); slab(st, 3.4, 4.6, 5.2, 0, 3.45, -4, 1.5);
    bx(st, null, 0, 5.9, -4, 3.9, 0.3, 5.7);
    const br = M.bronze();
    bx(br, null, 0, 7.4, -4, 1.0, 1.1, 2.7);
    for (const [lx, lz] of [[-0.3, -5], [0.3, -5], [-0.3, -3], [0.3, -3]]) cyl(br, null, lx, 6.5, lz, 0.1, 1.2, CYL6);
    put(BOX, br, null, 0, 8.2, -5.4, 0.5, 1.0, 0.6, 0.6, 0, 0);
    cyl(br, null, 0, 8.5, -3.8, 0.3, 1.3); put(SPH, br, null, 0, 9.35, -3.8, 0.42, 0.42, 0.42);
    collide(0, -4, 10, 10);
    for (const [lx, lz] of [[-5.5, 1.5], [5.5, 1.5], [-5.5, -9.5], [5.5, -9.5], [-29, 29], [29, 29], [-29, -29], [29, -29]]) lamp(lx, lz, { h: 4.8 });
    // kuzey: sivri kemerli, çini kuşaklı, geniş saçaklı büyük taş han ve kubbeli köşe kuleleri
    building({ x: 0, z: -48, w: 34, d: 14, h: 14, floors: 3, wallMat: M.stone('#e2d3b2'), trim: '#efe5d0', pointed: true, roof: 'hip', roofH: 3.6, eave: 1.1, brackets: true, cini: true, bay: 3.4, canopy: true, plinth: 1.2, doorSign: 'ANKARA TİCARET ŞİRKETİ' });
    kule(-17.4, -41.2, 17.5); kule(17.4, -41.2, 17.5);
    building({ x: -32, z: -47, w: 20, d: 13, h: 11, floors: 3, color: '#e6d2ac', roof: 'hip', eave: 0.9, brackets: true, bay: 3.2, shops: true, signs: TR });
    building({ x: 32, z: -47, w: 20, d: 13, h: 12, floors: 3, color: '#dcc8a8', roof: 'hip', eave: 0.9, brackets: true, pointed: true, cini: true, bay: 3.2 });
    building({ x: -48, z: -20, w: 24, d: 13, h: 11, ry: PI / 2, floors: 3, color: '#eadbc0', roof: 'hip', bay: 3.2, shops: true, signs: TR });
    building({ x: -48, z: 8, w: 22, d: 13, h: 9.5, ry: PI / 2, floors: 2, wallMat: M.stone('#d9c7a2'), roof: 'hip', eave: 1, brackets: true, pointed: true, bay: 3.4 });
    building({ x: -47, z: 34, w: 20, d: 12, h: 10, ry: PI / 2, floors: 3, color: '#e3cfb0', roof: 'hip', shops: true, signs: TR });
    building({ x: 48, z: -24, w: 30, d: 13, h: 12, ry: -PI / 2, floors: 3, wallMat: M.stone('#e4d6ba'), roof: 'flat', bay: 3, winW: 1.5, canopy: true });
    building({ x: 48, z: 26, w: 28, d: 13, h: 10, ry: -PI / 2, floors: 3, color: '#dbc6a4', roof: 'hip', shops: true, signs: TR });
    // güney: eski şehrin alçak evleri, arkada kale tepesi
    for (let k = 0; k < 7; k++) {
      const hx = -54 + k * 17 + r() * 4;
      building({ x: hx, z: 52 + r() * 6, w: 10 + r() * 4, d: 9, h: 6.5, ry: PI, floors: 2, color: ['#d8c9ab', '#cdb995', '#c4b08c'][k % 3], stoneGround: true, flowers: true, roof: 'hip', eave: 0.7, cumba: k % 2 === 0, cumbaWood: true, shutters: '#7a5a3c', bay: 3, chimneys: 1 });
    }
    const hY = tepe(-20, 200, 104, 44, 38, '#a39470');
    kale(-20, 200, hY);
    hill(95, 300, 150, 36, '#a99a74');
    mosque(110, 140, PI, 1);
    for (let k = -2; k <= 2; k++) { sapling(k * 12, 30.2); sapling(k * 12 + 6, -30.2); }
    for (const zz of [-24, -12, 12, 24]) { sapling(-30.2, zz); sapling(30.2, zz); }
    poles(-36, 48, -52); poles(36, 48, -52);
    for (const [fx, fz] of [[-7.5, -4], [7.5, -4]]) flowerBed(fx, fz, 2.2, 8); // anıtın iki yanında çiçek tarhı
    kiosk(-24, 20, 0.6); kiosk(24, -22, -0.4);
    for (const [bx0, bz0, br] of [[-14, 12, 0], [14, 12, 0], [-14, -20, PI], [14, -20, PI]]) bench(bx0, bz0, br);
    for (const [px, pz] of [[-3.5, -40], [3.5, -40], [-20, -40.5], [20, -40.5]]) saksi(px, pz, 1.1);
    G.anchors = { kale: V(-20, 74, 176), han: V(0, 9, -40.6), cadde: V(38, 0.2, 0) };
    G.start = [0, 22, 0];
    G.bounds = [-40, 44, -39, 44];
    G.shadowSpan = 75;
  },
  // Havran: Arnavut kaldırımlı dar sokak, taş zeminli cumbalı evler, bahçe duvarları, cami, çınar, çeşme.
  kasaba(p) {
    dayEnv({ fog: 0.0016 });
    const r = G.r;
    plane(M.grass('#c4b98a'), 1400, 1400, 5);
    ridge(-380, 1800, 190, '#a7a58a');
    if (p.zeytin) return zeytinlik();
    plane(M.cobble('#e6dac6'), 5.6, 112, 1.5, 0, 4, 0.02);
    bx(M.stone('#bfb39c'), null, 0, 0.03, 4, 0.45, 0.03, 112, 0, false); // ortadaki su yolu
    plane(M.cobble('#e6dac6'), 34, 28, 1.5, 0, -52, 0.02);
    plane(M.dirt('#cbb38c'), 4, 110, 3, 0, 110, 0.015);
    const cols = ['#f3efe6', '#efe3cb', '#ece0c8', '#f6f2ea'], shut = ['#7d8a66', '#8a6a48', '#6d8290', '#9a7a58'];
    for (const s of [-1, 1]) {
      let zz = 54, k = 0;
      while (zz > -34) {
        const w = 8.5 + r() * 2.5, d = 8, zc = zz - w / 2;
        building({ x: s * (2.8 + d / 2), z: zc, w, d, h: 6.4, ry: -s * PI / 2, floors: 2, color: cols[k % 4], stoneGround: true, stoneColor: '#ffffff', roof: 'hip', eave: 0.85, roofH: 2.2, brackets: true, cumba: (k + (s > 0)) % 2 === 0, cumbaWood: true, shutters: shut[(k + (s > 0 ? 2 : 0)) % 4], flowers: true, bay: 2.9, winW: 0.9, winH: 0.62, chimneys: 1, trim: '#f3ede0', doorColor: '#5e3c22', frameColor: '#e9e2d2' });
        zz -= w; k++;
        if (zz > -28) {
          const gw = 3 + r() * 2.5, gz = zz - gw / 2;
          const gate = r() < 0.6;
          gardenWall(s * 3.1, gz, gw, -s * PI / 2, gate);
          if (gate && r() < 0.6) asma(s * 3.1, gz, -s * PI / 2, 1.3); // kapı üstüne sarkan asma
          tree(s * 7.2, gz, 0.75 + r() * 0.3, r() < 0.5 ? 'zeytin' : 'yaprak');
          zz -= gw;
        }
      }
    }
    for (let zz = 50; zz > -30; zz -= 9 + r() * 6) { // kapı önlerinde küp, saksı, odun yığını
      const s = r() < 0.5 ? -1 : 1, kk = r();
      if (kk < 0.4) kup(s * 2.45, zz); else if (kk < 0.75) saksi(s * 2.45, zz, 0.8); else odun(s * 2.3, zz, PI / 2);
    }
    mosque(0, -72, 0, 0.85);
    tree(-10, -46, 1.9, 'cinar');
    bench(-10, -42.5, PI);
    const st = M.stone('#d6cab2'); // çeşme
    slab(st, 3.2, 2.8, 1.0, 11, 1.4, -48); bx(st, null, 11, 2.95, -48, 3.6, 0.3, 1.3);
    put(ARCH, M.paint('#3a332b'), null, 11, 1.6, -47.48, 1.2, 1.2, 0.04, 0, 0, 0, false);
    bx(M.paint('#3a332b'), null, 11, 1.1, -47.49, 1.2, 1.0, 0.03, 0, false);
    slab(M.marble('#e8e0d0'), 2.2, 0.5, 0.8, 11, 0.25, -47.1);
    cyl(M.gold(), null, 11, 1.3, -47.3, 0.04, 0.3, CYL6);
    collide(11, -47.8, 3.4, 1.8);
    for (let zz = 66; zz < 150; zz += 7) for (const s of [-1, 1]) tree(s * (5 + r() * 2) + s * (zz > 100 ? r() * 4 : 0), zz + r() * 3, 0.9 + r() * 0.4, 'zeytin');
    for (const s of [-1, 1]) { slab(M.moloz('#d2c6ae'), 0.7, 0.9, 52, s * 2.6, 0.45, 86, 1.6); collide(s * 2.6, 86, 0.7, 52); }
    hill(-70, 330, 170, 60, '#9f9a7c'); hill(110, 360, 190, 75, '#a3a084');
    for (let k = 0; k < 60; k++) { const a = r() * PI * 2, R = 30 + r() * 90; const x = Math.cos(a) * R, z = Math.sin(a) * R; if (Math.abs(x) > 16) tree(x, z, 0.9 + r() * 0.5, 'zeytin'); }
    for (const [lx, lz] of [[2.55, 40], [-2.55, 27], [2.55, 12], [-2.55, -4]]) lamp(lx, lz, { h: 3.3, i: 16 }); // sokak fenerleri
    model('wooden_stool_01', -2.15, 36.4, { ry: 0.3 }); model('wicker_basket_01', -2.15, 36.4, { y: 0.44, s: 1.3, ry: 0.6 });
    for (const [px, pz, sc] of [[2.25, 30, 1.6], [2.3, 30.5, 1.2], [2.2, 29.4, 1.4], [-2.25, 22, 1.5]]) model('planter_pot_clay', px, pz, { s: sc });
    model('wooden_crate_01', 2.2, 18.5, { ry: PI / 2 }); model('wicker_basket_01', 2.2, 18.2, { y: 0.35, s: 1.2 });
    G.anchors = { cami: V(0, 8, -66), dag: V(-180, 120, -470), patika: V(0, 0.2, 58) };
    G.start = [0, 44, 0];
    G.bounds = [-16, 16, -60, 62];
    G.shadowSpan = 80; G.shadowAt = [0, 0];
  },
  // Tiergarten: çakıllı ağaçlı yol, çitler, dökme demir fenerler, sonunda Zafer Sütunu ve Reichstag.
  park() {
    dayEnv({ fog: 0.0032 });
    const r = G.r;
    plane(M.grass('#b8bc8c'), 900, 900, 4);
    plane(M.gravel('#e6dcc6'), 14, 400, 3, 0, 63, 0.02);
    for (const s of [-1, 1]) bx(M.stone('#c9bfa8'), null, s * 7.1, 0.06, 63, 0.22, 0.12, 380, 0, false);
    const circle = new T.Mesh(new T.CircleGeometry(28, 64).rotateX(-PI / 2), M.gravel('#e6dcc6'));
    circle.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 18; });
    circle.position.set(0, 0.025, -152); circle.receiveShadow = true; G.group.add(circle);
    for (const s of [-1, 1]) for (let zz = 236; zz > -122; zz -= 6) {
      put(CROWNS[(r() * 3) | 0], M.leaf('#6f7c4c'), null, s * 8.1, 0.55, zz, 1.1, 1.2, 5.4);
      for (let k = 0; k < 6; k++) put(PLANE, M.foliage(['#8e9a64', '#7d8b58', '#9aa470'][k % 3]), null, s * 8.1 + (r() - 0.5) * 0.9, 0.45 + r() * 0.7, zz + (r() - 0.5) * 5.2, 1.5, 1.5, 1.5, r() * PI, r() * PI, r() * PI);
    }
    for (const s of [-1, 1]) for (let zz = 232; zz > -122; zz -= 10) tree(s * 11.5, zz + r() * 2, 1.25 + r() * 0.3);
    for (let k = 0; k < 230; k++) { const x = (r() < 0.5 ? -1 : 1) * (17 + r() * 110), z = 250 - r() * 400, ts = 1 + r() * 0.6; if (Math.hypot(x, z + 152) > 36) tree(x, z, ts); } // sütun meydanı açık kalır
    for (let zz = 220; zz > -120; zz -= 20) { bench(-7.2, zz, PI / 2); bench(7.2, zz - 10, -PI / 2); lamp(-7.3, zz - 10); lamp(7.3, zz); }
    siegessaule(0, -152);
    for (let k = 0; k < 16; k++) { const a = (k / 16) * PI * 2; flowerBed(Math.cos(a) * 21, -152 + Math.sin(a) * 21, 1.4, 5); }
    leaves(-7, 7, -122, 240, 420);
    const rs = M.stone('#cbbb9b'); // Reichstag
    slab(rs, 136, 26, 78, 0, 13, -262, 4);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) slab(rs, 16, 36, 16, sx * 60, 18, -262 + sz * 31, 4);
    for (let k = 0; k < 6; k++) cyl(rs, null, -12.5 + k * 5, 10, -221.5, 1.1, 16);
    slab(rs, 34, 3, 6, 0, 19.5, -221.5, 3);
    put(BOX, rs, null, -9, 23, -221.5, 19, 1.4, 6, 0, 0, 0.32); put(BOX, rs, null, 9, 23, -221.5, 19, 1.4, 6, 0, 0, -0.32);
    cyl(rs, null, 0, 31, -262, 15, 10);
    put(HEMI, M.glass(), null, 0, 36, -262, 30, 22, 30);
    G.anchors = { sutun: V(0, 36, -152), agaclar: V(-12.5, 5, 6), cikis: V(0, 0.2, 54) };
    G.start = [0, 40, 0];
    G.bounds = [-7.6, 7.6, -124, 58];
    G.shadowSpan = 90; G.shadowAt = [0, -30];
  },
  // Berlin: dört katlı Wilhelmine apartmanlar, rustik zemin, pilastrlar, ferforje balkonlar, vitrinler, ıhlamurlu bulvar.
  cadde(p) {
    G.night ? nightEnv() : dayEnv({ fog: 0.0034 });
    const r = G.r;
    plane(M.gravel('#cfc6b4'), 900, 900, 4, 0, 0, -0.02);
    plane(M.setts(G.night ? '#b8b0a6' : '#d8d0c4'), 14, 420, 1.6, 0, 0, 0.01);
    for (const s of [-1, 1]) sidewalk(s < 0 ? -13 : 7, s < 0 ? -7 : 13, -210, 210);
    for (const x of [-2.92, -1.48, 1.48, 2.92]) bx(M.iron('#6b655c'), null, x, 0.03, 0, 0.09, 0.05, 420, 0, false);
    const cols = ['#b9ab92', '#a99c86', '#c4b597', '#9f9381', '#b3a185', '#c9b99c', '#a8957a'];
    for (const s of [-1, 1]) {
      let zz = 200;
      while (zz > -200) {
        const w = 14 + r() * 6, zc = zz - w / 2;
        if (!(zc < -70 && zc > -92)) building({ faces: Math.abs(zc + 81) < 24 ? ['front', 'left', 'right'] : ['front'], x: s * 20, z: zc, w, d: 14, h: 18 + r() * 2.4, ry: -s * PI / 2, floors: 5, color: cols[(r() * cols.length) | 0], trim: '#cfc2a6', rusticColor: '#b5a88e', roof: 'mansard', shops: true, signs: DE, flowers: true, rustic: true, gz: true, pilasters: r() < 0.5, consoles: true, balcony: [1, 3], pediment: 1, erker: r() < 0.45, tower: r() < 0.14, bay: 3.1, plinth: 0, chimneys: 3, frameColor: '#e8e0d0' });
        zz -= w;
      }
    }
    for (const s of [-1, 1]) for (let zz = 186; zz > -196; zz -= 13) if (!(zz < -68 && zz > -94) && !(s > 0 && Math.abs(zz + 10) < 4)) tree(s * 10.1, zz, 0.95 + r() * 0.2);
    for (let zz = 190; zz > -200; zz -= 18) { lamp(-7.4, zz, { h: 5 }); lamp(7.4, zz - 9, { h: 5 }); }
    for (const s of [-1, 1]) for (let zz = 186; zz > -196; zz -= 13) if (!(zz < -68 && zz > -94) && !(s > 0 && Math.abs(zz + 10) < 4)) put(TORUS, M.iron(), null, s * 10.1, 0.08, zz, 1.4, 1.4, 1.4, PI / 2, 0, 0, false); // ağaç dibi ızgarası
    for (let zz = 170; zz > -190; zz -= 37) { bisiklet(-12.35, zz, 0.1); hydrant(7.6, zz - 18); }
    const ci = M.iron('#2a2b2a'), wz = [];
    for (let zz = 196; zz > -200; zz -= 32) { // tramvay katener direkleri ve germe telleri
      for (const sx of [-1, 1]) { cyl(ci, null, sx * 6.9, 3.6, zz, 0.075, 7.2, CYL6); cyl(ci, null, sx * 6.9, 7.3, zz, 0.16, 0.25, CYL6); put(SPH, ci, null, sx * 6.9, 7.5, zz, 0.18, 0.18, 0.18); }
      bx(ci, null, 0, 6.85, zz, 13.8, 0.025, 0.025, 0, false); wz.push(zz);
    }
    for (const x of [-2.2, 2.2]) bx(ci, null, x, 6.6, -2, 0.02, 0.02, 396, 0, false);

    if (!G.night) for (const zz of [22, 25.5]) cafeTable(-10.6, zz);
    kiosk(9.6, 36, -PI / 2);
    for (const zz of [8, -22]) { model('wooden_crate_01', 8.3, zz, { ry: PI / 2 }); model('wooden_crate_01', 8.3, zz, { y: 0.35, ry: PI / 2 + 0.2 }); }
    if (!G.night) for (const zz of [20.4, 27.2]) model('potted_plant_02', -12.2, zz, { s: 1.4 });
    const lx = 9.8, lz = -10; // ilan sütunu
    cyl(M.paint('#2f3a33'), null, lx, 0.25, lz, 0.82, 0.5);
    put(CYL, M.affiche(), null, lx, 1.95, lz, 1.4, 2.9, 1.4);
    cyl(M.paint('#2f3a33'), null, lx, 3.5, lz, 0.85, 0.2);
    put(HEMI, M.paint('#2f3a33'), null, lx, 3.6, lz, 1.6, 0.7, 1.6);
    collide(lx, lz, 1.5, 1.5);
    if (G.night) { // kabarenin girişi
      const F = frameAt(-13, 0, -14, PI / 2);
      put(BOX, signMat('ATLANTIK', '#2a1410', '#ffd9a0', true), F, 0, 4.0, 0.25, 5, 0.8, 0.3);
      bx(M.iron(), F, 0, 3.4, 1.4, 6, 0.1, 2.8);
      for (let k = -5; k <= 5; k++) put(SPH, M.emit('#ffe2b0', 3), F, k * 0.5, 3.3, 2.75, 0.12, 0.12, 0.12, 0, 0, 0, false);
      G.lamps.push(Object.assign(V(-11, 3, -14), { i: 40, d: 18, c: '#ffb96a' }));
      G.anchors = { cephe: V(13, 9, -28), kapi: V(-11.4, 0.2, -14) };
      G.start = [-5, -4, 0.5];
    } else {
      siegessaule(0, -250);
      G.anchors = { cephe: V(-13, 10, -26), park: V(0, 0.2, -64) };
      G.start = [0, 10, 0];
    }
    G.bounds = [-12.6, 12.6, -190, 190];
    G.shadowSpan = 60; G.shadowAt = [0, -10];
  },
  // Sanat galerisi: balıksırtı parke, kartonpiyer, tavan ışıklığı, panolu duvarlar, yaldız çerçeveli tablolar.
  galeri(p) {
    if (p.yakin) return portreOdasi();
    // 1900'lerin başında bir Berlin sergi salonu: koyu kırmızı ipek duvar kaplaması, yaldızlı tablo rayından
    // kordonlarla asılı, oymalı yaldız çerçeveli tablolar. Salon loş; her eser kendi küçük lambasıyla
    // hafifçe, Madonna portresi tavandan dar ve güçlü bir huzmeyle aydınlanır.
    indoorEnv({ exposure: 1.15, fog: ['#140e0a', 0.01], envSky: ['#7a6c5c', '#3e3024', '#120c08'], envI: 0.28 });
    G.hemi = 0.3; G.sunI = 0.12; G.maxLamps = 16; G.pictureLights = true; G.picI = 4.2;
    const X0 = -8, X1 = 8, Z0 = -14, Z1 = 14, H = 6.6, RAIL = 4.95;
    room(X0, X1, Z0, Z1, H, { floor: M.herring('#9a6c44'), floorS: 2.2, wall: M.damask('#8a3a32'), ceil: M.plaster('#a89c86') });
    const wood = M.wood('#3a2618'), lam = M.wood('#5e4029'), gilt = M.gold(), plaster = M.plaster('#a99d84');
    const walls = { n: 16, s: 16, w: 28, e: 28 }, WF = {};
    for (const side of ['n', 's', 'w', 'e']) {
      const F = (WF[side] = wallFrame(side, X0, X1, Z0, Z1)), len = walls[side];
      bx(lam, F, 0, 0.55, 0.03, len, 1.1, 0.06, 0, false); // panolu ahşap lambri
      bx(wood, F, 0, 1.13, 0.07, len, 0.09, 0.14, 0, false);
      bx(wood, F, 0, 0.09, 0.06, len, 0.18, 0.1, 0, false);
      for (let u = -len / 2 + 0.6; u < len / 2 - 0.4; u += 1.2) {
        for (const y of [0.28, 0.92]) bx(wood, F, u, y, 0.07, 1.0, 0.04, 0.03, 0, false);
        for (const sx of [-0.5, 0.5]) bx(wood, F, u + sx, 0.6, 0.07, 0.04, 0.68, 0.03, 0, false);
      }
      bx(gilt, F, 0, RAIL, 0.05, len, 0.07, 0.08, 0, false); // tablo rayı
      bx(plaster, F, 0, (RAIL + H) / 2 + 0.03, 0.02, len, H - RAIL - 0.1, 0.03, 0, false); // ray üstü friz
      bx(plaster, F, 0, H - 0.18, 0.18, len, 0.36, 0.36, 0, false); // kartonpiyer
      bx(plaster, F, 0, H - 0.44, 0.1, len, 0.14, 0.2, 0, false);
      for (let u = -len / 2 + 0.15; u < len / 2; u += 0.26) bx(plaster, F, u, H - 0.56, 0.07, 0.1, 0.1, 0.12, 0, false); // diş sırası
    }
    // tavan: kasetli çerçeve içinde kararmış ışıklık
    bx(M.emit('#3a4046', 0.22), null, 0, H + 0.02, 0, 7, 0.05, 20, 0, false);
    for (let k = -10; k <= 10; k++) bx(M.iron('#2e2a26'), null, 0, H - 0.02, k, 7, 0.05, 0.05, 0, false);
    for (let k = -3; k <= 3; k++) bx(M.iron('#2e2a26'), null, k, H - 0.02, 0, 0.05, 0.05, 20, 0, false);
    for (const s of [-1, 1]) {
      bx(plaster, null, s * 3.6, H - 0.15, 0, 0.3, 0.3, 20.4, 0, false);
      bx(plaster, null, 0, H - 0.15, s * 10.1, 7.5, 0.3, 0.3, 0, false);
      for (let k = 0; k <= 3; k++) bx(plaster, null, s * (3.9 + k * 1.37), H - 0.13, 0, 0.14, 0.26, 28, 0, false);
      for (let zz = -14; zz <= 14; zz += 1.4) bx(plaster, null, s * 5.95, H - 0.13, zz, 4.1, 0.26, 0.14, 0, false);
    }
    // Petersburg usulü iki sıra asım: alt sırada büyük ve aydınlatılmış, üst sırada küçük eserler
    const hang = (F, u, v, w, h, kind, lit = true) => {
      frame1900(F, u, v, w, h, kind, lit);
      const b = Math.max(0.16, w * 0.12), top = v + h / 2 + b;
      for (const sx of [-1, 1]) { // raydan inen ipek kordonlar
        const x0 = u + sx * w * 0.12, x1 = u + sx * w * 0.32, len = Math.hypot(x1 - x0, RAIL - top);
        put(CYL6, M.gold(), F, (x0 + x1) / 2, (RAIL + top) / 2, 0.06, 0.012, len, 0.012, 0, 0, Math.atan2(x1 - x0, RAIL - top), false);
      }
      bx(M.gold(), F, u, v - h / 2 - b - 0.16, 0.03, 0.34, 0.09, 0.015, 0, false); // künye levhası
    };
    [['manzara', 1.9, 1.35], ['figur', 1.25, 1.65], ['deniz', 1.9, 1.3], ['kis', 1.6, 1.2]].forEach(([k, w, h], i) => hang(WF.w, -9 + i * 6, 2.35, w, h, k));
    [['sehir', 1.7, 1.25], ['cicek', 1.2, 1.55], ['manzara2', 1.9, 1.3], ['natur', 1.2, 1.5]].forEach(([k, w, h], i) => hang(WF.e, -9 + i * 6, 2.35, w, h, k));
    ['deniz', 'natur', 'kis', 'cicek', 'manzara2'].forEach((k, i) => hang(WF.w, -12 + i * 6, 4.05, 0.9, 0.66, k, false));
    ['kis', 'figur', 'manzara', 'deniz', 'sehir'].forEach((k, i) => hang(WF.e, -12 + i * 6, 4.05, 0.9, 0.66, k, false));
    hang(WF.s, -5, 2.35, 1.6, 1.2, 'manzara2'); hang(WF.s, 5, 2.35, 1.2, 1.55, 'figur');
    hang(WF.n, -5, 2.35, 1.5, 1.15, 'sehir'); hang(WF.n, 5, 2.35, 1.15, 1.45, 'cicek');
    // Madonna portresi: büyük oymalı çerçeve, tepeden güçlü huzme, kordon bariyer
    hang(WF.n, 0, 2.55, 1.5, 2.0, 'portre');
    const spot = new T.SpotLight('#ffe2b8', 170, 10, 0.2, 0.55, 1.6);
    spot.position.set(0, H - 0.25, -11.2); spot.target.position.set(0, 2.5, -14); G.lights.push(spot, spot.target);
    const beam = new T.Mesh(new T.ConeGeometry(1.15, 3.9, 32, 1, true), new T.MeshBasicMaterial({ color: '#ffdcae', transparent: true, opacity: 0.045, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
    beam.position.set(0, H - 0.3 - 1.95, -12.2); beam.rotation.x = -0.45; G.group.add(beam); // tozlu havada görünen huzme
    cyl(M.iron('#2a2622'), null, 0, H - 0.1, -11.2, 0.05, 0.2); cyl(M.gold(), null, 0, H - 0.32, -11.2, 0.16, 0.28);
    for (const s of [-1, 1]) { cyl(M.gold(), null, s * 1.3, 0.5, -12.4, 0.05, 1.0, CYL6); put(SPH, M.gold(), null, s * 1.3, 1.04, -12.4, 0.12, 0.12, 0.12); bx(M.gold(), null, s * 1.3, 0.03, -12.4, 0.36, 0.05, 0.36); }
    put(CYL, M.velvet('#7a2228'), null, 0, 0.9, -12.4, 0.05, 2.6, 0.05, 0, 0, PI / 2);
    collide(0, -12.4, 2.8, 0.4);
    // giriş: panolu çift kanatlı kapı
    doorAt(WF.s, 0, 2.0, 3.0, { door: '#6a4528', trim: '#a99d84', step: false });
    put(ARCH, plaster, WF.s, 0, 3.3, 0.02, 2.5, 1.4, 0.1);
    for (const s of [-1, 1]) { // kapı yanında mum biçimli pirinç aplikler
      const u = s * 1.75;
      bx(M.gold(), WF.s, u, 2.45, 0.05, 0.14, 0.26, 0.04, 0, false);
      put(CYL6, M.gold(), WF.s, u, 2.5, 0.16, 0.025, 0.22, 0.025, PI / 2, 0, 0, false);
      cyl(M.gold(), WF.s, u, 2.6, 0.27, 0.05, 0.05);
      put(CYL, M.paint('#efe6d4'), WF.s, u, 2.7, 0.27, 0.035, 0.16, 0.035);
      put(SPH, M.emit('#ffcf8a', 2), WF.s, u, 2.81, 0.27, 0.04, 0.06, 0.04, 0, 0, 0, false);
      G.lamps.push(Object.assign(V(u, 2.85, 0.5).applyMatrix4(WF.s), { i: 1.6, d: 4, c: '#ffc685' }));
    }
    for (const s of [-1, 1]) put(SPH, M.gold(), WF.s, s * 0.16, 1.25, 0.14, 0.07, 0.07, 0.07);
    // ortada kadife kaplı sergi sedirleri
    for (const zz of [-3, 5]) {
      const F = frameAt(0, 0, zz);
      place(wbox(M.velvet('#5e1d20'), 1.1, 0.34, 3.2, 1), F, 0, 0.55, 0);
      bx(wood, F, 0, 0.36, 0, 1.18, 0.06, 3.28);
      for (const sx of [-0.45, 0.45]) for (const sz of [-1.45, 1.45]) cyl(wood, F, sx, 0.17, sz, 0.05, 0.34);
      for (const sz of [-1.62, 1.62]) bx(M.velvet('#5e1d20'), F, 0, 0.62, sz, 1.1, 0.2, 0.08);
      collide(0, zz, 1.3, 3.4);
    }
    // köşelerde mermer kaideler üzerinde büstler
    const marble = M.marble('#cfc6b6');
    for (const bx0 of [-6.4, 6.4]) {
      const bz = -11.6;
      bx(M.wood('#2e1f15'), null, bx0, 0.06, bz, 0.7, 0.12, 0.7);
      bx(marble, null, bx0, 0.62, bz, 0.5, 1.0, 0.5);
      bx(marble, null, bx0, 1.15, bz, 0.62, 0.06, 0.62);
      model('marble_bust_01', bx0, bz, { y: 1.18, s: 1.2, ry: bx0 < 0 ? 0.6 : -0.6 });
      collide(bx0, bz, 0.8, 0.8);
    }
    kursu(-6.2, 12.6, PI);                                               // ziyaretçi defteri kürsüsü
    model('GreenChair_01', 6.9, 12.6, { ry: -PI * 0.8 });                // bekçi sandalyesi
    G.anchors = { portre: V(0, 2.55, -13.7), tablolar: V(-7.7, 2.4, -3), 'portre-on': V(0, 0.2, -7.5) };
    G.start = [0, 10.5, 0];
    G.shadowSpan = 18; G.shadowAt = [0, 0];
  },
  // Atlantik: lambrili, aynalı, bölmeli camlı, mermer masalı, pirinç avizeli loş Berlin lokali.
  kabare() {
    indoorEnv({ exposure: 1.2, fog: ['#2a1a10', 0.02], envSky: ['#7a5636', '#40281a', '#180e08'], envI: 0.4 });
    G.hemi = 0.22; G.sunI = 0.3; G.maxLamps = 12;
    const X0 = -11, X1 = 11, Z0 = -10, Z1 = 10, H = 5.6;
    room(X0, X1, Z0, Z1, H, { floor: M.wood('#8a6444'), floorS: 3, wall: M.wallpaper('#ffffff'), ceil: M.plaster('#6a5038') });
    G.bounds = [X0 + 0.5, X1 - 0.5, -3.6, Z1 - 0.5];
    const lam = M.wood('#7a4e2e'), dark = M.wood('#4a2e1a'), vel = M.velvet('#ffffff'), brass = M.gold();
    for (const side of ['s', 'w', 'e']) { // ahşap lambri
      const F = wallFrame(side, X0, X1, Z0, Z1), len = side === 's' ? 22 : 20;
      bx(lam, F, 0, 1.15, 0.03, len, 2.3, 0.06, 0, false);
      bx(dark, F, 0, 2.33, 0.08, len, 0.12, 0.16, 0, false);
      bx(dark, F, 0, 0.09, 0.07, len, 0.18, 0.14, 0, false);
      for (let u = -len / 2 + 0.75; u < len / 2 - 0.5; u += 1.25) for (const [y, ph] of [[0.65, 0.75], [1.65, 0.95]]) {
        if (side === 's' && Math.abs(u) < 1.9) continue; // kapı boşluğu
        bx(dark, F, u, y + ph / 2, 0.075, 1.0, 0.05, 0.04, 0, false); bx(dark, F, u, y - ph / 2, 0.075, 1.0, 0.05, 0.04, 0, false);
        bx(dark, F, u - 0.48, y, 0.075, 0.05, ph, 0.04, 0, false); bx(dark, F, u + 0.48, y, 0.075, 0.05, ph, 0.04, 0, false);
      }
      bx(dark, F, 0, H - 0.2, 0.12, len, 0.4, 0.24, 0, false);
    }
    // sokağa bakan bölmeli pencereler, üstte renkli camlar
    const Wf = wallFrame('w', X0, X1, Z0, Z1);
    const pane = mat('gecepen', () => std({ map: tx('gecepen'), emissive: '#ffffff', emissiveMap: tx('gecepen'), emissiveIntensity: 0.55, roughness: 0.05, metalness: 0.2 }));
    const stain = ['#8a2a1e', '#c9a04a', '#2f5a6a', '#4a6a3a'];
    for (const u of [-7, -2, 3]) {
      const w = 1.6, h = 2.3, y0 = 2.55;
      put(BOX, pane, Wf, u, y0 + h / 2, 0.03, w, h, 0.02, 0, 0, 0, false);
      for (const s of [-1, 1]) bx(dark, Wf, u + s * (w / 2 + 0.06), y0 + h / 2, 0.08, 0.12, h + 0.24, 0.12);
      bx(dark, Wf, u, y0 + h + 0.06, 0.08, w + 0.24, 0.12, 0.12); bx(dark, Wf, u, y0 - 0.06, 0.12, w + 0.4, 0.1, 0.26);
      for (let i = 1; i < 4; i++) bx(M.iron('#2a2622'), Wf, u - w / 2 + (i * w) / 4, y0 + h / 2, 0.05, 0.03, h, 0.03, 0, false);
      for (let j = 1; j < 6; j++) bx(M.iron('#2a2622'), Wf, u, y0 + (j * h) / 6, 0.05, w, 0.03, 0.03, 0, false);
      for (let i = 0; i < 4; i++) put(BOX, M.emit(stain[(i + u + 8) % 4], 0.6), Wf, u - w / 2 + (i + 0.5) * (w / 4), y0 + h - h / 12, 0.045, w / 4 - 0.04, h / 6 - 0.04, 0.01, 0, 0, 0, false);
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) cyl(vel, Wf, u + s * (w / 2 + 0.3 + k * 0.12), y0 + h / 2 + 0.2, 0.25, 0.09, h + 0.6);
    }
    // sahne
    slab(M.wood('#5b3b26'), 17, 0.9, 6.2, 0, 0.45, -7);
    bx(brass, null, 0, 0.88, -3.9, 17, 0.06, 0.08, 0, false);
    for (let k = -8; k <= 8; k++) put(SPH, M.emit('#ffe0a8', 3), null, k, 0.95, -4.05, 0.12, 0.12, 0.12, 0, 0, 0, false);
    for (const s of [-1, 1]) { slab(M.plaster('#6b4a34'), 1.2, H, 1.0, s * 9.1, H / 2, -4.2); bx(brass, null, s * 8.5, H / 2, -3.7, 0.08, H, 0.08, 0, false); }
    slab(M.plaster('#6b4a34'), 19.4, 1.1, 1.0, 0, H - 0.55, -4.2);
    for (const s of [-1, 1]) for (let k = 0; k < 12; k++) cyl(vel, null, s * (5.4 + k * 0.25), 2.9, -4.6 - (k % 2) * 0.12, 0.17, 4.0);
    for (let k = 0; k < 34; k++) cyl(vel, null, -8.3 + k * 0.5, H - 1.5, -4.75, 0.2, 1.0);
    bx(vel, null, 0, 2.9, -9.85, 16, 4.6, 0.1);
    const pf = frameAt(-4.5, 0.9, -7.2, 0.5), lac = M.paint('#111014'); // kuyruklu piyano
    bx(lac, pf, 0, 0.75, 0, 1.5, 0.35, 2.0); put(CYL, lac, pf, 0.25, 0.75, -0.7, 1.4, 0.35, 1.0);
    for (const [px, pz] of [[-0.6, 0.8], [0.6, 0.8], [0, -0.9]]) bx(lac, pf, px, 0.3, pz, 0.1, 0.6, 0.1);
    bx(M.paint('#f0ead8'), pf, 0, 0.62, 1.02, 1.3, 0.06, 0.14);
    cyl(M.iron(), null, 1.2, 1.7, -5.6, 0.02, 1.6, CYL6); put(SPH, M.iron(), null, 1.2, 2.55, -5.6, 0.12, 0.16, 0.12);
    const spot = new T.SpotLight('#ffd9a0', 120, 18, 0.42, 0.5, 1.4);
    spot.position.set(0, 5.2, 4); spot.target.position.set(0, 1.2, -7); G.lights.push(spot, spot.target);
    // mermer tablalı masalar ve Viyana sandalyeleri
    const iron = M.iron(), marble = M.marble('#ffffff');
    for (const zz of [-1.6, 2.4, 6.4]) for (const xx of [-7.5, -3.7, 0, 3.7, 7.5]) {
      if (xx === 0 && zz === 6.4) continue;
      if (xx === 7.5 && zz > 0) continue;
      const x = xx + (G.r() - 0.5) * 0.4, z = zz + (G.r() - 0.5) * 0.4;
      cyl(iron, null, x, 0.37, z, 0.05, 0.74, CYL6); cyl(iron, null, x, 0.03, z, 0.3, 0.06);
      cyl(marble, null, x, 0.76, z, 0.48, 0.04); cyl(brass, null, x, 0.735, z, 0.5, 0.02);
      cyl(brass, null, x, 0.88, z, 0.05, 0.2, CYL6);
      put(CONE, M.emit('#ffb867', 1.6), null, x, 1.07, z, 0.3, 0.22, 0.3, 0, 0, 0, false);
      for (let c = 0; c < 3; c++) {
        const a = (c / 3) * PI * 2 + G.r(), sx = x + Math.cos(a) * 0.85, sz = z + Math.sin(a) * 0.85;
        const CF = frameAt(sx, 0, sz, -a - PI / 2), bw = M.wood('#3a2416');
        put(CYL, bw, CF, 0, 0.46, 0, 0.44, 0.05, 0.44);
        for (const [qx, qz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) bx(bw, CF, qx, 0.23, qz, 0.035, 0.46, 0.035);
        bx(bw, CF, 0, 0.75, 0.21, 0.4, 0.5, 0.04);
      }
      tableSet(x, z);
      collide(x, z, 1.1, 1.1);
    }
    vestiyer(-9.8, 8.6); vestiyer(-8.6, 9.2);
    // bar, arkasında ayna ve şişe rafları
    const bf = frameAt(9.8, 0, 3.2, -PI / 2);
    place(wbox(dark, 8, 1.1, 1.0, 1.5), bf, 0, 0.55, 0.3);
    bx(marble, bf, 0, 1.12, 0.3, 8.2, 0.06, 1.15);
    bx(brass, bf, 0, 0.12, 0.85, 8, 0.05, 0.05, 0, false);
    bx(M.mirror(), bf, 0, 2.3, -1.07, 7.6, 1.9, 0.02, 0, false);
    for (const y of [1.6, 2.2, 2.8]) bx(dark, bf, 0, y, -0.95, 7.6, 0.05, 0.3);
    for (let k = 0; k < 40; k++) {
      const y = [1.6, 2.2, 2.8][k % 3] + 0.17, u = -3.6 + (k / 40) * 7.2;
      put(CYL6, mat('bottle' + (k % 4), () => std({ color: ['#3d5a3a', '#6b3a1e', '#2a3a4a', '#a88a4a'][k % 4], roughness: 0.12, metalness: 0.3 })), bf, u, y, -0.95, 0.1, 0.3, 0.1);
    }
    collide(9.8, 3.2, 1.6, 8);
    for (const zz of [0.6, 5.4]) model('wine_bottles_01', 9.45, zz, { y: 1.15, ry: PI / 2 });
    model('Lantern_01', 9.4, 3.1, { y: 1.15, s: 1.4 });
    // pirinç avizeler
    for (const [x, z] of [[-4, 1.5], [4, 1.5], [-4, 6.5], [4, 6.5]]) {
      cyl(brass, null, x, H - 0.35, z, 0.02, 0.7, CYL6);
      cyl(brass, null, x, H - 0.75, z, 0.12, 0.18);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * PI * 2;
        put(CYL6, brass, null, x + Math.cos(a) * 0.25, H - 0.78, z + Math.sin(a) * 0.25, 0.03, 0.5, 0.03, 0, PI - a, PI / 2);
        put(CYL6, brass, null, x + Math.cos(a) * 0.5, H - 0.72, z + Math.sin(a) * 0.5, 0.06, 0.12, 0.06);
        put(SPH, M.emit('#ffd8a0', 2.4), null, x + Math.cos(a) * 0.5, H - 0.6, z + Math.sin(a) * 0.5, 0.13, 0.16, 0.13, 0, 0, 0, false);
      }
      G.lamps.push(Object.assign(V(x, H - 0.9, z), { i: 9, d: 14, c: '#ffc78a' }));
    }
    for (const s of [-1, 1]) for (const zz of [-0.5, 4.5]) { G.lamps.push(Object.assign(V(s * 10.5, 2.6, zz), { i: 3, d: 6, c: '#ffb070' })); put(HEMI, M.emit('#ffc27a', 2), null, s * 10.85, 2.6, zz, 0.4, 0.3, 0.2, 0, 0, s * PI / 2, false); }
    // giriş: çift kanatlı kapı ve iki yanında yaldız çerçeveli tablolar
    const Sf = wallFrame('s', X0, X1, Z0, Z1);
    doorAt(Sf, 0, 2.0, 2.7, { door: '#6a4528', trim: '#8a6440', step: false, z: 0.07 });
    frame1900(Sf, -6.5, 3.7, 1.5, 1.9, 'figur', false); frame1900(Sf, 6.5, 3.7, 1.5, 1.9, 'sehir', false); // kapının iki yanında tablolar
    G.anchors = { sahne: V(0, 2.6, -7), masalar: V(-3.7, 1.3, 2.4), kapi: V(0, 0.2, 9.1) };
    G.start = [0, 6.8, 0];
    G.shadowSpan = 16; G.shadowAt = [0, 0];
  },
  // Ankara Garı (1937): anıtsal taş cephe ya da çelik-cam saçaklı peron.
  gar(p) {
    dayEnv({ fog: 0.003 });
    if (p.peron) return peron();
    const r = G.r, stn = M.stone('#ddd0b4'), trim = M.plaster('#efe6d2');
    plane(M.dirt('#c9b58e'), 900, 900, 5);
    plane(M.slabs('#ece3d2'), 150, 46, 3.2, 0, 12, 0.02);
    plane(M.cobble('#d4cab8'), 220, 14, 2, 0, 42, 0.015);
    curbRect(-75, 75, -11, 35, 0.14);
    slab(stn, 27, 18, 16, 0, 9, -18, 4.5);
    for (let k = 0; k < 9; k++) slab(stn, 0.8, 13.2, 1.0, -11.2 + k * 2.8, 7.8, -9.55, 2);
    for (let k = 0; k < 8; k++) for (let m = 0; m < 6; m++) put(BOX, mat('hol', () => std({ map: tx('hol'), roughness: 0.05, metalness: 0.2, envMapIntensity: 2 })), null, -9.8 + k * 2.8, 2.55 + m * 2.1, -9.97, 2.0, 2.1, 0.05, 0, 0, 0, false);
    for (let k = 0; k < 8; k++) for (let m = 1; m < 6; m++) bx(M.iron(), null, -9.8 + k * 2.8, 1.5 + m * 2.1, -9.92, 2.0, 0.06, 0.06, 0, false);
    slab(stn, 27.6, 3.4, 1.2, 0, 16.2, -9.4, 3);
    bx(trim, null, 0, 17.95, -9.4, 28.2, 0.3, 1.5);
    put(CYL, M.clock(), null, 0, 16.2, -8.75, 2.6, 0.1, 2.6, PI / 2, 0, 0);
    put(CYL, M.iron(), null, 0, 16.2, -8.82, 3.0, 0.06, 3.0, PI / 2, 0, 0);
    slab(trim, 22, 0.45, 5.4, 0, 4.4, -7.2, 2);
    for (let k = 0; k < 3; k++) slab(stn, 18 - k * 0.6, 0.18, 1.2 - k * 0.3, 0, 0.09 + k * 0.18, -8.6 - k * 0.25, 2);
    collide(0, -18, 27, 16);
    for (const s of [-1, 1]) building({ x: s * 39, z: -16, w: 52, d: 12, h: 10.5, floors: 2, wallMat: M.stone('#e2d5ba'), trim: '#efe6d2', roof: 'flat', bay: 2.6, winW: 1.7, winH: 0.5, door: false, plinth: 1.0, chimneys: 0, consoles: true });
    for (const s of [-1, 1]) {
      cyl(M.paint('#efeae0'), null, s * 11, 8, 4, 0.1, 16, CYL6);
      put(BOX, M.paint('#b3261e'), null, s * 11 + 1.3, 14.6, 4, 2.6, 1.7, 0.03, 0, 0, 0, true);
      collide(s * 11, 4, 0.4, 0.4);
    }
    for (let xx = -66; xx <= 66; xx += 12) if (Math.abs(xx) > 14) tree(xx, 30, 0.9 + r() * 0.3);
    for (const xx of [-24, -12, 12, 24]) lamp(xx, 22, { h: 5 });
    plane(M.cobble('#d4cab8'), 16, 200, 2, 0, 149, 0.016); // istasyon caddesi
    for (const s of [-1, 1]) {
      building({ x: s * 30, z: 66, w: 36, d: 14, h: 13, ry: PI, floors: 3, wallMat: M.stone('#d8c8a6'), trim: '#e6dcc4', roof: 'flat', bay: 2.8, winW: 1.5, canopy: true, plinth: 1, shops: true, signs: TR });
      building({ x: s * 60, z: 62, w: 22, d: 13, h: 10, ry: PI, floors: 3, color: '#cdb994', roof: 'hip', eave: 0.9, brackets: true, bay: 3.1, chimneys: 2 });
      for (let zz = 90; zz < 240; zz += 24) building({ x: s * 20, z: zz, w: 22, d: 13, h: 10 + r() * 3, ry: -s * PI / 2, floors: 3, color: ['#cdb994', '#d6c4a2', '#c4ae8a'][(zz / 24) % 3 | 0], roof: r() < 0.5 ? 'flat' : 'hip', eave: 0.8, bay: 3, shops: true, signs: TR });
      for (let zz = 82; zz < 240; zz += 12) { tree(s * 10.5, zz, 0.85 + r() * 0.2); if (zz % 24 === 10) lamp(s * 8.6, zz + 6, { h: 4.8 }); }
    }
    hill(-140, 420, 220, 80, '#a39470');
    bavul(-3.5, 0, -5.4, 0.3, 0.75, 0.5, 0.24, '#e8d2b4'); bavul(-3.5, 0.5, -5.35, 0.1, 0.6, 0.36, 0.2, '#d8c0a0'); collide(-3.5, -5.4, 1, 0.8);
    track(78, -120, 120); track(84, -120, 120);
    for (let zz = -60; zz < 60; zz += 2.5) cyl(M.iron(), null, 70, 0.7, zz, 0.03, 1.4, CYL6);
    bx(M.iron(), null, 70, 1.35, 0, 0.05, 0.05, 120, 0, false);
    loco(78, -6);
    G.col.push([69.6, 70.4, -60, 60]);
    model('vintage_suitcase', 3.4, -5.6, { ry: 0.35 });
    model('wooden_crate_01', 5.4, -6.2, { ry: 0.1 }); model('wooden_crate_01', 5.4, -6.2, { y: 0.35, ry: -0.2 });
    model('Lantern_01', 5.3, -6.1, { y: 0.7, s: 1.4 });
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
  const cols = ['#cfbd9b', '#c4af8c', '#d6c6a6', '#bba582', '#ccb898'];
  for (const s of [-1, 1]) {
    let zz = 92;
    while (zz > -150) {
      const w = 12 + r() * 7, zc = zz - w / 2;
      if (!(zc < -40 && zc > -56)) {
        const modern = r() < 0.15, stoneF = !modern && r() < 0.25, old = !modern && !stoneF && r() < 0.6;
        if (old) { building({ x: s * 16.5, z: zc, w, d: 11, h: 6.6 + r() * 1.2, ry: -s * PI / 2, floors: 2, color: cols[(r() * cols.length) | 0], stoneGround: true, stoneColor: '#b9ac95', roof: 'hip', eave: 0.85, brackets: true, cumba: r() < 0.7, cumbaWood: r() < 0.5, shutters: r() < 0.4 ? '#5b4a36' : undefined, shops: r() < 0.5, signs: TR, chimneys: 2, flowers: true, bay: 3 }); zz -= w + (r() < 0.3 ? 3 : 0.4); continue; }
        building({ x: s * 16.5, z: zc, w, d: 13, h: modern ? 12 : 8 + r() * 3.5, ry: -s * PI / 2, floors: modern ? 4 : 3, color: cols[(r() * cols.length) | 0], wallMat: stoneF ? M.stone('#e0d0ae') : undefined, roof: modern ? 'flat' : 'hip', eave: modern ? 0.45 : 0.9, brackets: !modern, winW: modern ? 1.7 : 1.2, pointed: stoneF, arch: !modern && !stoneF && r() < 0.4, bay: modern ? 2.6 : 3.2, canopy: modern, shops: !modern && r() < 0.6, signs: TR, chimneys: modern ? 0 : 2, flowers: !modern });
      }
      zz -= w + (r() < 0.3 ? 3 : 0.4);
    }
  }
  for (const s of [-1, 1]) for (let zz = 80; zz > -150; zz -= 10) if (!(zz < -38 && zz > -58)) sapling(s * 7.6, zz + (s > 0 ? 0 : 5));
  for (let zz = 75; zz > -150; zz -= 22) { lamp(-6.4, zz, { h: 4.6 }); lamp(6.4, zz - 11, { h: 4.6 }); }
  poles(-9.3, 88, -150, 28); poles(9.3, 74, -150, 28);
  plane(M.cobble('#d8cfbf'), 60, 30, 2.2, 0, 108, 0.012); // caddenin açıldığı meydan
  building({ x: 0, z: 132, w: 44, d: 14, h: 14, ry: PI, floors: 3, wallMat: M.stone('#d9c9a8'), trim: '#e6dcc4', pointed: true, roof: 'hip', roofH: 3.4, eave: 1.1, brackets: true, cini: true, bay: 3.4, canopy: true, plinth: 1.2, doorSign: 'ANKARA HANI' });
  for (const s of [-1, 1]) building({ x: s * 36, z: 124, w: 24, d: 13, h: 11, ry: PI, floors: 3, color: '#cbb895', roof: 'hip', eave: 0.9, brackets: true, bay: 3.2, shops: true, signs: TR, chimneys: 2 });
  hill(-120, 320, 180, 70, '#a39470');
  kiosk(-8.4, 12, PI / 2);
  for (let zz = 60; zz > -140; zz -= 31) { saksi(-9.6, zz, 0.9); saksi(9.6, zz - 14, 0.9); }
  hill(-120, -320, 160, 70, '#a39470');
  for (const zz of [33, 18]) { model('wooden_crate_01', 8.9, zz, { ry: PI / 2 }); model('wooden_crate_01', 8.9, zz, { y: 0.35, ry: PI / 2 - 0.2 }); }
  model('wooden_stool_01', -8.9, 26, { ry: 0.5 }); model('wicker_basket_01', -8.9, 26, { y: 0.44, s: 1.3 });
  G.anchors = { fidan: V(7.6, 2.2, 30), meydan: V(0, 0.2, 58) };
  G.start = [0, 44, 0];
  G.bounds = [-9.6, 9.6, -150, 62];
  G.shadowSpan = 70; G.shadowAt = [0, 10];
}

function zeytinlik() {
  const r = G.r;
  plane(M.dirt('#cfb894'), 3.2, 190, 2.5, 0, 15, 0.02);
  for (const zw of [44, 28, -4, -20, -36, -52]) for (const s of [-1, 1]) { // kuru taş seki duvarları
    slab(M.moloz('#d2c6ae'), 38, 0.85, 0.9, s * 21.6, 0.42, zw, 1.6);
    collide(s * 21.6, zw, 38, 0.9);
  }
  for (let row = -3; row < 5; row++) for (let k = -5; k <= 5; k++) {
    if (k === 0) continue;
    const zz = 10 - row * 16 + (r() - 0.5) * 3, xx = k * 6.2 + (r() - 0.5) * 2;
    if (Math.abs(xx - 4.6) < 3 && Math.abs(zz + 10) < 4) continue;
    tree(xx, zz - 4, 1 + r() * 0.35, 'zeytin');
  }
  tree(4.6, -10, 1.35, 'zeytin');
  building({ x: -16, z: -28, w: 5, d: 4, h: 3, floors: 1, wallMat: M.moloz('#d8ccb4'), roof: 'gable', roofH: 1.4, eave: 0.3, door: true, plinth: 0, chimneys: 0, bay: 5, winW: 0.6, shutters: '#8a6a48' });
  for (let k = 0; k < 160; k++) { const a = r() * PI * 2, R = 45 + r() * 120; tree(Math.cos(a) * R, Math.sin(a) * R - 20, 0.9 + r() * 0.4, 'zeytin'); }
  hill(-60, 300, 170, 55, '#9f9a7c'); hill(120, 330, 180, 70, '#a3a084');
  // hasat: sepetler, kasalar ve bir tabure zeytin ağacının dibinde
  for (const [px, pz, ry] of [[2.6, 6.2, 0.3], [3.4, 7.0, 1.1], [2.3, 7.6, 2.0]]) model('wicker_basket_01', px, pz, { ry, s: 1.5 });
  model('wooden_crate_01', 4.4, 5.6, { ry: 0.4 }); model('wooden_crate_01', 4.4, 5.6, { y: 0.35, ry: 0.55 });
  model('wooden_stool_01', 3.0, 8.6, { ry: 0.8 });
  G.anchors = { zeytin: V(4.6, 2.4, -10), patika: V(0, 0.2, 26) };
  G.start = [0, 14, 0];
  G.bounds = [-40, 40, -70, 30];
  G.shadowSpan = 60; G.shadowAt = [0, -10];
}

// Galerinin arka odası: tek portreye ayrılmış, ipek duvar kaplamalı küçük salon.
function portreOdasi() {
  // Salonun yanındaki küçük oda: aynı kırmızı ipek duvar, yaldız ray ve oymalı çerçeveler. Oda loş;
  // yan duvarlardaki iki eser hafifçe, Madonna portresi tavandan güçlü bir huzmeyle aydınlanır.
  indoorEnv({ exposure: 1.15, fog: ['#140e0a', 0.014], envSky: ['#7a6c5c', '#3e3024', '#120c08'], envI: 0.26 });
  G.hemi = 0.28; G.sunI = 0.1; G.pictureLights = true; G.maxLamps = 6; G.picI = 4.2;
  const X0 = -4.5, X1 = 4.5, Z0 = -5, Z1 = 5, H = 5, RAIL = 4.0;
  room(X0, X1, Z0, Z1, H, { floor: M.herring('#9a6c44'), floorS: 2.2, wall: M.damask('#8a3a32'), ceil: M.plaster('#a89c86') });
  const wood = M.wood('#3a2618'), lam = M.wood('#5e4029'), plaster = M.plaster('#a99d84'), WF = {};
  for (const side of ['n', 's', 'w', 'e']) {
    const F = (WF[side] = wallFrame(side, X0, X1, Z0, Z1)), len = side === 'n' || side === 's' ? 9 : 10;
    bx(lam, F, 0, 0.55, 0.03, len, 1.1, 0.06, 0, false);
    bx(wood, F, 0, 1.13, 0.07, len, 0.09, 0.14, 0, false);
    bx(wood, F, 0, 0.09, 0.06, len, 0.18, 0.1, 0, false);
    for (let u = -len / 2 + 0.6; u < len / 2 - 0.4; u += 1.1) {
      for (const y of [0.28, 0.92]) bx(wood, F, u, y, 0.07, 0.9, 0.04, 0.03, 0, false);
      for (const sx of [-0.45, 0.45]) bx(wood, F, u + sx, 0.6, 0.07, 0.04, 0.68, 0.03, 0, false);
    }
    bx(M.gold(), F, 0, RAIL, 0.05, len, 0.07, 0.08, 0, false);
    bx(plaster, F, 0, (RAIL + H) / 2 + 0.03, 0.02, len, H - RAIL - 0.1, 0.03, 0, false);
    bx(plaster, F, 0, H - 0.15, 0.15, len, 0.3, 0.3, 0, false);
    bx(plaster, F, 0, H - 0.36, 0.09, len, 0.12, 0.18, 0, false);
    for (let u = -len / 2 + 0.12; u < len / 2; u += 0.22) bx(plaster, F, u, H - 0.48, 0.05, 0.09, 0.1, 0.08, 0, false);
  }
  put(CYL, plaster, null, 0, H - 0.02, 0, 1.6, 0.05, 1.6); // tavan göbeği
  const hang = (F, u, v, w, h, kind) => {
    frame1900(F, u, v, w, h, kind, true);
    const top = v + h / 2 + Math.max(0.16, w * 0.12);
    for (const sx of [-1, 1]) {
      const x0 = u + sx * w * 0.12, x1 = u + sx * w * 0.32, len = Math.hypot(x1 - x0, RAIL - top);
      put(CYL6, M.gold(), F, (x0 + x1) / 2, (RAIL + top) / 2, 0.06, 0.012, len, 0.012, 0, 0, Math.atan2(x1 - x0, RAIL - top), false);
    }
  };
  hang(WF.n, 0, 2.3, 1.4, 1.85, 'portre');
  hang(WF.w, 0, 2.3, 1.5, 1.1, 'kis');
  hang(WF.e, 0, 2.3, 1.1, 1.4, 'figur');
  hang(WF.s, -2.85, 2.3, 0.9, 0.7, 'deniz'); hang(WF.s, 2.85, 2.3, 0.7, 0.9, 'cicek'); // kapının iki yanı boş kalmasın
  const spot = new T.SpotLight('#ffe2b8', 120, 8, 0.26, 0.55, 1.6); // portreye tepeden huzme
  spot.position.set(0, H - 0.2, -2.6); spot.target.position.set(0, 2.3, -5); G.lights.push(spot, spot.target);
  cyl(M.gold(), null, 0, H - 0.12, -2.6, 0.14, 0.24);
  for (const s of [-1, 1]) { cyl(M.gold(), null, s * 1.1, 0.5, -3.9, 0.05, 1.0, CYL6); put(SPH, M.gold(), null, s * 1.1, 1.04, -3.9, 0.12, 0.12, 0.12); bx(M.gold(), null, s * 1.1, 0.03, -3.9, 0.36, 0.05, 0.36); }
  put(CYL, M.velvet('#7a2228'), null, 0, 0.92, -3.9, 0.05, 2.2, 0.05, 0, 0, PI / 2);
  collide(0, -3.9, 2.4, 0.4);
  const F = frameAt(0, 0, 0.4, PI / 2); // kadife sergi sediri
  place(wbox(M.velvet('#5e1d20'), 0.9, 0.3, 2.4, 1), F, 0, 0.53, 0);
  bx(wood, F, 0, 0.36, 0, 0.96, 0.06, 2.46);
  for (const sx of [-0.36, 0.36]) for (const sz of [-1.05, 1.05]) cyl(wood, F, sx, 0.17, sz, 0.05, 0.34);
  collide(0, 0.4, 2.6, 0.9);
  doorAt(WF.s, 0, 1.8, 2.9, { door: '#4a3020', trim: '#a99d84', step: false }); // salona açılan kapı
  for (const s of [-1, 1]) put(SPH, M.gold(), WF.s, s * 0.14, 1.2, 0.14, 0.07, 0.07, 0.07);
  model('GreenChair_01', -3.6, 3.9, { ry: PI * 0.75 });
  G.anchors = { portre: V(0, 2.3, -4.8), salon: V(0, 0.2, 4.0) };
  G.start = [1.2, 3.4, 0.2];
  G.shadowSpan = 8; G.shadowAt = [0, 0];
}
function peron() {
  const iron = M.iron('#3a3632'), steel = M.iron('#41454a');
  plane(M.gravel('#9c9078'), 600, 600, 3, 0, 0, -1.0);
  slab(M.slabs('#ddd3c0'), 9, 1.0, 200, 0, -0.5, -20, 2.4);
  for (const s of [-1, 1]) bx(M.stone('#f0ead8'), null, s * 4.3, 0.005, -20, 0.35, 0.02, 200, 0, false);
  for (const s of [-1, 1]) track(s * 8.6, -140, 100, -1.0);
  // dökme demir sütunlar, kafes kirişler ve çelik-cam saçak
  const glassR = mat('camcati', () => std({ color: '#c9d4d6', roughness: 0.12, metalness: 0.3, transparent: true, opacity: 0.3, depthWrite: false, envMapIntensity: 1.5 }));
  for (let zz = -92; zz <= 44; zz += 9) {
    cyl(iron, null, 0, 2.3, zz, 0.15, 4.6);
    cyl(iron, null, 0, 0.12, zz, 0.28, 0.24); cyl(iron, null, 0, 0.45, zz, 0.2, 0.3);
    for (const y of [1.2, 3.6]) cyl(iron, null, 0, y, zz, 0.2, 0.08);
    put(CONE, iron, null, 0, 4.45, zz, 0.7, 0.4, 0.7, PI, 0, 0);
    bx(steel, null, 0, 4.62, zz, 10, 0.06, 0.06);
    for (const s of [-1, 1]) {
      put(BOX, steel, null, s * 2.5, 5.1, zz, 5.25, 0.16, 0.12, 0, 0, -s * 0.197);
      put(BOX, steel, null, s * 1.4, 4.3, zz, 2.6, 0.1, 0.1, 0, 0, s * 0.32);
      for (const k of [1.25, 2.5, 3.75]) { const top = 5.6 - k * 0.2; bx(steel, null, s * k, (4.62 + top) / 2, zz, 0.05, top - 4.62, 0.05); }
    }
    collide(0, zz, 0.45, 0.45);
  }
  for (const x of [-4.6, -3.4, -2.2, -1, 0, 1, 2.2, 3.4, 4.6]) bx(steel, null, x, 5.62 - Math.abs(x) * 0.2 + 0.08, -24, 0.08, 0.1, 142);
  for (const s of [-1, 1]) {
    put(BOX, glassR, null, s * 2.5, 5.22, -24, 5.3, 0.02, 142, 0, 0, -s * 0.197, false);
    bx(steel, null, s * 5.05, 4.62, -24, 0.18, 0.14, 142);
  }
  // saat, banklar, bavullar
  bx(iron, null, 0, 3.55, -6, 0.3, 0.5, 0.3);
  for (const s of [-1, 1]) { cyl(M.paint('#22201c'), null, 0, 3.0, -6 + s * 0.13, 0.5, 0.16); put(CYL, M.clock(), null, 0, 3.0, -6 + s * 0.22, 0.88, 0.02, 0.88, PI / 2, 0, 0); }
  for (let zz = -80; zz < 40; zz += 18) { bench(-1.6, zz + 4, PI / 2); bench(1.6, zz + 13, -PI / 2); }
  const cols = ['#e8d2b4', '#d8c0a0', '#c8a888', '#e0c8a8'];
  for (const zz of [-40, -14, 6]) {
    bavul(-2.9, 0, zz, 0.3, 0.75, 0.5, 0.24, cols[0]);
    bavul(-2.9, 0.5, zz + 0.05, 0.1, 0.6, 0.38, 0.2, cols[1]);
    bavul(-2.75, 0, zz + 0.75, 1.4, 0.55, 0.7, 0.2, cols[2]);
    collide(-2.9, zz + 0.3, 0.9, 1.4);
  }
  for (const zz of [-30, 12]) { const F = frameAt(-2.6, 0, zz, 0.2); for (const [a, b, c] of [[0.5, 0.3, 0.8], [0.4, 0.35, 0.55], [0.3, 0.75, 0.45]]) bx(M.wood('#6e5236'), F, 0, b, 0, c, a, 0.5); collide(-2.6, zz, 1, 1); }
  for (const zz of [-60, 24]) { // istasyon adı levhası
    for (const s of [-1, 1]) cyl(iron, null, s * 1.2, 1.4, zz, 0.05, 2.8, CYL6);
    put(BOX, signMat('ANKARA', '#1f2a3a', '#efe6d0'), null, 0, 2.7, zz, 3.0, 0.6, 0.08);
    collide(0, zz, 2.6, 0.3);
  }
  put(BOX, signMat('TREN HAREKET SAATLERİ', '#2b2620'), null, -0.24, 2.2, -20, 0.04, 0.5, 2.6, 0, 0, 0, false);
  bx(M.paint('#efe6d0'), null, -0.24, 1.4, -20, 0.04, 1.0, 2.4, 0, false);
  for (let k = 0; k < 8; k++) bx(M.paint('#2b2620'), null, -0.265, 1.82 - k * 0.11, -20, 0.01, 0.03, 2.0, 0, false);
  yukArabasi(2.4, -24, 0.15); yukArabasi(2.2, 16, -0.1);
  loco(8.6, -46, -1.0);
  for (let k = 0; k < 3; k++) coach(8.6, -33 + k * 21, -1.0);
  building({ x: -21, z: -20, w: 140, d: 10, h: 10, y: -1, ry: PI / 2, floors: 2, wallMat: M.stone('#e2d5ba'), roof: 'flat', bay: 3, winW: 1.6, door: false, chimneys: 0, consoles: true });
  for (const zz of [-22, -10, 2, 14]) { // saçaktan sarkan lambalar
    cyl(M.iron('#22201d'), null, 0, 4.25, zz, 0.015, 0.7, CYL6);
    put(HEXCONE, M.iron('#22201d'), null, 0, 3.92, zz, 0.42, 0.2, 0.42);
    put(SPH, M.emit('#ffc98a', 2.6), null, 0, 3.8, zz, 0.17, 0.17, 0.17, 0, 0, 0, false);
    G.lamps.push(Object.assign(V(0, 3.6, zz), { i: 14, d: 14, c: '#ffc68a' }));
  }
  model('vintage_suitcase', 2.6, 2.2, { ry: -0.5 });
  model('vintage_suitcase', -2.9, -6.5, { ry: 1.3 });
  for (const zz of [-3, 7.5]) { model('wooden_crate_01', 2.9, zz, { ry: PI / 2 }); model('wooden_crate_01', 2.9, zz, { y: 0.35, ry: PI / 2 + 0.15 }); }
  model('Lantern_01', 2.9, -3, { y: 0.7, s: 1.4 });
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
      bx(M.win(k % 4), F, s * 1.485, 2.5, -8 + k * 2, 0.02, 0.85, 1.2, 0, false);
    }
    bx(M.gold(), F, s * 1.47, 1.7, 0, 0.02, 0.06, 18.6, 0, false);
  }
  for (const zz of [-6.5, 6.5]) {
    bx(M.iron(), F, 0, 0.55, zz, 2.2, 0.4, 3);
    for (const s of [-1, 1]) for (const dz of [-0.9, 0.9]) put(CYL, M.iron(), F, s * 0.95, 0.1, zz + dz, 0.9, 0.12, 0.9, 0, 0, PI / 2);
  }
}
