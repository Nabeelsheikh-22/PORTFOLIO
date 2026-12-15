import * as THREE from "three";
import { content } from "@/content";
import { loadOptionalImage, mulberry32 } from "@/engine/lib/assets";
import { BaseScene, type Pointer } from "@/engine/scenes/BaseScene";

const { lerp } = THREE.MathUtils;

const FOV = 50;
const GLITCH_SECONDS = 0.25;

const fullscreenVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
}
`;

// Photo mode: depth-based parallax driven by the mouse; luminance stands in when there is no depth map.
const photoFragment = /* glsl */ `
uniform sampler2D uImage;
uniform sampler2D uDepth;
uniform float uHasDepth;
uniform vec2 uMouse;
uniform vec2 uCover;
varying vec2 vUv;

void main() {
  vec2 uv = (vUv - 0.5) * uCover + 0.5;
  float depth = uHasDepth > 0.5
    ? texture2D(uDepth, uv).r
    : dot(texture2D(uImage, uv).rgb, vec3(0.299, 0.587, 0.114));
  uv += uMouse * (depth - 0.5) * 0.03;
  gl_FragColor = vec4(texture2D(uImage, uv).rgb, 1.0);
}
`;

const skyFragment = /* glsl */ `
varying vec2 vUv;
void main() {
  float glow = pow(1.0 - smoothstep(0.0, 0.7, distance(vUv, vec2(0.5, 0.62))), 1.6);
  vec3 low = vec3(0.12, 0.004, 0.003);
  vec3 high = vec3(2.2, 0.32, 0.12);
  gl_FragColor = vec4(mix(low, high, glow), 1.0);
}
`;

const lanternVertex = /* glsl */ `
uniform float uTime;
uniform float uScale;
attribute float aSeed;
attribute float aSize;
varying float vSeed;

