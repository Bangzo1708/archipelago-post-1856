"use strict";
/* Archipelago Post — game state, flight model, input, sound, shot modes.
   Fly the sunset mail route: thread the golden rings in order, drop parcels
   over villages with Space, then land gently on the Post Office strip. */
/* AP namespace comes from world.js. */
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const shot = params.get("shot");

function freshState() {
  return {
    mode: "title", t: 0, elapsed: 0,
    x: AP.START.x, z: AP.START.z, y: AP.START.y,
    heading: AP.START.heading, speed: AP.START.speed,
    pitch: 0.03, roll: 0, vspeed: 0, throttle: 0.72, fuel: 100,
    ringIndex: 0, score: 0, parcels: 0, prop: 0,
    packages: [], particles: [], keys: {}, dragging: null,
    message: "", messageUntil: 0, endReason: "",
    stall: false, terrainWarn: false, level: 1, dropCooldown: 0,
  };
}
let S = freshState();

function say(text, secs) { S.message = text; S.messageUntil = S.t + (secs || 3); }
function burst(x, y, z, color, n, spread) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, v = (0.4 + Math.random()) * (spread || 14);
    S.particles.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.random() * 12 - 2,
                       vz: Math.sin(a) * v, life: 1, size: 3 + Math.random() * 5, color });
  }
}

/* ---- Optional WebAudio: engine hum + chimes, created only after a gesture. */
let audio = null;
function initAudio() {
  if (audio) { if (audio.ctx.state === "suspended") audio.ctx.resume(); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = new AC();
    const osc = ac.createOscillator(), gain = ac.createGain(), filt = ac.createBiquadFilter();
    osc.type = "sawtooth"; osc.frequency.value = 72;
    filt.type = "lowpass"; filt.frequency.value = 420;
    gain.gain.value = 0.0;
    osc.connect(filt).connect(gain).connect(ac.destination); osc.start();
    audio = { ctx: ac, osc, gain };
  } catch (e) { audio = null; }
}
function chime(freq, dur) {
  if (!audio) return;
  const ac = audio.ctx, o = ac.createOscillator(), g = ac.createGain();
  o.type = "sine"; o.frequency.value = freq;
  g.gain.setValueAtTime(0.16, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + (dur || 0.35));
  o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + (dur || 0.35));
}

/* ---- Input: keyboard + mouse drag steering + wheel throttle. */
addEventListener("keydown", e => {
  initAudio();
  const k = e.key.toLowerCase();
  S.keys[k] = true; S.keys[e.key] = true;
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
  if (k === "enter") {
    if (S.mode === "title" || S.mode === "over" || S.mode === "landed") startFlight();
    else if (S.mode === "paused") S.mode = "flying";
  }
  if (k === "p" && (S.mode === "flying" || S.mode === "paused"))
    S.mode = S.mode === "flying" ? "paused" : "flying";
  if (k === "r" && S.mode !== "title") startFlight();
  if (k === " " && S.mode === "flying") dropParcel();
});
addEventListener("keyup", e => { S.keys[e.key.toLowerCase()] = false; S.keys[e.key] = false; });
canvas.addEventListener("pointerdown", e => { initAudio(); S.dragging = { x: e.clientX, y: e.clientY }; });
addEventListener("pointerup", () => { S.dragging = null; });
addEventListener("pointermove", e => {
  if (!S.dragging || S.mode !== "flying") return;
  S.rollTarget = Math.max(-0.95, Math.min(0.95, (e.clientX - S.dragging.x) / 160));
  S.pitchTarget = Math.max(-0.42, Math.min(0.42, (S.dragging.y - e.clientY) / 220));
});
addEventListener("wheel", e => {
  if (S.mode === "flying") S.throttle = Math.max(0, Math.min(1, S.throttle - Math.sign(e.deltaY) * 0.06));
}, { passive: true });

function startFlight() {
  const keepLevel = S.level;
  S = freshState(); S.level = keepLevel; S.mode = "flying";
  say("Thread the golden rings — follow the mail route!", 4);
}
function dropParcel() {
  if (S.dropCooldown > 0 || S.parcels >= 12) return;
  S.dropCooldown = 0.8; S.parcels++;
  S.packages.push({ x: S.x, y: S.y - 4, z: S.z,
                    vx: Math.sin(S.heading) * S.speed * 0.92, vz: Math.cos(S.heading) * S.speed * 0.92, vy: 0 });
  chime(520, 0.18);
}
function endFlight(mode, reason, bonus) {
  S.mode = mode; S.endReason = reason;
  if (bonus) S.score += bonus;
  if (audio) audio.gain.gain.value = 0;
  if (mode === "landed") { chime(784, 0.5); setTimeout(() => chime(1046, 0.6), 160); }
}

