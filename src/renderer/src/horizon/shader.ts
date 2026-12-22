/** Height of the horizon, as a part of the glass. */
export const HORIZON = 0.47
/** Most pieces of glass there can be on the water at once. */
export const LENSES = 12

export const VERTEX = `#version 300 es
in vec2 corner;
out vec2 uv;
void main() {
  uv = corner * 0.5 + 0.5;
  gl_Position = vec4(corner, 0.0, 1.0);
}`

/**
 * The whole landscape is one formula, worked out for every pixel. Everything
 * below the horizon looks up at the scene above it, bent by the waves. That is
 * why the reflection is always right, whatever the jacket.
 *
 * The buttons are lenses. For a pixel inside one, the formula is asked about a
 * slightly different place, just as glass bends light. So they show the real
 * hills and waves behind them, and that costs nothing extra.
 *
 * The jacket itself is not in here, only its light and its reflection. It is an
 * ordinary picture in front of all this, which keeps it perfectly sharp.
 *
 * Distances are in heights of the glass, measured from the bottom left.
 */
export const FRAGMENT = `#version 300 es
precision highp float;

const int LENSES = ${LENSES};

in vec2 uv;
out vec4 color;

uniform vec2 size;
uniform float time;
uniform float bass, middle, treble, beat;
uniform float dusk;
/* Middle and half the size of the jacket. */
uniform vec2 jacketAt;
uniform float jacketSize;
/* Where a button was pressed, and how long ago. */
uniform vec3 splash;
/* The progress bar: middle, half its size, and how much has played. */
uniform vec4 tube;
uniform float played;
/* The glass: middle and half the size. Then corner, pointed at, pressed, switched on. */
uniform vec4 lens[LENSES];
uniform vec4 feel[LENSES];
uniform float seen[LENSES];
uniform float shown;
uniform vec3 light, mid, dark;
uniform sampler2D jacket;
uniform sampler2D sound;

const float H = ${HORIZON.toFixed(2)};

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

/* Distance to a box with round corners. Below zero inside it. */
float box(vec2 p, vec2 half_size, float corner) {
  vec2 q = abs(p) - half_size + corner;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - corner;
}

/* How loud the music is this far from the jacket: bass right beside it, treble at the sides. */
float heard(float x) {
  /* Behind the jacket it folds back, so there are always hills and never a wall. */
  float away = abs(abs(x - jacketAt.x) - jacketSize * 0.8) / (size.x / size.y * 0.5 - jacketSize * 0.8);
  float at = clamp(0.01 + away * 0.98, 0.0, 1.0);
  float sum = texture(sound, vec2(at, 0.5)).r * 0.4;
  sum += (texture(sound, vec2(at - 0.016, 0.5)).r + texture(sound, vec2(at + 0.016, 0.5)).r) * 0.2;
  sum += (texture(sound, vec2(at - 0.034, 0.5)).r + texture(sound, vec2(at + 0.034, 0.5)).r) * 0.1;
  return sum;
}

/* Hills whose shape is the music. They run out towards both ends. */
float hill(float x, float seed, float land, float music) {
  float away = abs(x - jacketAt.x) / (size.x / size.y * 0.5);
  float room = 1.0 - 0.45 * smoothstep(0.6, 1.0, away);
  float ground = noise(vec2(x * 2.1 + seed, seed)) * 0.65 + noise(vec2(x * 6.3 - seed, 7.0)) * 0.35;
  return H + 0.012 + room * (ground * land + heard(x) * music);
}

/* Slow dust in the air that lights up with the high notes. */
float dust(vec2 p, float scale, float seed) {
  p = p * scale + vec2(time * 0.09 + seed, -time * 0.13);
  vec2 cell = floor(p);
  float pick = hash(cell + seed);
  if (pick < 0.72) return 0.0;
  vec2 at = vec2(0.2) + 0.6 * vec2(hash(cell + 3.1), hash(cell + 7.7));
  float glow = 1.0 - smoothstep(0.0, 0.075, length(fract(p) - at));
  return glow * (0.45 + 0.55 * sin(time * (1.0 + pick * 2.0) + pick * 40.0));
}

/* The sky and the land. The reflection also has the jacket in it, softer the deeper it is. */
vec4 above(vec2 p, bool mirrored, float deep) {
  float edge = 1.2 / size.y;
  float up = (p.y - H) / (1.0 - H);
  float low = exp(-up * 3.4);
  vec2 from = p - jacketAt;
  float d = box(from, vec2(jacketSize), jacketSize * 0.24);
  float outside = max(0.0, d);
  float day = 1.0 - 0.55 * dusk;

  vec3 c = mix(dark * 0.5, mid, low * (0.62 + 0.3 * middle));
  c += light * exp(-outside * (7.5 - 2.6 * bass)) * (0.2 + 0.42 * bass + 0.22 * beat) * day;
  float a = max(mix(0.5, 0.92, low), exp(-outside * 7.0) * 0.85);

  /* A ring of light leaves the jacket on every beat. */
  float ring = (1.0 - beat) * 0.34;
  float wave = exp(-pow((d - ring) * 34.0, 2.0)) * beat * beat;
  c += light * wave * 0.42;

  float air = dust(p, 7.0, 1.0) + 0.7 * dust(p, 12.0, 5.0);
  c += light * air * (0.22 + 1.5 * treble + 0.4 * beat) * day;
  a = max(a, air * (0.3 + treble) * 0.8);

  /* Two rows of hills, the far one lighter. */
  float far = hill(p.x, 3.7, 0.055, 0.2);
  float land = smoothstep(edge, -edge, p.y - far);
  vec3 slope = mix(mix(mid, dark, 0.45), dark, clamp((far - p.y) * 7.0, 0.0, 1.0));
  c = mix(c, slope, land);
  c += light * exp(-abs(p.y - far) / (edge * 1.6)) * (0.16 + 0.75 * heard(p.x)) * day;
  float near = hill(p.x + 0.013, 11.3, 0.035, 0.085);
  float bank = smoothstep(edge, -edge, p.y - near);
  c = mix(c, dark * 0.55, bank);
  a = max(a, max(land, bank) * 0.94);

  if (mirrored) {
    float edge_ = edge + 0.02 * deep;
    float on = smoothstep(edge_, -edge_, d);
    vec2 at = from / jacketSize * 0.5 + 0.5;
    vec3 face = textureLod(jacket, vec2(at.x, 1.0 - at.y), 1.2 + 3.0 * deep).rgb;
    c = mix(c, face * mix(1.0, 0.62, dusk), on * 0.92);
    a = max(a, on);
  }
  return vec4(c, a);
}

vec4 water(vec2 p) {
  float deep = (H - p.y) / H;
  float row = 1.0 / (deep + 0.075);
  float light_ = 0.0;

  /* Pressing a button makes a ring in the water around it. */
  vec2 out_ = (p - splash.xy) * vec2(1.0, 1.35);
  float far = length(out_);
  float ripple = exp(-pow((far - splash.z * 0.62) * 22.0, 2.0)) * exp(-splash.z * 3.2);
  p += out_ / max(far, 0.001) * ripple * 0.035;
  light_ += ripple * 0.5;

  /* Bass makes wide, slow waves. High notes make tiny, quick ones. */
  float slow = sin(row * 1.9 + time * 1.3) * (0.004 + 0.06 * bass) * deep;
  float usual = sin(row * 6.2 - time * 2.1 + 3.0 * noise(vec2(p.x * 3.0, row + time * 0.6)));
  usual *= (0.004 + 0.022 * middle) * (0.25 + deep);
  float quick = sin(p.y * 640.0 + p.x * 26.0 + time * 13.0) * (0.0006 + 0.009 * treble);
  vec2 q = vec2(p.x + slow + usual + quick, H + (H - p.y) * 1.32 + usual * 0.7);
  vec4 c = above(q, true, deep);
  c.rgb = mix(c.rgb, dark * 0.42, 0.24 + 0.5 * deep);

  /* Light on the waves, in a path below the jacket. */
  float crest = sin(row * 7.4 - time * 1.7 + 4.5 * noise(vec2(p.x * 5.0 - time * 0.5, row * 1.7)));
  float path = exp(-abs(p.x - jacketAt.x - slow) * 2.2 / (0.3 + deep));
  light_ += smoothstep(0.8, 1.0, crest) * path * (0.08 + 0.45 * treble + 0.32 * beat + 0.16 * bass);
  c.rgb += light * light_;
  c.a = mix(0.95, 0.86, deep);
  return c;
}

/* A thin glass tube, filled with light as far as the song has played. */
vec4 withTube(vec4 c, vec2 p) {
  vec2 at = p - tube.xy;
  float d = box(at, tube.zw, tube.w);
  float glow_ = shown * (1.0 - 0.45 * dusk);
  float end = tube.x - tube.z + 2.0 * tube.z * played;
  if (d > 0.16 || tube.z <= 0.0) return c;

  float edge = 1.2 / size.y;
  float on = smoothstep(edge, -edge, d) * shown;
  float round_ = clamp(-d / tube.w, 0.0, 1.0);
  c.rgb = mix(c.rgb, c.rgb * 0.45 + dark * 0.12, on);
  c.rgb += on * (1.0 - round_) * smoothstep(-0.2, 1.0, at.y / tube.w) * 0.22;

  float full = smoothstep(edge, -edge, p.x - end);
  float flow = 0.86 + 0.14 * sin(p.x * 46.0 - time * 5.0) * (0.3 + middle);
  float core = smoothstep(0.1, 0.75, round_);
  vec3 lit = mix(light, vec3(1.0), 0.34 * core) * flow;
  c.rgb = mix(c.rgb, lit, on * full * (0.35 + 0.6 * core) * (1.0 - 0.35 * dusk));

  /* It shines on the water, most where the song is now. */
  float beyond = max(0.0, p.x - end);
  c.rgb += light * exp(-max(d, 0.0) * 46.0) * exp(-beyond * 30.0) * (0.1 + 0.22 * bass) * glow_ * (1.0 - on);
  c.rgb += light * exp(-length(vec2(p.x - end, at.y)) * 26.0) * (0.22 + 0.5 * bass) * glow_;
  c.a = max(c.a, on);
  return c;
}

vec4 scene(vec2 p) {
  if (p.y >= H) {
    /* Hot air just over the ground: the shimmer that makes a mirage. */
    float heat = exp(-(p.y - H) * 30.0);
    p.x += heat * (0.0015 + 0.006 * middle) * sin(p.y * 260.0 + time * 6.0);
    return above(p, false, 0.0);
  }
  return withTube(water(p), p);
}

void main() {
  vec2 p = vec2(uv.x * size.x / size.y, uv.y);
  float edge = 1.2 / size.y;

  /* Which glass is this pixel in, and how does that bend the light? */
  vec2 q = p;
  float inside = 0.0;
  float rim = 0.0;
  float shade = 0.0;
  float fill = 0.0;
  for (int i = 0; i < LENSES; i++) {
    /* The first is the frame of the jacket, which ends at the waterline. */
    float there = i == 0 && p.y < H ? 0.0 : seen[i];
    if (there < 0.004) continue;
    vec4 f = feel[i];
    float grow = 1.0 + 0.05 * f.y - 0.09 * f.z;
    vec2 half_size = lens[i].zw * grow;
    vec2 at = p - lens[i].xy;
    if (abs(at.x) > half_size.x + 0.09 || abs(at.y) > half_size.y + 0.09) continue;
    float corner = f.x * grow;
    float d = box(at, half_size, corner);
    float below = box(at + vec2(0.0, 0.014), half_size, corner);
    shade = max(shade, there * 0.42 * exp(-max(below, 0.0) * 34.0) * smoothstep(-edge, edge, d));
    if (d > edge * 2.0) continue;

    float depth = min(half_size.y, 0.05);
    float in_ = clamp(-d / depth, 0.0, 1.0);
    vec2 e = vec2(0.002, 0.0);
    vec2 n = normalize(
      vec2(
        box(at + e.xy, half_size, corner) - box(at - e.xy, half_size, corner),
        box(at + e.yx, half_size, corner) - box(at - e.yx, half_size, corner)
      ) + 1e-5
    );
    float bend = pow(1.0 - in_, 2.6);
    /* A drop of glass: it enlarges in the middle and squeezes everything in at its edge. */
    q = mix(p, lens[i].xy + at * 0.84 - n * bend * depth * (1.9 + 0.8 * bass), there);
    inside = smoothstep(edge, -edge, d) * there;
    /* Light from above on the left. It leaves the glass again on the other side. */
    vec2 sunny = normalize(vec2(-0.45, 0.9));
    float facing = max(dot(n, sunny), 0.0);
    float away = max(dot(n, -sunny), 0.0);
    float line = exp(-abs(d + edge * 1.3) / (edge * 1.5));
    rim = there * (line * (0.14 + 0.66 * pow(facing, 1.8) + 0.36 * pow(away, 3.0)));
    rim += there * inside * bend * (0.07 + 0.13 * facing + 0.12 * away * (0.4 + bass));
    rim *= 1.0 + 0.5 * f.y + 0.35 * beat;
    fill = there * inside * (0.05 + 0.09 * f.y + 0.1 * f.z + 0.3 * f.w * (0.75 + 0.5 * bend + 0.3 * bass));
  }

  vec4 c = scene(q);
  c.rgb *= 1.0 - shade;
  c.a = max(c.a, shade);
  c.rgb = mix(c.rgb, c.rgb * 0.7 + mid * 0.07, inside);
  c.rgb += mix(vec3(1.0), light, 0.45) * fill;

  float line = exp(-abs(q.y - H) * 130.0) * exp(-abs(q.x - jacketAt.x) * 1.1);
  c.rgb += light * line * (0.22 + 0.55 * bass) * (1.0 - 0.6 * dusk);
  c.rgb *= 1.0 - 0.36 * pow(length(uv - 0.5) * 1.3, 3.0);
  c.rgb += mix(vec3(1.0), light, 0.25) * rim;
  c.a = max(c.a, max(inside * 0.96, min(1.0, rim)));
  /* A trace of noise, so soft colours don't fall apart into steps. */
  c.rgb += (hash(gl_FragCoord.xy + fract(time)) - 0.5) / 160.0;
  c.rgb = clamp(c.rgb, 0.0, 1.0);
  color = vec4(c.rgb * c.a, c.a);
}`
