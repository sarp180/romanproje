// Sahnelerin canlı katmanı: görüntü hattı (parlama, renk, ıslak zemin yansıması), hava (kar, yağmur, rüzgâr),
// parçacıklar (yaprak, toz, duman, kuş) ve insan figürleri. Three.js, sahne.js tarafından kur() ile verilir.
const PI = Math.PI;
let T;

// Bütün malzemelerin ortak hava değerleri. Dünya değişince sahne.js günceller.
export const HAVA = {
  uT: { value: 0 }, uKar: { value: 0 }, uYol: { value: 0 }, uIslak: { value: 0 }, uYagmur: { value: 0 }, uRuzgar: { value: 1 },
  uAyna: { value: null }, uAynaM: { value: null }, uAynaG: { value: 0 }, uAynaY: { value: 0 },
  uGunesY: { value: null }, uGunesR: { value: null }, uSisR: { value: null }, uAlcak: { value: 0 }, uPx: { value: 1 }
};
let bosDoku;
export function kur(three) {
  if (T) return;
  T = three;
  bosDoku = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); bosDoku.needsUpdate = true;
  HAVA.uAyna.value = bosDoku; HAVA.uAynaM.value = new T.Matrix4();
  HAVA.uGunesY.value = new T.Vector3(0, 1, 0); HAVA.uGunesR.value = new T.Color(0, 0, 0); HAVA.uSisR.value = new T.Color(0, 0, 0);
}

// ---------- Malzeme yaması ----------
const GURULTU = `
float hh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }`;
// Kar yukarı bakan yüzeylere birikir; ıslaklık rengi koyultur, parlatır ve su birikintisi yapar; ayna dokusu zemine yansır.
const HAVA_ZEMIN = `
  vec3 hvW = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
  vec3 hvN = normalize((vec4(vNormal, 0.0) * viewMatrix).xyz);
  if (uKar > 0.0) {
    float yol = uYol > 0.0 ? smoothstep(uYol, uYol * 0.45, abs(hvW.x)) * step(hvW.y, 0.12) : 0.0;
    float kr = smoothstep(0.3, 0.75, hvN.y) * smoothstep(0.3, 0.62, uKar + (hn(hvW.xz * 1.3) - 0.5) * 0.55 + (hn(hvW.xz * 6.0) - 0.5) * 0.2 - yol * 0.62);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.8, 0.9), kr);
    roughnessFactor = mix(roughnessFactor, 0.92, kr); metalnessFactor *= 1.0 - kr;
    normal = normalize(mix(normal, normalize(vNormal), kr * 0.75));
  }
  float hvSu = 0.0;
  if (uIslak > 0.0) {
    float yk = smoothstep(0.6, 0.95, hvN.y), gol = smoothstep(0.5, 0.66, hn(hvW.xz * 0.42) * 0.65 + hn(hvW.xz * 1.7) * 0.35);
    hvSu = uIslak * yk * gol;
    diffuseColor.rgb *= mix(1.0, 0.42, uIslak * mix(0.4, 1.0, yk));
    roughnessFactor = mix(roughnessFactor, mix(roughnessFactor * 0.42 + 0.06, 0.03, gol), uIslak * yk);
    normal = normalize(mix(normal, normalize(vNormal), hvSu * 0.94));
    if (uYagmur > 0.0 && hvSu > 0.02) { // damla halkaları
      vec2 hp = hvW.xz * 3.2, hi = floor(hp), hf = fract(hp) - 0.5;
      float hz = fract(uT * 1.5 + hh(hi) * 7.0), hr = length(hf - (vec2(hh(hi + 3.0), hh(hi + 9.0)) - 0.5) * 0.4);
      float ha = sin((hr - hz * 0.5) * 60.0) * exp(-abs(hr - hz * 0.5) * 24.0) * (1.0 - hz) * uYagmur;
      normal = normalize(normal + (viewMatrix * vec4(hf.x, 0.0, hf.y, 0.0)).xyz * ha * 0.5);
    }
  }`;
const AYNA = `
  if (uAynaG > 0.0 && hvN.y > 0.8 && abs(hvW.y - uAynaY) < 0.3) {
    vec4 ap = uAynaM * vec4(hvW, 1.0); vec2 auv = ap.xy / ap.w + (normal - normalize(vNormal)).xy * 0.07;
    float ar = clamp(roughnessFactor, 0.0, 1.0), al = ar * 6.5;
    vec3 ac = textureLod(uAyna, auv, al).rgb * 0.34;
    ac += (textureLod(uAyna, auv + vec2(0.0, ar * 0.035), al).rgb + textureLod(uAyna, auv - vec2(0.0, ar * 0.035), al).rgb) * 0.21;
    ac += (textureLod(uAyna, auv + vec2(0.0, ar * 0.085), al + 0.6).rgb + textureLod(uAyna, auv - vec2(0.0, ar * 0.085), al + 0.6).rgb) * 0.12;
    float af = 0.05 + 0.95 * pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 4.0);
    outgoingLight += (ac * af * (1.0 - ar * 0.55) - reflectedLight.indirectSpecular * 0.85) * uAynaG;
  }`;
const BILDIRIM = 'uniform float uT, uKar, uYol, uIslak, uYagmur, uAynaG, uAynaY, uAlcak; uniform sampler2D uAyna; uniform mat4 uAynaM; uniform vec3 uGunesY, uGunesR, uSisR;\n';
// Sis güneşe doğru aydınlanır; alçak pus (uAlcak) yere yakın yoğunlaşır.
const SIS = `
#ifdef USE_FOG
  vec3 ssW = (vec4(vFogPos, 0.0) * viewMatrix).xyz; float ssL = length(vFogPos);
  float ssF = fogDensity * fogDensity * ssL * ssL;
  if (uAlcak > 0.0) { float y0 = max(cameraPosition.y, 0.0), y1 = max(y0 + ssW.y, -1.0), dy = y1 - y0; ssF += uAlcak * ssL * (abs(dy) < 0.02 ? exp(-0.4 * y0) : (exp(-0.4 * y0) - exp(-0.4 * y1)) / (0.4 * dy)); }
  float ssG = pow(max(dot(ssW / max(ssL, 0.001), uGunesY), 0.0), 7.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + uSisR * ssG, 1.0 - exp(-ssF));
#endif`;
export function yamala(m, tur = '') {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, HAVA);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + BILDIRIM + GURULTU)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (tur === 'kuru' ? '' : HAVA_ZEMIN)) // kuru: yere düşen yaprak ıslak zemin sayılmaz
      .replace('#include <opaque_fragment>', (tur === 'yaprak' || tur === 'ot'
        ? 'outgoingLight += diffuseColor.rgb * uGunesR * pow(max(dot(-normalize(vViewPosition), normalize((viewMatrix * vec4(uGunesY, 0.0)).xyz)), 0.0), 3.0) * 0.7;\n' : tur === 'kuru' ? '' : AYNA) + '\n#include <opaque_fragment>')
      .replace('#include <fog_fragment>', SIS);
    if (tur === 'yaprak' || tur === 'ot') s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    if (tur && tur !== 'kuru') { // rüzgâr: ağaçta dal salınımı, otta kökten eğilme, bayrakta dalga
      const kay = {
        yaprak: 'float rf = mvPosition.x * 0.35 + mvPosition.z * 0.27; mvPosition.xyz += uRuzgar * (vec3(sin(uT * 1.1 + rf), 0.35 * sin(uT * 1.7 + rf * 2.3), cos(uT * 0.9 + rf * 1.4)) * 0.045 * smoothstep(1.0, 6.0, mvPosition.y) + 0.014 * vec3(sin(uT * 5.3 + rf * 19.0 + position.x * 9.0), cos(uT * 4.7 + rf * 23.0 + position.y * 9.0), 0.0));',
        ot: 'float rf = mvPosition.x * 0.6 + mvPosition.z * 0.45; float eg = (position.y + 0.5) * (position.y + 0.5); mvPosition.xz += uRuzgar * eg * vec2(0.07 + 0.09 * sin(uT * 1.6 + rf), 0.05 * cos(uT * 1.3 + rf * 1.7));',
        bayrak: 'float bk = position.x + 0.5; mvPosition.z += uRuzgar * bk * 0.26 * sin(bk * 7.0 - uT * 4.2); mvPosition.y -= bk * bk * 0.16;'
      }[tur];
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT, uRuzgar; attribute vec3 aN;')
        .replace('#include <defaultnormal_vertex>', tur === 'yaprak' ? 'vec3 transformedNormal = normalMatrix * (dot(aN, aN) < 0.01 ? vec3(0.0, 1.0, 0.0) : aN);' : tur === 'ot' ? 'vec3 transformedNormal = normalMatrix * vec3(0.0, 1.0, 0.0);' : '#include <defaultnormal_vertex>')
        .replace('#include <project_vertex>', `vec4 mvPosition = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          #endif
          ${tur === 'bayrak' ? 'mvPosition = modelMatrix * mvPosition;' : ''} ${kay} mvPosition = ${tur === 'bayrak' ? 'viewMatrix' : 'modelViewMatrix'} * mvPosition; gl_Position = projectionMatrix * mvPosition;`);
    }
  };
  m.customProgramCacheKey = () => 'hava-' + tur;
  return m;
}

