import * as THREE from "three";
import { canvasTexture, mulberry32 } from "@/engine/lib/assets";
import { BaseScene, type Pointer } from "@/engine/scenes/BaseScene";

const { smoothstep, lerp, degToRad } = THREE.MathUtils;

const FOV = 70;
const GAP = 6;
const START_Z = 8;
const END_Z = -100;
const FOG = new THREE.Color(0.95, 1.08, 1.25);
// The red window on the right-hand facade that becomes the portal into the contact scene.
const PORTAL = new THREE.Vector3(GAP / 2 - 0.03, 50, -110);

const facadeVertex = /* glsl */ `
attribute float aSeed;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vSeed;

void main() {
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vSeed = aSeed;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const facadeFragment = /* glsl */ `
uniform sampler2D uWindows;
uniform vec3 uFog;
uniform float uDensity;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vSeed;

void main() {
  vec3 n = normalize(vNormal);
  vec2 uv = (abs(n.x) > 0.5 ? vWorld.zy : vWorld.xy) / vec2(8.0, 16.0) + vSeed * 7.31;
  vec3 texel = texture2D(uWindows, uv).rgb;
  float lit = smoothstep(0.45, 0.7, dot(texel, vec3(0.2126, 0.7152, 0.0722)));
  float facing = abs(n.y) > 0.5 ? 0.5 : (abs(n.x) > 0.5 ? 1.0 : 0.7);
  float skyLight = 1.0 + smoothstep(20.0, 140.0, vWorld.y) * 0.8;
  vec3 color = texel * (1.0 - lit) * facing * skyLight * vec3(0.55, 0.7, 0.95) + texel * lit * 2.6;

  float dist = distance(cameraPosition, vWorld);
  float fog = 1.0 - exp(-pow(uDensity * dist, 2.0));
  fog = max(fog, smoothstep(50.0, 190.0, vWorld.y) * 0.92);
  gl_FragColor = vec4(mix(color, uFog, fog), 1.0);
}
`;

const portalFragment = /* glsl */ `
uniform sampler2D uPortal;
uniform vec2 uResolution;
uniform float uReveal;
uniform float uPulse;
varying vec2 vUv;

