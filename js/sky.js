// Background stars for the globe. Decoration only: this file reads no data and does no finance.
// Star positions come from a fixed arithmetic pattern, so the sky is the same on every visit
// and no random number generator is used anywhere on the site.

const frac = (x) => x - Math.floor(x);

export function drawSky(ctx, width, height, color) {
  const count = Math.round((width * height) / 5200);
  ctx.fillStyle = color;
  for (let i = 1; i <= count; i++) {
    const x = frac(i * 0.754877666) * width;   // two irrational step sizes spread the points evenly
    const y = frac(i * 0.569840291) * height;
    const size = 0.4 + frac(i * 0.381966011) * 0.9;
    ctx.globalAlpha = 0.25 + frac(i * 0.618033989) * 0.55;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
