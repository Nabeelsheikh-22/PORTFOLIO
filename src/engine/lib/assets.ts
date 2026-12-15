import * as THREE from "three";

// Optional assets fall back to procedural placeholders, so a missing file is reported but not fatal.
export function loadOptionalImage(url: string, manager: THREE.LoadingManager): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    new THREE.ImageLoader(manager).load(url, resolve, undefined, () => {
      console.warn(`Could not load ${url}; using a procedural placeholder instead.`);
      resolve(null);
    });
  });
}

export function loadOptionalVideo(url: string): Promise<HTMLVideoElement | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "auto";
    video.crossOrigin = "anonymous";
    video.addEventListener("loadeddata", () => resolve(video), { once: true });
    video.addEventListener(
      "error",
      () => {
        console.warn(`Could not load ${url}; using a procedural placeholder instead.`);
        resolve(null);
      },
      { once: true },
    );
    video.src = url;
  });
}

// Next.js exposes each font family through a CSS variable on <html>.
export async function cssFont(variable: string, weight: number): Promise<string> {
  const family = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  await document.fonts.load(`${weight} 64px ${family}`);
  return family;
}

export function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not available");
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
