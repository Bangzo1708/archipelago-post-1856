"use strict";
/* Archipelago Post — renderer: hand-rolled pseudo-3D projection on Canvas 2D.
   Chase view over a sunset archipelago: tiered islands, villages, golden
   mail rings, a lit runway, a big orange post plane and a full instrument
   panel. Everything is drawn with paths — no images, no network. */
/* AP namespace is declared in world.js (loaded first). */
const W = 1280, H = 720;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

/* Camera + projection closure for one frame. */
function makeCam(S) {
  const fx = Math.sin(S.heading), fz = Math.cos(S.heading);
  const cam = { x: S.x - fx * 42, z: S.z - fz * 42, y: S.y + 13,
                fx, fz, rx: fz, rz: -fx, cy: 348 + S.pitch * 300, focal: 780 };
  cam.project = function (x, y, z, clampNear) {
    const dx = x - cam.x, dz = z - cam.z;
    let f = dx * cam.fx + dz * cam.fz;
    const r = dx * cam.rx + dz * cam.rz;
    if (f < 10) { if (!clampNear) return null; f = 10; }
    return { x: W / 2 + (r / f) * cam.focal, y: cam.cy - ((y - cam.y) / f) * cam.focal,
             f, s: cam.focal / f };
  };
  return cam;
}

function drawSky(ctx, S, cam) {
  const g = ctx.createLinearGradient(0, 0, 0, cam.cy + 90);
  g.addColorStop(0, "#2b4a7a"); g.addColorStop(0.42, "#7a6aa8");
  g.addColorStop(0.72, "#e88a5a"); g.addColorStop(1, "#ffd9a0");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, cam.cy + 90);
  /* Low sun ahead-left, with halo. */
  const sunA = -S.heading - 0.55;
  const sunX = W / 2 + Math.tan(clamp(sunA, -1.1, 1.1)) * 620;
  const halo = ctx.createRadialGradient(sunX, cam.cy - 70, 8, sunX, cam.cy - 70, 260);
  halo.addColorStop(0, "rgba(255,236,190,.95)"); halo.addColorStop(0.18, "rgba(255,190,110,.55)");
  halo.addColorStop(1, "rgba(255,160,90,0)");
  ctx.fillStyle = halo; ctx.fillRect(sunX - 280, cam.cy - 340, 560, 420);
  ctx.fillStyle = "#fff3d6";
  ctx.beginPath(); ctx.arc(sunX, cam.cy - 70, 34, 0, 6.29); ctx.fill();
  /* Parallax cloud puffs, deterministic per index. */
  const rnd = AP.mulberry(99);
  for (let i = 0; i < 26; i++) {
    const bx = rnd() * 2400, by = 26 + rnd() * 210, sc = 0.5 + rnd() * 1.3;
    let cx = ((bx - S.heading * 420 - S.t * (2 + sc * 2)) % 2400 + 2400) % 2400 - 560;
    ctx.fillStyle = by > 170 ? "rgba(255,205,170,.82)" : "rgba(240,238,250,.78)";
    for (const [ox, oy, rad] of [[0, 0, 34], [-34, 7, 24], [36, 8, 26], [4, -13, 25]]) {
      ctx.beginPath();
      ctx.ellipse(cx + ox * sc, by + oy * sc, rad * sc * 1.5, rad * sc * 0.52, 0, 0, 6.29);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(190,120,130,.25)";
    ctx.beginPath(); ctx.ellipse(cx, by + 13 * sc, 52 * sc, 10 * sc, 0, 0, 6.29); ctx.fill();
  }
  /* Distant bird flock drifting across. */
  ctx.strokeStyle = "rgba(40,40,70,.8)"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
  for (let i = 0; i < 7; i++) {
    const bx = ((S.t * 26 + i * 46) % 1500) - 120, by = 120 + Math.abs(i - 3) * 17 + Math.sin(S.t * 3 + i) * 4;
    const flap = Math.sin(S.t * 7 + i * 1.3) * 6;
    ctx.beginPath();
    ctx.moveTo(bx - 13, by + flap); ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 5, bx + 13, by + flap); ctx.stroke();
  }
}

