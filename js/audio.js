import { CONFIG, game, clamp } from "./simulation.js";

let audioCtx = null;
let audioUnlocked = false;
let marchPhase = 0;

export async function unlockAudio() {
  if (!CONFIG.audio?.enabled) return;
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
  }
  if (audioCtx.state === "suspended") {
    try {
      await audioCtx.resume();
    } catch {
      /* ignore */
    }
  }
  audioUnlocked = true;
}

function playNoiseBurst(duration, gainValue, filterFreq, filterType = "lowpass") {
  const ctx = audioCtx;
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
  const ctx = audioCtx;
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

export function playShootSound() {
  if (!CONFIG.audio?.enabled) return;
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

export function updateMarchSound(dt) {
  if (!CONFIG.audio?.enabled || !audioUnlocked) return;
  const moving = game.entities.filter(
    (e) =>
      !e.reached &&
      (e.type === "small" || e.type === "miniBoss" || e.type === "bigBoss") &&
      e.z > 0.02 &&
      e.z < 0.98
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
