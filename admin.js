const STORAGE_KEY = "soldier001_game_config";

function clone(o) {
  return JSON.parse(JSON.stringify(o));
}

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

function getPath(obj, path) {
  return path.split(".").reduce((cur, key) => (cur == null ? undefined : cur[key]), obj);
}

function setPath(obj, path, value) {
  const keys = path.split(".");
  let cur = obj;
  for (let i = 0; i < keys.length - 1; i += 1) {
    const k = keys[i];
    if (cur[k] == null || typeof cur[k] !== "object") cur[k] = {};
    cur = cur[k];
  }
  cur[keys[keys.length - 1]] = value;
}

/** ---------- 表单字段定义（路径与 game-config.js 一致） ---------- */
const SECTIONS = [
  {
    id: "canvas-road",
    title: "画布与路面透视",
    hint: "farY / nearY 控制马路在屏幕上的长度；差越小马路越短，远景越大。",
    fields: [
      { path: "canvas.width", label: "画布宽度（像素）", type: "number", min: 360, max: 1920, step: 1 },
      { path: "canvas.height", label: "画布高度（像素）", type: "number", min: 400, max: 1400, step: 1 },
      { path: "road.farY", label: "远处地平线 Y（越小越靠上）", type: "number", min: 80, max: 600, step: 1 },
      { path: "road.nearY", label: "近处桥面 Y", type: "number", min: 400, max: 1200, step: 1 },
      { path: "road.laneNearX.0", label: "近端 — 左车道中心 X", type: "number", min: 0, max: 1200, step: 1 },
      { path: "road.laneNearX.1", label: "近端 — 右车道中心 X", type: "number", min: 0, max: 1200, step: 1 },
      { path: "road.laneFarX.0", label: "远端 — 左车道中心 X", type: "number", min: 0, max: 1200, step: 1 },
      { path: "road.laneFarX.1", label: "远端 — 右车道中心 X", type: "number", min: 0, max: 1200, step: 1 },
      { path: "road.nearWidth", label: "近端车道半宽（像素量级）", type: "number", min: 40, max: 260, step: 1 },
      { path: "road.farWidth", label: "远端车道半宽", type: "number", min: 20, max: 160, step: 1 },
      { path: "road.gridSteps", label: "桥面纵向网格段数", type: "number", min: 6, max: 40, step: 1 },
      { path: "road.depthScaleMin", label: "远处缩放基数", type: "number", min: 0.15, max: 0.9, step: 0.01 },
      { path: "road.depthScaleMul", label: "缩放随深度增量系数", type: "number", min: 0.3, max: 2.5, step: 0.01 },
    ],
  },
  {
    id: "theme",
    title: "末世画面配色",
    fields: [
      { path: "theme.skyTop", label: "天空顶部色", type: "text" },
      { path: "theme.skyMid", label: "天空中部的颜色", type: "text" },
      { path: "theme.skyBottom", label: "天空底部 / 地面氛围", type: "text" },
      { path: "theme.fogTop", label: "雾（远处）rgba", type: "text" },
      { path: "theme.fogBottom", label: "雾（近处）rgba", type: "text" },
      { path: "theme.railColor", label: "护栏 / 残轨颜色", type: "text" },
      { path: "theme.laneDim", label: "非当前车道底色", type: "text" },
      { path: "theme.laneActive", label: "当前车道高亮色", type: "text" },
      { path: "theme.laneEdge", label: "车道描边色", type: "text" },
      { path: "theme.ruinTint", label: "远景废墟剪影色", type: "text" },
    ],
  },
  {
    id: "levels",
    title: "关卡与时间轴",
    fields: [
      {
        path: "levels.durationSeconds",
        label: "关卡节奏参考时长（秒，不作超时失败）",
        type: "number",
        min: 60,
        max: 600,
        step: 1,
        hint: "实际流程长短由击杀 Boss 决定；生成时间表可在下方 spawn / bigBoss 等字段调节。",
      },
      { path: "levels.totalLevels", label: "总关卡数", type: "number", min: 1, max: 20, step: 1 },
      { path: "levels.damageBonusPerClear", label: "每过一关基础伤害 +", type: "number", min: 0, max: 50, step: 1 },
      { path: "levels.smallEnemyBaseCount", label: "第1关小兵基数", type: "number", min: 10, max: 300, step: 1 },
      { path: "levels.smallEnemyGrowthPerLevel", label: "小兵数量每关倍率", type: "number", min: 1, max: 2, step: 0.01 },
      { path: "levels.miniBossEveryTwoLevels", label: "每几关 +1 个小Boss（填2即每2关+1）", type: "number", min: 1, max: 5, step: 1 },
      { path: "levels.spawnTimeRange.enemyStart", label: "敌人生成时间起点（秒）", type: "number", min: 0, max: 170, step: 1 },
      { path: "levels.spawnTimeRange.enemyEnd", label: "敌人生成时间终点（秒）", type: "number", min: 10, max: 179, step: 1 },
      { path: "levels.miniBossWave.baseTime", label: "小Boss 基准出现时间", type: "number", min: 10, max: 170, step: 1 },
      { path: "levels.miniBossWave.spacing", label: "小Boss 间隔（秒）", type: "number", min: 10, max: 120, step: 1 },
      { path: "levels.miniBossWave.jitter", label: "小Boss 时间抖动 ±秒", type: "number", min: 0, max: 30, step: 1 },
      { path: "levels.bigBossSpawn.baseTime", label: "大Boss 基准出现时间", type: "number", min: 30, max: 179, step: 1 },
      { path: "levels.bigBossSpawn.jitter", label: "大Boss 时间抖动 ±秒", type: "number", min: 0, max: 30, step: 1 },
      { path: "levels.objectEventsBase", label: "增益/减益事件基数", type: "number", min: 5, max: 80, step: 1 },
      { path: "levels.objectEventsPerLevel", label: "每升一级增加事件数", type: "number", min: 0, max: 10, step: 1 },
      { path: "levels.objectSpawnRange.start", label: "物体生成最早时间", type: "number", min: 0, max: 170, step: 1 },
      { path: "levels.objectSpawnRange.end", label: "物体生成最晚时间", type: "number", min: 10, max: 179, step: 1 },
      { path: "levels.bonusSpawnChance", label: "增益箱概率（0~1）", type: "number", min: 0, max: 1, step: 0.01 },
    ],
  },
  {
    id: "player-combat",
    title: "玩家与战斗节奏",
    fields: [
      { path: "player.maxHp", label: "玩家最大生命", type: "number", min: 1, max: 50, step: 1 },
      { path: "player.laneCrossSeconds", label: "横穿桥面所需秒数", type: "number", min: 0.12, max: 2, step: 0.02 },
      {
        path: "player.shootUsesCommandLane",
        label: "射击始终对准指令车道（推荐开启）",
        type: "checkbox",
        hint: "关闭后：射击随跑动插值车道变化（更难操控）。",
      },
      { path: "player.formationSpread", label: "多士兵横向排开间距", type: "number", min: 8, max: 60, step: 1 },
      { path: "player.drawZ", label: "玩家站位深度 z（0~1）", type: "number", min: 0.85, max: 0.999, step: 0.001 },
      { path: "combat.startingBaseDamagePerSecond", label: "初始每名士兵每秒基础伤害", type: "number", min: 1, max: 100, step: 1 },
      { path: "combat.hitsPerSecondRifle", label: "步枪每秒命中次数", type: "number", min: 1, max: 20, step: 0.25 },
      { path: "combat.hitsPerSecondRapid", label: "急速步枪每秒命中", type: "number", min: 1, max: 25, step: 0.25 },
      { path: "combat.hitsPerSecondRocket", label: "火箭炮每秒命中", type: "number", min: 1, max: 15, step: 0.25 },
      { path: "combat.rapidDamageMultiplier", label: "急速伤害倍率", type: "number", min: 1, max: 3, step: 0.05 },
      { path: "combat.rocketFlatDamageBonus", label: "火箭炮额外秒伤", type: "number", min: 0, max: 80, step: 1 },
      { path: "combat.damageVariance", label: "单发伤害浮动比例（0~0.5）", type: "number", min: 0, max: 0.5, step: 0.01 },
    ],
  },
  {
    id: "enemies-pickups",
    title: "敌人与拾取物",
    fields: [
      { path: "enemies.small.hp", label: "小兵生命", type: "number", min: 1, max: 500, step: 1 },
      { path: "enemies.small.dps", label: "小兵每秒对玩家伤害", type: "number", min: 0.1, max: 20, step: 0.1 },
      { path: "enemies.small.speed", label: "小兵前进速度", type: "number", min: 0.01, max: 0.2, step: 0.001 },
      { path: "enemies.miniBoss.hp", label: "小Boss 生命", type: "number", min: 50, max: 5000, step: 10 },
      { path: "enemies.miniBoss.dps", label: "小Boss 秒伤", type: "number", min: 0.5, max: 30, step: 0.5 },
      { path: "enemies.miniBoss.speed", label: "小Boss 速度", type: "number", min: 0.01, max: 0.15, step: 0.001 },
      { path: "enemies.bigBoss.hp", label: "大Boss 生命", type: "number", min: 200, max: 20000, step: 50 },
      { path: "enemies.bigBoss.dps", label: "大Boss 秒伤", type: "number", min: 1, max: 40, step: 0.5 },
      { path: "enemies.bigBoss.speed", label: "大Boss 速度", type: "number", min: 0.01, max: 0.12, step: 0.001 },
      { path: "enemies.small.tint", label: "小兵主体色", type: "text" },
      { path: "enemies.miniBoss.tint", label: "小Boss 主体色", type: "text" },
      { path: "enemies.bigBoss.tint", label: "大Boss 主体色", type: "text" },
      { path: "enemies.speedJitter.min", label: "敌人速度随机下限倍率", type: "number", min: 0.5, max: 1, step: 0.01 },
      { path: "enemies.speedJitter.max", label: "敌人速度随机上限倍率", type: "number", min: 1, max: 1.5, step: 0.01 },
      { path: "pickups.bonus.hp", label: "增益箱生命", type: "number", min: 1, max: 200, step: 1 },
      { path: "pickups.bonus.speed", label: "增益箱移动速度", type: "number", min: 0.02, max: 0.15, step: 0.001 },
      { path: "pickups.debuff.hp", label: "减益箱生命", type: "number", min: 1, max: 200, step: 1 },
      { path: "pickups.debuff.speed", label: "减益箱移动速度", type: "number", min: 0.02, max: 0.15, step: 0.001 },
      { path: "pickups.speedJitter.min", label: "箱子速度抖动下限", type: "number", min: 0.5, max: 1, step: 0.01 },
      { path: "pickups.speedJitter.max", label: "箱子速度抖动上限", type: "number", min: 1, max: 1.5, step: 0.01 },
      { path: "pickups.unbrokenBonusHpLoss", label: "增益箱未击破撞到扣血", type: "number", min: 0, max: 10, step: 0.5 },
      { path: "pickups.unbrokenDebuffExtraHpLoss", label: "减益箱未击破撞到额外扣血", type: "number", min: 0, max: 10, step: 0.5 },
    ],
  },
  {
    id: "ui-assets-ballistics-audio",
    title: "界面文案 · 素材路径 · 弹道 · 音效",
    fields: [
      { path: "uiLabels.rifle", label: "步枪显示名", type: "text" },
      { path: "uiLabels.rapid", label: "急速步枪显示名", type: "text" },
      { path: "uiLabels.rocket", label: "火箭炮显示名", type: "text" },
      { path: "assets.soldier", label: "士兵贴图 URL（空=程序绘制）", type: "text" },
      { path: "assets.enemySmall", label: "小兵贴图", type: "text" },
      { path: "assets.enemyMiniBoss", label: "小Boss 贴图", type: "text" },
      { path: "assets.enemyBigBoss", label: "大Boss 贴图", type: "text" },
      { path: "assets.weaponRifle", label: "步枪武器贴图", type: "text" },
      { path: "assets.weaponRapid", label: "急速武器贴图", type: "text" },
      { path: "assets.weaponRocket", label: "火箭炮贴图", type: "text" },
      { path: "assets.bullet", label: "子弹精灵（空=几何拖尾）", type: "text" },
      { path: "ballistics.rifle.color", label: "步枪弹道色", type: "text" },
      { path: "ballistics.rifle.thick", label: "步枪线宽", type: "number", min: 1, max: 12, step: 0.5 },
      { path: "ballistics.rifle.trailLength", label: "步枪拖尾段数", type: "number", min: 4, max: 40, step: 1 },
      { path: "ballistics.rifle.trailFade", label: "步枪拖尾衰减", type: "number", min: 0.2, max: 0.95, step: 0.05 },
      { path: "ballistics.rapid.color", label: "急速弹道色", type: "text" },
      { path: "ballistics.rapid.thick", label: "急速线宽", type: "number", min: 1, max: 12, step: 0.5 },
      { path: "ballistics.rapid.trailLength", label: "急速拖尾段数", type: "number", min: 4, max: 40, step: 1 },
      { path: "ballistics.rapid.trailFade", label: "急速拖尾衰减", type: "number", min: 0.2, max: 0.95, step: 0.05 },
      { path: "ballistics.rocket.color", label: "火箭弹道色", type: "text" },
      { path: "ballistics.rocket.thick", label: "火箭线宽", type: "number", min: 2, max: 16, step: 0.5 },
      { path: "ballistics.rocket.trailLength", label: "火箭拖尾段数", type: "number", min: 4, max: 50, step: 1 },
      { path: "ballistics.rocket.trailFade", label: "火箭拖尾衰减", type: "number", min: 0.2, max: 0.95, step: 0.05 },
      { path: "ballistics.bulletLifeSeconds", label: "弹道显示时长（秒）", type: "number", min: 0.04, max: 0.35, step: 0.01 },
      { path: "audio.enabled", label: "启用音效", type: "checkbox" },
      { path: "audio.masterGain", label: "总音量（0~1）", type: "number", min: 0, max: 1, step: 0.05 },
      { path: "audio.shootGain.rifle", label: "步枪射击相对音量", type: "number", min: 0, max: 2, step: 0.05 },
      { path: "audio.shootGain.rapid", label: "急速射击相对音量", type: "number", min: 0, max: 2, step: 0.05 },
      { path: "audio.shootGain.rocket", label: "火箭射击相对音量", type: "number", min: 0, max: 2, step: 0.05 },
      { path: "audio.marchGain", label: "行军脚步相对音量", type: "number", min: 0, max: 2, step: 0.05 },
      { path: "audio.marchSpeedScale", label: "脚步节奏倍率", type: "number", min: 0.3, max: 3, step: 0.05 },
    ],
  },
  {
    id: "json-advanced",
    title: "增益 / 减益表（JSON）",
    hint: "结构与 game-config.js 中 bonusTable / debuffTable 一致。保存前会校验 JSON。",
    isJsonOnly: true,
  },
  {
    id: "preview",
    title: "透视预览",
    hint: "根据当前表单数值绘制简化桥面透视（不等同游戏内全部特效）。",
    isPreview: true,
  },
];