function drawSea(ctx, S, cam) {
  const g = ctx.createLinearGradient(0, cam.cy, 0, H);
  g.addColorStop(0, "#e8a56b"); g.addColorStop(0.12, "#4f8fa8");
  g.addColorStop(0.45, "#1f6f8b"); g.addColorStop(1, "#0d4a68");
  ctx.fillStyle = g; ctx.fillRect(0, cam.cy, W, H - cam.cy);
  /* Sun glitter path + wave sparkles on a world grid around the camera. */
  const step = 90, gx = Math.round(cam.x / step), gz = Math.round(cam.z / step);
  for (let i = -16; i <= 16; i++) for (let j = -2; j <= 30; j++) {
    const wx = (gx + i) * step + ((i * 37 + j * 61) % 40), wz = (gz + j) * step;
    const p = cam.project(wx, 0, wz);
    if (!p || p.y < cam.cy + 2 || p.y > H) continue;
    const tw = 0.5 + 0.5 * Math.sin(S.t * 2.4 + i * 1.7 + j * 2.3);
    const wdt = clamp(p.s * 14, 2, 46);
    ctx.fillStyle = `rgba(255,${205 + Math.floor(tw * 40)},150,${0.10 + tw * 0.30})`;
    ctx.fillRect(p.x - wdt / 2, p.y, wdt, Math.max(1, p.s * 1.1));
  }
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

function drawIslands(ctx, S, cam) {
  const sorted = [...AP.ISLANDS].map(isle => {
    const dx = isle.x - cam.x, dz = isle.z - cam.z;
    return { isle, f: dx * cam.fx + dz * cam.fz };
  }).filter(o => o.f > -isleR(o.isle)).sort((a, b) => b.f - a.f);
  function isleR(i) { return i.r; }
  for (const { isle } of sorted) {
    const coast = AP.coast(isle);
    const tier = (scale, y) => coast.map(p => cam.project(
      lerp(isle.x, p.x, scale), y, lerp(isle.z, p.z, scale), true));
    /* Shallow reef halo, beach, then grass tiers up to the peak. */
    poly(ctx, tier(1.14, 0.5), "rgba(94,205,196,.55)");
    poly(ctx, tier(1.0, 2), "#f2d492");
    poly(ctx, tier(0.88, isle.peak * 0.16 + 3), `hsl(${128 + isle.hue},46%,34%)`);
    poly(ctx, tier(0.68, isle.peak * 0.42 + 3), `hsl(${122 + isle.hue},48%,29%)`);
    poly(ctx, tier(0.46, isle.peak * 0.7 + 3), `hsl(${112 + isle.hue},42%,25%)`);
    if (isle.peak > 120) poly(ctx, tier(0.24, isle.peak + 3), `hsl(${96 + isle.hue},30%,30%)`);
    /* Sunlit rim on the beach. */
    ctx.beginPath();
    tier(1.0, 2.5).forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.strokeStyle = "rgba(255,240,200,.75)"; ctx.lineWidth = 2; ctx.stroke();
    /* Island name tag when reasonably close. */
    const c = cam.project(isle.x, isle.peak + 46, isle.z);
    if (c && c.f < 2400 && c.f > 120) {
      ctx.font = "600 15px system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.fillStyle = "rgba(10,30,50,.45)";
      const wdt = ctx.measureText(isle.name).width + 18;
      rr(ctx, c.x - wdt / 2, c.y - 13, wdt, 24, 12); ctx.fill();
      ctx.fillStyle = "#ffe9c4"; ctx.fillText(isle.name, c.x, c.y + 4);
    }
  }
}

function drawRunway(ctx, S, cam) {
  const R = AP.RUNWAY, hw = R.width / 2, hl = R.length / 2;
  const corner = (dx, dz, y) => cam.project(R.x + dx, y ?? R.y, R.z + dz, true);
  poly(ctx, [corner(-hw - 16, -hl - 30, 10), corner(hw + 16, -hl - 30, 10),
             corner(hw + 16, hl + 30, 10), corner(-hw - 16, hl + 30, 10)], "#3d7a4a");
  poly(ctx, [corner(-hw, -hl), corner(hw, -hl), corner(hw, hl), corner(-hw, hl)], "#39424e");
  /* Threshold piano keys + centreline dashes. */
  ctx.fillStyle = "#f4f6f8";
  for (let i = -3; i <= 3; i++) if (i) {
    const a = corner(i * 6 - 2, -hl + 6), b = corner(i * 6 + 2, -hl + 6);
    const c2 = corner(i * 6 + 2, -hl + 44), d = corner(i * 6 - 2, -hl + 44);
    poly(ctx, [a, b, c2, d], "#f4f6f8");
  }
  for (let z = -hl + 80; z < hl - 40; z += 62) {
    poly(ctx, [corner(-1.6, z), corner(1.6, z), corner(1.6, z + 30), corner(-1.6, z + 30)], "#f8e58c");
  }
  /* Edge + approach lights, blinking in sequence toward the threshold. */
  for (let z = -hl; z <= hl; z += 52) for (const side of [-1, 1]) {
    const p = cam.project(R.x + side * (hw + 5), R.y + 2, R.z + z);
    if (!p) continue;
    ctx.fillStyle = "#ffe9a8";
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * 2.2, 1.4, 6), 0, 6.29); ctx.fill();
  }
  for (let i = 1; i <= 7; i++) {
    const p = cam.project(R.x, R.y + 2, R.z - hl - i * 46);
    if (!p) continue;
    const on = Math.floor(S.t * 4 - i) % 7 === 0;
    ctx.fillStyle = on ? "#ffffff" : "rgba(255,240,200,.55)";
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * (on ? 4 : 2.4), 1.6, 9), 0, 6.29); ctx.fill();
  }
  /* PAPI lights: white/red mix shows the glide path. */
  const glide = S.y - (R.y + Math.max(0, (R.z - hl) - S.z) * 0.052);
  for (let i = 0; i < 4; i++) {
    const p = cam.project(R.x - hw - 22 - i * 9, R.y + 3, R.z - hl + 130);
    if (!p) continue;
    ctx.fillStyle = glide > (i - 1.5) * 14 ? "#ffffff" : "#ff4040";
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * 3.4, 2, 8), 0, 6.29); ctx.fill();
  }
  const tag = cam.project(R.x, R.y + 90, R.z - hl);
  if (tag && tag.f < 2600) {
    ctx.font = "700 16px system-ui, sans-serif"; ctx.textAlign = "center";
    ctx.fillStyle = "rgba(10,30,50,.5)"; rr(ctx, tag.x - 92, tag.y - 14, 184, 26, 13); ctx.fill();
    ctx.fillStyle = "#ffe9c4"; ctx.fillText("✉ POST OFFICE STRIP", tag.x, tag.y + 4);
  }
}

