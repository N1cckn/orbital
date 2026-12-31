// The stars behind the globe.
//
// These are real stars at their real positions, from the Yale Bright Star Catalogue (about 9,000
// stars, everything visible to the naked eye). The view shows the part of the sky that lies behind
// Earth from where the viewer is looking, so turning the globe turns the sky with it.
// Nothing here is placed by hand or by a random number generator, and this file does no finance.

const RAD = Math.PI / 180;
const TAU = Math.PI * 2;

/** Turn the stored catalogue (four whole numbers per star) into directions in space. */
export function prepareStars(catalogue) {
  const flat = catalogue?.stars ?? [];
  const count = Math.floor(flat.length / 4);
  const stars = new Float32Array(count * 5); // x, y, z, magnitude, temperature
  for (let i = 0; i < count; i++) {
    const ra = (flat[i * 4] / 100) * RAD, dec = (flat[i * 4 + 1] / 100) * RAD;
    stars[i * 5] = Math.cos(dec) * Math.cos(ra);
    stars[i * 5 + 1] = Math.cos(dec) * Math.sin(ra);
    stars[i * 5 + 2] = Math.sin(dec);
    stars[i * 5 + 3] = flat[i * 4 + 2] / 100;
    stars[i * 5 + 4] = flat[i * 4 + 3] * 100;
  }
  return stars;
}

/** A star's color from its surface temperature: cool stars are orange, hot stars blue-white. */
function starColor(kelvin) {
  if (!kelvin) return [236, 240, 255];
  const t = Math.max(0, Math.min(1, (kelvin - 3000) / 9000));
  const cool = [255, 196, 150], mid = [255, 246, 236], hot = [176, 202, 255];
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  return t < 0.33 ? mix(cool, mid, t / 0.33) : mix(mid, hot, (t - 0.33) / 0.67);
}

/**
 * Draw the sky.
 * @param view  { right, up, toward }: the viewer's axes as unit vectors in the stars' own frame.
 *              "toward" points from Earth to the viewer, so the stars drawn are those behind Earth.
 * @param center  [x, y] the point on screen directly behind Earth's center
 */
export function drawSky(ctx, width, height, stars, view, center) {
  ctx.clearRect(0, 0, width, height);
  if (!stars?.length) return;
  const { right, up, toward } = view;
  const focal = 0.72 * Math.max(width, height); // sets how wide a slice of sky is shown
  const [cx, cy] = center;
  for (let i = 0; i < stars.length; i += 5) {
    const x = stars[i], y = stars[i + 1], z = stars[i + 2];
    const depth = -(x * toward[0] + y * toward[1] + z * toward[2]);
    if (depth < 0.25) continue; // behind the viewer or too far to the side
    const sx = cx + (focal * (x * right[0] + y * right[1] + z * right[2])) / depth;
    const sy = cy - (focal * (x * up[0] + y * up[1] + z * up[2])) / depth;
    if (sx < -4 || sy < -4 || sx > width + 4 || sy > height + 4) continue;
    const magnitude = stars[i + 3];
    const bright = Math.max(0, Math.min(1, (7.6 - magnitude) / 8.2)); // 0 = faintest listed, 1 = Sirius
    const radius = 0.42 + 1.5 * bright ** 2.0;
    const [r, g, b] = starColor(stars[i + 4]);
    if (bright > 0.62) { // the few brightest stars get a soft halo
      const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, radius * 4.5);
      halo.addColorStop(0, `rgba(${r},${g},${b},0.34)`);
      halo.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(sx, sy, radius * 4.5, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = `rgba(${r},${g},${b},${(0.32 + 0.68 * bright ** 1.2).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(sx, sy, radius, 0, TAU); ctx.fill();
  }
}
