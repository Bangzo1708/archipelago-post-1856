"use strict";
/* Archipelago Post — world data: islands, villages, mail route, runway.
   Coordinates are metres: x east, z north, y altitude above the sea. */
const AP = window.AP = window.AP || {};

AP.mulberry = function (seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/* Each island: centre, radius, peak height, name, village flag, hue shift. */
AP.ISLANDS = [
  { x: 0,     z: -900,  r: 520, peak: 60,  name: "Home Cay",    village: true,  hue: 0 },
  { x: -650,  z: 350,   r: 430, peak: 150, name: "Turtle Isle", village: false, hue: 14 },
  { x: 700,   z: 800,   r: 560, peak: 210, name: "Mount Sari",  village: true,  hue: -10 },
  { x: -250,  z: 1650,  r: 480, peak: 120, name: "Palm Harbor", village: true,  hue: 8 },
  { x: 950,   z: 2100,  r: 430, peak: 260, name: "Kite Peak",   village: false, hue: -18 },
  { x: -1100, z: 2600,  r: 600, peak: 180, name: "Lantern Bay", village: true,  hue: 20 },
  { x: 250,   z: 3300,  r: 520, peak: 20,  name: "Post Office Isle", village: true, hue: 4 },
  { x: 1500,  z: 900,   r: 380, peak: 130, name: "Gull Rock",   village: false, hue: 0 },
  { x: -1700, z: 900,   r: 460, peak: 170, name: "Coral Head",  village: false, hue: 24 },
  { x: 300,   z: -2100, r: 640, peak: 140, name: "South Reef",  village: false, hue: -6 },
];

/* Irregular coastline ring for an island, generated once from its name. */
AP.coast = function (isle) {
  if (isle._coast) return isle._coast;
  let seed = 7;
  for (const ch of isle.name) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = AP.mulberry(seed), pts = [], n = 26;
  const wob = [];
  for (let i = 0; i < n; i++) wob.push(0.78 + rnd() * 0.4);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = isle.r * (wob[i] * 0.6 + wob[(i + 1) % n] * 0.4);
    pts.push({ x: isle.x + Math.cos(a) * rr, z: isle.z + Math.sin(a) * rr });
  }
  isle._coast = pts;
  return pts;
};

/* Scenery props (palms, houses, lighthouse, boats) scattered deterministically. */
AP.props = function () {
  if (AP._props) return AP._props;
  const rnd = AP.mulberry(20261219), list = [];
  for (const isle of AP.ISLANDS) {
    const trees = Math.round(isle.r / 16);
    for (let i = 0; i < trees; i++) {
      const a = rnd() * Math.PI * 2, d = isle.r * (0.25 + rnd() * 0.62);
      const px = isle.x + Math.cos(a) * d, pz = isle.z + Math.sin(a) * d;
      if (Math.abs(px - 250) < 105 && pz > 3000 && pz < 3920) continue; /* keep the strip clear */
      list.push({ kind: "palm", x: px, z: pz,
                  s: 0.8 + rnd() * 0.7, lean: (rnd() - 0.5) * 0.5 });
    }
    if (isle.village) {
      const homes = 7 + Math.floor(rnd() * 6);
      for (let i = 0; i < homes; i++) {
        const a = rnd() * Math.PI * 2, d = isle.r * (0.35 + rnd() * 0.4);
        const hx = isle.x + Math.cos(a) * d, hz = isle.z + Math.sin(a) * d;
        if (Math.abs(hx - 250) < 120 && hz > 3000 && hz < 3920) continue;
        list.push({ kind: "house", x: hx, z: hz,
                    s: 0.8 + rnd() * 0.8, roof: ["#c8553d", "#e07a4f", "#9c6644", "#588157"][Math.floor(rnd() * 4)] });
      }
    }
  }
  list.push({ kind: "lighthouse", x: -330, z: 1380, s: 1.5 });
  list.push({ kind: "lighthouse", x: 480, z: 3050, s: 1.3 });
  for (let i = 0; i < 9; i++)
    list.push({ kind: "boat", x: (rnd() - 0.5) * 3200, z: rnd() * 4200 - 600, s: 0.8 + rnd() * 0.9, a: rnd() * 6.28 });
  AP._props = list;
  return list;
};

/* Terrain height (m) at a point — smooth cone per island, sea = 0. */
AP.groundHeight = function (x, z) {
  let h = 0;
  for (const isle of AP.ISLANDS) {
    const d = Math.hypot(x - isle.x, z - isle.z);
    if (d < isle.r) {
      const t = 1 - d / isle.r;
      h = Math.max(h, isle.peak * t * t * (3 - 2 * t) + 4 * t);
    }
  }
  return h;
};

/* The mail route: golden rings to thread, then the Post Office Isle runway. */
AP.RINGS = [
  { x: 60,   z: 250,  y: 210, label: "Turtle Gate" },
  { x: 520,  z: 950,  y: 300, label: "Mount Sari Ring" },
  { x: -180, z: 1500, y: 230, label: "Palm Harbor Ring" },
  { x: 620,  z: 2150, y: 360, label: "Kite Peak Ring" },
  { x: -700, z: 2650, y: 260, label: "Lantern Bay Ring" },
  { x: 180,  z: 3100, y: 190, label: "Final Approach Ring" },
];
AP.RUNWAY = { x: 250, z: 3450, heading: 0, length: 680, width: 72, y: 14 };
AP.START = { x: 0, z: -1250, y: 260, heading: 0.06, speed: 52 };

/* Total mail-route length in metres (start → rings → runway), for briefings. */
AP.routeLength = function () {
  let total = 0, prev = AP.START;
  for (const stop of [...AP.RINGS, AP.RUNWAY]) {
    total += Math.hypot(stop.x - prev.x, stop.z - prev.z);
    prev = stop;
  }
  return Math.round(total);
};
