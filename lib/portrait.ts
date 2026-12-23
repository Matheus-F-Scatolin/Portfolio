// WebGL2 renderer for the pencil portrait. Every stroke adds graphite to a
// density sheet, and the paper's tooth decides how much of it shows.
//
// public/portrait-strokes.<hash>.bin holds the strokes in drawing order, 8 bytes
// each, stored as 8 planes (every first byte, then every second byte, ...):
// centre x, y (u16, 1/50 unit), angle (u8, turn/256), length (u8, sqrt scale),
// bow (i8), width index << 4 | weight index.

/** The part of the drawing's sheet that the portrait box shows, in sheet
 *  units. It lines the head up with public/portrait.jpg in the same box. */
export const VIEW = { x: 134.3, y: -24, w: 935.4, h: 1169.25 };

/** First drawing, milliseconds. */
const DRAW = 2200;
const PULL = 260;
export const DRAW_TIME = DRAW + PULL;

/** Eraser radius in sheet units: about 14% of the width across. */
const RADIUS = 64;
/** Redraw of a rubbed spot, seconds: wait, then stroke after stroke. */
const WAIT = 0.4;
const SPREAD = 1.6;
const TOTAL = WAIT + SPREAD + PULL / 1000;

/** How far a rubbed stroke can reach past the rub, sheet units: most of a
 *  stroke at the longest. */
const OVER = 200;

/** Rubbed-out map: one cell per 4 sheet units. */
const CELL = 4;
const MW = Math.ceil(VIEW.w / CELL);
const MH = Math.ceil(VIEW.h / CELL);

const WIDTHS = [0.7, 0.95, 1.2, 1.5, 1.9, 2.4, 3, 3.8, 4.8, 6, 7.5, 9, 1, 1, 1, 1];
const WEIGHTS = [0.03, 0.045, 0.065, 0.09, 0.12, 0.16, 0.21, 0.27, 0.35, 0.45, 0.58, 0.75, 0.95, 1.2, 1.5, 1.9];

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Quick to find the likeness, slower to finish it: cubic-bezier(.3,.12,.72,.9).
function rate(x: number) {
  let lo = 0;
  let hi = 1;
  let u = x;
  for (let i = 0; i < 18; i++) {
    const v = 3 * (1 - u) * (1 - u) * u * 0.3 + 3 * (1 - u) * u * u * 0.72 + u * u * u;
    if (v < x) lo = u;
    else hi = u;
    u = (lo + hi) / 2;
  }
  return 3 * (1 - u) * (1 - u) * u * 0.12 + 3 * (1 - u) * u * u * 0.9 + u * u * u;
}

const N = 256;
/** White noise, 256 x 256, always the same. */
function makeNoise() {
  let r = 7;
  return new Uint8Array(N * N).map(() => ((r = (r * 16807) % 2147483647) / 2147483647) * 255);
}

const STROKE_VS = `#version 300 es
precision highp float; precision highp sampler2D;
layout(location=0) in vec2 c; layout(location=1) in vec2 al; layout(location=2) in float bw; layout(location=3) in float st;
uniform float W[16], A[16], S, base, t0, t1; uniform vec4 view, live; uniform sampler2D when, rubbed;
flat out vec4 g; flat out vec3 k; out vec2 q;
void main(){
  int s = int(st + .5); float a = al.x * 6.2831853 / 256., len = al.y * al.y * 200. / 65025., bend = bw * .16, w = W[s >> 4], h = w * .5 + abs(bend) + 2. / S;
  int i = int(base) + gl_InstanceID; vec2 ts = texelFetch(when, ivec2(i & 255, i >> 8), 0).rg;
  vec2 dir = vec2(cos(a), sin(a)), mid = c * .02;
  bool skip;
#ifdef REDRAW
  // A stroke answers to the rubber as a whole, at a point of its own along it, and
  // some give way sooner than others: the edge of a rub is made of loose strokes.
  float n = fract(float(i) * .61803399), m = fract(float(i) * .75487767);
  vec2 far = abs(dir) * len * .5 + h, hit = textureLod(rubbed, (mid + dir * len * (m - .5) - view.xy) / view.zw, 0.).rg;
  float r = clamp((t1 - hit.g - ${WAIT} - ts.g * ${SPREAD}) / ${PULL / 1000}, 0., 1.);
  skip = any(lessThan(mid + far, live.xy)) || any(greaterThan(mid - far, live.zw));
  k = vec3(1. - (1. - r) * (1. - r), 1. - smoothstep(-.12, .12, hit.r - .14 - .6 * n), .5 / S);
  skip = skip || (k.x == 0. && k.y == 0.);
#else
  vec2 r = clamp((vec2(t0, t1) - ts.r) / ${PULL}., 0., 1.); r = 1. - (1. - r) * (1. - r);   // the slice of this stroke pulled since last frame
  skip = r.x == r.y; k = vec3(r, .5 / S);
#endif
  vec2 p = vec2((gl_VertexID & 1) == 0 ? -.5 : .5, (gl_VertexID & 2) == 0 ? -h : h); q = vec2(p.x + .5, p.y);
  p.x *= len; p = mid + mat2(dir.x, dir.y, -dir.y, dir.x) * p;
  g = vec4(len, bend, w * .5, A[s & 15]);
  gl_Position = skip ? vec4(2., 2., 2., 1.) : vec4((p - view.xy) / view.zw * 2. - 1., 0., 1.);
}`;

