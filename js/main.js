/* ============================================================
   3D 粒子生日蛋糕 - 主脚本（高级版）
   ============================================================ */

// ---- 全局状态 ----
let scene, camera, renderer, composer, controls;
let cakeGroup, flameSystems = [];
let ambientStars, midParticles, nearDust, riseBubbles, confettiSystem, haloRing;
let nameParticles = null, ageParticles = null;
let candlesLit = true;
let clock = new THREE.Clock();
let allParticleMaterials = [];
let userData = { name: '', birthday: '', age: 0, zodiac: '' };
let sceneReady = false;

// ---- 麦克风 ----
let micAudioContext = null, micAnalyser = null, micStream = null;
let micListening = false, micBlowFrames = 0;

// ---- 生日歌 ----
let songAudioContext = null;
let songPlaying = false;
let songTimeouts = [];

// ---- 烟花 ----
let fireworkSystem = null;
let fireworkParticles = [];
const MAX_FW_PARTICLES = 6000;
let fireworkRockets = [];

// ---- 蛋糕层配置 ----
const CAKE_LAYERS = [
  { radius: 2.3, height: 1.1, y: 0.55,  color: 0xc9956b, topColor: 0xf0dcc4 },
  { radius: 1.65,height: 0.95,y: 1.575, color: 0xd99aa5, topColor: 0xf5c6cc },
  { radius: 1.0, height: 0.85,y: 2.475, color: 0xe8dcc8, topColor: 0xfff5e8 }
];

const CANDLE_COUNT = 5;
const CANDLE_COLORS = [0xffd54f, 0xff7eb3, 0x64c8ff, 0xb39dff, 0x5ce6b0];
const SPRINKLE_COLORS = [0xff6b9d, 0xffd700, 0x7dd3fc, 0xc4b5fd, 0x34d399, 0xff8c42, 0xff5252];

const ZODIAC = [
  { name: '摩羯座', start: [12, 22], end: [1, 19] },
  { name: '水瓶座', start: [1, 20], end: [2, 18] },
  { name: '双鱼座', start: [2, 19], end: [3, 20] },
  { name: '白羊座', start: [3, 21], end: [4, 19] },
  { name: '金牛座', start: [4, 20], end: [5, 20] },
  { name: '双子座', start: [5, 21], end: [6, 21] },
  { name: '巨蟹座', start: [6, 22], end: [7, 22] },
  { name: '狮子座', start: [7, 23], end: [8, 22] },
  { name: '处女座', start: [8, 23], end: [9, 22] },
  { name: '天秤座', start: [9, 23], end: [10, 23] },
  { name: '天蝎座', start: [10, 24], end: [11, 22] },
  { name: '射手座', start: [11, 23], end: [12, 21] }
];

// ============================================================
//  初始化 3D 场景
// ============================================================
function initScene() {
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x080614, 0.025);

  camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 150);
  camera.position.set(0, 3.5, 9);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  document.body.appendChild(renderer.domElement);

  controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.minDistance = 5;
  controls.maxDistance = 18;
  controls.maxPolarAngle = Math.PI * 0.65;
  controls.minPolarAngle = Math.PI * 0.2;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.5;
  controls.target.set(0, 2, 0);

  // 灯光
  scene.add(new THREE.AmbientLight(0x353050, 0.7));
  const warmLight = new THREE.PointLight(0xffb060, 3, 30);
  warmLight.position.set(0, 5, 3);
  scene.add(warmLight);
  const rimLight = new THREE.PointLight(0x9070ff, 1.5, 25);
  rimLight.position.set(-5, 4, -5);
  scene.add(rimLight);
  const fillLight = new THREE.PointLight(0xff80a0, 0.8, 20);
  fillLight.position.set(4, 2, -3);
  scene.add(fillLight);

  // 后期 Bloom（增强）
  composer = new THREE.EffectComposer(renderer);
  composer.addPass(new THREE.RenderPass(scene, camera));
  const bloom = new THREE.UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    1.6,   // strength 增强
    0.7,   // radius 增大
    0.06   // threshold 降低，更多发光
  );
  composer.addPass(bloom);

  cakeGroup = new THREE.Group();
  scene.add(cakeGroup);

  // 构建静态元素
  buildGroundGlow();
  buildCakePlate();
  buildCakeLayers();
  buildCandles();
  buildAmbientStars();
  buildMidParticles();
  buildNearDust();
  buildRiseBubbles();
  buildConfetti();
  buildHaloRing();
  buildDoubleHalo();
  initFireworkSystem();

  window.addEventListener('resize', onResize);
  sceneReady = true;
  animate();
}

// ============================================================
//  粒子材质（自定义着色器）
// ============================================================
function makeParticleMaterial() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: `
      attribute float size;
      attribute vec3 color;
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float time;
      void main() {
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float tw = sin(time * 2.0 + position.x * 7.0 + position.z * 5.0 + position.y * 3.0) * 0.4 + 0.6;
        vTwinkle = tw;
        gl_PointSize = size * (300.0 / -mv.z) * tw;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.0, d);
        a = pow(a, 1.4);
        gl_FragColor = vec4(vColor, a * vTwinkle);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  allParticleMaterials.push(mat);
  return mat;
}

// 文字粒子材质（带浮动效果）
function makeTextParticleMaterial() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: `
      attribute float size;
      attribute vec3 color;
      attribute float offset;
      varying vec3 vColor;
      varying float vAlpha;
      uniform float time;
      void main() {
        vColor = color;
        vec3 pos = position;
        pos.y += sin(time * 1.2 + offset) * 0.08;
        pos.x += cos(time * 0.8 + offset) * 0.04;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        float tw = sin(time * 3.0 + offset * 5.0) * 0.3 + 0.7;
        vAlpha = tw;
        gl_PointSize = size * (320.0 / -mv.z) * tw;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.0, d);
        a = pow(a, 1.3);
        gl_FragColor = vec4(vColor, a * vAlpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  allParticleMaterials.push(mat);
  return mat;
}

