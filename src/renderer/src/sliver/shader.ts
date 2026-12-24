import { BANDS } from '@shared/sound'

/** What a piece is. The numbers only have to match the ones in the shader. */
export const KIND = {
  glow: 0,
  shadow: 1,
  cover: 2,
  glass: 3,
  ticks: 4,
  jacket: 5,
  slash: 6
} as const

/** The kinds of glass. */
export const STYLE = { plain: 0, title: 1, play: 2, volume: 3 } as const

/**
 * Where the jacket is cut, as parts of its width. The wide piece in the middle
 * keeps the picture easy to recognise, however much the thin ones move.
 */
export const CUTS = [0, 0.085, 0.14, 0.35, 0.66, 0.725, 0.9, 1] as const
export const CUT_PIECES = CUTS.length - 1

const list = (numbers: readonly number[]): string => numbers.map((n) => n.toFixed(4)).join(', ')

/**
 * Every piece is one slanted tile, only as large as what it shows. Most of the
 * window is empty, and this way the empty part costs nothing.
 */
export const VERTEX = `#version 300 es
precision highp float;

layout(location = 0) in vec2 corner;
/* Middle, then half the width along the slant and half the height. In pixels, from the top left. */
layout(location = 1) in vec4 box;
/* Kind, strength, and two numbers that depend on the kind. */
layout(location = 2) in vec4 what;
layout(location = 3) in vec4 feel;

uniform vec2 view;
uniform float lean, scale;

out vec2 at;
flat out vec4 b, w, f;

void main() {
  int kind = int(what.x);
  /* Room around the shape itself, for soft edges and for what moves. */
  vec2 room = vec2(2.0);
  if (kind == ${KIND.glow}) room = vec2(170.0 * scale);
  else if (kind == ${KIND.shadow}) room = vec2(what.z * 4.5);
  else if (kind == ${KIND.jacket}) room = vec2(2.0, 26.0 * scale);
  else if (kind == ${KIND.slash}) room = vec2(34.0 * scale, 2.0);
  vec2 q = corner * (box.zw + room);
  at = vec2(q.x - lean * q.y, q.y);
  vec2 p = box.xy + at;
  gl_Position = vec4(p.x / view.x * 2.0 - 1.0, 1.0 - p.y / view.y * 2.0, 0.0, 1.0);
  b = box;
  w = what;
  f = feel;
}`

/**
 * Smoked glass, covers and light. The window is see-through, so everything here
 * says how much of the desktop it hides. Colours are multiplied by that already.
 *
 * Distances are in pixels of the page. `along` measures a place along the slant,
 * which turns a leaning edge into a plain number.
 */
export const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DArray;

const int CUTS = ${CUT_PIECES};
const int BANDS = ${BANDS};
const float cuts[${CUTS.length}] = float[](${list(CUTS)});

in vec2 at;
flat in vec4 b, w, f;
out vec4 color;

uniform vec2 view;
uniform float lean, scale;
uniform float bass;
/* How dark the glass is, and how far the jacket has come apart. */
uniform float smoke, apart;
/* Where the glint is, measured along the slant from the middle of the window. */
uniform float glint;
uniform vec3 light, dark;
/* The jacket, whose light falls on the glass around it. */
uniform vec4 lamp;
uniform vec3 lampColour;
uniform float slide[CUTS];
uniform float levels[BANDS];
uniform sampler2D behind;
uniform sampler2DArray art;

float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float along(vec2 a) { return a.x + lean * a.y; }
/* From a difference along the slant to a real distance. */
float upright() { return 1.0 / sqrt(1.0 + lean * lean); }
/* 1 inside, 0 outside, with a soft step of about one pixel. */
float inside(float distance) { return smoothstep(0.7, -0.7, distance); }

/* Distance to a slanted box with slightly rounded corners. Below 0 is inside. */
float boxed(vec2 a, vec2 h) {
  vec2 q = vec2((abs(along(a)) - h.x) * upright(), abs(a.y) - h.y) + 1.5;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - 1.5;
}

