// The interactive globe: Earth as NASA photographed it, with each company's satellites.
//
// Everything drawn here is real and is placed by calculation, not by hand:
//   - Satellite positions come from real orbital elements (data/satellites.json, from CelesTrak)
//     run through SGP4, the standard orbit model. They are calculated positions, not a live feed.
//   - Day and night come from the Sun's actual position at the moment being shown (js/astro.js).
//   - The stars are the real sky behind Earth (js/sky.js, Yale Bright Star Catalogue).
// To make the motion visible the clock runs faster than real time (TIME_SPEED), starting from
// the real positions at the moment the page opened. The page says so.
//
// Three layers are stacked: stars at the back, Earth in the middle (drawn by the graphics card,
// js/earth-gl.js), satellites on top. If the graphics card route is not available, Earth is
// drawn here as a plain map instead.

import { json2satrec, propagate, gstime } from '../vendor/satellite.min.js';
import { drawSky, prepareStars } from './sky.js';
import { sunDirection } from './astro.js';
import { createEarth } from './earth-gl.js';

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

const TRAIL_POINTS = 12;        // how many past positions each satellite's trail keeps
const TRAIL_STEP_MS = 25000;    // spacing between them, in shown time (so a trail covers 5 minutes)

/** Mix a "#rrggbb" color toward white. */
function lighten(hex, amount) {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${v.map((c) => Math.round(c + (255 - c) * amount)).join(',')})`;
}
const withAlpha = (hex, a) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;

/** A satellite as a small point of light: bright core, soft glow, and a dark edge so it reads over bright cloudless land or ice. */
function makeSprite(color, scale) {
  const size = 28;
  const c = document.createElement('canvas');
  c.width = c.height = Math.round(size * scale);
  const g = c.getContext('2d');
  g.scale(scale, scale);
  const mid = size / 2;
  let grad = g.createRadialGradient(mid, mid, 2.2, mid, mid, 6.2);
  grad.addColorStop(0, 'rgba(0,0,0,0.60)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.beginPath(); g.arc(mid, mid, 6.2, 0, TAU); g.fill();
  grad = g.createRadialGradient(mid, mid, 1.2, mid, mid, 9);
  grad.addColorStop(0, withAlpha(color, 0.55)); grad.addColorStop(1, withAlpha(color, 0));
  g.fillStyle = grad; g.beginPath(); g.arc(mid, mid, 9, 0, TAU); g.fill();
  g.fillStyle = color; g.beginPath(); g.arc(mid, mid, 2.5, 0, TAU); g.fill();
  g.fillStyle = lighten(color, 0.62); g.beginPath(); g.arc(mid, mid, 1.35, 0, TAU); g.fill();
  return c;
}

/**
 * @param canvas   the top <canvas>: satellites are drawn on it and it takes the mouse and keyboard
 * @param groups   [{ ticker, color, sats: [orbital elements] }]
 * @param options  { onPick(ticker, satelliteName), startRunning, stage: element the globe is
 *                   centered in, skyCanvas, earthCanvas, stars (catalogue), textures(size) }
 */
export async function createGlobe(canvas, groups, { onPick = () => {}, startRunning = true, stage = null, confineToStage = null, skyCanvas = null, earthCanvas = null, stars = null, textures = null } = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas is not available');
  const skyCtx = skyCanvas?.getContext('2d') ?? null;
  const starList = stars ? prepareStars(stars) : null;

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

  // --- Earth from NASA photographs, if the graphics card can do it ---------------------------
  let earth = earthCanvas ? createEarth(earthCanvas) : null;
  if (earth && textures) {
    try {
      const [day, night] = await Promise.all([loadImage(textures('day', '2k')), loadImage(textures('night', '2k'))]);
      earth.setImage('land', landImg);
      earth.setImage('day', day);
      earth.setImage('night', night);
    } catch (err) {
      console.warn('Earth photographs could not load, drawing a plain map instead:', err.message);
      earth.destroy(); earth = null;
    }
  }
  if (!earth && earthCanvas) earthCanvas.hidden = true;

  // --- satellites -------------------------------------------------------------------------
  const sats = [];
  groups.forEach((g, gi) => {
    for (const el of g.sats) {
      try { sats.push({ rec: json2satrec(el), name: el.OBJECT_NAME, group: gi, x: 0, y: 0, depth: 0, visible: false, px: 0, py: 0, pz: 0, ok: false, trail: new Float32Array(TRAIL_POINTS * 3) }); } catch { /* skip a bad record */ }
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
  let globeCanvas = null, gctx = null, globeImage = null, D = 0;
  let mapRow = null, mapLon = null, mapShade = null, mapAlpha = null, mapIndex = null, mapTilt = null;
  let frame = 0, last = 0, destroyed = false;
  let skyKey = '', sprites = [], trailCount = 0, trailTime = 0;
  // Earth turns slowly (about two pixels a second), so its picture is refreshed about 14 times a
  // second while the satellites move every frame. On a computer with no graphics card Earth is
  // slow to draw; if a refresh holds up the next frame, Earth is drawn with fewer pixels.
  const EARTH_REFRESH_MS = 70;
  let earthScale = 1, earthDrawnAt = -1e9, earthJustDrawn = false, earthSlow = 0;
  let confined = false, stageTop = 0, stageBottom = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = Math.max(1, Math.round(rect.width)); height = Math.max(1, Math.round(rect.height));
    canvas.width = width * dpr; canvas.height = height * dpr;
    // The globe is centered in the "stage": the part of the page left free of text.
    const s = (stage ?? canvas).getBoundingClientRect();
    cx = s.left - rect.left + s.width / 2;
    cy = s.top - rect.top + s.height / 2;
    // On a phone the globe sits between blocks of text. There it is kept inside its own space,
    // so no satellite is drawn over the words above or below it.
    confined = Boolean(confineToStage?.());
    stageTop = s.top - rect.top; stageBottom = stageTop + s.height;
    R = Math.max(40, Math.round(Math.min(s.width, s.height) / 2 / (confined ? 1.22 : 1.16)));
    if (skyCanvas) { skyCanvas.width = width * dpr; skyCanvas.height = height * dpr; }
    skyKey = '';
    sprites = groups.map((g) => makeSprite(g.color, dpr));
    if (!earth) {
      D = Math.min(Math.round(R * 2 * dpr), 760);
      globeCanvas = document.createElement('canvas');
      globeCanvas.width = D; globeCanvas.height = D;
      gctx = globeCanvas.getContext('2d');
      globeImage = gctx.createImageData(D, D);
      mapTilt = null;
    }
  }

  /** The viewer's axes. "turned" is how far Earth has rotated: pass 0 for the stars' frame. */
  function axes(turned) {
    const a = yaw - turned, ct = Math.cos(tilt), st = Math.sin(tilt), ca = Math.cos(a), sa = Math.sin(a);
    return { right: [-sa, ca, 0], up: [-ca * st, -sa * st, ct], toward: [ca * ct, sa * ct, st] };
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

  /** Where one satellite is at a given moment, already scaled to the compressed display height. */
  function positionAt(s, date, out, at) {
    const pv = propagate(s.rec, date);
    const p = pv && pv.position;
    if (!p || !Number.isFinite(p.x)) return false;
    const dist = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
    const f = displayRadius(dist) / dist;
    out[at] = p.x * f; out[at + 1] = p.y * f; out[at + 2] = p.z * f;
    return true;
  }

  /** Fill every trail with where the satellite really was over the minutes before now. */
  function fillTrails() {
    for (let k = 0; k < TRAIL_POINTS; k++) {
      const date = new Date(simTime - (TRAIL_POINTS - k) * TRAIL_STEP_MS);
      for (const s of sats) if (!positionAt(s, date, s.trail, k * 3)) { s.trail[k * 3] = NaN; }
    }
    trailCount = TRAIL_POINTS;
    trailTime = simTime;
  }

  const here = new Float32Array(3);
  function placeSatellites(date) {
    const cy_ = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
    // Every 30 seconds of shown time, each trail drops its oldest point and keeps the newest.
    const addPoint = simTime - trailTime >= TRAIL_STEP_MS;
    if (addPoint) trailTime = simTime;
    for (const s of sats) {
      s.ok = positionAt(s, date, here, 0);
      if (!s.ok) { s.visible = false; continue; }
      s.px = here[0]; s.py = here[1]; s.pz = here[2];
      if (addPoint) { s.trail.copyWithin(0, 3); s.trail.set(here, (TRAIL_POINTS - 1) * 3); }
      const x1 = s.px * cy_ + s.py * sy, sx = -s.px * sy + s.py * cy_;
      const su = -x1 * st + s.pz * ct;
      s.depth = x1 * ct + s.pz * st;
      s.visible = !(s.depth < 0 && sx * sx + su * su < 1); // hidden only when directly behind Earth
      s.x = cx + sx * R; s.y = cy - su * R;
    }
  }

  /** The path each satellite has just flown, fading toward its tail. */
  function drawTrails() {
    const cy_ = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
    const n = trailCount;
    ctx.lineCap = 'round';
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi];
      const isSelected = selected === g.ticker;
      const strength = selected ? (isSelected ? 0.85 : 0.07) : g.sats.length > 200 ? 0.30 : g.sats.length > 40 ? 0.42 : 0.6;
      ctx.strokeStyle = g.color;
      ctx.lineWidth = (isSelected ? 1.5 : 1.1) * Math.max(0.7, Math.min(1, R / 330));
      for (let k = 0; k < n; k++) {
        ctx.globalAlpha = strength * ((k + 1) / n) ** 2.1;
        ctx.beginPath();
        for (const s of sats) {
          if (s.group !== gi || !s.ok) continue;
          const t = s.trail, a = k * 3;
          const ax = t[a], ay = t[a + 1], az = t[a + 2];
          if (ax !== ax) continue; // no position was available for that moment
          const last_ = k === n - 1;
          const bx = last_ ? s.px : t[a + 3], by = last_ ? s.py : t[a + 4], bz = last_ ? s.pz : t[a + 5];
          if (bx !== bx) continue;
          const a1 = ax * cy_ + ay * sy, asx = -ax * sy + ay * cy_, asu = -a1 * st + az * ct;
          if (a1 * ct + az * st < 0 && asx * asx + asu * asu < 1) continue; // behind Earth
          const b1 = bx * cy_ + by * sy, bsx = -bx * sy + by * cy_, bsu = -b1 * st + bz * ct;
          if (b1 * ct + bz * st < 0 && bsx * bsx + bsu * bsu < 1) continue;
          ctx.moveTo(cx + asx * R, cy - asu * R);
          ctx.lineTo(cx + bsx * R, cy - bsu * R);
        }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawSatellites() {
    const small = Math.max(0.6, Math.min(1, R / 330)); // smaller dots on a smaller globe
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi];
      const isSelected = selected === g.ticker;
      const dimmed = selected && !isSelected;
      const scale = (g.sats.length > 200 ? 0.62 : g.sats.length > 40 ? 0.82 : 1.15) * (isSelected ? 1.3 : 1) * small;
      const sprite = sprites[gi];
      for (const pass of [0, 1]) { // far side first (smaller and fainter), then near side
        const size = 28 * scale * (pass === 0 ? 0.8 : 1), half = size / 2;
        ctx.globalAlpha = (pass === 0 ? 0.5 : 1) * (dimmed ? 0.22 : 1);
        for (const s of sats) {
          if (s.group !== gi || !s.visible || (s.depth < 0 ? 0 : 1) !== pass) continue;
          ctx.drawImage(sprite, s.x - half, s.y - half, size, size);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function render(now = performance.now(), refreshEarth = true) {
    const date = new Date(simTime);
    const gmst = gstime(date);
    if (yaw == null) {
      // Start with the Sun off to the left, so most of the face is in daylight and the right-hand
      // edge is in night: places roll from day into evening and their lights come on.
      const sun = sunDirection(date);
      yaw = Math.atan2(sun[1], sun[0]) + 0.92;
    }
    if (!trailCount) fillTrails();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Stars: only redrawn when the view turns or the window changes size.
    if (skyCtx && starList) {
      const key = `${yaw.toFixed(4)}|${tilt.toFixed(4)}|${width}|${height}|${cx}|${cy}`;
      if (key !== skyKey) {
        skyKey = key;
        skyCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawSky(skyCtx, width, height, starList, axes(0), [cx, cy]);
        // Stars directly behind Earth are hidden by it.
        skyCtx.globalCompositeOperation = 'destination-out';
        skyCtx.beginPath(); skyCtx.arc(cx, cy, R, 0, TAU); skyCtx.fill();
        skyCtx.globalCompositeOperation = 'source-over';
      }
    }

    if (earth && !earth.isLost()) {
      if (refreshEarth || now - earthDrawnAt >= EARTH_REFRESH_MS) {
      earthDrawnAt = now; earthJustDrawn = true;
      const view = axes(gmst), inSpace = axes(0), sun = sunDirection(date);
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      earth.draw({
        width: Math.round(canvas.width * earthScale), height: Math.round(canvas.height * earthScale),
        cx: cx * dpr * earthScale, cy: cy * dpr * earthScale, radius: R * dpr * earthScale,
        right: view.right, up: view.up, toward: view.toward,
        sun: [dot(sun, inSpace.right), dot(sun, inSpace.up), dot(sun, inSpace.toward)],
      });
      }
    } else {
      if (earthCanvas && !earthCanvas.hidden) { earthCanvas.hidden = true; resize(); }
      // Plain-map fallback: a thin band of atmosphere, then the drawn map.
      const halo = ctx.createRadialGradient(cx, cy, R * 0.98, cx, cy, R * 1.09);
      halo.addColorStop(0, 'rgba(128,168,224,0.22)');
      halo.addColorStop(1, 'rgba(128,168,224,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(cx, cy, R * 1.09, 0, TAU); ctx.fill();
      drawEarth(gmst);
    }
    placeSatellites(date);
    drawTrails();
    drawSatellites();
    if (confined) fadeOutsideStage();
  }

  /** Erase anything drawn above or below the globe's own space, with a soft edge. */
  function fadeOutsideStage() {
    const soft = 18;
    ctx.globalCompositeOperation = 'destination-out';
    for (const [edge, away] of [[stageTop, -1], [stageBottom, 1]]) {
      const fade = ctx.createLinearGradient(0, edge - away * soft, 0, edge);
      fade.addColorStop(0, 'rgba(0,0,0,0)');
      fade.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, Math.min(edge - away * soft, edge), width, soft);
      ctx.fillStyle = '#000';
      if (away < 0) ctx.fillRect(0, 0, width, Math.max(0, edge));
      else ctx.fillRect(0, edge, width, Math.max(0, height - edge));
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function tick(now) {
    if (destroyed) return;
    const gap = last ? now - last : 0;
    const dt = Math.min(100, gap);
    last = now;
    if (earthJustDrawn) {
      earthJustDrawn = false;
      // Only judged while the globe is moving: a single redraw while paused, or a long stall
      // (the tab was in the background), says nothing about how fast this computer can draw.
      if ((running || dragging) && gap > 50 && gap < 400 && earthScale > 0.4) {
        if (++earthSlow >= 3) { earthScale = earthScale > 0.7 ? 0.6 : 0.4; earthSlow = 0; }
      } else earthSlow = 0;
    }
    if (running && !dragging) simTime += dt * TIME_SPEED;
    if (running || dirty) { render(now, dirty || dragging); dirty = false; }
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
  // The page can change height without the window changing size (fonts arriving, a phone's
  // toolbar sliding away). Without this the picture would be stretched to the new height.
  const watcher = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    const rect = canvas.getBoundingClientRect(), s = (stage ?? canvas).getBoundingClientRect();
    const key = `${Math.round(rect.width)}|${Math.round(rect.height)}|${Math.round(s.top - rect.top)}|${Math.round(s.width)}|${Math.round(s.height)}`;
    if (key !== sizeKey) { sizeKey = key; onResize(); }
  }) : null;
  let sizeKey = '';
  watcher?.observe(canvas);
  if (stage) watcher?.observe(stage);

  resize();
  render();
  frame = requestAnimationFrame(tick);

  // On a large, sharp screen, swap in the more detailed photographs once they have downloaded.
  // Phones and ordinary laptop screens cannot show the extra detail, so they skip the download.
  if (earth && textures && earth.maxTextureSize >= 4096 && R * 2 * dpr > 1000 && !navigator.connection?.saveData) {
    for (const slot of ['day', 'night']) {
      loadImage(textures(slot, '4k')).then((img) => { if (!destroyed && earth) { earth.setImage(slot, img); dirty = true; } }).catch(() => {});
    }
  }

  return {
    select(ticker) { selected = ticker; dirty = true; },
    setRunning(on) { running = on; dirty = true; },
    isRunning: () => running,
    /** The moment currently shown, and whether it is the real present. */
    shownTime: () => new Date(simTime),
    count: () => sats.length,
    /** True when Earth is drawn from the NASA photographs (false: plain-map fallback). */
    photographic: () => Boolean(earth && !earth.isLost()),
    destroy() {
      destroyed = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
      watcher?.disconnect();
      earth?.destroy();
    },
  };
}