function drawProps(ctx, S, cam) {
  const items = AP.props().map(p => {
    const y = AP.groundHeight(p.x, p.z);
    const pr = cam.project(p.x, y, p.z);
    return pr ? { p, pr, y } : null;
  }).filter(o => o && o.pr.f > 26 && o.pr.f < 2800).sort((a, b) => b.pr.f - a.pr.f);
  for (const { p, pr } of items) {
    const s = clamp(pr.s, 0.02, 2.6) * p.s;
    if (p.kind === "palm") {
      const hgt = 46 * s, lean = (p.lean || 0) * 26 * s;
      ctx.strokeStyle = "#6b4a2f"; ctx.lineWidth = Math.max(1, 4.4 * s); ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(pr.x, pr.y);
      ctx.quadraticCurveTo(pr.x + lean * 0.4, pr.y - hgt * 0.6, pr.x + lean, pr.y - hgt); ctx.stroke();
      ctx.strokeStyle = "#2e7d46"; ctx.lineWidth = Math.max(1, 3.2 * s);
      for (let i = 0; i < 6; i++) {
        const a = -2.7 + i * 0.55 + Math.sin(S.t * 1.6 + p.x) * 0.04;
        ctx.beginPath(); ctx.moveTo(pr.x + lean, pr.y - hgt);
        ctx.quadraticCurveTo(pr.x + lean + Math.cos(a) * 22 * s, pr.y - hgt + Math.sin(a) * 15 * s - 6 * s,
                             pr.x + lean + Math.cos(a) * 34 * s, pr.y - hgt + Math.sin(a) * 22 * s + 9 * s);
        ctx.stroke();
      }
    } else if (p.kind === "house") {
      const wdt = 30 * s, hgt = 19 * s;
      ctx.fillStyle = "#f6ead2"; ctx.fillRect(pr.x - wdt / 2, pr.y - hgt, wdt, hgt);
      ctx.fillStyle = p.roof; ctx.beginPath();
      ctx.moveTo(pr.x - wdt * 0.62, pr.y - hgt); ctx.lineTo(pr.x, pr.y - hgt - 13 * s);
      ctx.lineTo(pr.x + wdt * 0.62, pr.y - hgt); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ffd76a";
      ctx.fillRect(pr.x - wdt * 0.3, pr.y - hgt * 0.62, 5 * s, 6 * s);
      ctx.fillRect(pr.x + wdt * 0.14, pr.y - hgt * 0.62, 5 * s, 6 * s);
    } else if (p.kind === "lighthouse") {
      const hgt = 96 * s, wdt = 17 * s;
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? "#e8e2d4" : "#d64541";
        const yy = pr.y - (hgt / 5) * (i + 1);
        ctx.fillRect(pr.x - wdt / 2 + i * s * 0.7, yy, wdt - i * s * 1.4, hgt / 5 + 1);
      }
      ctx.fillStyle = "#263238"; ctx.fillRect(pr.x - wdt * 0.42, pr.y - hgt - 11 * s, wdt * 0.84, 11 * s);
      const beamA = S.t * 0.7 + p.x;
      const grad = ctx.createLinearGradient(pr.x, pr.y - hgt, pr.x + Math.cos(beamA) * 320 * s, pr.y - hgt + Math.sin(beamA) * 60 * s);
      grad.addColorStop(0, "rgba(255,244,190,.55)"); grad.addColorStop(1, "rgba(255,244,190,0)");
      ctx.fillStyle = grad; ctx.beginPath();
      ctx.moveTo(pr.x, pr.y - hgt - 5 * s);
      ctx.lineTo(pr.x + Math.cos(beamA) * 330 * s, pr.y - hgt - 34 * s + Math.sin(beamA) * 60 * s);
      ctx.lineTo(pr.x + Math.cos(beamA) * 330 * s, pr.y - hgt + 26 * s + Math.sin(beamA) * 60 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#fff6c9";
      ctx.beginPath(); ctx.arc(pr.x, pr.y - hgt - 5 * s, 5.5 * s, 0, 6.29); ctx.fill();
    } else if (p.kind === "boat") {
      const wdt = 44 * s;
      ctx.fillStyle = "#7a4a2b"; ctx.beginPath();
      ctx.moveTo(pr.x - wdt / 2, pr.y); ctx.lineTo(pr.x + wdt / 2, pr.y);
      ctx.lineTo(pr.x + wdt * 0.34, pr.y + 9 * s); ctx.lineTo(pr.x - wdt * 0.34, pr.y + 9 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#fdf6e3"; ctx.beginPath();
      ctx.moveTo(pr.x, pr.y - 42 * s); ctx.lineTo(pr.x, pr.y - 2 * s);
      ctx.lineTo(pr.x + 24 * s, pr.y - 2 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.5)";
      ctx.beginPath(); ctx.ellipse(pr.x, pr.y + 11 * s, wdt * 0.62, 3.4 * s, 0, 0, 6.29); ctx.fill();
    }
  }
}

function drawRings(ctx, S, cam) {
  AP.RINGS.forEach((ring, i) => {
    const p = cam.project(ring.x, ring.y, ring.z);
    if (!p || p.f > 3400) return;
    const next = i === S.ringIndex, done = i < S.ringIndex;
    if (done && p.f < 1150) return; /* don't let a passed hoop block the view */
    const rad = clamp(58 * p.s, 7, 330);
    if (next) { /* light pillar so the target reads from far away */
      const base = cam.project(ring.x, 0, ring.z, true);
      const grad = ctx.createLinearGradient(0, p.y - rad, 0, base.y);
      grad.addColorStop(0, "rgba(255,210,90,.34)"); grad.addColorStop(1, "rgba(255,210,90,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(p.x - rad * 0.16, p.y - rad, rad * 0.32, Math.max(0, base.y - p.y + rad));
    }
    ctx.save();
    ctx.shadowColor = next ? "#ffcf5c" : "transparent"; ctx.shadowBlur = next ? 26 : 0;
    ctx.strokeStyle = done ? "rgba(110,230,160,.75)" : next ? "#ffd23f" : "rgba(255,190,90,.8)";
    ctx.lineWidth = clamp(9 * p.s, 2.5, 30);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, rad, rad * 0.96, 0, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = clamp(2.6 * p.s, 1, 8);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, rad * 0.9, rad * 0.86, 0, 0, 6.29); ctx.stroke();
    ctx.restore();
    /* Orbiting sparkles + label on the active ring. */
    if (next) {
      ctx.fillStyle = "#fff3c4";
      for (let k = 0; k < 8; k++) {
        const a = S.t * 2.2 + k * 0.785;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * rad, p.y + Math.sin(a) * rad * 0.96, clamp(4 * p.s, 1.6, 7), 0, 6.29);
        ctx.fill();
      }
      ctx.font = "700 17px system-ui, sans-serif"; ctx.textAlign = "center";
      const label = `◎ ${ring.label} · ${Math.round(Math.hypot(ring.x - S.x, ring.z - S.z))} m`;
      const wdt = ctx.measureText(label).width + 22;
      ctx.fillStyle = "rgba(60,38,4,.62)"; rr(ctx, p.x - wdt / 2, p.y - rad - 38, wdt, 27, 13); ctx.fill();
      ctx.fillStyle = "#ffe9a8"; ctx.fillText(label, p.x, p.y - rad - 19);
      /* Direction arrow when the ring is off-centre. */
      const off = clamp((p.x - W / 2) / 900, -1, 1);
      if (Math.abs(off) > 0.35) {
        ctx.fillStyle = "#ffd23f"; ctx.font = "900 34px system-ui, sans-serif";
        ctx.fillText(off > 0 ? "➤" : "➤", W / 2 + off * 430, 150);
      }
    }
  });
}