vec4 desktop(vec2 p) { return texture(behind, p / view); }

float shine(vec2 p) {
  float x = (along(p - view * 0.5) - glint) / scale;
  return exp(-x * x / 900.0) + 0.6 * exp(-pow((x + 52.0) / 9.0, 2.0));
}

vec3 cover(vec2 uv, float layer) { return texture(art, vec3(uv, layer)).rgb; }

/* Before its picture is there, a cover is dark glass in the colour of the song. */
vec3 blank() { return dark * 0.45 + 0.03; }

vec4 glowing() {
  float reach = scale * (34.0 + 26.0 * bass);
  float least = exp(-170.0 * scale / reach);
  float d = max(boxed(at - vec2(0.0, 8.0 * scale), b.zw), 0.0);
  float a = max(0.0, exp(-d / reach) - least) / (1.0 - least);
  /* The blurriest version of the cover, so its left side glows to the left. */
  vec2 uv = clamp(at / f.w * 0.7 + 0.5, 0.05, 0.95);
  vec3 c = mix(light, textureLod(art, vec3(uv, w.z), 5.5).rgb * 1.25, w.w);
  a *= w.y * (0.4 + 0.34 * bass);
  return vec4(min(c, 1.0) * a, a);
}

vec4 shadow() {
  vec4 desk = desktop(b.xy + at);
  /* On a bright window a full shadow looks like dirt. */
  float bright = desk.a * smoothstep(0.38, 0.7, lum(desk.rgb));
  float a = w.y * exp(-max(boxed(at, b.zw), 0.0) / w.z) * (1.0 - 0.42 * bright);
  return vec4(vec3(0.01, 0.012, 0.02) * a, a);
}

/* A song beside the jacket: a thin cut of its cover. */
vec4 beside() {
  vec2 h = b.zw;
  float u = along(at), e = (h.x - abs(u)) * upright();
  vec3 c = mix(blank(), cover(at / f.w + 0.5, w.z), w.w);
  c = mix(c * 0.66 + 0.02, c * 1.08, f.x);
  c += (smoothstep(1.7, 0.4, e) * (u < 0.0 ? 0.62 : 0.2) + smoothstep(1.6, 0.5, h.y - abs(at.y)) * 0.16);
  c += shine(b.xy + at) * 0.2;
  c = mix(c, vec3(1.0), f.z * smoothstep(3.2, 2.4, e));
  /* Further away it sinks into the smoke, but it never lets the desktop through. */
  c = mix(blank() * 0.6, c, mix(0.35, 1.0, w.y));
  float a = inside(boxed(at, h)) * smoothstep(0.0, 0.3, w.y);
  return vec4(clamp(c, 0.0, 1.0) * a, a);
}

