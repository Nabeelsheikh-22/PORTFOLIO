import * as THREE from "three";
import { sections, type SectionId } from "@/sections";
import type { CompositePass } from "@/engine/CompositePass";
import type { BaseScene, Pointer, SceneContext } from "@/engine/scenes/BaseScene";

const { clamp, smoothstep, lerp } = THREE.MathUtils;

// Half-width of a warp transition in global progress (each transition spans ~0.03).
const WARP_HALF = 0.015;
// The actual cut happens in the middle of the spike, where the distortion is strongest.
const CUT_HALF = 0.006;
// Fraction of a section, before a portal boundary, during which the next scene renders into the portal.
const PORTAL_LEAD = 0.25;

// Flash colour and strength at the boundary entering each section.
const FLASH: Partial<Record<SectionId, [THREE.Color, number]>> = {
  work: [new THREE.Color(1, 1, 1), 0.85],
  about: [new THREE.Color(1, 0.35, 0.2), 0.35],
  clients: [new THREE.Color(0.9, 0.95, 1), 0.7],
};

export type SceneFactory = (ctx: SceneContext) => BaseScene;

type Slot = {
  scene: BaseScene | null;
  loading: Promise<void> | null;
};

type Plan = {
  a: number;
  b: number;
  mix: number;
  spike: number;
  portal: boolean;
};

export class SceneManager {
  private readonly slots: Slot[];
  private width = 1;
  private height = 1;
  private dominant = -1;
  private readonly clearColor = new THREE.Color(0x050505);

  constructor(
    private readonly ctx: SceneContext,
    private readonly composite: CompositePass,
    private readonly factories: SceneFactory[],
  ) {
    this.slots = factories.map(() => ({ scene: null, loading: null }));
  }

  preload(indices: number[], manager: THREE.LoadingManager): Promise<void[]> {
    return Promise.all(indices.map((i) => this.ensure(i, manager)));
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.slots.forEach((slot) => slot.scene?.resize(width, height));
  }

  click() {
    this.slots[this.dominant]?.scene?.click();
  }

  update(progress: number, velocity: number, time: number, delta: number, pointer: Pointer) {
    const { quality } = this.ctx;
    const index = this.indexAt(progress);
    this.keepNeighbours(index);

    const plan = this.plan(progress, index);
    const dominant = plan.b >= 0 && !plan.portal && plan.mix >= 0.5 ? plan.b : plan.a;
    if (dominant !== this.dominant) {
      this.slots[this.dominant]?.scene?.exit();
      this.dominant = dominant;
      this.slots[dominant].scene?.enter();
      this.ctx.overlay.setActive(dominant);
      this.ctx.setCursor("");
    }

    // Reduced motion freezes idle animation as well as the camera flights.
    const t = quality.reducedMotion ? 0 : time;
    const dt = quality.reducedMotion ? 0 : delta;
    const { targetA, targetB, uniforms } = this.composite;

    const sceneA = this.slots[plan.a].scene;
    const sceneB = plan.b >= 0 ? this.slots[plan.b].scene : null;

    if (plan.portal) {
      this.renderScene(plan.b, targetB, progress, t, dt, pointer);
      if (sceneA?.ready) sceneA.setPortalTexture?.(targetB.texture);
    }
    this.renderScene(plan.a, targetA, progress, t, dt, pointer);
    if (!plan.portal && plan.b >= 0 && plan.mix > 0) {
      this.renderScene(plan.b, targetB, progress, t, dt, pointer);
    }

    this.setGrade(uniforms.uGradeA.value, sceneA);
    uniforms.uGlitchA.value = sceneA?.grade.glitch ?? 0;
    if (sceneB) {
      this.setGrade(uniforms.uGradeB.value, sceneB);
      uniforms.uGlitchB.value = sceneB.grade.glitch;
    }
    if (plan.portal && sceneA && sceneB) {
      // As the portal fills the screen, blend the grade over so the hand-off is seamless.
      const cover = sceneA.portalCover;
      const gradeA = uniforms.uGradeA.value;
      const gradeB = uniforms.uGradeB.value;
      gradeA.set(
        lerp(gradeA.x, gradeB.x, cover),
        lerp(gradeA.y, gradeB.y, cover),
        lerp(gradeA.z, gradeB.z, cover),
        lerp(gradeA.w, gradeB.w, cover),
      );
    }

    const speedWarp = Math.min(Math.abs(velocity) * 0.002, 0.35);
    const spike = plan.portal ? 0 : plan.spike;
    uniforms.uMix.value = plan.portal ? 0 : plan.mix;
    uniforms.uStrength.value = (spike * 0.9 + speedWarp) * quality.warpScale;
    uniforms.uAberration.value = (spike + speedWarp * 1.5) * quality.warpScale;
    uniforms.uRadialBlur.value = spike * quality.warpScale;
    uniforms.uTime.value = time;

    const flash = plan.b >= 0 && !plan.portal ? FLASH[sections[plan.b].id] : undefined;
    if (flash && quality.warpScale > 0) {
      uniforms.uFlashColor.value.copy(flash[0]);
      uniforms.uFlash.value = spike ** 3 * flash[1];
    } else {
      uniforms.uFlash.value = 0;
    }
  }