const STROKE_FS = `#version 300 es
precision highp float; precision highp sampler2D;
flat in vec4 g; flat in vec3 k; in vec2 q; out vec4 o;
void main(){
  float u = q.x, left = 1.;
#ifdef REDRAW
  if (u >= k.x) left = k.y;
  if (left <= 0.) discard;
#else
  if (u < k.x || u >= k.y) discard;
#endif
  float v = q.y - g.y * (4. * u * (1. - u) - .5), sl = g.y * 4. * (1. - 2. * u) / g.x; v = abs(v) / sqrt(1. + sl * sl);
  float pr = smoothstep(0., .16, u) * (1. - .9 * smoothstep(.45, 1., u)), h = g.z * (.55 + .45 * pr);
  o = vec4(left * g.w * pr * (1. - smoothstep(h * .35 - k.z, h + k.z, v)), 0., 0., 1.);
}`;

const SHEET_VS = `#version 300 es
void main(){ gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`;

const SHEET_FS = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D ink, redrawn, tooth; uniform vec2 size; uniform ivec4 live; uniform float css; out vec4 o;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); p.y = int(size.y) - 1 - p.y;                      // sheet y runs down
  float d = texelFetch(ink, p, 0).r; vec2 x = gl_FragCoord.xy / css;
  float fine = texture(tooth, x / 230.).r, t = fine * .62 + texture(tooth, x.yx / 610. + .37).r * .38;   // fine tooth over a slower one
  // What the rubber left and the pencil has put back, over a faint ghost.
  if (all(greaterThanEqual(p, live.xy)) && all(lessThan(p, live.zw))) d = mix(d, texelFetch(redrawn, p, 0).r, .97 - .05 * fine);
  t = clamp((t - .5) * 1.5 + 1., .3, 1.7);
  float a = 1. - exp(-d * mix(t, 1., smoothstep(.6, 3.2, d) * .75)); o = vec4(vec3(31., 30., 32.) / 255. * a, a);
}`;

type Rect = [x0: number, y0: number, x1: number, y1: number];

export type Portrait = {
  /** Fit the canvas to its box and redraw what was there. */
  resize(cssWidth: number, dpr: number): void;
  /** Take the first drawing to `ms` after its start. */
  draw(ms: number): void;
  /** Rub from one point to the next, in fractions of the box. */
  erase(ax: number, ay: number, bx: number, by: number): void;
  /** Advance the redraw by `seconds`. False once the drawing is whole again. */
  heal(seconds: number): boolean;
  dispose(): void;
};

/** Null when the browser cannot do it: the caller shows the still image. */
export function createPortrait(canvas: HTMLCanvasElement, strokes: Uint8Array): Portrait | null {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true });
  if (!gl || gl.isContextLost()) return null;
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;

  const count = strokes.length >> 3;

  /* ---- programs, textures ---- */
  const program = (vs: string, fs: string, define = '') => {
    const p = gl.createProgram();
    if (!p) return null;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source.replace('\n', `\n${define}\n`));
      gl.compileShader(shader);
      gl.attachShader(p, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    const at: Record<string, WebGLUniformLocation | null> = {};
    return { p, u: (name: string) => (at[name] ??= gl.getUniformLocation(p, name)) };
  };
  const pencil = program(STROKE_VS, STROKE_FS);
  const again = program(STROKE_VS, STROKE_FS, '#define REDRAW');
  const sheet = program(SHEET_VS, SHEET_FS);
  if (!pencil || !again || !sheet) return null;
  // Asked only once all three are on their way, so the browser can build them side by side.
  if ([pencil, again, sheet].some((s) => !gl.getProgramParameter(s.p, gl.LINK_STATUS))) return null;

  const INK = 0;
  const REDRAWN = 1;
  const RUBBED = 2;
  const WHEN = 3;
  const TOOTH = 4;
  const texture = (unit: number, filter: number, wrap: number) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  };
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const inkTex = texture(INK, gl.NEAREST, gl.CLAMP_TO_EDGE);
  const redrawnTex = texture(REDRAWN, gl.NEAREST, gl.CLAMP_TO_EDGE);
  const inkFbo = gl.createFramebuffer();
  const redrawnFbo = gl.createFramebuffer();

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, strokes, gl.STATIC_DRAW);
  for (let i = 0; i < 4; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribDivisor(i, 1);
  }

  /* ---- when each stroke is drawn ---- */
  // r: start in the first drawing, ms. g: its place, 0 to 1, among the strokes
  // around it, so a rubbed spot is redrawn in the order it was first drawn.
  const start = new Float32Array(count + 1);
  for (let i = 0, u = 0, r = rate(0); i <= count; i++) {
    while (u < 1 && r < i / count) {
      u += 1 / 1024;
      r = rate(u);
    }
    start[i] = u * DRAW;
  }
  const rows = Math.ceil((count + 1) / N);
  const when = new Float32Array(N * rows * 2);
  {
    const G = 64;
    const cols = 24;
    const view = new DataView(strokes.buffer, strokes.byteOffset, strokes.byteLength);
    const cell = new Uint16Array(count);
    const total = new Uint32Array(cols * cols);
    const seen = new Uint32Array(cols * cols);
    for (let i = 0; i < count; i++) {
      const x = view.getUint16(i * 8, true) * 0.02;
      const y = view.getUint16(i * 8 + 2, true) * 0.02;
      cell[i] = (1 + ((y / G) | 0)) * cols + 1 + ((x / G) | 0);
      total[cell[i]]++;
    }
    for (let i = 0; i < count; i++) {
      let before = 0;
      let all = 0;
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++) {
          before += seen[cell[i] + j * cols + k];
          all += total[cell[i] + j * cols + k];
        }
      seen[cell[i]]++;
      when[i * 2] = start[i];
      when[i * 2 + 1] = before / all;
    }
  }
  const whenTex = texture(WHEN, gl.NEAREST, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, N, rows, 0, gl.RG, gl.FLOAT, when);

  const noise = makeNoise();
  const toothTex = texture(TOOTH, gl.LINEAR, gl.REPEAT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, N, N, 0, gl.RED, gl.UNSIGNED_BYTE, noise);

  /* ---- what the eraser took: how much (0 to 1) and when (seconds) ---- */
  const rubbed = new Float32Array(MW * MH * 2);
  const rubbedTex = texture(RUBBED, gl.LINEAR, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, MW, MH, 0, gl.RG, gl.FLOAT, rubbed);

  let S = 1;
  let drawn = -1;
  let clock = 0;
  const rubs: { area: Rect; at: number }[] = [];
  let changed: Rect | null = null;

  const join = (a: Rect | null, b: Rect): Rect =>
    a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : [...b];

  const attributes = (from: number) => {
    const o = from * 8;
    gl.vertexAttribPointer(0, 2, gl.UNSIGNED_SHORT, false, 8, o);
    gl.vertexAttribPointer(1, 2, gl.UNSIGNED_BYTE, false, 8, o + 4);
    gl.vertexAttribPointer(2, 1, gl.BYTE, false, 8, o + 6);
    gl.vertexAttribPointer(3, 1, gl.UNSIGNED_BYTE, false, 8, o + 7);
  };

  attributes(0);

  /** First stroke that starts at or after `t`. */
  const strokeAt = (t: number) => {
    let a = 0;
    let b = count;
    while (a < b) {
      const m = (a + b) >> 1;
      if (start[m] < t) a = m + 1;
      else b = m;
    }
    return a;
  };

  /** Put the sheet on screen; inside `live` (pixels) show the rubbed version. */
  const develop = (live: Rect = [0, 0, 0, 0]) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.BLEND);
    gl.useProgram(sheet.p);
    gl.uniform4iv(sheet.u('live'), live);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const portrait: Portrait = {
    resize(cssWidth, dpr) {
      const w = Math.max(1, Math.round(cssWidth * dpr));
      const h = Math.max(1, Math.round((w * VIEW.h) / VIEW.w));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      S = w / VIEW.w;
      for (const [unit, tex, fbo] of [
        [INK, inkTex, inkFbo],
        [REDRAWN, redrawnTex, redrawnFbo],
      ] as const) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.HALF_FLOAT, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      gl.viewport(0, 0, w, h);
      for (const s of [pencil, again]) {
        gl.useProgram(s.p);
        gl.uniform1fv(s.u('W'), WIDTHS);
        gl.uniform1fv(s.u('A'), WEIGHTS);
        gl.uniform1f(s.u('S'), S);
        gl.uniform4f(s.u('view'), VIEW.x, VIEW.y, VIEW.w, VIEW.h);
        gl.uniform1i(s.u('when'), WHEN);
        gl.uniform1i(s.u('rubbed'), RUBBED);
      }
      gl.useProgram(sheet.p);
      gl.uniform1i(sheet.u('ink'), INK);
      gl.uniform1i(sheet.u('redrawn'), REDRAWN);
      gl.uniform1i(sheet.u('tooth'), TOOTH);
      gl.uniform2f(sheet.u('size'), w, h);
      gl.uniform1f(sheet.u('css'), w / cssWidth);
      // Compile the redraw now, not under the first rub.
      gl.useProgram(again.p);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
      const until = drawn;
      drawn = -1;
      if (until >= 0) portrait.draw(until);
      if (rubs.length) portrait.heal(0);
    },

    draw(ms) {
      const t = Math.min(ms, DRAW_TIME);
      if (t <= drawn) return;
      const a = strokeAt(drawn - PULL);
      const b = strokeAt(t);
      if (b > a) {
        // Add only what the pencil did since the last frame.
        gl.bindFramebuffer(gl.FRAMEBUFFER, inkFbo);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(pencil.p);
        attributes(a);
        gl.uniform1f(pencil.u('base'), a);
        gl.uniform1f(pencil.u('t0'), drawn);
        gl.uniform1f(pencil.u('t1'), t);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, b - a);
      }
      drawn = t;
      develop();
    },

    erase(ax, ay, bx, by) {
      const x0 = ax * VIEW.w;
      const y0 = ay * VIEW.h;
      const dx = bx * VIEW.w - x0;
      const dy = by * VIEW.h - y0;
      const length = Math.hypot(dx, dy);
      // Across the rub. A press without travel uses a fixed slant.
      const nx = length > 0.5 ? -dy / length : 0.6;
      const ny = length > 0.5 ? dx / length : 0.8;
      const reach = RADIUS * 1.3;
      const area: Rect = [
        clamp(Math.floor((Math.min(x0, x0 + dx) - reach) / CELL), 0, MW),
        clamp(Math.floor((Math.min(y0, y0 + dy) - reach) / CELL), 0, MH),
        clamp(Math.ceil((Math.max(x0, x0 + dx) + reach) / CELL), 0, MW),
        clamp(Math.ceil((Math.max(y0, y0 + dy) + reach) / CELL), 0, MH),
      ];
      if (area[2] <= area[0] || area[3] <= area[1]) return;
      const at = (x: number, y: number) => noise[(y & 255) * N + (x & 255)] / 255;
      const wave = (x: number, y: number) => {
        const i = Math.floor(x);
        const j = Math.floor(y);
        const u = smoothstep(0, 1, x - i);
        const v = smoothstep(0, 1, y - j);
        return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
      };
      for (let j = area[1]; j < area[3]; j++)
        for (let i = area[0]; i < area[2]; i++) {
          const x = (i + 0.5) * CELL - x0;
          const y = (j + 0.5) * CELL - y0;
          const s = length > 0 ? clamp((x * dx + y * dy) / (length * length)) : 0;
          const off = Math.hypot(x - dx * s, y - dy * s);
          if (off > reach) continue;
          // The edge wanders, and the rubber leaves streaks along its travel.
          const edge = RADIUS * (0.8 + 0.3 * wave(i / 6, j / 6) + 0.14 * wave(i / 2.2 + 40, j / 2.2));
          const streak = wave((x * nx + y * ny) / 9 + 90, 7.5);
          const k = clamp((1 - smoothstep(edge * 0.55, edge * 1.2, off)) * (0.8 + 0.5 * streak));
          const o = (j * MW + i) * 2;
          const age = clock - rubbed[o + 1];
          if (rubbed[o] === 0 || age >= TOTAL) {
            rubbed[o] = k;
            rubbed[o + 1] = clock;
          } else {
            // Still being redrawn: take back as much as this rub removes.
            rubbed[o] = Math.max(rubbed[o], k);
            rubbed[o + 1] += age * k;
          }
        }
      changed = join(changed, area);
      const last = rubs[rubs.length - 1];
      if (last && last.at === clock) last.area = join(last.area, area);
      else rubs.push({ area, at: clock });
    },

    heal(seconds) {
      clock += seconds;
      // Spots that are whole again leave the map.
      while (rubs.length && clock - rubs[0].at >= TOTAL) {
        const { area } = rubs[0];
        rubs.shift();
        for (let j = area[1]; j < area[3]; j++)
          for (let o = (j * MW + area[0]) * 2; o < (j * MW + area[2]) * 2; o += 2)
            if (clock - rubbed[o + 1] >= TOTAL) rubbed[o] = 0;
        changed = join(changed, area);
      }
      if (!rubs.length) {
        rubbed.fill(0);
        clock = 0;
        changed = null;
        gl.activeTexture(gl.TEXTURE0 + RUBBED);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MW, MH, gl.RG, gl.FLOAT, rubbed);
        develop();
        return false;
      }
      // Keep the clock small: the map is stored in half floats.
      if (clock > 8) {
        const back = clock - 2 * TOTAL;
        clock -= back;
        for (let o = 1; o < rubbed.length; o += 2) rubbed[o] = Math.max(-TOTAL, rubbed[o] - back);
        for (const rub of rubs) rub.at -= back;
        changed = [0, 0, MW, MH];
      }
      if (changed) {
        const [x0, y0, x1, y1] = changed;
        gl.activeTexture(gl.TEXTURE0 + RUBBED);
        gl.pixelStorei(gl.UNPACK_ROW_LENGTH, MW);
        gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x0);
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y0);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x1 - x0, y1 - y0, gl.RG, gl.FLOAT, rubbed);
        gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
        gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
        changed = null;
      }

      // Every stroke around the rubs, less what is rubbed out and not drawn again yet.
      const live = rubs.reduce<Rect | null>((all, rub) => join(all, rub.area), null) as Rect;
      const box: Rect = [
        clamp(Math.floor((live[0] * CELL - OVER) * S), 0, canvas.width),
        clamp(Math.floor((live[1] * CELL - OVER) * S), 0, canvas.height),
        clamp(Math.ceil((live[2] * CELL + OVER) * S), 0, canvas.width),
        clamp(Math.ceil((live[3] * CELL + OVER) * S), 0, canvas.height),
      ];
      gl.bindFramebuffer(gl.FRAMEBUFFER, redrawnFbo);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(box[0], box[1], box[2] - box[0], box[3] - box[1]);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(again.p);
      attributes(0);
      gl.uniform1f(again.u('base'), 0);
      gl.uniform1f(again.u('t1'), clock);
      gl.uniform4f(again.u('live'), VIEW.x + box[0] / S, VIEW.y + box[1] / S, VIEW.x + box[2] / S, VIEW.y + box[3] / S);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      gl.disable(gl.SCISSOR_TEST);
      develop(box);
      return true;
    },

    dispose() {
      for (const t of [inkTex, redrawnTex, rubbedTex, whenTex, toothTex]) gl.deleteTexture(t);
      gl.deleteFramebuffer(inkFbo);
      gl.deleteFramebuffer(redrawnFbo);
      gl.deleteBuffer(buffer);
      for (const s of [pencil, again, sheet]) gl.deleteProgram(s.p);
    },
  };
  return portrait;
}
