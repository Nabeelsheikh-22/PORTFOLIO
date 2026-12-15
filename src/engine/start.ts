import * as THREE from "three";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { BloomEffect, EffectComposer, EffectPass, NoiseEffect, VignetteEffect, type Effect } from "postprocessing";
import { sections } from "@/sections";
import { CompositePass } from "@/engine/CompositePass";
import { Overlay } from "@/engine/Overlay";
import { SceneManager } from "@/engine/SceneManager";
import { detectQuality, hasWebGL2, type Quality } from "@/engine/quality";
import { sceneFactories } from "@/engine/scenes";
import type { Pointer } from "@/engine/scenes/BaseScene";

gsap.registerPlugin(ScrollTrigger);

const root = document.documentElement;

function loaderElements() {
  return {
    loader: document.querySelector<HTMLElement>("[data-loader]"),
    fill: document.querySelector<HTMLElement>("[data-loader-fill]"),
  };
}

function showStaticPage() {
  delete root.dataset.mode;
  loaderElements().loader?.setAttribute("data-done", "");
}

class App {
  private readonly canvas = document.createElement("canvas");
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly composite: CompositePass;
  private readonly overlay: Overlay;
  private readonly manager: SceneManager;
  private readonly lenis: Lenis;
  private readonly trigger: ScrollTrigger;
  private readonly observer: MutationObserver;
  private readonly pointer: Pointer = { x: 0, y: 0, speed: 0, hover: false };
  private readonly target = { x: 0, y: 0 };
  private progress = 0;
  private running = false;

