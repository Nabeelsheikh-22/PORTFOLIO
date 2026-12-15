import * as THREE from "three";
import { gsap } from "gsap";
import { content } from "@/content";
import { curlNoise } from "@/engine/lib/glsl";
import { loadOptionalImage } from "@/engine/lib/assets";
import { BaseScene, type Pointer } from "@/engine/scenes/BaseScene";

const { smoothstep, damp, degToRad } = THREE.MathUtils;

const FOV = 35;
const PORTRAIT_HEIGHT = 2.4;
const BASE_DISTANCE = 4.8;
const CYAN = new THREE.Color("#7fe7ff");

const pointsVertex = /* glsl */ `
uniform float uTime;
uniform float uIntro;
uniform float uScan;
uniform float uDisperse;
uniform float uPointScale;
uniform vec2 uMouse;
uniform float uMouseStrength;
uniform vec3 uCyan;
attribute vec2 aUv;
attribute vec4 aData;
varying vec3 vColor;
varying float vAlpha;

${curlNoise}

void main() {
  float lum = aData.x;
  float edge = aData.y;
  float seed = aData.z;
  float mask = aData.w;
  vec3 p = position;

  // Intro: Sobel edges draw in as a wireframe silhouette, then the rest fills in.
  float isEdge = smoothstep(0.2, 0.5, edge);
  float edgeIn = smoothstep(seed * 0.7, seed * 0.7 + 0.3, uIntro / 0.45) * isEdge;
  float fillIn = smoothstep(0.38 + seed * 0.4, 0.5 + seed * 0.4, uIntro);
  p.z -= (1.0 - fillIn) * (1.0 - isEdge) * 0.6;

  vec2 away = p.xy - uMouse;
  float repel = smoothstep(0.35, 0.0, length(away)) * uMouseStrength;
  p.xy += normalize(away + 1e-5) * repel * 0.1;
  p.z += repel * 0.12;

  // Dispersal starts at the lower face and spreads upwards.
  float spread = smoothstep(aUv.y - 0.2, aUv.y + 0.1, uDisperse * 1.4 - 0.15);
  if (spread > 0.0) {
    vec3 flow = curlNoise(p * 1.4 + vec3(0.0, 0.0, uTime * 0.12));
    p += flow * spread * 0.9;
    p.z += spread * spread * 2.6;
    p.y += spread * 0.25;
  }

  float scan = exp(-pow((aUv.y - uScan) * 36.0, 2.0));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float size = mix(0.3, 1.0, lum) * fillIn + isEdge * edgeIn * 0.8 * (1.0 - fillIn * 0.5);
  gl_PointSize = uPointScale * size * (1.0 + scan * 1.2 + spread * 0.6) / -mv.z;

  float alpha = max(fillIn * mix(0.12, 1.0, lum), edgeIn * (1.0 - fillIn * 0.6));
  vAlpha = alpha * mask * (1.0 - smoothstep(0.45, 1.0, spread));

  vec3 base = mix(vec3(0.82, 0.92, 1.0), uCyan, 0.25) * (0.6 + lum * 0.9);
  vec3 iridescent = mix(uCyan, vec3(0.25, 0.45, 1.0), 0.5 + 0.5 * sin(seed * 12.0 + uTime + aUv.y * 6.0));
  vColor = mix(base, iridescent * 1.6, spread);
  vColor += uCyan * (scan * 2.5 + edgeIn * (1.0 - fillIn) * 1.5);
}
`;

const pointsFragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;

void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float soft = smoothstep(0.5, 0.15, d);
  gl_FragColor = vec4(vColor * vAlpha * soft, 1.0);
}
`;

const gridVertex = /* glsl */ `
varying vec2 vUv;
varying float vHeight;
varying float vOffCenter;

void main() {
  vUv = uv;
  vHeight = position.y;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vOffCenter = length(normalize(mv.xyz).xy);
  gl_Position = projectionMatrix * mv;
}
`;

const gridFragment = /* glsl */ `
uniform float uOpacity;
uniform float uScan;
uniform vec3 uCyan;
varying vec2 vUv;
varying float vHeight;
varying float vOffCenter;