/* ---- Flight model + mission logic, fixed-ish timestep from rAF. */
function step(dt) {
  S.t += dt; S.prop += dt * (14 + S.throttle * 46);
  if (S.mode === "title") { /* gentle scenic drift behind the title card */
    S.heading = 0.1 + Math.sin(S.t * 0.08) * 0.14;
    S.x += Math.sin(S.heading) * 26 * dt; S.z += Math.cos(S.heading) * 26 * dt;
    if (S.z > 900) { S.x = AP.START.x; S.z = AP.START.z; }
    return;
  }
  if (S.mode !== "flying") return;
  S.elapsed += dt; S.dropCooldown = Math.max(0, S.dropCooldown - dt);

  const k = S.keys;
  let rollIn = (k.arrowleft || k.a ? -1 : 0) + (k.arrowright || k.d ? 1 : 0);
  let pitchIn = (k.arrowup || k.w ? 1 : 0) + (k.arrowdown || k.s ? -1 : 0);
  if (S.dragging && S.rollTarget !== undefined) {
    S.roll += (S.rollTarget - S.roll) * Math.min(1, dt * 5);
    S.pitch += (S.pitchTarget - S.pitch) * Math.min(1, dt * 5);
  } else {
    S.roll += (rollIn * 0.92 - S.roll) * Math.min(1, dt * 4.2);
    S.pitch += (pitchIn * 0.4 - S.pitch) * Math.min(1, dt * 3.4);
  }
  if (k.shift) S.throttle = Math.min(1, S.throttle + dt * 0.55);
  if (k.control) S.throttle = Math.max(0, S.throttle - dt * 0.55);
  if (k["+"] || k["="]) S.throttle = Math.min(1, S.throttle + dt * 0.55);
  if (k["-"] || k["_"]) S.throttle = Math.max(0, S.throttle - dt * 0.55);

  /* Energy model: throttle vs drag vs climbing; stall below ~26 m/s. */
  const target = 14 + S.throttle * 86;
  S.speed += ((target - S.speed) * 0.34 - Math.sin(S.pitch) * 17) * dt;
  S.speed = Math.max(8, Math.min(112, S.speed));
  S.stall = S.speed < 27;
  S.heading += Math.sin(S.roll) * dt * (0.62 + 18 / Math.max(24, S.speed));
  /* Trade-wind gusts push the nose around, stronger on later mail runs. */
  S.heading += Math.sin(S.t * 0.7 + S.z * 0.001) * dt * 0.012 * S.level;
  S.x += Math.sin(S.t * 0.5) * dt * 1.6 * S.level;
  S.vspeed = Math.sin(S.pitch) * S.speed * 0.86 - (S.stall ? 13 : 0);
  S.x += Math.sin(S.heading) * S.speed * dt;
  S.z += Math.cos(S.heading) * S.speed * dt;
  S.y += S.vspeed * dt;
  S.y = Math.min(S.y, 980);
  S.fuel = Math.max(0, S.fuel - dt * (0.32 + S.throttle * 0.85));
  if (S.fuel <= 0) S.throttle = Math.max(0, S.throttle - dt * 0.4);

  /* Exhaust puffs trail behind the cowling. */
  if (Math.random() < dt * 22)
    S.particles.push({ x: S.x - Math.sin(S.heading) * 8, y: S.y - 3, z: S.z - Math.cos(S.heading) * 8,
                       vx: 0, vy: 2.5, vz: 0, life: 0.75, size: 4.5, color: "rgba(245,240,235,A)" });

  /* Ring threading: pass within the hoop of the active ring. */
  const ring = AP.RINGS[S.ringIndex];
  if (ring) {
    const d = Math.hypot(ring.x - S.x, ring.y - S.y, ring.z - S.z);
    if (d < 62) {
      S.ringIndex++; S.score += 250;
      burst(ring.x, ring.y, ring.z, "rgba(255,210,80,A)", 42, 20);
      chime(880, 0.4);
      say(S.ringIndex < AP.RINGS.length
        ? `✉ ${ring.label} threaded! +250 — next ring ahead`
        : "All rings threaded! Line up on the Post Office strip ✈", 3.6);
    }
  }

  /* Parcels fall with a little drag; village hits pay bonus points. */
  for (const p of S.packages) {
    p.vy -= 26 * dt; p.vx *= (1 - dt * 0.25); p.vz *= (1 - dt * 0.25);
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const ground = AP.groundHeight(p.x, p.z);
    if (p.y <= ground + 2 && !p.done) {
      p.done = true;
      const nearVillage = AP.ISLANDS.some(i => i.village && Math.hypot(i.x - p.x, i.z - p.z) < i.r * 0.75);
      const pts = nearVillage ? 150 : 40;
      S.score += pts;
      burst(p.x, ground + 8, p.z, nearVillage ? "rgba(120,240,160,A)" : "rgba(255,255,255,A)", 26, 13);
      say(nearVillage ? `Parcel delivered to the village! +${pts}` : `Parcel away (+${pts}) — aim over a village`, 2.8);
      chime(nearVillage ? 990 : 660, 0.3);
    }
  }
  S.packages = S.packages.filter(p => !p.done);

  /* Terrain / sea / landing checks. */
  const ground = AP.groundHeight(S.x, S.z);
  S.terrainWarn = S.y - ground < 95 && S.vspeed < 4;
  const R = AP.RUNWAY;
  const overStrip = Math.abs(S.x - R.x) < R.width * 0.85 && Math.abs(S.z - R.z) < R.length / 2 + 30;
  if (S.y <= Math.max(ground, 2) + 5) {
    const hdgErr = Math.abs(((S.heading % 6.283) + 6.283) % 6.283);
    const aligned = Math.min(hdgErr, 6.283 - hdgErr) < 0.32;
    if (overStrip && aligned && S.vspeed > -9 && S.speed < 62 && S.ringIndex >= AP.RINGS.length) {
      const timeBonus = Math.max(0, 600 - Math.floor(S.elapsed) * 2);
      const fuelBonus = Math.round(S.fuel) * 3;
      endFlight("landed",
        `Smooth touchdown on Post Office Isle in ${Math.floor(S.elapsed / 60)}:${String(Math.floor(S.elapsed % 60)).padStart(2, "0")} — time +${timeBonus}, fuel +${fuelBonus}.`,
        500 + timeBonus + fuelBonus);
      burst(S.x, S.y + 16, S.z, "rgba(255,220,120,A)", 60, 18);
    } else if (overStrip && S.ringIndex < AP.RINGS.length) {
      endFlight("over", "You touched down with mail still aboard — thread every ring first, then land.");
    } else if (overStrip && !aligned) {
      endFlight("over", "Crosswind landing off the strip heading — line up with the centreline lights.");
    } else if (overStrip && S.vspeed <= -9) {
      endFlight("over", "Hard arrival — flare gently: sink under 1,800 ft/min at touchdown.");
    } else if (ground > 4) {
      endFlight("over", "You clipped the island — watch the terrain warning and climb earlier.");
    } else {
      endFlight("over", "Splashdown in the lagoon — keep altitude over the water.");
    }
    burst(S.x, S.y + 10, S.z, "rgba(255,170,90,A)", 46, 16);
  }
  if (Math.abs(S.x) > 4200 || S.z > 5600 || S.z < -3200)
    endFlight("over", "You flew off the mail route — turn back toward the archipelago.");

  for (const p of S.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.life -= dt * 0.85;
  }
  S.particles = S.particles.filter(p => p.life > 0);
  if (audio) {
    audio.osc.frequency.value = 58 + S.throttle * 74;
    audio.gain.gain.value = 0.028 + S.throttle * 0.035;
  }
}

