export type AtomId = "crypto" | "gym" | "school" | "music" | "beginning";

export interface AtomDef {
  id: AtomId;
  num: string;
  name: string;
  tagline: string;
  /** primary glow colour, secondary cloud colour */
  colors: [string, string];
  pos: [number, number, number];
}

export interface NoteNode {
  id: string;      // vault path
  name: string;    // basename
  atom: AtomId;
  words: number;
  mtime: number;
}

export interface Graph {
  notes: NoteNode[];
  links: [string, string][]; // note id -> note id (resolved wiki links)
}

/** What the universe needs from the outside (Obsidian, or the browser prototype). */
export interface UniverseHost {
  graph(): Graph;
  openNote(id: string): void;
  capture(text: string): Promise<NoteNode | null>;
  /** true inside Obsidian, false in the browser prototype */
  live: boolean;
}

export const ATOMS: AtomDef[] = [
  { id: "beginning", num: "05", name: "The Beginning", tagline: "Where every new thought is born", colors: ["#fff1d6", "#ff9f5a"], pos: [0, 0, 0] },
  { id: "crypto", num: "01", name: "Crypto", tagline: "Trading, Solana, research, risk", colors: ["#f04dff", "#7b4dff"], pos: [-170, 34, -70] },
  { id: "gym", num: "02", name: "Gym", tagline: "Training, strength, food, recovery", colors: ["#ff8a3d", "#ffcc4d"], pos: [165, -26, -95] },
  { id: "school", num: "03", name: "School", tagline: "Classes, assignments, study", colors: ["#3fdcff", "#3d6bff"], pos: [-95, -48, 165] },
  { id: "music", num: "04", name: "Music", tagline: "Accordion, corridos, theory", colors: ["#ff5fa8", "#c7a4ff"], pos: [130, 52, 140] },
];

export const atomById = (id: AtomId) => ATOMS.find((a) => a.id === id)!;

/** Stable 32-bit hash so positions never shuffle between sessions. */
export function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
