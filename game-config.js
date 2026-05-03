/**
 * 《士兵001号》游戏数值与素材配置
 * ===================================
 * 修改后保存文件，刷新浏览器即可生效（无需编译）。
 * 也可用可视化后台 admin.html 调整数值（会写入浏览器本地存储并覆盖本文件默认值）。
 *
 * 素材说明：
 * - 任意图片路径留空字符串 "" 表示使用内置的立体简化绘制。
 * - 替换为你的 PNG/WebP 路径即可（建议放在 assets/ 目录），例如 "assets/my-soldier.png"。
 */

window.GAME_CONFIG = {
  /** 画布像素尺寸（逻辑分辨率）。高度较小可避免 PC 上一屏塞不下、需要拉长滚动。 */
  canvas: {
    width: 720,
    height: 780,
  },

  /**
   * 透视道路：数值越小越靠近屏幕上方的“地平线”。
   * farY / nearY 差值越小，马路在屏幕上越“短”，远景敌人越大、越好辨认。
   */
  road: {
    farY: 300,
    nearY: 668,
    laneNearX: [236, 484],
    laneFarX: [322, 398],
    nearWidth: 148,
    farWidth: 78,
    gridSteps: 14,
    /** 深度缩放：物体远处更小 z∈[0,1] */
    depthScaleMin: 0.45,
    depthScaleMul: 1.0,
  },

  /** 末世氛围配色（偏亮易辨认；Three.js 桥面会读取 lane / rail / ruin） */
  theme: {
    skyTop: "#8eb4dc",
    skyMid: "#5a7394",
    skyBottom: "#3d4d62",
    fogTop: "rgba(160,180,205,0.12)",
    fogBottom: "rgba(70,85,105,0.35)",
    railColor: "#6a7588",
    laneDim: "#7a8799",
    laneActive: "#98a9bd",
    laneEdge: "#dce4ee",
    ruinTint: "#5a6578",
  },

  levels: {
    /**
     * 关卡「节奏参考」时长（秒）：仅作配置说明与后台字段保留；
     * 敌人生成时间轴见 spawnTimeRange / bigBossSpawn 等，游戏不会因超时判负。
     */
    durationSeconds: 180,
    totalLevels: 5,
    /** 每过一关基础伤害增量 */
    damageBonusPerClear: 5,
    /** 第一关小兵数量基数，之后每关 × growth */
    smallEnemyBaseCount: 62,
    smallEnemyGrowthPerLevel: 1.3,
    /** 小 Boss：从第1关开始至少1个，每2关额外+1 */
    miniBossEveryTwoLevels: 1,
    spawnTimeRange: { enemyStart: 2, enemyEnd: 166 },
    miniBossWave: { baseTime: 65, spacing: 34, jitter: 6 },
    bigBossSpawn: { baseTime: 145, jitter: 4 },
    objectEventsBase: 22,
    objectEventsPerLevel: 2,
    objectSpawnRange: { start: 10, end: 158 },
    bonusSpawnChance: 0.58,
  },

  player: {
    maxHp: 5,
    /** 从左路到右路跑完全程所需秒数（越小跑得越快） */
    laneCrossSeconds: 0.42,
    /** 射击判定使用「指令目标路」，跑动仅影响站位；此处固定 true */
    shootUsesCommandLane: true,
    formationSpread: 22,
    drawZ: 0.985,
  },

  combat: {
    startingBaseDamagePerSecond: 5,
    hitsPerSecondRifle: 5,
    hitsPerSecondRapid: 6.25,
    hitsPerSecondRocket: 4,
    rapidDamageMultiplier: 1.25,
    rocketFlatDamageBonus: 15,
    damageVariance: 0.1,
  },

  /**
   * 敌人扩展字段：
   * - archetype：对应 js/actors/enemy-registry.js 里注册的骨架/动画（如 walker、heavy）。
   * - attack.mode："contact" 贴近持续伤害（默认）；未来可用 "ranged" + intervalSeconds / hitDamage 走远程结算（已在 simulation 留钩子）。
   */
  enemies: {
    small: {
      hp: 10,
      dps: 1,
      speed: 0.055,
      tint: "#9aa7b8",
      archetype: "walker",
      attack: { mode: "contact" },
    },
    miniBoss: {
      hp: 200,
      dps: 2,
      speed: 0.032,
      tint: "#ad6f4f",
      archetype: "heavy",
      attack: { mode: "contact" },
    },
    bigBoss: {
      hp: 1000,
      dps: 3,
      speed: 0.021,
      tint: "#6f4aa6",
      archetype: "walker",
      attack: { mode: "contact" },
    },
    speedJitter: { min: 0.92, max: 1.08 },
  },

  pickups: {
    bonus: { hp: 26, speed: 0.052 },
    debuff: { hp: 34, speed: 0.05 },
    speedJitter: { min: 0.9, max: 1.1 },
    /** 增益箱未击破撞到玩家时扣除血量（已取消撞掉士兵机制） */
    unbrokenBonusHpLoss: 1,
    /** 减益箱未击破撞到玩家时额外扣血（在减益效果之外） */
    unbrokenDebuffExtraHpLoss: 1,
  },

  bonusTable: {
    soldiers: [
      { kind: "soldier", value: 3, text: "士兵数量变为3" },
      { kind: "soldier", value: 5, text: "士兵数量变为5" },
      { kind: "soldier", value: 10, text: "士兵数量变为10" },
    ],
    weapons: [
      { kind: "weapon", value: "rapid", text: "武器变为急速步枪(射速+25%)" },
      { kind: "weapon", value: "rocket", text: "武器升级为火箭炮(+15伤害)" },
    ],
  },

  debuffTable: {
    entries: [
      { kind: "soldierDown", value: 2, text: "士兵数量 -2" },
      { kind: "soldierDown", value: 4, text: "士兵数量 -4" },
      { kind: "weaponDown", value: "rifle", text: "武器退化为步枪" },
    ],
  },

  uiLabels: {
    rifle: "步枪",
    rapid: "步枪-急速",
    rocket: "火箭炮",
  },

  /**
   * 可替换素材（URL 相对当前页面）。留空则程序绘制立体简化模型。
   * bullet/trail 若为空，使用内置弹道几何与拖尾粒子。
   */
  assets: {
    soldier: "",
    enemySmall: "",
    enemyMiniBoss: "",
    enemyBigBoss: "",
    weaponRifle: "",
    weaponRapid: "",
    weaponRocket: "",
    bullet: "",
    muzzleFlash: "",
  },

  /** 弹道视觉（程序生成，可调粗细与拖尾长度） */
  ballistics: {
    rifle: { color: "#9ee8ff", thick: 2, trailLength: 14, trailFade: 0.65 },
    rapid: { color: "#b8f7ff", thick: 2.2, trailLength: 18, trailFade: 0.55 },
    rocket: { color: "#ffb86b", thick: 5, trailLength: 26, trailFade: 0.45 },
    bulletLifeSeconds: 0.11,
  },

  /** Three.js 场景尺度（与 2D CONFIG.canvas 独立，仅影响 3D 世界坐标） */
  three: {
    laneSeparation: 3.5,
    bridgeFarZ: 26,
    bridgeNearZ: 3.6,
    groundY: 0,
    unitScale: 1,
  },

  audio: {
    enabled: true,
    masterGain: 0.35,
    /** 射击音量会按武器类型再乘一层 */
    shootGain: { rifle: 0.55, rapid: 0.42, rocket: 0.7 },
    /** 脚步整体音量，实际响度与屏幕上前进中的敌人数量相关 */
    marchGain: 0.22,
    marchSpeedScale: 1,
  },
};
