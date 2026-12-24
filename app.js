import {
  FilesetResolver,
  HandLandmarker,
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3";

/* ==========================================================================
 * 1. KONFIGURASI UTAMA & MEDIAPIPE
 * ========================================================================== */
const WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task";

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const HOLD_MS = 360;      // Debounce gestur statis agar tidak berkedip
const SPIN_HOLD_MS = 120; // Debounce singkat setelah gerakan telunjuk berputar terdeteksi
const GRACE_MS = 180;     // Toleransi 1-2 frame deteksi hilang
const TIER_COUNT = 6;     // Jumlah tingkat ranting cemara

const TREE_EDGE_CHARS = "#%@*";
const TREE_MID_CHARS = "*%+=";
const TREE_DEEP_CHARS = "=+-:";
const TREE_SHADOW_CHARS = ":-..";
const RING_CHARS = ["=", "=", "-", "=", "=", "~"];
const STAR_GLYPHS = ["·", ".", "*", "+"];

// Rusa Rudolph melompat menghadap kiri (4 frame x 17x13).
// '*' tanduk/ekor/kuku, 'R' hidung merah, 'o' mata, 'S' syal merah,
// 'B' lonceng emas, '#' outline cerah, '+'/'=' isi badan.
const REINDEER_POSES = [
  [
    "  * *   * *      ",
    "   **   **       ",
    "    *  *         ",
    "  #####          ",
    "R#o####          ",
    "  ######         ",
    "    ##SSS        ",
    "    #B######*    ",
    "   #+++++++++#   ",
    "  #===========#  ",
    " * /       \\  *  ",
    "  *         \\    ",
    "             *   ",
  ],
  [
    "  * *   * *      ",
    "   **   **       ",
    "    *  *         ",
    "  #####          ",
    "R#o####          ",
    "  ######         ",
    "    ##SSSS  *    ",
    "    #B######     ",
    "   #+++++++++#   ",
    "  #===========#  ",
    " * /         \\ * ",
    "* /           \\ *",
    "                 ",
  ],
  [
    "  * *   * *      ",
    "   **   **       ",
    "    *  *         ",
    "  #####          ",
    "R#o####          ",
    "  ######         ",
    "    ##SSS        ",
    "    #B######*    ",
    "   #+++++++++#   ",
    "  #===========#  ",
    "   |         /   ",
    "   |        *    ",
    "   *             ",
  ],
  [
    "                 ",
    "  * *   * *      ",
    "   **   **       ",
    "    *  *         ",
    "  #####          ",
    "R#o####          ",
    "  ######         ",
    "    ##SSS        ",
    "    #B######*    ",
    "   #+++++++++#   ",
    "  #===========#  ",
    "    \\      /     ",
    "     *    *      ",
  ],
];

// Kado 3D ASCII mengorbit mulus di sekitar dasar pohon (angle tersebar merata 0..2PI)
const GIFT_SPECS = [
  { angle: 0.35, dist: 0.74, fw: 7, h: 4, box: "#9a5ce6", mid: "#7942bd", shade: "#4d277d", top: "#bc85ff", ribbon: "#7df0ff" },
  { angle: 1.32, dist: 0.66, fw: 7, h: 5, box: "#34b37c", mid: "#24865b", shade: "#16573b", top: "#52d49a", ribbon: "#e4f8b8" },
  { angle: 2.15, dist: 0.64, fw: 9, h: 6, box: "#cc4454", mid: "#9c2d3c", shade: "#641a26", top: "#ea6475", ribbon: "#f2cd68" },
  { angle: 3.45, dist: 0.72, fw: 7, h: 5, box: "#447ee8", mid: "#305db5", shade: "#1d3b7d", top: "#6ca0ff", ribbon: "#f6b4e2" },
  { angle: 4.95, dist: 0.70, fw: 7, h: 4, box: "#e5ac3f", mid: "#b88427", shade: "#7d5614", top: "#ffca64", ribbon: "#ff5a6e" },
];

/* ==========================================================================
 * 2. REFERENSI DOM & STATE
 * ========================================================================== */
const webcam = document.getElementById("webcam");
const skeletonCanvas = document.getElementById("skeletonCanvas");
const skeletonCtx = skeletonCanvas.getContext("2d");
const asciiCanvas = document.getElementById("asciiCanvas");
const ctx = asciiCanvas.getContext("2d");
const startCamBtn = document.getElementById("startCamBtn");
const cameraPlaceholder = document.getElementById("cameraPlaceholder");
const holdFill = document.getElementById("holdFill");
const namePrompt = document.getElementById("namePrompt");
const recipientNameInput = document.getElementById("recipientNameInput");

let recipientName = (() => {
  const raw = new URLSearchParams(location.search).get("nama") || "";
  return raw.trim().slice(0, 28);
})();
if (recipientNameInput) {
  recipientNameInput.value = recipientName;
}

function getFinaleTitle() {
  return recipientName ? `Selamat Natal, ${recipientName}!` : "Selamat Natal!";
}

function setRecipientName(raw) {
  const clean = typeof raw === "string" ? raw.trim().slice(0, 28) : "";
  recipientName = clean;
  if (recipientNameInput && recipientNameInput.value.trim().slice(0, 28) !== clean) {
    recipientNameInput.value = clean;
  }
  invalidateStoryLayoutCache();
}

// Offscreen bloom layer (1/3 resolusi) untuk glow lembut tanpa shadowBlur per sel
const bloomCanvas = document.createElement("canvas");
const bloomCtx = bloomCanvas.getContext("2d");
const bloomBlurCanvas = document.createElement("canvas");
const bloomBlurCtx = bloomBlurCanvas.getContext("2d");
let bloomW = 1;
let bloomH = 1;
let canFilter = false;
try {
  canFilter = "filter" in bloomBlurCtx;
} catch (_) {
  canFilter = false;
}

const state = {
  seedActive: false,
  seedProgress: 0,
  groundActive: false,
  groundProgress: 0,
  rippleTime: 0,
  building: false,
  treeProgress: 0,
  star: false,
  starProgress: 0,
  partyLights: false,
  partyAlpha: 0,
  gifts: false,
  giftsProgress: 0,
  reindeer: false,
  reindeerAlpha: 0,
  reindeerOrbit: 0.55,
  twoPalmsArmed: true,
  time: 0,
  beat: 0,
  bass: 0,
  chimePulse: 0,
};

const story = {
  step: 0, // 0: tunggu kamera, 1..6: pose bertahap, 7: ucapan Natal
  phase: "prompt", // "prompt" | "cooldown" | "finale"
  cooldown: 0,
  waitTreeDone: false,
  alpha: 0.05,
  poseOpen: false,
  poseStep: 0,
};

function syncPoseDropdownForStep() {
  if (story.poseStep !== story.step) {
    story.poseStep = story.step;
    story.poseOpen = false;
  }
}

const gestureHold = {
  current: null,
  startedAt: 0,
  lastSeen: 0,
  activated: false,
};

const DETECT_INTERVAL_MS = 55; // ~18 Hz agar main thread punya napas penuh untuk render 60 FPS
let handLandmarker = null;
let handWorker = null;
let workerReady = false;
let workerBusy = false;
let workerFrames = 0;
let workerDelegate = null;
let cameraRunning = false;
let cameraConnecting = false;
let cameraStream = null;
let lastVideoTime = -1;
let lastDetectAt = 0;
let smoothedHands = [];
let hadSkeleton = false;

// Layout & grid metrics
let viewW = 400;
let viewH = 600;
let camW = 300;
let camH = 200;
let gridCols = 68;
let gridRows = 54;
let cellW = 6;
let cellH = 9;
let colX = new Float32Array(1);
let rowY = new Float32Array(1);

// Reusable Z-Buffer ASCII Grid
let zBuf = [];

// Precomputed stars, ornaments, particles
const stars = [];
const treeOrnaments = [];
const partyBulbs = [];
const buildParticles = [];
const reindeerTrail = [];
let reindeerEmitAcc = 0;
const sprinkleSnow = [];
const snowEmitters = [];
let prevSprinkleHands = [];
let snowSprinkleLastSeen = 0;
const SPRINKLE_MAX_PARTICLES = 140;
const SPRINKLE_GLYPHS = ["*", "❄", "✦", "+", "·"];
const SPIRAL_TURNS = 5.2;

// Audio state (BGM default Mariah Carey + SFX gestur 1-5 + optional MP3 upload)
const BGM_DEFAULT_SRC = encodeURI("./Mariah Carey  - All I Want For Christmas Is You_[cut_104sec].mp3");
const SFX_CONFIG = {
  ground: {
    src: encodeURI("./sfx/magic-spell-descending-glissando-brukowskij-short-spectrasound-descending-gliss-1-0m05s.mp3"),
    volume: 0.55,
  },
  build: {
    src: encodeURI("./sfx/chisper-whoosh-magic-sparkle-641747.mp3"),
    volume: 0.65,
  },
  lights: {
    src: encodeURI("./sfx/vadim_makes_sound-fantasy-healing-spell-soft-magic-chime-2-546564.mp3"),
    volume: 0.60,
  },
  gifts: {
    src: encodeURI("./sfx/organic-pop-roy-s-noise-1-00-02.mp3"),
    volume: 0.68,
  },
  reindeer: {
    src: encodeURI("./sfx/santas-sleigh-flyby-magical-christmas-transition-flow-state-christmas-santa-passing-by-1-0m07s.mp3"),
    volume: 0.66,
  },
};

let audioCtx = null;
let chimeTimer = null;
let chimePlaying = false;
let defaultBgmAudio = null;
let mp3Audio = null;
let mp3Source = null;
let analyser = null;
let bgmGain = null;
let freqData = null;
const bgmSourceMap = new WeakMap();
const sfxPool = Object.create(null);
let lastSfxKey = null;
let lastSfxSrc = null;
let userPausedBgm = false;
let bgmAutoStarted = false;

/* ==========================================================================
 * 3. UTILITAS & TABEL PRECOMPUTE
 * ========================================================================== */
function hash2D(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t) {
  const u = 1 - t;
  return 1 - u * u * u;
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

// Noise statis 4096 nilai (menggantikan hash Math.sin per sampel per frame)
const NOISE = new Float32Array(4096);
for (let i = 0; i < NOISE.length; i++) {
  NOISE[i] = hash2D(i * 0.173, i * 0.311);
}

// LUT warna hijau cemara: 16 level (bayangan pinus dalam → zamrud hidup → highlight mint-frost)
const TREE_LUT = (() => {
  const stops = [
    [0.00, 10, 30, 22],
    [0.20, 18, 56, 36],
    [0.42, 34, 102, 58],
    [0.64, 56, 152, 86],
    [0.82, 92, 198, 122],
    [0.93, 138, 228, 158],
    [1.00, 198, 246, 214],
  ];
  const lut = [];
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    let a = stops[0];
    let b = stops[stops.length - 1];
    for (let k = 0; k < stops.length - 1; k++) {
      if (t >= stops[k][0] && t <= stops[k + 1][0]) {
        a = stops[k];
        b = stops[k + 1];
        break;
      }
    }
    const f = b[0] === a[0] ? 0 : (t - a[0]) / (b[0] - a[0]);
    const r = Math.round(a[1] + (b[1] - a[1]) * f);
    const g = Math.round(a[2] + (b[2] - a[2]) * f);
    const bl = Math.round(a[3] + (b[3] - a[3]) * f);
    lut.push(`rgb(${r},${g},${bl})`);
  }
  return lut;
})();

// LUT warna cincin dial salju-perak (6 level kecerahan)
const RING_LUT = (() => {
  const lut = [];
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const r = Math.round(136 + 112 * t);
    const g = Math.round(144 + 106 * t);
    const b = Math.round(162 + 93 * t);
    lut.push(`rgb(${r},${g},${b})`);
  }
  return lut;
})();

// LUT warna gelombang salju putih (6 tingkat: perak lembut -> putih salju)
const RIPPLE_LUT = [
  "rgb(186,194,208)",
  "rgb(206,214,226)",
  "rgb(224,230,240)",
  "rgb(238,243,250)",
  "rgb(248,251,255)",
  "rgb(255,255,255)",
];

// LUT warna salju tabur finale (21 bucket alpha) agar tetap ringan di 60 FPS
const SPRINKLE_LUT = (() => {
  const white = [];
  const ice = [];
  for (let i = 0; i <= 20; i++) {
    const a = i / 20;
    white.push(`rgba(255,255,255,${a.toFixed(2)})`);
    ice.push(`rgba(206,238,255,${(a * 0.92).toFixed(2)})`);
  }
  return { white, ice };
})();

// LUT warna rusa (21 bucket alpha) agar tidak membuat string tiap sel tiap frame
const DEER_LUT = (() => {
  const white = [];
  const blue = [];
  const dark = [];
  const nose = [];
  const scarf = [];
  const bell = [];
  for (let i = 0; i <= 20; i++) {
    const a = i / 20;
    white.push(`rgba(244,251,255,${a.toFixed(2)})`);
    blue.push(`rgba(156,204,232,${(a * 0.96).toFixed(2)})`);
    dark.push(`rgba(8,18,26,${a.toFixed(2)})`);
    nose.push(`rgba(255,58,94,${a.toFixed(2)})`);
    scarf.push(`rgba(234,62,88,${a.toFixed(2)})`);
    bell.push(`rgba(255,212,96,${a.toFixed(2)})`);
  }
  return { white, blue, dark, nose, scarf, bell };
})();

// LUT lampu pelangi: 36 hue x 2 terang x 5 alpha = 360 string siap pakai
const LIGHT_LUT = (() => {
  const hues = 36;
  const lums = [60, 76];
  const alphas = [0.46, 0.64, 0.80, 0.92, 1.0];
  const table = [];
  for (let h = 0; h < hues; h++) {
    const hue = Math.round((h / hues) * 360);
    for (let l = 0; l < lums.length; l++) {
      for (let a = 0; a < alphas.length; a++) {
        table.push(`hsla(${hue},100%,${lums[l]}%,${alphas[a]})`);
      }
    }
  }
  return table;
})();

function lightColor(hueNorm, lumIdx, alpha) {
  const h = Math.min(35, Math.floor(hueNorm * 36));
  const a = Math.min(4, Math.floor(alpha * 5));
  return LIGHT_LUT[(h * 2 + lumIdx) * 5 + a];
}

function initStars() {
  stars.length = 0;
  for (let i = 0; i < 210; i++) {
    stars.push({
      x: Math.random(),
      y: Math.random(),
      depth: 0.35 + Math.random() * 0.9,
      speed: 0.008 + Math.random() * 0.03,
      sway: Math.random() * Math.PI * 2,
      glyph: STAR_GLYPHS[i % STAR_GLYPHS.length],
      alpha: 0.35 + Math.random() * 0.65,
    });
  }
}

function initOrnaments() {
  treeOrnaments.length = 0;
  partyBulbs.length = 0;
  const palette = [
    "#ff4d6a", "#ffd166", "#ff8fb3", "#fff3b0",
    "#ff5ca8", "#7df9ff", "#ff6b3d", "#c77dff",
  ];
  for (let i = 0; i < 26; i++) {
    // Sebar merata di sepanjang tinggi pohon (lebih rapat di bawah)
    const h = 0.06 + Math.pow(Math.random(), 0.85) * 0.86;
    treeOrnaments.push({
      h,
      angle: Math.random() * Math.PI * 2,
      phase: Math.random() * Math.PI * 2,
      color: palette[i % palette.length],
      glyph: i % 3 === 0 ? "●" : (i % 3 === 1 ? "o" : "*"),
    });
  }

  const bulbGlyphs = ["●", "✦", "*", "@"];
  for (let i = 0; i < 48; i++) {
    const h = 0.05 + (i / 47) * 0.89;
    const strand = i % 2;
    partyBulbs.push({
      h,
      angle: h * Math.PI * 2 * SPIRAL_TURNS + strand * Math.PI,
      hueBase: ((h * 1.65 + strand * 0.5) % 1 + 1) % 1,
      phase: i * 0.67,
      glyph: bulbGlyphs[i % bulbGlyphs.length],
    });
  }
}

// Helper metrik orbit melompat rusa agar render & uji konsisten
function computeReindeerOrbitState(cxPx, groundYPx, treeHeightPx, maxRadiusPx) {
  const pose = REINDEER_POSES[0];
  const rows = pose.length;
  const cols = pose[0].length;
  const a = state.reindeerOrbit;
  const sinA = Math.sin(a);
  const cosA = Math.cos(a);
  const depthNorm = (sinA + 1) * 0.5;
  const isNarrow = viewW < 480;
  const scaleBase = isNarrow ? 0.92 : 1.12;
  const persp = (0.78 + 0.30 * depthNorm) * scaleBase;
  const maxSafeRx = Math.max(24, viewW * 0.5 - cols * 0.5 * cellW * scaleBase * 1.08 - 4);
  const rxPx = Math.min(
    viewW * (isNarrow ? 0.37 : 0.41),
    maxRadiusPx * (isNarrow ? 1.38 : 1.58),
    maxSafeRx
  );
  const ryPx = treeHeightPx * 0.095;
  const stridePhase = state.time * 9.2;
  const leapY = -Math.sin(stridePhase) * cellH * 1.45 - state.beat * cellH * 0.55;
  const baseY = groundYPx - treeHeightPx * 0.35;
  const gxPx = cxPx + cosA * rxPx;
  const gyPx = baseY + sinA * ryPx + leapY;
  const facingDir = sinA >= 0 ? 1 : -1;
  const layer = sinA < 0 ? "back" : "front";
  const poseIdx = Math.floor((((stridePhase / (Math.PI * 2)) % 1 + 1) % 1) * REINDEER_POSES.length) % REINDEER_POSES.length;
  const tiltRad = -Math.cos(stridePhase) * 0.08;
  const halfW = cols * 0.5 * cellW * persp;
  const halfH = rows * 0.5 * cellH * persp;
  return {
    active: state.reindeerAlpha > 0.02,
    layer,
    gxPx,
    gyPx,
    persp,
    facingDir,
    poseIdx,
    tiltRad,
    sinA,
    cosA,
    xMin: gxPx - halfW,
    xMax: gxPx + halfW,
    yMin: gyPx - halfH,
    yMax: gyPx + halfH,
    poseCount: REINDEER_POSES.length,
    trailCount: reindeerTrail.length,
    viewW,
    viewH,
  };
}

function ensureZBuffer(size) {
  if (zBuf.length !== size) {
    zBuf = new Array(size);
    for (let i = 0; i < size; i++) {
      zBuf[i] = { ch: "", color: "", z: -9999, bold: false, glow: false, alpha: 1 };
    }
  } else {
    for (let i = 0; i < size; i++) {
      const c = zBuf[i];
      c.ch = "";
      c.z = -9999;
      c.glow = false;
      c.bold = false;
      c.alpha = 1;
    }
  }
}

function plotCell(col, row, z, ch, color, bold = false, glow = false, alpha = 1) {
  col = Math.round(col);
  row = Math.round(row);
  if (col < 0 || col >= gridCols || row < 0 || row >= gridRows) return;
  const idx = row * gridCols + col;
  if (z >= zBuf[idx].z) {
    const cell = zBuf[idx];
    cell.ch = ch;
    cell.color = color;
    cell.z = z;
    cell.bold = bold || glow;
    cell.glow = glow;
    cell.alpha = alpha >= 0.995 ? 1 : Math.max(0, Math.round(alpha * 20) / 20);
  }
}