void main() {
  vec2 g = vUv * vec2(72.0, 36.0);
  vec2 lines = abs(fract(g - 0.5) - 0.5) / max(fwidth(g), vec2(1e-4));
  float line = 1.0 - min(min(lines.x, lines.y), 1.0);
  float scan = exp(-pow((vHeight / 9.0 * 0.5 + 0.5 - uScan) * 20.0, 2.0));
  // Keep the chamber walls out from behind the portrait.
  float clear = smoothstep(0.08, 0.4, vOffCenter);
  vec3 color = mix(vec3(1.0), uCyan * 2.0, scan);
  gl_FragColor = vec4(color, line * uOpacity * clear * (1.0 + scan * 2.0));
}
`;

type Grid = { width: number; height: number; lum: Float32Array; depth: Float32Array | null };

function sampleImage(source: CanvasImageSource, aspect: number, count: number, depthSource: CanvasImageSource | null): Grid {
  const height = Math.round(Math.sqrt(count / aspect));
  const width = Math.round(height * aspect);
  const read = (image: CanvasImageSource) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("2D canvas is not available");
    ctx.drawImage(image, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);
    const out = new Float32Array(width * height);
    for (let i = 0; i < out.length; i++) {
      out[i] = (0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]) / 255;
    }
    return out;
  };
  return { width, height, lum: read(source), depth: depthSource ? read(depthSource) : null };
}

function sobel({ width, height, lum }: Grid) {
  const edges = new Float32Array(width * height);
  let max = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const at = (dx: number, dy: number) => lum[(y + dy) * width + x + dx];
      const gx = -at(-1, -1) - 2 * at(-1, 0) - at(-1, 1) + at(1, -1) + 2 * at(1, 0) + at(1, 1);
      const gy = -at(-1, -1) - 2 * at(0, -1) - at(1, -1) + at(-1, 1) + 2 * at(0, 1) + at(1, 1);
      const magnitude = Math.hypot(gx, gy);
      edges[y * width + x] = magnitude;
      if (magnitude > max) max = magnitude;
    }
  }
  for (let i = 0; i < edges.length; i++) edges[i] = Math.min(1, edges[i] / (max * 0.45));
  return edges;
}

// Stand-in bust used when no portrait photo is configured or it fails to load.
function placeholderPortrait() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not available");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);
  const light = ctx.createRadialGradient(size * 0.42, size * 0.32, 10, size * 0.5, size * 0.45, size * 0.5);
  light.addColorStop(0, "#e8e8e8");
  light.addColorStop(1, "#1a1a1a");
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.ellipse(size * 0.5, size * 0.38, size * 0.15, size * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(size * 0.43, size * 0.52, size * 0.14, size * 0.12);
  ctx.beginPath();
  ctx.moveTo(size * 0.1, size);
  ctx.quadraticCurveTo(size * 0.14, size * 0.66, size * 0.5, size * 0.62);
  ctx.quadraticCurveTo(size * 0.86, size * 0.66, size * 0.9, size);
  ctx.fill();
  return canvas;
}

export class HeroScene extends BaseScene {
  private static introPlayed = false;

  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  override readonly keyframe = 0;

  private readonly group = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private readonly ndc = new THREE.Vector2();
  private readonly hit = new THREE.Vector3();
  private readonly inverse = new THREE.Matrix4();
  private readonly ray = new THREE.Ray();
  private readonly tweens: gsap.core.Tween[] = [];

  private readonly pointsUniforms = {
    uTime: { value: 0 },
    uIntro: { value: 0 },
    uScan: { value: -1 },
    uDisperse: { value: 0 },
    uPointScale: { value: 1 },
    uMouse: { value: new THREE.Vector2(10, 10) },
    uMouseStrength: { value: 0 },
    uCyan: { value: CYAN },
  };
  private readonly gridUniforms = {
    uOpacity: { value: 0 },
    uScan: { value: -1 },
    uCyan: { value: CYAN },
  };

  private portraitWidth = PORTRAIT_HEIGHT;
  private rows = 1;
  private distance = BASE_DISTANCE;
  private viewport = { width: 1, height: 1 };

  async load(manager: THREE.LoadingManager) {
    this.scene.background = new THREE.Color("#050505");
    this.scene.add(this.group);

    const { portrait, portraitDepth } = content.assets;
    const [photo, depth] = await Promise.all([
      portrait ? loadOptionalImage(portrait, manager) : null,
      portraitDepth ? loadOptionalImage(portraitDepth, manager) : null,
    ]);

    manager.itemStart("hero:points");
    const source = photo ?? placeholderPortrait();
    const aspect = photo ? photo.width / photo.height : 1;
    const { quality } = this.ctx;
    const count = (quality.mobile ? 35_000 : 120_000) * (quality.low ? 0.5 : 1);
    const grid = sampleImage(source, aspect, count, depth);
    this.buildPoints(grid, aspect);
    this.buildDome();
    this.resize(this.viewport.width, this.viewport.height);
    manager.itemEnd("hero:points");

    if (HeroScene.introPlayed || quality.reducedMotion) this.finishIntro();
  }

  enter() {
    if (HeroScene.introPlayed) return;
    HeroScene.introPlayed = true;
    const points = this.pointsUniforms;
    this.tweens.push(
      gsap.to(points.uIntro, { value: 1, duration: 2.2, delay: 0.3, ease: "none" }),
      gsap.to(this.gridUniforms.uOpacity, { value: 0.25, duration: 1.2, delay: 0.3 }),
      gsap.fromTo(points.uScan, { value: 1.15 }, { value: -0.15, duration: 0.8, delay: 1.9, ease: "power1.inOut" }),
      gsap.fromTo(this.gridUniforms.uScan, { value: 1.1 }, { value: -0.1, duration: 0.8, delay: 1.9, ease: "power1.inOut" }),
    );
  }

  update(local: number, time: number, delta: number, pointer: Pointer) {
    const uniforms = this.pointsUniforms;
    uniforms.uTime.value = time;
    uniforms.uDisperse.value = smoothstep(local, 0.12, 0.95);

    this.group.rotation.y = degToRad(6) * pointer.x;
    this.group.rotation.x = -degToRad(6) * pointer.y;
    this.group.updateMatrixWorld();

    this.ndc.set(pointer.x, pointer.y);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    this.inverse.copy(this.group.matrixWorld).invert();
    this.ray.copy(this.raycaster.ray).applyMatrix4(this.inverse);
    if (this.ray.intersectPlane(this.plane, this.hit)) uniforms.uMouse.value.set(this.hit.x, this.hit.y);
    const active = pointer.speed > 0.05 ? 1 : 0;
    uniforms.uMouseStrength.value = damp(uniforms.uMouseStrength.value, active, active ? 6 : 0.8, delta);

    this.camera.position.z = this.distance * (1 - local * 0.18);
  }

  resize(width: number, height: number) {
    this.viewport = { width, height };
    const aspect = width / height;
    this.camera.aspect = aspect;
    const fitWidth = (this.portraitWidth * 0.62) / (Math.tan(degToRad(FOV / 2)) * aspect);
    this.distance = Math.max(BASE_DISTANCE, fitWidth);
    this.camera.position.set(0, 0, this.distance);
    this.camera.updateProjectionMatrix();
    const pixelsPerUnit = (height * this.ctx.renderer.getPixelRatio()) / (2 * Math.tan(degToRad(FOV / 2)));
    this.pointsUniforms.uPointScale.value = (PORTRAIT_HEIGHT / this.rows) * pixelsPerUnit * 1.35;
  }

  dispose() {
    this.tweens.forEach((tween) => tween.kill());
    super.dispose();
  }

  private finishIntro() {
    this.pointsUniforms.uIntro.value = 1;
    this.gridUniforms.uOpacity.value = 0.25;
  }

  private buildPoints(grid: Grid, aspect: number) {
    const { width, height, lum } = grid;
    const edges = sobel(grid);
    const portraitWidth = PORTRAIT_HEIGHT * aspect;
    const positions: number[] = [];
    const uvs: number[] = [];
    const data: number[] = [];

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const u = x / (width - 1);
        const v = 1 - y / (height - 1);
        // Fade to black towards the edges so the busy photo background falls away.
        const radius = Math.hypot(u - 0.5, (v - 0.5) * 0.85);
        const mask = 1 - smoothstep(radius, 0.3, 0.48);
        const l = smoothstep(lum[i], 0.06, 0.94);
        if (mask <= 0 || (l < 0.03 && edges[i] < 0.08)) continue;
        const depth = grid.depth ? grid.depth[i] : l;
        positions.push((u - 0.5) * portraitWidth, (v - 0.5) * PORTRAIT_HEIGHT, (depth - 0.5) * 0.3);
        uvs.push(u, v);
        data.push(l, edges[i], Math.random(), mask);
      }
    }

    const geometry = this.own(new THREE.BufferGeometry());
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("aUv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("aData", new THREE.Float32BufferAttribute(data, 4));
    const material = this.own(
      new THREE.ShaderMaterial({
        uniforms: this.pointsUniforms,
        vertexShader: pointsVertex,
        fragmentShader: pointsFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    this.group.add(points);
    this.portraitWidth = portraitWidth;
    this.rows = height;
  }

  private buildDome() {
    const geometry = this.own(new THREE.SphereGeometry(9, 96, 48));
    const material = this.own(
      new THREE.ShaderMaterial({
        uniforms: this.gridUniforms,
        vertexShader: gridVertex,
        fragmentShader: gridFragment,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
      }),
    );
    const dome = new THREE.Mesh(geometry, material);
    dome.renderOrder = -1;
    this.scene.add(dome);
  }
}
