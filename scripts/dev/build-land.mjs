// ONE-OFF developer tool. Not part of the scheduled update.
// Builds assets/land.png, the map of land and sea that is wrapped around the globe.
//
// Source: Natural Earth 1:50m land polygons (public domain), via the "world-atlas" package.
// Run from a folder where the two packages are installed:
//   npm install world-atlas@2 topojson-client@3
//   node /path/to/orbital/scripts/dev/build-land.mjs /path/to/orbital/assets/land.png

import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import path from 'node:path';

const require = createRequire(path.join(process.cwd(), 'x.js'));
const topo = require('world-atlas/land-50m.json');
const { feature } = require('topojson-client');

const W = 2048, H = 1024;
const mask = new Uint8Array(W * H);
const land = feature(topo, topo.objects.land);
const polygons = land.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates));

// Some outlines cross the date line (180 degrees), where longitude jumps from +180 to -180.
// "Unwrap" each ring so its longitudes run on continuously (for example up to 190), and when a
// ring goes all the way round a pole (Antarctica) close it along the bottom of the map.
function unwrap(ring) {
  const out = [[ring[0][0], ring[0][1]]];
  let offset = 0;
  for (let i = 1; i < ring.length; i++) {
    const dx = ring[i][0] - ring[i - 1][0];
    if (dx > 180) offset -= 360; else if (dx < -180) offset += 360;
    out.push([ring[i][0] + offset, ring[i][1]]);
  }
  const first = out[0], last = out[out.length - 1];
  if (Math.abs(last[0] - first[0]) > 180) {
    const pole = first[1] < 0 ? -90.001 : 90.001;
    out.push([last[0], pole], [first[0], pole], [first[0], first[1]]);
  }
  return out;
}

// Scanline fill (even-odd rule) of each polygon on a plain longitude/latitude grid.
for (const raw of polygons) {
  const rings = raw.map(unwrap);
  for (let y = 0; y < H; y++) {
    const lat = 90 - ((y + 0.5) / H) * 180;
    const xs = [];
    for (const ring of rings) {
      for (let i = 0; i < ring.length - 1; i++) {
        const [x1, y1] = ring[i], [x2, y2] = ring[i + 1];
        if ((y1 > lat) !== (y2 > lat)) xs.push(x1 + ((lat - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.ceil(((xs[k] + 180) / 360) * W - 0.5);
      const to = Math.floor(((xs[k + 1] + 180) / 360) * W - 0.5);
      for (let x = from; x <= to; x++) mask[y * W + (((x % W) + W) % W)] = 255;
    }
  }
}

// Write an 8-bit grayscale PNG (white = land, black = sea).
const raw = Buffer.alloc((W + 1) * H);
for (let y = 0; y < H; y++) { raw[y * (W + 1)] = 0; raw.set(mask.subarray(y * W, (y + 1) * W), y * (W + 1) + 1); }
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 0;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
writeFileSync(process.argv[2], png);
console.log(`wrote ${process.argv[2]} (${png.length} bytes, ${(mask.reduce((s, v) => s + (v ? 1 : 0), 0) / mask.length * 100).toFixed(1)}% of grid cells are land)`);