function resizeCanvases() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  const sRect = skeletonCanvas.parentElement.getBoundingClientRect();
  camW = Math.max(1, sRect.width);
  camH = Math.max(1, sRect.height);
  skeletonCanvas.width = Math.max(1, Math.floor(camW * dpr));
  skeletonCanvas.height = Math.max(1, Math.floor(camH * dpr));
  skeletonCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const aRect = asciiCanvas.parentElement.getBoundingClientRect();
  viewW = Math.max(1, aRect.width);
  viewH = Math.max(1, aRect.height);
  asciiCanvas.width = Math.max(1, Math.floor(viewW * dpr));
  asciiCanvas.height = Math.max(1, Math.floor(viewH * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Rasio sel rapat ~0.54 (lebar:tinggi) agar karakter ASCII menempel padat seperti mozaik referensi.
  cellH = clamp(viewH / 92, 5.8, 10.2);
  // Layar lebar desktop: jaga total sel <= 13500 agar detail rapat tetap 60 FPS stabil.
  const MAX_CELLS = 13500;
  if (viewW * viewH > 0) {
    const minCellH = Math.sqrt((viewW * viewH) / (MAX_CELLS * 0.54));
    if (minCellH > cellH) cellH = minCellH;
  }
  cellW = cellH * 0.54;
  gridCols = Math.max(1, Math.ceil(viewW / cellW));
  gridRows = Math.max(1, Math.ceil(viewH / cellH));

  colX = new Float32Array(gridCols);
  for (let c = 0; c < gridCols; c++) colX[c] = c * cellW + cellW * 0.5;
  rowY = new Float32Array(gridRows);
  for (let r = 0; r < gridRows; r++) rowY[r] = r * cellH + cellH * 0.5;

  bloomW = Math.max(1, Math.ceil(viewW / 3));
  bloomH = Math.max(1, Math.ceil(viewH / 3));
  bloomCanvas.width = bloomW;
  bloomCanvas.height = bloomH;
  bloomBlurCanvas.width = bloomW;
  bloomBlurCanvas.height = bloomH;

  ensureZBuffer(gridCols * gridRows);
  invalidateStoryLayoutCache();
  if (story.step === 0 && !cameraRunning && !cameraConnecting && namePrompt && !namePrompt.classList.contains("is-hidden")) {
    syncNamePromptVisibility(computeStoryOverlayMetrics());
  }
}

/* ==========================================================================
 * 4. UI & AUDIO (WEB AUDIO CHIME + BGM + ANALYSER)
 * ========================================================================== */
function setStatus() {}

function updateUI() {
  if (!startCamBtn) return;
  if (cameraConnecting) {
    startCamBtn.textContent = "Memuat...";
    startCamBtn.classList.remove("is-on", "is-error");
    startCamBtn.setAttribute("aria-pressed", "false");
  } else if (cameraRunning) {
    startCamBtn.textContent = "Kamera ON";
    startCamBtn.classList.add("is-on");
    startCamBtn.classList.remove("is-error");
    startCamBtn.setAttribute("aria-pressed", "true");
  } else if (!startCamBtn.classList.contains("is-error")) {
    startCamBtn.textContent = "Kamera";
    startCamBtn.classList.remove("is-on");
    startCamBtn.setAttribute("aria-pressed", "false");
  }
  syncNamePromptVisibility();
}

function syncNamePromptVisibility(metrics = null) {
  if (!namePrompt) return;
  const show = story.step === 0 && !cameraRunning && !cameraConnecting;
  namePrompt.classList.toggle("is-hidden", !show);
  if (!show) return;
  const m = metrics || computeStoryOverlayMetrics();
  if (!m) return;
  const promptH = namePrompt.offsetHeight || 38;
  const topPx = clamp(Math.round(m.y + m.h + 10), 8, Math.max(8, viewH - promptH - 8));
  const widthPx = Math.round(clamp(m.w * 0.78, 210, 300));
  namePrompt.style.setProperty("--name-top", `${topPx}px`);
  namePrompt.style.setProperty("--name-w", `${widthPx}px`);
}

function ensureAudioCtx() {
  if (audioCtx) return audioCtx;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  audioCtx = new AudioContextClass();
  return audioCtx;
}

function stopAllAudio() {
  if (chimeTimer) {
    clearInterval(chimeTimer);
    chimeTimer = null;
  }
  chimePlaying = false;
  state.chimePulse = 0;
  if (mp3Audio && !mp3Audio.paused) {
    mp3Audio.pause();
  }
  updateUI();
}

function connectBgmAnalyser(audioEl) {
  if (!audioEl || !ensureAudioCtx()) return;
  if (!analyser) {
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.75;
    freqData = new Uint8Array(analyser.frequencyBinCount);
    bgmGain = audioCtx.createGain();
    bgmGain.gain.value = 0.38;
    analyser.connect(bgmGain);
    bgmGain.connect(audioCtx.destination);
  }
  let srcNode = bgmSourceMap.get(audioEl);
  if (!srcNode) {
    srcNode = audioCtx.createMediaElementSource(audioEl);
    bgmSourceMap.set(audioEl, srcNode);
  }
  if (mp3Source && mp3Source !== srcNode) {
    try { mp3Source.disconnect(); } catch (_) {}
  }
  if (mp3Source !== srcNode) {
    srcNode.connect(analyser);
    mp3Source = srcNode;
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
}

function startBgm(customAudio = null) {
  if (chimeTimer) {
    clearInterval(chimeTimer);
    chimeTimer = null;
  }
  chimePlaying = false;
  state.chimePulse = 0;

  if (customAudio) {
    if (mp3Audio && mp3Audio !== customAudio && !mp3Audio.paused) {
      mp3Audio.pause();
    }
    mp3Audio = customAudio;
  } else {
    if (!mp3Audio) {
      if (!defaultBgmAudio) {
        defaultBgmAudio = new Audio(BGM_DEFAULT_SRC);
        defaultBgmAudio.loop = true;
        defaultBgmAudio.preload = "auto";
        defaultBgmAudio.volume = 0.38;
      }
      mp3Audio = defaultBgmAudio;
    }
  }

  try {
    connectBgmAnalyser(mp3Audio);
  } catch (err) {
    console.warn("Analyser BGM tidak tersedia, pakai audio biasa:", err);
  }

  const p = mp3Audio.play();
  if (p && typeof p.then === "function") {
    p.then(() => {
      bgmAutoStarted = true;
      updateUI();
    }).catch((err) => {
      if (err && err.name === "NotAllowedError") {
        bgmAutoStarted = false;
      } else if (err && err.name !== "AbortError" && !customAudio) {
        startFestiveChime();
      }
      updateUI();
    });
  } else {
    bgmAutoStarted = true;
    updateUI();
  }
}

function maybeAutoStartBgm() {
  if (bgmAutoStarted || userPausedBgm) return;
  if (chimePlaying || (mp3Audio && !mp3Audio.paused)) {
    bgmAutoStarted = true;
    return;
  }
  bgmAutoStarted = true;
  startBgm();
}

function playSfx(key) {
  const cfg = SFX_CONFIG[key];
  if (!cfg) return;
  let el = sfxPool[key];
  if (!el) {
    el = new Audio(cfg.src);
    el.preload = "auto";
    el.volume = cfg.volume;
    sfxPool[key] = el;
  }
  try {
    el.currentTime = 0;
  } catch (_) {}
  lastSfxKey = key;
  lastSfxSrc = cfg.src;
  const p = el.play();
  if (p && typeof p.catch === "function") {
    p.catch(() => {});
  }
}

function stopAllSfx() {
  for (const key in sfxPool) {
    const el = sfxPool[key];
    if (!el) continue;
    try {
      el.pause();
      el.currentTime = 0;
    } catch (_) {}
  }
}

function playStarSparkleSfx() {
  lastSfxKey = "star";
  lastSfxSrc = "synth:star-sparkle";
  const ac = ensureAudioCtx();
  if (!ac) return;
  if (ac.state === "suspended") {
    ac.resume().catch(() => {});
  }
  const base = ac.currentTime + 0.01;
  const notes = [1046.5, 1318.51, 1567.98, 2093.0];
  for (let i = 0; i < notes.length; i++) {
    const t0 = base + i * 0.055;
    const freq = notes[i];
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t0);

    const over = ac.createOscillator();
    const overGain = ac.createGain();
    over.type = "triangle";
    over.frequency.setValueAtTime(freq * 2, t0);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.11, t0 + 0.016);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.38);

    overGain.gain.setValueAtTime(0.0001, t0);
    overGain.gain.exponentialRampToValueAtTime(0.045, t0 + 0.012);
    overGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);

    osc.connect(gain);
    gain.connect(ac.destination);
    over.connect(overGain);
    overGain.connect(ac.destination);

    osc.start(t0);
    over.start(t0);
    osc.stop(t0 + 0.42);
    over.stop(t0 + 0.28);
  }
}

function startFestiveChime() {
  stopAllAudio();
  if (!ensureAudioCtx()) return;
  if (audioCtx.state === "suspended") audioCtx.resume();

  // Melodi music-box Natal lembut (frekuensi Hz)
  const melody = [
    392.0, 523.25, 523.25, 587.33, 523.25, 493.88, 440.0, 440.0,
    440.0, 587.33, 587.33, 659.25, 587.33, 523.25, 493.88, 392.0,
    392.0, 659.25, 659.25, 698.46, 659.25, 587.33, 523.25, 440.0,
    392.0, 392.0, 440.0, 587.33, 493.88, 523.25, 0, 0,
  ];
  let step = 0;

  const playNote = (freq) => {
    if (!freq || !audioCtx) return;
    state.chimePulse = 1; // pulse untuk sinkronisasi visual
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    // Harmonic sparkle overtone
    const over = audioCtx.createOscillator();
    const overGain = audioCtx.createGain();
    over.type = "triangle";
    over.frequency.setValueAtTime(freq * 2, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    overGain.gain.setValueAtTime(0.0001, now);
    overGain.gain.exponentialRampToValueAtTime(0.02, now + 0.015);
    overGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    over.connect(overGain);
    overGain.connect(audioCtx.destination);

    osc.start(now);
    over.start(now);
    osc.stop(now + 0.7);
    over.stop(now + 0.4);
  };

  chimePlaying = true;
  playNote(melody[step++ % melody.length]);
  chimeTimer = setInterval(() => {
    playNote(melody[step++ % melody.length]);
  }, 390);
  updateUI();
}

function updateBeat(dt) {
  state.chimePulse = Math.max(0, state.chimePulse - dt * 3.0);

  let bassTarget = 0;
  if (analyser && freqData && mp3Audio && !mp3Audio.paused) {
    analyser.getByteFrequencyData(freqData);
    let sum = 0;
    const bins = 8;
    for (let i = 1; i <= bins && i < freqData.length; i++) sum += freqData[i];
    bassTarget = clamp((sum / bins / 255) * 1.5, 0, 1);
  }
  state.bass += (bassTarget - state.bass) * Math.min(1, dt * 10);
  state.beat = Math.max(state.bass, state.chimePulse * state.chimePulse);
}

function resetScene() {
  state.seedActive = false;
  state.seedProgress = 0;
  state.groundActive = false;
  state.groundProgress = 0;
  state.rippleTime = 0;
  state.building = false;
  state.treeProgress = 0;
  state.star = false;
  state.starProgress = 0;
  state.partyLights = false;
  state.partyAlpha = 0;
  state.gifts = false;
  state.giftsProgress = 0;
  state.reindeer = false;
  state.reindeerAlpha = 0;
  state.reindeerOrbit = 0.55;
  state.twoPalmsArmed = true;
  buildParticles.length = 0;
  reindeerTrail.length = 0;
  reindeerEmitAcc = 0;
  sprinkleSnow.length = 0;
  snowEmitters.length = 0;
  prevSprinkleHands = [];
  snowSprinkleLastSeen = 0;
  smoothedHands = [];
  story.step = cameraRunning ? 1 : 0;
  story.phase = "prompt";
  story.cooldown = 0;
  story.waitTreeDone = false;
  story.alpha = 0.05;
  story.poseOpen = false;
  story.poseStep = story.step;
  resetSpinTrackers();
  stopAllSfx();
  resetGestureHold();
  updateUI();
}

function triggerGround() {
  if (state.groundActive) return;
  state.seedActive = true;
  state.groundActive = true;
  playSfx("ground");
  updateUI();
}

function triggerBuild(silentSfx = false) {
  const alreadyTriggered = state.building || state.treeProgress >= 0.05;
  state.seedActive = true;
  state.seedProgress = Math.max(state.seedProgress, 1);
  state.groundActive = true;
  state.groundProgress = Math.max(state.groundProgress, 0.7);
  state.rippleTime = Math.max(state.rippleTime, 1.2);
  state.building = true;
  if (!silentSfx && !alreadyTriggered) {
    playSfx("build");
  }
  updateUI();
}

function setStar(on) {
  const next = Boolean(on);
  if (next && state.treeProgress < 0.7) triggerBuild(true);
  if (next && !state.star) playStarSparkleSfx();
  state.star = next;
  updateUI();
}

function setPartyLights(on) {
  const next = Boolean(on);
  if (next && state.treeProgress < 0.7) triggerBuild(true);
  if (next && !state.partyLights) playSfx("lights");
  state.partyLights = next;
  updateUI();
}

function setGifts(on) {
  const next = Boolean(on);
  if (next && state.treeProgress < 0.7) triggerBuild(true);
  if (next && !state.gifts) playSfx("gifts");
  state.gifts = next;
  updateUI();
}

function setReindeer(on) {
  const next = Boolean(on);
  if (next && state.treeProgress < 0.7) triggerBuild(true);
  if (next && !state.reindeer) playSfx("reindeer");
  state.reindeer = next;
  updateUI();
}

/* ==========================================================================
 * 5. MEDIAPIPE HAND LANDMARKER & DETEKSI GESTUR (SCALE-INVARIANT)
 * ========================================================================== */
async function createHandLandmarker(vision, delegate) {
  return HandLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: MODEL_URL,
      delegate,
    },
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: 0.55,
    minHandPresenceConfidence: 0.55,
    minTrackingConfidence: 0.55,
  });
}

function handleDetectedLandmarks(landmarks, now) {
  const hands = smoothHands(landmarks);
  drawHandSkeleton(hands);

  const aspect = (webcam.videoWidth || 320) / (webcam.videoHeight || 240);
  const rawGesture = classifyGesture(hands, aspect, now);
  if (rawGesture !== "two_open_palms" && rawGesture !== "magic_build") {
    state.twoPalmsArmed = true;
  }
  applyGesture(rawGesture, now);
  updateSnowSprinkleEmitters(hands, aspect, now);
}

function initHandWorker() {
  if (typeof Worker === "undefined" || typeof createImageBitmap !== "function") {
    return Promise.reject(new Error("Worker/ImageBitmap tidak didukung"));
  }
  if (handWorker && workerReady) {
    return Promise.resolve(workerDelegate);
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const w = new Worker("./hand-worker.js?v=20261222p");
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      w.terminate();
      reject(new Error("HandWorker timeout"));
    }, 45000);

    w.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg) return;
      if (msg.type === "ready") {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        handWorker = w;
        workerReady = true;
        workerBusy = false;
        workerDelegate = msg.delegate;
        resolve(msg.delegate);
      } else if (msg.type === "error") {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          w.terminate();
          reject(new Error(msg.message || "HandWorker error"));
        }
      } else if (msg.type === "result") {
        workerBusy = false;
        workerFrames++;
        if (cameraRunning) {
          handleDetectedLandmarks(msg.landmarks, performance.now());
        }
      }
    };

    w.onerror = (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        w.terminate();
        reject(new Error((err && err.message) || "HandWorker error"));
      } else {
        workerBusy = false;
      }
    };

    w.postMessage({ type: "init", wasmUrl: WASM_URL, modelUrl: MODEL_URL });
  });
}

function stopCamera() {
  cameraRunning = false;
  cameraConnecting = false;
  workerBusy = false;
  lastVideoTime = -1;

  const activeStream = webcam.srcObject || cameraStream;
  if (activeStream && typeof activeStream.getTracks === "function") {
    for (const track of activeStream.getTracks()) {
      try {
        track.stop();
      } catch (_) {}
    }
  }
  cameraStream = null;
  webcam.srcObject = null;
  smoothedHands = [];
  snowEmitters.length = 0;
  prevSprinkleHands = [];
  snowSprinkleLastSeen = 0;
  skeletonCtx.clearRect(0, 0, camW, camH);
  hadSkeleton = false;
  resetSpinTrackers();
  resetGestureHold();

  cameraPlaceholder.classList.remove("hidden");
  startCamBtn.disabled = false;
  startCamBtn.classList.remove("is-error");
  updateUI();
}

async function initCameraAndModel() {
  if (cameraRunning || cameraConnecting) return;
  cameraConnecting = true;
  startCamBtn.disabled = true;
  startCamBtn.classList.remove("is-error");
  updateUI();

  try {
    const streamPromise = navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "user",
        width: { ideal: 320 },
        height: { ideal: 240 },
        frameRate: { ideal: 24, max: 30 },
      },
      audio: false,
    });

    const trackerPromise = initHandWorker().catch(async (workerErr) => {
      console.warn("HandWorker fallback ke main thread:", workerErr);
      const vision = await FilesetResolver.forVisionTasks(WASM_URL);
      try {
        handLandmarker = await createHandLandmarker(vision, "GPU");
      } catch (gpuErr) {
        console.warn("GPU delegate gagal, fallback ke CPU:", gpuErr);
        handLandmarker = await createHandLandmarker(vision, "CPU");
      }
    });

    const [stream] = await Promise.all([streamPromise, trackerPromise]);

    cameraStream = stream;
    webcam.srcObject = stream;
    await webcam.play();

    cameraRunning = true;
    cameraConnecting = false;
    cameraPlaceholder.classList.add("hidden");
    startCamBtn.disabled = false;
    if (story.step === 0) {
      story.step = 1;
      story.phase = "prompt";
      story.cooldown = 0;
      story.waitTreeDone = false;
      story.alpha = 0;
    }
    updateUI();
  } catch (err) {
    console.error("MediaPipe/Camera error:", err);
    cameraRunning = false;
    cameraConnecting = false;
    startCamBtn.disabled = false;
    startCamBtn.textContent = "Coba Lagi";
    startCamBtn.classList.remove("is-on");
    startCamBtn.classList.add("is-error");
    startCamBtn.setAttribute("aria-pressed", "false");
  }
}

// Jarak dalam satuan tinggi-frame (x dikoreksi aspect ratio agar isotropis)
function lmDist(a, b, aspect) {
  const dx = (a.x - b.x) * aspect;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

// Skala panjang telapak (tahan rotasi telapak miring/edge-on saat pose hati)
function palmSize(lm, aspect) {
  return Math.max(
    0.02,
    lmDist(lm[0], lm[9], aspect),
    lmDist(lm[0], lm[5], aspect) * 0.92
  );
}

// Skala tangan: rata-rata wrist->middle MCP dan index MCP->pinky MCP
function handScale(lm, aspect) {
  const s1 = lmDist(lm[0], lm[9], aspect);
  const s2 = lmDist(lm[5], lm[17], aspect);
  return Math.max(0.02, (s1 + s2) * 0.5);
}

function isFingerExtended(lm, tip, pip, mcp, scale, aspect) {
  const dTipW = lmDist(lm[tip], lm[0], aspect);
  const dPipW = lmDist(lm[pip], lm[0], aspect);
  const dTipM = lmDist(lm[tip], lm[mcp], aspect);
  const dPipM = lmDist(lm[pip], lm[mcp], aspect);
  return (
    dTipW > dPipW * 1.04 &&
    dTipM > dPipM * 1.12 &&
    dTipW - dPipW > 0.10 * scale
  );
}

function isThumbExtended(lm, scale, aspect) {
  const tipToPinky = lmDist(lm[4], lm[17], aspect);
  const ipToPinky = lmDist(lm[3], lm[17], aspect);
  const tipToIndexMcp = lmDist(lm[4], lm[5], aspect);
  return tipToPinky > ipToPinky + 0.18 * scale && tipToIndexMcp > 0.85 * scale;
}

function countExtendedFingers(lm, aspect) {
  const s = handScale(lm, aspect);
  let n = 0;
  if (isThumbExtended(lm, s, aspect)) n++;
  if (isFingerExtended(lm, 8, 6, 5, s, aspect)) n++;
  if (isFingerExtended(lm, 12, 10, 9, s, aspect)) n++;
  if (isFingerExtended(lm, 16, 14, 13, s, aspect)) n++;
  if (isFingerExtended(lm, 20, 18, 17, s, aspect)) n++;
  return n;
}

function isIndexOnly(lm, scale, aspect) {
  const index = isFingerExtended(lm, 8, 6, 5, scale, aspect);
  if (!index) return false;
  if (isFingerExtended(lm, 12, 10, 9, scale, aspect)) return false;
  if (isFingerExtended(lm, 16, 14, 13, scale, aspect)) return false;
  if (isFingerExtended(lm, 20, 18, 17, scale, aspect)) return false;
  return true;
}

function isPointUp(lm, scale, aspect) {
  if (!isIndexOnly(lm, scale, aspect)) return false;
  // Ujung telunjuk harus jelas di atas MCP telunjuk (satuan tinggi-frame)
  return lm[5].y - lm[8].y > 0.25 * scale;
}

const SPIN_WINDOW_MS = 950;
const SPIN_MIN_POINTS = 5;
const SPIN_MIN_SPAN_MS = 240;
const SPIN_MIN_ANGLE_RAD = 2.2;
const spinTrackers = [];

function resetSpinTrackers() {
  spinTrackers.length = 0;
}

function pruneSpinTrackers(now) {
  for (let i = spinTrackers.length - 1; i >= 0; i--) {
    if (now - spinTrackers[i].lastSeen > 450) {
      spinTrackers.splice(i, 1);
    }
  }
}

function getSpinTracker(lm, now) {
  pruneSpinTrackers(now);
  const wx = lm[0].x;
  const wy = lm[0].y;
  let best = null;
  let bestD = 0.35;
  for (const tr of spinTrackers) {
    const d = Math.hypot(tr.wx - wx, tr.wy - wy);
    if (d < bestD) {
      bestD = d;
      best = tr;
    }
  }
  if (!best) {
    best = { wx, wy, points: [], lastSeen: now };
    spinTrackers.push(best);
  } else {
    best.wx = wx;
    best.wy = wy;
    best.lastSeen = now;
  }
  return best;
}

function isIndexSpinning(lm, scale, aspect, now = performance.now()) {
  const tr = getSpinTracker(lm, now);
  if (!isIndexOnly(lm, scale, aspect)) {
    tr.points.length = 0;
    return false;
  }
  const pts = tr.points;
  const px = lm[8].x * aspect;
  const py = lm[8].y;
  if (pts.length === 0 || now > pts[pts.length - 1].t) {
    pts.push({ x: px, y: py, t: now });
  }
  const cutoff = now - SPIN_WINDOW_MS;
  while (pts.length > 0 && pts[0].t < cutoff) {
    pts.shift();
  }
  if (pts.length < SPIN_MIN_POINTS) return false;
  if (pts[pts.length - 1].t - pts[0].t < SPIN_MIN_SPAN_MS) return false;

  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    cx += pts[i].x;
    cy += pts[i].y;
  }
  cx /= pts.length;
  cy /= pts.length;

  let sumR = 0;
  let maxR = 0;
  for (let i = 0; i < pts.length; i++) {
    const r = Math.hypot(pts[i].x - cx, pts[i].y - cy);
    sumR += r;
    if (r > maxR) maxR = r;
  }
  const meanR = sumR / pts.length;
  if (meanR < 0.13 * scale || maxR > 3.8 * scale) return false;

  let totalAngle = 0;
  const minVecR = 0.06 * scale;
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1].x - cx;
    const ay = pts[i - 1].y - cy;
    const bx = pts[i].x - cx;
    const by = pts[i].y - cy;
    if (Math.hypot(ax, ay) < minVecR || Math.hypot(bx, by) < minVecR) continue;
    const cross = ax * by - ay * bx;
    const dot = ax * bx + ay * by;
    totalAngle += Math.atan2(cross, dot);
  }
  return Math.abs(totalAngle) >= SPIN_MIN_ANGLE_RAD;
}

