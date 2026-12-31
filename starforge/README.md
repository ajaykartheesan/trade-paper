# Starforge

A fast-paced 2D arcade space shooter built with plain HTML, CSS, and JavaScript (no build step or external dependencies required).

## Project Structure

```
starforge/
├── index.html       # Game entry point
├── css/
│   └── style.css    # Layout, HUD, overlays, responsive styles
├── js/
│   ├── config.js    # Constants, dimensions, color palette
│   ├── audio.js     # Procedural Web Audio API sound effects
│   ├── entities.js  # Star, Player, Bullet, Enemy, Shard, Particle classes
│   └── game.js      # Main loop, input, collisions, wave spawning, UI
└── README.md
```

## How to Launch

Open `index.html` directly in any modern browser, or serve the `starforge/` folder with a static server (for example `npx serve starforge` or VS Code Live Server).

## Controls

- **Move:** `WASD` or Arrow Keys
- **Aim:** Mouse
- **Fire:** Left Click or `Space`
- **Dash:** `Shift` (brief invulnerability)
- **Pause:** `P` or the HUD `PAUSE` button