let workingConfig = null;
let bonusJsonEl = null;
let debuffJsonEl = null;

function loadMergedConfig() {
  const fileBase = window.GAME_CONFIG ? clone(window.GAME_CONFIG) : {};
  let merged = fileBase;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) merged = deepMerge(fileBase, JSON.parse(raw));
  } catch (e) {
    console.warn(e);
  }
  return merged;
}

function fillArrayPath(cfg, dottedPath, value) {
  const match = dottedPath.match(/^(.+)\.(\d+)$/);
  if (!match) {
    setPath(cfg, dottedPath, value);
    return;
  }
  const base = match[1];
  const idx = Number(match[2]);
  const arr = getPath(cfg, base);
  if (!Array.isArray(arr)) return;
  const next = arr.slice();
  next[idx] = value;
  setPath(cfg, base, next);
}

function readFieldValue(field, el) {
  if (field.type === "checkbox") return !!el.checked;
  if (field.type === "number") {
    const v = parseFloat(el.value);
    return Number.isFinite(v) ? v : 0;
  }
  return el.value;
}

function writeFieldValue(field, el, cfg) {
  const pathKey = field.path;
  if (field.type === "checkbox") {
    el.checked = !!getPath(cfg, pathKey);
    return;
  }
  const v = getPath(cfg, pathKey);
  if (field.type === "number") el.value = v != null && v !== "" ? String(v) : "";
  else el.value = v != null ? String(v) : "";
}

