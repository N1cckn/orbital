// The interactive globe: Earth with real coastlines and each company's satellites.
//
// Satellite positions are calculated from real orbital elements (data/satellites.json, from
// CelesTrak) using SGP4, the standard orbit model. They are calculated positions, not a live feed.
// To make the motion visible the clock runs faster than real time (TIME_SPEED), starting from the
// real positions at the moment the page opened. Both facts are stated on the page.

import { json2satrec, propagate, gstime } from '../vendor/satellite.min.js';
import { drawSky } from './sky.js';

export const TIME_SPEED = 60; // one real second shows one minute of orbit
const EARTH_RADIUS_KM = 6371;
const TAU = Math.PI * 2;
const MAX_TILT = 1.3;

/**
 * Where to draw a satellite, in Earth radii from the center. Heights are compressed: a GPS
 * satellite really flies about 20,000 km up (more than three Earth radii above the surface),
 * which would not fit on screen next to satellites 500 km up.
 */
export function displayRadius(distanceKm) {
  const height = Math.max(0, distanceKm - EARTH_RADIUS_KM);
  return 1 + 0.5 * Math.log10(1 + height / 637.1);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${src}`));
    img.src = src;
  });
}

const SHAPE_DRAW = {
  circle: (c, x, y, r) => { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); },
  square: (c, x, y, r) => { c.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8); },
  diamond: (c, x, y, r) => { const k = r * 1.25; c.moveTo(x, y - k); c.lineTo(x + k, y); c.lineTo(x, y + k); c.lineTo(x - k, y); c.closePath(); },
  triangle: (c, x, y, r) => { const k = r * 1.3; c.moveTo(x, y - k); c.lineTo(x + k, y + k * 0.85); c.lineTo(x - k, y + k * 0.85); c.closePath(); },
  plus: (c, x, y, r) => { const k = r * 1.3, t = r * 0.5; c.rect(x - t, y - k, t * 2, k * 2); c.rect(x - k, y - t, k * 2, t * 2); },
};

/**
 * @param canvas   the <canvas> to draw on
 * @param groups   [{ ticker, color, shape, sats: [orbital elements] }]
 * @param options  { onPick(ticker, satelliteName), startRunning, stage: element the globe is centered in }
 */
export async function createGlobe(canvas, groups, { onPick = () => {}, startRunning = true, stage = null } = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas is not available');

  // --- land map ---------------------------------------------------------------------------
  const landImg = await loadImage('assets/land.png');
  const LW = landImg.naturalWidth, LH = landImg.naturalHeight;
  const landCanvas = document.createElement('canvas');
  landCanvas.width = LW; landCanvas.height = LH;
  const lctx = landCanvas.getContext('2d', { willReadFrequently: true });
  lctx.drawImage(landImg, 0, 0);
  const rgba = lctx.getImageData(0, 0, LW, LH).data;
  const land = new Uint8Array(LW * LH);
  for (let i = 0; i < land.length; i++) land[i] = rgba[i * 4] > 127 ? 1 : 0;

  // --- satellites -------------------------------------------------------------------------
  const sats = [];
  groups.forEach((g, gi) => {
    for (const el of g.sats) {
      try { sats.push({ rec: json2satrec(el), name: el.OBJECT_NAME, group: gi, x: 0, y: 0, depth: 0, visible: false }); } catch { /* skip a bad record */ }
    }
  });

  // --- state ------------------------------------------------------------------------------
  const startTime = Date.now();
  let simTime = startTime;       // the moment being shown
  let running = startRunning;
  let yaw = null;                // which meridian of the sky faces the viewer (radians)
  let tilt = 0.38;               // how far the view is raised toward the north pole
  let selected = null;           // ticker
  let width = 0, height = 0, dpr = 1, cx = 0, cy = 0, R = 0;
  let sky = null, globeCanvas = null, gctx = null, globeImage = null, D = 0;
  let mapRow = null, mapLon = null, mapShade = null, mapAlpha = null, mapIndex = null, mapTilt = null;
  let frame = 0, last = 0, destroyed = false;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = Math.max(1, Math.round(rect.width)); height = Math.max(1, Math.round(rect.height));
    canvas.width = width * dpr; canvas.height = height * dpr;
    // The globe is centered in the "stage": the part of the page left free of text.
    const s = (stage ?? canvas).getBoundingClientRect();
    cx = s.left - rect.left + s.width / 2;
    cy = s.top - rect.top + s.height / 2;
    R = Math.max(40, Math.round(Math.min(s.width, s.height) / 2 / 1.3));
    sky = document.createElement('canvas');
    sky.width = canvas.width; sky.height = canvas.height;
    const sctx = sky.getContext('2d');
    sctx.scale(dpr, dpr);
    drawSky(sctx, width, height, '#c9d4ea');
    D = Math.min(Math.round(R * 2 * dpr), 760);
    globeCanvas = document.createElement('canvas');
    globeCanvas.width = D; globeCanvas.height = D;
    gctx = globeCanvas.getContext('2d');
    globeImage = gctx.createImageData(D, D);
    mapTilt = null;
  }

  // For every pixel of the globe, work out once which latitude and (relative) longitude it shows.
  function buildMap() {
    const n = D * D;
    mapRow = new Int32Array(n); mapLon = new Float32Array(n); mapShade = new Float32Array(n); mapAlpha = new Uint8Array(n);
    const index = [];
    const ct = Math.cos(tilt), st = Math.sin(tilt), half = D / 2;
    for (let j = 0; j < D; j++) {
      for (let i = 0; i < D; i++) {
        const nx = (i + 0.5 - half) / half, ny = -(j + 0.5 - half) / half;
        const r2 = nx * nx + ny * ny;
        if (r2 >= 1) continue;
        const depth = Math.sqrt(1 - r2);
        const x1 = depth * ct - ny * st, z1 = depth * st + ny * ct;
        const k = j * D + i;
        mapRow[k] = Math.min(LH - 1, Math.floor(((Math.PI / 2 - Math.asin(z1)) / Math.PI) * LH)) * LW;
        mapLon[k] = (Math.atan2(nx, x1) / TAU) * LW;
        const light = Math.max(0, -0.42 * nx + 0.4 * ny + 0.81 * depth); // soft light from the upper left
        mapShade[k] = 0.42 + 0.58 * light;
        mapAlpha[k] = Math.round(255 * Math.min(1, (1 - Math.sqrt(r2)) * half));
        index.push(k);
      }
    }
    mapIndex = Int32Array.from(index);
    mapTilt = tilt;
  }

  function drawEarth(gmst) {
    if (mapTilt !== tilt) buildMap();
    const data = globeImage.data;
    // Earth-fixed longitude = direction in the sky - how far Earth has turned.
    const offset = (((yaw - gmst + Math.PI) / TAU) * LW) % LW;
    for (let q = 0; q < mapIndex.length; q++) {
      const k = mapIndex[q];
      let tx = Math.floor(mapLon[k] + offset) % LW;
      if (tx < 0) tx += LW;
      const s = mapShade[k], p = k * 4;
      if (land[mapRow[k] + tx]) { data[p] = 84 * s; data[p + 1] = 102 * s; data[p + 2] = 124 * s; }
      else { data[p] = 16 * s; data[p + 1] = 32 * s; data[p + 2] = 58 * s; }
      data[p + 3] = mapAlpha[k];
    }
    gctx.putImageData(globeImage, 0, 0);
    ctx.drawImage(globeCanvas, cx - R, cy - R, R * 2, R * 2);
  }

  function placeSatellites(date, gmst) {
    const cy_ = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
    for (const s of sats) {
      const pv = propagate(s.rec, date);
      const p = pv && pv.position;
      if (!p || !Number.isFinite(p.x)) { s.visible = false; continue; }
      const x1 = p.x * cy_ + p.y * sy, y1 = -p.x * sy + p.y * cy_;
      const depth = x1 * ct + p.z * st, up = -x1 * st + p.z * ct;
      const dist = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
      const f = displayRadius(dist) / dist;
      const sx = y1 * f, su = up * f;
      s.depth = depth * f;
      s.visible = !(depth < 0 && sx * sx + su * su < 1); // hidden only when directly behind Earth
      s.x = cx + sx * R; s.y = cy - su * R;
    }
  }

  function drawSatellites() {
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi];
      const isSelected = selected === g.ticker;
      const dimmed = selected && !isSelected;
      const big = g.sats.length <= 40;
      const size = (big ? (isSelected ? 4.4 : 3.6) : isSelected ? 3 : g.sats.length > 200 ? 1.5 : 2.1) * (width < 600 ? 0.9 : 1);
      const draw = SHAPE_DRAW[size >= 2.6 ? g.shape : 'circle'] ?? SHAPE_DRAW.circle;
      ctx.fillStyle = g.color;
      for (const pass of [0, 1]) { // far side first (fainter), then near side
        ctx.globalAlpha = (pass === 0 ? 0.4 : 1) * (dimmed ? 0.28 : 1);
        ctx.beginPath();
        for (const s of sats) {
          if (s.group !== gi || !s.visible || (s.depth < 0 ? 0 : 1) !== pass) continue;
          draw(ctx, s.x, s.y, size);
        }
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    const date = new Date(simTime);
    const gmst = gstime(date);
    if (yaw == null) yaw = gmst - 1.35; // start facing the Americas
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(sky, 0, 0, width, height);
    // A thin, quiet band of atmosphere.
    const halo = ctx.createRadialGradient(cx, cy, R * 0.98, cx, cy, R * 1.09);
    halo.addColorStop(0, 'rgba(128,168,224,0.22)');
    halo.addColorStop(1, 'rgba(128,168,224,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.09, 0, TAU); ctx.fill();
    drawEarth(gmst);
    placeSatellites(date, gmst);
    drawSatellites();
  }

  function tick(now) {
    if (destroyed) return;
    const dt = last ? Math.min(100, now - last) : 0;
    last = now;
    if (running && !dragging) simTime += dt * TIME_SPEED;
    if (running || dirty) { render(); dirty = false; }
    frame = requestAnimationFrame(tick);
  }

  // --- interaction ------------------------------------------------------------------------
  let dragging = false, dirty = true, moved = 0, px = 0, py = 0;

  function onDown(e) {
    dragging = true; moved = 0; px = e.clientX; py = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
  }
  function onMove(e) {
    if (!dragging) return;
    const dx = e.clientX - px, dy = e.clientY - py;
    px = e.clientX; py = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    yaw -= dx / R;
    tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, tilt + dy / R));
    dirty = true;
  }
  function onUp(e) {
    if (!dragging) return;
    dragging = false;
    if (moved < 6) pick(e);
  }
  function pick(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    let best = null, bestD = 16 * 16;
    for (const s of sats) {
      if (!s.visible) continue;
      const d = (s.x - x) ** 2 + (s.y - y) ** 2;
      if (d < bestD) { bestD = d; best = s; }
    }
    if (best) onPick(groups[best.group].ticker, best.name);
  }
  function onKey(e) {
    const step = 0.12;
    if (e.key === 'ArrowLeft') yaw += step;
    else if (e.key === 'ArrowRight') yaw -= step;
    else if (e.key === 'ArrowUp') tilt = Math.min(MAX_TILT, tilt + step);
    else if (e.key === 'ArrowDown') tilt = Math.max(-MAX_TILT, tilt - step);
    else return;
    e.preventDefault();
    dirty = true;
  }
  const onResize = () => { resize(); dirty = true; };

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', () => { dragging = false; });
  canvas.addEventListener('keydown', onKey);
  window.addEventListener('resize', onResize);

  resize();
  render();
  frame = requestAnimationFrame(tick);

  return {
    select(ticker) { selected = ticker; dirty = true; },
    setRunning(on) { running = on; dirty = true; },
    isRunning: () => running,
    /** The moment currently shown, and whether it is the real present. */
    shownTime: () => new Date(simTime),
    count: () => sats.length,
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
    },
  };
}
