# Singularity for Obsidian: The Living Universe

Open your vault through **The Origin**, a living cosmic formation painted in real time. Tap its core and you plunge through a portal into **your mind**: a 3D universe where every note is a glowing particle, every [[link]] is a line of light, and your major subjects are atoms.

- **Five atoms:** Crypto, Gym, School, Music, and The Beginning (the centre, where new thoughts are born).
- **Real data:** particles are your notes and lines are your resolved links. It updates as you write.
- **Stable positions:** each note always appears in the same place.
- **Interface:** search, breadcrumbs, details panel with backlinks, minimap, zoom, a command palette (⌘K) and **+ Thought** quick capture.
- **iPad-first:** touch to orbit, pinch to zoom, two-finger pan, a bottom sheet on narrow screens, and Reduce Motion support.

## Install on iPad (BRAT)
1. **Settings › Community plugins:** turn off Restricted mode, then Browse › **BRAT** › Install › Enable.
2. **BRAT › Add beta plugin:** `https://github.com/sycariooo09-arch/sigularity-obsidian`
3. Turn on **Singularity**, and set **Appearance** to Dark.

## Atoms
A note joins an atom when its path contains the atom's folder text (Settings), or when its properties say `atom: crypto | gym | school | music | beginning`. Everything else lives in The Beginning. **+ Thought** saves a new note to `The Beginning/`.

## Develop
```
npm install
npm run build   # type-check, then bundle main.js and styles.css
npm test        # build the browser prototype and run headless tests
```
`src/universe/` holds the experience (origin.ts = entrance shader, mind.ts = Three.js universe, app.ts = interface). `src/main.ts` connects it to Obsidian. `proto/` builds the same code into a standalone page for design review.

Releases are built by `.github/workflows/release.yml` when a version tag is pushed. Each release attaches `main.js`, `manifest.json` and `styles.css`.