function isFingerHeart(lm, scale, aspect) {
  if (isFingerExtended(lm, 12, 10, 9, scale, aspect)) return false;
  if (isFingerExtended(lm, 16, 14, 13, scale, aspect)) return false;
  if (isFingerExtended(lm, 20, 18, 17, scale, aspect)) return false;

  // Ujung/ruas jempol & telunjuk saling menyilang atau bertemu membentuk finger-heart
  const tipDist = lmDist(lm[4], lm[8], aspect);
  const crossContact = Math.min(
    tipDist,
    lmDist(lm[4], lm[7], aspect),
    lmDist(lm[4], lm[6], aspect),
    lmDist(lm[3], lm[8], aspect),
    lmDist(lm[3], lm[7], aspect)
  );
  if (crossContact > 0.65 * scale || tipDist > 1.05 * scale) return false;

  // Terangkat jelas dari telapak/pergelangan (bukan kepalan tertutup)
  if (lmDist(lm[8], lm[0], aspect) < 0.85 * scale) return false;
  if (lmDist(lm[4], lm[0], aspect) < 0.85 * scale) return false;
  if (lmDist(lm[8], lm[5], aspect) < 0.36 * scale) return false;
  if (lmDist(lm[8], lm[12], aspect) < 0.25 * scale) return false;
  if (lm[9].y - lm[8].y < -0.10 * scale) return false;

  return true;
}

function isMagicBuild(h1, h2, aspect, now = performance.now()) {
  const s1 = handScale(h1, aspect);
  const s2 = handScale(h2, aspect);
  const c1 = countExtendedFingers(h1, aspect);
  const c2 = countExtendedFingers(h2, aspect);

  if (c1 >= 4 && isIndexOnly(h2, s2, aspect) && isIndexSpinning(h2, s2, aspect, now)) {
    return true;
  }
  if (c2 >= 4 && isIndexOnly(h1, s1, aspect) && isIndexSpinning(h1, s1, aspect, now)) {
    return true;
  }
  return false;
}

function isHeartGesture(h1, h2, aspect) {
  const p1 = palmSize(h1, aspect);
  const p2 = palmSize(h2, aspect);
  const avg = (p1 + p2) * 0.5;
  if (Math.max(p1, p2) / Math.min(p1, p2) > 2.1) return false;

  // Kedua tangan bukan kepalan tertutup (ujung telunjuk terangkat dari pangkal/pergelangan)
  for (const h of [h1, h2]) {
    const p = palmSize(h, aspect);
    if (lmDist(h[8], h[0], aspect) < 0.70 * p) return false;
    if (Math.max(lmDist(h[8], h[5], aspect), lmDist(h[6], h[5], aspect)) < 0.35 * p) {
      return false;
    }
  }

  // Tolak dua tangan menempel datar (pose berdoa) atau terpisah terlalu jauh
  const wristDist = lmDist(h1[0], h2[0], aspect);
  const indexMcpDist = lmDist(h1[5], h2[5], aspect);
  const pipDist = lmDist(h1[6], h2[6], aspect);
  const thumbMcpDist = lmDist(h1[2], h2[2], aspect);
  const midSpan = Math.max(indexMcpDist, pipDist, wristDist);
  if (wristDist > 4.2 * avg) return false;
  if (midSpan < 0.85 * avg || Math.max(indexMcpDist, pipDist) < 0.68 * avg) return false;

  // Ujung atas hati bertemu/berdekatan (telunjuk, ruas ujung, atau jari tengah untuk C-heart)
  const indexDist = lmDist(h1[8], h2[8], aspect);
  const topDist = Math.min(
    indexDist,
    lmDist(h1[7], h2[7], aspect),
    lmDist(h1[12], h2[12], aspect)
  );
  if (topDist > 1.15 * avg || indexDist > 1.35 * avg) return false;

  // Ujung bawah hati bertemu/berdekatan (jempol atau pangkal tangan)
  const thumbDist = lmDist(h1[4], h2[4], aspect);
  if (thumbDist > 1.35 * avg && !(wristDist <= 1.25 * avg && thumbDist <= 1.55 * avg)) {
    return false;
  }

  // Konvergensi membentuk rongga hati (atas & bawah lebih rapat dari sisi tengah)
  if (topDist > midSpan * 0.88) return false;
  if (indexDist > Math.max(indexMcpDist, pipDist) * 0.98) return false;
  if (
    thumbDist > thumbMcpDist * 0.98 &&
    thumbDist > wristDist * 0.95 &&
    thumbDist > 0.85 * avg
  ) {
    return false;
  }

  // Kedua tangan mengarah ke dalam (masing-masing telunjuk melengkung ke arah tangan lawan)
  const dir12 = h2[5].x >= h1[5].x ? 1 : -1;
  const lean1 = (h1[8].x - h1[5].x) * aspect * dir12;
  const lean2 = (h2[8].x - h2[5].x) * aspect * -dir12;
  if (lean1 < 0.08 * p1 || lean2 < 0.08 * p2) return false;

  // Bagian atas lengkungan jelas berada di atas jempol/pergelangan
  const indexY = (h1[8].y + h2[8].y) * 0.5;
  const thumbY = (h1[4].y + h2[4].y) * 0.5;
  const wristY = (h1[0].y + h2[0].y) * 0.5;
  if (thumbY - indexY < 0.08 * avg && wristY - indexY < 0.35 * avg) return false;

  return true;
}

function isTwoOpenPalms(h1, h2, aspect) {
  const c1 = countExtendedFingers(h1, aspect);
  const c2 = countExtendedFingers(h2, aspect);
  if (c1 < 4 || c2 < 4) return false;
  const avg = (palmSize(h1, aspect) + palmSize(h2, aspect)) * 0.5;
  const wristDist = lmDist(h1[0], h2[0], aspect);
  if (wristDist <= 1.35 * avg) return false;

  // Jangan salah deteksi pose hati / jari mengarah ke dalam sebagai dua telapak terbuka
  const indexDist = lmDist(h1[8], h2[8], aspect);
  const indexMcpDist = lmDist(h1[5], h2[5], aspect);
  const indexY = (h1[8].y + h2[8].y) * 0.5;
  const thumbY = (h1[4].y + h2[4].y) * 0.5;
  if (indexDist < 0.95 * avg) return false;
  if (indexDist < indexMcpDist * 0.86 && thumbY - indexY > 0.08 * avg) return false;

  return true;
}

function isSnowSprinkleHand(lm, scale, aspect) {
  if (!lm || lm.length < 21) return null;
  const wrist = lm[0];
  const pairs = [
    [8, 5],
    [12, 9],
    [16, 13],
    [20, 17],
  ];
  let downCount = 0;
  let sumTipX = 0;
  let sumTipY = 0;
  let sumSpread = 0;
  for (let i = 0; i < pairs.length; i++) {
    const tip = lm[pairs[i][0]];
    const mcp = lm[pairs[i][1]];
    if (tip.y - mcp.y > 0.14 * scale && tip.y > wrist.y + 0.08 * scale) {
      downCount++;
      sumTipX += tip.x;
      sumTipY += tip.y;
      sumSpread += lmDist(tip, mcp, aspect);
    }
  }
  if (downCount < 2) return null;
  const avgTipX = sumTipX / downCount;
  const avgTipY = sumTipY / downCount;
  if (avgTipY - wrist.y <= 0.12 * scale) return null;

  // Panel kamera dicerminkan scaleX(-1), sehingga kiri layar = 1 - x
  const normX = clamp(1 - avgTipX, 0.02, 0.98);
  const spread = clamp(sumSpread / (downCount * Math.max(0.04, scale)), 0.3, 1.8);
  return { normX, spread };
}

function updateSnowSprinkleEmitters(hands, aspect, now = performance.now()) {
  if (story.step !== 7 || story.phase !== "finale" || !hands || hands.length === 0) {
    snowEmitters.length = 0;
    prevSprinkleHands = [];
    return;
  }

  const nextEmitters = [];
  const nextPrev = [];
  for (let i = 0; i < hands.length; i++) {
    const lm = hands[i];
    const scale = handScale(lm, aspect);
    const hit = isSnowSprinkleHand(lm, scale, aspect);
    if (!hit) continue;

    let motion = 0;
    for (let j = 0; j < prevSprinkleHands.length; j++) {
      const prev = prevSprinkleHands[j];
      const dx = Math.abs(hit.normX - prev.normX);
      if (dx < 0.25) {
        motion = Math.max(motion, clamp(dx * 16, 0, 1.5));
      }
    }
    nextEmitters.push({
      normX: hit.normX,
      spread: hit.spread,
      motion,
      acc: 0,
    });
    nextPrev.push({ normX: hit.normX });
  }

  if (nextEmitters.length > 0) {
    snowSprinkleLastSeen = now;
  }
  snowEmitters.length = 0;
  for (let i = 0; i < nextEmitters.length; i++) {
    snowEmitters.push(nextEmitters[i]);
  }
  prevSprinkleHands = nextPrev;
}

function drawSprinkleSnow(dt) {
  if (story.step !== 7 || story.phase !== "finale") {
    if (sprinkleSnow.length > 0) sprinkleSnow.length = 0;
    if (snowEmitters.length > 0) snowEmitters.length = 0;
    return;
  }

  const now = performance.now();
  if (snowEmitters.length > 0 && snowSprinkleLastSeen > 0 && now - snowSprinkleLastSeen > 220) {
    snowEmitters.length = 0;
    prevSprinkleHands = [];
  }

  // Emitter memunculkan butiran salju dari tepi paling atas layar tepat di posisi x tangan
  for (let i = 0; i < snowEmitters.length; i++) {
    const em = snowEmitters[i];
    const rate = 24 + em.motion * 18; // butiran/detik per tangan
    em.acc += dt * rate;
    while (em.acc >= 1 && sprinkleSnow.length < SPRINKLE_MAX_PARTICLES) {
      em.acc -= 1;
      const jitterSpan = viewW * (0.045 + em.spread * 0.018);
      const sx = clamp(em.normX * viewW + (Math.random() - 0.5) * 2 * jitterSpan, 4, Math.max(4, viewW - 4));
      sprinkleSnow.push({
        x: sx,
        y: -cellH * (0.2 + Math.random() * 0.6),
        vx: (Math.random() - 0.5) * (24 + em.motion * 22),
        vy: clamp(viewH * (0.26 + Math.random() * 0.22), 110, 320),
        swayPhase: Math.random() * Math.PI * 2,
        swayAmp: 12 + Math.random() * 20,
        glyph: SPRINKLE_GLYPHS[(Math.random() * SPRINKLE_GLYPHS.length) | 0],
        ice: Math.random() < 0.42,
        scale: 0.85 + Math.random() * 0.45,
        alpha: 0.72 + Math.random() * 0.28,
      });
    }
  }

  if (sprinkleSnow.length === 0) return;

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const baseFontPx = Math.max(10, Math.round(cellH * 1.05));
  ctx.font = `${baseFontPx}px 'JetBrains Mono', Consolas, monospace`;

  for (let i = sprinkleSnow.length - 1; i >= 0; i--) {
    const p = sprinkleSnow[i];
    p.y += p.vy * dt;
    p.x += (p.vx + Math.sin(state.time * 3.1 + p.swayPhase) * p.swayAmp) * dt;
    if (p.y > viewH + cellH || p.x < -16 || p.x > viewW + 16) {
      sprinkleSnow.splice(i, 1);
      continue;
    }

    const fadeBottom = p.y > viewH * 0.86 ? clamp((viewH - p.y) / (viewH * 0.14), 0, 1) : 1;
    const aIdx = clamp(Math.round(p.alpha * fadeBottom * 20), 0, 20);
    if (aIdx <= 0) continue;
    ctx.fillStyle = p.ice ? SPRINKLE_LUT.ice[aIdx] : SPRINKLE_LUT.white[aIdx];
    ctx.fillText(p.glyph, p.x, p.y);
  }
  ctx.restore();
}

function classifyGesture(landmarksList, aspect, now = performance.now()) {
  if (!landmarksList || landmarksList.length === 0) {
    pruneSpinTrackers(now);
    return null;
  }

  if (landmarksList.length >= 2) {
    const [h1, h2] = landmarksList;

    if (isHeartGesture(h1, h2, aspect)) return "heart";
    if (isTwoOpenPalms(h1, h2, aspect)) return "two_open_palms";
    if (isMagicBuild(h1, h2, aspect, now)) return "magic_build";
    return null;
  }

  const h = landmarksList[0];
  const s = handScale(h, aspect);

  if (isFingerHeart(h, s, aspect)) return "finger_heart";
  if (isIndexOnly(h, s, aspect) && isIndexSpinning(h, s, aspect, now)) {
    return "spin_index";
  }
  if (countExtendedFingers(h, aspect) >= 4) return "open_palm";
  return null;
}

// Smoothing EMA + pencocokan tangan terdekat (tahan terhadap urutan tangan tertukar)
function smoothHands(list) {
  if (!list || list.length === 0) {
    smoothedHands = [];
    return [];
  }
  const alpha = 0.45;
  const out = [];
  const used = new Array(smoothedHands.length).fill(false);

  for (const hand of list) {
    let best = -1;
    let bestD = Infinity;
    const wx = hand[0].x;
    const wy = hand[0].y;
    for (let i = 0; i < smoothedHands.length; i++) {
      if (used[i]) continue;
      const p = smoothedHands[i][0];
      const d = Math.hypot(p.x - wx, p.y - wy);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0 && bestD < 0.35) {
      used[best] = true;
      const prev = smoothedHands[best];
      out.push(
        hand.map((pt, j) => ({
          x: prev[j].x + (pt.x - prev[j].x) * alpha,
          y: prev[j].y + (pt.y - prev[j].y) * alpha,
          z: (prev[j].z || 0) + ((pt.z || 0) - (prev[j].z || 0)) * alpha,
        }))
      );
    } else {
      out.push(hand.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z || 0 })));
    }
  }
  smoothedHands = out;
  return out;
}

const STORY_SEQUENCE = {
  1: { gesture: "open_palm", delay: 2.4, run: () => triggerGround() },
  2: { gesture: "magic_build", delay: 1.8, waitTree: true, run: () => triggerBuild() },
  3: { gesture: "finger_heart", delay: 2.2, run: () => setStar(true) },
  4: { gesture: "spin_index", delay: 2.4, run: () => setPartyLights(true) },
  5: { gesture: "two_open_palms", delay: 2.4, run: () => setGifts(true) },
  6: { gesture: "heart", delay: 3.0, run: () => setReindeer(true) },
};

function resetGestureHold() {
  gestureHold.current = null;
  gestureHold.startedAt = 0;
  gestureHold.lastSeen = 0;
  gestureHold.activated = false;
  if (holdFill) holdFill.style.transform = "scaleX(0)";
}

function applyGesture(gesture, now) {
  // Penguncian berurutan: hanya terima gestur yang sesuai dengan tahap cerita aktif
  if (story.phase !== "prompt" || story.step < 1 || story.step > 6) {
    if (gestureHold.current) resetGestureHold();
    return;
  }

  const stageCfg = STORY_SEQUENCE[story.step];
  if (!stageCfg || gesture !== stageCfg.gesture) {
    gesture = null;
  }

  // Latch: dua telapak terbuka baru aktif setelah pose build dilepas
  if (gesture === "two_open_palms" && !state.twoPalmsArmed) gesture = null;

  if (!gesture) {
    if (gestureHold.current && now - gestureHold.lastSeen > GRACE_MS) {
      resetGestureHold();
    }
    return;
  }

  gestureHold.lastSeen = now;

  if (gesture !== gestureHold.current) {
    gestureHold.current = gesture;
    gestureHold.startedAt = now;
    gestureHold.activated = false;
    if (holdFill) holdFill.style.transform = "scaleX(0.1)";
    return;
  }

  if (gestureHold.activated) {
    if (holdFill) holdFill.style.transform = "scaleX(1)";
    return;
  }

  const holdTarget =
    gesture === "magic_build" || gesture === "spin_index" ? SPIN_HOLD_MS : HOLD_MS;
  const ratio = clamp((now - gestureHold.startedAt) / holdTarget, 0, 1);
  if (holdFill) holdFill.style.transform = `scaleX(${ratio.toFixed(3)})`;

  if (ratio < 1) return;

  gestureHold.activated = true;
  stageCfg.run();
  story.phase = "cooldown";
  story.cooldown = stageCfg.delay;
  story.waitTreeDone = Boolean(stageCfg.waitTree);
}

function drawHandSkeleton(landmarksList) {
  if (!landmarksList || landmarksList.length === 0) {
    if (hadSkeleton) {
      skeletonCtx.clearRect(0, 0, camW, camH);
      hadSkeleton = false;
    }
    return;
  }
  hadSkeleton = true;
  const w = camW;
  const h = camH;
  skeletonCtx.clearRect(0, 0, w, h);

  // Kompensasi object-fit: cover agar skeleton sejajar dengan video
  const vw = webcam.videoWidth || 640;
  const vh = webcam.videoHeight || 480;
  const scale = Math.max(w / vw, h / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  const ox = (w - dw) * 0.5;
  const oy = (h - dh) * 0.5;
  const mx = (pt) => ox + pt.x * dw;
  const my = (pt) => oy + pt.y * dh;

  skeletonCtx.save();
  skeletonCtx.lineCap = "round";
  skeletonCtx.lineJoin = "round";

  for (const lm of landmarksList) {
    skeletonCtx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      skeletonCtx.moveTo(mx(lm[a]), my(lm[a]));
      skeletonCtx.lineTo(mx(lm[b]), my(lm[b]));
    }
    // Glow halus via double-stroke (tanpa shadowBlur GPU yang berat)
    skeletonCtx.strokeStyle = "rgba(210, 240, 255, 0.28)";
    skeletonCtx.lineWidth = 6.0;
    skeletonCtx.stroke();
    skeletonCtx.strokeStyle = "rgba(255, 255, 255, 0.92)";
    skeletonCtx.lineWidth = 2.2;
    skeletonCtx.stroke();

    skeletonCtx.fillStyle = "rgba(240, 246, 255, 0.92)";
    skeletonCtx.beginPath();
    for (let idx = 0; idx < lm.length; idx++) {
      if (idx === 4 || idx === 8 || idx === 12 || idx === 16 || idx === 20) continue;
      const x = mx(lm[idx]);
      const y = my(lm[idx]);
      skeletonCtx.moveTo(x + 3.0, y);
      skeletonCtx.arc(x, y, 3.0, 0, Math.PI * 2);
    }
    skeletonCtx.fill();

    skeletonCtx.fillStyle = "#ffffff";
    skeletonCtx.beginPath();
    for (const idx of [4, 8, 12, 16, 20]) {
      const x = mx(lm[idx]);
      const y = my(lm[idx]);
      skeletonCtx.moveTo(x + 4.2, y);
      skeletonCtx.arc(x, y, 4.2, 0, Math.PI * 2);
    }
    skeletonCtx.fill();
  }
  skeletonCtx.restore();
}