// ---------- Görüntü hattı ----------
// Sahne yüksek aralıklı bir dokuya çizilir; parlak yerler ışıldar, sonra film tonlaması ve sahneye özgü renk uygulanır.
let H = null;
const KARE = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export function hatKur(renderer, kucuk) {
  const gl = renderer.extensions;
  if (!gl.has('EXT_color_buffer_float') && !gl.has('EXT_color_buffer_half_float')) return false;
  const doku = (o = {}) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, ...o });
  const ek = (fragmentShader, uniforms, o = {}) => new T.ShaderMaterial({ vertexShader: KARE, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, fog: false, ...o });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  H = {
    renderer, kucuk, w: 0, h: 0, kam: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), sah: new T.Scene(), ucgen: new T.Mesh(geo),
    ana: doku({ depthBuffer: true, samples: kucuk ? 2 : 4 }), kat: Array.from({ length: kucuk ? 4 : 6 }, () => doku()),
    ayna: doku({ depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), aynaKam: new T.PerspectiveCamera(),
    in: ek(`varying vec2 vUv; uniform sampler2D t; uniform vec2 p; uniform float esik;
      vec3 a(vec2 o){ vec3 c = texture2D(t, vUv + o * p).rgb; c = mix(vec3(0.0), min(c, vec3(24.0)), vec3(greaterThanEqual(c, vec3(0.0)))); if (esik > 0.0) { float m = max(c.r, max(c.g, c.b)); c *= max(m - esik, 0.0) / max(m, 1e-4); c /= 1.0 + 0.12 * m; } return c; }
      void main(){ gl_FragColor = vec4(a(vec2(0.0)) * 0.25 + (a(vec2(1.0)) + a(vec2(-1.0)) + a(vec2(1.0, -1.0)) + a(vec2(-1.0, 1.0))) * 0.125 + (a(vec2(2.0, 0.0)) + a(vec2(-2.0, 0.0)) + a(vec2(0.0, 2.0)) + a(vec2(0.0, -2.0))) * 0.0625, 1.0); }`,
    { t: { value: null }, p: { value: new T.Vector2() }, esik: { value: 0 } }),
    ust: ek(`varying vec2 vUv; uniform sampler2D t; uniform vec2 p; uniform float g;
      vec3 a(float x, float y){ return texture2D(t, vUv + vec2(x, y) * p).rgb; }
      void main(){ gl_FragColor = vec4((a(0.0, 0.0) * 4.0 + (a(1.0, 0.0) + a(-1.0, 0.0) + a(0.0, 1.0) + a(0.0, -1.0)) * 2.0 + a(1.0, 1.0) + a(-1.0, 1.0) + a(1.0, -1.0) + a(-1.0, -1.0)) / 16.0 * g, 1.0); }`,
    { t: { value: null }, p: { value: new T.Vector2() }, g: { value: 1 } }, { blending: T.AdditiveBlending, transparent: true }),
    son: ek(`varying vec2 vUv; uniform sampler2D t, b; uniform float bg, doy, kon, vin, gren, zaman; uniform vec3 golge, isik;
      #include <tonemapping_pars_fragment>
      void main(){
        vec3 c = texture2D(t, vUv).rgb + texture2D(b, vUv).rgb * bg;
        c = ACESFilmicToneMapping(max(c, 0.0));
        c = pow(c, vec3(1.0 / 2.2));
        float l = dot(c, vec3(0.3, 0.59, 0.11));
        c = mix(vec3(l), c, doy); c = mix(vec3(0.42), c, kon);
        c += golge * (1.0 - l) * (1.0 - l) + isik * l * l;
        vec2 q = vUv - 0.5; c *= 1.0 - vin * smoothstep(0.18, 0.85, dot(q, q) * 1.9);
        float n = fract(sin(dot(gl_FragCoord.xy + fract(zaman) * 91.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        gl_FragColor = vec4(clamp(c + n * gren * (1.1 - l), 0.0, 1.0), 1.0);
      }`, { t: { value: null }, b: { value: null }, bg: { value: 0 }, doy: { value: 1 }, kon: { value: 1 }, vin: { value: 0.3 }, gren: { value: 0.02 }, zaman: { value: 0 }, golge: { value: new T.Vector3() }, isik: { value: new T.Vector3() }, toneMappingExposure: { value: 1 } })
  };
  H.ucgen.frustumCulled = false; H.sah.add(H.ucgen);
  return true;
}
function gec(mat, hedef) { H.ucgen.material = mat; H.renderer.setRenderTarget(hedef); H.renderer.render(H.sah, H.kam); }
const _b = {};
function aynaCiz(scene, camera, y) {
  const v = H.aynaKam, c = (_b.c ??= new T.Vector3()), f = (_b.f ??= new T.Vector3()), u = (_b.u ??= new T.Vector3());
  c.setFromMatrixPosition(camera.matrixWorld); f.set(0, 0, -1).transformDirection(camera.matrixWorld); u.set(0, 1, 0).transformDirection(camera.matrixWorld);
  v.position.set(c.x, 2 * y - c.y, c.z); v.up.set(u.x, -u.y, u.z);
  v.lookAt(c.x + f.x, 2 * y - (c.y + f.y), c.z + f.z);
  v.near = camera.near; v.far = camera.far; v.updateMatrixWorld(); v.projectionMatrix.copy(camera.projectionMatrix);
  const M = HAVA.uAynaM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
  // zemin altını eğik yakın düzlemle kes
  const pl = (_b.pl ??= new T.Plane()).setFromNormalAndCoplanarPoint(new T.Vector3(0, 1, 0), new T.Vector3(0, y + 0.03, 0)).applyMatrix4(v.matrixWorldInverse);
  const p = (_b.p ??= new T.Vector4()).set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = v.projectionMatrix.elements;
  const q = (_b.q ??= new T.Vector4()).set((Math.sign(p.x) + e[8]) / e[0], (Math.sign(p.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  p.multiplyScalar(2 / p.dot(q)); e[2] = p.x; e[6] = p.y; e[10] = p.z + 1; e[14] = p.w;
  v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
  const g = HAVA.uAynaG.value, px = HAVA.uPx.value;
  HAVA.uAyna.value = bosDoku; HAVA.uAynaG.value = 0; HAVA.uPx.value = px * (H.ayna.height / H.h);
  H.renderer.setRenderTarget(H.ayna); H.renderer.render(scene, v);
  HAVA.uAyna.value = H.ayna.texture; HAVA.uAynaG.value = g; HAVA.uPx.value = px;
  return M;
}
// Gölgelendiricileri ilk kareden önce, sayfayı dondurmadan ve hepsini aynı anda derletir.
export async function hazirla(renderer, scene, camera) {
  if (H) renderer.setRenderTarget(H.ana);
  const is = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  await is;
}
// q: 2 tam, 1 yansımasız, 0 parlamasız (yavaş ekran kartı)
export function ciz(renderer, scene, camera, env, poz, q) {
  const w = renderer.domElement.width, h = renderer.domElement.height;
  HAVA.uPx.value = h / (2 * Math.tan((camera.fov * PI) / 360));
  if (!H) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
  if (H.w !== w || H.h !== h) {
    H.w = w; H.h = h; H.ana.setSize(w, h);
    H.kat.forEach((k, i) => k.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
    H.ayna.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1));
  }
  camera.updateMatrixWorld();
  const ay = env.ayna;
  HAVA.uAynaG.value = ay && q > 1 && !H.kucuk ? ay.g : 0;
  if (HAVA.uAynaG.value) { HAVA.uAynaY.value = ay.y; aynaCiz(scene, camera, ay.y); }
  renderer.setRenderTarget(H.ana); renderer.render(scene, camera);
  const s = H.son.uniforms, R = env.renk || {}, bg = q > 0 ? env.parlama ?? 0.5 : 0;
  if (bg) {
    const oto = renderer.autoClear;
    H.kat.forEach((k, i) => { const src = i ? H.kat[i - 1] : H.ana; H.in.uniforms.t.value = src.texture; H.in.uniforms.p.value.set(1 / src.width, 1 / src.height); H.in.uniforms.esik.value = i ? 0 : (env.esik ?? 0.9) / poz; gec(H.in, k); });
    renderer.autoClear = false;
    for (let i = H.kat.length - 1; i > 0; i--) { H.ust.uniforms.t.value = H.kat[i].texture; H.ust.uniforms.p.value.set(1 / H.kat[i].width, 1 / H.kat[i].height); H.ust.uniforms.g.value = 0.85; gec(H.ust, H.kat[i - 1]); }
    renderer.autoClear = oto;
  }
  s.t.value = H.ana.texture; s.b.value = H.kat[0].texture; s.bg.value = bg * 0.3; s.toneMappingExposure.value = poz;
  s.doy.value = R.doy ?? 1.06; s.kon.value = R.kon ?? 1.03; s.vin.value = R.vin ?? 0.34; s.gren.value = R.gren ?? 0.022; s.zaman.value = HAVA.uT.value;
  s.golge.value.set(...(R.golge || [0, 0, 0])); s.isik.value.set(...(R.isik || [0, 0, 0]));
  gec(H.son, null);
}

// ---------- Parçacıklar ----------
const DV = '#include <common>\n#include <logdepthbuf_pars_vertex>\nuniform float uT, uPx, uRuzgar;\n' + GURULTU;
const DF = '#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform float uT;\n' + GURULTU;
const SON = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const golgelendirici = (vs, fs, u = {}, o = {}) => new T.ShaderMaterial({ uniforms: { uT: HAVA.uT, uPx: HAVA.uPx, uRuzgar: HAVA.uRuzgar, ...u }, vertexShader: DV + vs, fragmentShader: DF + fs, transparent: true, depthWrite: false, fog: false, ...o });
const rs = (n, f) => { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(f(i), i * 3); return a; };
const tek = (n, f) => Float32Array.from({ length: n }, (_, i) => f(i));
const col = (c, k = 1) => new T.Color(c).multiplyScalar(k);
function noktalar(n, konum, tohum, mat, sira = 5) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(konum, 3)); g.setAttribute('aS', new T.BufferAttribute(tohum, 1));
  const p = new T.Points(g, mat); p.frustumCulled = false; p.renderOrder = sira; return p;
}
// Kamera sabit olduğu için hava, başlangıç noktasını saran bir kutuda dolaşır.
export function kar(r, [x, z], n, o = {}) {
  const [gx, gy, gz] = o.kutu || [44, 18, 44];
  return noktalar(n, rs(n, () => [(r() - 0.5) * gx, r() * gy, (r() - 0.5) * gz]), tek(n, r), golgelendirici(`attribute float aS; varying float vA; uniform vec3 B, O;
    void main(){ vec3 p = position; p.y = mod(p.y - uT * (0.7 + aS * 0.7), B.y);
      p.x = mod(p.x + uT * uRuzgar * 0.5 + sin(uT * (0.5 + aS) + aS * 40.0) * 0.5 + B.x * 0.5, B.x) - B.x * 0.5; p.z += cos(uT * 0.6 + aS * 60.0) * 0.4; p += O;
      vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp((0.018 + aS * 0.03) * uPx / -mv.z, 1.2, 34.0);
      vA = smoothstep(0.5, 2.2, -mv.z) * (0.45 + aS * 0.55);
      #include <logdepthbuf_vertex>
    }`, `varying float vA; uniform vec3 C; void main(){
      #include <logdepthbuf_fragment>
      float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(C, vA * smoothstep(0.5, 0.12, d)); ${SON} }`,
  { B: { value: new T.Vector3(gx, gy, gz) }, O: { value: new T.Vector3(x, 0, z) }, C: { value: col(o.renk || '#dfe8f6', o.k ?? 0.9) } }));
}
// Yağmur: ince çizgiler ve yere vuran damlaların sıçraması. Romanda damlalar şehrin ışığıyla turuncuya boyanır.
export function yagmur(r, [x, z], n, o = {}) {
  const [gx, gy, gz] = o.kutu || [34, 16, 34], P = new Float32Array(n * 6), S = new Float32Array(n * 2), K = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const a = [(r() - 0.5) * gx, r() * gy, (r() - 0.5) * gz], s = r(); P.set(a, i * 6); P.set(a, i * 6 + 3); S[i * 2] = S[i * 2 + 1] = s; K[i * 2 + 1] = 1; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aS', new T.BufferAttribute(S, 1)); g.setAttribute('aK', new T.BufferAttribute(K, 1));
  const O = { value: new T.Vector3(x, 0, z) }, B = { value: new T.Vector3(gx, gy, gz) };
  const cizgi = new T.LineSegments(g, golgelendirici(`attribute float aS, aK; varying float vA; varying vec3 vC; uniform vec3 B, O, C1, C2;
    void main(){ vec3 p = position; p.y = mod(p.y - uT * (9.0 + aS * 4.0), B.y); p.x += (B.y - p.y) * 0.05; p += O + vec3(-0.03, 0.55, 0.0) * aK * (0.6 + aS * 0.5);
      vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; vA = (1.0 - aK * 0.85) * smoothstep(0.6, 2.5, -mv.z) * (0.35 + 0.65 * aS); vC = mix(C1, C2, smoothstep(0.35, 0.65, hn(p.xz * 0.16) + p.y * 0.012));
      #include <logdepthbuf_vertex>
    }`, `varying float vA; varying vec3 vC; void main(){
      #include <logdepthbuf_fragment>
      gl_FragColor = vec4(vC, vA * 0.42); ${SON} }`, { B, O, C1: { value: col(o.soguk || '#8fa2c8', 0.55) }, C2: { value: col(o.sicak || '#ff9a4a', 1.25) } }, { blending: T.AdditiveBlending }));
  cizgi.frustumCulled = false; cizgi.renderOrder = 5;
  const m = Math.round(n * 0.16), sic = noktalar(m, rs(m, () => [(r() - 0.5) * gx * 0.7, 0, (r() - 0.5) * gz * 0.7]), tek(m, r), golgelendirici(`attribute float aS; varying float vA; uniform vec3 O;
    void main(){ float t = uT * 2.4 + aS * 13.0, k = floor(t), f = fract(t); vec3 p = position + O; p.x += (hh(vec2(k, aS)) - 0.5) * 5.0; p.z += (hh(vec2(aS, k)) - 0.5) * 5.0; p.y = (abs(p.x) > 7.0 ? 0.18 : 0.04) + f * (1.0 - f) * 0.22;
      vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp((0.02 + f * 0.05) * uPx / -mv.z, 1.0, 22.0); vA = (1.0 - f) * 0.5;
      #include <logdepthbuf_vertex>
    }`, `varying float vA; uniform vec3 C; void main(){
      #include <logdepthbuf_fragment>
      float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(C, vA * smoothstep(0.5, 0.2, d)); ${SON} }`, { O, C: { value: col('#e8b088', 0.7) } }, { blending: T.AdditiveBlending }));
  const gr = new T.Group(); gr.add(cizgi, sic); return gr;
}
// Işık huzmesinde ya da odada asılı duran toz (ateşböceği için kırp: true).
export function toz(r, n, yer, o = {}) {
  return noktalar(n, rs(n, yer), tek(n, r), golgelendirici(`attribute float aS; varying float vA; uniform float R, KR;
    void main(){ vec3 p = position + vec3(sin(uT * 0.13 + aS * 50.0), sin(uT * 0.1 + aS * 80.0), cos(uT * 0.11 + aS * 30.0)) * (KR > 0.0 ? 0.9 : 0.35);
      vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(R * (0.5 + aS) * uPx / -mv.z, 1.0, 20.0);
      vA = smoothstep(0.4, 1.4, -mv.z) * (KR > 0.0 ? pow(max(sin(uT * (0.8 + aS) + aS * 90.0), 0.0), 3.0) : 0.35 + 0.65 * abs(sin(uT * 0.4 + aS * 70.0)));
      #include <logdepthbuf_vertex>
    }`, `varying float vA; uniform vec3 C; void main(){
      #include <logdepthbuf_fragment>
      float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(C, vA * smoothstep(0.5, 0.0, d)); ${SON} }`, { R: { value: o.boy ?? 0.008 }, KR: { value: o.kirp ? 1 : 0 }, C: { value: col(o.renk || '#ffdcae', o.k ?? 1) } }, { blending: T.AdditiveBlending }));
}
const dortgen = (n, ek) => { const p = new T.PlaneGeometry(1, 1), g = new T.InstancedBufferGeometry(); g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv); for (const [k, [a, b]] of Object.entries(ek)) g.setAttribute(k, new T.InstancedBufferAttribute(a, b)); g.instanceCount = n; return g; };
const oylum = (g, m, sira = 4) => { const q = new T.Mesh(g, m); q.frustumCulled = false; q.renderOrder = sira; return q; };
// Dönerek düşen yapraklar.
export function yapraklar(r, [x, z], n, o = {}) {
  const [gx, gy, gz] = o.kutu || [26, 9, 40], pal = (o.renkler || ['#c8742a', '#d9a03c', '#a8481e', '#b88a34']).map((c) => new T.Color(c));
  return oylum(dortgen(n, { aP: [rs(n, () => [(r() - 0.5) * gx, r() * gy, (r() - 0.5) * gz]), 3], aC: [rs(n, () => pal[(r() * pal.length) | 0].toArray()), 3], aS: [tek(n, r), 1] }), golgelendirici(`attribute vec3 aP, aC; attribute float aS; varying vec2 vU; varying vec3 vC; uniform vec3 B, O;
    void main(){ vec3 p = aP; float t = uT * (0.35 + aS * 0.35); p.y = mod(p.y - t, B.y); p.x += sin(uT * (0.7 + aS) + aS * 40.0) * 0.8 + (B.y - p.y) * 0.25 * uRuzgar; p.z += cos(uT * 0.6 + aS * 70.0) * 0.6; p += O;
      float a = uT * (1.2 + aS * 2.0) + aS * 30.0, b = uT * (0.9 + aS) + aS * 9.0; vec3 q = position * (0.09 + aS * 0.07); q.xy = mat2(cos(a), -sin(a), sin(a), cos(a)) * q.xy; q.yz = mat2(cos(b), -sin(b), sin(b), cos(b)) * q.yz;
      vec4 mv = viewMatrix * vec4(p + q, 1.0); gl_Position = projectionMatrix * mv; vU = uv; vC = aC * (0.55 + 0.45 * abs(sin(b)));
      #include <logdepthbuf_vertex>
    }`, `varying vec2 vU; varying vec3 vC; uniform float K; void main(){
      #include <logdepthbuf_fragment>
      vec2 q = vU - 0.5; if (abs(q.y) > 0.24 * cos(q.x * PI) * (1.0 - 0.25 * q.x)) discard; gl_FragColor = vec4(vC * K * (abs(q.y) < 0.015 ? 0.6 : 1.0), 1.0); ${SON} }`,
  { B: { value: new T.Vector3(gx, gy, gz) }, O: { value: new T.Vector3(x, 0, z) }, K: { value: o.k ?? 0.8 } }, { side: T.DoubleSide, transparent: false, depthWrite: true }));
}
// Duman ve buhar: [{ x, y, z, n, omur, hiz: [x, y, z], r0, r1, a }]
export function duman(r, kaynak, o = {}) {
  const L = kaynak.flatMap((k) => Array.from({ length: k.n || 14 }, (_, i) => ({ k, s: (i + r() * 0.5) / (k.n || 14) }))), n = L.length;
  return oylum(dortgen(n, {
    aP: [rs(n, (i) => [L[i].k.x, L[i].k.y, L[i].k.z]), 3], aV: [rs(n, (i) => L[i].k.hiz || [0.4, 0.9, 0]), 3],
    aQ: [Float32Array.from(L.flatMap(({ k, s }) => [s, k.omur || 7, k.r0 || 0.3, k.r1 || 2])), 4], aA: [tek(n, (i) => L[i].k.a ?? 0.2), 1]
  }), golgelendirici(`attribute vec3 aP, aV; attribute vec4 aQ; attribute float aA; varying vec2 vU; varying float vA, vT;
    void main(){ float t = fract(uT / aQ.y + aQ.x), s = aQ.x * 91.0 + floor(uT / aQ.y + aQ.x) * 7.0, y = t * aQ.y; vec3 p = aP + aV * y; p.xz += vec2(uRuzgar * 0.12 * y * y * 0.4 + (hh(vec2(s, 1.0)) - 0.5) * t * aQ.w * 0.9, (hh(vec2(s, 2.0)) - 0.5) * t * aQ.w * 0.9);
      vec4 mv = modelViewMatrix * vec4(p, 1.0); float a = s + t * 0.8, b = mix(aQ.z, aQ.w, sqrt(t)); mv.xy += mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy * b; gl_Position = projectionMatrix * mv; vU = uv; vT = s;
      vA = aA * smoothstep(0.0, 0.12, t) * pow(1.0 - t, 1.4) * smoothstep(0.4, 2.0, -mv.z);
      #include <logdepthbuf_vertex>
    }`, `varying vec2 vU; varying float vA, vT; uniform vec3 C, C2; void main(){
      #include <logdepthbuf_fragment>
      vec2 q = vU - 0.5; float d = length(q), n = hn(vU * 4.0 + vT) * 0.6 + hn(vU * 9.0 + vT * 2.0) * 0.4; gl_FragColor = vec4(mix(C2, C, smoothstep(0.2, 0.85, vU.y * 0.5 + n * 0.6)), vA * smoothstep(0.5, 0.08, d + n * 0.16)); ${SON} }`,
  { C: { value: col(o.renk || '#e8dccb', o.k ?? 0.8) }, C2: { value: col(o.alt || '#7c7068', o.k ?? 0.8) } }));
}
// Lambaların çevresinde sisli ışık halesi.
export function hale(lambalar, o = {}) {
  const n = lambalar.length;
  return oylum(dortgen(n, { aP: [rs(n, (i) => [lambalar[i].x, lambalar[i].y, lambalar[i].z]), 3], aC: [rs(n, (i) => new T.Color(lambalar[i].c || '#ffc985').toArray()), 3] }), golgelendirici(`attribute vec3 aP, aC; varying vec2 vU; varying vec3 vC; uniform float R;
    void main(){ vec4 mv = modelViewMatrix * vec4(aP, 1.0); mv.xy += position.xy * R; mv.z += 0.35; gl_Position = projectionMatrix * mv; vU = uv; vC = aC * smoothstep(0.5, 5.0, -mv.z);
      #include <logdepthbuf_vertex>
    }`, `varying vec2 vU; varying vec3 vC; uniform float K; void main(){
      #include <logdepthbuf_fragment>
      float d = length(vU - 0.5) * 2.0, f = max(1.0 - d, 0.0); gl_FragColor = vec4(vC * K * (f * f * f * 0.8 + 0.1 * f * f), 1.0); ${SON} }`, { R: { value: o.r ?? 4 }, K: { value: o.k ?? 0.35 } }, { blending: T.AdditiveBlending }), 3);
}
// Işık huzmesi: iki nokta arasında genişleyen, içinde duman gezinen koni.
export function huzme(a, b, r0, r1, o = {}) {
  const A = new T.Vector3(...a), D = new T.Vector3(...b).sub(A), L = D.length(), g = new T.CylinderGeometry(r0, r1, L, 40, 1, true).translate(0, -L / 2, 0);
  const m = oylum(g, golgelendirici(`varying vec3 vW, vNr, vVd; varying float vT;
    void main(){ vec4 w = modelMatrix * vec4(position, 1.0), mv = viewMatrix * w; vW = w.xyz; vNr = normalize(normalMatrix * normal); vVd = normalize(-mv.xyz); vT = 1.0 - uv.y; gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
    }`, `varying vec3 vW, vNr, vVd; varying float vT; uniform vec3 C; uniform float K; void main(){
      #include <logdepthbuf_fragment>
      float f = pow(abs(dot(normalize(vNr), normalize(vVd))), 2.2), n = hn(vW.xy * 1.1 + uT * vec2(0.12, 0.05)) * 0.6 + hn(vW.zy * 2.6 - uT * 0.09) * 0.4;
      gl_FragColor = vec4(C * K * f * (0.35 + 0.95 * n) * smoothstep(0.0, 0.04, vT) * pow(max(1.0 - vT, 0.0), ${(o.us ?? 0.8).toFixed(2)}), 1.0); ${SON} }`, { C: { value: col(o.renk || '#ffdcae') }, K: { value: o.k ?? 0.2 } }, { blending: T.AdditiveBlending, side: T.DoubleSide }));
  m.position.copy(A); m.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), D.normalize());
  return m;
}
// Daire çizerek uçan kuş sürüsü.
export function kuslar(r, n, merkez, o = {}) {
  const g = new T.InstancedBufferGeometry(); g.instanceCount = n;
  g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0.2, 0, 0, -0.14, 0.5, 0, -0.1, 0, 0, 0.2, -0.5, 0, -0.1, 0, 0, -0.14, 0.05, 0, 0.1, -0.05, 0, 0.1, 0, 0.02, -0.34], 3));
  g.setAttribute('aS', new T.InstancedBufferAttribute(rs(n, () => [r(), r(), r()]), 3));
  return oylum(g, golgelendirici(`attribute vec3 aS; uniform vec3 O; uniform float R, BY, HZ; varying float vI;
    void main(){ float ra = R * (0.75 + aS.x * 0.5), a = uT * HZ / ra + aS.y * (HZ > 8.0 ? 6.28 : 1.7), kn = sin(uT * (9.0 + aS.z * 4.0) + aS.x * 30.0) * smoothstep(-0.3, 0.5, sin(uT * 0.7 + aS.y * 20.0));
      vec3 q = position * BY * (0.8 + aS.z * 0.4); q.y += abs(position.x) * kn * BY * 0.9; float y = a + PI * 0.0; vec3 f = vec3(-sin(a), 0.0, cos(a)), s = vec3(cos(a), 0.0, sin(a));
      vec3 p = O + vec3(cos(a) * ra, (aS.z - 0.5) * R * 0.35 + sin(uT * 0.5 + aS.x * 20.0) * 1.4, sin(a) * ra * 0.8) + s * q.x + f * q.z + vec3(0.0, q.y, 0.0);
      vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; vI = 0.7 + 0.3 * kn;
      #include <logdepthbuf_vertex>
    }`, `varying float vI; uniform vec3 C; void main(){
      #include <logdepthbuf_fragment>
      gl_FragColor = vec4(C * vI, 1.0); ${SON} }`, { O: { value: new T.Vector3(...merkez) }, R: { value: o.r ?? 14 }, BY: { value: o.boy ?? 0.5 }, HZ: { value: o.hiz ?? 5 }, C: { value: col(o.renk || '#2a2628') } }, { side: T.DoubleSide, transparent: false, depthWrite: true }));
}

