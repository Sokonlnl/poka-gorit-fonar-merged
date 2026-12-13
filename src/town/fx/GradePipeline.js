import { settings, hexToRgb } from '../settings.js';
import { RENDER_SCALE } from '../config.js';

// Общий фильтр кадра: масляный мазок (Кувахара), приглушение цвета,
// раздельное тонирование теней и света, фактура холста, зерно, виньетка.
const FRAG = `
precision mediump float;
uniform sampler2D uMainSampler;
varying vec2 outTexCoord;

uniform vec2 uRes;
uniform float uPixelScale; // пикселей экрана на единицу мира
uniform float uTime;
uniform float uAmount;
uniform float uOil;
uniform float uOilRadius;
uniform float uExposure;
uniform vec3 uShadowTint;
uniform vec3 uHiTint;
uniform float uHiStrength;
uniform float uSat;
uniform float uContrast;
uniform float uGrain;
uniform float uVignette;
uniform float uCanvas;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

// Один квадрант фильтра Кувахары: среднее и разброс цвета.
void quadrant(vec2 uv, vec2 texel, vec2 dir, inout vec3 bestMean, inout float bestVar) {
  vec3 m = vec3(0.0);
  vec3 s = vec3(0.0);
  float n = 0.0;
  for (int j = 0; j <= 5; j++) {
    if (float(j) > uOilRadius) break;
    for (int i = 0; i <= 5; i++) {
      if (float(i) > uOilRadius) break;
      vec3 c = texture2D(uMainSampler, uv + vec2(float(i) * dir.x, float(j) * dir.y) * texel).rgb;
      m += c;
      s += c * c;
      n += 1.0;
    }
  }
  m /= n;
  s = abs(s / n - m * m);
  float v = s.r + s.g + s.b;
  if (v < bestVar) { bestVar = v; bestMean = m; }
}

void main() {
  vec2 uv = outTexCoord;
  vec2 px = uv * uRes;
  vec2 texel = 1.0 / uRes;
  vec3 orig = texture2D(uMainSampler, uv).rgb;

  vec3 c = orig;
  if (uOil > 0.5) {
    vec3 best = orig;
    float bestVar = 1e9;
    quadrant(uv, texel, vec2(-1.0, -1.0), best, bestVar);
    quadrant(uv, texel, vec2( 1.0, -1.0), best, bestVar);
    quadrant(uv, texel, vec2(-1.0,  1.0), best, bestVar);
    quadrant(uv, texel, vec2( 1.0,  1.0), best, bestVar);
    c = best;
  }

  c *= uExposure;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat);
  c = (c - 0.45) * uContrast + 0.45;

  // Тени уходят в холодный тон, света — в тёплый.
  c *= mix(uShadowTint, vec3(1.0), smoothstep(0.0, 0.45, l));
  c = mix(c, c * uHiTint, smoothstep(0.45, 1.0, l) * uHiStrength);

  // Холст: переплетение нитей и неровность грунта. Размер нитей задаётся
  // в единицах мира, чтобы на плотном экране фактура не превращалась в рябь.
  vec2 cp = px / uPixelScale;
  float weave = sin(cp.x * 1.9) * sin(cp.y * 1.9) * 0.5 + 0.5;
  float ground = noise(cp / 3.0) * 0.6 + noise(cp / 40.0) * 0.4;
  c *= 1.0 - uCanvas * (weave * 0.5 + ground - 0.75);

  c += (hash(px + fract(uTime) * 91.7) - 0.5) * uGrain;

  vec2 d = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  float vig = smoothstep(1.05, 0.3, length(d));
  c *= mix(1.0, vig, uVignette);

  gl_FragColor = vec4(mix(orig, clamp(c, 0.0, 1.0), uAmount), 1.0);
}
`;

export class GradePipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  constructor(game) {
    super({ game, name: 'GradePipeline', fragShader: FRAG });
  }

  onPreRender() {
    this.set2f('uRes', this.renderer.width, this.renderer.height);
    this.set1f('uPixelScale', RENDER_SCALE);
    this.set1f('uTime', this.game.loop.time / 1000);
    this.set1f('uAmount', settings.filter ? 1 : 0);
    this.set1f('uOil', settings.oil ? 1 : 0);
    this.set1f('uOilRadius', settings.oilRadius);
    this.set1f('uExposure', settings.exposure);
    this.set3f('uShadowTint', ...hexToRgb(settings.shadowTint));
    this.set3f('uHiTint', ...hexToRgb(settings.highlightTint));
    this.set1f('uHiStrength', settings.highlightStrength);
    this.set1f('uSat', settings.saturation);
    this.set1f('uContrast', settings.contrast);
    this.set1f('uGrain', settings.grain);
    this.set1f('uVignette', settings.vignette);
    this.set1f('uCanvas', settings.canvas);
  }
}