void main() {
  vec3 p = position;
  p.y += sin(uTime * 0.8 + aSeed * 6.28) * 0.05;
  p.x += sin(uTime * 0.5 + aSeed * 3.1) * 0.02;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uScale * aSize / -mv.z;
  vSeed = aSeed;
}
`;

const lanternFragment = /* glsl */ `
uniform float uTime;
varying float vSeed;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  // Paper lanterns are a little taller than they are wide.
  float d = length(c * vec2(1.25, 1.0)) * 2.0;
  if (d > 1.0) discard;
  float core = 1.0 - smoothstep(0.0, 0.45, d);
  float halo = pow(1.0 - d, 2.0);
  float flicker = 0.9 + 0.1 * sin(uTime * 9.0 + vSeed * 40.0);
  vec3 color = mix(vec3(3.2, 0.7, 0.2), vec3(3.4, 1.6, 0.6), core);
  gl_FragColor = vec4(color * (core * 1.2 + halo * 0.7) * flicker, 1.0);
}
`;

export class ContactScene extends BaseScene {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 80);
  override readonly keyframe = 0.2;

  private readonly look = new THREE.Vector3();
  private readonly lanternUniforms = { uTime: { value: 0 }, uScale: { value: 1 } };
  private photoUniforms: {
    uImage: { value: THREE.Texture };
    uDepth: { value: THREE.Texture | null };
    uHasDepth: { value: number };
    uMouse: { value: THREE.Vector2 };
    uCover: { value: THREE.Vector2 };
  } | null = null;
  private imageAspect = 1;
  private viewport = { width: 1, height: 1 };
  private nextGlitch = 3;
  private glitchStart = -10;

  async load(manager: THREE.LoadingManager) {
    this.scene.background = new THREE.Color("#120202");
    this.grade.tint.setRGB(1.12, 0.84, 0.8);
    this.grade.saturation = 1.1;

    const { alley, alleyDepth } = content.assets;
    const [photo, depth] = await Promise.all([
      alley ? loadOptionalImage(alley, manager) : null,
      alleyDepth ? loadOptionalImage(alleyDepth, manager) : null,
    ]);
    if (photo) this.buildPhoto(photo, depth);
    else this.buildAlley();
    this.resize(this.viewport.width, this.viewport.height);
  }

  update(local: number, time: number, _delta: number, pointer: Pointer) {
    const { quality } = this.ctx;

    if (this.photoUniforms) {
      this.photoUniforms.uMouse.value.set(pointer.x, pointer.y);
    } else {
      this.lanternUniforms.uTime.value = time;
      this.camera.position.set(pointer.x * 0.35, 0.2 + pointer.y * 0.18, lerp(5, 3.6, local));
      this.camera.lookAt(this.look.set(pointer.x * 0.4, 1.1, -20));
    }

    // Periodic displacement glitch, plus one whenever the mouse moves fast.
    if (quality.reducedMotion) {
      this.grade.glitch = 0;
      return;
    }
    const age = time - this.glitchStart;
    if (time >= this.nextGlitch || (pointer.speed > 3 && age > 0.6)) {
      this.glitchStart = time;
      this.nextGlitch = time + 3.5 + Math.random();
    }
    const active = time - this.glitchStart < GLITCH_SECONDS;
    const stutter = Math.floor(time * 25) % 3 !== 0 ? 1 : 0.35;
    this.grade.glitch = active ? (1 - (time - this.glitchStart) / GLITCH_SECONDS) * stutter : 0;
  }

  resize(width: number, height: number) {
    this.viewport = { width, height };
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.lanternUniforms.uScale.value = height * this.ctx.renderer.getPixelRatio() * 0.16;
    if (this.photoUniforms) {
      this.photoUniforms.uCover.value.set(
        aspect > this.imageAspect ? 1 : aspect / this.imageAspect,
        aspect > this.imageAspect ? this.imageAspect / aspect : 1,
      );
    }
  }

  private buildPhoto(photo: HTMLImageElement, depth: HTMLImageElement | null) {
    const texture = (image: HTMLImageElement, color: boolean) => {
      const t = this.own(new THREE.Texture(image));
      if (color) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    };
    this.imageAspect = photo.width / photo.height;
    this.photoUniforms = {
      uImage: { value: texture(photo, true) },
      uDepth: { value: depth ? texture(depth, false) : null },
      uHasDepth: { value: depth ? 1 : 0 },
      uMouse: { value: new THREE.Vector2() },
      uCover: { value: new THREE.Vector2(1, 1) },
    };
    const quad = new THREE.Mesh(
      this.own(new THREE.PlaneGeometry(1, 1)),
      this.own(
        new THREE.ShaderMaterial({
          uniforms: this.photoUniforms,
          vertexShader: fullscreenVertex,
          fragmentShader: photoFragment,
          depthTest: false,
          depthWrite: false,
        }),
      ),
    );
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  // Procedural stand-in when no alley photo is configured: a red gradient, lanterns and fog.
  private buildAlley() {
    const rand = mulberry32(88);
    const { quality } = this.ctx;
    this.scene.fog = new THREE.FogExp2("#3a0606", 0.055);

    const sky = new THREE.Mesh(
      this.own(new THREE.PlaneGeometry(120, 60)),
      this.own(
        new THREE.ShaderMaterial({
          vertexShader: /* glsl */ `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: skyFragment,
          depthWrite: false,
        }),
      ),
    );
    sky.position.set(0, 8, -32);
    sky.renderOrder = -1;
    this.scene.add(sky);

    const ground = new THREE.Mesh(
      this.own(new THREE.PlaneGeometry(8, 40)),
      this.own(new THREE.MeshStandardMaterial({ color: "#120303", roughness: 0.3, metalness: 0.4 })),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -1.2, -12);
    this.scene.add(ground);

    const dummy = new THREE.Object3D();
    const wallMaterial = this.own(new THREE.MeshStandardMaterial({ color: "#1a0505", roughness: 0.9 }));
    const walls: THREE.Matrix4[] = [];
    const signs: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
    const pipes: THREE.Matrix4[] = [];
    const signColors = [new THREE.Color(4, 0.35, 0.3), new THREE.Color(4, 1.2, 0.4), new THREE.Color(3.4, 0.4, 1.6), new THREE.Color(3, 2.6, 2.2)];

    for (const side of [-1, 1]) {
      let z = 6;
      while (z > -28) {
        const depth = 1.5 + rand() * 2.5;
        const width = 1.5 + rand() * 1.5;
        const height = 4 + rand() * 8;
        dummy.position.set(side * (1.9 + width / 2), height / 2 - 1.2, z - depth / 2);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(width, height, depth);
        dummy.updateMatrix();
        walls.push(dummy.matrix.clone());

        const signCount = rand() < 0.75 ? 1 + Math.floor(rand() * 2) : 0;
        for (let s = 0; s < signCount; s++) {
          const vertical = rand() < 0.6;
          dummy.position.set(side * (1.88 - 0.12 * s), 0.8 + rand() * (height - 2.5), z - depth * (0.3 + rand() * 0.4));
          dummy.rotation.set(0, side > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
          dummy.scale.set(vertical ? 0.35 : 1.1, vertical ? 1.4 : 0.35, 1);
          dummy.updateMatrix();
          signs.push({ matrix: dummy.matrix.clone(), color: signColors[Math.floor(rand() * signColors.length)] });
        }
        z -= depth;
      }
      for (let p = 0; p < 3; p++) {
        dummy.position.set(side * 1.8, 1.2 + p * 1.1 + rand() * 0.4, -11);
        dummy.rotation.set(Math.PI / 2, 0, 0);
        dummy.scale.set(1, 34, 1);
        dummy.updateMatrix();
        pipes.push(dummy.matrix.clone());
      }
    }

    const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, matrices: THREE.Matrix4[]) => {
      const mesh = new THREE.InstancedMesh(this.own(geometry), material, matrices.length);
      matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      this.scene.add(mesh);
      return mesh;
    };
    instanced(new THREE.BoxGeometry(1, 1, 1), wallMaterial, walls);
    instanced(
      new THREE.CylinderGeometry(0.05, 0.05, 1, 8),
      this.own(new THREE.MeshStandardMaterial({ color: "#2a0c08", roughness: 0.5, metalness: 0.6 })),
      pipes,
    );
    const signMesh = instanced(
      new THREE.PlaneGeometry(1, 1),
      this.own(new THREE.MeshBasicMaterial({ color: "#ffffff", fog: false })),
      signs.map((sign) => sign.matrix),
    );
    signs.forEach((sign, i) => signMesh.setColorAt(i, sign.color));

    const lanternCount = quality.low ? 24 : 44;
    const positions = new Float32Array(lanternCount * 3);
    const seeds = new Float32Array(lanternCount);
    const sizes = new Float32Array(lanternCount);
    for (let i = 0; i < lanternCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      positions.set([side * (0.4 + rand() * 1.2), 2 + rand() * 1.4, 4 - (i / lanternCount) * 30 - rand()], i * 3);
      seeds[i] = rand();
      sizes[i] = 1 + rand() * 0.6;
    }
    const lanternGeometry = this.own(new THREE.BufferGeometry());
    lanternGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    lanternGeometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    lanternGeometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    const lanterns = new THREE.Points(
      lanternGeometry,
      this.own(
        new THREE.ShaderMaterial({
          uniforms: this.lanternUniforms,
          vertexShader: lanternVertex,
          fragmentShader: lanternFragment,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      ),
    );
    lanterns.frustumCulled = false;
    this.scene.add(lanterns);

    this.scene.add(new THREE.AmbientLight("#ff5a3a", 0.25));
    for (let i = 0; i < 3; i++) {
      const light = new THREE.PointLight(i === 1 ? "#ff8a3a" : "#ff2a1a", 18, 12, 2);
      light.position.set(i === 1 ? 0.6 : -0.6, 2.6, 2 - i * 8);
      this.scene.add(light);
    }
  }
}