function drawPlane(ctx, S, cam) {
  /* Ground shadow first — sells altitude. */
  const gy = AP.groundHeight(S.x, S.z);
  const sh = cam.project(S.x + 26, gy + 1, S.z + 10, true);
  const altFrac = clamp(1 - (S.y - gy) / 620, 0.12, 1);
  ctx.fillStyle = `rgba(8,30,45,${0.34 * altFrac})`;
  ctx.beginPath(); ctx.ellipse(sh.x, sh.y, 120 * altFrac + 22, 17 * altFrac + 4, 0, 0, 6.29); ctx.fill();

  ctx.save();
  ctx.translate(W / 2, 512 + Math.sin(S.t * 2.1) * 3 - S.pitch * 26);
  ctx.rotate(-S.roll * 0.82);
  const orange = "#f2762e", deep = "#c8501d", cream = "#fff1d6";
  /* Tailplane + fin with mail stripe. */
  ctx.fillStyle = deep;
  ctx.beginPath(); ctx.moveTo(-118, 34); ctx.lineTo(-30, 22); ctx.lineTo(30, 22); ctx.lineTo(118, 34);
  ctx.lineTo(104, 52); ctx.lineTo(-104, 52); ctx.closePath(); ctx.fill();
  ctx.fillStyle = orange;
  ctx.beginPath(); ctx.moveTo(-13, 30); ctx.quadraticCurveTo(-16, -58, 2, -84);
  ctx.quadraticCurveTo(20, -58, 15, 30); ctx.closePath(); ctx.fill();
  ctx.fillStyle = cream; ctx.fillRect(-13, -52, 29, 13);
  ctx.fillStyle = "#14406b"; ctx.font = "900 17px system-ui, sans-serif"; ctx.textAlign = "center";
  ctx.fillText("✉", 1, -40);
  /* Main wing: long, cream tips, aileron split, struts. */
  const wing = ctx.createLinearGradient(-268, 0, 268, 0);
  wing.addColorStop(0, cream); wing.addColorStop(0.14, orange);
  wing.addColorStop(0.5, "#ff8a3d"); wing.addColorStop(0.86, orange); wing.addColorStop(1, cream);
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-272, -6); ctx.quadraticCurveTo(-140, -26, -34, -22); ctx.lineTo(34, -22);
  ctx.quadraticCurveTo(140, -26, 272, -6); ctx.quadraticCurveTo(276, 12, 250, 16);
  ctx.lineTo(40, 6); ctx.lineTo(-40, 6); ctx.lineTo(-250, 16);
  ctx.quadraticCurveTo(-276, 12, -272, -6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(120,45,10,.55)"; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-238, 2); ctx.lineTo(-96, -4); ctx.moveTo(238, 2); ctx.lineTo(96, -4); ctx.stroke();
  ctx.strokeStyle = "#8a4a26"; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-118, 2); ctx.lineTo(-34, 44); ctx.moveTo(118, 2); ctx.lineTo(34, 44); ctx.stroke();
  /* Nav lights + strobe. */
  ctx.fillStyle = "#ff3b30"; ctx.beginPath(); ctx.arc(-268, 2, 6, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#2ee66b"; ctx.beginPath(); ctx.arc(268, 2, 6, 0, 6.29); ctx.fill();
  if (Math.floor(S.t * 2) % 2 === 0) {
    ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.beginPath(); ctx.arc(0, -86, 5, 0, 6.29); ctx.fill();
  }
  /* Fuselage, seen from behind-above: tapered body, spine stripe, canopy. */
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, deep); body.addColorStop(0.5, "#ff9448"); body.addColorStop(1, deep);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(40, -104, 48, -52, 44, 6);
  ctx.bezierCurveTo(41, 46, 24, 66, 0, 68);
  ctx.bezierCurveTo(-24, 66, -41, 46, -44, 6);
  ctx.bezierCurveTo(-48, -52, -40, -104, 0, -118);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = cream; ctx.fillRect(-7, -34, 14, 92);
  /* Mail sacks strapped to both flanks. */
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#b08954";
    ctx.beginPath(); ctx.ellipse(side * 52, 26, 17, 24, side * 0.25, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "#7a5a33"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(side * 38, 12); ctx.lineTo(side * 66, 40); ctx.stroke();
    ctx.fillStyle = "#fff6e0"; ctx.font = "900 15px system-ui, sans-serif";
    ctx.fillText("✉", side * 52, 32);
  }
  /* Canopy glass with sunset glint + pilot silhouette. */
  const glass = ctx.createLinearGradient(-30, -108, 30, -46);
  glass.addColorStop(0, "#bfe6ff"); glass.addColorStop(0.45, "#3d7ca8"); glass.addColorStop(1, "#173d5c");
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.ellipse(0, -76, 29, 36, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = "rgba(30,26,40,.88)";
  ctx.beginPath(); ctx.arc(0, -70, 13, 0, 6.29); ctx.fill();
  ctx.fillRect(-15, -62, 30, 18);
  ctx.fillStyle = "#e8b13c"; ctx.beginPath(); ctx.arc(0, -78, 13.5, Math.PI, 6.29); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 4; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-19, -98); ctx.quadraticCurveTo(-8, -108, 4, -106); ctx.stroke();
  /* Propeller blur disc ahead of the nose + spinning blades. */
  ctx.fillStyle = "rgba(40,34,30,.16)";
  ctx.beginPath(); ctx.ellipse(0, -122, 88, 26, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = "rgba(60,48,40,.5)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, -122, 88, 26, 0, 0, 6.29); ctx.stroke();
  ctx.save(); ctx.translate(0, -122); ctx.scale(1, 0.3); ctx.rotate(S.prop);
  ctx.fillStyle = "rgba(52,40,32,.85)";
  for (let i = 0; i < 3; i++) {
    ctx.rotate(2.094);
    ctx.beginPath(); ctx.ellipse(0, -52, 10, 54, 0, 0, 6.29); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = "#263238"; ctx.beginPath(); ctx.arc(0, -122, 11, 0, 6.29); ctx.fill();
  /* Fixed gear with spats. */
  for (const side of [-1, 1]) {
    ctx.strokeStyle = "#5a4632"; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(side * 26, 52); ctx.lineTo(side * 44, 88); ctx.stroke();
    ctx.fillStyle = deep;
    ctx.beginPath(); ctx.ellipse(side * 46, 94, 13, 19, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#22282e";
    ctx.beginPath(); ctx.ellipse(side * 46, 104, 11, 12, 0, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

function gauge(ctx, cx, cy, rad, frac, label, value, color) {
  ctx.fillStyle = "#10263c"; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 6.29); ctx.fill();
  ctx.strokeStyle = "#3d6a8f"; ctx.lineWidth = 3; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i % 5 === 0 ? "#ffe9c4" : "#7fa6c4"; ctx.lineWidth = i % 5 === 0 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (rad - 9), cy + Math.sin(a) * (rad - 9));
    ctx.lineTo(cx + Math.cos(a) * (rad - 3), cy + Math.sin(a) * (rad - 3)); ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (rad - 13), cy + Math.sin(a) * (rad - 13)); ctx.stroke();
  ctx.fillStyle = "#ffe9c4"; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 6.29); ctx.fill();
  ctx.textAlign = "center"; ctx.fillStyle = "#9fc6e2";
  ctx.font = "700 11px system-ui, sans-serif"; ctx.fillText(label, cx, cy + rad - 16);
  ctx.fillStyle = "#ffffff"; ctx.font = "800 16px system-ui, sans-serif";
  ctx.fillText(value, cx, cy + rad + 16);
}

function drawHUD(ctx, S) {
  const kt = Math.round(S.speed * 1.94), ft = Math.round(S.y * 3.28);
  const hdg = Math.round(((S.heading * 180 / Math.PI) % 360 + 360) % 360);
  /* Top-left mission card. */
  ctx.fillStyle = "rgba(8,28,48,.72)"; rr(ctx, 18, 16, 330, 104, 14); ctx.fill();
  ctx.strokeStyle = "rgba(255,210,120,.5)"; ctx.lineWidth = 1.6; rr(ctx, 18, 16, 330, 104, 14); ctx.stroke();
  ctx.textAlign = "left"; ctx.fillStyle = "#ffd98a";
  ctx.font = "900 19px system-ui, sans-serif";
  ctx.fillText("✉ ARCHIPELAGO POST", 34, 44);
  ctx.fillStyle = "#eaf4ff"; ctx.font = "600 15.5px system-ui, sans-serif";
  const mission = S.ringIndex < AP.RINGS.length
    ? `Thread ring ${S.ringIndex + 1}/${AP.RINGS.length}: ${AP.RINGS[S.ringIndex].label}`
    : "All mail aboard — land on Post Office Strip!";
  ctx.fillText(mission, 34, 70);
  ctx.fillStyle = "#9fc6e2"; ctx.font = "600 14.5px system-ui, sans-serif";
  ctx.fillText(`Score ${S.score}   ·   Parcels ${S.parcels}   ·   ${Math.floor(S.elapsed / 60)}:${String(Math.floor(S.elapsed % 60)).padStart(2, "0")}`, 34, 95);
  /* Top-centre digital readout: altitude / speed / heading. */
  ctx.fillStyle = "rgba(8,28,48,.72)"; rr(ctx, 452, 16, 376, 62, 14); ctx.fill();
  ctx.strokeStyle = "rgba(255,210,120,.5)"; rr(ctx, 452, 16, 376, 62, 14); ctx.stroke();
  ctx.textAlign = "center";
  const cells = [[`${kt}`, "SPEED kt"], [`${ft}`, "ALTITUDE ft"], [`${String(hdg).padStart(3, "0")}°`, "HEADING"]];
  cells.forEach(([v, l], i) => {
    const cx = 520 + i * 122;
    ctx.fillStyle = "#ffffff"; ctx.font = "900 30px system-ui, sans-serif"; ctx.fillText(v, cx, 52);
    ctx.fillStyle = "#9fc6e2"; ctx.font = "700 11px system-ui, sans-serif"; ctx.fillText(l, cx, 70);
  });
  /* Minimap, top-right. */
  const mx = 1052, my = 16, mw = 210, mh = 176;
  ctx.fillStyle = "rgba(8,36,60,.78)"; rr(ctx, mx, my, mw, mh, 14); ctx.fill();
  ctx.strokeStyle = "rgba(255,210,120,.5)"; rr(ctx, mx, my, mw, mh, 14); ctx.stroke();
  const mapX = x => mx + 14 + ((x + 2100) / 4200) * (mw - 28);
  const mapY = z => my + mh - 14 - ((z + 2450) / 6400) * (mh - 32);
  ctx.strokeStyle = "rgba(255,210,63,.65)"; ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(mapX(AP.START.x), mapY(AP.START.z));
  AP.RINGS.forEach(r => ctx.lineTo(mapX(r.x), mapY(r.z)));
  ctx.lineTo(mapX(AP.RUNWAY.x), mapY(AP.RUNWAY.z)); ctx.stroke(); ctx.setLineDash([]);
  for (const isle of AP.ISLANDS) {
    ctx.fillStyle = "#4fae62";
    ctx.beginPath(); ctx.ellipse(mapX(isle.x), mapY(isle.z),
      Math.max(5, isle.r / 4200 * (mw - 28)), Math.max(4, isle.r / 5600 * (mh - 34)), 0, 0, 6.29); ctx.fill();
  }
  AP.RINGS.forEach((r, i) => {
    ctx.strokeStyle = i < S.ringIndex ? "#6ee6a0" : i === S.ringIndex ? "#ffd23f" : "rgba(255,210,63,.55)";
    ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(mapX(r.x), mapY(r.z), 5.5, 0, 6.29); ctx.stroke();
  });
  ctx.fillStyle = "#f4f6f8";
  ctx.fillRect(mapX(AP.RUNWAY.x) - 3, mapY(AP.RUNWAY.z) - 9, 6, 18);
  ctx.save(); ctx.translate(mapX(S.x), mapY(S.z)); ctx.rotate(S.heading);
  ctx.fillStyle = "#ff8a3d"; ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#9fc6e2"; ctx.font = "700 11px system-ui, sans-serif"; ctx.textAlign = "left";
  ctx.fillText("MAIL ROUTE", mx + 14, my + 18);
  /* Bottom instrument panel. */
  ctx.fillStyle = "rgba(7,24,42,.82)"; rr(ctx, 318, 584, 644, 124, 18); ctx.fill();
  ctx.strokeStyle = "rgba(255,210,120,.45)"; ctx.lineWidth = 1.6; rr(ctx, 318, 584, 644, 124, 18); ctx.stroke();
  gauge(ctx, 398, 634, 40, S.speed / 95, "SPEED", `${kt} kt`, "#ffd23f");
  gauge(ctx, 522, 634, 40, S.y / 900, "ALTIMETER", `${ft} ft`, "#6ee6ff");
  /* Attitude ball. */
  ctx.save(); ctx.beginPath(); ctx.arc(646, 634, 40, 0, 6.29); ctx.clip();
  ctx.translate(646, 634); ctx.rotate(S.roll); ctx.translate(0, S.pitch * 46);
  ctx.fillStyle = "#4f9fd8"; ctx.fillRect(-60, -90, 120, 90);
  ctx.fillStyle = "#8a5a33"; ctx.fillRect(-60, 0, 120, 90);
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-60, 0); ctx.lineTo(60, 0); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = "#ffd23f"; ctx.lineWidth = 4; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(618, 634); ctx.lineTo(638, 634); ctx.lineTo(646, 642);
  ctx.lineTo(654, 634); ctx.lineTo(674, 634); ctx.stroke();
  ctx.fillStyle = "#9fc6e2"; ctx.font = "700 11px system-ui, sans-serif"; ctx.textAlign = "center";
  ctx.fillText("ATTITUDE", 646, 692);
  gauge(ctx, 770, 634, 40, 0.5 + clamp(S.vspeed, -22, 22) / 44, "VERT SPEED",
        `${S.vspeed >= 0 ? "+" : ""}${Math.round(S.vspeed * 197)}`, "#6ee6a0");
  /* Throttle + fuel bars. */
  ctx.textAlign = "left"; ctx.fillStyle = "#9fc6e2"; ctx.font = "700 11px system-ui, sans-serif";
  ctx.fillText("THROTTLE", 838, 618); ctx.fillText("FUEL", 838, 656);
  for (const [yy, frac, col] of [[624, S.throttle, "#ffd23f"], [662, S.fuel / 100, S.fuel < 22 ? "#ff5a4e" : "#6ee6a0"]]) {
    ctx.fillStyle = "#16334e"; rr(ctx, 838, yy, 104, 13, 6); ctx.fill();
    ctx.fillStyle = col; rr(ctx, 838, yy, Math.max(8, 104 * clamp(frac, 0, 1)), 13, 6); ctx.fill();
  }
  /* Warnings + transient message. */
  const warn = S.stall ? "⚠ STALL — nose down, add power!" :
               S.terrainWarn ? "⚠ TERRAIN — climb!" :
               S.fuel < 18 ? "⚠ LOW FUEL" : "";
  if (warn) {
    ctx.font = "900 24px system-ui, sans-serif"; ctx.textAlign = "center";
    const wdt = ctx.measureText(warn).width + 36;
    ctx.fillStyle = "rgba(140,20,16,.85)"; rr(ctx, W / 2 - wdt / 2, 96, wdt, 40, 12); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText(warn, W / 2, 124);
  } else if (S.message && S.t < S.messageUntil) {
    ctx.font = "800 23px system-ui, sans-serif"; ctx.textAlign = "center";
    const wdt = ctx.measureText(S.message).width + 40;
    ctx.fillStyle = "rgba(10,60,40,.82)"; rr(ctx, W / 2 - wdt / 2, 96, wdt, 40, 12); ctx.fill();
    ctx.fillStyle = "#d8ffe9"; ctx.fillText(S.message, W / 2, 124);
  }
  ctx.fillStyle = "rgba(230,244,255,.85)"; ctx.font = "600 13.5px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("←→ roll · ↑↓ pitch · Space parcel · P pause", 20, 704);
}