/* ==========================================================================
 * 6. RENDERER 3D ASCII Z-BUFFER
 * ========================================================================== */
// Profil pohon bertingkat: kerucut linear yang menyempit ke puncak, dengan
// overhang tajam di dasar tiap tingkat (rak cabang) dan ujung puncak menajam.
function treeRadiusAt(h) {
  if (h < 0 || h > 1) return 0;
  const t = h * TIER_COUNT;
  const i = Math.min(TIER_COUNT - 1, Math.floor(t));
  const v = clamp(t - i, 0, 1); // 0 = tepi bawah tingkat, 1 = puncak tingkat
  const baseR = Math.pow((TIER_COUNT - i) / TIER_COUNT, 1.05);
  const within = 0.64 + 0.36 * Math.pow(1 - v, 1.25);
  let r = baseR * within;
  // Puncak runcing (bukan kolom)
  if (h > 0.88) r *= 1 - Math.pow((h - 0.88) / 0.12, 1.6) * 0.72;
  return r;
}

function treeAngularScale(angle, height) {
  return 1 +
    0.12 * Math.cos(angle * 3 + height * 2.1) +
    0.035 * Math.cos(angle * 5 - height * 1.7);
}

function projectTreeSilhouette(height, rotY, samples = 360) {
  let halfWidth = 0;
  for (let i = 0; i <= samples; i++) {
    const theta = Math.PI * i / samples;
    halfWidth = Math.max(
      halfWidth,
      Math.abs(Math.cos(theta) * treeAngularScale(theta - rotY, height))
    );
  }
  return halfWidth;
}

