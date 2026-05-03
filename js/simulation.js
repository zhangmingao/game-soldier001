/** 纯玩法模拟（无渲染）：供 Canvas legacy 或 Three 渲染层驱动 */

const FALLBACK_CONFIG = {
  canvas: { width: 720, height: 780 },
  road: {},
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
  three: {
    laneSeparation: 3.5,
    bridgeFarZ: 26,
    bridgeNearZ: 3.6,
    groundY: 0,
    unitScale: 1,
  },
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

export let CONFIG = deepMerge(FALLBACK_CONFIG, typeof window !== "undefined" && window.GAME_CONFIG ? window.GAME_CONFIG : {});
try {
  if (typeof localStorage !== "undefined") {
    const raw = localStorage.getItem("soldier001_game_config");
    if (raw) CONFIG = deepMerge(CONFIG, JSON.parse(raw));
  }
} catch (e) {
  console.warn("soldier001: 本地配置解析失败", e);
}

export const rand = (min, max) => Math.random() * (max - min) + min;
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/** 渲染 / 音效钩子（避免 simulation ↔ audio 循环依赖） */
export const hooks = {
  onFire: null,
};

export function formatTime(sec) {
  const m = Math.floor(sec / 60)
    .toString()
    .padStart(2, "0");
  const s = Math.floor(sec % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${s}`;
}

export function laneX(lane, z) {
  const R = CONFIG.road;
  return R.laneFarX[lane] + (R.laneNearX[lane] - R.laneFarX[lane]) * z;
}

export function laneY(z) {
  const R = CONFIG.road;
  return R.farY + (R.nearY - R.farY) * z;
}

export function playerStandXY() {
  const z = CONFIG.player.drawZ;
  const t = game.playerLane;
  const x = laneX(0, z) * (1 - t) + laneX(1, z) * t;
  const y = laneY(z);
  return { x, y };
}

export const game = {
  running: true,
  paused: false,
  ended: false,
  level: 1,
  elapsedTime: 0,
  levelBaseDamage: CONFIG.combat?.startingBaseDamagePerSecond ?? 5,
  commandLane: 0,
  playerLane: 0,
  playerHp: CONFIG.player?.maxHp ?? 5,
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
  lastShotVisualAt: 0,
};

export function weaponLabel() {
  const L = CONFIG.uiLabels || {};
  if (game.weaponMode === "rapid") return L.rapid ?? "步枪-急速";
  if (game.weaponMode === "rocket") return L.rocket ?? "火箭炮";
  return L.rifle ?? "步枪";
}

export function effectiveShootLane() {
  return CONFIG.player.shootUsesCommandLane !== false ? game.commandLane : Math.round(game.playerLane);
}

export function perSoldierDps() {
  const c = CONFIG.combat || {};
  let dps = game.levelBaseDamage;
  if (game.weaponMode === "rapid") dps *= c.rapidDamageMultiplier ?? 1.25;
  if (game.weaponMode === "rocket") dps += c.rocketFlatDamageBonus ?? 15;
  return dps;
}

export function totalDps() {
  return perSoldierDps() * game.soldierCount;
}

export function hitsPerSecond() {
  const c = CONFIG.combat || {};
  if (game.weaponMode === "rapid") return c.hitsPerSecondRapid ?? 6.25;
  if (game.weaponMode === "rocket") return c.hitsPerSecondRocket ?? 4;
  return c.hitsPerSecondRifle ?? 5;
}

function newEntityId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function isEnemyKind(kind) {
  return kind === "small" || kind === "miniBoss" || kind === "bigBoss";
}

export function createEntity(kind, lane, z = 0, opt = {}) {
  const pj = CONFIG.pickups || {};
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
    archetype: cfg.archetype || "walker",
    attack: cfg.attack ? { ...cfg.attack } : { mode: "contact" },
    _rangedCooldown:
      cfg.attack?.mode === "ranged" ? cfg.attack.intervalSeconds ?? 1.2 : 0,
  };
}

export function buildLevelSpawnPlan(level) {
  const lv = CONFIG.levels || {};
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
  const bonusSoldiers = CONFIG.bonusTable?.soldiers || [];
  const bonusWeapons = CONFIG.bonusTable?.weapons || [];
  const debuffPayloads = CONFIG.debuffTable?.entries || [];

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

export function particleText(text, opts = {}) {
  game.particles.push({
    text,
    life: opts.life ?? 1.25,
    color: opts.color ?? "#ffffff",
    entityId: opts.entityId ?? null,
  });
}

function applyHitOnArrival(entity) {
  const pk = CONFIG.pickups || {};
  if (entity.type === "bonus") {
    const loss = pk.unbrokenBonusHpLoss ?? 1;
    game.playerHp -= loss;
    particleText(`未击破增益：-${loss}HP`, { entityId: entity.id, color: "#ff8f8f" });
    return;
  }
  if (entity.type === "debuff") {
    const extra = pk.unbrokenDebuffExtraHpLoss ?? 1;
    game.playerHp -= extra;
    const p = entity.payload;
    if (p.kind === "soldierDown") game.soldierCount = Math.max(1, game.soldierCount - p.value);
    else if (p.kind === "weaponDown") game.weaponMode = "rifle";
    particleText(`未击破减益：-${extra}HP + ${p.text}`, { entityId: entity.id, color: "#ff5e7d" });
  }
}

function applyBonusOnShot(entity) {
  const p = entity.payload;
  if (entity.type === "bonus") {
    if (p.kind === "soldier") game.soldierCount = p.value;
    if (p.kind === "weapon") game.weaponMode = p.value;
    particleText(`增益获得：${p.text}`, { entityId: entity.id, color: "#6effbf" });
    return;
  }
  if (entity.type === "debuff") {
    particleText(`已拦截减益物体`, { entityId: entity.id, color: "#7ed6ff" });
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
  const v = CONFIG.combat?.damageVariance ?? 0.1;
  const damage = (totalDps() / hitsPerSecond()) * rand(1 - v, 1 + v);
  target.hp -= damage;
  const prof = currentBallisticsProfile();
  const life = CONFIG.ballistics?.bulletLifeSeconds ?? 0.11;
  game.bullets.push({
    laneFrom: effectiveShootLane(),
    zFrom: CONFIG.player.drawZ,
    laneTo: target.lane,
    zTo: target.z,
    life,
    maxLife: life,
    color: prof.color || "#a8edff",
    thick: prof.thick ?? 2,
    trailLength: prof.trailLength ?? 14,
    trailFade: prof.trailFade ?? 0.6,
    weaponMode: game.weaponMode,
  });
  game.lastShotVisualAt = performance.now() * 0.001;
  hooks.onFire?.();
}

function computeContactDamagePerSecond() {
  let dmg = 0;
  for (const e of game.entities) {
    if (!e.reached || e.hp <= 0 || !isEnemyKind(e.type)) continue;
    const mode = e.attack?.mode ?? "contact";
    if (mode === "contact") dmg += e.dps;
  }
  return dmg;
}

/** 预留：远程等模式每帧结算（扩展点） */
export function updateEnemyAttackSystems(dt) {
  for (const e of game.entities) {
    if (!e.reached || e.hp <= 0 || !isEnemyKind(e.type)) continue;
    const mode = e.attack?.mode ?? "contact";
    if (mode === "ranged") {
      const interval = e.attack.intervalSeconds ?? 1.2;
      e._rangedCooldown -= dt;
      if (e._rangedCooldown <= 0) {
        e._rangedCooldown = interval;
        const dmg = e.attack.hitDamage ?? e.dps * interval;
        game.playerHp -= dmg;
        particleText(`远程命中 -${dmg.toFixed(1)}`, { entityId: e.id, color: "#ff9b7a" });
      }
    }
  }
}

export function updateSpawns(dt) {
  game.spawnClock += dt;
  const events = game.spawnPlan.events;
  while (game.spawnPlan.cursor < events.length && events[game.spawnPlan.cursor].t <= game.spawnClock) {
    const event = events[game.spawnPlan.cursor];
    game.entities.push(createEntity(event.type, event.lane, 0, { payload: event.payload }));
    game.spawnPlan.cursor += 1;
  }
  if (game.spawnPlan.cursor >= events.length) game.spawnDone = true;
}

export function updatePlayerLane(dt) {
  const sec = CONFIG.player?.laneCrossSeconds ?? 0.42;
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

export function updateEntities(dt) {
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

  updateEnemyAttackSystems(dt);

  game.hitTickAccum += dt;
  while (game.hitTickAccum >= 1) {
    game.hitTickAccum -= 1;
    const damage = computeContactDamagePerSecond();
    if (damage > 0) {
      game.playerHp -= damage;
      particleText(`受到伤害 -${damage.toFixed(1)}`, { color: "#ff8f8f" });
    }
  }

  game.entities = game.entities.filter((e) => e.hp > 0);
}

export function updateCombat(dt) {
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
      particleText(`-${Math.round(totalDps() / hitsPerSecond())} 击中`, { entityId: d.id, color: "#ffe1a6" });
      if (d.type === "bigBoss") game.levelBossKilled = true;
    }
  }
  game.entities = game.entities.filter((e) => e.hp > 0);
}

export function updateBullets(dt) {
  for (const b of game.bullets) b.life -= dt;
  game.bullets = game.bullets.filter((b) => b.life > 0);
}

export function updateParticles(dt) {
  for (const p of game.particles) p.life -= dt;
  game.particles = game.particles.filter((p) => p.life > 0);
}

export function checkWinLose(ui) {
  const lv = CONFIG.levels || {};
  const maxLv = lv.totalLevels ?? 5;
  const dmgStep = lv.damageBonusPerClear ?? 5;

  if (game.playerHp <= 0 && !game.ended) {
    game.playerHp = 0;
    game.ended = true;
    game.paused = true;
    ui.showOverlay("战斗失败", "血量归零，本关可重开。", { hideResume: true });
    ui.statusText.textContent = "失败：桥头失守";
    return;
  }

  if (game.levelBossKilled && !game.ended) {
    game.ended = true;
    game.paused = true;
    if (game.level < maxLv) {
      game.levelBaseDamage += dmgStep;
      ui.showOverlay(`第 ${game.level} 关完成`, `击杀大Boss成功，下一关基础伤害提升到 ${game.levelBaseDamage}。`, {
        showNext: true,
        hideResume: true,
      });
      ui.statusText.textContent = "过关：准备进入下一关";
    } else {
      ui.showOverlay("通关成功", "你守住了大桥，士兵001号完成使命。", { hideResume: true });
      ui.statusText.textContent = "胜利：全部关卡完成";
    }
  }
}

export function updateUI(ui) {
  const lv = CONFIG.levels || {};
  const maxHp = CONFIG.player?.maxHp ?? 5;
  ui.levelText.textContent = `${game.level} / ${lv.totalLevels ?? 5}`;
  ui.playerHpText.textContent = `${game.playerHp.toFixed(1)} / ${maxHp}`;
  ui.soldierCountText.textContent = `${game.soldierCount}`;
  ui.weaponText.textContent = weaponLabel();
  ui.dpsText.textContent = `${totalDps().toFixed(1)}`;
  ui.timeText.textContent = formatTime(game.elapsedTime);
  ui.pauseBtn.textContent = game.paused ? "继续" : "暂停";
}

export function startLevel(level, keepProgressiveDamage = true, ui) {
  const lv = CONFIG.levels || {};
  const p = CONFIG.player || {};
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
  game.playerHp = p.maxHp ?? 5;
  game.soldierCount = 1;
  game.weaponMode = "rifle";
  game.commandLane = 0;
  game.playerLane = 0;
  game.ended = false;
  game.paused = false;
  ui.hideOverlay();

  const startDmg = CONFIG.combat?.startingBaseDamagePerSecond ?? 5;
  if (!keepProgressiveDamage || level === 1) game.levelBaseDamage = startDmg;
  game.spawnPlan = buildLevelSpawnPlan(level);
  ui.statusText.textContent = `敌军推进中：小兵 ${game.spawnPlan.smallCount}，小Boss ${game.spawnPlan.miniBossCount}，大Boss ${game.spawnPlan.bigBossCount}`;
}

export function resetGameToMenu(ui) {
  game.running = false;
  game.paused = true;
  ui.showOverlay("已退出战斗", "点击重开本关重新进入游戏。", { hideResume: true });
}

export function setCommandLane(nextLane) {
  game.commandLane = clamp(nextLane, 0, 1);
}

export function tickSimulation(dt, ui, audioHooks) {
  if (game.running && !game.paused && !game.ended) {
    game.elapsedTime += dt;
    updateSpawns(dt);
    updateEntities(dt);
    updateCombat(dt);
    updateBullets(dt);
    updateParticles(dt);
    if (audioHooks?.updateMarchSound) audioHooks.updateMarchSound(dt);
    checkWinLose(ui);
  }
}