function drawOverlay(ctx, S) {
  if (S.mode === "title") {
    ctx.fillStyle = "rgba(6,22,40,.46)"; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd98a"; ctx.font = "900 84px Georgia, serif";
    ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 18;
    ctx.fillText("Archipelago Post", W / 2, 168);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#eaf4ff"; ctx.font = "600 25px system-ui, sans-serif";
    ctx.fillText("Fly the sunset mail run: thread every golden ring,", W / 2, 214);
    ctx.fillText("drop parcels over the villages, then land on Post Office Isle.", W / 2, 248);
    ctx.fillStyle = "rgba(8,28,48,.8)"; rr(ctx, 340, 428, 600, 196, 18); ctx.fill();
    ctx.strokeStyle = "rgba(255,210,120,.55)"; rr(ctx, 340, 428, 600, 196, 18); ctx.stroke();
    ctx.fillStyle = "#ffe9c4"; ctx.font = "800 21px system-ui, sans-serif";
    ctx.fillText("CONTROLS", W / 2, 466);
    ctx.fillStyle = "#eaf4ff"; ctx.font = "600 19px system-ui, sans-serif";
    ctx.fillText("← → / A D  bank      ↑ ↓ / W S  pitch", W / 2, 502);
    ctx.fillText("Shift / Ctrl or mouse wheel  throttle", W / 2, 534);
    ctx.fillText("Space  drop parcel      Drag mouse  steer      P  pause", W / 2, 566);
    ctx.fillStyle = "#ffd23f"; ctx.font = "900 26px system-ui, sans-serif";
    ctx.fillText("Press ENTER to take off ✈", W / 2, 664);
  } else if (S.mode === "paused") {
    ctx.fillStyle = "rgba(6,22,40,.55)"; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center"; ctx.fillStyle = "#fff";
    ctx.font = "900 54px system-ui, sans-serif"; ctx.fillText("Paused", W / 2, 330);
    ctx.font = "600 22px system-ui, sans-serif";
    ctx.fillText("Press P or Enter to keep flying", W / 2, 376);
  } else if (S.mode === "over" || S.mode === "landed") {
    ctx.fillStyle = "rgba(6,22,40,.58)"; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.fillStyle = S.mode === "landed" ? "#8ff0b3" : "#ff9a8a";
    ctx.font = "900 58px system-ui, sans-serif";
    ctx.fillText(S.mode === "landed" ? "Mail delivered! ✉" : "Flight over", W / 2, 268);
    ctx.fillStyle = "#eaf4ff"; ctx.font = "600 24px system-ui, sans-serif";
    ctx.fillText(S.endReason || "", W / 2, 316);
    ctx.font = "800 28px system-ui, sans-serif"; ctx.fillStyle = "#ffd98a";
    ctx.fillText(`Score ${S.score} · Rings ${S.ringIndex}/${AP.RINGS.length} · Parcels ${S.parcels}`, W / 2, 372);
    ctx.fillStyle = "#fff"; ctx.font = "700 23px system-ui, sans-serif";
    ctx.fillText("Press R or Enter to fly again", W / 2, 430);
  }
}