function drawStarsAndSnow() {
  ctx.font = `${Math.max(8, cellH)}px 'JetBrains Mono', Consolas, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#dbe9ff";

  for (const s of stars) {
    const swayX = Math.sin(state.time * 0.9 + s.sway) * 8 * s.depth;
    const x = s.x * viewW + swayX;
    const y = ((s.y + state.time * s.speed * s.depth) % 1) * viewH;
    const pulse = 0.45 + 0.55 * Math.sin(state.time * 2.4 + s.sway);
    ctx.globalAlpha = clamp(s.alpha * pulse * (0.85 + state.beat * 0.3), 0, 1);
    ctx.fillText(s.glyph, x, y);
  }
  ctx.globalAlpha = 1;
}

function drawSeedBeam(cx, groundY) {
  if (!state.seedActive) return;

  // Fase 1: tetesan salju putih jatuh mulus dari atas dengan akselerasi gravitasi
  if (state.seedProgress < 1) {
    const t = state.seedProgress;
    const fall = 0.14 * t + 0.86 * t * t;
    const dropY = fall * groundY;
    const wobble = Math.sin(state.time * 22) * 0.6;
    const trailCount = 8;
    const trailStep = Math.max(6, cellH * (0.75 + 0.65 * t));

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${cellH}px 'JetBrains Mono', Consolas, monospace`;

    for (let i = trailCount; i >= 1; i--) {
      const ty = dropY - i * trailStep;
      if (ty < -cellH) continue;
      const fade = 1 - i / (trailCount + 1);
      const alpha = fade * fade * 0.78;
      const ch = i <= 2 ? "|" : (i <= 5 ? ":" : "·");
      ctx.fillStyle = `rgba(246, 250, 255, ${alpha.toFixed(3)})`;
      ctx.fillText(ch, cx + wobble * (1 - fade), ty);
    }

    ctx.font = `bold ${Math.round(cellH * 1.15)}px 'JetBrains Mono', Consolas, monospace`;
    ctx.shadowColor = "rgba(255, 255, 255, 0.95)";
    ctx.shadowBlur = 14;
    ctx.fillStyle = "rgba(236, 242, 255, 0.78)";
    ctx.fillText("( )", cx, dropY);
    ctx.fillStyle = "#ffffff";
    ctx.fillText("●", cx, dropY + cellH * 0.05);
    ctx.restore();

    bloomCtx.globalAlpha = 0.88;
    bloomCtx.fillStyle = "rgb(248,251,255)";
    const r = Math.max(2.2, cellW * 0.9);
    bloomCtx.fillRect(cx - r, dropY - r, r * 2, r * 2);
    bloomCtx.globalAlpha = 1;
    return;
  }

  // Fase 2: percikan salju putih saat tetesan menyentuh lantai
  if (state.rippleTime < 0.72) {
    const rt = state.rippleTime;
    const st = rt / 0.72;
    const fade = (1 - st) * (1 - st);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${cellH}px 'JetBrains Mono', Consolas, monospace`;
    ctx.shadowColor = "rgba(255, 255, 255, 0.92)";
    ctx.shadowBlur = 10;

    const dirs = [-1, -0.68, -0.34, 0, 0.34, 0.68, 1];
    for (let i = 0; i < dirs.length; i++) {
      const dir = dirs[i];
      const speedX = dir * cellW * 12.5;
      const speedY = cellH * (6.5 + (i % 2 === 0 ? 2.4 : 0.8) * (1 - Math.abs(dir) * 0.35));
      const grav = cellH * 22;
      const px = cx + speedX * rt;
      const py = groundY - speedY * rt + 0.5 * grav * rt * rt;
      if (py > groundY + cellH) continue;
      ctx.fillStyle = `rgba(255, 255, 255, ${fade.toFixed(3)})`;
      ctx.fillText(i === 3 ? "*" : (st < 0.45 ? "°" : "·"), px, py);
    }
    ctx.restore();
  }
}

const DIAL_TRACKS = [
  { t: 1.00, spin: 0.20, mode: "bezel" },
  { t: 0.90, spin: 0.20, mode: "ticks60" },
  { t: 0.78, spin: 0.22, mode: "arcs" },
  { t: 0.62, spin: 0.24, mode: "ticks24" },
  { t: 0.44, spin: 0.28, mode: "gear" },
  { t: 0.24, spin: 0.32, mode: "collar" },
];

const DIAL_SOLID_BANDS = [
  { r0: 0.65, r1: 0.75, spin: 0.20, lobes: 4, phase: 0.0, cut: 0.20 },
  { r0: 0.48, r1: 0.57, spin: 0.24, lobes: 3, phase: 1.0, cut: 0.16 },
  { r0: 0.28, r1: 0.39, spin: 0.30, lobes: 6, phase: 0.4, cut: 0.30 },
];

function populateGroundRings(cxCol, groundRow) {
  if (!state.groundActive || state.groundProgress <= 0.005) return;
  const prog = state.groundProgress >= 0.999 ? 1 : 1 - Math.pow(1 - state.groundProgress, 3);
  const rt = state.rippleTime;
  const maxRx = gridCols * 0.44;
  const maxRy = gridRows * 0.145;
  const front1 = rt * 0.65;
  const front2 = front1 - 0.24;
  const damp = rt < 6.0 ? Math.exp(-rt * 0.58) : 0;
  const hasImpactWave = damp > 0.03;
  const alphaBase = Math.min(1, prog * 1.45);
  const time = state.time;

  // 1) Gelombang salju putih konsentris yang meluas mulus dari titik jatuh tetesan
  if (hasImpactWave) {
    const fronts = [front1, front2];
    for (let fIdx = 0; fIdx < fronts.length; fIdx++) {
      const f = fronts[fIdx];
      if (f <= 0.02 || f > 1.25) continue;
      const waveAlpha = damp * (fIdx === 0 ? 0.95 : 0.62) * clamp(1 - (f - 0.95) * 3, 0, 1);
      if (waveAlpha <= 0.04) continue;
      const rx = maxRx * f;
      const ry = maxRy * f;
      const steps = Math.max(40, Math.floor(rx * 2 * Math.PI * 1.2));
      const wi = fIdx === 0 ? 5 : 4;
      const color = RIPPLE_LUT[wi];
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const x = Math.cos(a) * rx;
        const z = Math.sin(a);
        const y = z * ry - waveAlpha * 0.9;
        const col = Math.round(cxCol + x);
        const row = Math.round(groundRow + y);
        const depth = (z + 1) * 0.5;
        const ch = fIdx === 0 ? (i % 3 === 0 ? "≈" : "~") : (i % 2 === 0 ? "~" : "·");
        plotCell(
          col,
          row,
          -1.28 + 0.08 * depth,
          ch,
          color,
          fIdx === 0,
          fIdx === 0 && i % 2 === 0,
          waveAlpha * (0.55 + 0.45 * depth)
        );
      }
    }
  }

  // 1b) Variasi lempeng solid berpola pada sektor tertentu di lantai bundar (tidak tertutup penuh)
  const invRx = 1 / Math.max(1, maxRx);
  const invRy = 1 / Math.max(1, maxRy);
  const rowSpan = Math.ceil(maxRy);
  const colSpan = Math.ceil(maxRx * 0.76);
  const rMin = Math.max(0, groundRow - rowSpan);
  const rMax = Math.min(gridRows - 1, groundRow + rowSpan);
  const cMin = Math.max(0, Math.floor(cxCol - colSpan));
  const cMax = Math.min(gridCols - 1, Math.ceil(cxCol + colSpan));

  for (let row = rMin; row <= rMax; row++) {
    const dy = (row - groundRow) * invRy;
    const dySq = dy * dy;
    if (dySq > 0.575) continue;
    for (let col = cMin; col <= cMax; col++) {
      const dx = (col - cxCol) * invRx;
      const rSq = dx * dx + dySq;
      if (rSq < 0.075 || rSq > 0.575) continue;
      const r = Math.sqrt(rSq);
      let band = null;
      for (let b = 0; b < DIAL_SOLID_BANDS.length; b++) {
        const cand = DIAL_SOLID_BANDS[b];
        if (r >= cand.r0 && r <= cand.r1) {
          band = cand;
          break;
        }
      }
      if (!band) continue;

      const reveal = clamp((prog * 1.18 - r * 0.85) / 0.32, 0, 1);
      if (reveal <= 0.04) continue;

      const ang = Math.atan2(dy, dx);
      const sector = Math.sin((ang - time * band.spin) * band.lobes + band.phase);
      if (sector <= band.cut) continue;

      const isEdge = sector < band.cut + 0.16 || r < band.r0 + 0.018 || r > band.r1 - 0.018;
      const depth = (dy / Math.max(0.18, r) + 1) * 0.5;
      let ringWave = 0;
      if (hasImpactWave) {
        const d1 = r - front1;
        const w1 = Math.exp(-d1 * d1 * 34);
        const d2 = r - front2;
        const w2 = front2 > 0 ? 0.62 * Math.exp(-d2 * d2 * 46) : 0;
        ringWave = clamp((w1 + w2) * damp, 0, 1);
      }

      const bright = clamp(0.16 + 0.54 * depth + (isEdge ? 0.16 : 0), 0, 1);
      const bi = Math.min(5, Math.floor(bright * 5.999));
      const ch = ringWave > 0.48
        ? "~"
        : (isEdge ? "=" : ((col + row) % 2 === 0 ? "#" : (NOISE[(col * 31 + row * 17) & 4095] > 0.45 ? "+" : ":")));
      const color = ringWave > 0.28
        ? RIPPLE_LUT[Math.min(5, Math.floor(ringWave * 5.999))]
        : RING_LUT[bi];
      const alpha = alphaBase * reveal * (0.28 + 0.42 * depth + (isEdge ? 0.16 : 0));

      plotCell(
        col,
        row,
        -1.78 + 0.36 * depth + ringWave * 0.06,
        ch,
        color,
        isEdge && depth > 0.45,
        false,
        alpha
      );
    }
  }

  // 2) Alas lingkaran dial menyerupai jam (tanpa angka/jarum) berputar mengitari pohon
  for (let r = 0; r < DIAL_TRACKS.length; r++) {
    const track = DIAL_TRACKS[r];
    const t = track.t;
    const reveal = clamp((prog * 1.18 - t * 0.85) / 0.32, 0, 1);
    if (reveal <= 0.02) continue;

    let ringWave = 0;
    if (hasImpactWave) {
      const d1 = t - front1;
      const w1 = Math.exp(-d1 * d1 * 34);
      const d2 = t - front2;
      const w2 = front2 > 0 ? 0.62 * Math.exp(-d2 * d2 * 46) : 0;
      ringWave = clamp((w1 + w2) * damp, 0, 1);
    }

    const swell = 0.84 + 0.16 * reveal + ringWave * 0.04;
    const rx = maxRx * t * swell;
    const ry = maxRy * t * swell;
    const spin = time * track.spin;

    if (track.mode === "ticks60" || track.mode === "ticks24") {
      const count = track.mode === "ticks60" ? 60 : 24;
      const majorStep = track.mode === "ticks60" ? 5 : 3;
      for (let i = 0; i < count; i++) {
        const isMajor = i % majorStep === 0;
        const a = (i / count) * Math.PI * 2 + spin;
        const x = Math.cos(a) * rx;
        const z = Math.sin(a);
        const y = z * ry - ringWave * 1.2;
        const col = Math.round(cxCol + x);
        const row = Math.round(groundRow + y);
        const depth = (z + 1) * 0.5;
        const bright = (isMajor ? 0.65 : 0.32) + (isMajor ? 0.35 : 0.58) * depth;
        const bi = Math.min(5, Math.floor(bright * 5.999));
        const ch = isMajor
          ? (track.mode === "ticks60" ? "◆" : "◇")
          : (ringWave > 0.4 ? "~" : "·");
        const color = ringWave > 0.28
          ? RIPPLE_LUT[Math.min(5, Math.floor(ringWave * 5.999))]
          : (isMajor ? "#ffffff" : RING_LUT[bi]);
        const alpha = alphaBase * reveal * ((isMajor ? 0.72 : 0.42) + (isMajor ? 0.28 : 0.52) * depth);
        plotCell(
          col,
          row,
          -1.66 + 0.34 * depth + ringWave * 0.06,
          ch,
          color,
          isMajor || ringWave > 0.45,
          (isMajor && depth > 0.5) || ringWave > 0.68,
          alpha
        );
      }
      continue;
    }

    const steps = Math.max(48, Math.floor(rx * 2 * Math.PI * 1.25));
    for (let i = 0; i < steps; i++) {
      const u = i / steps;
      const a = u * Math.PI * 2 + spin;

      if (track.mode === "arcs") {
        if (Math.sin(u * Math.PI * 2 * 12) < -0.25) continue;
      } else if (track.mode === "gear") {
        if (Math.sin(u * Math.PI * 2 * 6) < -0.35) continue;
      } else if (track.mode === "collar") {
        if (i % 2 === 1 && Math.sin(u * Math.PI * 2 * 8) < 0) continue;
      }

      const x = Math.cos(a) * rx;
      const z = Math.sin(a);
      const y = z * ry - ringWave * 1.2;
      const col = Math.round(cxCol + x);
      const row = Math.round(groundRow + y);
      const depth = (z + 1) * 0.5;
      const bright = 0.36 + 0.64 * depth;
      const bi = Math.min(5, Math.floor(bright * 5.999));

      let ch = "=";
      if (track.mode === "bezel") ch = i % 5 === 0 ? "+" : (i % 2 === 0 ? "=" : "-");
      else if (track.mode === "arcs") ch = i % 4 === 0 ? "~" : "-";
      else if (track.mode === "gear") ch = i % 6 === 0 ? "✦" : (i % 2 === 0 ? "=" : "·");
      else ch = i % 3 === 0 ? "*" : "-";
      if (ringWave > 0.42) ch = "~";

      const color = ringWave > 0.25
        ? RIPPLE_LUT[Math.min(5, Math.floor(ringWave * 5.999))]
        : RING_LUT[bi];
      const alpha = alphaBase * reveal * (0.48 + 0.52 * depth);

      plotCell(
        col,
        row,
        -1.66 + 0.34 * depth + ringWave * 0.06,
        ch,
        color,
        (track.mode === "bezel" && depth > 0.55) || ringWave > 0.45,
        ringWave > 0.68,
        alpha
      );
    }
  }

  // 3) Takik radial pendek (12 luar + 8 dalam) memperkuat kesan dial jam berputar searah
  const spokeGroups = [
    { count: 12, r0: 0.80, r1: 0.96, spin: 0.20, ch: ":" },
    { count: 8,  r0: 0.47, r1: 0.59, spin: 0.24, ch: "·" },
  ];
  for (const grp of spokeGroups) {
    const reveal = clamp((prog * 1.18 - grp.r1 * 0.85) / 0.32, 0, 1);
    if (reveal <= 0.02) continue;
    const spin = time * grp.spin;
    for (let k = 0; k < grp.count; k++) {
      const a = (k / grp.count) * Math.PI * 2 + spin;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const depth = (sinA + 1) * 0.5;
      const alpha = alphaBase * reveal * (0.45 + 0.55 * depth);
      for (let s = 0; s <= 2; s++) {
        const t = grp.r0 + (grp.r1 - grp.r0) * (s / 2);
        const col = Math.round(cxCol + cosA * maxRx * t);
        const row = Math.round(groundRow + sinA * maxRy * t);
        plotCell(
          col,
          row,
          -1.66 + 0.34 * depth,
          s === 1 ? grp.ch : "|",
          depth > 0.55 ? "#eef4ff" : RING_LUT[3],
          depth > 0.65,
          false,
          alpha
        );
      }
    }
  }
}

function populateTrunk(cxCol, groundRow) {
  if (!state.groundActive || state.seedProgress < 1) return;
  const g1 = easeOutCubic(clamp((state.groundProgress - 0.06) / 0.80, 0, 1));
  if (g1 <= 0.01) return;
  const treeExt = state.treeProgress > 0.01
    ? easeOutCubic(clamp(state.treeProgress / 0.24, 0, 1))
    : 0;
  const exactRows = 2.0 * g1 + 2.0 * treeExt;
  const maxR = Math.ceil(exactRows);

  for (let r = 0; r < maxR; r++) {
    const rowFrac = clamp(exactRows - r, 0, 1);
    if (rowFrac <= 0.03) continue;
    const isTip = rowFrac < 0.85;
    for (let c = -3; c <= 3; c++) {
      const ac = Math.abs(c);
      if (ac === 3 && g1 < 0.50) continue;
      if (ac === 2 && g1 < 0.28) continue;
      const wFade = ac === 3 ? clamp((g1 - 0.50) / 0.30, 0, 1) : (ac === 2 ? clamp((g1 - 0.28) / 0.30, 0, 1) : 1);
      const colAlpha = rowFrac * wFade;
      if (colAlpha <= 0.04) continue;
      let ch = ac === 3 ? "|" : (ac <= 1 ? "#" : "|");
      if (isTip) {
        ch = rowFrac < 0.35 ? "·" : (rowFrac < 0.65 ? ":" : ch);
      }
      // Shading silinder 3D batang kayu (kiri-tengah hangat cerah, tepi kanan gelap)
      const barkColor = c <= -2
        ? "#8e5226"
        : (c <= 0 ? "#c87a38" : (c === 1 ? "#a45e28" : "#5c3216"));
      plotCell(
        cxCol + c,
        groundRow - r,
        0.24 - ac * 0.035,
        ch,
        barkColor,
        c <= 0 && c >= -1 && !isTip,
        false,
        colAlpha
      );
    }
  }
}

// Precomputed sampel sudut depan kerucut (0..PI) untuk rasterisasi 3D pohon bebas artefak
const TREE_ARC_N = 96;
const TREE_COS = new Float32Array(TREE_ARC_N + 1);
const TREE_SIN = new Float32Array(TREE_ARC_N + 1);
for (let i = 0; i <= TREE_ARC_N; i++) {
  const th = (Math.PI * i) / TREE_ARC_N;
  TREE_COS[i] = Math.cos(th);
  TREE_SIN[i] = Math.sin(th);
}
let rowColTheta = new Float32Array(256);
let rowColZ = new Float32Array(256);
let rowColScale = new Float32Array(256);
let rowPrevFinal = new Int16Array(256);

function populateTree3D(cxCol, trunkTopRow, treeRows, maxRadiusCols) {
  if (state.treeProgress <= 0.01) return;
  const rotY = state.time * 0.42;
  const visExact = treeRows * state.treeProgress;
  const visRows = Math.max(1, Math.ceil(visExact));
  const time = state.time;
  const beat = state.beat;
  const party = state.partyAlpha;
  const partySweep = party * party * (3 - 2 * party);
  const partyFront = 1.18 - partySweep * 1.40;
  const frontierActive = state.treeProgress < 0.995;

  if (rowColTheta.length < gridCols) {
    rowColTheta = new Float32Array(gridCols);
    rowColZ = new Float32Array(gridCols);
    rowColScale = new Float32Array(gridCols);
    rowPrevFinal = new Int16Array(gridCols);
  }
  rowPrevFinal.fill(-1);
  let prevTierI = -1;

  // Rasterisasi busur depan [0..PI]: mengembalikan bentuk pohon bertingkat
  // yang kaya kedalaman 3D tanpa lipatan atau belahan ganda.
  for (let rowIdx = 0; rowIdx < visRows; rowIdx++) {
    const nh = rowIdx / Math.max(1, treeRows - 1); // 0 bawah -> 1 puncak
    const tierPos = nh * TIER_COUNT;
    const tierI = Math.min(TIER_COUNT - 1, Math.floor(tierPos));
    const tierV = clamp(tierPos - tierI, 0, 1); // 0 tepi bawah -> 1 puncak tingkat
    if (tierI !== prevTierI) {
      rowPrevFinal.fill(-1);
      prevTierI = tierI;
    }
    const rad = treeRadiusAt(nh) * maxRadiusCols;
    if (rad < 0.6) continue;

    const rowAlpha = frontierActive && rowIdx === visRows - 1
      ? clamp(visExact - rowIdx, 0.18, 1)
      : 1;
    const row = trunkTopRow - rowIdx;
    const depthScale = (rad * cellW / cellH) * 0.14;
    const isFrontier = frontierActive && rowIdx >= visRows - 2;

    // Kecerahan lampu pelangi per baris: menyala mulus dari puncak ke bawah
    const rowPartyRaw = partySweep <= 0.005 ? 0 : clamp((nh - partyFront) / 0.22, 0, 1);
    const rowParty = rowPartyRaw * rowPartyRaw * (3 - 2 * rowPartyRaw);
    const cascadeWave = rowParty > 0.08 && rowParty < 0.94;

    rowColZ.fill(-9999);
    let minC = gridCols;
    let maxC = -1;

    let prevCol = 0;
    let prevTh = 0;
    let prevZ = 0;
    let prevScale = 1;
    for (let i = 0; i <= TREE_ARC_N; i++) {
      const th = (Math.PI * i) / TREE_ARC_N;
      const bScale = treeAngularScale(th - rotY, nh);
      const curCol = cxCol + TREE_COS[i] * rad * bScale;
      const curZ = TREE_SIN[i] * bScale * 0.72;

      if (i > 0) {
        const cStart = Math.max(0, Math.ceil(Math.min(prevCol, curCol)));
        const cEnd = Math.min(gridCols - 1, Math.floor(Math.max(prevCol, curCol)));
        const span = curCol - prevCol;
        for (let c = cStart; c <= cEnd; c++) {
          const u = Math.abs(span) < 1e-4 ? 0.5 : (c - prevCol) / span;
          const zVal = prevZ + (curZ - prevZ) * u;
          if (zVal > rowColZ[c]) {
            rowColZ[c] = zVal;
            rowColTheta[c] = prevTh + (th - prevTh) * u;
            rowColScale[c] = prevScale + (bScale - prevScale) * u;
            if (c < minC) minC = c;
            if (c > maxC) maxC = c;
          }
        }
      }
      prevCol = curCol;
      prevTh = th;
      prevZ = curZ;
      prevScale = bScale;
    }

    for (let col = minC; col <= maxC; col++) {
      const zf = rowColZ[col];
      if (zf < -100) continue;
      const theta = rowColTheta[col];
      const bScale = rowColScale[col];
      const localAngle = theta - rotY;
      const x = Math.cos(theta);
      const finalRow = Math.min(trunkTopRow, row + Math.round(zf * depthScale));
      if (finalRow < 0 || finalRow >= gridRows) continue;

      // Koordinat silinder untuk tekstur & garland yang ikut berputar
      const uu = ((localAngle / (Math.PI * 2)) % 1 + 1) % 1;
      const n = NOISE[(rowIdx * 53 + ((uu * 97) | 0) * 17 + 7) & 4095];

      // Pita spiral pelangi di frontier pembangunan pohon
      if (isFrontier) {
        const hue = (uu * 360 + time * 260) % 360;
        plotCell(
          col,
          finalRow,
          zf + 0.35,
          n > 0.5 ? "=" : "-",
          `hsl(${hue.toFixed(0)},100%,72%)`,
          true,
          true
        );
        continue;
      }

      // Shading 3D volumetrik:
      // - Key light silinder dari depan-kiri-atas + falloff kedalaman (zf)
      // - Tonjolan cabang (bScale) sejajar dengan siluet rotasi + lipatan ranting halus
      // - Overhang tiap tingkat: tepi bawah menangkap cahaya, bagian atasnya berbayang
      const twigFold = Math.cos(localAngle * 6 + tierI * 1.35) * 0.055;
      let light =
        0.34 +
        0.15 * (-x) +
        0.42 * (zf - 0.16) +
        (bScale - 1.0) * 0.55 +
        twigFold +
        (n - 0.5) * 0.11;
      if (tierV < 0.24) light += 0.28 * (1 - tierV / 0.24);
      else if (tierV > 0.52) light -= 0.30 * Math.pow((tierV - 0.52) / 0.48, 1.32);
      light += (nh - 0.5) * 0.06;
      light = clamp(light, 0, 1);

      // Pita lampu Natal pelangi 3D melilit penuh badan pohon (mengikuti depth & lipatan cabang terbaru)
      if (rowParty > 0.03 && zf > 0.02) {
        const spiralBase = localAngle - nh * Math.PI * 2 * SPIRAL_TURNS;
        const d1 = Math.abs((((spiralBase % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        const d2 = Math.abs(((((spiralBase + Math.PI) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        const minD = d1 < d2 ? d1 : d2;
        const band = clamp(0.32 / Math.max(0.26, treeRadiusAt(nh)), 0.28, 0.88);
        if (minD < band) {
          const strand = d1 <= d2 ? 0 : 1;
          const distNorm = minD / band;
          const zDepth = clamp((zf - 0.02) / 0.76, 0, 1);
          const hueNorm = ((nh * 1.6 + strand * 0.5 + uu * 0.35 - time * 0.16) % 1 + 1) % 1;
          const twinkle = 0.5 + 0.5 * Math.sin(time * 5.0 + nh * 18 + uu * 12 + strand * 2.1);
          const isBulb = distNorm < 0.48 && (((uu * 14 + rowIdx * 0.35) % 1) < 0.34);
          const lumIdx = isBulb || cascadeWave || (zDepth > 0.42 && twinkle > 0.58) || beat > 0.32 ? 1 : 0;
          const alpha = rowAlpha * rowParty * clamp((0.64 + 0.36 * zDepth) * (1 - distNorm * 0.20), 0, 1);
          const gch = isBulb ? (twinkle > 0.55 ? "✦" : "@") : (distNorm < 0.5 ? "*" : "+");
          plotCell(
            col,
            finalRow,
            zf + 0.11,
            gch,
            lightColor(hueNorm, lumIdx, alpha),
            true,
            (isBulb || cascadeWave || twinkle > 0.84) && zDepth > 0.20,
            alpha
          );
          continue;
        }
      }

      const tw = ((rowIdx * 5 + ((uu * 97) | 0) * 7 + ((time * 1.8) | 0)) & 31) === 0;
      if (tw) light = Math.min(1, light + 0.08);

      const li = Math.min(15, Math.floor(light * 15.999));
      const color = TREE_LUT[li];

      // Glyph bergradasi sesuai depth: padat di bagian depan, lebih halus di bayangan dalam
      let ch;
      if (light > 0.78) ch = n > 0.55 ? "#" : (n > 0.25 ? "%" : "@");
      else if (light > 0.58) ch = n > 0.5 ? "#" : (n > 0.2 ? "%" : "=");
      else if (light > 0.40) ch = n > 0.45 ? "=" : (n > 0.2 ? "#" : "+");
      else if (light > 0.24) ch = n > 0.45 ? "=" : (n > 0.2 ? "+" : ":");
      else ch = n > 0.5 ? ":" : (n > 0.2 ? "-" : "·");

      plotCell(col, finalRow, zf, ch, color, light > 0.44, light > 0.82, rowAlpha);
      const prevRow = rowPrevFinal[col];
      if (prevRow >= 0 && prevRow - finalRow === 2) {
        plotCell(col, finalRow + 1, zf - 0.01, ch, color, light > 0.44, false, rowAlpha);
      }
      rowPrevFinal[col] = finalRow;
    }
  }

  // Ornamen bola berkedip yang ikut berputar 3D (menyesuaikan depth pohon terbaru)
  for (const o of treeOrnaments) {
    if (o.h > state.treeProgress) continue;
    const angle = o.angle + rotY;
    const branchScale = treeAngularScale(o.angle, o.h);
    const rad = treeRadiusAt(o.h) * maxRadiusCols * 1.03 * branchScale;
    const zf = Math.sin(angle) * branchScale * 0.72;
    if (zf < 0.01) continue; // Tersembunyi di belakang pohon

    const col = Math.round(cxCol + Math.cos(angle) * rad);
    const depthScale = (rad * cellW / cellH) * 0.14;
    const row = Math.min(trunkTopRow, Math.round(trunkTopRow - o.h * treeRows + zf * depthScale));
    const pulse = 0.62 + 0.38 * Math.sin(time * 3.6 + o.phase) + beat * 0.28;
    plotCell(col, row, zf + 0.14, o.glyph, o.color, true, pulse > 0.9, 1);
  }

  // Bohlam lampu pelangi 3D menonjol di sepanjang spiral (selaras depth terbaru & menyala dari atas ke bawah)
  if (partySweep > 0.005) {
    for (const b of partyBulbs) {
      if (b.h > state.treeProgress) continue;
      const bulbPartyRaw = clamp((b.h - partyFront) / 0.22, 0, 1);
      if (bulbPartyRaw <= 0.03) continue;
      const bulbParty = bulbPartyRaw * bulbPartyRaw * (3 - 2 * bulbPartyRaw);

      const angle = b.angle + rotY;
      const branchScale = treeAngularScale(b.angle, b.h);
      const rad = treeRadiusAt(b.h) * maxRadiusCols * 1.05 * branchScale;
      const zf = Math.sin(angle) * branchScale * 0.72;
      if (zf < -0.03) continue;

      const col = Math.round(cxCol + Math.cos(angle) * rad);
      const depthScale = (rad * cellW / cellH) * 0.14;
      const row = Math.min(trunkTopRow, Math.round(trunkTopRow - b.h * treeRows + zf * depthScale));
      const zDepth = clamp((zf + 0.03) / 0.76, 0, 1);
      const hueNorm = ((b.hueBase - time * 0.16) % 1 + 1) % 1;
      const pulse = 0.55 + 0.45 * Math.sin(time * 4.8 + b.phase) + beat * 0.35;
      const isWaveFront = bulbParty > 0.08 && bulbParty < 0.94;
      const alpha = bulbParty * clamp(0.68 + 0.32 * zDepth, 0, 1);
      plotCell(
        col,
        row,
        zf + 0.18,
        b.glyph,
        lightColor(hueNorm, isWaveFront || pulse > 0.66 ? 1 : 0, alpha),
        true,
        bulbParty > 0.25 && zDepth > 0.18,
        alpha
      );
    }
  }
}

function emitBuildParticles(cx, trunkTopY, treeHeight, maxRadiusPx) {
  if (!state.building || state.treeProgress >= 0.995) return;
  const curY = trunkTopY - state.treeProgress * treeHeight;
  const rad = Math.max(24, treeRadiusAt(state.treeProgress) * maxRadiusPx * 1.15);

  for (let i = 0; i < 3; i++) {
    const a = Math.random() * Math.PI * 2;
    buildParticles.push({
      x: cx + Math.cos(a) * rad,
      y: curY + (Math.random() - 0.5) * 14,
      vx: (Math.random() - 0.5) * 28,
      vy: -25 - Math.random() * 55,
      life: 0.7 + Math.random() * 0.5,
      maxLife: 1.0,
      hue: (state.time * 240 + Math.random() * 140) % 360,
      ch: Math.random() > 0.5 ? "*" : "·",
    });
  }
}

function drawBuildFX(dt, cx, trunkTopY, treeHeight, maxRadiusPx) {
  // Pita helix pelangi aktif selama pohon sedang dibangun
  if (state.building && state.treeProgress < 0.995) {
    const curY = trunkTopY - state.treeProgress * treeHeight;
    const rad = Math.max(26, treeRadiusAt(state.treeProgress) * maxRadiusPx * 1.25);

    ctx.save();
    ctx.font = `bold ${Math.max(8, cellH - 1)}px 'JetBrains Mono', Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const count = 28;
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const a = state.time * 7 + t * Math.PI * 2;
      const x = cx + Math.cos(a) * rad;
      const y = curY + Math.sin(a) * rad * 0.22;
      const hue = (t * 360 + state.time * 220) % 360;
      const col = `hsl(${hue.toFixed(0)},100%,72%)`;
      ctx.fillStyle = col;
      ctx.fillText(i % 2 === 0 ? "=" : "-", x, y);

      // Bloom murah berupa titik di layer 1/3 resolusi
      bloomCtx.globalAlpha = 0.8;
      bloomCtx.fillStyle = col;
      bloomCtx.beginPath();
      bloomCtx.arc(x, y, cellW * 0.7, 0, Math.PI * 2);
      bloomCtx.fill();
    }
    ctx.restore();
    bloomCtx.globalAlpha = 1;
  }

  // Update & draw sparkle particles
  ctx.save();
  ctx.font = `${Math.max(8, cellH - 1)}px 'JetBrains Mono', Consolas, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = buildParticles.length - 1; i >= 0; i--) {
    const p = buildParticles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) {
      buildParticles.splice(i, 1);
      continue;
    }
    const alpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = `hsla(${p.hue.toFixed(0)},100%,76%,${alpha.toFixed(2)})`;
    ctx.fillText(p.ch, p.x, p.y);
  }
  ctx.restore();
}

const giftSortedBack = [];
const giftSortedFront = [];

function updateGiftOrbits() {
  giftSortedBack.length = 0;
  giftSortedFront.length = 0;
  if (state.giftsProgress <= 0.01) return;

  const orbitSpin = state.time * 0.20;
  for (let i = 0; i < GIFT_SPECS.length; i++) {
    const g = GIFT_SPECS[i];
    const a = g.angle + orbitSpin;
    const item = { g, a, sinA: Math.sin(a), cosA: Math.cos(a) };
    if (item.sinA < 0) giftSortedBack.push(item);
    else giftSortedFront.push(item);
  }
  giftSortedBack.sort((a, b) => a.sinA - b.sinA);
  giftSortedFront.sort((a, b) => a.sinA - b.sinA);
}

function drawGiftBoxSubpixel(g, gxPx, gyPx, persp, giftAlpha, pop) {
  const mobileScale = gridCols < 95 ? 0.80 : 1.0;
  const totalScale = persp * mobileScale;
  const fw = g.fw;
  const h = g.h;
  const ribC = (fw - 1) * 0.5;
  const ribR = Math.floor(h * 0.45);
  const fontPx = Math.max(9, Math.round(cellH * 1.24));
  const normalFont = `${fontPx}px 'JetBrains Mono', Consolas, monospace`;
  const boldFont = `bold ${fontPx}px 'JetBrains Mono', Consolas, monospace`;

  const sideCols = 2;
  const totalW = (fw + sideCols) * cellW;
  const xStart = -totalW * 0.5 + cellW * 0.5;
  const yBase = 0;

  ctx.save();
  ctx.translate(gxPx, gyPx);
  ctx.scale(totalScale, totalScale);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Bayangan lembut di lantai tepat di bawah alas kotak 3D
  if (pop > 0.35) {
    ctx.font = normalFont;
    ctx.fillStyle = "rgb(6,9,14)";
    ctx.globalAlpha = 0.78 * giftAlpha;
    for (let c = -1; c <= fw + sideCols; c++) {
      const isEdge = c < 1 || c >= fw + sideCols;
      const sx = xStart + c * cellW;
      const sy = yBase + cellH * (c >= fw ? 0.55 : 0.82);
      ctx.fillText(isEdge ? "·" : ":", sx, sy);
    }
  }

  // Mask gelap solid di balik badan kotak agar garis lantai tidak tembus
  const leftX = xStart - cellW * 0.42;
  const rightFrontX = xStart + (fw - 0.55) * cellW;
  const rightBackX = xStart + (fw - 1 + sideCols + 0.42) * cellW;
  const bottomY = yBase + cellH * 0.42;
  const frontTopY = yBase - (h - 1) * cellH - cellH * 0.36;
  const sideLiftY = sideCols * cellH * 0.42;
  const lidBackX = leftX + 2 * cellW * 0.95;
  const lidTopY = yBase - (h - 1) * cellH - 2 * cellH * 0.45 - cellH * 0.38;
  ctx.fillStyle = "#12131a";
  ctx.globalAlpha = 0.95 * giftAlpha;
  ctx.beginPath();
  ctx.moveTo(leftX, bottomY);
  ctx.lineTo(rightFrontX, bottomY);
  ctx.lineTo(rightBackX, bottomY - sideLiftY);
  ctx.lineTo(rightBackX, lidTopY);
  ctx.lineTo(lidBackX, lidTopY);
  ctx.lineTo(leftX, frontTopY);
  ctx.closePath();
  ctx.fill();

  // 1) Sisi depan 3D (terang, padat, pita silang tepat di tengah)
  for (let r = 0; r < h; r++) {
    const py = yBase - r * cellH;
    const isLidEdge = r === h - 1;
    const isUnderLid = h >= 4 && r === h - 2;
    const isRibRow = h >= 3 && r === ribR;
    for (let c = 0; c < fw; c++) {
      const px = xStart + c * cellW;
      const isRibCol = Math.abs(c - ribC) < 0.2;
      let ch;
      let color;
      let bold = false;
      if (isLidEdge) {
        ch = isRibCol ? "+" : "=";
        color = isRibCol ? g.ribbon : g.top;
        bold = true;
      } else if (isRibRow) {
        ch = isRibCol ? "+" : "=";
        color = g.ribbon;
        bold = true;
      } else if (isRibCol) {
        ch = "H";
        color = g.ribbon;
        bold = true;
      } else if (isUnderLid) {
        ch = "#";
        color = g.mid;
      } else {
        ch = "#";
        color = g.box;
      }
      ctx.font = bold ? boldFont : normalFont;
      ctx.fillStyle = color;
      ctx.globalAlpha = giftAlpha;
      ctx.fillText(ch, px, py);
    }
  }

  // 2) Sisi samping kanan 3D (kompak 2 kolom miring halus memberi volume tanpa gerigi)
  for (let sc = 1; sc <= sideCols; sc++) {
    const px = xStart + (fw - 1 + sc) * cellW;
    const liftY = sc * cellH * 0.42;
    const isSideRib = sc === 1;
    for (let r = 0; r < h; r++) {
      const py = yBase - liftY - r * cellH;
      const isLidEdge = r === h - 1;
      const isRibRow = h >= 3 && r === ribR;
      let ch;
      let color;
      let bold = false;
      if (isLidEdge) {
        ch = isSideRib ? "+" : "=";
        color = isSideRib ? g.ribbon : g.top;
        bold = true;
      } else if (isRibRow) {
        ch = isSideRib ? "+" : "=";
        color = g.ribbon;
        bold = true;
      } else if (isSideRib) {
        ch = "H";
        color = g.ribbon;
        bold = true;
      } else {
        ch = sc === sideCols ? "%" : "#";
        color = g.shade;
      }
      ctx.font = bold ? boldFont : normalFont;
      ctx.fillStyle = color;
      ctx.globalAlpha = giftAlpha;
      ctx.fillText(ch, px, py);
    }
  }

  // 3) Tutup atas 3D (permukaan miring halus + pita atas)
  const lidRows = 2;
  for (let tr = 1; tr <= lidRows; tr++) {
    const py = yBase - (h - 1) * cellH - tr * cellH * 0.45;
    const shiftX = tr * cellW * 0.95;
    const isBackRim = tr === lidRows;
    const isTopRibRow = tr === 1;
    for (let c = 0; c < fw; c++) {
      const px = xStart + shiftX + c * cellW;
      const isTopRibCol = Math.abs(c - ribC) < 0.2;
      const isRib = isTopRibRow || isTopRibCol;
      const ch = isRib
        ? (isTopRibRow && isTopRibCol ? "+" : "=")
        : (isBackRim ? "=" : "#");
      ctx.font = boldFont;
      ctx.fillStyle = isRib ? g.ribbon : g.top;
      ctx.globalAlpha = giftAlpha;
      ctx.fillText(ch, px, py);
    }
  }

  // 4) Pita bow 3D bercahaya di atas tutup kado
  if (pop > 0.68) {
    const bowX = xStart + ribC * cellW + cellW * 0.95;
    const bowY = yBase - (h - 1) * cellH - cellH * 1.45;
    ctx.font = boldFont;
    ctx.fillStyle = g.ribbon;
    ctx.globalAlpha = giftAlpha;
    ctx.fillText("*", bowX - cellW, bowY);
    ctx.fillText("o", bowX, bowY);
    ctx.fillText("*", bowX + cellW, bowY);

    // Bloom lembut pada bow pita kado
    bloomCtx.save();
    bloomCtx.setTransform(1 / 3, 0, 0, 1 / 3, 0, 0);
    bloomCtx.translate(gxPx, gyPx);
    bloomCtx.scale(totalScale, totalScale);
    bloomCtx.globalAlpha = Math.min(1, giftAlpha * 0.62);
    bloomCtx.fillStyle = g.ribbon;
    const r = Math.max(2.0, cellW * 0.72);
    bloomCtx.fillRect(bowX - r * 1.6, bowY - r, r * 3.2, r * 2);
    bloomCtx.restore();
  }

  ctx.restore();
}

function drawGiftsSmooth(layer, cxPx, groundYPx) {
  if (state.giftsProgress <= 0.01) return;
  const list = layer === "back" ? giftSortedBack : giftSortedFront;
  if (list.length === 0) return;

  const pop = clamp(state.giftsProgress, 0, 1);
  const popScale = clamp(easeOutBack(pop), 0, 1.06);
  const giftAlpha = clamp(pop * 2.2, 0, 1);
  const orbitBoost = gridCols < 95 ? 1.10 : 1.0;
  const rxPx = gridCols * 0.44 * cellW * orbitBoost;
  const ryPx = gridRows * 0.145 * cellH;

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const depthNorm = (item.sinA + 1) * 0.5;
    const persp = (0.84 + 0.22 * depthNorm) * popScale;
    const gxPx = cxPx + item.cosA * rxPx * item.g.dist;
    const gyPx = groundYPx + item.sinA * ryPx * item.g.dist;
    drawGiftBoxSubpixel(item.g, gxPx, gyPx, persp, giftAlpha, pop);
  }
}

function updateReindeerTrail(dt, orbitState) {
  for (let i = reindeerTrail.length - 1; i >= 0; i--) {
    const p = reindeerTrail[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) reindeerTrail.splice(i, 1);
  }

  if (!orbitState.active || state.reindeerAlpha <= 0.15) return;
  reindeerEmitAcc += dt;
  while (reindeerEmitAcc >= 0.042) {
    reindeerEmitAcc -= 0.042;
    if (reindeerTrail.length >= 48) break;
    const rearOffsetX = orbitState.facingDir * cellW * 5.2 * orbitState.persp;
    const spreadY = (Math.random() - 0.5) * cellH * 2.2 * orbitState.persp;
    reindeerTrail.push({
      x: orbitState.gxPx + rearOffsetX + (Math.random() - 0.5) * 4,
      y: orbitState.gyPx + cellH * 1.1 * orbitState.persp + spreadY,
      vx: orbitState.facingDir * (14 + Math.random() * 18),
      vy: 6 + Math.random() * 14,
      life: 0.55 + Math.random() * 0.30,
      maxLife: 0.85,
      layer: orbitState.layer,
      color: Math.random() > 0.42 ? "#ffd166" : "#9be7ff",
      ch: Math.random() > 0.55 ? "✦" : (Math.random() > 0.45 ? "*" : "·"),
    });
  }
}

function drawReindeerOrbit(layer, orbitState) {
  // 1) Jejak debu bintang sesuai lapisan depan/belakang
  const trailFontPx = Math.max(8, Math.round(cellH * 1.05));
  if (reindeerTrail.length > 0) {
    ctx.save();
    ctx.font = `bold ${trailFontPx}px 'JetBrains Mono', Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    bloomCtx.save();
    bloomCtx.setTransform(1 / 3, 0, 0, 1 / 3, 0, 0);
    for (let i = 0; i < reindeerTrail.length; i++) {
      const p = reindeerTrail[i];
      if (p.layer !== layer) continue;
      const a = clamp((p.life / p.maxLife) * Math.max(0.25, state.reindeerAlpha), 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillText(p.ch, p.x, p.y);
      if (p.ch !== "·") {
        bloomCtx.globalAlpha = a * 0.58;
        bloomCtx.fillStyle = p.color;
        bloomCtx.beginPath();
        bloomCtx.arc(p.x, p.y, Math.max(1.8, cellW * 0.55), 0, Math.PI * 2);
        bloomCtx.fill();
      }
    }
    bloomCtx.restore();
    ctx.restore();
  }

  if (!orbitState.active || orbitState.layer !== layer) return;

  const pose = REINDEER_POSES[orbitState.poseIdx];
  const rows = pose.length;
  const cols = pose[0].length;
  const pulse = 0.90 + 0.10 * Math.sin(state.time * 4.2) + state.beat * 0.10;
  const alpha = clamp(state.reindeerAlpha * pulse, 0, 1);
  const bucket = Math.max(0, Math.min(20, Math.round(alpha * 20)));
  const cWhite = DEER_LUT.white[bucket];
  const cBlue = DEER_LUT.blue[bucket];
  const cDark = DEER_LUT.dark[bucket];
  const cNose = DEER_LUT.nose[bucket];
  const cScarf = DEER_LUT.scarf[bucket];
  const cBell = DEER_LUT.bell[bucket];

  const fontPx = Math.max(9, Math.round(cellH * 1.24));
  const normalFont = `${fontPx}px 'JetBrains Mono', Consolas, monospace`;
  const boldFont = `bold ${fontPx}px 'JetBrains Mono', Consolas, monospace`;
  const halfC = (cols - 1) * 0.5;
  const halfR = (rows - 1) * 0.5;

  ctx.save();
  ctx.translate(orbitState.gxPx, orbitState.gyPx);
  ctx.scale(orbitState.facingDir * orbitState.persp, orbitState.persp);
  ctx.rotate(orbitState.tiltRad);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Lapisan backdrop gelap tipis di balik badan agar siluet tetap kontras saat melintas di depan pohon
  if (layer === "front") {
    ctx.fillStyle = `rgba(18,19,26,${(0.75 * alpha).toFixed(2)})`;
    ctx.fillRect((2 - halfC - 0.5) * cellW, (3 - halfR - 0.4) * cellH, 6.2 * cellW, 3.2 * cellH);
    ctx.fillRect((2 - halfC - 0.4) * cellW, (6.4 - halfR) * cellH, 11.4 * cellW, 3.4 * cellH);
  }

  bloomCtx.save();
  bloomCtx.setTransform(1 / 3, 0, 0, 1 / 3, 0, 0);
  bloomCtx.translate(orbitState.gxPx, orbitState.gyPx);
  bloomCtx.scale(orbitState.facingDir * orbitState.persp, orbitState.persp);
  bloomCtx.rotate(orbitState.tiltRad);

  let prevBold = null;
  let prevColor = "";
  for (let r = 0; r < rows; r++) {
    const line = pose[r];
    const py = (r - halfR) * cellH;
    for (let c = 0; c < cols; c++) {
      const ch = line[c];
      if (ch === " ") continue;
      const px = (c - halfC) * cellW;

      let glyph = ch;
      let color = cBlue;
      let bold = false;
      if (ch === "R") {
        glyph = "●";
        color = cNose;
        bold = true;
        bloomCtx.globalAlpha = Math.min(1, alpha * 0.92);
        bloomCtx.fillStyle = "#ff385c";
        bloomCtx.beginPath();
        bloomCtx.arc(px, py, Math.max(2.6, cellW * 1.15), 0, Math.PI * 2);
        bloomCtx.fill();
      } else if (ch === "B") {
        glyph = "◆";
        color = cBell;
        bold = true;
        bloomCtx.globalAlpha = Math.min(1, alpha * 0.72);
        bloomCtx.fillStyle = "#ffd166";
        bloomCtx.beginPath();
        bloomCtx.arc(px, py, Math.max(2.0, cellW * 0.85), 0, Math.PI * 2);
        bloomCtx.fill();
      } else if (ch === "S") {
        glyph = "~";
        color = cScarf;
        bold = true;
      } else if (ch === "o") {
        color = cDark;
      } else if (ch === "#") {
        color = cWhite;
        bold = true;
      } else if (ch === "*") {
        color = cWhite;
        bold = true;
        if (r <= 2) {
          bloomCtx.globalAlpha = Math.min(1, alpha * 0.40);
          bloomCtx.fillStyle = "#d8f3ff";
          bloomCtx.beginPath();
          bloomCtx.arc(px, py, Math.max(1.6, cellW * 0.65), 0, Math.PI * 2);
          bloomCtx.fill();
        }
      } else if (ch === "/" || ch === "\\" || ch === "|") {
        bold = true;
      }

      if (bold !== prevBold) {
        ctx.font = bold ? boldFont : normalFont;
        prevBold = bold;
      }
      if (color !== prevColor) {
        ctx.fillStyle = color;
        prevColor = color;
      }
      ctx.fillText(glyph, px, py);
    }
  }

  bloomCtx.restore();
  ctx.restore();
}

