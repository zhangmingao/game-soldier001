import { GameThreeRenderer } from "./render-three.js";
import * as Sim from "./simulation.js";
import * as Audio from "./audio.js";

Sim.hooks.onFire = Audio.playShootSound;

const viewport = document.getElementById("viewport");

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

  showOverlay(title, desc, options = {}) {
    this.overlayTitle.textContent = title;
    this.overlayDesc.textContent = desc;
    this.nextLevelBtn.classList.toggle("hidden", !options.showNext);
    this.resumeBtn.classList.toggle("hidden", !!options.hideResume);
    this.overlay.classList.remove("hidden");
  },
  hideOverlay() {
    this.overlay.classList.add("hidden");
  },
};

const renderer = new GameThreeRenderer(viewport);
renderer.buildBridge(Sim.CONFIG);

function resizeRenderer() {
  const rect = viewport.getBoundingClientRect();
  const w = rect.width || Sim.CONFIG.canvas?.width || 720;
  const h = rect.height || Sim.CONFIG.canvas?.height || 520;
  renderer.resize(w, h);
}

window.addEventListener("resize", resizeRenderer);
resizeRenderer();

let lastTs = performance.now();
function loop(ts) {
  const dt = Math.min((ts - lastTs) / 1000, 0.05);
  lastTs = ts;

  Sim.tickSimulation(dt, ui, { updateMarchSound: Audio.updateMarchSound });
  renderer.sync(Sim.game, Sim.CONFIG, dt);
  renderer.render();
  Sim.updateUI(ui);
  requestAnimationFrame(loop);
}

function setCommandLane(next) {
  Sim.setCommandLane(next);
}

ui.leftLaneBtn.addEventListener("click", () => {
  Audio.unlockAudio();
  setCommandLane(0);
});
ui.rightLaneBtn.addEventListener("click", () => {
  Audio.unlockAudio();
  setCommandLane(1);
});

ui.pauseBtn.addEventListener("click", () => {
  Audio.unlockAudio();
  if (Sim.game.ended || !Sim.game.running) return;
  Sim.game.paused = !Sim.game.paused;
  if (Sim.game.paused) ui.showOverlay("游戏暂停", "你可以继续、重开本关或退出。");
  else ui.hideOverlay();
});

ui.restartBtn.addEventListener("click", () => {
  Audio.unlockAudio();
  Sim.startLevel(Sim.game.level, true, ui);
  renderer.buildBridge(Sim.CONFIG);
});
ui.quitBtn.addEventListener("click", () => Sim.resetGameToMenu(ui));

ui.resumeBtn.addEventListener("click", () => {
  Sim.game.paused = false;
  ui.hideOverlay();
});

ui.overlayRestartBtn.addEventListener("click", () => {
  Sim.game.running = true;
  Sim.startLevel(Sim.game.level, true, ui);
  renderer.buildBridge(Sim.CONFIG);
});

ui.overlayQuitBtn.addEventListener("click", () => Sim.resetGameToMenu(ui));

ui.nextLevelBtn.addEventListener("click", () => {
  const maxLv = Sim.CONFIG.levels?.totalLevels ?? 5;
  if (Sim.game.level >= maxLv) {
    Sim.startLevel(1, false, ui);
    Sim.game.running = true;
    renderer.buildBridge(Sim.CONFIG);
    return;
  }
  Sim.game.running = true;
  Sim.startLevel(Sim.game.level + 1, true, ui);
  renderer.buildBridge(Sim.CONFIG);
});

viewport.addEventListener("pointerdown", (e) => {
  Audio.unlockAudio();
  const rect = viewport.getBoundingClientRect();
  const x = e.clientX - rect.left;
  setCommandLane(x < rect.width / 2 ? 0 : 1);
});

window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") {
    Audio.unlockAudio();
    setCommandLane(0);
  }
  if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") {
    Audio.unlockAudio();
    setCommandLane(1);
  }
  if (e.key.toLowerCase() === "p") ui.pauseBtn.click();
});

Sim.startLevel(1, false, ui);
requestAnimationFrame(loop);