AP.render = function (ctx, S) {
  const cam = makeCam(S);
  drawSky(ctx, S, cam);
  drawSea(ctx, S, cam);
  drawIslands(ctx, S, cam);
  drawProps(ctx, S, cam);
  drawRunway(ctx, S, cam);
  drawRings(ctx, S, cam);
  /* Falling parcels + exhaust / ring-burst particles. */
  for (const p of S.packages) {
    const pr = cam.project(p.x, p.y, p.z);
    if (!pr) continue;
    const s = clamp(pr.s, 0.05, 2.2);
    ctx.fillStyle = "#c99a5b"; ctx.fillRect(pr.x - 13 * s, pr.y - 10 * s, 26 * s, 20 * s);
    ctx.strokeStyle = "#7a5a33"; ctx.lineWidth = 2.4 * s;
    ctx.beginPath(); ctx.moveTo(pr.x - 13 * s, pr.y); ctx.lineTo(pr.x + 13 * s, pr.y);
    ctx.moveTo(pr.x, pr.y - 10 * s); ctx.lineTo(pr.x, pr.y + 10 * s); ctx.stroke();
    ctx.fillStyle = "#fff6e0"; ctx.font = `900 ${Math.max(9, 15 * s)}px system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.fillText("✉", pr.x, pr.y + 5 * s);
  }
  for (const p of S.particles) {
    const pr = cam.project(p.x, p.y, p.z);
    if (!pr) continue;
    ctx.fillStyle = p.color.replace("A", String(clamp(p.life, 0, 1) * 0.85));
    ctx.beginPath(); ctx.arc(pr.x, pr.y, clamp(p.size * pr.s, 1, 16), 0, 6.29); ctx.fill();
  }
  /* Wind streaks rushing past at speed — sells velocity in stills too. */
  if (S.speed > 44) {
    ctx.strokeStyle = `rgba(255,255,255,${clamp((S.speed - 44) / 90, 0.08, 0.4)})`;
    ctx.lineWidth = 2.2; ctx.lineCap = "round";
    const rnd = AP.mulberry(4242);
    for (let i = 0; i < 22; i++) {
      const bx = rnd() * W, by = 90 + rnd() * 430;
      const drift = ((S.t * 620 + i * 173) % 1500) - 110;
      const sx = bx < W / 2 ? W / 2 - drift : W / 2 + drift;
      if (sx < -60 || sx > W + 60) continue;
      const dir = sx < W / 2 ? -1 : 1;
      ctx.beginPath(); ctx.moveTo(sx, by); ctx.lineTo(sx + dir * (26 + S.speed * 0.5), by + 3); ctx.stroke();
    }
  }
  drawPlane(ctx, S, cam);
  /* Soft vignette. */
  const vg = ctx.createRadialGradient(W / 2, H / 2, 380, W / 2, H / 2, 820);
  vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(10,16,34,.42)");
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  if (S.mode !== "title") drawHUD(ctx, S);
  drawOverlay(ctx, S);
};