function resetBloomLayer() {
  bloomCtx.setTransform(1, 0, 0, 1, 0, 0);
  bloomCtx.clearRect(0, 0, bloomW, bloomH);
  bloomCtx.setTransform(1 / 3, 0, 0, 1 / 3, 0, 0);
}

function flushZBufferRange(zMin, zMax) {
  const fontPx = Math.max(9, Math.round(cellH * 1.24));
  const normalFont = `${fontPx}px 'JetBrains Mono', Consolas, monospace`;
  const boldFont = `bold ${fontPx}px 'JetBrains Mono', Consolas, monospace`;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Pass 1: sel normal
  ctx.font = normalFont;
  let prevAlpha = 1;
  let prevColor = "";
  ctx.globalAlpha = 1;
  for (let row = 0; row < gridRows; row++) {
    const py = rowY[row];
    const rowOff = row * gridCols;
    for (let col = 0; col < gridCols; col++) {
      const cell = zBuf[rowOff + col];
      if (!cell.ch || cell.bold || cell.z < zMin || cell.z >= zMax) continue;
      if (cell.alpha !== prevAlpha) {
        ctx.globalAlpha = cell.alpha;
        prevAlpha = cell.alpha;
      }
      if (cell.color !== prevColor) {
        ctx.fillStyle = cell.color;
        prevColor = cell.color;
      }
      ctx.fillText(cell.ch, colX[col], py);
    }
  }

  // Pass 2: sel bold + gambar emissive ke layer bloom (tanpa shadowBlur per sel)
  ctx.font = boldFont;
  prevAlpha = 1;
  prevColor = "";
  ctx.globalAlpha = 1;
  for (let row = 0; row < gridRows; row++) {
    const py = rowY[row];
    const rowOff = row * gridCols;
    for (let col = 0; col < gridCols; col++) {
      const cell = zBuf[rowOff + col];
      if (!cell.ch || !cell.bold || cell.z < zMin || cell.z >= zMax) continue;
      if (cell.alpha !== prevAlpha) {
        ctx.globalAlpha = cell.alpha;
        prevAlpha = cell.alpha;
      }
      if (cell.color !== prevColor) {
        ctx.fillStyle = cell.color;
        prevColor = cell.color;
      }
      ctx.fillText(cell.ch, colX[col], py);

      if (cell.glow) {
        bloomCtx.globalAlpha = Math.min(1, cell.alpha * 0.68);
        bloomCtx.fillStyle = cell.color;
        const r = Math.max(1.8, cellW * 0.56);
        bloomCtx.fillRect(colX[col] - r, py - r, r * 2, r * 2);
      }
    }
  }

  ctx.globalAlpha = 1;
  bloomCtx.globalAlpha = 1;
}

function compositeBloom() {
  let src = bloomCanvas;
  if (canFilter) {
    bloomBlurCtx.setTransform(1, 0, 0, 1, 0, 0);
    bloomBlurCtx.clearRect(0, 0, bloomW, bloomH);
    bloomBlurCtx.filter = "blur(2px)";
    bloomBlurCtx.drawImage(bloomCanvas, 0, 0);
    bloomBlurCtx.filter = "none";
    src = bloomBlurCanvas;
  }

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.52;
  ctx.drawImage(src, 0, 0, viewW, viewH);
  ctx.restore();
}