  constructor(
    host: HTMLElement,
    private readonly quality: Quality,
  ) {
    history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    root.dataset.mode = "webgl";
    host.append(this.canvas);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(quality.dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);

    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      depthBuffer: false,
      stencilBuffer: false,
    });
    this.composite = new CompositePass(quality.msaa);
    this.composer.addPass(this.composite);
    const effects: Effect[] = [];
    if (quality.bloom) {
      effects.push(
        new BloomEffect({ intensity: 1.1, luminanceThreshold: 0.9, luminanceSmoothing: 0.1, mipmapBlur: true, radius: 0.7 }),
      );
    }
    if (quality.grain) {
      const grain = new NoiseEffect({ premultiply: true });
      grain.blendMode.opacity.value = 0.35;
      effects.push(grain);
    }
    effects.push(new VignetteEffect({ offset: 0.35, darkness: 0.55 }));
    this.composer.addPass(new EffectPass(undefined, ...effects));
    this.composer.setSize(window.innerWidth, window.innerHeight, false);

    this.overlay = new Overlay(quality.reducedMotion);
    this.manager = new SceneManager(
      {
        quality,
        overlay: this.overlay,
        renderer: this.renderer,
        setCursor: (cursor) => {
          this.canvas.style.cursor = cursor;
        },
      },
      this.composite,
      sceneFactories,
    );
    this.manager.resize(window.innerWidth, window.innerHeight);

    this.lenis = new Lenis({ autoRaf: false, smoothWheel: !quality.reducedMotion });
    this.lenis.on("scroll", ScrollTrigger.update);
    const track = document.querySelector<HTMLElement>("[data-story-track]");
    if (!track) throw new Error("Missing [data-story-track] element");
    this.trigger = ScrollTrigger.create({
      trigger: track,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => {
        this.progress = self.progress;
      },
    });

    // Freeze page scrolling while the menu or a dialog is open.
    this.observer = new MutationObserver(() => {
      const blocked = document.querySelector("dialog[open], [data-menu][data-open='true']");
      if (blocked) this.lenis.stop();
      else this.lenis.start();
    });
    this.observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open", "data-open"] });

    window.addEventListener("resize", this.onResize);
    window.addEventListener("pointermove", this.onPointerMove);
    document.addEventListener("pointerout", this.onPointerOut);
    this.canvas.addEventListener("click", this.onClick);
    document.addEventListener("click", this.onAnchorClick, true);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
  }

  async load(onProgress: (value: number) => void) {
    const manager = new THREE.LoadingManager();
    manager.onProgress = (_url, loaded, total) => onProgress(loaded / total);
    // The hero plus the first project textures.
    await this.manager.preload([0, 1], manager);
  }

  begin() {
    this.running = true;
    gsap.ticker.add(this.tick);
    gsap.ticker.lagSmoothing(0);
    const target = sections.find((section) => `#${section.id}` === window.location.hash);
    if (target) this.lenis.scrollTo(this.scrollFor(target.anchor), { immediate: true });
  }

  // Map story progress to a scroll position through the same trigger that drives the scenes.
  private scrollFor(progress: number) {
    return this.trigger.start + progress * (this.trigger.end - this.trigger.start);
  }

  destroy() {
    this.running = false;
    gsap.ticker.remove(this.tick);
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("pointermove", this.onPointerMove);
    document.removeEventListener("pointerout", this.onPointerOut);
    this.canvas.removeEventListener("click", this.onClick);
    document.removeEventListener("click", this.onAnchorClick, true);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.observer.disconnect();
    this.trigger.kill();
    this.lenis.destroy();
    this.manager.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.overlay.destroy();
    this.canvas.remove();
  }

  private tick = (time: number, deltaMs: number) => {
    const delta = Math.min(deltaMs / 1000, 0.1);
    this.lenis.raf(time * 1000);

    const { pointer, target } = this;
    const moved = Math.hypot(target.x - pointer.x, target.y - pointer.y);
    pointer.speed = THREE.MathUtils.damp(pointer.speed, delta > 0 ? moved / delta : 0, 8, delta);
    pointer.x = THREE.MathUtils.damp(pointer.x, target.x, 10, delta);
    pointer.y = THREE.MathUtils.damp(pointer.y, target.y, 10, delta);

    this.manager.update(this.progress, this.lenis.velocity, time, delta, pointer);
    this.composer.render(delta);
  };

  private onResize = () => {
    const { innerWidth: width, innerHeight: height } = window;
    this.renderer.setSize(width, height, false);
    this.composer.setSize(width, height, false);
    this.manager.resize(width, height);
  };

  private onPointerMove = (event: PointerEvent) => {
    this.target.x = (event.clientX / window.innerWidth) * 2 - 1;
    this.target.y = -((event.clientY / window.innerHeight) * 2 - 1);
    this.pointer.hover = event.pointerType === "mouse";
  };

  private onPointerOut = (event: PointerEvent) => {
    if (!event.relatedTarget) this.pointer.hover = false;
  };

  private onClick = () => {
    this.manager.click();
  };

  private onAnchorClick = (event: MouseEvent) => {
    const link = (event.target as Element | null)?.closest?.("a[href^='#']");
    if (!link) return;
    const section = sections.find((s) => link.getAttribute("href") === `#${s.id}`);
    if (!section) return;
    event.preventDefault();
    // Wait a frame: a menu link also closes the menu, and restarting Lenis then would cancel this scroll.
    requestAnimationFrame(() => {
      const destination = this.scrollFor(section.anchor);
      const distance = Math.abs(destination - this.lenis.scroll) / Math.max(this.trigger.end - this.trigger.start, 1);
      this.lenis.scrollTo(destination, {
        immediate: this.quality.reducedMotion,
        duration: 1.2 + distance * 2.5,
      });
    });
  };

  private onVisibilityChange = () => {
    if (!this.running) return;
    if (document.hidden) gsap.ticker.remove(this.tick);
    else gsap.ticker.add(this.tick);
  };
}

export async function start(host: HTMLElement, signal: AbortSignal) {
  if (!hasWebGL2()) {
    showStaticPage();
    return;
  }

  let app: App | undefined;
  try {
    const quality = await detectQuality();
    if (signal.aborted) return;
    const created = new App(host, quality);
    app = created;
    signal.addEventListener("abort", () => created.destroy(), { once: true });

    const { loader, fill } = loaderElements();
    await created.load((value) => fill?.style.setProperty("--progress", String(value)));
    if (signal.aborted) return;
    fill?.style.setProperty("--progress", "1");
    created.begin();
    loader?.setAttribute("data-done", "");
  } catch (error) {
    if (signal.aborted) return;
    app?.destroy();
    showStaticPage();
    reportError(error);
  }
}
