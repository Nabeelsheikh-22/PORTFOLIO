import * as THREE from "three";
import { content } from "@/content";
import { loadOptionalVideo, mulberry32 } from "@/engine/lib/assets";
import { BaseScene, type Pointer } from "@/engine/scenes/BaseScene";

const { smoothstep, lerp, damp, degToRad } = THREE.MathUtils;

const FOV = 60;
const SEGMENT = 3;
const TRAVEL = 40;
const CHANNELS = 12;
const ROWS = 2;
const PCBS = 3;
const LEDS_PER_PCB = 4;
const ARMS = 2;
const CABLES_PER_SIDE = 6;
const CABLE_COLORS = ["#ff3b1f", "#ff6a1a", "#ffb21a", "#ff3b1f", "#ff8a2a", "#ffd04a"];
const LED_COLORS = [new THREE.Color(3, 0.2, 0.1), new THREE.Color(0.3, 3, 0.4), new THREE.Color(3, 1.6, 0.2)];

type Part = { mesh: THREE.InstancedMesh; perSegment: number };

export class AboutScene extends BaseScene {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60);

  private readonly slots = this.ctx.quality.low || this.ctx.quality.mobile ? 8 : 14;
  private readonly slotSegment: number[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly tunnel = new THREE.Group();
  private readonly cables = new THREE.Group();
  private readonly lamp = new THREE.PointLight("#ffb38a", 10, 14, 2);
  private readonly glow = new THREE.PointLight("#ff3b1f", 8, 10, 2);
  // Built in load() unless a tunnel video replaces the procedural tunnel.
  private parts!: Record<
    "base" | "walls" | "slots" | "caps" | "knobs" | "pcbs" | "leds" | "mounts" | "uppers" | "forearms" | "grippers",
    Part
  >;
  private ledColors!: THREE.InstancedBufferAttribute;
  private capPhases: Float32Array = new Float32Array(0);
  private capBases: Float32Array = new Float32Array(0);
  private light!: THREE.Mesh;
  private video: HTMLVideoElement | null = null;
  private drift = 0;

  async load() {
    this.scene.background = new THREE.Color("#050505");
    this.scene.fog = new THREE.FogExp2("#050505", 0.075);
    this.grade.tint.setRGB(1, 0.96, 0.92);
    this.scene.add(this.camera);

    const { tunnelVideo } = content.assets;
    this.video = tunnelVideo ? await loadOptionalVideo(tunnelVideo) : null;
    if (this.video) {
      this.buildVideoPlane(this.video);
      return;
    }

    this.scene.add(this.tunnel, this.cables, new THREE.AmbientLight("#ffffff", 0.08), this.lamp, this.glow);
    this.buildParts();
    this.buildCables();
    this.buildLight();
  }

  enter() {
    this.video?.play().catch((error: unknown) => {
      // Leaving the scene pauses the video, which interrupts a pending play(); that is expected.
      if (!(error instanceof DOMException && error.name === "AbortError")) reportError(error);
    });
  }

  exit() {
    this.video?.pause();
  }

  update(local: number, time: number, delta: number, pointer: Pointer) {
    const camera = this.camera;
    const pitch = smoothstep(local, 0.82, 1);
    this.drift = damp(this.drift, Math.sin(time * 0.35) * 0.12, 2, delta);

    camera.position.set(
      Math.sin(time * 0.21) * 0.05 + pointer.x * 0.08,
      0.05 + Math.sin(time * 0.3) * 0.03 + pointer.y * 0.05,
      -local * TRAVEL + this.drift,
    );
    camera.rotation.set(degToRad(lerp(0, 64, pitch)) + pointer.y * 0.02, -pointer.x * 0.03, 0);
    if (this.video) return;

    this.recycle(camera.position.z);
    this.animateCaps(time);
    this.cables.position.z = -Math.floor(-camera.position.z / SEGMENT) * SEGMENT;
    this.lamp.position.set(0, 1.2, camera.position.z - 3);
    this.glow.position.set(0, -0.6, camera.position.z - 6);
    this.light.position.set(0, 5.5, camera.position.z - 2.6);
  }

  resize(width: number, height: number) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    if (this.video) {
      this.video.pause();
      this.video.removeAttribute("src");
      this.video.load();
    }
    super.dispose();
  }

  private buildVideoPlane(video: HTMLVideoElement) {
    const texture = this.own(new THREE.VideoTexture(video));
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = this.own(new THREE.MeshBasicMaterial({ map: texture, fog: false }));
    const plane = new THREE.Mesh(this.own(new THREE.PlaneGeometry(1, 1)), material);
    const height = 2 * Math.tan(degToRad(FOV / 2));
    plane.scale.set(height * (video.videoWidth / video.videoHeight), height, 1);
    plane.position.z = -1;
    this.camera.add(plane);
  }

  private instanced(geometry: THREE.BufferGeometry, material: THREE.Material, perSegment: number): Part {
    const mesh = new THREE.InstancedMesh(this.own(geometry), material, perSegment * this.slots);
    mesh.frustumCulled = false;
    this.tunnel.add(mesh);
    return { mesh, perSegment };
  }

  private buildParts() {
    const console_ = this.own(new THREE.MeshStandardMaterial({ color: "#161616", roughness: 0.45, metalness: 0.4 }));
    const black = this.own(new THREE.MeshStandardMaterial({ color: "#0a0a0a", roughness: 0.7 }));
    const light = this.own(new THREE.MeshStandardMaterial({ color: "#d9d9d9", roughness: 0.35, metalness: 0.1 }));
    const white = this.own(new THREE.MeshStandardMaterial({ color: "#ececec", roughness: 0.4 }));
    const pcb = this.own(new THREE.MeshStandardMaterial({ color: "#1d5c33", roughness: 0.6, emissive: "#0b2a16" }));
    const led = this.own(new THREE.MeshBasicMaterial({ color: "#ffffff" }));

    this.parts = {
      base: this.instanced(new THREE.BoxGeometry(4.9, 0.25, SEGMENT), console_, 1),
      walls: this.instanced(new THREE.BoxGeometry(0.12, 3.4, SEGMENT), black, 2),
      slots: this.instanced(new THREE.BoxGeometry(0.035, 0.012, 0.55), black, CHANNELS * ROWS),
      caps: this.instanced(new THREE.BoxGeometry(0.13, 0.07, 0.09), light, CHANNELS * ROWS),
      knobs: this.instanced(new THREE.CylinderGeometry(0.055, 0.06, 0.06, 14), light, CHANNELS * ROWS * 2),
      pcbs: this.instanced(new THREE.BoxGeometry(0.5, 0.04, 0.34), pcb, PCBS),
      leds: this.instanced(new THREE.BoxGeometry(0.035, 0.03, 0.035), led, PCBS * LEDS_PER_PCB),
      mounts: this.instanced(new THREE.BoxGeometry(0.22, 0.5, 0.26), white, ARMS),
      uppers: this.instanced(new THREE.BoxGeometry(0.9, 0.12, 0.13), white, ARMS),
      forearms: this.instanced(new THREE.BoxGeometry(0.7, 0.09, 0.1), white, ARMS),
      grippers: this.instanced(new THREE.BoxGeometry(0.1, 0.22, 0.07), white, ARMS),
    };
    this.ledColors = new THREE.InstancedBufferAttribute(new Float32Array(this.parts.leds.mesh.count * 3), 3);
    this.parts.leds.mesh.instanceColor = this.ledColors;
    this.capPhases = new Float32Array(this.parts.caps.mesh.count);
    this.capBases = new Float32Array(this.parts.caps.mesh.count * 3);
    for (let slot = 0; slot < this.slots; slot++) this.slotSegment[slot] = Number.NaN;
    this.recycle(0);
  }

  // Each slot holds one tunnel segment; segments behind the camera are rewritten further ahead.
  private recycle(cameraZ: number) {
    const first = Math.floor(-cameraZ / SEGMENT) - 1;
    for (let slot = 0; slot < this.slots; slot++) {
      const segment = first + ((((slot - first) % this.slots) + this.slots) % this.slots);
      if (this.slotSegment[slot] === segment) continue;
      this.slotSegment[slot] = segment;
      this.writeSegment(slot, segment);
    }
  }

  private place(part: Part, index: number) {
    this.dummy.updateMatrix();
    part.mesh.setMatrixAt(index, this.dummy.matrix);
    part.mesh.instanceMatrix.needsUpdate = true;
  }

  private writeSegment(slot: number, segment: number) {
    const parts = this.parts;
    const rand = mulberry32(segment * 2654435761);
    const z0 = -segment * SEGMENT;
    const center = z0 - SEGMENT / 2;
    const d = this.dummy;
    const reset = () => {
      d.position.set(0, 0, 0);
      d.rotation.set(0, 0, 0);
      d.scale.set(1, 1, 1);
    };

    reset();
    d.position.set(0, -1.125, center);
    this.place(parts.base, slot);

    for (let side = 0; side < 2; side++) {
      reset();
      d.position.set(side ? 3.05 : -3.05, 0.45, center);
      this.place(parts.walls, slot * 2 + side);
    }

    for (let row = 0; row < ROWS; row++) {
      const rowZ = z0 - 0.75 - row * 1.5;
      for (let channel = 0; channel < CHANNELS; channel++) {
        const x = -2.1 + channel * (4.2 / (CHANNELS - 1));
        const index = slot * CHANNELS * ROWS + row * CHANNELS + channel;
        reset();
        d.position.set(x, -0.995, rowZ);
        this.place(parts.slots, index);

        this.capBases.set([x, -0.96, rowZ], index * 3);
        this.capPhases[index] = rand() * Math.PI * 2;
        d.position.set(x, -0.96, rowZ + (rand() - 0.5) * 0.44);
        this.place(parts.caps, index);

        for (let k = 0; k < 2; k++) {
          reset();
          d.position.set(x, -0.97, rowZ - 0.42 - k * 0.2);
          this.place(parts.knobs, index * 2 + k);
        }
      }
    }

    for (let p = 0; p < PCBS; p++) {
      const index = slot * PCBS + p;
      const x = -1.8 + rand() * 3.6;
      const z = z0 - 0.1 - rand() * 0.15 - p * 0.9;
      reset();
      d.position.set(x, -0.98, z);
      d.rotation.y = (rand() - 0.5) * 0.3;
      this.place(parts.pcbs, index);
      for (let l = 0; l < LEDS_PER_PCB; l++) {
        const ledIndex = index * LEDS_PER_PCB + l;
        d.position.set(x - 0.18 + l * 0.12, -0.95, z + 0.1);
        this.place(parts.leds, ledIndex);
        const color = LED_COLORS[Math.floor(rand() * LED_COLORS.length)];
        this.ledColors.setXYZ(ledIndex, color.r, color.g, color.b);
      }
    }
    this.ledColors.needsUpdate = true;

    for (let side = 0; side < ARMS; side++) {
      const s = side ? 1 : -1;
      const index = slot * ARMS + side;
      const joint = new THREE.Vector3(s * 2.86, 0.6 + rand() * 0.4, center + (rand() - 0.5) * 1.2);
      const a1 = -(0.25 + rand() * 0.5);
      const a2 = a1 - (0.5 + rand() * 0.6);
      const dir1 = new THREE.Vector3(-s * Math.cos(a1), Math.sin(a1), 0);
      const dir2 = new THREE.Vector3(-s * Math.cos(a2), Math.sin(a2), 0);
      const elbow = joint.clone().addScaledVector(dir1, 0.9);

      reset();
      d.position.copy(joint);
      this.place(parts.mounts, index);
      d.position.copy(joint).addScaledVector(dir1, 0.45);
      d.rotation.z = Math.atan2(dir1.y, dir1.x);
      this.place(parts.uppers, index);
      d.position.copy(elbow).addScaledVector(dir2, 0.35);
      d.rotation.z = Math.atan2(dir2.y, dir2.x);
      this.place(parts.forearms, index);
      d.position.copy(elbow).addScaledVector(dir2, 0.72);
      d.rotation.z = Math.atan2(dir2.y, dir2.x) + Math.PI / 2;
      this.place(parts.grippers, index);
    }
  }

  // Fader caps ride slowly up and down like automation.
  private animateCaps(time: number) {
    const { caps } = this.parts;
    const d = this.dummy;
    d.rotation.set(0, 0, 0);
    d.scale.set(1, 1, 1);
    for (let i = 0; i < caps.mesh.count; i++) {
      const phase = this.capPhases[i];
      d.position.set(
        this.capBases[i * 3],
        this.capBases[i * 3 + 1],
        this.capBases[i * 3 + 2] + Math.sin(time * (0.4 + (phase % 0.5)) + phase) * 0.2,
      );
      d.updateMatrix();
      caps.mesh.setMatrixAt(i, d.matrix);
    }
    caps.mesh.instanceMatrix.needsUpdate = true;
  }

  // Cables repeat every segment, so snapping the group by whole segments is seamless.
  private buildCables() {
    const start = SEGMENT * 2;
    const end = -(this.slots + 2) * SEGMENT;
    const steps = Math.round((start - end) / (SEGMENT / 4));
    for (let side = 0; side < 2; side++) {
      const s = side ? 1 : -1;
      for (let c = 0; c < CABLES_PER_SIDE; c++) {
        const high = c >= 4;
        const offsetX = high ? 0.1 : c * 0.07;
        const offsetY = high ? 1.55 + (c - 4) * 0.08 : c * 0.05;
        const phase = c * 1.7 + side;
        const points: THREE.Vector3[] = [];
        for (let i = 0; i <= steps; i++) {
          const z = start - (i * (start - end)) / steps;
          const wave = (z / SEGMENT) * Math.PI * 2;
          points.push(
            new THREE.Vector3(
              s * (2.55 + offsetX + Math.sin(wave + phase) * 0.04),
              -0.92 + offsetY + Math.sin(wave * 1 + phase * 0.5) * 0.04,
              z,
            ),
          );
        }
        const curve = new THREE.CatmullRomCurve3(points);
        const geometry = this.own(new THREE.TubeGeometry(curve, steps * 3, 0.02 + (c % 3) * 0.01, 6, false));
        const color = new THREE.Color(CABLE_COLORS[c]);
        const material = this.own(
          new THREE.MeshStandardMaterial({ color: "#1a0805", emissive: color, emissiveIntensity: 1.4, roughness: 0.5 }),
        );
        this.cables.add(new THREE.Mesh(geometry, material));
      }
    }
  }

  // Soft radial glow the camera tilts up into on the way out.
  private buildLight() {
    const material = this.own(
      new THREE.ShaderMaterial({
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            float r = length(vUv - 0.5) * 2.0;
            float core = 1.0 - smoothstep(0.0, 0.35, r);
            float halo = pow(1.0 - smoothstep(0.0, 1.0, r), 2.5);
            gl_FragColor = vec4(vec3(1.0, 0.92, 0.85) * (core * 6.0 + halo * 1.6), 1.0);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.light = new THREE.Mesh(this.own(new THREE.PlaneGeometry(9, 9)), material);
    this.light.rotation.x = Math.PI / 2;
    this.scene.add(this.light);
  }
}