vec4 glass() {
  int style = int(w.z);
  vec2 h = b.zw, p = b.xy + at;
  float u = along(at), part = u / h.x * 0.5 + 0.5, down = at.y / h.y * 0.5 + 0.5;
  float e = (h.x - abs(u)) * upright(), rim = exp(-e / (6.0 * scale)), way = sign(u);

  /* The cut edges bend what is behind them, and split it into colours. */
  vec2 from = p - vec2(way * rim * 13.0 * scale, 0.0);
  vec2 split = vec2(16.0 * scale, 0.0);
  vec4 desk = desktop(from);
  vec3 g = desk.rgb;
  g.r += (desktop(from + split).r - g.r) * rim;
  g.b += (desktop(from - split).b - g.b) * rim;
  g += lampColour * exp(-max(boxed(p - lamp.xy, lamp.zw), 0.0) / (40.0 * scale)) * (0.1 + 0.16 * bass);

  float bright = smoothstep(0.3, 0.75, lum(g));
  g = mix(g, vec3(0.02, 0.021, 0.03) + dark * 0.16, min(0.96, smoke + 0.24 * bright));
  /* Whatever is behind, white text has to stay readable. */
  g *= min(1.0, 0.34 / max(0.001, lum(g)));
  /* Without a picture of the desktop, it is plain smoked glass. */
  g = mix(vec3(0.045, 0.047, 0.062) + dark * 0.2, g, desk.a);
  float solid = mix(0.82 + 0.16 * smoke, 1.0, desk.a);

  g += 0.055 * (1.0 - down) + 0.085 * exp(-part * 3.2) + f.x * 0.1 - f.y * 0.05;
  g += shine(p) * 0.17;
  if (style == ${STYLE.play}) {
    g = mix(light, vec3(1.0), clamp(0.34 - 0.3 * down + 0.2 * f.x, 0.0, 1.0)) * (1.0 - 0.14 * f.y);
    g += shine(p) * 0.25;
    solid = 1.0;
  }
  if (style == ${STYLE.volume}) {
    float to = (w.w * 2.0 - 1.0) * h.x;
    g += inside((u - to) * upright()) * (light * 0.07 + 0.13);
    g = mix(g, vec3(1.0), smoothstep(1.5, 0.5, abs(u - to) * upright()) * 0.95);
  }
  /* Switched on: light along the lower edge. */
  g += light * f.z * (0.1 + 0.95 * smoothstep(2.6 * scale, 1.6 * scale, h.y - at.y));
  g += smoothstep(1.7, 0.5, e) * (way < 0.0 ? 0.5 : 0.24);
  g += smoothstep(1.6, 0.5, h.y - abs(at.y)) * (at.y < 0.0 ? 0.24 : 0.09);
  g += rim * (way < 0.0 ? vec3(0.0, 0.05, 0.09) : vec3(0.09, 0.02, 0.05));
  /* Reached with the keyboard. */
  float edge = min(e, h.y - abs(at.y));
  g = mix(g, style == ${STYLE.play} ? vec3(0.05) : vec3(1.0), f.w * smoothstep(3.2, 2.4, edge));

  /* The glass under the title ends in nothing, so that it never looks like a box. */
  if (style == ${STYLE.title}) solid *= 1.0 - w.w * smoothstep(h.x - 34.0 * scale, h.x, u);
  float a = inside(boxed(at, h)) * w.y * solid;
  return vec4(clamp(g, 0.0, 1.0) * a, a);
}

/* The seek bar. The middle is bass, both ends are high notes. */
vec4 ticks() {
  float step_ = 6.0 * scale, u = along(at);
  float count = floor(2.0 * b.z / step_), id = floor((u + b.z) / step_);
  if (id < 0.0 || id >= count) return vec4(0.0);
  float middle = (id + 0.5) * step_ - b.z;
  float band = abs(id / max(1.0, count - 1.0) * 2.0 - 1.0) * float(BANDS - 4);
  int i = int(band);
  float level = mix(levels[i], levels[min(BANDS - 1, i + 1)], fract(band));
  level *= 0.55 + 0.45 * abs(sin(id * 1.9));
  float tall = (1.6 + 9.6 * level) * scale;
  float a = smoothstep(1.15 * scale, 0.45 * scale, abs(u - middle) * upright());
  a *= smoothstep(tall + 0.6, tall - 0.6, abs(at.y)) * w.y;
  bool played = middle < (w.w * 2.0 - 1.0) * b.z;
  a *= played ? 1.0 : 0.38;
  return vec4((played ? mix(light, vec3(1.0), 0.25) : vec3(1.0)) * a, a);
}

