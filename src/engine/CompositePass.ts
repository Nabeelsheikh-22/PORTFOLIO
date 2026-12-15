import * as THREE from "three";
import { Pass } from "postprocessing";

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`;

// Crossfades the two scene renders and runs the lens warp over the result,
// so the cut between scenes is hidden inside the distortion spike.
const fragmentShader = /* glsl */ `
uniform sampler2D tA;
uniform sampler2D tB;
uniform float uMix;
uniform float uStrength;
uniform float uAberration;
uniform float uRadialBlur;
uniform float uFlash;
uniform vec3 uFlashColor;
uniform vec4 uGradeA;
uniform vec4 uGradeB;
uniform float uGlitchA;
uniform float uGlitchB;
uniform float uTime;
uniform vec2 uResolution;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

vec2 glitch(vec2 uv, float g) {
  if (g <= 0.0) return uv;
  float band = floor(uv.y * 28.0);
  float n = hash(vec2(band, floor(uTime * 24.0)));
  uv.x += (n - 0.5) * 0.12 * g * step(0.55, n);
  vec2 cells = uResolution / mix(1.0, 28.0, g * g);
  return (floor(uv * cells) + 0.5) / cells;
}

vec3 grade(vec3 color, vec4 g) {
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  return mix(vec3(luma), color, g.a) * g.rgb;
}

vec3 scenes(vec2 uv) {
  vec3 a = grade(texture2D(tA, glitch(uv, uGlitchA)).rgb, uGradeA);
  if (uMix <= 0.0) return a;
  vec3 b = grade(texture2D(tB, glitch(uv, uGlitchB)).rgb, uGradeB);
  return mix(a, b, uMix);
}

// Barrel distortion uv' = uv + (uv - 0.5) * k * r^2, rescaled so the corners stay on screen.
vec2 warp(vec2 uv, float k) {
  vec2 c = uv - 0.5;
  return 0.5 + c * (1.0 + k * dot(c, c)) / (1.0 + k * 0.5);
}

vec3 tap(vec2 uv) {
  if (uAberration < 0.001) return scenes(warp(uv, uStrength));
  vec2 c = uv - 0.5;
  float offset = uAberration * 0.012;
  return vec3(
    scenes(warp(uv, uStrength * (1.0 + uAberration * 0.2)) + c * offset).r,
    scenes(warp(uv, uStrength)).g,
    scenes(warp(uv, uStrength * (1.0 - uAberration * 0.2)) - c * offset).b
  );
}

void main() {
  int taps = uRadialBlur > 0.01 ? 8 : 1;
  vec3 color = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 8; i++) {
    if (i >= taps) break;
    float s = float(i) / 8.0;
    float w = 1.0 - s * 0.5;
    color += tap(mix(vUv, vec2(0.5), s * uRadialBlur * 0.12)) * w;
    total += w;
  }
  color /= total;
  gl_FragColor = vec4(mix(color, uFlashColor, uFlash), 1.0);
}
`;

export class CompositePass extends Pass {
  readonly targetA: THREE.WebGLRenderTarget;
  readonly targetB: THREE.WebGLRenderTarget;
  readonly uniforms = {
    tA: { value: null as THREE.Texture | null },
    tB: { value: null as THREE.Texture | null },
    uMix: { value: 0 },
    uStrength: { value: 0 },
    uAberration: { value: 0 },
    uRadialBlur: { value: 0 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(1, 1, 1) },
    uGradeA: { value: new THREE.Vector4(1, 1, 1, 1) },
    uGradeB: { value: new THREE.Vector4(1, 1, 1, 1) },
    uGlitchA: { value: 0 },
    uGlitchB: { value: 0 },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1, 1) },
  };

  constructor(samples: number) {
    super("CompositePass");
    // Like a RenderPass, this writes into the input buffer for the effects that follow.
    this.needsSwap = false;
    const options = { type: THREE.HalfFloatType, samples, depthBuffer: true };
    this.targetA = new THREE.WebGLRenderTarget(1, 1, options);
    this.targetB = new THREE.WebGLRenderTarget(1, 1, options);
    this.uniforms.tA.value = this.targetA.texture;
    this.uniforms.tB.value = this.targetB.texture;
    this.fullscreenMaterial = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
  }

  render(renderer: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget | null) {
    renderer.setRenderTarget(this.renderToScreen ? null : inputBuffer);
    renderer.render(this.scene, this.camera);
  }

  setSize(width: number, height: number) {
    this.targetA.setSize(width, height);
    this.targetB.setSize(width, height);
    this.uniforms.uResolution.value.set(width, height);
  }
}
