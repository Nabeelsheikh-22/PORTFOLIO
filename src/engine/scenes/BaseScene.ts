import * as THREE from "three";
import type { Quality } from "@/engine/quality";
import type { Overlay } from "@/engine/Overlay";

export type Pointer = {
  // Normalized device coordinates, y up.
  x: number;
  y: number;
  // Smoothed pointer speed in NDC units per second.
  speed: number;
  // True while a mouse is over the page; touch input never hovers.
  hover: boolean;
};

export type SceneContext = {
  quality: Quality;
  overlay: Overlay;
  renderer: THREE.WebGLRenderer;
  setCursor: (cursor: string) => void;
};

export type Grade = {
  saturation: number;
  tint: THREE.Color;
  glitch: number;
};

type Disposable = { dispose(): void };

export abstract class BaseScene {
  readonly scene = new THREE.Scene();
  abstract readonly camera: THREE.Camera;
  readonly grade: Grade = { saturation: 1, tint: new THREE.Color(1, 1, 1), glitch: 0 };
  // Local progress shown when the visitor prefers reduced motion; null keeps the scroll-driven value.
  readonly keyframe: number | null = 0.3;
  // How much of the screen the portal into the next scene covers (0–1).
  portalCover = 0;
  ready = false;

  private disposables: Disposable[] = [];
  private disposed = false;

  constructor(protected readonly ctx: SceneContext) {}

  protected own<T extends Disposable>(item: T): T {
    // A scene can be disposed while it is still loading; anything created afterwards is freed at once.
    if (this.disposed) item.dispose();
    else this.disposables.push(item);
    return item;
  }

  abstract load(manager: THREE.LoadingManager): Promise<void>;

  abstract update(local: number, time: number, delta: number, pointer: Pointer): void;

  abstract resize(width: number, height: number): void;

  enter(): void {}

  exit(): void {}

  click(): void {}

  // Implemented by scenes that hand over to the next scene through a portal instead of a warp.
  setPortalTexture?(texture: THREE.Texture): void;

  dispose(): void {
    this.disposed = true;
    this.disposables.forEach((item) => item.dispose());
    this.disposables = [];
  }
}
