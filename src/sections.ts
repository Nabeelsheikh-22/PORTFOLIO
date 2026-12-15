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

export const sections: SectionDef[] = [
  { id: "hero", label: "Intro", start: 0, end: 0.14, anchor: 0, enter: "none" },
  { id: "work", label: "Selected Work", start: 0.14, end: 0.4, anchor: 0.165, enter: "warp" },
  { id: "about", label: "About", start: 0.4, end: 0.6, anchor: 0.43, enter: "warp" },
  { id: "clients", label: "Who I work with", start: 0.6, end: 0.8, anchor: 0.63, enter: "warp" },
  { id: "contact", label: "Contact", start: 0.8, end: 1, anchor: 0.9, enter: "portal" },
];
