import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { GIFT_CONTENT } from './content.js';
import {
  HERO_LOVE_PHRASE,
  LANGUAGES_143,
  PEARL_HIGHLIGHT_PHRASES,
  PETAL_WHISPERS,
} from './languages143.js';
import { soundEngine, triggerHaptic } from './audio.js';
import { exportRoseKeepsake } from './keepsake.js';

const ICONS = {
  soundOn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.8a9 9 0 0 1 0 12.4"/></svg>`,
  soundOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M22 9l-6 6"/><path d="M16 9l6 6"/></svg>`,
  download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/></svg>`,
};

const canvas = document.getElementById('rose-canvas');
const giftGate = document.getElementById('gift-gate');
const soundBtn = document.getElementById('sound-toggle');
const introEl = document.getElementById('rose-intro');
const captionEl = document.getElementById('rose-caption');
const zoomToggleBtn = document.getElementById('zoom-toggle-btn');
const pauseToggleBtn = document.getElementById('pause-toggle-btn');
const openLetterBtn = document.getElementById('open-letter-btn');
const letterModal = document.getElementById('letter-modal');
const closeLetterBtn = document.getElementById('close-letter-btn');
const saveRoseBtn = document.getElementById('save-rose-btn');
const toastEl = document.getElementById('toast');

let isGateOpen = true;
let gateDismissed = false;

function renderSoundButton() {
  const muted = soundEngine.isMuted;
  const label = muted ? 'كتم' : 'الصوت';
  soundBtn.innerHTML = `${muted ? ICONS.soundOff : ICONS.soundOn}<span>${label}</span>`;
  soundBtn.setAttribute('aria-label', muted ? 'تشغيل الأغنية' : 'كتم الصوت');
  soundBtn.setAttribute('aria-pressed', String(!muted));
}
soundEngine.onStateChange = renderSoundButton;
renderSoundButton();

function openGiftWithMusic() {
  soundEngine.startMusic();
  if (gateDismissed) return;
  gateDismissed = true;
  triggerHaptic(18);
  isGateOpen = true;
  if (giftGate && !giftGate.hidden) {
    giftGate.classList.add('is-leaving');
    window.setTimeout(() => {
      giftGate.hidden = true;
      giftGate.classList.remove('is-leaving');
    }, 650);
  }
}

if (giftGate) {
  giftGate.addEventListener('click', openGiftWithMusic);
  giftGate.addEventListener('touchend', openGiftWithMusic, { passive: true });
}

// نحاول تشغيل الأغنية تلقائياً فور الفتح؛ ولو المتصفح منع الصوت بدون لمسة نظهر بوابة «افتحي هديتك» فوراً
soundEngine.tryAutoplay().then((started) => {
  if (!started && soundEngine.trackReady && giftGate) {
    isGateOpen = false;
    gateDismissed = false;
    giftGate.hidden = false;
  }
});

soundBtn.addEventListener('click', () => {
  soundEngine.toggleMute();
  renderSoundButton();
});

// ضمان تشغيل الأغنية مع أي لمسة أو ضغطة على الموبايل لو المتصفح احتاج Gesture إضافي
const ensureMusicOnGesture = (e) => {
  if (e.target && e.target.closest && e.target.closest('#sound-toggle')) return;
  if (!soundEngine.isMuted && !soundEngine.trackStarted) {
    soundEngine.startMusic();
  }
};
window.addEventListener('pointerdown', ensureMusicOnGesture, { capture: true, passive: true });
window.addEventListener('touchend', ensureMusicOnGesture, { capture: true, passive: true });
window.addEventListener('click', ensureMusicOnGesture, { capture: true });

// محتوى نافذة الرسالة الشعرية لـ حنه
document.getElementById('rose-letter-title').textContent = GIFT_CONTENT.finalLetter.heading;
const letterBodyEl = document.getElementById('rose-letter-body');
GIFT_CONTENT.finalLetter.verses.forEach((line) => {
  const p = document.createElement('p');
  p.textContent = line;
  letterBodyEl.appendChild(p);
});
document.getElementById('rose-letter-sig').textContent = GIFT_CONTENT.finalLetter.signature;
saveRoseBtn.innerHTML = `${ICONS.download}<span>احفظي كارت الوردة</span>`;

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('is-visible');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('is-visible'), 2500);
}

// ==========================================================
// ١) لوحة ألوان البيبي بلو الفاخرة (HDR مُعايرة لـ ACESFilmic + UnrealBloom)
// ==========================================================
const THEME = {
  voidBase: new THREE.Color('#020917'),
  petalDeep: new THREE.Color('#0b2d61'),
  petalMid: new THREE.Color('#3ca8ff'),
  petalBright: new THREE.Color('#8fd5ff'),
  rimColor: new THREE.Color('#a6deff'),
  focalGlow: new THREE.Color('#fff9ec'),
  heroGold: new THREE.Color('#ffefc2'),
  stemColor: new THREE.Color('#7df2c8'),
  nebulaA: new THREE.Color('#091e42'),
  nebulaB: new THREE.Color('#194c8a'),
  dustA: new THREE.Color('#7ecaff'),
  dustB: new THREE.Color('#f7e4b5'),
};

// ==========================================================
// ٢) نسيج الـ 143 لغة فائق الحدة (76 سطر، بدون shadowBlur)
//    + نسيج خاص للبتلة الملكية «بحبك ي حنه»
// ==========================================================
function createDenseLanguageTexture(maxAnisotropy) {
  const size = 2048;
  const cvs = document.createElement('canvas');
  cvs.width = size;
  cvs.height = size;
  const c = cvs.getContext('2d');

  // R = regular crisp text, G = pearl highlight, B = diamond micro-glints
  c.fillStyle = '#000000';
  c.fillRect(0, 0, size, size);

  const pearlSet = new Set(PEARL_HIGHLIGHT_PHRASES);
  const rows = 76;
  const rowH = size / rows;
  let cursor = 0;

  c.textBaseline = 'middle';

  for (let r = 0; r < rows; r += 1) {
    const y = (r + 0.52) * rowH;
    let x = -((r * 97) % 140);

    while (x < size + 60) {
      let phrase;
      if ((cursor + r * 3) % 67 === 0) {
        phrase = HERO_LOVE_PHRASE;
      } else if ((cursor + r) % 9 === 0) {
        phrase = PEARL_HIGHLIGHT_PHRASES[(cursor + r) % PEARL_HIGHLIGHT_PHRASES.length];
      } else {
        phrase = LANGUAGES_143[1 + (cursor % (LANGUAGES_143.length - 1))];
      }
      cursor += 1;

      const isPearl = pearlSet.has(phrase) || phrase === HERO_LOVE_PHRASE;
      const isArabic = /[\u0600-\u06FF]/.test(phrase);
      const fontSize = isPearl ? 21 : 16 + (cursor % 4);
      const fontFace = isArabic
        ? `"Amiri", Georgia, serif`
        : `"Cormorant Garamond", Georgia, "Times New Roman", serif`;

      c.font = `${isPearl ? '700' : '500'} ${fontSize}px ${fontFace}`;

      if (isPearl) {
        c.fillStyle = 'rgb(255, 255, 0)';
      } else {
        const lum = 155 + ((cursor * 37) % 85);
        c.fillStyle = `rgb(${lum}, 0, 0)`;
      }

      c.fillText(phrase, x, y);
      const w = c.measureText(phrase).width;
      x += w + 15;

      if (cursor % 6 === 0) {
        c.fillStyle = 'rgb(220, 210, 255)';
        c.beginPath();
        c.arc(x - 7.5, y, 1.8, 0, Math.PI * 2);
        c.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(cvs);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(16, maxAnisotropy || 4);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createHeroCrownTexture(maxAnisotropy) {
  const size = 1024;
  const cvs = document.createElement('canvas');
  cvs.width = size;
  cvs.height = size;
  const c = cvs.getContext('2d');

  c.fillStyle = '#000000';
  c.fillRect(0, 0, size, size);

  const pearlSet = new Set(PEARL_HIGHLIGHT_PHRASES);
  const rows = 38;
  const rowH = size / rows;
  let cursor = 11;
  c.textBaseline = 'middle';

  for (let r = 0; r < rows; r += 1) {
    const y = (r + 0.52) * rowH;
    let x = -((r * 73) % 90);
    while (x < size + 40) {
      const phrase = LANGUAGES_143[1 + (cursor % (LANGUAGES_143.length - 1))];
      cursor += 1;
      const isPearl = pearlSet.has(phrase);
      const isArabic = /[\u0600-\u06FF]/.test(phrase);
      const fontSize = isPearl ? 20 : 16 + (cursor % 3);
      const fontFace = isArabic
        ? `"Amiri", Georgia, serif`
        : `"Cormorant Garamond", Georgia, serif`;
      c.font = `${isPearl ? '700' : '500'} ${fontSize}px ${fontFace}`;
      c.fillStyle = isPearl ? 'rgb(235, 220, 0)' : 'rgb(185, 0, 0)';
      c.fillText(phrase, x, y);
      x += c.measureText(phrase).width + 14;
    }
  }

  // جيب مخملي ناعم على الوجه الأمامي المنحني المكشوف من البتلة الملكية
  const cx = size * 0.5;
  const cy = size * 0.095;
  c.save();
  c.translate(cx, cy);
  c.scale(1.0, 0.48);
  const pocket = c.createRadialGradient(0, 0, 50, 0, 0, 360);
  pocket.addColorStop(0, 'rgba(0, 0, 0, 0.99)');
  pocket.addColorStop(0.72, 'rgba(0, 0, 0, 0.92)');
  pocket.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = pocket;
  c.fillRect(-400, -180, 800, 360);

  // كتابة «بحبك ي حنه» في القناة الزرقاء فقط (B=255) لحدة فائقة بدون وهج أبيض زائد
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = 'rgb(0, 0, 255)';
  c.font = '700 88px "Amiri", Georgia, serif';
  c.fillText(HERO_LOVE_PHRASE, 0, -24);

  c.font = '600 38px "Cormorant Garamond", Georgia, serif';
  c.fillStyle = 'rgb(0, 0, 235)';
  c.fillText('✦   2027   ✦', 0, 62);
  c.restore();

  const tex = new THREE.CanvasTexture(cvs);
  tex.anisotropy = Math.min(16, maxAnisotropy || 4);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// ==========================================================
// ٣) هندسة البتلة الدائرية بنقرة قلب ناعمة + UVs منحنية بدون ضغط
// ==========================================================
function buildRosePetalGeometry(whorlIdx, width, height, cupDepth, curlOut, ruffleAmp, seed) {
  const segU = 22;
  const segV = 20;
  const positions = [];
  const uvs = [];
  const textUvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv += 1) {
    const v = iv / segV;
    const baseTaper = Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.8)), 0.56);
    const topRound = 1.0 - 0.16 * Math.pow(Math.max(0, (v - 0.72) / 0.28), 2.2);
    const profileW = baseTaper * topRound;

    for (let iu = 0; iu <= segU; iu += 1) {
      const u = iu / segU;
      const uCentered = u * 2 - 1;
      const x = uCentered * width * 0.5 * profileW;

      const heartDip =
        (whorlIdx <= 1 ? 0.1 : 0.035) * Math.exp(-uCentered * uCentered * 14.0) * Math.pow(v, 2.6);
      const topArch = (1.0 - uCentered * uCentered * 0.24 - heartDip) * height;
      const cup =
        (1.0 - uCentered * uCentered) * cupDepth * Math.sin(Math.PI * Math.pow(v, 0.75));
      const lipCurl = Math.pow(Math.max(0, v - 0.52) / 0.48, 2.25) * curlOut;
      const twist = uCentered * 0.042 * Math.sin(Math.PI * v);
      const ruffle = Math.sin(uCentered * Math.PI * 2.5 + seed) * ruffleAmp * Math.pow(v, 2.4);

      const y = v * topArch - Math.max(0, lipCurl) * 0.22;
      const z = cup - lipCurl + twist + ruffle;

      positions.push(x, y, z);
      uvs.push(u, v);

      const textU = 0.5 + x / Math.max(0.001, width);
      const textV = v + (1.0 - uCentered * uCentered) * 0.13 * Math.sin(Math.PI * v);
      textUvs.push(textU, textV);
    }
  }

  const row = segU + 1;
  for (let iv = 0; iv < segV; iv += 1) {
    for (let iu = 0; iu < segU; iu += 1) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aTextUv', new THREE.Float32BufferAttribute(textUvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildTaperedStemGeometry(curve, tubularSegs = 36, radialSegs = 10) {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= tubularSegs; i += 1) {
    const t = i / tubularSegs;
    const pt = curve.getPointAt(t);
    const r = 0.052 * (1 - 0.72 * t);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegs; j += 1) {
      const v = (j / radialSegs) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      const vx = pt.x + r * (cos * N.x + sin * B.x);
      const vy = pt.y + r * (cos * N.y + sin * B.y);
      const vz = pt.z + r * (cos * N.z + sin * B.z);
      positions.push(vx, vy, vz);
      uvs.push(j / radialSegs, t);
    }
  }

  const row = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i += 1) {
    for (let j = 0; j < radialSegs; j += 1) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + j + 1;
      const d = i * row + j + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function sample2027Constellation(count) {
  const strokes = [
    [[-1.85, 0.32], [-1.62, 0.50], [-1.34, 0.44], [-1.32, 0.22], [-1.62, -0.02], [-1.86, -0.28], [-1.28, -0.28]],
    [[-0.86, 0.48], [-0.56, 0.42], [-0.46, 0.08], [-0.58, -0.24], [-0.88, -0.28], [-1.06, 0.08], [-0.86, 0.48]],
    [[0.02, 0.32], [0.25, 0.50], [0.53, 0.44], [0.55, 0.22], [0.25, -0.02], [0.01, -0.28], [0.59, -0.28]],
    [[0.98, 0.48], [1.62, 0.48], [1.34, 0.08], [1.14, -0.28]],
  ];

  const out = new Float32Array(count * 3);
  const segs = [];
  let totalLen = 0;

  strokes.forEach((poly) => {
    for (let i = 0; i < poly.length - 1; i += 1) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[i + 1];
      const len = Math.hypot(x2 - x1, y2 - y1);
      segs.push({ x1, y1, x2, y2, len });
      totalLen += len;
    }
  });

  for (let i = 0; i < count; i += 1) {
    let target = (i / count) * totalLen;
    let chosen = segs[segs.length - 1];
    for (const s of segs) {
      if (target <= s.len) {
        chosen = s;
        break;
      }
      target -= s.len;
    }
    const f = chosen.len > 0 ? Math.max(0, Math.min(1, target / chosen.len)) : 0;
    const x = chosen.x1 + (chosen.x2 - chosen.x1) * f + (Math.random() - 0.5) * 0.045;
    const y = chosen.y1 + (chosen.y2 - chosen.y1) * f + 2.35 + (Math.random() - 0.5) * 0.045;
    const z = -1.6 + (Math.random() - 0.5) * 0.22;
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
  return out;
}

// ==========================================================
// ٤) تشغيل المشهد بعد تحميل خطوط Amiri & Cormorant Garamond
// ==========================================================
async function initRoseScene() {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, 1, 0.05, 80);

  const w0 = window.innerWidth;
  const h0 = window.innerHeight;
  const dpr0 = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(dpr0);
  renderer.setSize(w0, h0, false);

  const hdrTarget = new THREE.WebGLRenderTarget(Math.floor(w0 * dpr0), Math.floor(h0 * dpr0), {
    type: THREE.HalfFloatType,
    samples: 0,
  });
  const composer = new EffectComposer(renderer, hdrTarget);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.floor(w0 * 0.5), Math.floor(h0 * 0.5)),
    0.44,
    0.42,
    0.86,
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  // ١) خلفية سديم كوني بيبي بلو (Volumetric FBM Nebula Backdrop)
  const nebulaUniforms = {
    uTime: { value: 0 },
    uVoid: { value: THEME.voidBase.clone() },
    uNebulaA: { value: THEME.nebulaA.clone() },
    uNebulaB: { value: THEME.nebulaB.clone() },
  };

  const nebulaMat = new THREE.ShaderMaterial({
    uniforms: nebulaUniforms,
    depthWrite: false,
    depthTest: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.9999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uVoid;
      uniform vec3 uNebulaA;
      uniform vec3 uNebulaB;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 3; i++) {
          v += a * noise(p);
          p = p * 2.05 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 p = vUv - 0.5;
        float ang = -0.56;
        vec2 rp = vec2(p.x * cos(ang) - p.y * sin(ang), p.x * sin(ang) + p.y * cos(ang));
        float band = exp(-rp.y * rp.y * 8.5);
        float n = fbm(rp * 3.4 + vec2(uTime * 0.03, -uTime * 0.02));
        float vignette = smoothstep(0.92, 0.12, length(p));
        vec3 col = mix(uVoid, uNebulaA, band * n * 0.95);
        col += uNebulaB * pow(n, 2.2) * band * 0.65 * vignette;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const nebulaQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), nebulaMat);
  nebulaQuad.renderOrder = -10;
  nebulaQuad.frustumCulled = false;
  scene.add(nebulaQuad);

  // ٢) نسيج اللغات والبتلة الملكية
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const mainLangTex = createDenseLanguageTexture(maxAniso);
  const heroLangTex = createHeroCrownTexture(maxAniso);

  const roseGroup = new THREE.Group();
  scene.add(roseGroup);

  const sharedUniforms = {
    uVoidBase: { value: THEME.voidBase.clone() },
    uDeep: { value: THEME.petalDeep.clone() },
    uMid: { value: THEME.petalMid.clone() },
    uBright: { value: THEME.petalBright.clone() },
    uRim: { value: THEME.rimColor.clone() },
    uFocal: { value: THEME.focalGlow.clone() },
    uHeroGold: { value: THEME.heroGold.clone() },
    uTime: { value: 0 },
    uReveal: { value: 0 },
    uHeroFocus: { value: 0 },
    uRippleOrigin: { value: new THREE.Vector3(0, 0.3, 0.7) },
    uRippleTime: { value: 99 },
  };

  function createPetalShaderMaterial(tex, uvOffset, uvScale, layerRatio, isHero) {
    return new THREE.ShaderMaterial({
      uniforms: {
        tLang: { value: tex },
        uVoidBase: sharedUniforms.uVoidBase,
        uDeep: sharedUniforms.uDeep,
        uMid: sharedUniforms.uMid,
        uBright: sharedUniforms.uBright,
        uRim: sharedUniforms.uRim,
        uFocal: sharedUniforms.uFocal,
        uHeroGold: sharedUniforms.uHeroGold,
        uTime: sharedUniforms.uTime,
        uReveal: sharedUniforms.uReveal,
        uHeroFocus: sharedUniforms.uHeroFocus,
        uRippleOrigin: sharedUniforms.uRippleOrigin,
        uRippleTime: sharedUniforms.uRippleTime,
        uUvOffset: { value: uvOffset },
        uUvScale: { value: uvScale },
        uLayerRatio: { value: layerRatio },
        uIsHero: { value: isHero ? 1.0 : 0.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec2 aTextUv;
        uniform float uTime;
        uniform float uLayerRatio;
        uniform vec3 uRippleOrigin;
        uniform float uRippleTime;
        varying vec2 vUv;
        varying vec2 vTextUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        varying vec3 vRosePos;

        void main() {
          vUv = uv;
          vTextUv = aTextUv;
          vec3 pos = position;
          float breath = sin(uTime * 0.85 + uLayerRatio * 4.5 + uv.x * 3.0) * 0.012 * uv.y * uLayerRatio;
          pos.z += breath;

          vec4 worldPos = modelMatrix * vec4(pos, 1.0);
          vRosePos = worldPos.xyz;
          float rDist = distance(worldPos.xyz, uRippleOrigin);
          float rWave = exp(-pow((rDist - uRippleTime * 1.65) * 5.8, 2.0)) * exp(-uRippleTime * 1.45);
          pos.z += rWave * 0.045 * uv.y;

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tLang;
        uniform vec3 uVoidBase;
        uniform vec3 uDeep;
        uniform vec3 uMid;
        uniform vec3 uBright;
        uniform vec3 uRim;
        uniform vec3 uFocal;
        uniform vec3 uHeroGold;
        uniform float uTime;
        uniform float uReveal;
        uniform float uHeroFocus;
        uniform vec3 uRippleOrigin;
        uniform float uRippleTime;
        uniform vec2 uUvOffset;
        uniform vec2 uUvScale;
        uniform float uLayerRatio;
        uniform float uIsHero;

        varying vec2 vUv;
        varying vec2 vTextUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        varying vec3 vRosePos;

        void main() {
          float xDist = abs(vUv.x - 0.5) * 2.0;
          float roundCorner = length(vec2(max(0.0, xDist - 0.48) / 0.52, max(0.0, vUv.y - 0.60) / 0.40));
          float topMask = smoothstep(1.01, 0.92, roundCorner);
          float baseMask = smoothstep(0.0, 0.10, vUv.y);
          float petalMask = topMask * baseMask;
          if (petalMask < 0.02) discard;

          vec2 faceTextUv = vec2(gl_FrontFacing ? (1.0 - vTextUv.x) : vTextUv.x, vTextUv.y);
          vec2 sampleUv = (uIsHero > 0.5) ? faceTextUv : (faceTextUv * uUvScale + uUvOffset);
          vec3 tex = texture2D(tLang, sampleUv).rgb;

          float rootAO = smoothstep(0.05, 0.78, vUv.y);
          vec3 velvetBody = mix(uVoidBase, uDeep, rootAO * (0.28 + 0.34 * uLayerRatio)) * 0.17;

          float edgeBand = smoothstep(0.90, 0.968, roundCorner) * topMask * smoothstep(0.18, 0.54, vUv.y);
          vec3 n = gl_FrontFacing ? vNormalView : -vNormalView;
          float fresnel = pow(1.0 - abs(dot(n, vViewDir)), 4.2) * 0.22;

          vec3 baseGlyph = mix(uMid * 0.96, uBright * 1.22, smoothstep(0.15, 0.92, vUv.y));
          vec3 glyphCol = mix(baseGlyph, uFocal * 1.48, tex.g);

          float focusAtten = (uIsHero > 0.5) ? 1.0 : mix(1.0, 0.48, uHeroFocus);
          vec3 finalCol = velvetBody + glyphCol * tex.r * (0.68 + 0.46 * rootAO) * focusAtten;

          if (uIsHero > 0.5) {
            float beat = 0.94 + 0.10 * sin(uTime * 4.8) * pow(0.5 + 0.5 * sin(uTime * 2.4), 2.0);
            finalCol += uHeroGold * tex.b * (1.12 + 0.24 * uHeroFocus) * beat;
          } else {
            float glint = pow(0.5 + 0.5 * sin(uTime * 2.2 + vUv.x * 31.0 + uLayerRatio * 19.0), 8.0);
            finalCol += uRim * tex.b * glint * 1.55;
          }

          float rimStrength = (uIsHero > 0.5) ? 0.52 : 0.92;
          finalCol += uRim * (edgeBand * rimStrength + fresnel) * mix(1.0, 0.72, uHeroFocus * (1.0 - uIsHero));
          float rDist = distance(vRosePos, uRippleOrigin);
          float rRing = exp(-pow((rDist - uRippleTime * 1.65) * 5.8, 2.0)) * exp(-uRippleTime * 1.45);
          finalCol += mix(uBright, uHeroGold, 0.55) * rRing * (0.35 + tex.r * 1.85);

          float alpha = clamp(petalMask * mix(0.94, 1.0, tex.r) * uReveal, 0.0, 1.0);
          gl_FragColor = vec4(finalCol, alpha);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: true,
    });
  }

  // ٣) بناء 6 حلقات متدرجة غير متداخلة (50 بتلة)
  const WHORLS = [
    { n: 3, r: 0.045, y: 0.18, w: 0.38, h: 0.56, cup: 0.18, t0: 0.05, t1: 0.14, curl: -0.04, roll: 0.16 },
    { n: 5, r: 0.118, y: 0.14, w: 0.56, h: 0.66, cup: 0.22, t0: 0.11, t1: 0.31, curl: 0.12, roll: 0.15 },
    { n: 7, r: 0.22, y: 0.08, w: 0.75, h: 0.78, cup: 0.24, t0: 0.17, t1: 0.52, curl: 0.23, roll: 0.13 },
    { n: 9, r: 0.35, y: 0.01, w: 0.96, h: 0.92, cup: 0.23, t0: 0.24, t1: 0.75, curl: 0.35, roll: 0.11 },
    { n: 12, r: 0.50, y: -0.07, w: 1.15, h: 1.04, cup: 0.2, t0: 0.31, t1: 1.0, curl: 0.47, roll: 0.09 },
    { n: 14, r: 0.66, y: -0.16, w: 1.32, h: 1.14, cup: 0.16, t0: 0.39, t1: 1.24, curl: 0.58, roll: 0.07 },
  ];

  const animatedPetals = [];
  const raycastMeshes = [];
  let petalCounter = 0;

  WHORLS.forEach((whorl, k) => {
    const ratio = k / (WHORLS.length - 1);
    for (let j = 0; j < whorl.n; j += 1) {
      const isHeroOuter = k === 5 && j === 0;
      const isHeroInner = k === 2 && j === 0;
      const isHero = isHeroOuter || isHeroInner;
      const phi = isHeroOuter
        ? 0
        : isHeroInner
          ? 0.28
          : (j / whorl.n) * Math.PI * 2 + (k === 5 ? 0 : k * 0.618034 * Math.PI);
      const rShingle =
        whorl.r + (isHeroOuter ? 0.11 : k <= 2 ? (j / whorl.n) * 0.024 : (j % 2) * 0.026);

      const geo = buildRosePetalGeometry(
        k,
        whorl.w,
        whorl.h,
        whorl.cup,
        whorl.curl,
        0.012 + ratio * 0.028,
        petalCounter * 1.37,
      );

      const uvOffset = new THREE.Vector2((petalCounter * 0.17) % 1, (petalCounter * 0.23) % 1);
      const uvScale = new THREE.Vector2(0.54 + k * 0.055, 0.46 + k * 0.045);

      const mat = createPetalShaderMaterial(
        isHero ? heroLangTex : mainLangTex,
        uvOffset,
        uvScale,
        ratio,
        isHero,
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData = {
        isHero,
        whisper: PETAL_WHISPERS[petalCounter % PETAL_WHISPERS.length],
      };

      const pivot = new THREE.Group();
      pivot.rotation.y = phi;

      mesh.position.set(0, isHeroOuter ? whorl.y + 0.06 : whorl.y, rShingle);
      mesh.rotation.x = whorl.t0;
      mesh.rotation.z = isHeroOuter ? 0 : whorl.roll;

      pivot.add(mesh);
      roseGroup.add(pivot);

      animatedPetals.push({ mesh, whorlIdx: k, t0: whorl.t0, t1: whorl.t1 });
      raycastMeshes.push(mesh);
      petalCounter += 1;
    }
  });

  // ٤) الساق المتدرج + 5 سبلات + ورقتين منسوجتين بالنص المضيء
  const stemUniforms = {
    tLang: { value: mainLangTex },
    uStemCol: { value: THEME.stemColor.clone() },
    uReveal: sharedUniforms.uReveal,
  };
  const stemShaderMat = new THREE.ShaderMaterial({
    uniforms: stemUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tLang;
      uniform vec3 uStemCol;
      uniform float uReveal;
      varying vec2 vUv;
      void main() {
        float txt = texture2D(tLang, vUv * vec2(1.2, 0.55)).r;
        vec3 col = uStemCol * (0.42 + txt * 1.15);
        float tipFade = smoothstep(1.0, 0.88, vUv.y);
        gl_FragColor = vec4(col, (0.78 + txt * 0.22) * tipFade * uReveal);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
  });

  const stemGroup = new THREE.Group();
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.14, 0),
    new THREE.Vector3(0.09, -0.82, 0.06),
    new THREE.Vector3(-0.06, -1.62, -0.05),
    new THREE.Vector3(-0.18, -2.42, 0.02),
  ]);
  stemGroup.add(new THREE.Mesh(buildTaperedStemGeometry(stemCurve), stemShaderMat));

  const sepalGeo = buildRosePetalGeometry(0, 0.24, 0.52, 0.06, 0.14, 0.01, 2.0);
  for (let s = 0; s < 5; s += 1) {
    const spPivot = new THREE.Group();
    spPivot.rotation.y = (Math.PI * 2 * s) / 5 + 0.3;
    const spMesh = new THREE.Mesh(sepalGeo, stemShaderMat);
    spMesh.position.set(0, -0.22, 0.14);
    spMesh.rotation.x = 1.46;
    spPivot.add(spMesh);
    stemGroup.add(spPivot);
  }

  const leafGeo = buildRosePetalGeometry(1, 0.44, 0.92, 0.12, 0.22, 0.02, 5.1);
  const leaf1 = new THREE.Mesh(leafGeo, stemShaderMat);
  leaf1.position.set(0.06, -0.96, 0.05);
  leaf1.rotation.set(0.92, 0.48, -0.96);
  stemGroup.add(leaf1);

  const leaf2 = new THREE.Mesh(leafGeo, stemShaderMat);
  leaf2.position.set(-0.04, -1.42, -0.02);
  leaf2.rotation.set(0.85, -2.55, 0.88);
  leaf2.scale.setScalar(0.82);
  stemGroup.add(leaf2);

  roseGroup.add(stemGroup);

  // ٥) الغبار الكوني + كوكبة نجوم «2027» (100% GPU Vertex Shader)
  const DUST_COUNT = 1650;
  const CONSTELLATION_COUNT = 260;
  const dustStart = new Float32Array(DUST_COUNT * 3);
  const dustOrbit = new Float32Array(DUST_COUNT * 3);
  const dust2027 = new Float32Array(DUST_COUNT * 3);
  const dustSize = new Float32Array(DUST_COUNT);
  const dustPhase = new Float32Array(DUST_COUNT);
  const dustTint = new Float32Array(DUST_COUNT);

  const coords2027 = sample2027Constellation(CONSTELLATION_COUNT);

  for (let i = 0; i < DUST_COUNT; i += 1) {
    const r0 = Math.pow(Math.random(), 0.7) * 1.9;
    const th0 = Math.random() * Math.PI * 2;
    const ph0 = (Math.random() - 0.5) * Math.PI * 0.85;
    dustStart[i * 3] = Math.cos(th0) * Math.cos(ph0) * r0;
    dustStart[i * 3 + 1] = Math.sin(ph0) * r0 * 0.75 + 0.15;
    dustStart[i * 3 + 2] = Math.sin(th0) * Math.cos(ph0) * r0;

    if (i < DUST_COUNT * 0.58) {
      const t = (Math.random() - 0.5) * 2.2;
      const spread = Math.pow(Math.random(), 2.0) * 1.2 * (Math.random() > 0.5 ? 1 : -1);
      const ribbonFlip = i % 2 === 0 ? 1 : -1;
      dustOrbit[i * 3] = t * 4.2 + spread * 0.7;
      dustOrbit[i * 3 + 1] = Math.sin(t * 2.1) * 1.35 * ribbonFlip - t * 1.65 + spread * 0.5;
      dustOrbit[i * 3 + 2] = Math.cos(t * 2.4) * 1.85 * ribbonFlip - 0.5 + (Math.random() - 0.5) * 1.4;
    } else {
      const rad = 2.4 + Math.random() * 4.5;
      const a = Math.random() * Math.PI * 2;
      dustOrbit[i * 3] = Math.cos(a) * rad;
      dustOrbit[i * 3 + 1] = (Math.random() - 0.5) * 6.2;
      dustOrbit[i * 3 + 2] = Math.sin(a) * rad - 0.6;
    }

    if (i < CONSTELLATION_COUNT) {
      dust2027[i * 3] = coords2027[i * 3];
      dust2027[i * 3 + 1] = coords2027[i * 3 + 1];
      dust2027[i * 3 + 2] = coords2027[i * 3 + 2];
    } else {
      dust2027[i * 3] = dustOrbit[i * 3];
      dust2027[i * 3 + 1] = dustOrbit[i * 3 + 1];
      dust2027[i * 3 + 2] = dustOrbit[i * 3 + 2];
    }

    dustSize[i] = i < CONSTELLATION_COUNT ? 3.2 + Math.random() * 2.0 : 1.6 + Math.random() * 3.8;
    dustPhase[i] = Math.random() * Math.PI * 2;
    dustTint[i] = i % 4 === 0 ? 1.0 : 0.0;
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustStart, 3));
  dustGeo.setAttribute('aOrbit', new THREE.BufferAttribute(dustOrbit, 3));
  dustGeo.setAttribute('aConstellation', new THREE.BufferAttribute(dust2027, 3));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSize, 1));
  dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dustPhase, 1));
  dustGeo.setAttribute('aTint', new THREE.BufferAttribute(dustTint, 1));

  const dustUniforms = {
    uTime: { value: 0 },
    uMorph: { value: 0 },
    uConstellation: { value: 0 },
    uPixelRatio: { value: dpr0 },
    uDustA: { value: THEME.dustA.clone() },
    uDustB: { value: THEME.dustB.clone() },
  };

  const dustMat = new THREE.ShaderMaterial({
    uniforms: dustUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aOrbit;
      attribute vec3 aConstellation;
      attribute float aSize;
      attribute float aPhase;
      attribute float aTint;
      uniform float uTime;
      uniform float uMorph;
      uniform float uConstellation;
      uniform float uPixelRatio;
      varying float vAlpha;
      varying float vTint;

      void main() {
        vec3 basePos = mix(position, aOrbit, uMorph);
        float rot = uTime * 0.045;
        vec3 swirled = vec3(
          basePos.x * cos(rot) - basePos.z * sin(rot),
          basePos.y + sin(uTime * 0.7 + aPhase) * 0.06,
          basePos.x * sin(rot) + basePos.z * cos(rot)
        );
        vec3 finalPos = mix(swirled, aConstellation, uConstellation);

        vec4 mvPos = modelViewMatrix * vec4(finalPos, 1.0);
        gl_Position = projectionMatrix * mvPos;
        float twinkle = 0.55 + 0.45 * sin(uTime * 2.1 + aPhase);
        gl_PointSize = aSize * uPixelRatio * (5.5 / max(1.0, -mvPos.z)) * (0.85 + 0.35 * twinkle);
        vAlpha = (0.42 + 0.58 * twinkle) * mix(1.0, 1.35, uConstellation);
        vTint = aTint;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uDustA;
      uniform vec3 uDustB;
      varying float vAlpha;
      varying float vTint;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float bokeh = pow(1.0 - d, 2.1);
        vec3 col = mix(uDustA, uDustB, vTint) * (1.0 + bokeh * 0.55);
        gl_FragColor = vec4(col, bokeh * vAlpha);
      }
    `,
  });
  scene.add(new THREE.Points(dustGeo, dustMat));

  // ٦) 26 نجمة رباعية بلورية (Procedural SDF 4-Point Diffraction Stars)
  const STAR_COUNT = 26;
  const starPos = new Float32Array(STAR_COUNT * 3);
  const starPhase = new Float32Array(STAR_COUNT);
  const starScale = new Float32Array(STAR_COUNT);
  for (let i = 0; i < STAR_COUNT; i += 1) {
    const rad = 3.0 + Math.random() * 5.2;
    const a = Math.random() * Math.PI * 2;
    starPos[i * 3] = Math.cos(a) * rad;
    starPos[i * 3 + 1] = (Math.random() - 0.5) * 6.8;
    starPos[i * 3 + 2] = Math.sin(a) * rad - 1.2;
    starPhase[i] = Math.random() * Math.PI * 2;
    starScale[i] = 18 + Math.random() * 22;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
  starGeo.setAttribute('aScale', new THREE.BufferAttribute(starScale, 1));

  const starUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: dpr0 },
    uTint: { value: THEME.rimColor.clone() },
  };
  const starMat = new THREE.ShaderMaterial({
    uniforms: starUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aPhase;
      attribute float aScale;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vTwinkle;
      void main() {
        float rot = -uTime * 0.018;
        vec3 p = vec3(
          position.x * cos(rot) - position.z * sin(rot),
          position.y,
          position.x * sin(rot) + position.z * cos(rot)
        );
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPos;
        vTwinkle = 0.55 + 0.45 * sin(uTime * 1.9 + aPhase);
        gl_PointSize = aScale * uPixelRatio * (5.2 / max(1.5, -mvPos.z)) * (0.8 + 0.35 * vTwinkle);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      varying float vTwinkle;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float spike = exp(-abs(p.x) * 12.0 - abs(p.y) * 2.2) + exp(-abs(p.y) * 12.0 - abs(p.x) * 2.2);
        float core = exp(-dot(p, p) * 14.0);
        float flare = clamp(core * 1.6 + spike * 0.95, 0.0, 2.2);
        if (flare < 0.03) discard;
        vec3 col = mix(uTint, vec3(1.0), core) * flare * vTwinkle;
        gl_FragColor = vec4(col, clamp(flare * vTwinkle, 0.0, 1.0));
      }
    `,
  });
  scene.add(new THREE.Points(starGeo, starMat));

  // ==========================================================
  // ٥) الكاميرا المتجاوبة للموبايل + اللمس + Hero Spotlight + كوكبة 2027
  // ==========================================================
  let wideRadius = 7.4;
  let animClock = 0;
  let lastFrameTime = performance.now();
  let isPaused = false;
  let manualMode = false;
  let spotlightMode = false;
  let constellationTarget = 0;
  let constellationVal = 0;
  let heroFocusVal = 0;

  let camTheta = 0.28;
  let camPhi = 1.06;
  let camRadius = wideRadius;
  let lookY = -0.32;

  let targetCamTheta = camTheta;
  let targetCamPhi = camPhi;
  let targetCamRadius = wideRadius;
  let targetLookY = lookY;

  function computeResponsiveFraming() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / h;
    const isPortrait = aspect < 0.78;
    camera.fov = isPortrait ? 48 : 40;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    const halfFovRad = THREE.MathUtils.degToRad(camera.fov * 0.5);
    wideRadius = Math.max(
      5.8,
      Math.min(10.8, (1.68 / 0.68) / (Math.tan(halfFovRad) * Math.min(aspect, 1.0))),
    );
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);

    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloomPass.resolution.set(Math.floor(w * 0.5), Math.floor(h * 0.5));
    dustUniforms.uPixelRatio.value = dpr;
    starUniforms.uPixelRatio.value = dpr;

    computeResponsiveFraming();
    if (!manualMode && !spotlightMode) {
      targetCamRadius = wideRadius;
    }
  }

  function setCaption(msg, pulse = false) {
    captionEl.textContent = msg;
    if (pulse) {
      captionEl.classList.add('is-pulse');
      window.setTimeout(() => captionEl.classList.remove('is-pulse'), 450);
    }
  }

  function enterHeroSpotlight() {
    spotlightMode = true;
    manualMode = true;
    targetCamTheta = roseGroup.rotation.y;
    targetCamPhi = 1.26;
    targetCamRadius = 3.25;
    targetLookY = -0.02;
    zoomToggleBtn.textContent = 'الوردة كاملة';
    zoomToggleBtn.classList.add('is-active');
    setCaption('«بحبك ي حنه» — مكتوبة وسط 143 لغة في قلب وردتك', true);
    sharedUniforms.uRippleOrigin.value
      .set(0, 0.05, 1.45)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), roseGroup.rotation.y);
    sharedUniforms.uRippleTime.value = 0;
  }

  function exitHeroSpotlight() {
    spotlightMode = false;
    manualMode = true;
    targetCamRadius = wideRadius;
    targetCamPhi = 1.04;
    targetLookY = -0.32;
    zoomToggleBtn.textContent = 'لاقيتي «بحبك ي حنه»؟';
    zoomToggleBtn.classList.remove('is-active');
    setCaption('اسحبي بإيدك عشان تلفي الوردة أو المِسي أي بتلة');
  }

  const raycaster = new THREE.Raycaster();
  const activePointers = new Map();
  let lastPinchDist = 0;
  let tapStartTime = 0;
  let tapStartPos = { x: 0, y: 0 };
  let holdTimer = null;

  function firePetalTap(clientX, clientY) {
    const ndc = new THREE.Vector2(
      (clientX / window.innerWidth) * 2 - 1,
      -(clientY / window.innerHeight) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(raycastMeshes, false);

    soundEngine.startMusic();

    if (hits.length > 0) {
      const hit = hits[0];
      sharedUniforms.uRippleOrigin.value.copy(hit.point);
      sharedUniforms.uRippleTime.value = 0;
      triggerHaptic(14);

      if (hit.object.userData.isHero) {
        soundEngine.playCelebration();
        setCaption('«بحبك ي حنه» · لقيتي البتلة المعمولة ليكي!', true);
      } else {
        const w = hit.object.userData.whisper;
        soundEngine.playBloom(Math.floor(Math.random() * 7));
        setCaption(`${w.lang} · ${w.phrase} — ${w.note}`, true);
      }
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    soundEngine.startMusic();
    introEl.classList.add('is-faded');

    if (activePointers.size === 1) {
      tapStartTime = performance.now();
      tapStartPos = { x: e.clientX, y: e.clientY };
      if (holdTimer) window.clearTimeout(holdTimer);
      holdTimer = window.setTimeout(() => {
        constellationTarget = constellationTarget > 0.5 ? 0 : 1;
        triggerHaptic([20, 40, 20]);
        soundEngine.playSealOpen();
        setCaption(
          constellationTarget > 0.5
            ? 'نجوم 2027 نورت فوق وردتك ي حنه'
            : 'المِسي أي بتلة… وشوفي «بحبك ي حنه»',
          true,
        );
      }, 950);
    } else if (activePointers.size === 2) {
      if (holdTimer) window.clearTimeout(holdTimer);
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!activePointers.has(e.pointerId)) return;
    const prev = activePointers.get(e.pointerId);
    const curr = { x: e.clientX, y: e.clientY };
    activePointers.set(e.pointerId, curr);

    if (Math.hypot(curr.x - tapStartPos.x, curr.y - tapStartPos.y) > 8 && holdTimer) {
      window.clearTimeout(holdTimer);
      holdTimer = null;
    }

    if (activePointers.size === 1) {
      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      if (Math.abs(dx) + Math.abs(dy) > 1.5) {
        manualMode = true;
        spotlightMode = false;
        zoomToggleBtn.classList.remove('is-active');
      }
      targetCamTheta -= dx * 0.008;
      targetCamPhi = Math.max(0.14, Math.min(1.48, targetCamPhi - dy * 0.006));
    } else if (activePointers.size === 2) {
      manualMode = true;
      spotlightMode = false;
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist > 0) {
        const delta = (lastPinchDist - dist) * 0.015;
        targetCamRadius = Math.max(1.5, Math.min(11.2, targetCamRadius + delta));
      }
      lastPinchDist = dist;
    }
  });

  const endPointer = (e) => {
    if (holdTimer) {
      window.clearTimeout(holdTimer);
      holdTimer = null;
    }
    if (activePointers.size === 1 && performance.now() - tapStartTime < 240) {
      const moved = Math.hypot(e.clientX - tapStartPos.x, e.clientY - tapStartPos.y);
      if (moved < 9) {
        firePetalTap(e.clientX, e.clientY);
      }
    }
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinchDist = 0;
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      manualMode = true;
      spotlightMode = false;
      introEl.classList.add('is-faded');
      targetCamRadius = Math.max(1.5, Math.min(11.2, targetCamRadius + e.deltaY * 0.0035));
    },
    { passive: false },
  );

  zoomToggleBtn.addEventListener('click', () => {
    soundEngine.startMusic();
    soundEngine.playBloom(5);
    triggerHaptic(14);
    introEl.classList.add('is-faded');
    if (spotlightMode || camRadius < 2.9) {
      exitHeroSpotlight();
    } else {
      enterHeroSpotlight();
    }
  });

  pauseToggleBtn.addEventListener('click', () => {
    soundEngine.startMusic();
    isPaused = !isPaused;
    pauseToggleBtn.classList.toggle('is-active', isPaused);
    pauseToggleBtn.textContent = isPaused ? 'تشغيل الحركة' : 'تثبيت';
    setCaption(
      isPaused
        ? 'متثبتة عشان تقرأي «بحبك ي حنه» واللغات براحتك'
        : 'الحركة السينمائية شغالة — المِسي أي بتلة في أي وقت',
    );
  });

  openLetterBtn.addEventListener('click', () => {
    soundEngine.startMusic();
    soundEngine.playCelebration();
    constellationTarget = 1;
    letterModal.hidden = false;
  });

  closeLetterBtn.addEventListener('click', () => {
    letterModal.hidden = true;
  });

  letterModal.addEventListener('click', (e) => {
    if (e.target === letterModal) letterModal.hidden = true;
  });

  saveRoseBtn.addEventListener('click', async () => {
    saveRoseBtn.disabled = true;
    const ok = await exportRoseKeepsake(canvas, 'hanna-2027.png');
    saveRoseBtn.disabled = false;
    showToast(ok ? 'تم حفظ كارت وردة حنه كصورة على جهازك' : 'حصل خطأ بسيط أثناء الحفظ');
  });

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  resize();
  camRadius = wideRadius;
  targetCamRadius = wideRadius;
  window.addEventListener('resize', resize);

  // ==========================================================
  // ٦) حلقة التصيير السينمائية (60fps + Bud-to-Bloom Unfurl)
  // ==========================================================
  function animate(now) {
    const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;

    if (!isPaused && isGateOpen) {
      animClock += dt;
    }

    sharedUniforms.uTime.value = animClock;
    sharedUniforms.uRippleTime.value = Math.min(20, sharedUniforms.uRippleTime.value + dt);
    nebulaUniforms.uTime.value = animClock;
    dustUniforms.uTime.value = animClock;
    starUniforms.uTime.value = animClock;

    const reveal = smoothstep(0.25, 1.85, animClock);
    sharedUniforms.uReveal.value = reveal;
    dustUniforms.uMorph.value = smoothstep(0.35, 2.75, animClock);

    const bloomElapsed = Math.max(0, animClock - 0.55);
    for (let i = 0; i < animatedPetals.length; i += 1) {
      const item = animatedPetals[i];
      const raw = Math.max(0, Math.min(1, (bloomElapsed - (5 - item.whorlIdx) * 0.12) / 1.75));
      const p = 1 - Math.pow(1 - raw, 3.2);
      item.mesh.rotation.x = item.t0 + (item.t1 - item.t0) * p;
      const sc = 0.36 + 0.64 * Math.pow(p, 0.72);
      item.mesh.scale.set(sc, 0.58 + 0.42 * p, sc);
    }

    const stemProg = smoothstep(0.55, 2.35, animClock);
    stemGroup.scale.set(1, Math.max(0.01, stemProg), 1);

    if (animClock > 2.8) {
      introEl.classList.add('is-faded');
    }

    if (!isPaused && !spotlightMode) {
      roseGroup.rotation.y += dt * 0.075;
    }

    const lerpSlow = 1 - Math.exp(-dt * 2.8);
    constellationVal += (constellationTarget - constellationVal) * lerpSlow;
    dustUniforms.uConstellation.value = constellationVal;

    let desiredHeroFocus = spotlightMode ? 1.0 : 0.0;

    if (!manualMode && !isPaused) {
      const cycle = animClock % 21.5;
      if (cycle < 4.8) {
        targetCamRadius = wideRadius;
        targetCamPhi = 1.05;
        targetCamTheta = 0.25 + cycle * 0.12;
        targetLookY = -0.32;
        zoomToggleBtn.textContent = 'لاقيتي «بحبك ي حنه»؟';
      } else if (cycle < 9.5) {
        const p = smoothstep(4.8, 9.5, cycle);
        targetCamRadius = wideRadius - p * (wideRadius - 3.6);
        targetCamPhi = 1.05 - p * 0.72;
        targetCamTheta = 0.82 + p * 0.75;
        targetLookY = -0.32 + p * 0.48;
      } else if (cycle < 14.5) {
        const p = smoothstep(9.5, 13.0, cycle);
        targetCamRadius = 3.6 - p * 1.45;
        targetCamPhi = 0.33 + p * 0.24;
        targetCamTheta = 1.57 + (cycle - 9.5) * 0.09;
        targetLookY = 0.16 + p * 0.16;
        zoomToggleBtn.textContent = 'الوردة كاملة';
      } else if (cycle < 18.8) {
        desiredHeroFocus = 1.0;
        targetCamTheta = roseGroup.rotation.y;
        targetCamPhi = 1.26;
        targetCamRadius = 3.25;
        targetLookY = -0.02;
        zoomToggleBtn.textContent = 'الوردة كاملة';
      } else {
        const p = smoothstep(18.8, 21.5, cycle);
        targetCamRadius = 3.25 + p * (wideRadius - 3.25);
        targetCamPhi = 1.26 - p * 0.2;
        targetCamTheta = roseGroup.rotation.y + p * 0.25;
        targetLookY = -0.02 - p * 0.3;
      }
    }

    heroFocusVal += (desiredHeroFocus - heroFocusVal) * lerpSlow;
    sharedUniforms.uHeroFocus.value = heroFocusVal;
    bloomPass.strength = 0.44 + heroFocusVal * 0.08;

    const lerpCam = 1 - Math.exp(-dt * 4.2);
    camTheta += (targetCamTheta - camTheta) * lerpCam;
    camPhi += (targetCamPhi - camPhi) * lerpCam;
    camRadius += (targetCamRadius - camRadius) * lerpCam;
    lookY += (targetLookY - lookY) * lerpCam;

    camera.position.set(
      camRadius * Math.sin(camPhi) * Math.sin(camTheta),
      lookY + camRadius * Math.cos(camPhi),
      camRadius * Math.sin(camPhi) * Math.cos(camTheta),
    );
    camera.lookAt(0, lookY, 0);

    composer.render();
    window.requestAnimationFrame(animate);
  }

  window.requestAnimationFrame(animate);
}

initRoseScene();
