const FALLBACK_CONFIG = {
  canvas: { width: 720, height: 780 },
  road: {
    farY: 300,
    nearY: 668,
    laneNearX: [236, 484],
    laneFarX: [322, 398],
    nearWidth: 148,
    farWidth: 78,
    gridSteps: 14,
    depthScaleMin: 0.45,
    depthScaleMul: 1,
  },
  theme: {},
  levels: {},
  player: {},
  combat: {},
  enemies: {},
  pickups: {},
  bonusTable: {},
  debuffTable: {},
  uiLabels: {},
  assets: {},
  ballistics: {},
  audio: {},
};

function deepMerge(base, extra) {
  if (!extra || typeof extra !== "object") return base;
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const k of Object.keys(extra)) {
    const ev = extra[k];
    const bv = out[k];
    if (ev && typeof ev === "object" && !Array.isArray(ev) && bv && typeof bv === "object" && !Array.isArray(bv)) {
      out[k] = deepMerge(bv, ev);
    } else {
      out[k] = ev;
    }
  }
  return out;
}

let CONFIG = deepMerge(FALLBACK_CONFIG, window.GAME_CONFIG || {});
try {
  const raw = localStorage.getItem("soldier001_game_config");
  if (raw) CONFIG = deepMerge(CONFIG, JSON.parse(raw));
} catch (e) {
  console.warn("soldier001: 本地配置解析失败，已忽略。", e);
}

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const ui = {
  statusText: document.getElementById("statusText"),
  levelText: document.getElementById("levelText"),
  playerHpText: document.getElementById("playerHpText"),
  soldierCountText: document.getElementById("soldierCountText"),
  weaponText: document.getElementById("weaponText"),
  dpsText: document.getElementById("dpsText"),
  timeText: document.getElementById("timeText"),
  pauseBtn: document.getElementById("pauseBtn"),
  restartBtn: document.getElementById("restartBtn"),
  quitBtn: document.getElementById("quitBtn"),
  leftLaneBtn: document.getElementById("leftLaneBtn"),
  rightLaneBtn: document.getElementById("rightLaneBtn"),
  overlay: document.getElementById("overlay"),
  overlayTitle: document.getElementById("overlayTitle"),
  overlayDesc: document.getElementById("overlayDesc"),
  resumeBtn: document.getElementById("resumeBtn"),
  overlayRestartBtn: document.getElementById("overlayRestartBtn"),
  overlayQuitBtn: document.getElementById("overlayQuitBtn"),
  nextLevelBtn: document.getElementById("nextLevelBtn"),
};

function applyCanvasSize() {
  canvas.width = CONFIG.canvas.width;
  canvas.height = CONFIG.canvas.height;
}

applyCanvasSize();

const ROAD = CONFIG.road;
const THEME = CONFIG.theme;