// ============================================================
//  蛋糕盘
// ============================================================
function buildCakePlate() {
  const N = 3000;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const sz  = new Float32Array(N);
  const c = new THREE.Color();

  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 2.6 + Math.random() * 0.4;
    pos[i*3]   = Math.cos(a) * r;
    pos[i*3+1] = -0.08 + (Math.random() - 0.5) * 0.12;
    pos[i*3+2] = Math.sin(a) * r;
    c.setHSL(0.11, 0.6, 0.35 + Math.random() * 0.3);
    col[i*3] = c.r; col[i*3+1] = c.g; col[i*3+2] = c.b;
    sz[i] = 0.03 + Math.random() * 0.05;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  cakeGroup.add(new THREE.Points(g, makeParticleMaterial()));
}

// ============================================================
//  蛋糕层
// ============================================================
function buildCakeLayers() {
  CAKE_LAYERS.forEach((layer) => {
    // 侧面
    const N = 4000;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const sz  = new Float32Array(N);
    const c = new THREE.Color();

    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2;
      const yOff = Math.random() * layer.height;
      const r = layer.radius + (Math.random() - 0.5) * 0.06;
      pos[i*3]   = Math.cos(a) * r;
      pos[i*3+1] = layer.y - layer.height/2 + yOff;
      pos[i*3+2] = Math.sin(a) * r;
      c.setHex(layer.color);
      c.lerp(new THREE.Color(layer.topColor), (yOff / layer.height) * 0.6);
      c.offsetHSL(0, 0, (Math.random() - 0.5) * 0.1);
      col[i*3] = c.r; col[i*3+1] = c.g; col[i*3+2] = c.b;
      sz[i] = 0.025 + Math.random() * 0.035;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
    cakeGroup.add(new THREE.Points(g, makeParticleMaterial()));

    // 顶面
    const NT = 1500;
    const tp = new Float32Array(NT * 3);
    const tc = new Float32Array(NT * 3);
    const ts = new Float32Array(NT);
    for (let i = 0; i < NT; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * layer.radius * 0.92;
      tp[i*3]   = Math.cos(a) * r;
      tp[i*3+1] = layer.y + layer.height/2 + 0.02 + Math.random() * 0.04;
      tp[i*3+2] = Math.sin(a) * r;
      c.setHex(layer.topColor);
      c.offsetHSL(0, 0, (Math.random() - 0.5) * 0.08);
      tc[i*3] = c.r; tc[i*3+1] = c.g; tc[i*3+2] = c.b;
      ts[i] = 0.022 + Math.random() * 0.028;
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(tp, 3));
    tg.setAttribute('color', new THREE.BufferAttribute(tc, 3));
    tg.setAttribute('size', new THREE.BufferAttribute(ts, 1));
    cakeGroup.add(new THREE.Points(tg, makeParticleMaterial()));

    // 奶油花边
    const NF = 1200;
    const fp = new Float32Array(NF * 3);
    const fc = new Float32Array(NF * 3);
    const fs = new Float32Array(NF);
    for (let i = 0; i < NF; i++) {
      const a = (i / NF) * Math.PI * 2 + (Math.random() - 0.5) * 0.06;
      const wave = Math.sin(a * 16) * 0.1;
      const r = layer.radius - 0.04 + (Math.random() - 0.5) * 0.14;
      fp[i*3]   = Math.cos(a) * r;
      fp[i*3+1] = layer.y + layer.height/2 + wave + Math.random() * 0.05;
      fp[i*3+2] = Math.sin(a) * r;
      c.setHex(layer.topColor);
      c.offsetHSL(0, 0, (Math.random() - 0.5) * 0.06);
      fc[i*3] = c.r; fc[i*3+1] = c.g; fc[i*3+2] = c.b;
      fs[i] = 0.03 + Math.random() * 0.035;
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    fg.setAttribute('color', new THREE.BufferAttribute(fc, 3));
    fg.setAttribute('size', new THREE.BufferAttribute(fs, 1));
    cakeGroup.add(new THREE.Points(fg, makeParticleMaterial()));

    // 糖珠
    const NS = 600;
    const sp = new Float32Array(NS * 3);
    const sc = new Float32Array(NS * 3);
    const ss = new Float32Array(NS);
    for (let i = 0; i < NS; i++) {
      const a = Math.random() * Math.PI * 2;
      const onSide = Math.random() > 0.45;
      if (onSide) {
        sp[i*3]   = Math.cos(a) * (layer.radius + 0.035);
        sp[i*3+1] = layer.y - layer.height/2 + 0.1 + Math.random() * (layer.height - 0.2);
        sp[i*3+2] = Math.sin(a) * (layer.radius + 0.035);
      } else {
        const r = Math.sqrt(Math.random()) * layer.radius * 0.85;
        sp[i*3]   = Math.cos(a) * r;
        sp[i*3+1] = layer.y + layer.height/2 + 0.06;
        sp[i*3+2] = Math.sin(a) * r;
      }
      c.setHex(SPRINKLE_COLORS[Math.floor(Math.random() * SPRINKLE_COLORS.length)]);
      sc[i*3] = c.r; sc[i*3+1] = c.g; sc[i*3+2] = c.b;
      ss[i] = 0.035 + Math.random() * 0.03;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
    sg.setAttribute('size', new THREE.BufferAttribute(ss, 1));
    cakeGroup.add(new THREE.Points(sg, makeParticleMaterial()));
  });
}

// ============================================================
//  蜡烛
// ============================================================
function buildCandles() {
  const top = CAKE_LAYERS[CAKE_LAYERS.length - 1];
  const baseY = top.y + top.height/2 + 0.05;
  const ringR = 0.55;

  for (let i = 0; i < CANDLE_COUNT; i++) {
    const a = (i / CANDLE_COUNT) * Math.PI * 2 - Math.PI/2;
    const x = Math.cos(a) * ringR;
    const z = Math.sin(a) * ringR;
    const cH = 0.7 + Math.random() * 0.1;

    // 蜡烛体
    const N = 250;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const sz  = new Float32Array(N);
    const c = new THREE.Color(CANDLE_COLORS[i]);

    for (let j = 0; j < N; j++) {
      const ang = Math.random() * Math.PI * 2;
      const r = 0.04 + Math.random() * 0.02;
      const y = baseY + Math.random() * cH;
      pos[j*3]   = x + Math.cos(ang) * r;
      pos[j*3+1] = y;
      pos[j*3+2] = z + Math.sin(ang) * r;
      const stripe = Math.sin(y * 18 + i * 2) > 0 ? 1 : 0.55;
      col[j*3]   = c.r * stripe;
      col[j*3+1] = c.g * stripe;
      col[j*3+2] = c.b * stripe;
      sz[j] = 0.025 + Math.random() * 0.02;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
    cakeGroup.add(new THREE.Points(g, makeParticleMaterial()));

    // 灯芯
    const wickN = 35;
    const wp = new Float32Array(wickN * 3);
    const wc = new Float32Array(wickN * 3);
    const ws = new Float32Array(wickN);
    for (let j = 0; j < wickN; j++) {
      wp[j*3]   = x + (Math.random()-0.5)*0.012;
      wp[j*3+1] = baseY + cH + Math.random() * 0.07;
      wp[j*3+2] = z + (Math.random()-0.5)*0.012;
      wc[j*3] = 0.25; wc[j*3+1] = 0.18; wc[j*3+2] = 0.12;
      ws[j] = 0.018;
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.BufferAttribute(wp, 3));
    wg.setAttribute('color', new THREE.BufferAttribute(wc, 3));
    wg.setAttribute('size', new THREE.BufferAttribute(ws, 1));
    cakeGroup.add(new THREE.Points(wg, makeParticleMaterial()));

    createFlame(x, baseY + cH + 0.05, z, i);
  }
}

// ============================================================
//  火焰（增强版）
// ============================================================
function createFlame(x, y, z, idx) {
  const N = 450;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const sz  = new Float32Array(N);
  const vel = [];
  const life = [];
  const age = [];
  const c = new THREE.Color();

  for (let i = 0; i < N; i++) {
    resetFlameParticle(i, x, y, z, pos, vel, life, age);
    sz[i] = 0.05 + Math.random() * 0.1;
    c.setRGB(1, 0.9, 0.6);
    col[i*3] = c.r; col[i*3+1] = c.g; col[i*3+2] = c.b;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(sz, 1));

  const points = new THREE.Points(g, makeParticleMaterial());
  cakeGroup.add(points);

  flameSystems.push({
    points, pos, col, sz, vel, life, age,
    baseX: x, baseY: y, baseZ: z, idx, N,
    lit: true, smokeTimer: 0
  });
}

function resetFlameParticle(i, x, y, z, pos, vel, life, age) {
  const a = Math.random() * Math.PI * 2;
  const r = Math.random() * 0.04;
  pos[i*3]   = x + Math.cos(a) * r;
  pos[i*3+1] = y + Math.random() * 0.1;
  pos[i*3+2] = z + Math.sin(a) * r;
  vel[i] = {
    x: (Math.random() - 0.5) * 0.3,
    y: 0.7 + Math.random() * 1.0,
    z: (Math.random() - 0.5) * 0.3
  };
  life[i] = 0.4 + Math.random() * 0.7;
  age[i] = Math.random() * life[i];
}

function updateFlames(dt, time) {
  const c = new THREE.Color();
  flameSystems.forEach(sys => {
    if (!sys.lit) {
      sys.smokeTimer += dt;
      if (sys.smokeTimer < 2.5) {
        for (let i = 0; i < sys.N; i++) {
          sys.pos[i*3]   += sys.vel[i].x * dt * 0.4;
          sys.pos[i*3+1] += sys.vel[i].y * dt * 0.35;
          sys.pos[i*3+2] += sys.vel[i].z * dt * 0.4;
          sys.vel[i].y *= 0.97;
          const fade = Math.max(0, 1 - sys.smokeTimer / 2.5);
          sys.col[i*3]   = 0.35 * fade;
          sys.col[i*3+1] = 0.32 * fade;
          sys.col[i*3+2] = 0.38 * fade;
        }
        sys.points.geometry.attributes.position.needsUpdate = true;
        sys.points.geometry.attributes.color.needsUpdate = true;
      }
      return;
    }

    for (let i = 0; i < sys.N; i++) {
      sys.age[i] += dt;
      if (sys.age[i] >= sys.life[i]) {
        resetFlameParticle(i, sys.baseX, sys.baseY, sys.baseZ, sys.pos, sys.vel, sys.life, sys.age);
      }
      const t = sys.age[i] / sys.life[i];

      const flick = Math.sin(time * 14 + i * 0.6) * 0.018 + Math.sin(time * 9 + i * 1.3) * 0.012;
      sys.pos[i*3]   += sys.vel[i].x * dt + flick;
      sys.pos[i*3+1] += sys.vel[i].y * dt;
      sys.pos[i*3+2] += sys.vel[i].z * dt + flick * 0.6;

      sys.vel[i].x *= 0.97;
      sys.vel[i].z *= 0.97;
      sys.vel[i].y *= 0.98;

      if (t < 0.2) {
        c.setRGB(1, 0.98, 0.88);
      } else if (t < 0.5) {
        c.setHSL(0.12, 1, 0.68 - (t - 0.2) * 0.6);
      } else {
        c.setHSL(0.05, 1, 0.55 - (t - 0.5) * 0.8);
      }
      const alpha = Math.pow(1 - t, 1.8);
      sys.col[i*3]   = c.r * alpha;
      sys.col[i*3+1] = c.g * alpha;
      sys.col[i*3+2] = c.b * alpha;
    }
    sys.points.geometry.attributes.position.needsUpdate = true;
    sys.points.geometry.attributes.color.needsUpdate = true;
  });
}

// ============================================================
//  环境粒子（三层：远景星尘 / 中景光点 / 近景飘絮）
// ============================================================
function buildAmbientStars() {
  const N = 5000;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const sz  = new Float32Array(N);
  const c = new THREE.Color();

  for (let i = 0; i < N; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const r = 15 + Math.random() * 25;
    pos[i*3]   = r * Math.sin(phi) * Math.cos(theta);
    pos[i*3+1] = r * Math.cos(phi) * 0.5 + 3;
    pos[i*3+2] = r * Math.sin(phi) * Math.sin(theta);
    const hue = 0.07 + Math.random() * 0.15;
    c.setHSL(hue, 0.4, 0.5 + Math.random() * 0.4);
    col[i*3] = c.r; col[i*3+1] = c.g; col[i*3+2] = c.b;
    sz[i] = 0.015 + Math.random() * 0.05;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  ambientStars = new THREE.Points(g, makeParticleMaterial());
  scene.add(ambientStars);
}

function buildMidParticles() {
  const N = 2000;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const sz  = new Float32Array(N);
  const c = new THREE.Color();

  for (let i = 0; i < N; i++) {
    const theta = Math.random() * Math.PI * 2;
    const r = 6 + Math.random() * 8;
    pos[i*3]   = Math.cos(theta) * r;
    pos[i*3+1] = -1 + Math.random() * 8;
    pos[i*3+2] = Math.sin(theta) * r;
    c.setHSL(0.09 + Math.random() * 0.1, 0.5, 0.6);
    col[i*3] = c.r; col[i*3+1] = c.g; col[i*3+2] = c.b;
    sz[i] = 0.03 + Math.random() * 0.06;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  midParticles = new THREE.Points(g, makeParticleMaterial());
  scene.add(midParticles);
}

function buildNearDust() {
  const N = 800;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const sz  = new Float32Array(N);
  const c = new THREE.Color();

  for (let i = 0; i < N; i++) {
    pos[i*3]   = (Math.random() - 0.5) * 16;
    pos[i*3+1] = Math.random() * 8 - 1;
    pos[i*3+2] = (Math.random() - 0.5) * 16;
    c.setHSL(0.08 + Math.random() * 0.08, 0.4, 0.7);
    col[i*3] = c.r; col[i*3+1] = c.g; col[i*3+2] = c.b;
    sz[i] = 0.04 + Math.random() * 0.08;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  nearDust = new THREE.Points(g, makeParticleMaterial());
  scene.add(nearDust);
}

// ============================================================
//  上升气泡
// ============================================================
function buildRiseBubbles() {
  const N = 800;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const sz  = new Float32Array(N);
  const vel = [];
  const c = new THREE.Color();

  for (let i = 0; i < N; i++) {
    resetBubble(i, pos, vel);
    c.setHSL(0.08 + Math.random() * 0.15, 0.6, 0.65);
    col[i*3] = c.r; col[i*3+1] = c.g; col[i*3+2] = c.b;
    sz[i] = 0.02 + Math.random() * 0.06;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  riseBubbles = new THREE.Points(g, makeParticleMaterial());
  riseBubbles.userData.vel = vel;
  scene.add(riseBubbles);
}

function resetBubble(i, pos, vel) {
  const a = Math.random() * Math.PI * 2;
  const r = 0.5 + Math.random() * 6;
  pos[i*3]   = Math.cos(a) * r;
  pos[i*3+1] = -2 + Math.random() * 1.5;
  pos[i*3+2] = Math.sin(a) * r;
  vel[i] = {
    x: (Math.random() - 0.5) * 0.15,
    y: 0.3 + Math.random() * 0.6,
    z: (Math.random() - 0.5) * 0.15
  };
}

function updateBubbles(dt, time) {
  const pos = riseBubbles.geometry.attributes.position.array;
  const vel = riseBubbles.userData.vel;
  for (let i = 0; i < pos.length / 3; i++) {
    pos[i*3]   += vel[i].x * dt + Math.sin(time * 1.2 + i * 0.4) * 0.004;
    pos[i*3+1] += vel[i].y * dt;
    pos[i*3+2] += vel[i].z * dt;
    if (pos[i*3+1] > 8) resetBubble(i, pos, vel);
  }
  riseBubbles.geometry.attributes.position.needsUpdate = true;
}

// ============================================================
//  飘落彩带
// ============================================================
function buildConfetti() {
  const N = 400;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const sz  = new Float32Array(N);
  const vel = [];
  const c = new THREE.Color();
  const confColors = [0xffd700, 0xff6b9d, 0x7dd3fc, 0xc4b5fd, 0x34d399, 0xff8c42, 0xff5252];

  for (let i = 0; i < N; i++) {
    pos[i*3]   = (Math.random() - 0.5) * 16;
    pos[i*3+1] = Math.random() * 12 + 2;
    pos[i*3+2] = (Math.random() - 0.5) * 16;
    vel[i] = {
      x: (Math.random() - 0.5) * 0.35,
      y: -(0.15 + Math.random() * 0.4),
      z: (Math.random() - 0.5) * 0.35,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 2.5
    };
    c.setHex(confColors[Math.floor(Math.random() * confColors.length)]);
    col[i*3] = c.r; col[i*3+1] = c.g; col[i*3+2] = c.b;
    sz[i] = 0.04 + Math.random() * 0.07;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  confettiSystem = new THREE.Points(g, makeParticleMaterial());
  confettiSystem.userData.vel = vel;
  scene.add(confettiSystem);
}

function updateConfetti(dt, time) {
  const pos = confettiSystem.geometry.attributes.position.array;
  const vel = confettiSystem.userData.vel;
  for (let i = 0; i < pos.length / 3; i++) {
    vel[i].rot += vel[i].rotSpeed * dt;
    pos[i*3]   += vel[i].x * dt + Math.sin(time * 2 + vel[i].rot) * 0.01;
    pos[i*3+1] += vel[i].y * dt;
    pos[i*3+2] += vel[i].z * dt + Math.cos(time * 1.5 + vel[i].rot) * 0.008;
    if (pos[i*3+1] < -3) {
      pos[i*3]   = (Math.random() - 0.5) * 16;
      pos[i*3+1] = 10 + Math.random() * 5;
      pos[i*3+2] = (Math.random() - 0.5) * 16;
    }
  }
  confettiSystem.geometry.attributes.position.needsUpdate = true;
}

// ============================================================
//  地面光晕
// ============================================================
function buildGroundGlow() {
  const N = 1500;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const sz  = new Float32Array(N);
  const c = new THREE.Color();

  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 7;
    pos[i*3]   = Math.cos(a) * r;
    pos[i*3+1] = -0.7 + Math.random() * 0.15;
    pos[i*3+2] = Math.sin(a) * r;
    const intensity = Math.pow(1 - r / 7, 1.5);
    c.setHSL(0.1, 0.75, 0.25 + intensity * 0.4);
    col[i*3]   = c.r * intensity;
    col[i*3+1] = c.g * intensity;
    col[i*3+2] = c.b * intensity;
    sz[i] = 0.06 + Math.random() * 0.14;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  scene.add(new THREE.Points(g, makeParticleMaterial()));
}

// ============================================================
//  光环（双层）
// ============================================================
function buildHaloRing() {
  const N = 1000;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const sz  = new Float32Array(N);
  const c = new THREE.Color();

  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const r = 3.3 + Math.sin(a * 3) * 0.18 + (Math.random() - 0.5) * 0.12;
    pos[i*3]   = Math.cos(a) * r;
    pos[i*3+1] = 0.15 + Math.sin(a * 2) * 0.12 + (Math.random() - 0.5) * 0.08;
    pos[i*3+2] = Math.sin(a) * r;
    c.setHSL(0.11 + Math.sin(a) * 0.04, 0.65, 0.5 + Math.random() * 0.25);
    col[i*3] = c.r; col[i*3+1] = c.g; col[i*3+2] = c.b;
    sz[i] = 0.03 + Math.random() * 0.05;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  haloRing = new THREE.Points(g, makeParticleMaterial());
  cakeGroup.add(haloRing);
}

function buildDoubleHalo() {
  const N = 600;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const sz  = new Float32Array(N);
  const c = new THREE.Color();

  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const r = 4.2 + Math.sin(a * 5) * 0.1 + (Math.random() - 0.5) * 0.15;
    pos[i*3]   = Math.cos(a) * r;
    pos[i*3+1] = 1.5 + Math.sin(a * 3) * 0.2 + (Math.random() - 0.5) * 0.1;
    pos[i*3+2] = Math.sin(a) * r;
    c.setHSL(0.08 + Math.sin(a * 2) * 0.05, 0.5, 0.55 + Math.random() * 0.2);
    col[i*3] = c.r; col[i*3+1] = c.g; col[i*3+2] = c.b;
    sz[i] = 0.025 + Math.random() * 0.04;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  const ring2 = new THREE.Points(g, makeParticleMaterial());
  ring2.userData.baseY = 1.5;
  cakeGroup.add(ring2);
}

// ============================================================
//  文字粒子生成（名字 / 年龄）
// ============================================================
function createTextParticles(text, options) {
  const {
    y = 5,
    scale = 0.012,
    color = 0xffd89b,
    fontSize = 120,
    fontWeight = 'bold',
    fontFamily = "'Playfair Display', Georgia, serif"
  } = options;

  const canvas = document.getElementById('textCanvas');
  const ctx = canvas.getContext('2d');

  // 测量文字宽度
  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  const metrics = ctx.measureText(text);
  const textWidth = Math.ceil(metrics.width) + 40;
  const textHeight = fontSize + 40;

  canvas.width = textWidth;
  canvas.height = textHeight;

  ctx.fillStyle = '#fff';
  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, textWidth / 2, textHeight / 2);

  const imageData = ctx.getImageData(0, 0, textWidth, textHeight);
  const data = imageData.data;

  const points = [];
  const step = 4; // 采样间隔

  for (let py = 0; py < textHeight; py += step) {
    for (let px = 0; px < textWidth; px += step) {
      const idx = (py * textWidth + px) * 4;
      if (data[idx + 3] > 128) {
        points.push({
          x: (px - textWidth / 2) * scale,
          y: (textHeight / 2 - py) * scale
        });
      }
    }
  }

  if (points.length === 0) return null;

  const N = points.length;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const sz  = new Float32Array(N);
  const off = new Float32Array(N);
  const c = new THREE.Color(color);

  for (let i = 0; i < N; i++) {
    pos[i*3]   = points[i].x;
    pos[i*3+1] = y + points[i].y;
    pos[i*3+2] = (Math.random() - 0.5) * 0.3;

    // 颜色渐变（中心亮，边缘稍暗）
    const brightness = 0.7 + Math.random() * 0.3;
    col[i*3]   = c.r * brightness;
    col[i*3+1] = c.g * brightness;
    col[i*3+2] = c.b * brightness;

    sz[i] = 0.035 + Math.random() * 0.03;
    off[i] = Math.random() * Math.PI * 2;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  g.setAttribute('offset', new THREE.BufferAttribute(off, 1));

  const pointsObj = new THREE.Points(g, makeTextParticleMaterial());
  pointsObj.userData.baseY = y;
  return pointsObj;
}

// ============================================================
//  生日信息计算
// ============================================================
function calculateBirthdayInfo(birthdayStr) {
  if (!birthdayStr) return { age: 0, zodiac: '', isBirthday: false };

  const birth = new Date(birthdayStr);
  const now = new Date();

  let age = now.getFullYear() - birth.getFullYear();
  const monthDiff = now.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) {
    age--;
  }

  // 星座
  const m = birth.getMonth() + 1;
  const d = birth.getDate();
  let zodiac = '';
  for (const z of ZODIAC) {
    if ((m === z.start[0] && d >= z.start[1]) || (m === z.end[0] && d <= z.end[1])) {
      zodiac = z.name;
      break;
    }
  }

  // 是否今天生日
  const isBirthday = (now.getMonth() === birth.getMonth() && now.getDate() === birth.getDate());

  return { age, zodiac, isBirthday };
}

// ============================================================
//  表单提交
// ============================================================
function handleSubmit() {
  const nameInput = document.getElementById('nameInput');
  const dateInput = document.getElementById('dateInput');
  const name = nameInput.value.trim();
  const birthday = dateInput.value;

  if (!name) {
    nameInput.style.borderColor = 'rgba(255, 100, 100, 0.5)';
    nameInput.focus();
    return;
  }

  userData.name = name;
  userData.birthday = birthday;

  const info = calculateBirthdayInfo(birthday);
  userData.age = info.age;
  userData.zodiac = info.zodiac;

  // 更新UI
  document.querySelector('.greeting .name').textContent = name;

  const infoEl = document.querySelector('.birthday-info');
  let infoHTML = '';
  if (info.age > 0) {
    infoHTML += `<span class="age">${info.age} 岁</span>`;
  }
  if (info.zodiac) {
    if (infoHTML) infoHTML += '<span class="dot"></span>';
    infoHTML += `<span>${info.zodiac}</span>`;
  }
  if (info.isBirthday) {
    if (infoHTML) infoHTML += '<span class="dot"></span>';
    infoHTML += '<span style="color:#ffd89b">今天是你的生日</span>';
  }
  infoEl.innerHTML = infoHTML;

  // 隐藏输入界面
  document.getElementById('introScreen').classList.add('hidden');
  document.getElementById('loader').classList.remove('hidden');

  // 在用户点击的同步上下文中预初始化音频（浏览器自动播放策略要求）
  if (!songAudioContext) {
    try {
      songAudioContext = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {}
  }
  if (songAudioContext && songAudioContext.state === 'suspended') {
    songAudioContext.resume();
  }

  // 延迟生成名字粒子（等场景稳定）
  setTimeout(() => {
    // 名字粒子文字
    if (nameParticles) {
      scene.remove(nameParticles);
      nameParticles.geometry.dispose();
    }
    nameParticles = createTextParticles(name, {
      y: 4.8,
      scale: 0.014,
      color: 0xffd89b,
      fontSize: 100,
      fontWeight: 'bold'
    });
    if (nameParticles) scene.add(nameParticles);

    // 年龄数字粒子
    if (ageParticles) {
      scene.remove(ageParticles);
      ageParticles.geometry.dispose();
    }
    if (info.age > 0 && info.age < 100) {
      ageParticles = createTextParticles(info.age.toString(), {
        y: 3.8,
        scale: 0.01,
        color: 0xffb060,
        fontSize: 80,
        fontWeight: 'bold'
      });
      if (ageParticles) scene.add(ageParticles);
    }

    document.getElementById('loader').classList.add('hidden');
    document.querySelector('.overlay').classList.add('visible');

    // 自动播放生日歌
    setTimeout(() => playSong(), 300);
  }, 600);
}

// ============================================================
//  吹蜡烛（麦克风检测）
// ============================================================
function toggleCandles() {
  if (!candlesLit) {
    // 重新点燃
    relightCandles();
    return;
  }
  // 显示麦克风弹窗，等待吹气
  showMicModal();
}

function blowOutCandles() {
  flameSystems.forEach(sys => {
    sys.lit = false;
    sys.smokeTimer = 0;
    for (let i = 0; i < sys.N; i++) {
      sys.vel[i].x += (Math.random() - 0.5) * 0.9;
      sys.vel[i].y += 0.3 + Math.random() * 0.6;
      sys.vel[i].z += (Math.random() - 0.5) * 0.9;
    }
  });
  candlesLit = false;
  document.getElementById('blowBtn').textContent = '重 新 点 燃';

  // 放烟花！
  setTimeout(() => launchFireworkShow(), 400);
}

function relightCandles() {
  flameSystems.forEach(sys => {
    sys.lit = true;
    sys.smokeTimer = 0;
    for (let i = 0; i < sys.N; i++) {
      resetFlameParticle(i, sys.baseX, sys.baseY, sys.baseZ, sys.pos, sys.vel, sys.life, sys.age);
    }
  });
  candlesLit = true;
  document.getElementById('blowBtn').textContent = '吹 灭 蜡 烛';
}

// ============================================================
//  重置（回到输入界面）
// ============================================================
function resetAll() {
  document.getElementById('introScreen').classList.remove('hidden');
  document.querySelector('.overlay').classList.remove('visible');
  if (nameParticles) {
    scene.remove(nameParticles);
    nameParticles = null;
  }
  if (ageParticles) {
    scene.remove(ageParticles);
    ageParticles = null;
  }
}

// ============================================================
//  事件
// ============================================================
function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
}

// ============================================================
//  动画循环
// ============================================================
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.getElapsedTime();

  // 更新所有粒子材质时间
  for (let i = 0; i < allParticleMaterials.length; i++) {
    allParticleMaterials[i].uniforms.time.value = time;
  }

  // 蛋糕浮动
  cakeGroup.position.y = Math.sin(time * 0.6) * 0.15;
  cakeGroup.rotation.y = Math.sin(time * 0.2) * 0.15;

  // 光环旋转
  if (haloRing) haloRing.rotation.y = time * 0.12;

  // 名字粒子缓慢浮动
  if (nameParticles) {
    nameParticles.position.y = Math.sin(time * 0.5) * 0.1;
    nameParticles.rotation.y = Math.sin(time * 0.15) * 0.1;
  }
  if (ageParticles) {
    ageParticles.position.y = Math.sin(time * 0.5 + 1) * 0.08;
  }

  updateFlames(dt, time);
  updateBubbles(dt, time);
  updateConfetti(dt, time);
  updateFireworks(dt, time);

  if (ambientStars) ambientStars.rotation.y = time * 0.01;
  if (midParticles) midParticles.rotation.y = time * 0.025;
  if (nearDust) {
    nearDust.rotation.y = time * 0.015;
    nearDust.position.y = Math.sin(time * 0.3) * 0.2;
  }

  controls.update();
  composer.render();
}

// ============================================================
//  麦克风吹气检测
// ============================================================
function showMicModal() {
  document.getElementById('micModal').classList.add('visible');
  document.getElementById('micStatus').textContent = '正在请求麦克风权限...';
  document.getElementById('micLevelFill').style.width = '0%';
  document.getElementById('micCancel').textContent = '取消';
  startMicDetection();
}

function hideMicModal() {
  document.getElementById('micModal').classList.remove('visible');
  stopMicDetection();
}

async function startMicDetection() {
  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    micAudioContext = new (window.AudioContext || window.webkitAudioContext)();
    if (micAudioContext.state === 'suspended') await micAudioContext.resume();
    micAnalyser = micAudioContext.createAnalyser();
    micAnalyser.fftSize = 512;
    const source = micAudioContext.createMediaStreamSource(micStream);
    source.connect(micAnalyser);
    micListening = true;
    micBlowFrames = 0;
    document.getElementById('micStatus').textContent = '请对着麦克风吹气...';
    document.getElementById('micCancel').textContent = '取消';
    micDetectLoop();
  } catch (e) {
    // 麦克风不可用（file:// 协议、无权限、无设备等），不自动吹灭
    micListening = false;
    document.getElementById('micStatus').textContent = '麦克风不可用，请点击下方按钮直接吹灭';
    document.getElementById('micLevelFill').style.width = '0%';
    document.getElementById('micCancel').textContent = '直接吹灭蜡烛';
  }
}

function stopMicDetection() {
  micListening = false;
  if (micStream) { micStream.getTracks().forEach(t => t.stop()); micStream = null; }
  if (micAudioContext) { micAudioContext.close(); micAudioContext = null; }
  micAnalyser = null;
}

function micDetectLoop() {
  if (!micListening || !micAnalyser) return;
  const dataArray = new Uint8Array(micAnalyser.frequencyBinCount);
  micAnalyser.getByteFrequencyData(dataArray);
  let lowSum = 0;
  for (let i = 0; i < 30; i++) lowSum += dataArray[i];
  const lowAvg = lowSum / 30;
  let totalSum = 0;
  for (let i = 0; i < dataArray.length; i++) totalSum += dataArray[i];
  const avgVol = totalSum / dataArray.length;
  const level = Math.min(100, (lowAvg / 150) * 100);
  document.getElementById('micLevelFill').style.width = level + '%';
  if (lowAvg > 60 && avgVol > 35) {
    micBlowFrames++;
    if (micBlowFrames > 8) {
      document.getElementById('micStatus').textContent = '检测到吹气！';
      stopMicDetection();
      setTimeout(() => { hideMicModal(); blowOutCandles(); }, 500);
      return;
    }
  } else {
    micBlowFrames = Math.max(0, micBlowFrames - 1);
  }
  requestAnimationFrame(micDetectLoop);
}

// ============================================================
//  生日歌（Web Audio 合成）
// ============================================================
const SONG_NOTES = [
  { f: 392.00, d: 0.35 }, { f: 392.00, d: 0.15 }, { f: 440.00, d: 0.5 },
  { f: 392.00, d: 0.5 }, { f: 523.25, d: 0.5 }, { f: 493.88, d: 1.0 },
  { f: 392.00, d: 0.35 }, { f: 392.00, d: 0.15 }, { f: 440.00, d: 0.5 },
  { f: 392.00, d: 0.5 }, { f: 587.33, d: 0.5 }, { f: 523.25, d: 1.0 },
  { f: 392.00, d: 0.35 }, { f: 392.00, d: 0.15 }, { f: 783.99, d: 0.5 },
  { f: 659.25, d: 0.5 }, { f: 523.25, d: 0.5 }, { f: 493.88, d: 0.5 },
  { f: 440.00, d: 1.0 },
  { f: 698.46, d: 0.35 }, { f: 698.46, d: 0.15 }, { f: 659.25, d: 0.5 },
  { f: 523.25, d: 0.5 }, { f: 587.33, d: 0.5 }, { f: 523.25, d: 1.2 }
];

function toggleSong() {
  if (songPlaying) stopSong();
  else playSong();
}

function playSong() {
  // 先停掉之前的，避免重叠
  if (songPlaying) stopSong();
  if (!songAudioContext) {
    try {
      songAudioContext = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) { return; }
  }
  if (songAudioContext.state === 'suspended') songAudioContext.resume();
  const ctx = songAudioContext;
  songPlaying = true;

  const startT = ctx.currentTime + 0.15;
  let t = startT;
  SONG_NOTES.forEach(note => {
    playSongNote(note.f, t, note.d, ctx);
    t += note.d * 0.92;
  });

  const total = t - startT;
  const to = setTimeout(() => { songPlaying = false; }, total * 1000 + 200);
  songTimeouts.push(to);
}

function playSongNote(freq, startTime, duration, ctx) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  osc2.type = 'sine';
  osc2.frequency.value = freq * 2;
  // 主音音量加大
  gain.gain.setValueAtTime(0, startTime);
  gain.gain.linearRampToValueAtTime(0.35, startTime + 0.03);
  gain.gain.linearRampToValueAtTime(0.25, startTime + duration * 0.5);
  gain.gain.linearRampToValueAtTime(0, startTime + duration);
  // 泛音
  gain2.gain.setValueAtTime(0, startTime);
  gain2.gain.linearRampToValueAtTime(0.08, startTime + 0.03);
  gain2.gain.linearRampToValueAtTime(0, startTime + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc2.connect(gain2);
  gain2.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + duration);
  osc2.start(startTime);
  osc2.stop(startTime + duration);
}

function stopSong() {
  songTimeouts.forEach(to => clearTimeout(to));
  songTimeouts = [];
  if (songAudioContext) { songAudioContext.close(); songAudioContext = null; }
  songPlaying = false;
}

// ============================================================
//  烟花系统（真实感粒子爆炸）
// ============================================================
function initFireworkSystem() {
  const pos = new Float32Array(MAX_FW_PARTICLES * 3);
  const col = new Float32Array(MAX_FW_PARTICLES * 3);
  const sz  = new Float32Array(MAX_FW_PARTICLES);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
  g.setDrawRange(0, 0);
  fireworkSystem = new THREE.Points(g, makeParticleMaterial());
  scene.add(fireworkSystem);
}

function spawnRocket(x, targetY, color) {
  fireworkRockets.push({
    x, y: -2, z: (Math.random() - 0.5) * 0.5,
    vx: (Math.random() - 0.5) * 0.5, vy: 9 + Math.random() * 2.5,
    targetY, color, trail: [], exploded: false
  });
}

function explodeRocket(rocket) {
  const count = 220 + Math.floor(Math.random() * 180);
  const type = Math.random();
  const c = new THREE.Color(rocket.color);
  for (let i = 0; i < count; i++) {
    let vx, vy, vz;
    const speed = 2.5 + Math.random() * 4;
    if (type < 0.6) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      vx = Math.sin(phi) * Math.cos(theta) * speed;
      vy = Math.cos(phi) * speed;
      vz = Math.sin(phi) * Math.sin(theta) * speed;
    } else if (type < 0.82) {
      const theta = Math.random() * Math.PI * 2;
      vx = Math.cos(theta) * speed * 1.3;
      vy = (Math.random() - 0.5) * 0.8;
      vz = Math.sin(theta) * speed * 1.3;
    } else {
      const theta = Math.random() * Math.PI * 2;
      const ring = Math.random() > 0.5 ? 1.2 : 0.6;
      vx = Math.cos(theta) * speed * ring;
      vy = (Math.random() - 0.5) * 1.2;
      vz = Math.sin(theta) * speed * ring;
    }
    const pc = c.clone();
    pc.offsetHSL((Math.random() - 0.5) * 0.05, 0, (Math.random() - 0.5) * 0.1);
    fireworkParticles.push({
      type: 'spark', x: rocket.x, y: rocket.y, z: rocket.z,
      vx, vy, vz, gravity: 1.6, drag: 0.975,
      life: 1, decay: 0.35 + Math.random() * 0.45,
      size: 0.05 + Math.random() * 0.055, color: pc.getHex(),
      flicker: Math.random() * Math.PI * 2
    });
  }
  for (let i = 0; i < 40; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const speed = 0.8 + Math.random() * 2;
    fireworkParticles.push({
      type: 'ember', x: rocket.x, y: rocket.y, z: rocket.z,
      vx: Math.sin(phi) * Math.cos(theta) * speed,
      vy: Math.cos(phi) * speed,
      vz: Math.sin(phi) * Math.sin(theta) * speed,
      gravity: 0.6, drag: 0.985, life: 1,
      decay: 0.12 + Math.random() * 0.12,
      size: 0.025 + Math.random() * 0.025, color: 0xff5500,
      flicker: Math.random() * Math.PI * 2
    });
  }
  playFireworkBoom();
}

function updateFireworks(dt, time) {
  if (!fireworkSystem) return;
  for (let i = fireworkRockets.length - 1; i >= 0; i--) {
    const r = fireworkRockets[i];
    r.x += r.vx * dt; r.y += r.vy * dt; r.vy -= 2.5 * dt;
    r.trail.push({ x: r.x, y: r.y, z: r.z, life: 1 });
    if (r.trail.length > 20) r.trail.shift();
    r.trail.forEach(t => t.life -= 0.06);
    if (r.y >= r.targetY || r.vy <= 1.5) {
      explodeRocket(r);
      fireworkRockets.splice(i, 1);
    }
  }
  for (let i = fireworkParticles.length - 1; i >= 0; i--) {
    const p = fireworkParticles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vy -= p.gravity * dt; p.vx *= p.drag; p.vz *= p.drag;
    p.life -= p.decay * dt; p.flicker += dt * 9;
    if (p.life <= 0) fireworkParticles.splice(i, 1);
  }
  let wi = 0;
  const posArr = fireworkSystem.geometry.attributes.position.array;
  const colArr = fireworkSystem.geometry.attributes.color.array;
  const szArr = fireworkSystem.geometry.attributes.size.array;
  const tmpC = new THREE.Color();
  fireworkRockets.forEach(r => {
    if (wi < MAX_FW_PARTICLES) {
      posArr[wi*3] = r.x; posArr[wi*3+1] = r.y; posArr[wi*3+2] = r.z;
      colArr[wi*3] = 1; colArr[wi*3+1] = 0.95; colArr[wi*3+2] = 0.8;
      szArr[wi] = 0.14; wi++;
    }
    r.trail.forEach(t => {
      if (t.life > 0 && wi < MAX_FW_PARTICLES) {
        posArr[wi*3] = t.x; posArr[wi*3+1] = t.y; posArr[wi*3+2] = t.z;
        const inten = t.life * 0.8;
        colArr[wi*3] = 1 * inten; colArr[wi*3+1] = 0.65 * inten; colArr[wi*3+2] = 0.25 * inten;
        szArr[wi] = 0.05 * t.life; wi++;
      }
    });
  });
  fireworkParticles.forEach(p => {
    if (wi >= MAX_FW_PARTICLES) return;
    posArr[wi*3] = p.x; posArr[wi*3+1] = p.y; posArr[wi*3+2] = p.z;
    tmpC.setHex(p.color);
    let r, g, b;
    if (p.type === 'ember') {
      const flick = Math.sin(p.flicker) * 0.3 + 0.7;
      r = tmpC.r * p.life * flick;
      g = tmpC.g * p.life * flick * 0.5;
      b = tmpC.b * p.life * flick * 0.2;
    } else {
      if (p.life > 0.65) {
        const t = (p.life - 0.65) / 0.35;
        r = tmpC.r + (1 - tmpC.r) * t;
        g = tmpC.g + (1 - tmpC.g) * t;
        b = tmpC.b + (1 - tmpC.b) * t;
      } else if (p.life > 0.25) {
        r = tmpC.r; g = tmpC.g; b = tmpC.b;
      } else {
        const t = p.life / 0.25;
        r = tmpC.r * t; g = tmpC.g * t * 0.45; b = tmpC.b * t * 0.2;
      }
      const flick = Math.sin(p.flicker) * 0.18 + 0.82;
      const alpha = p.life * flick;
      r *= alpha; g *= alpha; b *= alpha;
    }
    colArr[wi*3] = r; colArr[wi*3+1] = g; colArr[wi*3+2] = b;
    szArr[wi] = p.size * (0.4 + p.life * 0.6);
    wi++;
  });
  fireworkSystem.geometry.setDrawRange(0, wi);
  fireworkSystem.geometry.attributes.position.needsUpdate = true;
  fireworkSystem.geometry.attributes.color.needsUpdate = true;
  fireworkSystem.geometry.attributes.size.needsUpdate = true;
}

function launchFireworkShow() {
  const colors = [0xff3333, 0x33ff66, 0x3377ff, 0xff33ff, 0xffff33, 0xff8833, 0x33ffff, 0xff6699, 0x99ff33, 0xffaa00];
  let count = 0; const total = 16;
  function launch() {
    if (count >= total) return;
    const x = (Math.random() - 0.5) * 14;
    const targetY = 4.5 + Math.random() * 4;
    const color = colors[Math.floor(Math.random() * colors.length)];
    spawnRocket(x, targetY, color);
    count++;
    setTimeout(launch, 220 + Math.random() * 450);
  }
  launch();
}

function playFireworkBoom() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const noise = ctx.createBufferSource();
    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2);
    noise.buffer = noiseBuf;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.15;
    noise.connect(noiseGain); noiseGain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(80, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(30, ctx.currentTime + 0.3);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 0.4);
    noise.start(); noise.stop(ctx.currentTime + 0.3);
    setTimeout(() => ctx.close(), 600);
  } catch (e) {}
}

// ============================================================
//  启动
// ============================================================
window.addEventListener('DOMContentLoaded', () => {
  initScene();

  document.getElementById('submitBtn').addEventListener('click', handleSubmit);
  document.getElementById('blowBtn').addEventListener('click', toggleCandles);
  document.getElementById('resetBtn').addEventListener('click', resetAll);
  document.getElementById('micCancel').addEventListener('click', () => {
    const wasListening = micListening;
    hideMicModal();
    // 麦克风可用时=取消，不吹灭；麦克风不可用时=直接吹灭
    if (!wasListening && candlesLit) blowOutCandles();
  });

  // 回车提交
  document.getElementById('dateInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleSubmit();
  });
  document.getElementById('nameInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') document.getElementById('dateInput').focus();
  });
});
