# The Starry Night · living 3D diorama

Van Gogh's *The Starry Night* (1889, public domain) brought to life as a 3D
scene. The real painting is the colour surface; on top of it the piece adds
genuine depth and motion while still reading as the painting head-on.

- **Depth layers** — an authored depth map pushes the **cypress** forward, the
  **village & hills** to mid-ground, and the **swirling sky** far back. A gently
  drifting camera reveals real parallax between the layers (a diorama, not a
  flat picture). Drag to look around; scroll to zoom.
- **Living sky** — the sky's brushstrokes **flow along their own curves** (a
  flow-map advection that follows Van Gogh's strokes), and the **stars & moon
  twinkle**. The foreground (cypress, village, hills) stays still.
- **Impasto** — the painting's luminance also raises the thick paint as fine 3D
  relief, raked by an adjustable light.
- Starts dead-on as the painting, then slowly comes alive on its own.

## How it works

The painting is mapped onto a finely subdivided plane (512 × 405). The vertex
shader displaces it by two amounts: a **macro depth** (from a canvas-drawn depth
map → parallax layers) and a **micro impasto** (from the painting's luminance →
brushstroke relief). The fragment shader runs a **flow-map advection** of the
sky region (masked by a canvas-drawn sky mask) so the strokes flow without
smearing, builds an impasto normal from the luminance gradient for the raking
light, and shimmers the bright spots. A small custom orbit + idle auto-drift
camera animates continuously.

The depth map and sky mask are drawn at runtime with Canvas 2D **paths** (not
read from the painting), so there is no pixel read-back — it works offline /
opening `index.html` directly (no canvas-tainting / CORS issues).

## Files

- `index.html` — page shell, glassmorphism control panel, styles
- `app.js` — Three.js scene: authored maps, relief+flow shader, camera, loop
- `controls.js` — builds the slider panel and wires it to the shared state
- `lib/three.min.js` — vendored Three.js r128 (offline)
- `assets/starrynight.jpg` — the painting (1920 × 1520, public domain)

> `assets/mountain.png` and `assets/cloud.png` are leftovers from the original
> procedural version and are no longer used.

## Controls (top-left panel, collapsible)

天空流動 (sky flow speed) · 景深層次 (depth / parallax) · 厚塗立體 (impasto
relief) · 星光閃爍 (star twinkle) · 光線方位 (light azimuth) · 光線高度 (light
elevation) · ⏸ 暫停 (pause motion) · ⟲ 回到正面 (reset to the dead-on view).

## Run locally

```bash
cd /Users/lawliet/Documents/GitHub/Art
python3 -m http.server 8000
```

Then open `http://127.0.0.1:8000/TheStarryNight/`. It also works opening
`index.html` directly — plain `<script>` tags, no ES-module imports, all
dependencies vendored locally.