void main() {
  vec3 red = vec3(4.0, 0.22, 0.18) * (0.75 + 0.25 * uPulse);
  // Screen-space lookup: once the window fills the view it shows exactly the next scene's frame.
  vec3 through = texture2D(uPortal, gl_FragCoord.xy / uResolution).rgb;
  gl_FragColor = vec4(mix(red, through, uReveal), 1.0);
}
`;

function drawWindows(ctx: CanvasRenderingContext2D) {
  const { width, height } = ctx.canvas;
  const rand = mulberry32(1337);
  const cols = 8;
  const rows = 24;
  const cw = width / cols;
  const rh = height / rows;
  ctx.fillStyle = "#1a2636";
  ctx.fillRect(0, 0, width, height);
  for (let row = 0; row < rows; row++) {
    if (row % 6 === 0) {
      ctx.fillStyle = "#2b3a4d";
      ctx.fillRect(0, row * rh, width, rh);
      continue;
    }
    for (let col = 0; col < cols; col++) {
      const lit = rand() < 0.14;
      ctx.fillStyle = lit
        ? ["#ffe2a8", "#cfe6ff", "#9fd0ff"][Math.floor(rand() * 3)]
        : `rgb(${10 + rand() * 10}, ${18 + rand() * 12}, ${28 + rand() * 14})`;
      ctx.fillRect(col * cw + 4, row * rh + 4, cw - 8, rh - 7);
    }
  }
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  for (let col = 0; col < cols; col += 4) ctx.fillRect(col * cw, 0, 3, height);
}

export class CityScene extends BaseScene {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 400);

  private readonly portalUniforms = {
    uPortal: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uReveal: { value: 0 },
    uPulse: { value: 0 },
  };
  private readonly look = new THREE.Vector3();
  private readonly path = new THREE.Vector3();
  private readonly approach = new THREE.Vector3(PORTAL.x - 0.28, PORTAL.y, PORTAL.z);
  private readonly up = new THREE.Vector3(0, 1, 0);
  private portal!: THREE.Mesh;

  async load() {
    this.scene.background = FOG.clone();
    this.grade.tint.setRGB(0.82, 0.95, 1.18);
    this.grade.saturation = 0.75;

    const windows = this.own(canvasTexture(256, 512, drawWindows));
    windows.wrapS = THREE.RepeatWrapping;
    windows.wrapT = THREE.RepeatWrapping;
    this.buildBuildings(windows);

    this.portal = new THREE.Mesh(
      this.own(new THREE.PlaneGeometry(1, 1)),
      this.own(
        new THREE.ShaderMaterial({
          uniforms: this.portalUniforms,
          vertexShader: /* glsl */ `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: portalFragment,
          depthTest: false,
        }),
      ),
    );
    this.portal.position.copy(PORTAL);
    this.portal.renderOrder = 1;
    this.portal.visible = false;
    this.scene.add(this.portal);
  }

  setPortalTexture(texture: THREE.Texture) {
    this.portalUniforms.uPortal.value = texture;
  }

  update(local: number, time: number, _delta: number, pointer: Pointer) {
    const camera = this.camera;
    const fly = smoothstep(local, 0.8, 1);

    this.path.set(pointer.x * 0.4, pointer.y * 0.2, lerp(START_Z, END_Z, local));
    camera.position.copy(this.path).lerp(this.approach, fly);

    this.look.set(pointer.x * 3, 120, this.path.z - 50).lerp(PORTAL, fly);
    camera.up.copy(this.up);
    camera.lookAt(this.look);
    camera.rotateZ(degToRad(lerp(0, 40, smoothstep(local, 0, 0.8)) * (1 - fly)));

    // One window turns red, then grows and opens onto the contact scene as the camera flies through.
    const red = smoothstep(local, 0.68, 0.78);
    this.portal.visible = red > 0;
    this.portal.lookAt(camera.position);
    this.portal.scale.set(lerp(1.4, 3.2, fly) * red, lerp(2.1, 3.2, fly) * red, 1);
    this.portalUniforms.uPulse.value = 0.5 + 0.5 * Math.sin(time * 6);
    this.portalUniforms.uReveal.value = smoothstep(local, 0.8, 0.95);
    this.portalCover = smoothstep(local, 0.88, 1);
  }

  resize(width: number, height: number) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const ratio = this.ctx.renderer.getPixelRatio();
    this.portalUniforms.uResolution.value.set(width * ratio, height * ratio);
  }

  private buildBuildings(windows: THREE.Texture) {
    const rand = mulberry32(2024);
    const transforms: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    const add = (x: number, y: number, z: number, w: number, h: number, d: number) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      transforms.push(dummy.matrix.clone());
    };

    const layers = this.ctx.quality.low || this.ctx.quality.mobile ? 1 : 2;
    for (const side of [-1, 1]) {
      for (let layer = 0; layer < layers; layer++) {
        let z = 40;
        while (z > -230) {
          const depth = 5 + rand() * 8;
          const width = 4 + rand() * 5;
          const height = (layer ? 90 : 60) + rand() * 110;
          const inner = GAP / 2 + layer * (9 + rand() * 2);
          add(side * (inner + width / 2), height / 2 - 2, z - depth / 2, width, height, depth);
          z -= depth + rand() * 1.2;
        }
      }
    }
    // Skywalks bridging the canyon.
    for (let i = 0; i < 10; i++) {
      add(0, 20 + rand() * 90, 20 - i * 24 - rand() * 10, GAP, 2 + rand() * 2.5, 2.5 + rand() * 3);
    }
    // A block that always carries the portal window, a hair proud of its neighbours to avoid z-fighting.
    add(GAP / 2 - 0.01 + 3, 45, PORTAL.z, 6, 94, 7);

    const geometry = this.own(new THREE.BoxGeometry(1, 1, 1));
    const seeds = new Float32Array(transforms.length).map(() => rand());
    geometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));
    const material = this.own(
      new THREE.ShaderMaterial({
        uniforms: {
          uWindows: { value: windows },
          uFog: { value: FOG },
          uDensity: { value: 0.011 },
        },
        vertexShader: facadeVertex,
        fragmentShader: facadeFragment,
      }),
    );
    const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
    transforms.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }
}
