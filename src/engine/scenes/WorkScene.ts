import * as THREE from "three";
import { content, type Project } from "@/content";
import { canvasTexture, cssFont, loadOptionalImage, loadOptionalVideo, mulberry32 } from "@/engine/lib/assets";
import { BaseScene, type Pointer } from "@/engine/scenes/BaseScene";

const { smoothstep, lerp, damp, degToRad, clamp } = THREE.MathUtils;

const FOV = 35;
const CARD_W = 2.2;
const CARD_H = 1.375;
const FRAME = 0.11;
const BASE_DISTANCE = 5;

// Local progress milestones within the section.
const CARDS_END = 0.6;
const ROOM_END = 0.72;
const PUSH_START = 0.9;

const PAPER = new THREE.Color("#ececec");
const GALLERY = new THREE.Color("#1c1c1c");

const SCREEN_Y = 1.2;
const SCREEN_Z = -9.9;
const SCREEN_W = 3.4;
const SCREEN_H = 2.1;
const STACK_GAP = 1.9;

const cardVertex = /* glsl */ `
uniform float uBend;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec3 p = position;
  p.z -= uBend * p.x * p.x;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const cardFragment = /* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity;
uniform float uHover;
uniform vec2 uSize;
uniform float uFrame;
varying vec2 vUv;

float roundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  vec2 p = (vUv - 0.5) * uSize;
  float outer = roundedBox(p, uSize * 0.5, 0.14);
  if (outer > 0.0) discard;
  vec2 inner = uSize * 0.5 - uFrame;
  float screen = roundedBox(p, inner, 0.06);

  // CRT: a slight bulge, scanlines and a vignette inside a thick black bezel.
  vec2 uv = p / (inner * 2.0) + 0.5;
  vec2 c = uv - 0.5;
  uv = 0.5 + c * (1.0 - 0.08 * dot(c, c));
  float split = uHover * 0.006 * smoothstep(0.25, 0.55, length(c));
  vec3 image = vec3(
    texture2D(uMap, uv + vec2(split, 0.0)).r,
    texture2D(uMap, uv).g,
    texture2D(uMap, uv - vec2(split, 0.0)).b
  );
  image *= (0.93 + 0.07 * sin(uv.y * 820.0)) * (1.0 - dot(c, c) * 0.8);

  // Linear colour: 0.003 is close to #0b0b0b on screen.
  float sheen = smoothstep(-uFrame, 0.0, outer) * 0.012;
  vec3 bezel = vec3(0.003 + sheen);
  float edge = fwidth(screen);
  vec3 color = mix(image, bezel, smoothstep(-edge, edge, screen));
  gl_FragColor = vec4(color, uOpacity);
}
`;

const screenFragment = /* glsl */ `
uniform sampler2D uMap;
uniform float uHasMap;
uniform float uOpacity;
uniform float uFlicker;
uniform float uTime;
varying vec2 vUv;

void main() {
  vec3 image = uHasMap > 0.5 ? texture2D(uMap, vUv).rgb : vec3(0.015);
  float scan = 0.92 + 0.08 * sin(vUv.y * 700.0 + uTime * 6.0);
  float flicker = 1.0 - uFlicker * (0.55 + 0.45 * sin(uTime * 90.0));
  gl_FragColor = vec4(image * scan * flicker * 1.2, uOpacity);
}
`;

const plainVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

type Card = {
  mesh: THREE.Mesh;
  uniforms: {
    uMap: { value: THREE.Texture };
    uOpacity: { value: number };
    uHover: { value: number };
    uBend: { value: number };
    uSize: { value: THREE.Vector2 };
    uFrame: { value: number };
  };
};

type Screen = {
  mesh: THREE.Mesh;
  uniforms: {
    uMap: { value: THREE.Texture | null };
    uHasMap: { value: number };
    uOpacity: { value: number };
    uFlicker: { value: number };
    uTime: { value: number };
  };
  shown: number;
};

type Floater = { mesh: THREE.Mesh; base: THREE.Vector3; uniforms: Card["uniforms"] };

function hostname(url: string) {
  return new URL(url).hostname.replace(/^www\./, "");
}

