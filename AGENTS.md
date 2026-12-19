# Project Rules: Cozy Postcards: World Tile Cafe

## Goal & Platform
- Build a mobile-first portrait triple-tile matching puzzle game in TypeScript + HTML5/CSS.
- Target smooth touch play on Android browsers and future Capacitor APK/AAB packaging.
- Keep everything $0 and self-contained with zero paid APIs or external audio files.

## Core Gameplay Rules
- Top holding tray has exactly 7 slots; matching 3 identical tiles clears them with a golden glow.
- Generate boards with anti-deadlock guarantees so every level stays solvable in sets of 3.
- Include smart boosters (Undo, Shuffle, Hint/Auto-Match) styled as royal-blue 3D buttons.
- Track a 3-second combo streak timer with score multipliers, subtle screen shake, and floating score text at 3x or higher combos.
- Persist progress and a 7-day daily reward streak calendar (coins + boosters) in `localStorage`.

## Visuals, Worlds & Audio
- Use a glossy 3D beveled tile aesthetic with CSS lighting variations per world instead of heavy textures.
- Support themed worlds: World 1 (Crystal Vault), World 2 (Tycoon City), World 3 (Pirate Cove), and World 4 (Pharaoh Tomb).
- Keep any raster art in `public/assets/` as compressed `.webp` files to keep the Android build lightweight.
- Synthesize all background music and sound effects in `src/audio.ts` using the Web Audio API (no MP3/WAV files).

## Mobile Editing Rules for AI Assistants
- Output the full updated content of only the single file requested—never partial snippets with `...`.
- Do not add new npm dependencies unless explicitly asked.
- Preserve existing exported function names and types in `src/types.ts` so other files do not break.
- Respect mobile safe areas (`env(safe-area-inset-top)` / `env(safe-area-inset-bottom)`) and touch targets of at least 44px.
