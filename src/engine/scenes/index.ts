import type { SceneFactory } from "@/engine/SceneManager";
import { AboutScene } from "@/engine/scenes/AboutScene";
import { CityScene } from "@/engine/scenes/CityScene";
import { ContactScene } from "@/engine/scenes/ContactScene";
import { HeroScene } from "@/engine/scenes/HeroScene";
import { WorkScene } from "@/engine/scenes/WorkScene";

// One factory per entry in src/sections.ts, in the same order.
export const sceneFactories: SceneFactory[] = [
  (ctx) => new HeroScene(ctx),
  (ctx) => new WorkScene(ctx),
  (ctx) => new AboutScene(ctx),
  (ctx) => new CityScene(ctx),
  (ctx) => new ContactScene(ctx),
];