// Greyscale cover generated for projects without a cover image or video.
function drawCover(ctx: CanvasRenderingContext2D, project: Project, index: number, display: string, mono: string) {
  const { width: w, height: h } = ctx.canvas;
  const rand = mulberry32(index * 7919 + 17);
  ctx.fillStyle = "#151515";
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "rgba(236,236,236,0.07)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(236,236,236,0.35)";
  ctx.fillStyle = "rgba(236,236,236,0.18)";
  const variant = index % 4;
  if (variant === 0) {
    for (let r = 60; r < 420; r += 36) {
      ctx.beginPath();
      ctx.arc(w * 0.68, h * 0.42, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (variant === 1) {
    ctx.lineWidth = 14;
    for (let x = -h; x < w; x += 56) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + h, 0);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.fillStyle = "#151515";
    ctx.fillRect(0, h * 0.55, w, h * 0.45);
  } else if (variant === 2) {
    for (let y = 48; y < h * 0.6; y += 28) {
      for (let x = w * 0.4; x < w - 40; x += 28) {
        ctx.beginPath();
        ctx.arc(x, y, 2 + rand() * 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    for (let i = 0; i < 9; i++) {
      const y = 40 + i * 42;
      ctx.fillRect(w * 0.45, y, (w * 0.5) * (0.3 + rand() * 0.7), 22);
    }
  }

  // The project title is the HTML overlay, so the cover carries the number instead.
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 ${h * 0.42}px ${display}`;
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#ececec";
  ctx.strokeText(project.id, 48, h - 92);

  ctx.fillStyle = "#ececec";
  ctx.font = `400 22px ${mono}`;
  ctx.fillText(`${project.title.toUpperCase()} — ${hostname(project.url).toUpperCase()}`, 56, h - 52);
  ctx.textAlign = "right";
  ctx.fillText("SELECTED WORK", w - 56, 64);
}

export class WorkScene extends BaseScene {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  override readonly keyframe = null;

  private readonly projects = content.projects;
  private readonly textures: THREE.Texture[] = [];
  private readonly videos: HTMLVideoElement[] = [];
  private readonly cards: Card[] = [];
  private readonly floaters: Floater[] = [];
  private readonly screens: Screen[] = [];
  private readonly room = new THREE.Group();
  private readonly fog = new THREE.Fog(PAPER.clone(), 0.1, 0.2);
  private readonly background = PAPER.clone();
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly lookTarget = new THREE.Vector3();
  private readonly screenCenter = new THREE.Vector3(0, SCREEN_Y, SCREEN_Z);
  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  // Phones get a vertical card stack instead of the gallery room.
  private readonly stack = this.ctx.quality.mobile;

  private distance = BASE_DISTANCE;
  private active = 0;
  private focus = 0;
  private hovered: Project | null = null;

  async load(manager: THREE.LoadingManager) {
    this.scene.background = this.background;
    this.scene.fog = this.fog;

    const [display, mono] = await Promise.all([cssFont("--font-archivo", 700), cssFont("--font-space-mono", 400)]);
    await Promise.all(
      this.projects.map(async (project, index) => {
        this.textures[index] = await this.loadCover(project, index, manager, display, mono);
      }),
    );

    manager.itemStart("work:build");
    this.buildCards();
    if (!this.stack) this.buildRoom();
    manager.itemEnd("work:build");
  }

  enter() {
    this.videos.forEach((video) =>
      video.play().catch((error: unknown) => {
        // Leaving the scene pauses the video, which interrupts a pending play(); that is expected.
        if (!(error instanceof DOMException && error.name === "AbortError")) reportError(error);
      }),
    );
  }

  exit() {
    this.videos.forEach((video) => video.pause());
    this.hovered = null;
  }

  click() {
    const project = this.hovered;
    if (!project) return;
    const dialog = project.caseStudy ? document.getElementById(`case-${project.id}`) : null;
    if (dialog instanceof HTMLDialogElement) dialog.showModal();
    else window.open(project.url, "_blank", "noopener,noreferrer");
  }

  update(local: number, time: number, delta: number, pointer: Pointer) {
    const { overlay, quality } = this.ctx;
    const count = this.projects.length;

    // Phase A: one card at a time, holding still between flips. Each card gets an equal share,
    // so the first one also rests for a while after the warp that brings it in.
    const raw = clamp((local / CARDS_END) * count - 0.5, 0, count - 1);
    const step = Math.floor(raw);
    const eased = quality.reducedMotion ? Math.round(raw) : step + smoothstep(raw - step, 0.3, 0.7);
    this.active = Math.round(eased);
    overlay.setWorkProject(this.active);

    // Phase A → B: background darkens and the camera pulls back into the room.
    // Reduced motion snaps between the two key frames and skips the push into the screen.
    const phaseB = local > CARDS_END + (ROOM_END - CARDS_END) * 0.5;
    const room = quality.reducedMotion ? Number(phaseB) : smoothstep(local, CARDS_END, ROOM_END);
    overlay.setWorkPhase(phaseB ? "b" : "a");
    this.background.copy(PAPER).lerp(GALLERY, room);
    this.fog.color.copy(this.background);
    this.grade.saturation = 1 - room;

    const browse = clamp((local - ROOM_END) / (PUSH_START - ROOM_END), 0, 1);
    this.focus = this.stack
      ? Math.round(browse * (count - 1))
      : Math.min(count - 1, Math.floor(browse * count));
    overlay.setWorkFocus(phaseB ? this.focus : this.active);
    const push = quality.reducedMotion ? 0 : smoothstep(local, PUSH_START, 1);

    if (this.stack) this.updateStack(eased, room, browse, push);
    else this.updateGallery(eased, room, browse, push, time, delta);

    this.updateFloaters(local, room);
    this.updateHover(pointer, delta, room);
  }

  resize(width: number, height: number) {
    const aspect = width / height;
    this.camera.aspect = aspect;
    const fit = ((CARD_W + FRAME * 2) * 0.62) / (Math.tan(degToRad(FOV / 2)) * aspect);
    this.distance = Math.max(BASE_DISTANCE, fit);
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.videos.forEach((video) => {
      video.pause();
      video.removeAttribute("src");
      video.load();
    });
    super.dispose();
  }

  private async loadCover(project: Project, index: number, manager: THREE.LoadingManager, display: string, mono: string) {
    if (project.video) {
      const video = await loadOptionalVideo(project.video);
      if (video) {
        this.videos.push(video);
        const texture = this.own(new THREE.VideoTexture(video));
        texture.colorSpace = THREE.SRGBColorSpace;
        return texture;
      }
    }
    if (project.cover) {
      const image = await loadOptionalImage(project.cover, manager);
      if (image) {
        const texture = this.own(new THREE.Texture(image));
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
        return texture;
      }
    }
    return this.own(canvasTexture(1024, 640, (ctx) => drawCover(ctx, project, index, display, mono)));
  }

  private cardMaterial(map: THREE.Texture) {
    const uniforms: Card["uniforms"] = {
      uMap: { value: map },
      uOpacity: { value: 0 },
      uHover: { value: 0 },
      uBend: { value: 0.06 },
      uSize: { value: new THREE.Vector2(CARD_W + FRAME * 2, CARD_H + FRAME * 2) },
      uFrame: { value: FRAME },
    };
    const material = this.own(
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: cardVertex,
        fragmentShader: cardFragment,
        transparent: true,
        side: THREE.DoubleSide,
      }),
    );
    return { uniforms, material };
  }

  private buildCards() {
    const geometry = this.own(new THREE.PlaneGeometry(CARD_W + FRAME * 2, CARD_H + FRAME * 2, 32, 1));
    this.textures.forEach((texture) => {
      const { uniforms, material } = this.cardMaterial(texture);
      const mesh = new THREE.Mesh(geometry, material);
      this.scene.add(mesh);
      this.cards.push({ mesh, uniforms });
    });

    const rand = mulberry32(42);
    const floaterCount = this.ctx.quality.low ? 5 : 10;
    for (let i = 0; i < floaterCount; i++) {
      const { uniforms, material } = this.cardMaterial(this.textures[i % this.textures.length]);
      uniforms.uBend.value = 0.1;
      const mesh = new THREE.Mesh(geometry, material);
      mesh.scale.setScalar(0.4 + rand() * 0.2);
      mesh.rotation.set((rand() - 0.5) * 0.4, (rand() - 0.5) * 0.8, (rand() - 0.5) * 0.2);
      const side = i % 2 === 0 ? -1 : 1;
      const base = new THREE.Vector3(side * (2.2 + rand() * 2.6), (rand() - 0.5) * 3.6, -14 + rand() * 16);
      mesh.renderOrder = -1;
      this.scene.add(mesh);
      this.floaters.push({ mesh, base, uniforms });
    }
  }

  private buildRoom() {
    const wall = this.own(new THREE.MeshStandardMaterial({ color: "#3a3a3a", roughness: 0.92 }));
    const floor = this.own(new THREE.MeshStandardMaterial({ color: "#2a2a2a", roughness: 0.8 }));
    const dark = this.own(new THREE.MeshStandardMaterial({ color: "#111111", roughness: 0.6 }));
    const plane = (w: number, h: number) => this.own(new THREE.PlaneGeometry(w, h));

    const floorMesh = new THREE.Mesh(plane(24, 26), floor);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, -1.7, -3);
    const ceiling = new THREE.Mesh(plane(24, 26), dark);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 5.5, -3);
    const back = new THREE.Mesh(plane(24, 7.2), wall);
    back.position.set(0, 1.9, -10);
    const left = new THREE.Mesh(plane(26, 7.2), wall);
    left.rotation.y = Math.PI / 2;
    left.position.set(-8, 1.9, -3);
    const right = left.clone();
    right.rotation.y = -Math.PI / 2;
    right.position.x = 8;
    this.room.add(floorMesh, ceiling, back, left, right);

    const bench = this.own(new THREE.BoxGeometry(2.6, 0.42, 0.75));
    for (const x of [-3.3, 3.3]) {
      const mesh = new THREE.Mesh(bench, dark);
      mesh.position.set(x, -1.49, -5.6);
      this.room.add(mesh);
    }

    const bezel = this.own(new THREE.BoxGeometry(SCREEN_W + 0.16, SCREEN_H + 0.16, 0.12));
    const screenGeometry = plane(SCREEN_W, SCREEN_H);
    for (const x of [-4.2, 0, 4.2]) {
      const frame = new THREE.Mesh(bezel, dark);
      frame.position.set(x, SCREEN_Y, SCREEN_Z - 0.07);
      const uniforms: Screen["uniforms"] = {
        uMap: { value: null },
        uHasMap: { value: 0 },
        uOpacity: { value: 0 },
        uFlicker: { value: 0 },
        uTime: { value: 0 },
      };
      const material = this.own(
        new THREE.ShaderMaterial({
          uniforms,
          vertexShader: plainVertex,
          fragmentShader: screenFragment,
          transparent: true,
        }),
      );
      const mesh = new THREE.Mesh(screenGeometry, material);
      mesh.position.set(x, SCREEN_Y, SCREEN_Z);
      this.room.add(frame, mesh);
      this.screens.push({ mesh, uniforms, shown: -2 });

      const spot = new THREE.SpotLight("#ffffff", 70, 14, 0.55, 0.7, 2);
      spot.position.set(x, 5.3, -7.2);
      spot.target.position.set(x, -1.7, -9.6);
      this.room.add(spot, spot.target);
    }
    this.room.add(new THREE.AmbientLight("#ffffff", 0.18));
    this.room.visible = false;
    this.scene.add(this.room);
  }

  // Pose of a card relative to the active one: t < 0 waiting, 0 centred, t > 0 flipped away.
  private poseCard(card: Card, t: number) {
    const { mesh, uniforms } = card;
    if (t <= -1 || t >= 1) {
      uniforms.uOpacity.value = 0;
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    if (t < 0) {
      const u = smoothstep(t + 1, 0, 1);
      mesh.position.set(lerp(3.4, 0, u), lerp(-0.3, 0, u), lerp(-3.5, 0, u));
      mesh.rotation.set(0, lerp(-1.1, 0, u), 0);
      uniforms.uOpacity.value = u;
    } else {
      mesh.position.set(-t * 1.4, t * 0.9, t * 2.6);
      mesh.rotation.set(-t * 1.5, t * 0.5, -t * 0.2);
      uniforms.uOpacity.value = 1 - smoothstep(t, 0.55, 0.95);
    }
    mesh.scale.setScalar(1);
  }

  private updateGallery(eased: number, room: number, browse: number, push: number, time: number, delta: number) {
    const camera = this.camera;
    this.room.visible = room > 0.001;
    this.fog.near = lerp(0.1, 14, room);
    this.fog.far = lerp(0.2, 40, room);

    this.cards.forEach((card, i) => {
      this.poseCard(card, eased - i);
      if (i === this.active && room > 0) {
        // The last card shrinks back into the centre screen as the room appears.
        const { mesh, uniforms } = card;
        mesh.visible = room < 0.98;
        mesh.position.lerp(this.tmpA.copy(this.screenCenter).setZ(SCREEN_Z + 0.05), room);
        mesh.rotation.set(0, 0, 0);
        mesh.scale.setScalar(lerp(1, SCREEN_W / (CARD_W + FRAME * 2), room));
        uniforms.uOpacity.value = 1 - smoothstep(room, 0.85, 0.98);
      }
    });

    const count = this.projects.length;
    this.screens.forEach((screen, slot) => {
      const project = this.focus + slot - 1;
      const shown = project >= 0 && project < count ? project : -1;
      if (shown !== screen.shown) {
        screen.shown = shown;
        screen.uniforms.uMap.value = shown >= 0 ? this.textures[shown] : null;
        screen.uniforms.uHasMap.value = shown >= 0 ? 1 : 0;
        screen.uniforms.uFlicker.value = 1;
      }
      screen.uniforms.uFlicker.value = damp(screen.uniforms.uFlicker.value, 0, 7, delta);
      screen.uniforms.uOpacity.value = smoothstep(room, 0.6, 1);
      screen.uniforms.uTime.value = time;
    });

    const inRoom = this.tmpA.set(lerp(-0.6, 0.6, browse), 0.35, lerp(7.2, 2.4, browse));
    const atScreen = this.tmpB.set(0, SCREEN_Y, SCREEN_Z + 1.25);
    camera.position.set(0, 0, this.distance).lerp(inRoom, room).lerp(atScreen, push);
    this.lookTarget.set(0, lerp(0, 0.9, room), lerp(0, SCREEN_Z, room)).lerp(this.screenCenter, push);
    camera.lookAt(this.lookTarget);
    camera.fov = lerp(FOV, 30, push);
    camera.updateProjectionMatrix();
  }

  private updateStack(eased: number, room: number, browse: number, push: number) {
    const camera = this.camera;
    const position = browse * (this.projects.length - 1);
    this.cards.forEach((card, i) => {
      this.poseCard(card, eased - i);
      if (room <= 0) return;
      const { mesh, uniforms } = card;
      mesh.visible = true;
      mesh.position.lerp(this.tmpA.set(0, -i * STACK_GAP, 0), room);
      mesh.rotation.set(mesh.rotation.x * (1 - room), mesh.rotation.y * (1 - room), mesh.rotation.z * (1 - room));
      uniforms.uOpacity.value = lerp(uniforms.uOpacity.value, 1, room);
    });
    camera.position.set(0, -position * STACK_GAP * room, lerp(this.distance, this.distance * 0.25, push));
    camera.lookAt(0, camera.position.y, 0);
  }

  private updateFloaters(local: number, room: number) {
    this.floaters.forEach(({ mesh, base, uniforms }) => {
      const z = ((((base.z + 14 + local * 20) % 16) + 16) % 16) - 14;
      mesh.position.set(base.x, base.y, z);
      const fade = smoothstep(z, -14, -10) * (1 - smoothstep(z, 0.5, 2.5));
      uniforms.uOpacity.value = fade * 0.55 * (1 - room);
      mesh.visible = uniforms.uOpacity.value > 0.001;
    });
  }

  private updateHover(pointer: Pointer, delta: number, room: number) {
    let target: THREE.Object3D | null = null;
    let project: Project | null = null;
    if (room < 0.05) {
      target = this.cards[this.active]?.mesh ?? null;
      project = this.projects[this.active];
    } else if (room > 0.95) {
      target = this.stack ? this.cards[this.focus].mesh : (this.screens[1]?.mesh ?? null);
      project = this.projects[this.focus];
    }

    let hit = false;
    if (pointer.hover && target?.visible) {
      this.ndc.set(pointer.x, pointer.y);
      this.raycaster.setFromCamera(this.ndc, this.camera);
      hit = this.raycaster.intersectObject(target, false).length > 0;
    }
    const next = hit ? project : null;
    if (next !== this.hovered) {
      this.hovered = next;
      this.ctx.setCursor(next ? "pointer" : "");
    }

    this.cards.forEach((card, i) => {
      const hovering = hit && i === this.active && room < 0.05;
      card.uniforms.uHover.value = damp(card.uniforms.uHover.value, hovering ? 1 : 0, 8, delta);
      const tilt = card.uniforms.uHover.value;
      if (tilt > 0.001) {
        card.mesh.rotation.x += -pointer.y * 0.18 * tilt;
        card.mesh.rotation.y += pointer.x * 0.25 * tilt;
      }
    });
  }
}