/* ---- Deterministic screenshot scenes (?shot=cover|delivery|landing|title). */
function applyShot(name) {
  S = freshState(); S.t = 12.4; S.elapsed = 96;
  if (name === "cover") {
    S.mode = "flying"; S.x = 8; S.z = -260; S.y = 248; S.heading = 0.07;
    S.speed = 54; S.pitch = 0.04; S.roll = -0.16; S.throttle = 0.74;
    S.ringIndex = 0; S.score = 0; S.parcels = 1; S.fuel = 92; S.vspeed = 3.2;
    say("Thread the golden rings — follow the mail route!", 99);
  } else if (name === "delivery") {
    S.mode = "flying"; S.x = -120; S.z = 1180; S.y = 238; S.heading = -0.1;
    S.speed = 49; S.pitch = -0.02; S.roll = 0.3; S.throttle = 0.66;
    S.ringIndex = 2; S.score = 650; S.parcels = 3; S.fuel = 74; S.vspeed = -1.4;
    S.packages.push({ x: -28, y: 152, z: 1335, vx: 0, vy: -18, vz: 40 });
    S.packages.push({ x: -212, y: 104, z: 1410, vx: 0, vy: -30, vz: 34 });
    burst(-180, 230, 1500, "rgba(255,210,80,A)", 30, 15);
    say("Parcel away — Palm Harbor village below! ✉", 99);
  } else if (name === "landing") {
    S.mode = "flying"; S.x = 52; S.z = 2480; S.y = 202; S.heading = 0.105;
    S.speed = 41; S.pitch = -0.16; S.roll = 0.05; S.throttle = 0.42;
    S.ringIndex = AP.RINGS.length; S.score = 1950; S.parcels = 5; S.fuel = 48; S.vspeed = -3.4;
    say("Final approach — PAPI whites and reds, flare gently", 99);
  } else { /* title */
    S.mode = "title"; S.x = -30; S.z = -420; S.y = 265; S.heading = 0.09;
    S.speed = 52; S.roll = -0.1; S.pitch = 0.03;
  }
  for (const p of S.particles) p.life = Math.max(p.life, 0.8);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!shot) step(dt); else { S.t += dt * 0.25; S.prop += dt * 30; }
  AP.render(ctx, S);
  requestAnimationFrame(frame);
}
if (shot) applyShot(shot);
AP.render(ctx, S);
requestAnimationFrame(frame);