const rand = (min, max) => Math.random() * (max - min) + min;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function formatTime(sec) {
  const m = Math.floor(sec / 60)
    .toString()
    .padStart(2, "0");
  const s = Math.floor(sec % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${s}`;
}

function laneX(lane, z) {
  return ROAD.laneFarX[lane] + (ROAD.laneNearX[lane] - ROAD.laneFarX[lane]) * z;
}

function laneY(z) {
  return ROAD.farY + (ROAD.nearY - ROAD.farY) * z;
}

function depthScale(z) {
  return ROAD.depthScaleMin + z * ROAD.depthScaleMul;
}

/** 玩家在两条路之间的插值位置（用于跑动动画） */
function playerStandXY() {
  const z = CONFIG.player.drawZ;
  const t = game.playerLane;
  const x = laneX(0, z) * (1 - t) + laneX(1, z) * t;
  const y = laneY(z);
  return { x, y };
}

const assetImages = {
  soldier: null,
  enemySmall: null,
  enemyMiniBoss: null,
  enemyBigBoss: null,
  weaponRifle: null,
  weaponRapid: null,
  weaponRocket: null,
  bullet: null,
};

function loadImage(url) {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth ? img : null);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function loadAllAssets() {
  const a = CONFIG.assets || {};
  const pairs = [
    ["soldier", a.soldier],
    ["enemySmall", a.enemySmall],
    ["enemyMiniBoss", a.enemyMiniBoss],
    ["enemyBigBoss", a.enemyBigBoss],
    ["weaponRifle", a.weaponRifle],
    ["weaponRapid", a.weaponRapid],
    ["weaponRocket", a.weaponRocket],
    ["bullet", a.bullet],
  ];
  for (const [key, url] of pairs) {
    assetImages[key] = await loadImage(url);
  }
}

/** ---------- 音效（Web Audio 程序化生成，无需素材文件） ---------- */
let audioCtx = null;
let audioUnlocked = false;

function ensureAudioContext() {
  if (!CONFIG.audio.enabled) return null;
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  return audioCtx;
}

async function unlockAudio() {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch {
      /* ignore */
    }
  }
  audioUnlocked = true;
}

function playNoiseBurst(duration, gainValue, filterFreq, filterType = "lowpass") {
  const ctx = ensureAudioContext();
  if (!ctx || !audioUnlocked) return;
  const now = ctx.currentTime;
  const bufferSize = ctx.sampleRate * duration;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(gainValue, now + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  src.connect(filter);
  filter.connect(g);
  g.connect(ctx.destination);
  src.start(now);
  src.stop(now + duration + 0.02);
}

function playTone(freq, duration, gainValue, slide = 0) {
  const ctx = ensureAudioContext();
  if (!ctx || !audioUnlocked) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = "square";
  osc.frequency.setValueAtTime(freq, now);
  if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(freq + slide, now + duration);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(gainValue, now + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playShootSound() {
  if (!CONFIG.audio.enabled) return;
  const master = CONFIG.audio.masterGain ?? 0.35;
  const mode = game.weaponMode;
  const sg = CONFIG.audio.shootGain || {};
  if (mode === "rocket") {
    const g = master * (sg.rocket ?? 0.7);
    playTone(90, 0.14, g * 0.6, -40);
    playNoiseBurst(0.2, g * 1.2, 900, "lowpass");
  } else if (mode === "rapid") {
    const g = master * (sg.rapid ?? 0.42);
    playNoiseBurst(0.045, g * 0.85, 4200, "highpass");
    playTone(520, 0.03, g * 0.15, 800);
  } else {
    const g = master * (sg.rifle ?? 0.55);
    playNoiseBurst(0.065, g * 0.95, 2800, "bandpass");
    playTone(330, 0.04, g * 0.12, 200);
  }
}

let marchPhase = 0;

function updateMarchSound(dt) {
  if (!CONFIG.audio.enabled || !audioUnlocked) return;
  const moving = game.entities.filter(
    (e) => !e.reached && (e.type === "small" || e.type === "miniBoss" || e.type === "bigBoss") && e.z > 0.02 && e.z < 0.98
  );
  if (moving.length === 0) return;
  const master = CONFIG.audio.masterGain ?? 0.35;
  const baseGain = (CONFIG.audio.marchGain ?? 0.22) * master;
  const intensity = clamp(Math.sqrt(moving.length) * 0.35, 0.15, 1);
  marchPhase += dt * (1.8 + moving.length * 0.08) * (CONFIG.audio.marchSpeedScale ?? 1);
  while (marchPhase >= 1) {
    marchPhase -= 1;
    playNoiseBurst(0.028, baseGain * intensity * 0.55, 650, "lowpass");
  }
}

const game = {
  running: true,
  paused: false,
  ended: false,
  level: 1,
  /** 本关已进行秒数（仅显示，不作失败判定） */
  elapsedTime: 0,
  levelBaseDamage: CONFIG.combat.startingBaseDamagePerSecond,
  /** 指令目标路（射击与交互以此为准，跑动仅移动站位） */
  commandLane: 0,
  /** 0 = 左路，1 = 右路，连续插值 */
  playerLane: 0,
  playerHp: CONFIG.player.maxHp,
  soldierCount: 1,
  weaponMode: "rifle",
  entities: [],
  bullets: [],
  particles: [],
  hitTickAccum: 0,
  fireAccum: 0,
  spawnPlan: null,
  spawnClock: 0,
  levelBossKilled: false,
  spawnDone: false,
};

function weaponLabel() {
  const L = CONFIG.uiLabels || {};
  if (game.weaponMode === "rapid") return L.rapid ?? "步枪-急速";
  if (game.weaponMode === "rocket") return L.rocket ?? "火箭炮";
  return L.rifle ?? "步枪";
}

function effectiveShootLane() {
  return CONFIG.player.shootUsesCommandLane !== false ? game.commandLane : Math.round(game.playerLane);
}

function perSoldierDps() {
  const c = CONFIG.combat;
  let dps = game.levelBaseDamage;
  if (game.weaponMode === "rapid") dps *= c.rapidDamageMultiplier ?? 1.25;
  if (game.weaponMode === "rocket") dps += c.rocketFlatDamageBonus ?? 15;
  return dps;
}

function totalDps() {
  return perSoldierDps() * game.soldierCount;
}

function hitsPerSecond() {
  const c = CONFIG.combat;
  if (game.weaponMode === "rapid") return c.hitsPerSecondRapid ?? 6.25;
  if (game.weaponMode === "rocket") return c.hitsPerSecondRocket ?? 4;
  return c.hitsPerSecondRifle ?? 5;
}

function newEntityId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function createEntity(kind, lane, z = 0, opt = {}) {
  const pj = CONFIG.pickups;
  if (kind === "bonus" || kind === "debuff") {
    const cfg = pj[kind];
    const jit = pj.speedJitter || { min: 0.9, max: 1.1 };
    return {
      id: newEntityId(),
      type: kind,
      lane,
      z,
      hp: cfg.hp,
      maxHp: cfg.hp,
      speed: cfg.speed * rand(jit.min, jit.max),
      payload: opt.payload,
      reached: false,
    };
  }

  const cfg = CONFIG.enemies[kind];
  const ej = CONFIG.enemies.speedJitter || { min: 0.92, max: 1.08 };
  return {
    id: newEntityId(),
    type: kind,
    lane,
    z,
    hp: cfg.hp,
    maxHp: cfg.hp,
    dps: cfg.dps,
    speed: cfg.speed * rand(ej.min, ej.max),
    reached: false,
  };
}

function buildLevelSpawnPlan(level) {
  const lv = CONFIG.levels;
  const smallBase = lv.smallEnemyBaseCount ?? 62;
  const growth = lv.smallEnemyGrowthPerLevel ?? 1.3;
  const smallCount = Math.round(smallBase * Math.pow(growth, level - 1));
  const miniBossCount = 1 + Math.floor((level - 1) / (lv.miniBossEveryTwoLevels ?? 2));
  const bigBossCount = 1;

  const plan = [];
  const tr = lv.spawnTimeRange || { enemyStart: 2, enemyEnd: 166 };
  const safeStart = tr.enemyStart;
  const enemyEnd = tr.enemyEnd;

  for (let i = 0; i < smallCount; i += 1) {
    plan.push({
      t: safeStart + rand(0, enemyEnd - safeStart),
      type: "small",
      lane: Math.random() < 0.5 ? 0 : 1,
    });
  }
  const mb = lv.miniBossWave || { baseTime: 65, spacing: 34, jitter: 6 };
  for (let i = 0; i < miniBossCount; i += 1) {
    plan.push({
      t: mb.baseTime + i * mb.spacing + rand(-mb.jitter, mb.jitter),
      type: "miniBoss",
      lane: i % 2,
    });
  }
  const bb = lv.bigBossSpawn || { baseTime: 145, jitter: 4 };
  for (let i = 0; i < bigBossCount; i += 1) {
    plan.push({
      t: bb.baseTime + rand(-bb.jitter, bb.jitter),
      type: "bigBoss",
      lane: Math.random() < 0.5 ? 0 : 1,
    });
  }

  const objectEvents = (lv.objectEventsBase ?? 22) + level * (lv.objectEventsPerLevel ?? 2);
  const osr = lv.objectSpawnRange || { start: 10, end: 158 };
  const bonusSoldiers = CONFIG.bonusTable.soldiers || [];
  const bonusWeapons = CONFIG.bonusTable.weapons || [];
  const debuffPayloads = CONFIG.debuffTable.entries || [];

  for (let i = 0; i < objectEvents; i += 1) {
    const isBonus = Math.random() < (lv.bonusSpawnChance ?? 0.58);
    plan.push({
      t: osr.start + rand(0, osr.end - osr.start),
      type: isBonus ? "bonus" : "debuff",
      lane: Math.random() < 0.5 ? 0 : 1,
      payload: isBonus ? pick([...bonusSoldiers, ...bonusWeapons]) : pick(debuffPayloads),
    });
  }

  plan.sort((a, b) => a.t - b.t);
  return { events: plan, cursor: 0, smallCount, miniBossCount, bigBossCount };
}

function showOverlay(title, desc, options = {}) {
  ui.overlayTitle.textContent = title;
  ui.overlayDesc.textContent = desc;
  ui.nextLevelBtn.classList.toggle("hidden", !options.showNext);
  ui.resumeBtn.classList.toggle("hidden", !!options.hideResume);
  ui.overlay.classList.remove("hidden");
}

function hideOverlay() {
  ui.overlay.classList.add("hidden");
}

function startLevel(level, keepProgressiveDamage = true) {
  const lv = CONFIG.levels;
  const p = CONFIG.player;
  game.level = level;
  game.elapsedTime = 0;
  game.entities = [];
  game.bullets = [];
  game.particles = [];
  game.hitTickAccum = 0;
  game.fireAccum = 0;
  game.spawnClock = 0;
  game.levelBossKilled = false;
  game.spawnDone = false;
  game.playerHp = p.maxHp;
  game.soldierCount = 1;
  game.weaponMode = "rifle";
  game.commandLane = 0;
  game.playerLane = 0;
  game.ended = false;
  game.paused = false;
  hideOverlay();

  const startDmg = CONFIG.combat.startingBaseDamagePerSecond ?? 5;
  if (!keepProgressiveDamage || level === 1) game.levelBaseDamage = startDmg;
  game.spawnPlan = buildLevelSpawnPlan(level);
  ui.statusText.textContent = `敌军推进中：小兵 ${game.spawnPlan.smallCount}，小Boss ${game.spawnPlan.miniBossCount}，大Boss ${game.spawnPlan.bigBossCount}`;
}

function resetGameToMenu() {
  game.running = false;
  game.paused = true;
  showOverlay("已退出战斗", "点击重开本关重新进入游戏。", {
    hideResume: true,
  });
}

function particleText(text, x, y, color = "#ffffff") {
  game.particles.push({ text, x, y, life: 1.3, color });
}

function applyHitOnArrival(entity) {
  const pk = CONFIG.pickups;
  if (entity.type === "bonus") {
    const loss = pk.unbrokenBonusHpLoss ?? 1;
    game.playerHp -= loss;
    particleText(`未击破增益：-${loss}HP`, laneX(entity.lane, 0.95), laneY(0.95), "#ff8f8f");
    return;
  }

  if (entity.type === "debuff") {
    const extra = pk.unbrokenDebuffExtraHpLoss ?? 1;
    game.playerHp -= extra;
    const p = entity.payload;
    if (p.kind === "soldierDown") {
      game.soldierCount = Math.max(1, game.soldierCount - p.value);
    } else if (p.kind === "weaponDown") {
      game.weaponMode = "rifle";
    }
    particleText(`未击破减益：-${extra}HP + ${p.text}`, laneX(entity.lane, 0.95), laneY(0.95), "#ff5e7d");
  }
}

function applyBonusOnShot(entity) {
  const p = entity.payload;
  if (entity.type === "bonus") {
    if (p.kind === "soldier") game.soldierCount = p.value;
    if (p.kind === "weapon") game.weaponMode = p.value;
    particleText(`增益获得：${p.text}`, laneX(entity.lane, entity.z), laneY(entity.z), "#6effbf");
    return;
  }
  if (entity.type === "debuff") {
    particleText(`已拦截减益物体`, laneX(entity.lane, entity.z), laneY(entity.z), "#7ed6ff");
  }
}

function chooseTarget() {
  const lane = effectiveShootLane();
  const laneTargets = game.entities.filter((e) => e.lane === lane).sort((a, b) => b.z - a.z);
  return laneTargets[0] || null;
}

function currentBallisticsProfile() {
  const b = CONFIG.ballistics || {};
  if (game.weaponMode === "rocket") return b.rocket || {};
  if (game.weaponMode === "rapid") return b.rapid || {};
  return b.rifle || {};
}

function fireAtTarget(target) {
  if (!target) return;
  const v = CONFIG.combat.damageVariance ?? 0.1;
  const damage = (totalDps() / hitsPerSecond()) * rand(1 - v, 1 + v);
  target.hp -= damage;
  const { x: sx, y: sy } = playerStandXY();
  const tx = laneX(target.lane, target.z);
  const ty = laneY(target.z);
  const prof = currentBallisticsProfile();
  const life = CONFIG.ballistics.bulletLifeSeconds ?? 0.11;
  game.bullets.push({
    x: sx,
    y: sy,
    tx,
    ty,
    life,
    maxLife: life,
    color: prof.color || "#a8edff",
    thick: prof.thick ?? 2,
    trailLength: prof.trailLength ?? 14,
    trailFade: prof.trailFade ?? 0.6,
    useSprite: !!assetImages.bullet,
  });
  playShootSound();
}

function updateSpawns(dt) {
  game.spawnClock += dt;
  const events = game.spawnPlan.events;
  while (game.spawnPlan.cursor < events.length && events[game.spawnPlan.cursor].t <= game.spawnClock) {
    const event = events[game.spawnPlan.cursor];
    game.entities.push(createEntity(event.type, event.lane, 0, { payload: event.payload }));
    game.spawnPlan.cursor += 1;
  }
  if (game.spawnPlan.cursor >= events.length) game.spawnDone = true;
}

function updatePlayerLane(dt) {
  const sec = CONFIG.player.laneCrossSeconds ?? 0.42;
  const speed = sec > 0 ? 1 / sec : 8;
  const target = game.commandLane;
  if (Math.abs(game.playerLane - target) < 1e-4) {
    game.playerLane = target;
    return;
  }
  const dir = Math.sign(target - game.playerLane);
  const next = game.playerLane + dir * speed * dt;
  if (dir > 0) game.playerLane = Math.min(next, target);
  else game.playerLane = Math.max(next, target);
}

function updateEntities(dt) {
  updatePlayerLane(dt);

  for (const entity of game.entities) {
    if (entity.reached) continue;
    entity.z += entity.speed * dt;
    if (entity.z >= 1) {
      entity.z = 1;
      entity.reached = true;
      if (entity.type === "bonus" || entity.type === "debuff") {
        applyHitOnArrival(entity);
        entity.hp = -1;
      }
    }
  }

  game.hitTickAccum += dt;
  while (game.hitTickAccum >= 1) {
    game.hitTickAccum -= 1;
    const damage = game.entities
      .filter((e) => e.reached && (e.type === "small" || e.type === "miniBoss" || e.type === "bigBoss") && e.hp > 0)
      .reduce((sum, e) => sum + e.dps, 0);
    if (damage > 0) {
      game.playerHp -= damage;
      const { x, y } = playerStandXY();
      particleText(`受到伤害 -${damage.toFixed(1)}`, x, y - 40, "#ff8f8f");
    }
  }

  game.entities = game.entities.filter((e) => e.hp > 0);
}

function updateCombat(dt) {
  const rate = hitsPerSecond();
  game.fireAccum += dt * rate;
  while (game.fireAccum >= 1) {
    game.fireAccum -= 1;
    const target = chooseTarget();
    if (!target) continue;
    fireAtTarget(target);
    if (target.hp < 0.01) target.hp = 0;
  }

  const dead = [];
  for (const entity of game.entities) {
    if (entity.hp <= 0) dead.push(entity);
  }
  for (const d of dead) {
    if (d.type === "bonus" || d.type === "debuff") {
      applyBonusOnShot(d);
    } else {
      particleText(`-${Math.round(totalDps() / hitsPerSecond())} 击中`, laneX(d.lane, d.z), laneY(d.z), "#ffe1a6");
      if (d.type === "bigBoss") game.levelBossKilled = true;
    }
  }
  game.entities = game.entities.filter((e) => e.hp > 0);
}

function updateBullets(dt) {
  for (const b of game.bullets) b.life -= dt;
  game.bullets = game.bullets.filter((b) => b.life > 0);
}

function updateParticles(dt) {
  for (const p of game.particles) p.life -= dt;
  game.particles = game.particles.filter((p) => p.life > 0);
}

function checkWinLose() {
  const lv = CONFIG.levels;
  const maxLv = lv.totalLevels ?? 5;
  const dmgStep = lv.damageBonusPerClear ?? 5;

  if (game.playerHp <= 0 && !game.ended) {
    game.playerHp = 0;
    game.ended = true;
    game.paused = true;
    showOverlay("战斗失败", "血量归零，本关可重开。", { hideResume: true });
    ui.statusText.textContent = "失败：桥头失守";
    return;
  }

  if (game.levelBossKilled && !game.ended) {
    game.ended = true;
    game.paused = true;
    if (game.level < maxLv) {
      game.levelBaseDamage += dmgStep;
      showOverlay(`第 ${game.level} 关完成`, `击杀大Boss成功，下一关基础伤害提升到 ${game.levelBaseDamage}。`, {
        showNext: true,
        hideResume: true,
      });
      ui.statusText.textContent = "过关：准备进入下一关";
    } else {
      showOverlay("通关成功", "你守住了大桥，士兵001号完成使命。", {
        hideResume: true,
      });
      ui.statusText.textContent = "胜利：全部关卡完成";
    }
  }
}

function updateUI() {
  const lv = CONFIG.levels;
  const maxHp = CONFIG.player.maxHp;
  ui.levelText.textContent = `${game.level} / ${lv.totalLevels ?? 5}`;
  ui.playerHpText.textContent = `${game.playerHp.toFixed(1)} / ${maxHp}`;
  ui.soldierCountText.textContent = `${game.soldierCount}`;
  ui.weaponText.textContent = weaponLabel();
  ui.dpsText.textContent = `${totalDps().toFixed(1)}`;
  ui.timeText.textContent = formatTime(game.elapsedTime);
  ui.pauseBtn.textContent = game.paused ? "继续" : "暂停";
}

/** ---------- 末世 + 伪3D 绘制 ---------- */
function drawSkyAndFog() {
  const w = CONFIG.canvas.width;
  const h = CONFIG.canvas.height;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, THEME.skyTop ?? "#5c7a9e");
  g.addColorStop(0.45, THEME.skyMid ?? "#2a3d52");
  g.addColorStop(1, THEME.skyBottom ?? "#151820");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const ruinsY = ROAD.farY - 36;
  const ruinColor = THEME.ruinTint ?? "#2d333c";
  for (let i = 0; i < 18; i += 1) {
    const px = (i / 18) * w + ((i * 53) % 72);
    const ph = 34 + (i % 5) * 20;
    const pw = 24 + (i % 4) * 11;
    const skew = 12;
    ctx.fillStyle = shadeHex(ruinColor, -22, -22, -26);
    ctx.fillRect(px, ruinsY - ph, pw, ph);
    ctx.beginPath();
    ctx.moveTo(px, ruinsY - ph);
    ctx.lineTo(px + skew, ruinsY - ph - skew * 0.55);
    ctx.lineTo(px + pw + skew, ruinsY - ph - skew * 0.55);
    ctx.lineTo(px + pw, ruinsY - ph);
    ctx.closePath();
    ctx.fillStyle = shadeHex(ruinColor, 26, 28, 32);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px + pw, ruinsY - ph);
    ctx.lineTo(px + pw + skew, ruinsY - ph - skew * 0.55);
    ctx.lineTo(px + pw + skew, ruinsY - skew * 0.45);
    ctx.lineTo(px + pw, ruinsY);
    ctx.closePath();
    ctx.fillStyle = shadeHex(ruinColor, -36, -34, -38);
    ctx.fill();
  }

  const fog = ctx.createLinearGradient(0, ROAD.farY - 80, 0, ROAD.nearY + 80);
  fog.addColorStop(0, THEME.fogTop ?? "rgba(80,90,100,0.15)");
  fog.addColorStop(1, THEME.fogBottom ?? "rgba(10,8,12,0.55)");
  ctx.fillStyle = fog;
  ctx.fillRect(0, ROAD.farY - 100, w, ROAD.nearY - ROAD.farY + 220);
}

function drawRoadSurface() {
  const laneDim = THEME.laneDim ?? "#4a5568";
  const laneActive = THEME.laneActive ?? "#5d6b7d";
  const edge = THEME.laneEdge ?? "#c8d0da";

  const drawLane = (lane) => {
    const nearX = ROAD.laneNearX[lane];
    const farX = ROAD.laneFarX[lane];
    const nearW = ROAD.nearWidth;
    const farW = ROAD.farWidth;
    ctx.beginPath();
    ctx.moveTo(farX - farW / 2, ROAD.farY);
    ctx.lineTo(farX + farW / 2, ROAD.farY);
    ctx.lineTo(nearX + nearW / 2, ROAD.nearY);
    ctx.lineTo(nearX - nearW / 2, ROAD.nearY);
    ctx.closePath();
    const cg = ctx.createLinearGradient(nearX, ROAD.nearY, farX, ROAD.farY);
    const active = lane === effectiveShootLane();
    cg.addColorStop(0, active ? laneActive : laneDim);
    cg.addColorStop(0.55, active ? shadeHex(laneActive, -12, -12, -14) : shadeHex(laneDim, -12, -12, -14));
    cg.addColorStop(1, active ? "#4f5d70" : "#3f4958");
    ctx.fillStyle = cg;
    ctx.fill();

    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
    ctx.stroke();

    const drop = 18;
    const dNearL = { x: nearX - nearW / 2, y: ROAD.nearY + drop };
    const dNearR = { x: nearX + nearW / 2, y: ROAD.nearY + drop };
    ctx.beginPath();
    ctx.moveTo(nearX - nearW / 2, ROAD.nearY);
    ctx.lineTo(nearX + nearW / 2, ROAD.nearY);
    ctx.lineTo(dNearR.x, dNearR.y);
    ctx.lineTo(dNearL.x, dNearL.y);
    ctx.closePath();
    ctx.fillStyle = "rgba(8,10,14,0.82)";
    ctx.fill();

    const skew = lane === 0 ? -10 : 10;
    ctx.beginPath();
    ctx.moveTo(farX + (lane === 0 ? -farW / 2 : farW / 2), ROAD.farY);
    ctx.lineTo(farX + (lane === 0 ? -farW / 2 : farW / 2) + skew, ROAD.farY + 14);
    ctx.lineTo(nearX + (lane === 0 ? -nearW / 2 : nearW / 2) + skew * 1.4, ROAD.nearY + 10);
    ctx.lineTo(nearX + (lane === 0 ? -nearW / 2 : nearW / 2), ROAD.nearY);
    ctx.closePath();
    ctx.fillStyle = "rgba(6,8,12,0.55)";
    ctx.fill();
  };

  drawLane(0);
  drawLane(1);

  const steps = ROAD.gridSteps ?? 14;
  for (let i = 0; i <= steps; i += 1) {
    const z = i / steps;
    const y = laneY(z);
    const left = laneX(0, z) + ROAD.nearWidth * 0.18 * z;
    const right = laneX(1, z) - ROAD.nearWidth * 0.18 * z;
    const hl = `rgba(235,242,250,${0.06 + z * 0.26})`;
    ctx.strokeStyle = hl;
    ctx.lineWidth = 1 + z * 2.2;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
    ctx.strokeStyle = `rgba(0,0,0,${0.08 + (1 - z) * 0.12})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left, y + 1);
    ctx.lineTo(right, y + 1);
    ctx.stroke();
  }

  const drawMedian = () => {
    const hi = [];
    for (let i = 0; i <= 12; i += 1) {
      const z = i / 12;
      hi.push({ x: (laneX(0, z) + laneX(1, z)) / 2, y: laneY(z), z });
    }
    ctx.beginPath();
    ctx.moveTo(hi[0].x - 5, hi[0].y);
    for (let i = 1; i < hi.length; i += 1) ctx.lineTo(hi[i].x - (5 + hi[i].z * 9), hi[i].y);
    for (let i = hi.length - 1; i >= 0; i -= 1) ctx.lineTo(hi[i].x + (5 + hi[i].z * 9), hi[i].y);
    ctx.closePath();
    const mg = ctx.createLinearGradient(0, ROAD.farY, 0, ROAD.nearY);
    mg.addColorStop(0, "#4a4550");
    mg.addColorStop(1, "#2a2630");
    ctx.fillStyle = mg;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(hi[0].x - 4, hi[0].y - 3);
    for (let i = 1; i < hi.length; i += 1) ctx.lineTo(hi[i].x - (4 + hi[i].z * 8), hi[i].y - 3 - hi[i].z * 5);
    ctx.lineTo(hi[hi.length - 1].x + (4 + hi[hi.length - 1].z * 8), hi[hi.length - 1].y - 3 - hi[hi.length - 1].z * 5);
    for (let i = hi.length - 2; i >= 0; i -= 1) ctx.lineTo(hi[i].x + (4 + hi[i].z * 8), hi[i].y - 3 - hi[i].z * 5);
    ctx.closePath();
    ctx.fillStyle = "rgba(120,118,128,0.55)";
    ctx.fill();
  };
  drawMedian();

  const rail = THEME.railColor ?? "#3a4555";
  for (const lane of [0, 1]) {
    const lx = (z) => laneX(lane, z) + (lane === 0 ? -1 : 1) * (ROAD.nearWidth * 0.52 * z + 8 * z);
    const posts = 11;
    for (let i = 0; i < posts; i += 1) {
      const z = i / (posts - 1);
      const x = lx(z);
      const y = laneY(z);
      const h = 10 + z * 22;
      ctx.fillStyle = shadeHex(rail, -16, -14, -12);
      ctx.fillRect(x - 2.5 - z * 2, y - h, 5 + z * 4, h);
      ctx.fillStyle = shadeHex(rail, 12, 14, 16);
      ctx.fillRect(x - 3 - z * 2, y - h, 6 + z * 4, 3 + z * 2);
    }
    ctx.strokeStyle = shadeHex(rail, 22, 24, 26);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lx(0), laneY(0) - 8);
    for (let i = 1; i <= 10; i += 1) {
      const z = i / 10;
      ctx.lineTo(lx(z), laneY(z) - 8 - z * 12);
    }
    ctx.stroke();
  }
}

