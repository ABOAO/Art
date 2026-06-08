# The Starry Night

A WebGL2 fragment-shader scene: an infinitely generative, never-repeating swirling
sky in the style of Van Gogh's *The Starry Night*, with a hand-drawn blue
X-eyed mountain painted into the same oil-paint language.

- Deep cobalt sky with flowing white-blue cloud currents and explicit golden star halos
- Ringed moon glow in the top-right corner
- Impasto 3D relief — screen-space-derivative normal lighting fakes the raised
  ridges of oil brushstrokes
- Hand-drawn mountain at the center: rounded baby-blue body, sketch lines,
  pale cap, signature X eyes, and small doodle clouds
- Move the mouse to stir the swirls; drag the panel sliders to tune in real time

## Files

- `index.html` — page shell, glassmorphism control panel, styles
- `shaders.js` — GLSL ES 3.00 vertex + fragment shaders (the whole scene)
- `starry.js` — WebGL2 engine: program setup, uniforms, mouse/touch, render loop
- `controls.js` — builds the slider panel and wires it to the shared state

## Controls (top-left panel, collapsible)

Flow speed · swirl scale · impasto depth · brush strength · star density ·
warmth · mouse force · hand-drawn mountain size (drag to 0 to hide) · pause.

## Run locally

```bash
cd /Users/lawliet/Documents/GitHub/Art
python3 -m http.server 8000
```

Then open `http://127.0.0.1:8000/TheStarryNight/`.

It also works opening `index.html` directly — the scripts are plain `<script>`
tags with no ES module imports.

> Note: `requestAnimationFrame` is suspended in background/preview iframes, so the
> canvas only animates in a foreground tab.
