import { content } from "@/content";

export type SectionId = "hero" | "work" | "about" | "clients" | "contact";

export type SectionDef = {
  id: SectionId;
  label: string;
  start: number;
  end: number;
  // Where menu links land: just past the transition so the overlay is fully visible.
  anchor: number;
  // How this section is entered from the previous one.
  enter: "none" | "warp" | "portal";
};

type Spec = Omit<SectionDef, "start" | "end"> & {
  // Scroll distance in viewport heights.
  length: number;
};

// Work grows with the project count so every project keeps the same amount of scrolling.
// With four projects this gives the original 0.14 / 0.40 / 0.60 / 0.80 split of a 700vh page.
const specs: Spec[] = [
  { id: "hero", label: "Intro", length: 0.84, anchor: 0, enter: "none" },
  { id: "work", label: "Selected Work", length: 0.39 * content.projects.length, anchor: 0.05, enter: "warp" },
  { id: "about", label: "About", length: 1.2, anchor: 0.15, enter: "warp" },
  { id: "clients", label: "Who I work with", length: 1.2, anchor: 0.15, enter: "warp" },
  { id: "contact", label: "Contact", length: 1.2, anchor: 0.5, enter: "portal" },
];

// Total scroll distance of the story in viewport heights.
export const storyLength = specs.reduce((sum, spec) => sum + spec.length, 0);

let scrolled = 0;
export const sections: SectionDef[] = specs.map(({ length, anchor, ...spec }) => {
  const start = scrolled / storyLength;
  scrolled += length;
  const end = scrolled / storyLength;
  return { ...spec, start, end, anchor: start + anchor * (end - start) };
});