// ---------- İnsanlar ----------
// Yüzleri seçilmeyen, dönem kıyafetli figürler: gövde, iki bacak, iki kol; renkler köşe renginde, tek malzeme.
let KUMAS = null, GOLGE = null;
const Y = (y) => new T.Matrix4().makeTranslation(0, y, 0);
const mt = (x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
function kaynas(parca) {
  const P = [], N = [], C = [], c = new T.Color();
  for (const [g0, m, renk] of parca) {
    const g = (g0.index ? g0.toNonIndexed() : g0.clone()).applyMatrix4(m); c.set(renk);
    P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) C.push(c.r, c.g, c.b);
    g.dispose();
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3));
  return g;
}
const torna = (p, n = 22) => new T.LatheGeometry(p.map(([x, y]) => new T.Vector2(x, y)), n);
const kure = () => new T.SphereGeometry(1, 18, 14);
const uzuv = (a, b, r0, r1) => { // iki nokta arasında incelen uzuv
  const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), L = d.length();
  return [new T.CylinderGeometry(r1, r0, L, 12, 1), new T.Matrix4().compose(A.add(B).multiplyScalar(0.5), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()), new T.Vector3(1, 1, 1))];
};
const TEN = '#c99f7e', SAC = '#1d130e';
function bas(o, y) {
  const s = o.sacRenk || SAC, p = [
    [new T.CylinderGeometry(0.046, 0.056, 0.13, 12), mt(0, y - 0.13, -0.008), o.ten || TEN],
    [kure(), mt(0, y, 0, 0.08, 0.11, 0.094), o.ten || TEN], [kure(), mt(0, y - 0.062, 0.022, 0.053, 0.05, 0.062), o.ten || TEN],
    [new T.ConeGeometry(0.015, 0.046, 6), mt(0, y - 0.008, 0.096, 1, 1, 1, -0.35), o.ten || TEN],
    [kure(), mt(0, y - 0.056, 0.08, 0.021, 0.0075, 0.01), o.dudak || '#8e5348']
  ];
  for (const s2 of [-1, 1]) {
    p.push([kure(), mt(s2 * 0.032, y + 0.013, 0.081, 0.0125, 0.007, 0.008), '#1a1210'], [new T.BoxGeometry(0.036, 0.0065, 0.008), mt(s2 * 0.034, y + 0.036, 0.085, 1, 1, 1, 0, s2 * 0.3, s2 * -0.12), s], [kure(), mt(s2 * 0.08, y - 0.005, -0.005, 0.013, 0.026, 0.018), o.ten || TEN]);
  }
  if (o.sac === 'kisa') p.push([kure(), mt(0, y + 0.022, -0.02, 0.086, 0.105, 0.096), s]);
  if (o.sac === 'kut') { // 1920'lerin küt, dalgalı saçı
    p.push([kure(), mt(0, y + 0.034, -0.016, 0.097, 0.103, 0.106), s]);
    for (const s2 of [-1, 1]) p.push([kure(), mt(s2 * 0.077, y - 0.018, -0.006, 0.034, 0.083, 0.07), s], [kure(), mt(s2 * 0.082, y - 0.066, 0.004, 0.03, 0.04, 0.056), s]);
    p.push([kure(), mt(0, y - 0.045, -0.062, 0.08, 0.07, 0.052), s]);
  }
  const sy = y + 0.066, sr = o.sapkaRenk || '#2b2622';
  if (o.sapka === 'fotr') p.push([torna([[0.0, 0.004], [0.15, 0.012], [0.158, 0.018], [0.15, 0.022], [0.1, 0.014], [0.097, 0.07], [0.082, 0.112], [0.05, 0.12], [0, 0.104]], 26), mt(0, sy, -0.004, 1, 1, 1.12, -0.06), sr], [new T.CylinderGeometry(0.1005, 0.102, 0.03, 24, 1, true), mt(0, sy + 0.03, -0.004, 1, 1, 1.12, -0.06), '#15110f']);
  if (o.sapka === 'kasket') p.push([torna([[0, 0], [0.105, 0.0], [0.122, 0.03], [0.1, 0.055], [0, 0.066]], 24), mt(0, sy - 0.004, -0.012, 1, 1, 1.12), sr], [new T.CylinderGeometry(0.098, 0.098, 0.012, 20, 1, false, -1.1, 2.2), mt(0, sy + 0.0, 0.034, 1, 1, 1, 0.2), o.siper || '#14100e']);
  if (o.sapka === 'klos') p.push([torna([[0.124, -0.042], [0.128, -0.03], [0.112, -0.012], [0.11, 0.04], [0.09, 0.09], [0.05, 0.112], [0, 0.116]], 26), mt(0, sy, -0.004, 1, 1, 1.1, -0.1), sr], [new T.CylinderGeometry(0.1125, 0.1135, 0.024, 24, 1, true), mt(0, sy, -0.004, 1, 1, 1.1, -0.1), o.kurdele || '#7a2a2a']);
  if (o.sapka === 'bere') p.push([kure(), mt(0.018, sy + 0.022, -0.014, 0.116, 0.042, 0.12, 0, 0, -0.16), sr]);
  if (o.sapka === 'ortu') p.push([kure(), mt(0, y + 0.016, -0.018, 0.104, 0.128, 0.112), sr], [torna([[0.08, 0.05], [0.13, -0.08], [0.2, -0.2], [0.24, -0.3]], 20), mt(0, y - 0.06, -0.022, 1, 1, 0.8), sr]);
  return p;
}
// tip: erkek, kadin, cocuk. o: palto, pantolon, sapka, sapkaRenk, sac, kurkYaka, kambur, boy, elinde
// Bacak ölçüleri (metre): kalça, uyluk, baldır, bilek yüksekliği.
const KALCA = 0.88, UYLUK = 0.41, BALDIR = 0.39, BILEK = 0.08;
const yum = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
// Yürüyüş döngüsünde bir ayağın kalçaya göre yeri: f 0-0,6 yerde (gövde üstünden geçerken yere göre sabit), 0,6-1 havada.
// Dönüş: [ileri, yükseklik, burun eğimi]; a adım boyu.
function adim(f, a) {
  const kalk = (p, z) => [z + 0.11 + BILEK * Math.sin(p) - 0.11 * Math.cos(p), BILEK * Math.cos(p) + 0.11 * Math.sin(p), p]; // topuk kalkarken parmak ucu yerinde kalır
  if (f < 0.6) return f < 0.1 ? [a * (0.5 - 2 * f), BILEK + 0.01 * (1 - f * 10), -0.3 * (1 - f * 10)] : kalk(0.85 * yum((f - 0.36) / 0.24), a * (0.5 - 2 * f));
  const u = (f - 0.6) / 0.4, s = kalk(0.85, -0.7 * a), k = yum(u);
  return [s[0] + (0.5 * a - s[0]) * k, s[1] + (BILEK + 0.01 - s[1]) * u + 0.05 * Math.sin(PI * u), 0.85 - 1.15 * k];
}
export function insan(o = {}) {
  KUMAS ??= yamala(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, side: T.DoubleSide }), '');
  const er = (o.tip || 'erkek') === 'erkek', palto = o.palto || '#2e2a28', pan = o.pantolon || '#1f1c1b', kok = new T.Group(), beden = new T.Group(), f = { g: kok, beden, bac: [], diz: [], ayak: [], kol: [], kadin: !er };
  const ekle = (parca, kime) => { const m = new T.Mesh(kaynas(parca), KUMAS); m.receiveShadow = true; kime.add(m); return m; };
  const gov = o.cift ? [] : er
    ? [[torna([...(o.gomlek ? [[0, 0.84], [0.168, 0.84], [0.172, 0.9]] : [[0, 0.46], [0.218, 0.46], [0.226, 0.48], [0.206, 0.74]]), [0.178, 1.02], [0.196, 1.2], [0.2, 1.33], [0.166, 1.42], [0.078, 1.475], [0, 1.48]]), mt(0, 0, 0, 1.06, 1, 0.72), palto], [new T.TorusGeometry(0.08, 0.027, 8, 18), mt(0, 1.465, 0.004, 1.05, 1.06, 1, PI / 2 - 0.22), o.yaka || palto], ...[[0.88, 0.139], [1.0, 0.128], [1.12, 0.134], [1.24, 0.142], [1.35, 0.137]].map(([y, z]) => [kure(), mt(0.02, y, z, 0.013, 0.013, 0.008), '#0f0d0c']), [new T.TorusGeometry(0.06, 0.018, 6, 14), mt(0, 1.488, 0.024, 1, 1, 1, PI / 2 - 0.3), o.atki || '#cfc4b0']]
    : [[torna([[0, 0.36], [0.226, 0.36], [0.236, 0.39], [0.206, 0.66], [0.186, 0.92], [0.166, 1.05], [0.182, 1.2], [0.18, 1.28], [0.146, 1.36], [0.066, 1.42], [0, 1.42]]), mt(0, 0, 0, 1, 1, 0.76), palto]];
  if (!er && o.kurkYaka) for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2; gov.push([kure(), mt(Math.cos(a) * 0.102, 1.385 + Math.sin(a) * -0.022, Math.sin(a) * 0.088, 0.052, 0.058, 0.05), i % 2 ? o.kurkYaka : '#4a3626']); }
  if (!er && o.kurkYaka) for (let i = 0; i < 20; i++) { const a = (i / 20) * PI * 2; gov.push([kure(), mt(Math.cos(a) * 0.226, 0.4, Math.sin(a) * 0.172, 0.048, 0.052, 0.048), i % 2 ? o.kurkYaka : '#4a3626']); }
  const ust = ekle([...gov, ...bas({ sac: er ? 'kisa' : 'kut', ...o }, er ? 1.62 : 1.555)], beden);
  const buk = (y, z) => { // kambur: sırt belden yukarı doğru kademeli öne bükülür, bacaklar ve etek yerinde kalır
    const a = (o.kambur || 0) * yum((y - 0.92) / 0.4), c = Math.cos(a), s = Math.sin(a);
    if (y <= 1.4) return [0.92 + (y - 0.92) * c - z * s, (y - 0.92) * s + z * c, c, s];
    const b = a * (1 - 0.5 * yum((y - 1.4) / 0.1)), cb = Math.cos(b), sb = Math.sin(b); // baş yarı yarıya doğrulur, yüz öne bakar
    return [0.92 + 0.48 * c + (y - 1.4) * cb - z * sb, 0.48 * s + (y - 1.4) * sb + z * cb, cb, sb];
  };
  if (o.kambur) {
    const P = ust.geometry.attributes.position, N = ust.geometry.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      const [y, z, c, s] = buk(P.getY(i), P.getZ(i)), ny = N.getY(i), nz = N.getZ(i);
      P.setY(i, y); P.setZ(i, z); N.setY(i, ny * c - nz * s); N.setZ(i, ny * s + nz * c);
    }
  }
  for (const s of [-1, 1]) {
    const b = new T.Group(), d = new T.Group(), ay = new T.Group(), k = new T.Group(), ky = er ? 1.375 : 1.315, [oy, oz] = buk(ky, 0), bc = er ? pan : o.corap || '#8d6f5e', kl = er ? [0.08, 0.066, 0.054] : [0.07, 0.05, 0.034];
    b.position.set(s * 0.085, KALCA, 0); d.position.y = -UYLUK; ay.position.y = -BALDIR; b.add(d); d.add(ay); k.position.set(s * (er ? 0.208 : 0.178), oy, oz);
    ekle([[...uzuv([0, 0, 0], [0, -UYLUK, 0], kl[0], kl[1]), bc]], b);
    ekle([[kure(), mt(0, 0, 0, kl[1]), bc], [...uzuv([0, 0, 0], [0, -BALDIR, 0], kl[1], kl[2]), bc]], d);
    ekle(er ? [[kure(), mt(0, -0.045, 0.045, 0.045, 0.036, 0.118), '#14100e'], [kure(), mt(0, 0, 0, kl[2]), bc]] : [[kure(), mt(0, -0.048, 0.036, 0.036, 0.03, 0.1), '#1a1210'], [kure(), mt(0, 0, 0, kl[2]), bc]], ay);
    const kr = o.kolRenk || palto, kn = er ? 1 : 0.86, tut = o.elinde && s === o.elinde.kol && o.elinde.bukuk; // şemsiye tutan kol dirsekten bükülür
    ekle(tut ? [[kure(), mt(0, -0.012, 0, 0.062 * kn, 0.066 * kn, 0.062 * kn), kr], [...uzuv([0, 0, 0], [s * 0.035, -0.28, 0.02], 0.06 * kn, 0.05 * kn), kr], [kure(), mt(s * 0.035, -0.28, 0.02, 0.05 * kn), kr], [...uzuv([s * 0.035, -0.28, 0.02], [s * -0.03, -0.13, 0.22], 0.05 * kn, 0.042 * kn), kr], [kure(), mt(s * -0.035, -0.11, 0.25, 0.034, 0.042, 0.034), o.eldiven || TEN], ...o.elinde.parca] : [[kure(), mt(0, -0.012, 0, 0.062 * kn, 0.066 * kn, 0.062 * kn), kr], [...uzuv([0, 0, 0], [s * 0.028, -0.29, -0.012], 0.06 * kn, 0.05 * kn), kr], [kure(), mt(s * 0.028, -0.29, -0.012, 0.05 * kn), kr], [...uzuv([s * 0.028, -0.29, -0.012], [s * 0.016, -0.53, 0.06], 0.05 * kn, 0.042 * kn), kr], [kure(), mt(s * 0.014, -0.575, 0.075, 0.032, 0.046, 0.034), o.eldiven || TEN], ...(o.elinde && s === o.elinde.kol ? o.elinde.parca : [])], k);
    f.bac.push(b); f.diz.push(d); f.ayak.push(ay); f.kol.push(k); kok.add(b); beden.add(k);
  }
  kok.add(beden); kok.scale.setScalar(o.boy || 1);
  if (o.golge !== false) kok.add(golgeLeke(0.62));
  // Yürüyecek figürde palto eteği öndeki ve arkadaki dize göre açılır (iki biçim hedefi: ön, arka).
  f.hazirla = () => {
    if (ust.morphTargetInfluences) return;
    const P = ust.geometry.attributes.position, dip = er ? 0.46 : 0.36;
    ust.geometry.morphTargetsRelative = true;
    ust.geometry.morphAttributes.position = [1, -1].map((yon) => {
      const D = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { const k = Math.min(1, Math.max(0, (1 - P.getY(i)) / (1 - dip))); D[i * 3 + 2] = yon * Math.pow(k, 0.7) * Math.min(1, Math.max(0, yon * P.getZ(i)) / 0.12) * 0.1; }
      return new T.BufferAttribute(D, 3);
    });
    ust.updateMorphTargets();
  };
  // t anında hiz (m/sn) ile yürüyüş duruşu. Adım boyu hıza göre seçilir; yere basan ayak kaymaz. guc 0-1: durup kalkarken adımı küçültür.
  f.yuru = (t, hiz = 1.1, genlik = 0.42, guc = 1) => {
    const boy = o.boy || 1, a = 0.3 + (0.29 * hiz) / boy, faz = (t * hiz) / (2 * a * boy), A = a * guc, d2 = (A / 0.62) ** 2, w = faz * PI * 2;
    const kal = KALCA - (0.045 + 0.017 * Math.cos(2 * w)) * d2, diz = [];
    for (let i = 0; i < 2; i++) {
      const [z, y0, p0] = adim((((faz + i / 2) % 1) + 1) % 1, A), y = kal - (BILEK + (y0 - BILEK) * guc), D = Math.min(Math.hypot(z, y), UYLUK + BALDIR - 0.0005);
      const on = Math.atan2(z, y) + Math.acos((UYLUK * UYLUK + D * D - BALDIR * BALDIR) / (2 * UYLUK * D)), bk = PI - Math.acos((UYLUK * UYLUK + BALDIR * BALDIR - D * D) / (2 * UYLUK * BALDIR));
      f.bac[i].position.y = kal; f.bac[i].rotation.x = -on; f.diz[i].rotation.x = bk; f.ayak[i].rotation.x = p0 * guc + on - bk;
      diz.push(UYLUK * Math.sin(on));
    }
    const c = Math.cos(w), e = o.elinde;
    for (const i of [0, 1]) f.kol[i].rotation.x = (i ? -1 : 1) * c * genlik * 0.72 * guc * (e && e.kol === (i ? 1 : -1) ? e.salinim ?? 1 : 1); // kol karşı bacakla birlikte; yük taşıyan kol az sallanır
    beden.position.y = kal - KALCA; beden.position.x = Math.sin(w) * 0.012 * guc; beden.rotation.y = -c * 0.05 * guc;
    if (ust.morphTargetInfluences) { ust.morphTargetInfluences[0] = Math.max(0, Math.max(...diz) - 0.045) * 11; ust.morphTargetInfluences[1] = Math.max(0, -Math.min(...diz) - 0.045) * 11; }
  };
  f.dik = () => { // ayakta duruşa döner
    for (const i of [0, 1]) { f.bac[i].position.y = KALCA; f.bac[i].rotation.x = f.diz[i].rotation.x = f.ayak[i].rotation.x = f.kol[i].rotation.x = 0; }
    beden.position.set(0, 0, 0); ust.morphTargetInfluences?.fill(0);
  };
  f.dur = (t, faz = 0) => { beden.rotation.y = Math.sin(t * 0.4 + faz) * 0.04; beden.rotation.z = Math.sin(t * 0.55 + faz) * 0.008; beden.scale.y = 1 + Math.sin(t * 1.5 + faz) * 0.0025; };
  return f;
}
export function golgeLeke(r = 0.6, a = 0.55) {
  if (!GOLGE) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(0.45, 'rgba(0,0,0,.5)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); GOLGE = new T.CanvasTexture(c); }
  const m = new T.Mesh(new T.PlaneGeometry(r * 2, r * 2).rotateX(-PI / 2), new T.MeshBasicMaterial({ map: GOLGE, transparent: true, depthWrite: false, opacity: a, color: '#000' }));
  m.position.y = 0.025; m.renderOrder = 1; return m;
}
// Şemsiye: yürüyen figürün eline (kol: -1 sol, 1 sağ) verilir.
export const semsiye = (kol, renk = '#17151a') => ({ kol, bukuk: true, salinim: 0.06, parca: [[...uzuv([kol * -0.035, -0.2, 0.26], [kol * -0.09, 0.8, 0.12], 0.009, 0.009), '#2a1c12'], [torna([[0, 0.24], [0.1, 0.225], [0.3, 0.16], [0.48, 0.05], [0.56, -0.02]], 16), mt(kol * -0.08, 0.57, 0.13, 1, 1, 1, 0.12), renk]] });
export const canta = (kol, renk = '#4a2f1e') => ({ kol, salinim: 0.45, parca: [[new T.BoxGeometry(0.09, 0.26, 0.38), mt(0, -0.74, 0.07), renk], [new T.TorusGeometry(0.05, 0.009, 6, 12), mt(0, -0.61, 0.07, 1, 1, 1, 0, PI / 2), '#1a110c']] });
// Romandaki kemancı (s. 73): beyaz tuvalet, çıplak kollar, omzunda keman; sağ kol yayla birlikte gidip gelir.
export function kemanci() {
  const beyaz = '#f4ecdf', ten = '#e0b896', f = { g: new T.Group() }, beden = new T.Group();
  KUMAS ??= yamala(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, side: T.DoubleSide }), '');
  const ekle = (p, k) => { const m = new T.Mesh(kaynas(p), KUMAS); m.castShadow = true; m.receiveShadow = true; k.add(m); return m; };
  const sekil = new T.Shape(); // keman gövdesi
  sekil.moveTo(0, -0.18); sekil.bezierCurveTo(0.12, -0.18, 0.12, -0.05, 0.058, -0.02); sekil.bezierCurveTo(0.05, 0.02, 0.1, 0.04, 0.09, 0.1); sekil.bezierCurveTo(0.08, 0.17, 0.04, 0.175, 0, 0.175);
  sekil.bezierCurveTo(-0.04, 0.175, -0.08, 0.17, -0.09, 0.1); sekil.bezierCurveTo(-0.1, 0.04, -0.05, 0.02, -0.058, -0.02); sekil.bezierCurveTo(-0.12, -0.05, -0.12, -0.18, 0, -0.18);
  const govde = new T.ExtrudeGeometry(sekil, { depth: 0.036, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 10 }), yon = new T.Vector3(0.62, 0.02, 0.78).normalize();
  const K = new T.Matrix4().makeBasis(new T.Vector3(0.7, 0.35, -0.565).normalize(), yon, new T.Vector3().crossVectors(new T.Vector3(0.7, 0.35, -0.565).normalize(), yon)).setPosition(0.2, 1.425, 0.24);
  ekle([
    [torna([[0, 0.01], [0.36, 0.012], [0.34, 0.06], [0.25, 0.32], [0.19, 0.62], [0.168, 0.84], [0.17, 0.94], [0.128, 1.05], [0.142, 1.16], [0.148, 1.24], [0.132, 1.272]], 34), mt(0, 0, 0, 1, 1, 0.8), beyaz],
    ...Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * PI * 2; return [...uzuv([Math.cos(a) * 0.165, 0.9, Math.sin(a) * 0.13], [Math.cos(a) * 0.35, 0.03, Math.sin(a) * 0.28], 0.012, 0.03), '#ddd2c2']; }), // etek kıvrımları
    [torna([[0.13, 1.25], [0.152, 1.29], [0.146, 1.34], [0.06, 1.405], [0, 1.405]], 26), mt(0, 0, 0, 1.05, 1, 0.74), ten],
    [new T.TorusGeometry(0.16, 0.014, 6, 20), mt(0, 0.945, 0, 1, 0.8, 1, PI / 2), '#c8b48e'],
    ...bas({ sac: 'kut', ten, dudak: '#a02e2a' }, 1.545),
    [kure(), mt(0.17, 1.315, 0, 0.046), ten], [...uzuv([0.17, 1.315, 0], [0.27, 1.13, 0.2], 0.042, 0.034), ten], [kure(), mt(0.27, 1.13, 0.2, 0.035), ten], [...uzuv([0.27, 1.13, 0.2], [0.36, 1.4, 0.45], 0.034, 0.025), ten], [kure(), mt(0.365, 1.43, 0.46, 0.028, 0.042, 0.03), ten],
    [govde, K, '#8a3f16'], [new T.BoxGeometry(0.03, 0.27, 0.02), K.clone().multiply(mt(0, 0.29, 0.05)), '#1c120c'], [new T.BoxGeometry(0.02, 0.06, 0.05), K.clone().multiply(mt(0, 0.44, 0.03)), '#6a2f12'], [new T.BoxGeometry(0.004, 0.5, 0.004), K.clone().multiply(mt(0, 0.12, 0.072)), '#efe4c8']
  ], beden);
  const kol = new T.Group(); kol.position.set(-0.17, 1.315, 0);
  ekle([[kure(), mt(0, 0, 0, 0.046), ten], [...uzuv([0, 0, 0], [-0.17, -0.12, 0.17], 0.042, 0.034), ten], [kure(), mt(-0.17, -0.12, 0.17, 0.035), ten]], kol);
  const on = new T.Group(); on.position.set(-0.17, -0.12, 0.17);
  ekle([[...uzuv([0, 0, 0], [0.17, 0.17, 0.15], 0.034, 0.025), ten], [kure(), mt(0.185, 0.185, 0.16, 0.03, 0.036, 0.03), ten], [...uzuv([0.15, 0.175, 0.17], [0.66, 0.42, 0.06], 0.005, 0.004), '#5a3018'], [...uzuv([0.15, 0.158, 0.18], [0.66, 0.408, 0.068], 0.003, 0.003), '#efe6d0']], on);
  kol.add(on); beden.add(kol); f.g.add(beden, golgeLeke(0.6, 0.6));
  f.cal = (t) => { const y = Math.sin(t * 1.9) + 0.35 * Math.sin(t * 0.83); on.rotation.set(0, y * 0.16, y * 0.05); kol.rotation.set(y * 0.05, y * 0.13, 0); beden.rotation.set(Math.sin(t * 0.63) * 0.03, 0.28 + Math.sin(t * 0.47) * 0.2, Math.sin(t * 0.95) * 0.035); beden.position.x = Math.sin(t * 0.47) * 0.05; };
  return f;
}
// Oturan dinleyici: bacaklar öne bükülü, kollar masada.
export function oturan(o = {}) {
  const f = insan({ ...o, golge: false });
  for (const i of [0, 1]) { f.bac[i].position.y = 0.52; f.bac[i].rotation.x = -PI / 2 + 0.05; f.diz[i].rotation.x = PI / 2 - 0.05; }
  f.beden.scale.y = 0.985; f.beden.position.y = -0.4;
  for (const k of f.kol) k.rotation.x = -0.75;
  const dur = f.dur; f.dur = (t, z) => { dur(t, z); f.beden.position.y = -0.4; };
  return f;
}
