import { getGPUTier } from "detect-gpu";

export type Quality = {
  mobile: boolean;
  reducedMotion: boolean;
  low: boolean;
  dpr: number;
  bloom: boolean;
  grain: boolean;
  msaa: number;
  warpScale: number;
};

export function hasWebGL2(): boolean {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2");
  if (!gl) return false;
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return true;
}

export async function detectQuality(): Promise<Quality> {
  const mobile = window.matchMedia("(max-width: 767px)").matches;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const gpu = await getGPUTier();
  const low = gpu.tier <= 1;

  return {
    mobile,
    reducedMotion,
    low,
    dpr: Math.min(window.devicePixelRatio, 1.75),
    bloom: !low,
    grain: !low,
    msaa: low || mobile ? 0 : 4,
    warpScale: reducedMotion ? 0 : mobile ? 0.5 : 1,
  };
}