function drawTopStar(cx, trunkTopY, treeHeight) {
  if (state.starProgress <= 0.005 || state.treeProgress < 0.65) return;
  const t = easeOutCubic(clamp(state.starProgress, 0, 1));
  const pop = 0.45 + 0.55 * easeOutBack(clamp(state.starProgress, 0, 1));
  const sy = trunkTopY - treeHeight * state.treeProgress - cellH * 1.2;
  const pulse = (0.82 + 0.18 * Math.sin(state.time * 4.6) + state.beat * 0.25) * pop;

  ctx.save();
  ctx.translate(cx, sy);
  ctx.globalAlpha = t;

  // Radial lens glow kecil
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, cellH * 3.2);
  glow.addColorStop(0, `rgba(255, 250, 232, ${0.5 * pulse})`);
  glow.addColorStop(0.35, `rgba(255, 228, 150, ${0.2 * pulse})`);
  glow.addColorStop(1, "rgba(255, 228, 150, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, cellH * 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Crisp cross + diagonal rays
  ctx.strokeStyle = `rgba(255, 252, 240, ${clamp(0.75 * pulse, 0, 1)})`;
  ctx.lineWidth = 1.1;
  const rx = cellW * 5.2 * pulse;
  const ry = cellH * 3.0 * pulse;
  ctx.beginPath();
  ctx.moveTo(-rx, 0);
  ctx.lineTo(rx, 0);
  ctx.moveTo(0, -ry);
  ctx.lineTo(0, ry);
  for (const [dx, dy] of [[0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
    ctx.moveTo(dx * cellW * 1.0, dy * cellH * 1.0);
    ctx.lineTo(dx * cellW * 2.7, dy * cellH * 2.2);
  }
  ctx.stroke();

  // Center ASCII star glyph
  ctx.font = `bold ${Math.round(cellH * 1.45)}px 'JetBrains Mono', Consolas, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fffbea";
  ctx.shadowColor = "rgba(255, 228, 150, 0.9)";
  ctx.shadowBlur = 10;
  ctx.fillText("✦", 0, 0);
  ctx.restore();

  // Kontribusi bloom bintang
  bloomCtx.globalAlpha = t * 0.85;
  bloomCtx.fillStyle = "rgb(255,238,190)";
  bloomCtx.beginPath();
  bloomCtx.arc(cx, sy, cellH * 0.9 * pulse, 0, Math.PI * 2);
  bloomCtx.fill();
  bloomCtx.globalAlpha = 1;
}

/* ==========================================================================
 * 7. MESIN ALUR CERITA & KARTU ASCII MENGAMBANG BERNUANSA NATAL
 * ========================================================================== */
const STORY_COPY = {
  0: {
    tag: "✦ MALAM SUNYI ✦",
    title: "Wah, ada apa di balik gelap ini...?",
    body: "Katanya ada keajaiban Natal tersembunyi di sini. Nyalakan tombol Kamera di kotak kamera untuk membukanya.",
    hint: "[M] Musik",
  },
  1: {
    tag: "❄ TAHAP 1 / 6 ❄",
    title: "Langitnya masih sunyi...",
    body: "Coba buka 1 telapak tangan di depan kamera, dan lihat apa yang turun dari langit.",
    hint: "",
  },
  2: {
    tag: "✦ TAHAP 2 / 6 ✦",
    title: "Ada benih cahaya menunggu tumbuh...",
    body: "Buka 1 tangan, lalu putar telunjuk tangan lainnya seakan merapal sihir.",
    hint: "",
  },
  3: {
    tag: "★ TAHAP 3 / 6 ★",
    title: "Puncaknya masih terasa kosong...",
    body: "Silangkan jempol dan telunjuk membentuk hati kecil untuk menyalakan bintang.",
    hint: "",
  },
  4: {
    tag: "✺ TAHAP 4 / 6 ✺",
    title: "Saatnya menghidupkan warnanya...",
    body: "Acungkan 1 telunjuk lalu putar melingkar di depan kamera.",
    hint: "",
  },
  5: {
    tag: "✦ TAHAP 5 / 6 ✦",
    title: "Malam Natal butuh kejutan manis...",
    body: "Buka kedua telapak tanganmu lebar-lebar menghadap kamera.",
    hint: "",
  },
  6: {
    tag: "❄ TAHAP AKHIR 6 / 6 ❄",
    title: "Satu tamu istimewa belum datang...",
    body: "Bentuk pose hati besar dengan kedua tanganmu untuk memanggilnya.",
    hint: "",
  },
  7: {
    tag: "✦ ❄ ★ NATAL 2026 ★ ❄ ✦",
    title: "Selamat Natal!",
    body: "Semoga malam ini penuh damai, tawa hangat, dan keajaiban kecil yang tak terlupakan.",
    hint: "Taburkan salju: arahkan jari ke bawah · [M] Musik · [R] Ulang",
  },
};

function advanceStory(dt) {
  if (story.phase === "cooldown") {
    story.alpha = Math.max(0, story.alpha - dt * 3.8);
    if (story.waitTreeDone) {
      if (state.treeProgress >= 1) {
        story.waitTreeDone = false;
      } else {
        return;
      }
    }
    story.cooldown -= dt;
    if (story.cooldown <= 0) {
      resetGestureHold();
      if (story.step < 6) {
        story.step += 1;
        story.phase = "prompt";
      } else {
        story.step = 7;
        story.phase = "finale";
      }
      story.cooldown = 0;
      syncPoseDropdownForStep();
    }
    return;
  }

  story.alpha = Math.min(1, story.alpha + dt * 2.4);
}

function wrapStoryLines(text, maxChars) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const w of words) {
    if (!line) {
      line = w;
    } else if (line.length + 1 + w.length <= maxChars) {
      line += " " + w;
    } else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

let cachedStoryMetricsKey = "";
let cachedStoryMetrics = null;
let cachedRailKey = "";
let cachedTopRail = "";
let cachedBottomRail = "";

function invalidateStoryLayoutCache() {
  cachedStoryMetricsKey = "";
  cachedRailKey = "";
}

function computeStoryOverlayMetrics() {
  const key = `${story.step}:${viewW}:${viewH}:${story.step === 7 ? recipientName : ""}`;
  if (cachedStoryMetrics && cachedStoryMetricsKey === key) {
    return cachedStoryMetrics;
  }
  const copy = STORY_COPY[story.step] || STORY_COPY[0];
  const isFinale = story.step === 7;
  const titleText = isFinale ? getFinaleTitle() : copy.title;
  const isPortraitCompact = viewW < 480;
  const isWideSky = viewW >= 860 || (viewW > viewH * 1.22 && viewW >= 500);
  const fontPx = clamp(viewW / (isPortraitCompact ? 38 : 48), 9.2, 12.5);
  const charW = fontPx * 0.61;
  const padX = isPortraitCompact ? 10 : 16;
  const padY = isPortraitCompact ? 7 : 10;

  // Cek posisi kotak PiP kamera di desktop agar kartu tidak pernah bertabrakan
  let safeLeft = 10;
  const camPanel = document.querySelector(".camera-panel");
  const stageEl = asciiCanvas.parentElement;
  if (camPanel && stageEl && viewW >= 721 && viewH >= 500) {
    const camR = camPanel.getBoundingClientRect();
    const stR = stageEl.getBoundingClientRect();
    if (camR.height > 0 && camR.bottom > stR.top + 4 && camR.top < stR.bottom - 4) {
      safeLeft = Math.max(10, camR.right - stR.left + 14);
    }
  }

  let maxCardW;
  if (story.step === 0) {
    maxCardW = Math.min(430, Math.max(210, viewW - 20));
  } else if (isWideSky) {
    // Letakkan di langit kanan atas, aman dari pohon tengah & PiP kiri atas
    maxCardW = clamp(Math.floor(viewW * 0.31), 220, isFinale ? 380 : 340);
  } else {
    maxCardW = Math.min(isFinale ? 350 : 340, Math.max(210, viewW - 16));
  }

  const titleFontPx = Math.round(fontPx * (isFinale ? 1.20 : 1.08));
  const titleCharW = titleFontPx * 0.61;
  const maxInnerChars = Math.max(24, Math.floor((maxCardW - padX * 2) / charW));
  const maxTitleChars = Math.max(18, Math.floor((maxCardW - padX * 2) / titleCharW));
  const titleLines = wrapStoryLines(titleText, maxTitleChars);
  const bodyLines = wrapStoryLines(copy.body, maxInnerChars);
  const hasHint = Boolean(copy.hint);
  const hintMaxChars = Math.max(24, Math.floor((maxCardW - padX * 2) / (charW * 0.86)));
  const hintLines = hasHint ? wrapStoryLines(copy.hint, hintMaxChars) : [];
  const allLines = hasHint
    ? [copy.tag, ...titleLines, ...bodyLines, ...hintLines]
    : [copy.tag, ...titleLines, ...bodyLines];
  const longestTitlePx = titleLines.reduce((m, s) => Math.max(m, s.length * titleCharW), 0);
  const longestBodyPx = [copy.tag, ...bodyLines].reduce((m, s) => Math.max(m, s.length * charW), 16 * charW);
  const longestHintPx = hintLines.reduce((m, s) => Math.max(m, s.length * charW * 0.86), 0);
  const longestPx = Math.max(longestTitlePx, longestBodyPx, longestHintPx);

  const cardW = Math.min(
    maxCardW,
    Math.max(Math.min(maxCardW, 220), Math.ceil(longestPx + padX * 2))
  );
  const lineH = Math.round(fontPx * (isPortraitCompact ? 1.20 : 1.32));
  const hintLineH = Math.round(fontPx * (isPortraitCompact ? 1.08 : 1.18));
  const titleH = Math.round(titleFontPx * (isPortraitCompact ? 1.16 : 1.28));
  const railH = Math.round(fontPx * (isPortraitCompact ? 1.06 : 1.24));
  const vPad = isPortraitCompact ? 5 : padY;

  const cardH =
    vPad * 2 +
    (hasHint ? railH * 2 + hintLines.length * hintLineH + 4 : Math.round(railH * 2.15) + 4) +
    titleLines.length * titleH +
    bodyLines.length * lineH;

  let x;
  let y;
  if (story.step === 0) {
    x = Math.round((viewW - cardW) * 0.5);
    y = Math.round(Math.max(4, (viewH - cardH - 52) * 0.45));
  } else if (isWideSky) {
    const margin = viewW >= 900 ? 22 : 10;
    x = Math.round(viewW - cardW - margin);
    y = Math.round(viewH >= 600 ? 20 : 8);
  } else {
    x = Math.round((viewW - cardW) * 0.5);
    y = 4;
  }

  if (safeLeft > 10 && x < safeLeft && y < 220) {
    const availW = viewW - safeLeft - 12;
    if (availW >= cardW) {
      x = Math.round(safeLeft + (availW - cardW) * 0.5);
    } else {
      x = Math.round(Math.max(10, viewW - cardW - 10));
    }
  }

  x = clamp(x, 8, Math.max(8, viewW - cardW - 8));
  y = clamp(y, 4, Math.max(4, viewH - cardH - 6));

  cachedStoryMetricsKey = key;
  cachedStoryMetrics = {
    step: story.step,
    phase: story.phase,
    x,
    y,
    w: cardW,
    h: cardH,
    fontPx,
    titleFontPx,
    charW,
    padX,
    padY: vPad,
    railH,
    lineH,
    hintLineH,
    titleH,
    tag: copy.tag,
    titleLines,
    bodyLines,
    hint: copy.hint,
    hintLines,
    lines: allLines,
    viewW,
    viewH,
  };
  return cachedStoryMetrics;
}

function drawRoundedRectPath(c, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  c.beginPath();
  c.moveTo(x + rad, y);
  c.lineTo(x + w - rad, y);
  c.quadraticCurveTo(x + w, y, x + w, y + rad);
  c.lineTo(x + w, y + h - rad);
  c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  c.lineTo(x + rad, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - rad);
  c.lineTo(x, y + rad);
  c.quadraticCurveTo(x, y, x + rad, y);
  c.closePath();
}

function drawStoryOverlay() {
  if (story.alpha <= 0.01) return;
  const m = computeStoryOverlayMetrics();
  const isFinale = story.step === 7;
  const floatY = Math.sin(state.time * 1.65) * 2.5;
  const y = m.y + floatY;
  const twinkle = Math.sin(state.time * 3.4) > 0;
  const c1 = twinkle ? "✦" : "*";
  const c2 = twinkle ? "❄" : "✦";

  const railFont = `bold ${Math.round(m.fontPx * 0.84)}px 'JetBrains Mono', Consolas, monospace`;
  ctx.save();
  ctx.globalAlpha = clamp(story.alpha, 0, 1);

  const railKey = `${m.step}:${m.w}:${twinkle ? 1 : 0}`;
  if (cachedRailKey !== railKey) {
    ctx.font = railFont;
    const maxRailPx = Math.max(80, m.w - m.padX * 2);
    const dashW = Math.max(3, ctx.measureText("─").width);
    const buildFittedRail = (leftCh, coreText, rightCh) => {
      const core = ` ${coreText} `;
      const endsW = ctx.measureText(leftCh + core + rightCh).width;
      const perSide = Math.max(1, Math.floor(Math.max(0, maxRailPx - endsW) / (2 * dashW)));
      const d = "─".repeat(perSide);
      return `${leftCh}${d}${core}${d}${rightCh}`;
    };
    cachedTopRail = buildFittedRail("╭", m.tag, "╮");
    cachedBottomRail = buildFittedRail("╰", `${c2} ${c1} ${c2}`, "╯");
    cachedRailKey = railKey;
  }

  const topRail = cachedTopRail;
  const bottomRail = cachedBottomRail;

  // Latar transparan tipis (opacity rendah agar bintang/salju/pohon tetap terlihat)
  drawRoundedRectPath(ctx, m.x, y, m.w, m.h, 11);
  ctx.fillStyle = isFinale ? "rgba(10, 14, 26, 0.44)" : "rgba(8, 12, 22, 0.34)";
  ctx.fill();

  ctx.lineWidth = isFinale ? 1.25 : 1;
  ctx.strokeStyle = isFinale
    ? "rgba(255, 217, 125, 0.48)"
    : "rgba(255, 217, 125, 0.24)";
  ctx.stroke();

  const cx = m.x + m.w * 0.5;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  let cy = y + m.padY + m.railH * 0.48;

  // Rail atas ornamen ASCII + tag tahap
  ctx.font = railFont;
  ctx.fillStyle = isFinale ? "rgba(125, 249, 255, 0.92)" : "rgba(255, 217, 125, 0.78)";
  ctx.fillText(topRail, cx, cy);
  cy += m.railH + 1;

  // Judul utama (tanpa shadowBlur per frame agar tetap ringan di 60 FPS)
  ctx.font = `bold ${m.titleFontPx}px 'JetBrains Mono', Consolas, monospace`;
  if (isFinale) {
    ctx.save();
    ctx.globalAlpha = clamp(story.alpha * 0.28, 0, 1);
    ctx.fillStyle = "#ffd97d";
    let glowY = cy;
    for (const line of m.titleLines) {
      ctx.fillText(line, cx, glowY - 0.8);
      ctx.fillText(line, cx, glowY + 0.8);
      glowY += m.titleH;
    }
    ctx.restore();
  }
  ctx.fillStyle = isFinale ? "#ffe596" : "#ffd97d";
  for (const line of m.titleLines) {
    ctx.fillText(line, cx, cy);
    cy += m.titleH;
  }

  // Pesan / instruksi
  ctx.font = `${Math.round(m.fontPx)}px 'JetBrains Mono', Consolas, monospace`;
  ctx.fillStyle = "rgba(240, 246, 255, 0.90)";
  for (const line of m.bodyLines) {
    ctx.fillText(line, cx, cy);
    cy += m.lineH;
  }

  // Hint terpisah dari ucapan (hanya jika ada, misal Step 0 & Step 7)
  if (m.hintLines && m.hintLines.length > 0) {
    cy += 3;
    ctx.font = `${Math.round(m.fontPx * 0.85)}px 'JetBrains Mono', Consolas, monospace`;
    ctx.fillStyle = isFinale ? "rgba(168, 236, 198, 0.90)" : "rgba(176, 196, 224, 0.78)";
    for (const hLine of m.hintLines) {
      ctx.fillText(hLine, cx, cy);
      cy += m.hintLineH;
    }
    cy += m.railH * 0.14;
  } else {
    cy += m.railH * 0.14;
  }

  // Rail bawah ornamen ASCII
  ctx.font = railFont;
  ctx.fillStyle = isFinale ? "rgba(255, 217, 125, 0.85)" : "rgba(255, 217, 125, 0.50)";
  ctx.fillText(bottomRail, cx, cy);

  ctx.restore();
}

const GESTURE_PREVIEW_META = {
  1: { kind: "open_palm", label: "1 Telapak Terbuka", hands: 1 },
  2: { kind: "magic_build", label: "Tahan 1 Tangan + Putar Telunjuk", hands: 2 },
  3: { kind: "finger_heart", label: "Silang Jempol & Telunjuk", hands: 1 },
  4: { kind: "spin_index", label: "Putar 1 Telunjuk Melingkar", hands: 1 },
  5: { kind: "two_open_palms", label: "2 Telapak Terbuka", hands: 2 },
  6: { kind: "heart", label: "Bentuk Hati 2 Tangan", hands: 2 },
};

function computeGesturePreviewMetrics() {
  syncPoseDropdownForStep();
  const isWideSky = viewW >= 860 || (viewW > viewH * 1.22 && viewW >= 500);
  const isDesktopLayout = viewW >= 721 && viewH >= 561 && isWideSky;
  const headerH = 26;
  if (!isDesktopLayout || story.step < 1 || story.step > 6) {
    return {
      active: false,
      visible: false,
      open: false,
      step: story.step,
      x: 0,
      y: 0,
      w: 0,
      h: 0,
      headerH,
      viewW,
      viewH,
      label: "",
      hands: [],
    };
  }
  const m = computeStoryOverlayMetrics();
  const meta = GESTURE_PREVIEW_META[story.step];
  const open = Boolean(story.poseOpen);
  const pw = m.w;
  const expandedH = clamp(Math.round(viewH * 0.175), 112, 148);
  const ph = open ? expandedH : headerH;
  const gap = 8;
  const px = m.x;
  const py = m.y + m.h + gap;
  if (py + expandedH > viewH - 8) {
    return {
      active: false,
      visible: false,
      open: false,
      step: story.step,
      x: 0,
      y: 0,
      w: 0,
      h: 0,
      headerH,
      viewW,
      viewH,
      label: "",
      hands: [],
    };
  }
  return {
    active: true,
    visible: story.alpha > 0.01,
    open,
    step: story.step,
    kind: meta.kind,
    label: meta.label,
    handCount: meta.hands,
    x: px,
    y: py,
    w: pw,
    h: ph,
    headerH,
    fontPx: m.fontPx,
    padX: m.padX,
    viewW,
    viewH,
  };
}

function getPoseToggleHitRect() {
  const m = computeGesturePreviewMetrics();
  if (!m.active || !m.visible || story.phase !== "prompt") return null;
  const floatY = Math.sin(state.time * 1.65) * 2.5;
  return {
    x: m.x,
    y: m.y + floatY,
    w: m.w,
    h: m.headerH,
  };
}

function isPointInPoseToggle(clientX, clientY) {
  const rect = getPoseToggleHitRect();
  if (!rect) return false;
  const canvasRect = asciiCanvas.getBoundingClientRect();
  const px = clientX - canvasRect.left;
  const py = clientY - canvasRect.top;
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y - 3 && py <= rect.y + rect.h + 3;
}

function buildFinger3D(mcp, lengths, splay, curls, sideBends) {
  const pts = [{ x: mcp[0], y: mcp[1], z: mcp[2] }];
  let px = mcp[0];
  let py = mcp[1];
  let pz = mcp[2];
  let pitch = 0;
  let lat = splay;
  for (let i = 0; i < 3; i++) {
    pitch += curls[i];
    if (sideBends) lat += sideBends[i];
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const dx = Math.sin(lat) * cp * lengths[i];
    const dy = -Math.cos(lat) * cp * lengths[i];
    const dz = sp * lengths[i];
    px += dx;
    py += dy;
    pz += dz;
    pts.push({ x: px, y: py, z: pz });
  }
  return pts;
}

function buildHandPose3D(poseKind, t, side = 0, mirrorX = false) {
  const pts = new Array(21);
  // Pergelangan & pangkal metakarpal
  pts[0] = { x: 0, y: 0.44, z: 0 };
  const mcpThumb = [-0.14, 0.30, 0.03];
  const mcpIndex = [-0.15, 0.02, 0.01];
  const mcpMiddle = [-0.02, -0.01, 0.02];
  const mcpRing = [0.10, 0.03, 0.01];
  const mcpPinky = [0.21, 0.10, -0.01];

  const L_THUMB = [0.14, 0.12, 0.10];
  const L_INDEX = [0.19, 0.13, 0.10];
  const L_MIDDLE = [0.21, 0.15, 0.11];
  const L_RING = [0.19, 0.14, 0.10];
  const L_PINKY = [0.15, 0.11, 0.09];

  let thumbCfg = { splay: -0.78, curls: [0.15, 0.12, 0.10], bends: [0.05, 0.05, 0.04] };
  let idxCfg = { splay: -0.20, curls: [0.08, 0.10, 0.08], bends: [0, 0, 0] };
  let midCfg = { splay: -0.02, curls: [0.08, 0.10, 0.08], bends: [0, 0, 0] };
  let rngCfg = { splay: 0.14, curls: [0.10, 0.12, 0.10], bends: [0, 0, 0] };
  let pnkCfg = { splay: 0.32, curls: [0.12, 0.14, 0.12], bends: [0, 0, 0] };

  let yaw = Math.sin(t * 1.35 + side * 0.6) * 0.24;
  let pitch = Math.cos(t * 1.05 + side * 0.4) * 0.09;
  let roll = 0;
  let offsetX = 0;
  let offsetY = 0;
  let offsetZ = 0;

  if (poseKind === "open_palm" || poseKind === "two_open_palms") {
    const breath = Math.sin(t * 2.1 + side * 0.8) * 0.04;
    thumbCfg = { splay: -0.82 - breath, curls: [0.12, 0.10, 0.08], bends: [0.04, 0.03, 0.02] };
    idxCfg.splay = -0.26 - breath;
    midCfg.splay = -0.03;
    rngCfg.splay = 0.17 + breath * 0.7;
    pnkCfg.splay = 0.36 + breath;
    if (poseKind === "two_open_palms") {
      yaw = side * (0.18 + Math.sin(t * 1.6) * 0.08);
      roll = side * 0.06;
    }
  } else if (poseKind === "spin_index") {
    thumbCfg = { splay: -0.28, curls: [0.75, 0.65, 0.55], bends: [0.22, 0.22, 0.18] };
    idxCfg = { splay: -0.04, curls: [0.06, 0.08, 0.06], bends: [0, 0, 0] };
    midCfg = { splay: 0.02, curls: [1.18, 1.35, 1.05], bends: [0, 0, 0] };
    rngCfg = { splay: 0.12, curls: [1.22, 1.38, 1.08], bends: [0, 0, 0] };
    pnkCfg = { splay: 0.24, curls: [1.20, 1.32, 1.05], bends: [0, 0, 0] };
    const ang = t * 3.1;
    offsetX = Math.cos(ang) * 0.12;
    offsetY = Math.sin(ang) * 0.08;
    offsetZ = Math.sin(ang) * 0.08;
    yaw = -0.18 + Math.cos(ang) * 0.14;
    pitch = 0.08 + Math.sin(ang) * 0.08;
  } else if (poseKind === "finger_heart") {
    // Sedikit menyerong 3D agar persilangan jempol-telunjuk tampak jelas membentuk hati
    yaw = -0.36 + Math.sin(t * 1.3) * 0.14;
    pitch = 0.08 + Math.cos(t * 1.1) * 0.05;
    roll = -0.06;
    idxCfg = { splay: -0.22, curls: [0.20, 0.30, 0.24], bends: [0.06, 0.08, 0.08] };
    thumbCfg = { splay: -0.34, curls: [0.16, 0.14, 0.10], bends: [0.20, 0.18, 0.14] };
    midCfg = { splay: 0.02, curls: [1.18, 1.34, 1.05], bends: [0, 0, 0] };
    rngCfg = { splay: 0.14, curls: [1.22, 1.38, 1.08], bends: [0, 0, 0] };
    pnkCfg = { splay: 0.26, curls: [1.20, 1.32, 1.05], bends: [0, 0, 0] };
  } else if (poseKind === "heart") {
    // Tangan kanan (thumb di sisi -x mengarah ke tengah): telunjuk melengkung di atas, jempol ke bawah-tengah
    yaw = -0.22 + Math.sin(t * 1.35) * 0.08;
    pitch = 0.06 + Math.cos(t * 1.1) * 0.05;
    roll = -0.34;
    thumbCfg = { splay: -0.82, curls: [0.14, 0.22, 0.18], bends: [0.16, 0.22, 0.18] };
    idxCfg = { splay: -0.10, curls: [0.34, 0.56, 0.56], bends: [-0.26, -0.30, -0.26] };
    midCfg = { splay: 0.02, curls: [0.44, 0.62, 0.58], bends: [-0.22, -0.26, -0.22] };
    rngCfg = { splay: 0.14, curls: [0.54, 0.68, 0.60], bends: [-0.16, -0.20, -0.16] };
    pnkCfg = { splay: 0.26, curls: [0.62, 0.72, 0.62], bends: [-0.10, -0.14, -0.12] };
  }

  const fThumb = buildFinger3D(mcpThumb, L_THUMB, thumbCfg.splay, thumbCfg.curls, thumbCfg.bends);
  const fIdx = buildFinger3D(mcpIndex, L_INDEX, idxCfg.splay, idxCfg.curls, idxCfg.bends);
  const fMid = buildFinger3D(mcpMiddle, L_MIDDLE, midCfg.splay, midCfg.curls, midCfg.bends);
  const fRng = buildFinger3D(mcpRing, L_RING, rngCfg.splay, rngCfg.curls, rngCfg.bends);
  const fPnk = buildFinger3D(mcpPinky, L_PINKY, pnkCfg.splay, pnkCfg.curls, pnkCfg.bends);

  // Khusus finger_heart: silangkan jempol & telunjuk jelas membentuk huruf V/hati
  if (poseKind === "finger_heart") {
    fIdx[1] = { x: -0.19, y: -0.11, z: 0.04 };
    fIdx[2] = { x: -0.18, y: -0.21, z: 0.06 };
    fIdx[3] = { x: -0.11, y: -0.26, z: 0.08 };
    fThumb[1] = { x: -0.14, y: 0.12, z: 0.08 };
    fThumb[2] = { x: -0.15, y: -0.08, z: 0.13 };
    fThumb[3] = { x: -0.24, y: -0.24, z: 0.16 };
  } else if (poseKind === "heart") {
    // Pastikan lengkungan atas & pangkal bawah membentuk rongga hati simetris di tengah
    fIdx[1] = { x: -0.16, y: -0.17, z: 0.05 };
    fIdx[2] = { x: -0.28, y: -0.24, z: 0.09 };
    fIdx[3] = { x: -0.40, y: -0.16, z: 0.11 };
    fThumb[1] = { x: -0.21, y: 0.24, z: 0.04 };
    fThumb[2] = { x: -0.32, y: 0.26, z: 0.06 };
    fThumb[3] = { x: -0.41, y: 0.28, z: 0.07 };
  }

  for (let i = 0; i < 4; i++) {
    pts[1 + i] = fThumb[i];
    pts[5 + i] = fIdx[i];
    pts[9 + i] = fMid[i];
    pts[13 + i] = fRng[i];
    pts[17 + i] = fPnk[i];
  }

  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);

  for (let i = 0; i < 21; i++) {
    let { x, y, z } = pts[i];
    // Roll (XY)
    const rx = x * cr - y * sr;
    const ry = x * sr + y * cr;
    x = rx;
    y = ry;
    // Yaw (XZ)
    const yx = x * cy + z * sy;
    const yz = -x * sy + z * cy;
    x = yx;
    z = yz;
    // Pitch (YZ)
    const py2 = y * cp - z * sp;
    const pz2 = y * sp + z * cp;
    y = py2;
    z = pz2;

    if (mirrorX) x = -x;
    pts[i] = {
      x: x + offsetX,
      y: y + offsetY,
      z: z + offsetZ,
    };
  }
  return pts;
}

function projectPreviewHand(pts3d, cx, cy, scalePx) {
  const focal = 2.6;
  return pts3d.map((p) => {
    const persp = focal / Math.max(0.8, focal - p.z);
    return {
      x: cx + p.x * scalePx * persp,
      y: cy + p.y * scalePx * persp,
      z: p.z,
    };
  });
}

function getPreviewHandsProjected(metrics, t = state.time) {
  const { kind, x, y, w, h } = metrics;
  const innerTop = y + (metrics.headerH ? metrics.headerH - 2 : 22);
  const innerBottom = y + h - 20;
  const cy = (innerTop + innerBottom) * 0.5 + 2;
  const availH = Math.max(40, innerBottom - innerTop);
  const twoHands = kind === "magic_build" || kind === "two_open_palms" || kind === "heart";
  const scalePx = Math.min(availH * 0.80, (w - 30) * (twoHands ? 0.34 : 0.60));
  const out = [];

  if (kind === "open_palm" || kind === "finger_heart" || kind === "spin_index") {
    const raw = buildHandPose3D(kind, t, 0, false);
    out.push({
      role: kind === "spin_index" ? "spin" : "main",
      points: projectPreviewHand(raw, x + w * 0.5, cy, scalePx),
    });
  } else if (kind === "magic_build") {
    const leftRaw = buildHandPose3D("open_palm", t, -1, false);
    const rightRaw = buildHandPose3D("spin_index", t, 1, false);
    out.push({
      role: "palm",
      points: projectPreviewHand(leftRaw, x + w * 0.31, cy, scalePx * 0.96),
    });
    out.push({
      role: "spin",
      points: projectPreviewHand(rightRaw, x + w * 0.69, cy, scalePx * 0.96),
    });
  } else if (kind === "two_open_palms") {
    const pulse = Math.sin(t * 2.1) * 0.018;
    const leftRaw = buildHandPose3D("two_open_palms", t, -1, false);
    const rightRaw = buildHandPose3D("two_open_palms", t, 1, true);
    out.push({
      role: "palm",
      points: projectPreviewHand(leftRaw, x + w * (0.32 - pulse), cy, scalePx * 0.95),
    });
    out.push({
      role: "palm",
      points: projectPreviewHand(rightRaw, x + w * (0.68 + pulse), cy, scalePx * 0.95),
    });
  } else if (kind === "heart") {
    // Tangan kiri dicerminkan agar jempol & telunjuk kedua tangan menghadap ke dalam bertemu di tengah
    const leftRaw = buildHandPose3D("heart", t, -1, true);
    const rightRaw = buildHandPose3D("heart", t, 1, false);
    const gapPx = scalePx * 0.38;
    out.push({
      role: "heart",
      points: projectPreviewHand(leftRaw, x + w * 0.5 - gapPx, cy + 4, scalePx * 0.92),
    });
    out.push({
      role: "heart",
      points: projectPreviewHand(rightRaw, x + w * 0.5 + gapPx, cy + 4, scalePx * 0.92),
    });
  }
  return { hands: out, cy, scalePx };
}

function drawGesturePreview() {
  const m = computeGesturePreviewMetrics();
  if (!m.active || !m.visible) {
    if (asciiCanvas.style.cursor === "pointer") {
      asciiCanvas.style.cursor = "";
    }
    return;
  }
  if (story.phase !== "prompt" && asciiCanvas.style.cursor === "pointer") {
    asciiCanvas.style.cursor = "";
  }

  const floatY = Math.sin(state.time * 1.65) * 2.5;
  const y = m.y + floatY;
  const cx = m.x + m.w * 0.5;
  const twinkle = Math.sin(state.time * 3.4) > 0;
  const railFont = `bold ${Math.round(m.fontPx * 0.80)}px 'JetBrains Mono', Consolas, monospace`;

  ctx.save();
  ctx.globalAlpha = clamp(story.alpha, 0, 1);

  drawRoundedRectPath(ctx, m.x, y, m.w, m.h, 11);
  ctx.fillStyle = "rgba(8, 12, 22, 0.34)";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(255, 217, 125, 0.24)";
  ctx.stroke();

  // Rail atas konsisten dengan kartu cerita (klik untuk buka/tutup dropdown Pose)
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = railFont;
  const maxRailPx = Math.max(80, m.w - m.padX * 2);
  const dashW = Math.max(3, ctx.measureText("─").width);
  const arrow = m.open ? "▴" : "▾";
  const core = ` ${twinkle ? "✦" : "*"} POSE ${arrow} `;
  const endsW = ctx.measureText("╭" + core + "╮").width;
  const perSide = Math.max(1, Math.floor(Math.max(0, maxRailPx - endsW) / (2 * dashW)));
  const topRail = `╭${"─".repeat(perSide)}${core}${"─".repeat(perSide)}╮`;
  ctx.fillStyle = m.open ? "rgba(125, 249, 255, 0.90)" : "rgba(125, 249, 255, 0.82)";
  ctx.fillText(topRail, cx, y + m.headerH * 0.5);

  if (!m.open) {
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(m.x + 12, y + m.headerH - 1);
  ctx.lineTo(m.x + m.w - 12, y + m.headerH - 1);
  ctx.strokeStyle = "rgba(255, 217, 125, 0.14)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const { hands, cy, scalePx } = getPreviewHandsProjected(
    { ...m, y },
    state.time
  );

  // Jejak lintasan putar untuk Tahap 2 & 4 (tepat berpusat di lintasan ujung telunjuk)
  for (const h of hands) {
    if (h.role !== "spin") continue;
    const tip = h.points[8];
    const handScalePx = m.kind === "magic_build" ? scalePx * 0.96 : scalePx;
    const curAng = state.time * 3.1;
    const rx = handScalePx * 0.12;
    const ry = handScalePx * 0.08;
    const orbitCx = tip.x - Math.cos(curAng) * rx;
    const orbitCy = tip.y - Math.sin(curAng) * ry;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(orbitCx, orbitCy, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 217, 125, 0.24)";
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.ellipse(orbitCx, orbitCy, rx, ry, 0, curAng - 1.7, curAng);
    ctx.strokeStyle = "rgba(125, 249, 255, 0.88)";
    ctx.lineWidth = 1.9;
    ctx.stroke();

    ctx.fillStyle = "#ffd97d";
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 4.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Render tiap tangan 3D dengan proyeksi & double-stroke glow seperti skeleton kamera
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const h of hands) {
    const pts = h.points;
    ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.moveTo(pts[a].x, pts[a].y);
      ctx.lineTo(pts[b].x, pts[b].y);
    }
    ctx.strokeStyle = "rgba(165, 228, 255, 0.26)";
    ctx.lineWidth = 4.6;
    ctx.stroke();
    ctx.strokeStyle = "rgba(244, 249, 255, 0.90)";
    ctx.lineWidth = 1.7;
    ctx.stroke();

    // Sendi non-ujung jari dengan ukuran sedikit responsif kedalaman z
    for (let idx = 0; idx < 21; idx++) {
      if (idx === 4 || idx === 8 || idx === 12 || idx === 16 || idx === 20) continue;
      const p = pts[idx];
      const r = clamp(2.1 + p.z * 1.4, 1.5, 2.9);
      ctx.fillStyle = p.z > 0.04 ? "rgba(245, 250, 255, 0.96)" : "rgba(198, 224, 248, 0.78)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ujung jari
    for (const idx of [4, 8, 12, 16, 20]) {
      const p = pts[idx];
      const isHighlight =
        (m.kind === "finger_heart" && (idx === 4 || idx === 8)) ||
        (h.role === "spin" && idx === 8) ||
        (m.kind === "heart" && (idx === 4 || idx === 8));
      const r = isHighlight ? 3.2 : 2.6;
      ctx.fillStyle = isHighlight ? "#ffd97d" : "#ffffff";
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Aksen hati lembut untuk Tahap 3 (finger_heart) & Tahap 6 (heart)
  if (m.kind === "finger_heart" && hands[0]) {
    const p4 = hands[0].points[4];
    const p8 = hands[0].points[8];
    const hx = (p4.x + p8.x) * 0.5;
    const hy = Math.min(p4.y, p8.y) - 10 + Math.sin(state.time * 4.2) * 1.5;
    ctx.font = `bold ${Math.round(m.fontPx * 1.05)}px 'JetBrains Mono', Consolas, monospace`;
    ctx.fillStyle = "rgba(255, 130, 196, 0.95)";
    ctx.fillText("♥", hx, hy);
  } else if (m.kind === "heart" && hands.length === 2) {
    const hx = cx;
    const hy = cy - scalePx * 0.04 + Math.sin(state.time * 4.2) * 1.5;
    ctx.font = `bold ${Math.round(m.fontPx * 1.28)}px 'JetBrains Mono', Consolas, monospace`;
    ctx.fillStyle = "rgba(255, 130, 196, 0.88)";
    ctx.fillText("♥", hx, hy);
  }

  // Label pose singkat di bagian bawah kotak
  ctx.font = `${Math.round(m.fontPx * 0.84)}px 'JetBrains Mono', Consolas, monospace`;
  ctx.fillStyle = "rgba(255, 217, 125, 0.84)";
  ctx.fillText(m.label, cx, y + m.h - 11);

  ctx.restore();
}

/* ==========================================================================
 * 8. LOOP UTAMA
 * ========================================================================== */
let prevTs = performance.now();

function animate(now) {
  const dt = Math.min(0.05, (now - prevTs) / 1000);
  prevTs = now;
  state.time += dt;

  advanceStory(dt);

  // Smooth state transitions
  if (state.seedActive && state.seedProgress < 1) {
    state.seedProgress = Math.min(1, state.seedProgress + dt * 1.42);
  }
  if (state.groundActive && state.seedProgress >= 1) {
    state.rippleTime += dt;
    if (state.groundProgress < 1) {
      state.groundProgress = Math.min(1, state.groundProgress + dt * 0.82);
    }
  }
  if (state.building && state.treeProgress < 1) {
    state.treeProgress = Math.min(1, state.treeProgress + dt * 0.72);
    if (state.treeProgress >= 1) {
      state.building = false;
      state.twoPalmsArmed = false; // latch: lepaskan pose build dulu
      resetGestureHold();
      updateUI();
    }
  }
  state.starProgress = clamp(
    state.starProgress + (state.star ? dt * 2.2 : -dt * 3.0),
    0,
    1
  );
  state.partyAlpha = clamp(
    state.partyAlpha + (state.partyLights ? dt * 0.58 : -dt * 1.35),
    0,
    1
  );
  state.giftsProgress = clamp(
    state.giftsProgress + (state.gifts ? dt * 1.15 : -dt * 1.8),
    0,
    1
  );
  if (state.reindeer && state.reindeerAlpha <= 0.02) {
    state.reindeerOrbit = 0.55;
  }
  state.reindeerAlpha += ((state.reindeer ? 1 : 0) - state.reindeerAlpha) * Math.min(1, dt * 2.8);
  if (state.reindeerAlpha > 0.01) {
    state.reindeerOrbit += dt * 0.58;
  } else if (!state.reindeer && reindeerTrail.length > 0) {
    reindeerTrail.length = 0;
  }

  updateBeat(dt);

  // Deteksi tangan MediaPipe (Worker off-thread + backpressure, fallback main-thread ~18 Hz)
  if (cameraRunning && webcam.readyState >= 2) {
    if (webcam.currentTime !== lastVideoTime && now - lastDetectAt >= DETECT_INTERVAL_MS) {
      if (workerReady && handWorker) {
        if (!workerBusy) {
          workerBusy = true;
          lastVideoTime = webcam.currentTime;
          lastDetectAt = now;
          const vw = webcam.videoWidth || 320;
          const vh = webcam.videoHeight || 240;
          const bmpPromise = vw > 320
            ? createImageBitmap(webcam, {
                resizeWidth: 320,
                resizeHeight: Math.max(120, Math.round((320 * vh) / vw)),
                resizeQuality: "low",
              })
            : createImageBitmap(webcam);
          bmpPromise
            .then((bitmap) => {
              if (!cameraRunning || !handWorker) {
                bitmap.close();
                workerBusy = false;
                return;
              }
              handWorker.postMessage({ type: "frame", bitmap, ts: now }, [bitmap]);
            })
            .catch(() => {
              workerBusy = false;
            });
        }
      } else if (handLandmarker) {
        lastVideoTime = webcam.currentTime;
        lastDetectAt = now;
        const results = handLandmarker.detectForVideo(webcam, now);
        handleDetectedLandmarks(results.landmarks, now);
      }
    }
  }

  // Layout grid
  const cxCol = (gridCols - 1) * 0.5;
  const groundRow = Math.floor(gridRows * 0.79);
  const trunkTopRow = groundRow - 3;
  const treeRows = Math.max(8, Math.floor(gridRows * 0.56));
  const treeHeightPx = treeRows * cellH;
  const maxRadiusCols = Math.max(
    6,
    Math.min(gridCols * 0.36, (0.50 * treeHeightPx) / cellW)
  );

  const cxPx = viewW * 0.5;
  const groundYPx = groundRow * cellH;
  const trunkTopYPx = trunkTopRow * cellH;
  const maxRadiusPx = maxRadiusCols * cellW;

  // Clear background (referensi: hitam keabu-abuan, bukan pekat)
  ctx.fillStyle = "#12131a";
  ctx.fillRect(0, 0, viewW, viewH);

  // Subtle ambient backlight behind tree (berdenyut mengikuti beat)
  if (state.treeProgress > 0.08) {
    const cy = (groundRow - treeRows * 0.48) * cellH;
    const grad = ctx.createRadialGradient(cxPx, cy, 8, cxPx, cy, viewW * 0.7);
    const a = 0.16 + state.beat * 0.10 + state.partyAlpha * 0.07;
    if (state.partyAlpha > 0.3) {
      grad.addColorStop(0, `rgba(96,44,150,${a.toFixed(2)})`);
    } else {
      grad.addColorStop(0, `rgba(20,86,58,${a.toFixed(2)})`);
    }
    grad.addColorStop(1, "rgba(18,19,26,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  // Lapisan latar: bintang + salju + beam jatuh
  drawStarsAndSnow();
  drawSeedBeam(cxPx, groundYPx);

  // Lapisan utama 3D ASCII Z-Buffer + kado & rusa orbit mulus (back -> tree -> front)
  ensureZBuffer(gridCols * gridRows);
  populateGroundRings(cxCol, groundRow);
  populateTrunk(cxCol, groundRow);
  populateTree3D(cxCol, trunkTopRow, treeRows, maxRadiusCols);
  updateGiftOrbits();

  const giftGroundY = rowY[groundRow] ?? groundYPx;
  const reindeerOrbitState = computeReindeerOrbitState(cxPx, giftGroundY, treeHeightPx, maxRadiusPx);
  updateReindeerTrail(dt, reindeerOrbitState);

  resetBloomLayer();
  flushZBufferRange(-Infinity, -1.15);
  drawGiftsSmooth("back", cxPx, giftGroundY);
  drawReindeerOrbit("back", reindeerOrbitState);
  flushZBufferRange(-1.15, Infinity);
  drawGiftsSmooth("front", cxPx, giftGroundY);
  drawReindeerOrbit("front", reindeerOrbitState);

  // Lapisan FX puncak + bloom composite
  emitBuildParticles(cxPx, trunkTopYPx, treeHeightPx, maxRadiusPx);
  drawBuildFX(dt, cxPx, trunkTopYPx, treeHeightPx, maxRadiusPx);

  // Aura hijau lembut di sekitar pohon (murah: 1 gradient elips per frame)
  if (state.treeProgress > 0.15) {
    const auraCx = cxPx;
    const auraCy = groundYPx - treeHeightPx * 0.46;
    const auraR = maxRadiusPx * 1.5;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.translate(auraCx, auraCy);
    ctx.scale(1, (treeHeightPx * 0.68) / auraR);
    const aura = ctx.createRadialGradient(0, 0, 0, 0, 0, auraR);
    const aa = (0.10 + state.beat * 0.05 + state.partyAlpha * 0.03) * Math.min(1, state.treeProgress * 1.2);
    aura.addColorStop(0, `rgba(40,150,96,${aa.toFixed(3)})`);
    aura.addColorStop(0.55, `rgba(24,96,64,${(aa * 0.55).toFixed(3)})`);
    aura.addColorStop(1, "rgba(18,19,26,0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawTopStar(cxPx, trunkTopYPx, treeHeightPx);
  compositeBloom();
  drawSprinkleSnow(dt);
  drawStoryOverlay();
  drawGesturePreview();

  requestAnimationFrame(animate);
}

/* ==========================================================================
 * 9. EVENT LISTENERS & BOOT
 * ========================================================================== */
startCamBtn.addEventListener("click", () => {
  if (cameraRunning) {
    stopCamera();
  } else {
    userPausedBgm = false;
    bgmAutoStarted = true;
    if (!chimePlaying && (!mp3Audio || mp3Audio.paused)) {
      startBgm();
    }
    initCameraAndModel();
  }
});

window.addEventListener("pointerdown", () => {
  maybeAutoStartBgm();
});

asciiCanvas.addEventListener("pointermove", (e) => {
  asciiCanvas.style.cursor = isPointInPoseToggle(e.clientX, e.clientY) ? "pointer" : "";
});

asciiCanvas.addEventListener("pointerdown", (e) => {
  if (isPointInPoseToggle(e.clientX, e.clientY)) {
    story.poseOpen = !story.poseOpen;
  }
});

if (recipientNameInput) {
  recipientNameInput.addEventListener("input", () => {
    setRecipientName(recipientNameInput.value);
  });
  recipientNameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      recipientNameInput.blur();
    }
  });
}

window.addEventListener("keydown", (e) => {
  const target = e.target;
  if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
    return;
  }
  const key = e.key.toLowerCase();
  if (key === "m") {
    bgmAutoStarted = true;
    if (chimePlaying || (mp3Audio && !mp3Audio.paused)) {
      userPausedBgm = true;
      stopAllAudio();
    } else {
      userPausedBgm = false;
      startBgm();
    }
  } else if (key === "r") {
    resetScene();
  }
});

window.addEventListener("resize", resizeCanvases);
window.addEventListener("orientationchange", () => setTimeout(resizeCanvases, 120));

initStars();
initOrnaments();
resizeCanvases();
updateUI();
requestAnimationFrame(animate);

// Hook uji gestur & cerita (hanya aktif dengan ?debug di URL)
if (new URLSearchParams(location.search).has("debug")) {
  window.__pohonDebug = {
    state,
    story,
    projectTreeSilhouette: (height, samples = 96) =>
      (rotY) => projectTreeSilhouette(height, rotY, samples),
    classifyGesture,
    applyGesture,
    handleDetectedLandmarks,
    advanceStory,
    setStoryStepForTest: (step, phase = "prompt") => {
      story.step = step;
      story.phase = phase;
      story.cooldown = 0;
      story.waitTreeDone = false;
      story.alpha = 1;
      syncNamePromptVisibility();
      syncPoseDropdownForStep();
    },
    setGesturePreviewOpenForTest: (open) => {
      syncPoseDropdownForStep();
      story.poseOpen = Boolean(open);
    },
    getGesturePreviewDebug: (t = state.time) => {
      const m = computeGesturePreviewMetrics();
      if (!m.active || !m.open) return { ...m, hands: [] };
      const proj = getPreviewHandsProjected(m, t);
      return { ...m, hands: proj.hands };
    },
    getStoryOverlayMetrics: () => computeStoryOverlayMetrics(),
    setRecipientName,
    getFinaleTitle,
    updateUI,
    handScale,
    isFingerExtended,
    isThumbExtended,
    isIndexOnly,
    isPointUp,
    isIndexSpinning,
    isFingerHeart,
    isMagicBuild,
    isHeartGesture,
    isTwoOpenPalms,
    isSnowSprinkleHand,
    countExtendedFingers,
    getSnowSprinkleDebug: () => ({
      emitters: snowEmitters.map((e) => ({ normX: e.normX, spread: e.spread, motion: e.motion })),
      particles: sprinkleSnow.map((p) => ({ x: p.x, y: p.y, glyph: p.glyph })),
    }),
    setSnowEmittersForTest: (list) => {
      snowEmitters.length = 0;
      for (const item of list) {
        snowEmitters.push({
          normX: item.normX,
          spread: item.spread ?? 1,
          motion: item.motion ?? 0.5,
          acc: 1,
        });
      }
      snowSprinkleLastSeen = performance.now();
    },
    triggerGround,
    triggerBuild,
    setStar,
    setPartyLights,
    setGifts,
    setReindeer,
    resetSpinTrackers,
    resetScene,
    stopCamera,
    clearLastSfx: () => {
      lastSfxKey = null;
      lastSfxSrc = null;
    },
    getAudioState: () => ({
      bgmSrc: mp3Audio ? mp3Audio.src : BGM_DEFAULT_SRC,
      bgmPlaying: Boolean((mp3Audio && !mp3Audio.paused) || chimePlaying),
      lastSfxKey,
      lastSfxSrc,
      sfxMap: Object.fromEntries(Object.entries(SFX_CONFIG).map(([k, v]) => [k, v.src])),
    }),
    getTrackingStats: () => ({
      workerReady,
      workerBusy,
      workerFrames,
      workerDelegate,
      cameraRunning,
    }),
    startWorkerStream: async (stream) => {
      await initHandWorker();
      cameraStream = stream;
      webcam.srcObject = stream;
      await webcam.play();
      cameraRunning = true;
      if (story.step === 0) {
        story.step = 1;
        story.phase = "prompt";
      }
      updateUI();
      return { workerReady, workerDelegate };
    },
    getReindeerMetrics: () => {
      const groundRow = Math.floor(gridRows * 0.79);
      const treeRows = Math.max(8, Math.floor(gridRows * 0.56));
      const treeHeightPx = treeRows * cellH;
      const maxRadiusCols = Math.max(
        6,
        Math.min(gridCols * 0.36, (0.50 * treeHeightPx) / cellW)
      );
      const groundYPx = rowY[groundRow] ?? groundRow * cellH;
      return computeReindeerOrbitState(viewW * 0.5, groundYPx, treeHeightPx, maxRadiusCols * cellW);
    },
  };
}