function collectConfigFromDom() {
  const cfg = clone(workingConfig);
  for (const sec of SECTIONS) {
    if (!sec.fields) continue;
    for (const field of sec.fields) {
      const id = fieldId(field.path);
      const el = document.getElementById(id);
      if (!el) continue;
      const val = readFieldValue(field, el);
      if (field.path.includes(".") && /\.\d+$/.test(field.path)) fillArrayPath(cfg, field.path, val);
      else setPath(cfg, field.path, val);
    }
  }
  if (bonusJsonEl && debuffJsonEl) {
    cfg.bonusTable = JSON.parse(bonusJsonEl.value);
    cfg.debuffTable = JSON.parse(debuffJsonEl.value);
  }
  return cfg;
}

function fieldId(path) {
  return `f-${path.replace(/\./g, "_")}`;
}

function buildForms() {
  const main = document.getElementById("panels");
  main.innerHTML = "";

  for (const sec of SECTIONS) {
    const panel = document.createElement("section");
    panel.className = "panel";
    panel.dataset.panel = sec.id;
    panel.id = `panel-${sec.id}`;

    const h2 = document.createElement("h2");
    h2.textContent = sec.title;
    panel.appendChild(h2);

    if (sec.hint) {
      const p = document.createElement("p");
      p.className = "hint";
      p.style.marginTop = "-6px";
      p.style.marginBottom = "14px";
      p.style.color = "#8b98a8";
      p.style.fontSize = "0.82rem";
      p.textContent = sec.hint;
      panel.appendChild(p);
    }

    if (sec.isJsonOnly) {
      const wrapB = document.createElement("div");
      wrapB.className = "json-block";
      wrapB.innerHTML = `<label for="bonusTableJson"><strong>bonusTable</strong>（soldiers / weapons）</label>`;
      bonusJsonEl = document.createElement("textarea");
      bonusJsonEl.id = "bonusTableJson";
      bonusJsonEl.className = "json";
      bonusJsonEl.value = JSON.stringify(workingConfig.bonusTable || { soldiers: [], weapons: [] }, null, 2);
      wrapB.appendChild(bonusJsonEl);

      const wrapD = document.createElement("div");
      wrapD.className = "json-block";
      wrapD.innerHTML = `<label for="debuffTableJson"><strong>debuffTable</strong>（entries）</label>`;
      debuffJsonEl = document.createElement("textarea");
      debuffJsonEl.id = "debuffTableJson";
      debuffJsonEl.className = "json";
      debuffJsonEl.value = JSON.stringify(workingConfig.debuffTable || { entries: [] }, null, 2);
      wrapD.appendChild(debuffJsonEl);

      panel.appendChild(wrapB);
      panel.appendChild(wrapD);
      main.appendChild(panel);
      continue;
    }

    if (sec.isPreview) {
      const wrap = document.createElement("div");
      wrap.className = "preview-wrap";
      const canvas = document.createElement("canvas");
      canvas.id = "adminPreviewCanvas";
      canvas.width = 640;
      canvas.height = 360;
      wrap.appendChild(canvas);
      const cap = document.createElement("div");
      cap.className = "preview-caption";
      cap.textContent = "修改「画布与路面透视」分组后，切换到本页点击「刷新预览」。";
      wrap.appendChild(cap);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn primary";
      btn.style.marginTop = "10px";
      btn.textContent = "刷新预览";
      btn.addEventListener("click", () => {
        try {
          workingConfig = collectConfigFromDom();
          renderRoadPreview(workingConfig);
        } catch (err) {
          alert(`预览失败：${err.message || err}`);
        }
      });
      panel.appendChild(btn);
      panel.appendChild(wrap);
      main.appendChild(panel);
      continue;
    }

    const grid = document.createElement("div");
    grid.className = "field-grid";

    for (const field of sec.fields) {
      const wrap = document.createElement("div");
      wrap.className = "field";

      const label = document.createElement("label");
      label.htmlFor = fieldId(field.path);
      label.textContent = field.label;
      wrap.appendChild(label);

      let input;
      if (field.type === "checkbox") {
        const row = document.createElement("div");
        row.className = "field-row-inline";
        input = document.createElement("input");
        input.type = "checkbox";
        input.id = fieldId(field.path);
        writeFieldValue(field, input, workingConfig);
        row.appendChild(input);
        wrap.appendChild(row);
      } else {
        input = document.createElement("input");
        input.id = fieldId(field.path);
        input.type = field.type === "number" ? "number" : "text";
        if (field.min != null) input.min = field.min;
        if (field.max != null) input.max = field.max;
        if (field.step != null) input.step = field.step;
        writeFieldValue(field, input, workingConfig);
        wrap.appendChild(input);
      }

      if (field.hint) {
        const hint = document.createElement("div");
        hint.className = "hint";
        hint.textContent = field.hint;
        wrap.appendChild(hint);
      }

      grid.appendChild(wrap);
    }

    panel.appendChild(grid);
    main.appendChild(panel);
  }
}

