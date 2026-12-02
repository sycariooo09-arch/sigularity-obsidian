import { SingularityHome, Host } from "../src/home";
const log: string[] = ((window as any).__log = []);
const host: Host = {
  navigate: (t) => log.push("nav:" + t),
  openPath: (p) => log.push("open:" + p),
  capture: async (t) => { log.push("capture:" + t); },
  recent: () => [
    { name: "Trading", path: "a.md", mtime: Date.now() - 120000 },
    { name: "Workout Plan", path: "b.md", mtime: Date.now() - 3600_000 * 5 },
    { name: "Goals", path: "c.md", mtime: Date.now() - 86400_000 * 2 },
  ],
  stats: () => ({ notes: 47, links: 132 }),
  openSearch: () => log.push("search"),
  openPalette: () => log.push("palette"),
};
const q = new URLSearchParams(location.search);
(window as any).__home = new SingularityHome(document.getElementById("app")!, host, {
  reducedMotion: q.has("reduced"),
  quality: "auto",
});
