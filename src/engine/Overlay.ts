const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+=/<>";
const SCRAMBLE_MS = 600;
const STAGGER_MS = 90;

function randomGlyph() {
  return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
}

// Random glyphs settle into the real characters from left to right.
function scramble(el: HTMLElement, delay: number): () => void {
  const text = el.dataset.text ?? (el.dataset.text = el.textContent ?? "");
  const settleAt = Array.from(text, (_, i) => (i / text.length) * 0.7 + Math.random() * 0.3);
  const start = performance.now() + delay;
  let frame = 0;

  const tick = (now: number) => {
    const t = (now - start) / SCRAMBLE_MS;
    if (t >= 1) {
      el.textContent = text;
      return;
    }
    let out = "";
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      out += ch.trim() === "" || t >= settleAt[i] ? ch : randomGlyph();
    }
    el.textContent = out;
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    el.textContent = text;
  };
}

export class Overlay {
  private readonly panels: HTMLElement[];
  private readonly work: HTMLElement | null;
  private active = -1;
  private running: (() => void)[] = [];
  private workState = { project: 0, phase: "a", focus: 0 };

  constructor(private readonly reducedMotion: boolean) {
    this.panels = Array.from(document.querySelectorAll<HTMLElement>("[data-scene]")).sort(
      (a, b) => Number(a.dataset.scene) - Number(b.dataset.scene),
    );
    this.work = document.getElementById("work");
  }

  setActive(index: number) {
    if (index === this.active) return;
    this.stopScrambles();
    this.panels[this.active]?.classList.remove("is-active");
    this.active = index;
    const panel = this.panels[index];
    panel.classList.add("is-active");
    this.updateTone();
    if (this.reducedMotion) return;
    const lines = panel.querySelectorAll<HTMLElement>("[data-scramble]");
    this.running = Array.from(lines, (line, i) => scramble(line, i * STAGGER_MS));
  }

  setWorkProject(index: number) {
    if (index === this.workState.project) return;
    this.workState.project = index;
    this.markActive("data-project", index);
    this.markActive("data-work-title", index);
  }

  setWorkPhase(phase: "a" | "b") {
    if (phase === this.workState.phase || !this.work) return;
    this.workState.phase = phase;
    this.work.dataset.phase = phase;
    this.updateTone();
  }

  setWorkFocus(index: number) {
    if (index === this.workState.focus) return;
    this.workState.focus = index;
    this.markActive("data-work-info", index);
  }

  destroy() {
    this.stopScrambles();
    this.panels[this.active]?.classList.remove("is-active");
    this.active = -1;
    delete document.documentElement.dataset.tone;
  }

  // The header sits over every scene, so it switches to dark text over the light work scene.
  private updateTone() {
    const light = this.panels[this.active] === this.work && this.workState.phase === "a";
    document.documentElement.dataset.tone = light ? "light" : "dark";
  }

  private markActive(attribute: string, index: number) {
    this.work?.querySelectorAll(`[${attribute}]`).forEach((el) => {
      el.toggleAttribute("data-active", Number(el.getAttribute(attribute)) === index);
    });
  }

  private stopScrambles() {
    this.running.forEach((stop) => stop());
    this.running = [];
  }
}