vec4 jacket() {
  vec2 h = b.zw;
  float C = upright(), u = along(at), part = clamp(u / h.x * 0.5 + 0.5, 0.0, 0.9999);
  int n = 0;
  for (int i = 0; i < CUTS; i++) if (part >= cuts[i]) n = i;
  float moved = slide[n], y = at.y - moved;
  float left = (part - cuts[n]) * 2.0 * h.x * C, right = (cuts[n + 1] - part) * 2.0 * h.x * C;
  float gap = apart * 1.5 * scale, soft = 0.7 * (1.0 - apart);
  /* The outer edges are always there. The ones between the pieces only while they are apart. */
  float a = inside(abs(y) - h.y) * inside((abs(u) - h.x) * C) * w.y;
  if (n > 0) a *= smoothstep(gap - 0.7, gap + 0.7, left + soft);
  if (n < CUTS - 1) a *= smoothstep(gap - 0.7, gap + 0.7, right + soft);
  if (a < 0.003) return vec4(0.0);

  /* A piece slides along the slant and takes its part of the picture with it. */
  /* Its edges bend the picture, both the opposite way. In between they cancel out. */
  float bend = (exp(-left / (5.0 * scale)) - exp(-right / (5.0 * scale))) * apart;
  vec2 t = vec2(at.x + lean * moved + bend * 6.0 * scale, y) / f.w + 0.5;
  vec2 split = vec2(2.6 * scale * bend / f.w, 0.0);
  vec3 c = vec3(cover(t + split, w.z).r, cover(t, w.z).g, cover(t - split, w.z).b);
  c = mix(blank(), c, w.w);
  c *= 1.0 + moved / (scale * 46.0) + 0.05 * apart * (n % 2 == 0 ? 1.0 : -1.0);
  c *= 1.0 - 0.28 * smoothstep(0.2, 1.0, y / h.y);
  c += smoothstep(gap + 1.8, gap + 0.5, left) * (n == 0 ? 0.75 : 0.42 * apart);
  c += smoothstep(gap + 1.6, gap + 0.5, right) * (n == CUTS - 1 ? 0.4 : 0.14 * apart);
  c += smoothstep(1.7, 0.5, h.y - abs(y)) * (y < 0.0 ? 0.4 : 0.16);
  c += shine(b.xy + at) * 0.26 + 0.035 * exp(-part * 4.0);
  return vec4(clamp(c, 0.0, 1.0) * a, a);
}

/* A slash of light. One that stands on the desktop turns dark on a bright window. */
vec4 slash() {
  float u = abs(along(at)) * upright();
  float in_ = inside(abs(at.y) - b.w) * w.y;
  float lit = w.z;
  vec4 desk = desktop(b.xy + at);
  float bright = (1.0 - lit) * desk.a * smoothstep(0.45, 0.75, lum(desk.rgb));
  float under = 0.5 * exp(-u / (4.0 * scale)) * in_ * (1.0 - bright);
  float glow = 0.42 * exp(-u / (7.0 * scale)) * in_ * lit;
  float core = smoothstep(1.7 * scale, 0.7 * scale, u) * in_;
  vec4 c = vec4(0.0, 0.0, 0.0, under);
  c = c * (1.0 - glow) + vec4(light, 1.0) * glow;
  return c * (1.0 - core) + vec4(mix(vec3(1.0), vec3(0.06, 0.04, 0.07), bright), 1.0) * core;
}

void main() {
  int kind = int(w.x);
  if (kind == ${KIND.glow}) color = glowing();
  else if (kind == ${KIND.shadow}) color = shadow();
  else if (kind == ${KIND.cover}) color = beside();
  else if (kind == ${KIND.glass}) color = glass();
  else if (kind == ${KIND.ticks}) color = ticks();
  else if (kind == ${KIND.jacket}) color = jacket();
  else color = slash();
  /* A little noise keeps wide, faint glows from showing steps. */
  float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9, 78.2))) * 43758.5) - 0.5;
  if (color.a > 0.002 && color.a < 0.998) color = clamp(color + noise / 200.0, 0.0, 1.0);
  else color.rgb += noise / 200.0 * color.a;
  color.rgb = clamp(color.rgb, 0.0, color.a);
}`