function drawRoad() {
  drawSkyAndFog();
  drawRoadSurface();
}

function drawShadow(x, y, w, h, alpha = 0.35) {
  ctx.fillStyle = `rgba(0,0,0,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  ctx.fill();
}

function rgbFromHex(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim());
  if (!m) return { r: 140, g: 145, b: 155 };
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbaStr(r, g, b, a = 1) {
  return `rgba(${clamp(Math.round(r), 0, 255)},${clamp(Math.round(g), 0, 255)},${clamp(Math.round(b), 0, 255)},${a})`;
}

function shadeHex(hex, dr, dg, db, a = 1) {
  const { r, g, b } = rgbFromHex(hex);
  return rgbaStr(r + dr, g + dg, b + db, a);
}

/** 简化枪械棱柱（背视角，斜伸向画面上方） */
function drawPrismGun(x, y, scale, accent = "#2a3344") {
  const len = 38 * scale;
  const th = 7 * scale;
  const dx = -6 * scale;
  const dy = -10 * scale;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + len * 0.55, y - len * 0.42);
  ctx.lineTo(x + len * 0.55 + dx, y - len * 0.42 + dy);
  ctx.lineTo(x + dx, y + dy);
  ctx.closePath();
  ctx.fillStyle = shadeHex(accent, -18, -18, -22);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.4)";
  ctx.lineWidth = 1 * scale;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + len * 0.55, y - len * 0.42);
  ctx.lineTo(x + len * 0.72, y - len * 0.38);
  ctx.lineTo(x + len * 0.18, y + th);
  ctx.closePath();
  const g = ctx.createLinearGradient(x, y, x + len, y - len);
  g.addColorStop(0, "#5c6575");
  g.addColorStop(1, "#2a313f");
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.stroke();

  ctx.fillStyle = "#ffb84d";
  ctx.fillRect(x + len * 0.62, y - len * 0.46, 5 * scale, 4 * scale);
}

function drawPrismSoldierUnit(x, y, scale) {
  const bw = 26 * scale;
  const bh = 44 * scale;
  const dx = -11 * scale;
  const dy = -7 * scale;
  const vest = "#2e4964";
  const vestSide = shadeHex(vest, -32, -28, -36);
  const vestTop = shadeHex(vest, 26, 32, 42);
  const pants = "#3d6ea3";
  const pantsSide = shadeHex(pants, -28, -24, -34);

  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(x - bw / 2, y - bh * 0.18);
  ctx.lineTo(x - bw / 2 + dx * 0.9, y - bh * 0.18 + dy * 0.9);
  ctx.lineTo(x - bw / 2 + dx * 0.9, y + dy * 0.95);
  ctx.lineTo(x - bw / 2, y);
  ctx.closePath();
  ctx.fillStyle = pantsSide;
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 1 * scale;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x - bw / 2, y - bh * 0.65);
  ctx.lineTo(x - bw / 2 + dx, y - bh * 0.65 + dy);
  ctx.lineTo(x - bw / 2 + dx, y - bh * 0.18 + dy * 0.85);
  ctx.lineTo(x - bw / 2, y - bh * 0.18);
  ctx.closePath();
  ctx.fillStyle = vestSide;
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x - bw / 2, y - bh * 0.65);
  ctx.lineTo(x + bw / 2, y - bh * 0.65);
  ctx.lineTo(x + bw / 2 + dx * 0.78, y - bh * 0.65 + dy * 0.78);
  ctx.lineTo(x - bw / 2 + dx * 0.78, y - bh * 0.65 + dy * 0.78);
  ctx.closePath();
  ctx.fillStyle = vestTop;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.15)";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x - bw / 2, y - bh * 0.65);
  ctx.lineTo(x + bw / 2, y - bh * 0.65);
  ctx.lineTo(x + bw / 2, y - bh * 0.18);
  ctx.lineTo(x - bw / 2, y - bh * 0.18);
  ctx.closePath();
  const vg = ctx.createLinearGradient(x, y - bh, x + bw * 0.4, y);
  vg.addColorStop(0, vest);
  vg.addColorStop(1, shadeHex(vest, -14, -12, -18));
  ctx.fillStyle = vg;
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.28)";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x - bw / 2, y - bh * 0.18);
  ctx.lineTo(x + bw / 2, y - bh * 0.18);
  ctx.lineTo(x + bw / 2 + dx * 0.85, y - bh * 0.18 + dy * 0.85);
  ctx.lineTo(x - bw / 2 + dx * 0.85, y - bh * 0.18 + dy * 0.85);
  ctx.closePath();
  ctx.fillStyle = shadeHex(pants, 16, 18, 22);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + bw / 2, y - bh * 0.18);
  ctx.lineTo(x + bw / 2, y);
  ctx.lineTo(x + bw / 2 + dx * 0.9, y + dy * 0.95);
  ctx.lineTo(x + bw / 2 + dx * 0.9, y - bh * 0.18 + dy * 0.85);
  ctx.closePath();
  ctx.fillStyle = pantsSide;
  ctx.fill();
  ctx.stroke();

  const hr = 11 * scale;
  const hy = y - bh - hr * 0.28;
  const hg = ctx.createRadialGradient(x - hr * 0.45, hy - hr * 0.45, hr * 0.15, x + hr * 0.15, hy + hr * 0.15, hr * 1.15);
  hg.addColorStop(0, "#fff3e4");
  hg.addColorStop(0.45, "#eacbad");
  hg.addColorStop(1, "#b58762");
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(x, hy, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.3)";
  ctx.lineWidth = 1 * scale;
  ctx.stroke();

  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 2 * scale;
  ctx.beginPath();
  ctx.arc(x, hy - scale, hr + 2 * scale, -Math.PI * 0.92, -Math.PI * 0.12);
  ctx.stroke();

  drawPrismGun(x + bw * 0.28, y - bh * 0.42, scale, "#1e2836");
}

function drawPrismEnemyUnit(x, y, s, type, tintHex) {
  const mul = type === "bigBoss" ? 1.35 : type === "miniBoss" ? 1.12 : 1;
  const bw = (type === "bigBoss" ? 40 : type === "miniBoss" ? 34 : 28) * s * mul;
  const bh = (type === "bigBoss" ? 56 : type === "miniBoss" ? 48 : 40) * s * mul;
  const dx = -13 * s * mul;
  const dy = -8 * s * mul;
  const core = tintHex || "#8a93a0";
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(x - bw / 2, y - bh * 0.72);
  ctx.lineTo(x - bw / 2 + dx, y - bh * 0.72 + dy);
  ctx.lineTo(x - bw / 2 + dx, y + dy * 0.9);
  ctx.lineTo(x - bw / 2, y);
  ctx.closePath();
  ctx.fillStyle = shadeHex(core, -48, -44, -52);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = 1 * s;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x - bw / 2, y - bh * 0.72);
  ctx.lineTo(x + bw / 2, y - bh * 0.72);
  ctx.lineTo(x + bw / 2 + dx * 0.8, y - bh * 0.72 + dy * 0.8);
  ctx.lineTo(x - bw / 2 + dx * 0.8, y - bh * 0.72 + dy * 0.8);
  ctx.closePath();
  ctx.fillStyle = shadeHex(core, 18, 22, 26);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x - bw / 2, y - bh * 0.72);
  ctx.lineTo(x + bw / 2, y - bh * 0.72);
  ctx.lineTo(x + bw / 2, y - bh * 0.22);
  ctx.lineTo(x - bw / 2, y - bh * 0.22);
  ctx.closePath();
  const g = ctx.createLinearGradient(x - bw * 0.4, y - bh, x + bw * 0.5, y);
  g.addColorStop(0, shadeHex(core, 8, 10, 14));
  g.addColorStop(1, shadeHex(core, -26, -24, -30));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.stroke();

  const hr = (type === "bigBoss" ? 14 : 12) * s * mul;
  const hy = y - bh - hr * 0.25;
  const glow = ctx.createRadialGradient(x - hr * 0.3, hy - hr * 0.45, hr * 0.1, x, hy, hr * 1.2);
  glow.addColorStop(0, "#ffd4cf");
  glow.addColorStop(0.55, "#d4988f");
  glow.addColorStop(1, "#6e3b38");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, hy, hr, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(255,80,80,0.35)";
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.arc(x, hy, hr + 2 * s, -Math.PI * 0.95, -Math.PI * 0.08);
  ctx.stroke();

  if (type === "bigBoss") {
    ctx.fillStyle = "rgba(255,60,60,0.12)";
    ctx.beginPath();
    ctx.arc(x, hy - 4 * s, hr * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPrismPickup(x, y, s, isBonus) {
  const w = 26 * s;
  const h = 28 * s;
  const dx = -9 * s;
  const dy = -7 * s;
  const c1 = isBonus ? "#37e3a8" : "#ff6ba3";
  const c2 = isBonus ? "#14805a" : "#8c2d52";
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(x - w, y - h * 0.4);
  ctx.lineTo(x - w + dx, y - h * 0.4 + dy);
  ctx.lineTo(x - w + dx, y + h + dy);
  ctx.lineTo(x - w, y + h);
  ctx.closePath();
  ctx.fillStyle = shadeHex(c2, -10, -10, -12);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 1 * s;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x - w, y - h);
  ctx.lineTo(x + w, y - h);
  ctx.lineTo(x + w + dx * 0.85, y - h + dy * 0.85);
  ctx.lineTo(x - w + dx * 0.85, y - h + dy * 0.85);
  ctx.closePath();
  const tg = ctx.createLinearGradient(x, y - h, x, y + h);
  tg.addColorStop(0, shadeHex(c1, 40, 44, 48));
  tg.addColorStop(1, c1);
  ctx.fillStyle = tg;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x - w, y - h);
  ctx.lineTo(x + w, y - h);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x - w, y + h);
  ctx.closePath();
  const fg = ctx.createLinearGradient(x - w, y - h, x + w, y + h);
  fg.addColorStop(0, shadeHex(c1, 16, 18, 20));
  fg.addColorStop(1, c2);
  ctx.fillStyle = fg;
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.stroke();

  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = `${Math.max(14, 24 * s)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(isBonus ? "+" : "−", x + dx * 0.35, y + h * 0.25 + dy * 0.35);
}

function drawSoldierStack(cx, cy, scale, count) {
  const img = assetImages.soldier;
  const spread = CONFIG.player.formationSpread ?? 22;
  const half = (count - 1) / 2;
  for (let i = 0; i < count; i += 1) {
    const ox = (i - half) * spread * 0.35;
    const oy = (i - half) * 6;
    const x = cx + ox;
    const y = cy + oy;
    drawShadow(x, y + 28 * scale, 26 * scale, 9 * scale, 0.4);
    if (img) {
      const iw = 72 * scale;
      const ih = 96 * scale;
      ctx.drawImage(img, x - iw / 2, y - ih, iw, ih);
    } else {
      drawPrismSoldierUnit(x, y, scale);
    }
  }

  ctx.fillStyle = "#fff";
  ctx.font = `bold ${Math.round(20 * scale)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(`×${count}`, cx, cy - 62 * scale);
}

function weaponAssetKey() {
  if (game.weaponMode === "rapid") return "weaponRapid";
  if (game.weaponMode === "rocket") return "weaponRocket";
  return "weaponRifle";
}

function drawPlayer() {
  const { x, y } = playerStandXY();
  const scale = depthScale(CONFIG.player.drawZ);
  drawSoldierStack(x, y, scale, game.soldierCount);
  const wimg = assetImages[weaponAssetKey()];
  const simg = assetImages.soldier;
  if (wimg) {
    const ww = 56 * scale;
    const wh = 40 * scale;
    ctx.drawImage(wimg, x + 18 * scale, y - 48 * scale, ww, wh);
  } else if (simg) {
    drawPrismGun(x + 26 * scale, y - 38 * scale, scale, "#222b38");
  }
}

function drawHealthBar(x, y, width, hp, maxHp, z) {
  const hs = 6 * depthScale(z);
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(x - width / 2, y, width, hs);
  const r = clamp(hp / maxHp, 0, 1);
  ctx.fillStyle = r > 0.5 ? "#4fdf87" : r > 0.25 ? "#efba57" : "#ef6464";
  ctx.fillRect(x - width / 2, y, width * r, hs);
}

function enemyAssetFor(type) {
  if (type === "small") return assetImages.enemySmall;
  if (type === "miniBoss") return assetImages.enemyMiniBoss;
  return assetImages.enemyBigBoss;
}

function drawEnemyFigure(e, x, y, s) {
  const img = enemyAssetFor(e.type);
  const tint = CONFIG.enemies[e.type]?.tint ?? "#888";
  drawShadow(x, y + 36 * s, 28 * s, 10 * s, 0.45);
  if (img) {
    const iw = (e.type === "bigBoss" ? 110 : e.type === "miniBoss" ? 88 : 72) * s;
    const ih = (e.type === "bigBoss" ? 140 : e.type === "miniBoss" ? 118 : 96) * s;
    ctx.drawImage(img, x - iw / 2, y - ih, iw, ih);
  } else {
    drawPrismEnemyUnit(x, y, s, e.type, tint);
  }

  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.font = `bold ${Math.max(12, 20 * s)}px sans-serif`;
  ctx.fillText(`${Math.ceil(e.hp)}`, x, y - 70 * s);
  drawHealthBar(x, y - 62 * s, 58 * s, e.hp, e.maxHp, e.z);
}

function drawEntity(e) {
  const x = laneX(e.lane, e.z);
  const y = laneY(e.z);
  const s = depthScale(e.z);

  if (e.type === "bonus" || e.type === "debuff") {
    drawShadow(x, y + 24 * s, 30 * s, 10 * s, 0.35);
    drawPrismPickup(x, y, s, e.type === "bonus");
    drawHealthBar(x, y - 48 * s, 52 * s, e.hp, e.maxHp, e.z);
    return;
  }

  drawEnemyFigure(e, x, y, s);
}

function drawBullets() {
  for (const b of game.bullets) {
    const alpha = clamp(b.life / b.maxLife, 0, 1);
    const dx = b.tx - b.x;
    const dy = b.ty - b.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;

    if (b.useSprite && assetImages.bullet) {
      ctx.globalAlpha = alpha;
      const bw = 18 * alpha + 8;
      const bh = 10 * alpha + 4;
      ctx.save();
      ctx.translate(b.tx, b.ty);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.drawImage(assetImages.bullet, -bw / 2, -bh / 2, bw, bh);
      ctx.restore();
      ctx.globalAlpha = 1;
      continue;
    }

    const segments = Math.max(4, Math.round(b.trailLength ?? 14));
    for (let i = 0; i < segments; i += 1) {
      const t = i / segments;
      const px = b.tx - ux * t * 40 * alpha;
      const py = b.ty - uy * t * 40 * alpha;
      const segA = alpha * (1 - t * (b.trailFade ?? 0.6));
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = segA;
      ctx.lineWidth = (b.thick ?? 2) * (0.5 + (1 - t));
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + ux * 8, py + uy * 8);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

function drawParticles() {
  ctx.textAlign = "center";
  ctx.font = "bold 20px sans-serif";
  for (const p of game.particles) {
    ctx.globalAlpha = clamp(p.life / 1.3, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y - (1.3 - p.life) * 22);
    ctx.globalAlpha = 1;
  }
}

function render() {
  drawRoad();
  const sorted = [...game.entities].sort((a, b) => a.z - b.z);
  for (const e of sorted) drawEntity(e);
  drawBullets();
  drawPlayer();
  drawParticles();
}

let lastTs = performance.now();
function tick(ts) {
  const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
  lastTs = ts;

  if (game.running && !game.paused && !game.ended) {
    game.elapsedTime += dt;
    updateSpawns(dt);
    updateEntities(dt);
    updateCombat(dt);
    updateBullets(dt);
    updateParticles(dt);
    updateMarchSound(dt);
    checkWinLose();
  }

  render();
  updateUI();
  requestAnimationFrame(tick);
}

function setCommandLane(nextLane) {
  game.commandLane = clamp(nextLane, 0, 1);
}

ui.leftLaneBtn.addEventListener("click", () => {
  unlockAudio();
  setCommandLane(0);
});
ui.rightLaneBtn.addEventListener("click", () => {
  unlockAudio();
  setCommandLane(1);
});

ui.pauseBtn.addEventListener("click", () => {
  unlockAudio();
  if (game.ended || !game.running) return;
  game.paused = !game.paused;
  if (game.paused) showOverlay("游戏暂停", "你可以继续、重开本关或退出。");
  else hideOverlay();
});

ui.restartBtn.addEventListener("click", () => {
  unlockAudio();
  startLevel(game.level, true);
});
ui.quitBtn.addEventListener("click", resetGameToMenu);

ui.resumeBtn.addEventListener("click", () => {
  game.paused = false;
  hideOverlay();
});

ui.overlayRestartBtn.addEventListener("click", () => {
  game.running = true;
  startLevel(game.level, true);
});

ui.overlayQuitBtn.addEventListener("click", resetGameToMenu);

ui.nextLevelBtn.addEventListener("click", () => {
  const maxLv = CONFIG.levels.totalLevels ?? 5;
  if (game.level >= maxLv) {
    startLevel(1, false);
    game.running = true;
    return;
  }
  game.running = true;
  startLevel(game.level + 1, true);
});

canvas.addEventListener("pointerdown", (e) => {
  unlockAudio();
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * CONFIG.canvas.width;
  setCommandLane(x < CONFIG.canvas.width / 2 ? 0 : 1);
});

window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") {
    unlockAudio();
    setCommandLane(0);
  }
  if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") {
    unlockAudio();
    setCommandLane(1);
  }
  if (e.key.toLowerCase() === "p") ui.pauseBtn.click();
});

async function bootstrap() {
  await loadAllAssets();
  startLevel(1, false);
  requestAnimationFrame(tick);
}

bootstrap();
