import * as THREE from "three";
import { laneBlendToX, gameZToWorldZ, threeOpts } from "../world.js";

/**
 * 程序化骨骼式士兵：跑步摆腿、_idle 微晃、开火时上半身回坐 + 手臂后摆。
 * 后续可替换为 GLTF + AnimationMixer，保留同名 sync() 接口即可。
 */
export class SoldierRig {
  constructor(scene) {
    this.root = new THREE.Group();
    this.root.name = "player_squad";
    scene.add(this.root);

    this.units = [];
    this.walkPhase = 0;
    this.fireRelax = 0;
  }

  dispose() {
    this.root.parent?.remove(this.root);
    this.units = [];
  }

  _makeUnit(scale) {
    const g = new THREE.Group();
    const phys = (hex, r = 0.48, m = 0.1, coat = 0.22) =>
      new THREE.MeshPhysicalMaterial({
        color: hex,
        roughness: r,
        metalness: m,
        clearcoat: coat,
        clearcoatRoughness: 0.36,
        emissive: new THREE.Color(hex).multiplyScalar(0.04),
      });
    const matBody = phys(0x5c90d6);
    const matVest = phys(0x3d5c78, 0.55, 0.06, 0.2);
    const matSkin = phys(0xf2dcc4, 0.65, 0.02, 0.1);
    const matGun = phys(0x4a5566, 0.38, 0.48, 0.32);

    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.42 * scale, 0.22 * scale, 0.28 * scale, 2, 2, 2), matBody);
    pelvis.castShadow = true;
    pelvis.position.y = 0.95 * scale;
    g.add(pelvis);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48 * scale, 0.55 * scale, 0.32 * scale, 2, 3, 2), matVest);
    torso.castShadow = true;
    torso.position.y = 1.35 * scale;
    const torsoPivot = new THREE.Group();
    torsoPivot.position.y = 1.12 * scale;
    torsoPivot.add(torso);
    torso.position.y = 0.23 * scale;
    g.add(torsoPivot);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22 * scale, 18, 14), matSkin);
    head.castShadow = true;
    head.position.y = 1.72 * scale;
    g.add(head);

    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.65 * scale, 0.08 * scale, 0.12 * scale), matGun);
    gun.castShadow = true;
    gun.position.set(0.28 * scale, 1.38 * scale, -0.18 * scale);
    gun.rotation.x = -0.35;
    gun.rotation.z = -0.12;
    const gunPivot = new THREE.Group();
    gunPivot.position.set(0.15 * scale, 1.42 * scale, 0);
    gunPivot.add(gun);
    gun.position.x = 0.35 * scale;
    g.add(gunPivot);

    const mkLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.14 * scale, 0.95 * scale, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.09 * scale, 0.28 * scale, 6, 12), matBody);
      upper.castShadow = true;
      upper.position.y = -0.22 * scale;
      const knee = new THREE.Group();
      knee.position.y = -0.42 * scale;
      const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.07 * scale, 0.26 * scale, 6, 12), matBody);
      lower.castShadow = true;
      lower.position.y = -0.2 * scale;
      knee.add(lower);
      upper.add(knee);
      hip.add(upper);
      return { hip, upper, knee, lower };
    };

    const legL = mkLeg(-1);
    const legR = mkLeg(1);
    g.add(legL.hip, legR.hip);

    return {
      group: g,
      torsoPivot,
      gunPivot,
      legL,
      legR,
      scale,
    };
  }

  sync(game, CONFIG, dt, drawZ) {
    const opts = threeOpts(CONFIG);
    const x = laneBlendToX(game.playerLane, opts.laneSep);
    const z = gameZToWorldZ(drawZ, opts.bridgeFarZ, opts.bridgeNearZ);
    const baseScale = 0.95 * (opts.unitScale || 1);

    while (this.units.length < game.soldierCount) {
      const u = this._makeUnit(baseScale);
      this.root.add(u.group);
      this.units.push(u);
    }
    while (this.units.length > game.soldierCount) {
      const u = this.units.pop();
      this.root.remove(u.group);
    }

    const spread = (CONFIG.player?.formationSpread ?? 22) * 0.014;
    const half = (game.soldierCount - 1) / 2;

    const laneVel = Math.abs(game.commandLane - game.playerLane) > 0.02 ? 1 : 0;
    this.walkPhase += dt * (5 + laneVel * 7);

    const now = performance.now() * 0.001;
    if (game.lastShotVisualAt && now - game.lastShotVisualAt < 0.14) {
      this.fireRelax = 1;
    } else {
      this.fireRelax += (0 - this.fireRelax) * Math.min(1, dt * 12);
    }

    const swing = Math.sin(this.walkPhase);
    const swingO = Math.cos(this.walkPhase);

    for (let i = 0; i < this.units.length; i += 1) {
      const u = this.units[i];
      const ox = (i - half) * spread;
      const oz = (i - half) * spread * 0.35;
      u.group.position.set(x + ox, opts.groundY, z + oz);

      const runAmp = laneVel * 0.55 + (1 - laneVel) * 0.08;
      u.legL.upper.rotation.x = (swing * 0.65) * runAmp;
      u.legR.upper.rotation.x = (-swing * 0.65) * runAmp;
      u.legL.knee.rotation.x = Math.max(0, -swingO * 0.35) * runAmp;
      u.legR.knee.rotation.x = Math.max(0, swingO * 0.35) * runAmp;

      u.group.position.y = opts.groundY + Math.abs(swing) * 0.04 * runAmp * baseScale;

      const idle = (1 - laneVel) * Math.sin(now * 2.2 + i) * 0.02;
      u.torsoPivot.rotation.x = idle + this.fireRelax * -0.14;
      u.torsoPivot.rotation.z = swing * 0.04 * runAmp;
      u.gunPivot.rotation.x = -0.35 - this.fireRelax * 0.25;
      u.gunPivot.rotation.z = -0.12 + this.fireRelax * 0.18;

      const tgtYaw = Math.sin(now * 1.5 + i * 0.7) * 0.04;
      u.group.rotation.y += (tgtYaw - u.group.rotation.y) * Math.min(1, dt * 6);
    }

    this.root.visible = game.running !== false;
  }
}
