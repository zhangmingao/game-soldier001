import * as THREE from "three";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";
import { SoldierRig } from "./actors/soldier-rig.js";
import { createEnemyVisual } from "./actors/enemy-registry.js";
import { laneBlendToX, laneIndexToX, gameZToWorldZ, threeOpts } from "./world.js";

function hexToNum(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim());
  if (!m) return 0xaaccff;
  return parseInt(m[1], 16);
}

export class GameThreeRenderer {
  constructor(containerEl) {
    this.container = containerEl;
    this.scene = new THREE.Scene();
    /* 整体偏亮：天光色背景 + 低密度雾，避免画面发灰发黑 */
    const sky = 0x87a8cc;
    const fogC = 0xa8bdd9;
    this.scene.background = new THREE.Color(sky);
    this.scene.fog = new THREE.FogExp2(fogC, 0.012);

    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 160);
    this.camera.position.set(0, 7.2, -11);
    this.camera.lookAt(0, 1.4, 12);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.domElement.style.position = "absolute";
    this.labelRenderer.domElement.style.top = "0";
    this.labelRenderer.domElement.style.left = "0";
    this.labelRenderer.domElement.style.pointerEvents = "none";
    this.container.appendChild(this.labelRenderer.domElement);

    this.hemi = new THREE.HemisphereLight(0xe8f0ff, 0xc5ccd8, 0.92);
    this.scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.48);
    this.scene.add(this.ambient);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.38);
    this.sun.position.set(12, 22, -6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 0.5;
    this.sun.shadow.camera.far = 90;
    this.sun.shadow.camera.left = -22;
    this.sun.shadow.camera.right = 22;
    this.sun.shadow.camera.top = 28;
    this.sun.shadow.camera.bottom = -12;
    this.scene.add(this.sun);

    this.bridgeGroup = new THREE.Group();
    this.scene.add(this.bridgeGroup);

    this.soldierRig = new SoldierRig(this.scene);
    this.enemyMap = new Map();
    this.bulletMeshes = [];
    this.particleLabels = [];
    this._scratchV = new THREE.Vector3();
  }

  resize(width, height) {
    const w = width || this.container.clientWidth;
    const h = height || this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.labelRenderer.setSize(w, h);
  }

  buildBridge(CONFIG) {
    while (this.bridgeGroup.children.length) {
      const o = this.bridgeGroup.children.pop();
      o.traverse((c) => {
        if (c.geometry) c.geometry.dispose();
        if (c.material) {
          if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
          else c.material.dispose();
        }
      });
    }

    const theme = CONFIG.theme || {};
    const laneDim = hexToNum(theme.laneDim || "#4a5568");
    const laneHi = hexToNum(theme.laneActive || "#5d6b7d");
    const rail = hexToNum(theme.railColor || "#3a4555");

    const opts = threeOpts(CONFIG);
    const len = opts.bridgeFarZ - opts.bridgeNearZ + 6;
    const halfW = opts.laneSep * 0.52;

    const mkLane = (xOff, bright) => {
      const g = new THREE.BoxGeometry(halfW * 2, 0.35, len);
      const mat = new THREE.MeshPhysicalMaterial({
        color: bright ? laneHi : laneDim,
        roughness: 0.48,
        metalness: 0.05,
        clearcoat: 0.22,
        clearcoatRoughness: 0.38,
        envMapIntensity: 1,
      });
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.position.set(xOff, opts.groundY - 0.1, (opts.bridgeFarZ + opts.bridgeNearZ) * 0.5);
      this.bridgeGroup.add(mesh);

      const stripeMat = new THREE.MeshPhysicalMaterial({
        color: rail,
        roughness: 0.42,
        metalness: 0.28,
        clearcoat: 0.28,
      });
      const railGeo = new THREE.BoxGeometry(0.14, 0.55, len * 0.98);
      const railMesh = new THREE.Mesh(railGeo, stripeMat);
      railMesh.position.set(xOff + halfW * 1.05 * Math.sign(xOff || 1), opts.groundY + 0.15, mesh.position.z);
      railMesh.castShadow = true;
      this.bridgeGroup.add(railMesh);
    };

    mkLane(-opts.laneSep * 0.5, false);
    mkLane(opts.laneSep * 0.5, true);

    const medGeo = new THREE.BoxGeometry(opts.laneSep * 0.22, 0.42, len * 0.96);
    const medMat = new THREE.MeshPhysicalMaterial({
      color: 0x6a6578,
      roughness: 0.62,
      metalness: 0.1,
      clearcoat: 0.15,
    });
    const med = new THREE.Mesh(medGeo, medMat);
    med.position.set(0, opts.groundY + 0.05, (opts.bridgeFarZ + opts.bridgeNearZ) * 0.5);
    med.receiveShadow = true;
    med.castShadow = true;
    this.bridgeGroup.add(med);

    const ruinMat = new THREE.MeshPhysicalMaterial({
      color: hexToNum(theme.ruinTint || "#2d333c"),
      roughness: 0.92,
      metalness: 0.05,
    });
    for (let i = 0; i < 24; i += 1) {
      const h = 2 + Math.random() * 5;
      const bx = new THREE.Mesh(new THREE.BoxGeometry(0.8 + Math.random(), h, 0.8 + Math.random()), ruinMat);
      bx.position.set(-14 + Math.random() * 28, h * 0.5, opts.bridgeFarZ + 4 + Math.random() * 10);
      bx.castShadow = true;
      this.bridgeGroup.add(bx);
    }
  }

  worldFromLaneZ(laneIndex, z01, CONFIG) {
    const opts = threeOpts(CONFIG);
    const x = laneIndexToX(laneIndex, opts.laneSep);
    const z = gameZToWorldZ(z01, opts.bridgeFarZ, opts.bridgeNearZ);
    return this._scratchV.set(x, opts.groundY, z);
  }

  sync(game, CONFIG, dt) {
    const opts = threeOpts(CONFIG);

    this.soldierRig.sync(game, CONFIG, dt, CONFIG.player?.drawZ ?? 0.985);

    const aliveIds = new Set(game.entities.map((e) => e.id));
    for (const [id, rec] of this.enemyMap) {
      if (!aliveIds.has(id)) {
        rec.label.parent?.remove(rec.label);
        this.scene.remove(rec.rig.root);
        rec.rig.root.traverse((c) => {
          if (c.geometry) c.geometry.dispose();
          if (c.material) {
            if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
            else c.material.dispose();
          }
        });
        this.enemyMap.delete(id);
      }
    }

    for (const e of game.entities) {
      let rec = this.enemyMap.get(e.id);
      if (!rec) {
        const rig = createEnemyVisual(e, CONFIG);
        this.scene.add(rig.root);
        const div = document.createElement("div");
        div.className = "entity-label";
        div.style.background = "rgba(0,0,0,0.55)";
        div.style.color = "#fff";
        div.style.padding = "2px 6px";
        div.style.borderRadius = "6px";
        div.style.fontSize = "11px";
        div.style.fontWeight = "700";
        const label = new CSS2DObject(div);
        label.position.set(0, 2.1, 0);
        rig.root.add(label);
        rec = { rig, label, div };
        this.enemyMap.set(e.id, rec);
      }
      rec.rig.syncPose(e, CONFIG);
      rec.rig.tick(e, dt, CONFIG);
      rec.div.textContent = `${Math.ceil(e.hp)}`;
    }

    while (this.bulletMeshes.length < game.bullets.length) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xa8edff, transparent: true, opacity: 0.92 });
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.38, 10, 2), mat);
      mesh.castShadow = false;
      this.scene.add(mesh);
      this.bulletMeshes.push(mesh);
    }
    while (this.bulletMeshes.length > game.bullets.length) {
      const m = this.bulletMeshes.pop();
      this.scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }

    for (let i = 0; i < game.bullets.length; i += 1) {
      const b = game.bullets[i];
      const mesh = this.bulletMeshes[i];
      const wf = this.worldFromLaneZ(b.laneFrom, b.zFrom, CONFIG);
      const wt = this.worldFromLaneZ(b.laneTo, b.zTo, CONFIG);
      const mid = wf.clone().lerp(wt, 0.5);
      mid.y += 1.15 * opts.unitScale;
      mesh.position.copy(mid);
      mesh.lookAt(wt.x, wt.y + 1.15 * opts.unitScale, wt.z);
      mesh.rotateX(Math.PI / 2);
      const col = hexToNum(b.color);
      mesh.material.color.setHex(col);
      mesh.material.opacity = clamp(b.life / b.maxLife, 0, 1) * 0.95;
      const wm = b.weaponMode || "rifle";
      mesh.scale.setScalar(wm === "rocket" ? 1.8 : wm === "rapid" ? 1.05 : 1);
    }

    while (this.particleLabels.length < game.particles.length) {
      const div = document.createElement("div");
      div.style.color = "#fff";
      div.style.fontWeight = "800";
      div.style.fontSize = "13px";
      div.style.textShadow = "0 1px 4px #000";
      const lab = new CSS2DObject(div);
      this.scene.add(lab);
      this.particleLabels.push({ lab, div });
    }
    while (this.particleLabels.length > game.particles.length) {
      const o = this.particleLabels.pop();
      this.scene.remove(o.lab);
    }

    const px = laneBlendToX(game.playerLane, opts.laneSep);
    const pz = gameZToWorldZ(CONFIG.player?.drawZ ?? 0.985, opts.bridgeFarZ, opts.bridgeNearZ);

    for (let i = 0; i < game.particles.length; i += 1) {
      const p = game.particles[i];
      const pl = this.particleLabels[i];
      pl.div.textContent = p.text;
      pl.div.style.color = p.color || "#fff";
      pl.div.style.opacity = String(clamp(p.life / 1.25, 0, 1));
      let wx = px;
      let wy = opts.groundY + 2.4;
      let wz = pz;
      if (p.entityId) {
        const rec = this.enemyMap.get(p.entityId);
        if (rec) {
          rec.rig.root.getWorldPosition(this._scratchV);
          wx = this._scratchV.x;
          wy = this._scratchV.y + 2.6;
          wz = this._scratchV.z;
        }
      }
      pl.lab.position.set(wx, wy + (1.25 - p.life) * 0.8, wz);
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
  }

  dispose() {
    this.soldierRig.dispose();
    this.renderer.dispose();
    this.container.innerHTML = "";
  }
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