function renderRoadPreview(cfg) {
  const canvas = document.getElementById("adminPreviewCanvas");
  if (!canvas) return;
  const c = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const r = cfg.road || {};
  const sky = cfg.theme || {};
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, sky.skyTop || "#5c7a9e");
  g.addColorStop(0.5, sky.skyMid || "#2a3d52");
  g.addColorStop(1, sky.skyBottom || "#151820");
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);

  const farY = r.farY ?? 300;
  const nearY = r.nearY ?? 668;
  const scaleX = w / (cfg.canvas?.width || 720);
  const sx = (x) => x * scaleX;

  const laneXAt = (lane, z) => {
    const fx = r.laneFarX?.[lane] ?? 300;
    const nx = r.laneNearX?.[lane] ?? 400;
    return fx + (nx - fx) * z;
  };
  const laneYAt = (z) => farY + (nearY - farY) * z;

  const drawLane = (lane, active) => {
    const nearX = r.laneNearX?.[lane] ?? 360;
    const farX = r.laneFarX?.[lane] ?? 360;
    const nearW = r.nearWidth ?? 140;
    const farW = r.farWidth ?? 70;
    c.beginPath();
    c.moveTo(sx(farX - farW / 2), farY);
    c.lineTo(sx(farX + farW / 2), farY);
    c.lineTo(sx(nearX + nearW / 2), nearY);
    c.lineTo(sx(nearX - nearW / 2), nearY);
    c.closePath();
    const lg = c.createLinearGradient(sx(nearX), nearY, sx(farX), farY);
    lg.addColorStop(0, active ? sky.laneActive || "#5d6b7d" : sky.laneDim || "#4a5568");
    lg.addColorStop(1, "#3f4958");
    c.fillStyle = lg;
    c.fill();
    c.strokeStyle = sky.laneEdge || "#c8d0da";
    c.lineWidth = 2;
    c.stroke();
  };

  drawLane(0, true);
  drawLane(1, false);

  const steps = r.gridSteps ?? 14;
  for (let i = 0; i <= steps; i += 1) {
    const z = i / steps;
    const y = laneYAt(z);
    const left = sx(laneXAt(0, z) + (r.nearWidth || 140) * 0.18 * z);
    const right = sx(laneXAt(1, z) - (r.nearWidth || 140) * 0.18 * z);
    c.strokeStyle = `rgba(220,230,240,${0.12 + z * 0.2})`;
    c.lineWidth = 1 + z * 2;
    c.beginPath();
    c.moveTo(left, y);
    c.lineTo(right, y);
    c.stroke();
  }

  c.fillStyle = "#9ecf7a";
  c.font = "bold 14px sans-serif";
  c.fillText("远景敌人示意（更近、更大）", sx(laneXAt(0, 0.15)), laneYAt(0.15));
  c.fillStyle = "#ffffff";
  c.fillText("桥面透视预览（缩放随浏览器宽度）", 12, 22);
}

