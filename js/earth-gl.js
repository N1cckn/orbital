// Draws Earth with the graphics card (WebGL).
//
// What you see is real: NASA's Blue Marble photograph for the current month on the sunlit side,
// NASA's Black Marble city lights on the night side, and the line between them placed from the
// Sun's actual position at the moment being shown. The thin blue edge is the atmosphere.
// If the browser has no WebGL, js/globe.js falls back to a plain drawn map instead.

const VERTEX = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uDay, uNight, uLand;
uniform vec2 uCenter;     // center of the globe, in screen pixels
uniform float uRadius;    // radius of the globe, in screen pixels
uniform vec3 uRight, uUp, uToward; // the viewer's axes, in Earth's own (rotating) frame
uniform vec3 uSun;        // direction to the Sun, in the viewer's frame
out vec4 outColor;
const float PI = 3.141592653589793;
const vec3 AIR = vec3(0.30, 0.56, 1.0);

void main() {
  vec2 p = (gl_FragCoord.xy - uCenter) / uRadius;
  float r = length(p);

  // --- outside the disc: the atmosphere seen edge-on ---
  float height = max(r - 1.0, 0.0) / 0.055;
  vec3 limb = vec3(p / max(r, 1e-4), 0.0);
  float limbSun = dot(limb, uSun);
  float lit = smoothstep(-0.35, 0.25, limbSun);
  // warm tint where the edge crosses from day into night (sunrise and sunset)
  float dusk = exp(-pow(limbSun / 0.16, 2.0));
  vec3 airColor = mix(AIR, vec3(1.0, 0.52, 0.26), dusk * 0.55);
  float glow = exp(-height * 3.8) * (0.04 + 0.62 * lit);
  vec4 halo = vec4(airColor * glow, glow);

  if (r >= 1.0) { outColor = halo; return; }

  // --- on the disc: which point of Earth is this pixel? ---
  vec3 n = vec3(p, sqrt(1.0 - r * r));            // surface direction, viewer's frame
  vec3 e = n.x * uRight + n.y * uUp + n.z * uToward; // the same direction in Earth's frame
  float u = atan(e.y, e.x) / (2.0 * PI) + 0.5;
  float v = 0.5 - asin(clamp(e.z, -1.0, 1.0)) / PI;
  // The map wraps around at the date line. Measure how fast it changes on both sides of the
  // wrap and keep the smaller, so no seam shows there.
  float uAlt = fract(u + 0.5);
  float ux = abs(dFdx(u)) < abs(dFdx(uAlt)) ? dFdx(u) : dFdx(uAlt);
  float uy = abs(dFdy(u)) < abs(dFdy(uAlt)) ? dFdy(u) : dFdy(uAlt);
  vec2 gx = vec2(ux, dFdx(v)), gy = vec2(uy, dFdy(v));
  vec2 uv = vec2(u, v);
  vec3 dayTex = textureGrad(uDay, uv, gx, gy).rgb;
  vec3 nightTex = textureGrad(uNight, uv, gx, gy).rgb;
  float ocean = 1.0 - textureGrad(uLand, uv, gx, gy).r;

  float sun = dot(n, uSun);                        // 1 = Sun overhead, 0 = on the horizon
  float day = smoothstep(-0.08, 0.20, sun);

  // sunlit side
  vec3 color = dayTex * (0.035 + 1.22 * pow(clamp(sun, 0.0, 1.0), 0.72)) * day;
  // sunlight glinting off the sea
  vec3 halfway = normalize(uSun + vec3(0.0, 0.0, 1.0));
  float facing = max(dot(n, halfway), 0.0);
  color += vec3(1.0, 0.94, 0.82) * ocean * day * (0.20 * pow(facing, 320.0) + 0.045 * pow(facing, 40.0));

  // night side: the faint land of the night photograph, with its city lights brought up
  float lights = max(max(nightTex.r, max(nightTex.g, nightTex.b)) - 0.20, 0.0);
  // (the curve keeps the biggest cities warm instead of letting them burn out to white)
  vec3 night = nightTex * 0.42 + (1.0 - exp(-vec3(1.0, 0.76, 0.46) * (lights * 2.2 + lights * lights * 3.0)));
  color += night * (1.0 - day);

  // a thin warm band along the line between day and night
  float twilight = exp(-pow(sun / 0.11, 2.0));
  color += vec3(0.95, 0.42, 0.18) * twilight * 0.07;

  // looking through more air toward the edge of the disc
  float edge = pow(1.0 - n.z, 3.2);
  float airLit = smoothstep(-0.30, 0.30, sun);
  color = mix(color, airColor * (0.08 + 0.90 * airLit), edge * 0.50);
  color += AIR * 0.045 * airLit * (1.0 - n.z);

  // blend the last pixel of the disc into the atmosphere so the edge is smooth
  float inside = smoothstep(1.0, 1.0 - 1.5 / uRadius, r);
  outColor = mix(halo, vec4(color, 1.0), inside);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'shader failed to compile');
  return shader;
}

/**
 * @returns null if this browser cannot do it, otherwise
 *   { setImage(slot, image), maxTextureSize, draw(view), destroy() }
 */
export function createEarth(canvas) {
  let gl = null;
  try { gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' }); } catch { gl = null; }
  if (!gl) return null;

  let program;
  try {
    program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'program failed to link');
  } catch (err) {
    console.warn('Earth renderer unavailable:', err.message);
    return null;
  }
  gl.useProgram(program);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  const aPos = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uniform = (name) => gl.getUniformLocation(program, name);
  const U = { center: uniform('uCenter'), radius: uniform('uRadius'), right: uniform('uRight'), up: uniform('uUp'), toward: uniform('uToward'), sun: uniform('uSun') };
  const SLOTS = { day: 0, night: 1, land: 2 };
  const sharper = gl.getExtension('EXT_texture_filter_anisotropic');
  const textures = {};
  for (const [name, unit] of Object.entries(SLOTS)) {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // one black pixel until the real picture arrives
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    gl.uniform1i(uniform({ day: 'uDay', night: 'uNight', land: 'uLand' }[name]), unit);
    textures[name] = texture;
  }
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.clearColor(0, 0, 0, 0);

  let lost = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });

  return {
    maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    isLost: () => lost,
    /** Load a picture into one of the three slots: 'day', 'night' or 'land'. */
    setImage(slot, image) {
      if (lost) return;
      gl.activeTexture(gl.TEXTURE0 + SLOTS[slot]);
      gl.bindTexture(gl.TEXTURE_2D, textures[slot]);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (sharper) gl.texParameterf(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(sharper.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    },
    /**
     * @param view { width, height (canvas pixels), cx, cy, radius (canvas pixels, y down),
     *               right, up, toward (Earth frame), sun (viewer frame) }
     */
    draw({ width, height, cx, cy, radius, right, up, toward, sun }) {
      if (lost) return;
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      // Only the square around the globe (plus its atmosphere) needs drawing.
      const reach = radius * 1.14;
      const x0 = ((cx - reach) / width) * 2 - 1, x1 = ((cx + reach) / width) * 2 - 1;
      const y0 = 1 - ((cy + reach) / height) * 2, y1 = 1 - ((cy - reach) / height) * 2;
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([x0, y0, x1, y0, x0, y1, x1, y1]), gl.DYNAMIC_DRAW);
      gl.uniform2f(U.center, cx, height - cy);
      gl.uniform1f(U.radius, radius);
      gl.uniform3fv(U.right, right);
      gl.uniform3fv(U.up, up);
      gl.uniform3fv(U.toward, toward);
      gl.uniform3fv(U.sun, sun);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    destroy() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
