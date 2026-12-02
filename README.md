# Singularity for Obsidian

A cinematic home screen for an Obsidian vault: a real-time black hole (WebGL shader with gravitational lensing, a rotating accretion disk, and a photon ring), four orbiting planets that open your dashboards, a glass navigation interface, and a deep-space theme for all notes.

Works on **iPad, iPhone, Mac, and Windows**. It doesn't need a server, an account, or an internet connection.

## Install on iPad (BRAT)

1. In Obsidian: **Settings › Community plugins** › turn off Restricted mode › **Browse** › search **BRAT** › Install › Enable.
2. **Settings › BRAT › Add beta plugin** › paste `https://github.com/sycariooo09-arch/sigularity-obsidian` › **Add plugin**.
3. **Settings › Community plugins** › turn on **Singularity**.
4. **Settings › Appearance** › set the base color scheme to **Dark**.

## What it does

| Feature | How |
|---|---|
| Black hole home | Opens on startup. Ribbon icon 🪐 or the command "Open Singularity". |
| Enter The Core | Tap the black hole. |
| Land on a planet | Tap Trading, Gym, School, or Music. |
| Sidebar | ☰ button: every planet and system. |
| Search | The search bar opens Obsidian's quick switcher. |
| Command palette | ⌘ button. |
| Quick capture | + button, or the command "Quick capture to Inbox". Saves to the `Inbox` note. |
| Widgets | ◫ button: date, recent activity, system status. |
| Return from any note | Command "Open Singularity", or a link `[🌌 Universe](obsidian://singularity)`. |
| Theme | Deep-space colors, glass callouts, and planet accents through `cssclasses: [planet-trading]` (or gym, school, music). |
| Battery | Animation runs at about 30 fps, pauses in the background, and freezes when Reduce Motion is on. |

Settings let you change which note each planet opens, the render quality, and motion.

## Develop

```
npm install
npm run build   # type-check + bundle main.js
npm test        # headless browser tests of the home screen (needs Playwright)
```

`src/home.ts` is the home screen (no Obsidian dependency, so it's testable in a browser via `test/index.html`). `src/main.ts` connects it to Obsidian. `src/shader.ts` is the black hole.

## Releases

BRAT installs from GitHub **releases**. Each release (tag = version in `manifest.json`) must attach `main.js`, `manifest.json`, and `styles.css`. The workflow in `.github/workflows/release.yml` does this automatically when a version tag is pushed.