function showPanel(id) {
  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.dataset.panel === id));
  document.querySelectorAll(".nav button").forEach((b) => b.classList.toggle("active", b.dataset.go === id));
}

function setStatus(msg, ok = true) {
  const bar = document.getElementById("statusBar");
  bar.innerHTML = ok ? `<strong>✓</strong> ${msg}` : msg;
}

function saveToStorage() {
  try {
    const cfg = collectConfigFromDom();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    workingConfig = cfg;
    setStatus("已写入浏览器本地存储。打开或刷新《游戏》页面即可生效。", true);
  } catch (e) {
    alert(`保存失败：${e.message || e}`);
    setStatus(String(e.message || e), false);
  }
}

function clearStorage() {
  localStorage.removeItem(STORAGE_KEY);
  workingConfig = window.GAME_CONFIG ? clone(window.GAME_CONFIG) : {};
  buildForms();
  setStatus("已清除本地覆盖，当前显示 game-config.js 文件默认值。", true);
}

function exportJson() {
  try {
    const cfg = collectConfigFromDom();
    const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "soldier001-config-export.json";
    a.click();
    URL.revokeObjectURL(a.href);
    setStatus("已导出 JSON 文件。", true);
  } catch (e) {
    alert(`导出失败：${e.message || e}`);
  }
}

function openGame() {
  window.open("index.html", "_blank");
}

function init() {
  workingConfig = loadMergedConfig();
  buildForms();

  const nav = document.getElementById("nav");
  nav.innerHTML = "";
  for (const sec of SECTIONS) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.go = sec.id;
    b.textContent = sec.title;
    b.addEventListener("click", () => showPanel(sec.id));
    nav.appendChild(b);
  }

  document.getElementById("btnSave").addEventListener("click", saveToStorage);
  document.getElementById("btnClear").addEventListener("click", clearStorage);
  document.getElementById("btnExport").addEventListener("click", exportJson);
  document.getElementById("btnPlay").addEventListener("click", openGame);

  showPanel(SECTIONS[0].id);
  setStatus("已从 game-config.js 与本地存储合并加载。修改后请点击「保存到本机」。", true);
}

init();