  dispose() {
    this.slots.forEach((slot) => this.release(slot));
  }

  private indexAt(progress: number) {
    for (let i = sections.length - 1; i >= 0; i--) {
      if (progress >= sections[i].start) return i;
    }
    return 0;
  }

  private plan(progress: number, index: number): Plan {
    const current = sections[index];
    const next = sections[index + 1];
    let a = index;
    let b = -1;
    let portal = false;

    if (current.enter === "warp" && progress - current.start < WARP_HALF) {
      a = index - 1;
      b = index;
    } else if (next?.enter === "warp" && next.start - progress < WARP_HALF) {
      b = index + 1;
    } else if (next?.enter === "portal" && next.start - progress < (current.end - current.start) * PORTAL_LEAD) {
      b = index + 1;
      portal = true;
    }

    if (b < 0 || portal) return { a, b, mix: 0, spike: 0, portal };
    const edge = sections[b].start;
    const mix = smoothstep(progress, edge - CUT_HALF, edge + CUT_HALF);
    const spike = smoothstep(1 - Math.abs(progress - edge) / WARP_HALF, 0, 1);
    return { a, b, mix, spike, portal };
  }

  private renderScene(
    index: number,
    target: THREE.WebGLRenderTarget,
    progress: number,
    time: number,
    delta: number,
    pointer: Pointer,
  ) {
    const { renderer, quality } = this.ctx;
    const scene = this.slots[index].scene;
    renderer.setRenderTarget(target);
    if (!scene?.ready) {
      renderer.setClearColor(this.clearColor, 1);
      renderer.clear();
      return;
    }
    const section = sections[index];
    const local = clamp((progress - section.start) / (section.end - section.start), 0, 1);
    scene.update(quality.reducedMotion && scene.keyframe !== null ? scene.keyframe : local, time, delta, pointer);
    renderer.render(scene.scene, scene.camera);
  }

  private setGrade(target: THREE.Vector4, scene: BaseScene | null) {
    if (!scene) {
      target.set(1, 1, 1, 1);
      return;
    }
    const { tint, saturation } = scene.grade;
    target.set(tint.r, tint.g, tint.b, saturation);
  }

  private keepNeighbours(index: number) {
    this.slots.forEach((slot, i) => {
      if (Math.abs(i - index) <= 1) {
        if (!slot.loading) this.ensure(i).catch(reportError);
      } else if (slot.scene) {
        this.release(slot);
      }
    });
  }

  private ensure(index: number, manager = new THREE.LoadingManager()): Promise<void> {
    const slot = this.slots[index];
    if (slot.loading) return slot.loading;
    const scene = this.factories[index](this.ctx);
    scene.resize(this.width, this.height);
    slot.scene = scene;
    slot.loading = scene.load(manager).then(() => {
      scene.ready = true;
    });
    return slot.loading;
  }

  private release(slot: Slot) {
    if (!slot.scene) return;
    slot.scene.dispose();
    slot.scene = null;
    slot.loading = null;
  }
}
