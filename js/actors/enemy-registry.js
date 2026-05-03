import * as THREE from "three";
import { laneIndexToX, gameZToWorldZ, threeOpts } from "../world.js";

/**
 * 敌人「原型 archetype」注册表：每种原型可有不同的网格骨架与 tick 动画。
 * 新增敌种时：在 game-config.js 里写 archetype + attack；在此注册 create/tick。
 */

function tintToColor(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim());
  if (!m) return new THREE.Color(0x8899aa);
  return new THREE.Color(`#${m[1]}`);
}

function matBody(tint, darkMul = 1) {
  const c = darkMul < 1 ? tint.clone().multiplyScalar(darkMul) : tint;
  return new THREE.MeshPhysicalMaterial({
    color: c,
    roughness: 0.48,
    metalness: 0.18,
    clearcoat: 0.22,
    clearcoatRoughness: 0.35,
    emissive: c.clone().multiplyScalar(0.11),
  });
}

function makeWalkerRig(scale, tintHex, amp) {
  const root = new THREE.Group();
  const tint = tintToColor(tintHex);
  const mat = matBody(tint, 1);
  const dark = matBody(tint, 0.48);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.55 * scale, 0.85 * scale, 0.38 * scale, 2, 3, 2), mat);
  body.position.y = 1.05 * scale;
  body.castShadow = true;
  root.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26 * scale, 20, 16), dark);
  head.position.y = 1.62 * scale;
  head.castShadow = true;
  root.add(head);

  const mkArm = (sx) => {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.32 * scale, 1.35 * scale, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.08 * scale, 0.28 * scale, 6, 12), dark);
    upper.castShadow = true;
    upper.position.y = -0.15 * scale;
    arm.add(upper);
    return { arm, upper };
  };
  const armL = mkArm(-1);
  const armR = mkArm(1);
  root.add(armL.arm, armR.arm);

  const mkLeg = (sx) => {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.15 * scale, 0.72 * scale, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.11 * scale, 0.32 * scale, 6, 12), mat);
    upper.castShadow = true;
    upper.position.y = -0.18 * scale;
    const knee = new THREE.Group();
    knee.position.y = -0.42 * scale;
    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.09 * scale, 0.28 * scale, 6, 12), dark);
    lower.castShadow = true;
    lower.position.y = -0.18 * scale;
    knee.add(lower);
    upper.add(knee);
    hip.add(upper);
    return { hip, upper, knee };
  };
  const legL = mkLeg(-1);
  const legR = mkLeg(1);
  root.add(legL.hip, legR.hip);

  let march = 0;
  const tick = (entity, dt, CONFIG) => {
    const speed = entity.speed || 0.05;
    march += dt * (6 + speed * 42) * amp;
    const s = Math.sin(march);
    const c = Math.cos(march);
    legL.upper.rotation.x = s * 0.55;
    legR.upper.rotation.x = -s * 0.55;
    legL.knee.rotation.x = Math.max(0, -c * 0.38);
    legR.knee.rotation.x = Math.max(0, c * 0.38);
    armL.upper.rotation.x = -s * 0.35;
    armR.upper.rotation.x = s * 0.35;
    armR.upper.rotation.z = -0.4;
    const gy = threeOpts(CONFIG).groundY;
    root.position.y = gy + Math.abs(s) * 0.06 * scale;
    body.rotation.z = s * 0.06 * amp;
    head.rotation.y = Math.sin(march * 0.5) * 0.08;
  };

  const syncPose = (entity, CONFIG) => {
    const opts = threeOpts(CONFIG);
    const x = laneIndexToX(entity.lane, opts.laneSep);
    const z = gameZToWorldZ(entity.z, opts.bridgeFarZ, opts.bridgeNearZ);
    root.position.set(x, opts.groundY, z);
    root.rotation.y = 0;
  };

  return { root, tick, syncPose };
}

function makeHeavyRig(scale, tintHex) {
  const { root, tick: baseTick, syncPose } = makeWalkerRig(scale * 1.22, tintHex, 0.75);
  let extra = 0;
  const tick = (entity, dt, CONFIG) => {
    extra += dt * 2.2;
    baseTick(entity, dt, CONFIG);
    root.children[0].rotation.y = Math.sin(extra) * 0.04;
  };
  return { root, tick, syncPose };
}

const FACTORIES = {
  walker: (entity, CONFIG) => {
    const base = entity.type === "bigBoss" ? 1.35 : entity.type === "miniBoss" ? 1.15 : 1;
    const scale = base * 1.12;
    const tint = CONFIG.enemies?.[entity.type]?.tint ?? "#9aa7b8";
    return makeWalkerRig(scale, tint, entity.type === "bigBoss" ? 1.15 : 1);
  },
  heavy: (entity, CONFIG) => {
    const scale = (entity.type === "bigBoss" ? 1.45 : 1.2) * 1.1;
    const tint = CONFIG.enemies?.[entity.type]?.tint ?? "#ad6f4f";
    return makeHeavyRig(scale, tint);
  },
};

export function createEnemyVisual(entity, CONFIG) {
  const cfg = CONFIG.enemies?.[entity.type] || {};
  const arch = cfg.archetype || "walker";
  const factory = FACTORIES[arch] || FACTORIES.walker;
  const rig = factory(entity, CONFIG);
  rig.root.userData.entityId = entity.id;
  rig.root.userData.archetype = arch;
  return rig;
}

export function registerEnemyArchetype(name, factoryFn) {
  FACTORIES[name] = factoryFn;
}
