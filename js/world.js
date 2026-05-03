import * as THREE from "three";

/** 车道 0 = 画面左侧（与左路按钮一致）；玩家/敌人/桥面共用此映射 */
export function laneBlendToX(playerLane, sep) {
  return THREE.MathUtils.lerp(sep * 0.5, -sep * 0.5, playerLane);
}

export function laneIndexToX(laneIndex, sep) {
  return laneIndex === 0 ? sep * 0.5 : -sep * 0.5;
}

/** 游戏 z：0=远端 → 1=近端；世界 Z 越大离镜头越远（相机在 Z 负侧朝 +Z 看） */
export function gameZToWorldZ(z01, farZ, nearZ) {
  return THREE.MathUtils.lerp(farZ, nearZ, z01);
}

export function threeOpts(cfg) {
  const t = cfg.three || {};
  return {
    laneSep: t.laneSeparation ?? 3.5,
    bridgeFarZ: t.bridgeFarZ ?? 26,
    bridgeNearZ: t.bridgeNearZ ?? 3.6,
    groundY: t.groundY ?? 0,
    unitScale: t.unitScale ?? 1,
  };
}
