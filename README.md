# Akina Touge Drift 🏎️💨

An Initial D × Need for Speed–inspired 3D web drifting and car racing game built with **Three.js** (3D JavaScript) and dual zero-dependency HTTP backends in **Rust** (`src/main.rs`) and **Python** (`server.py`).

## Features
- **Need for Speed Midnight Touge Graphics**: ACES Filmic tone mapping, procedural midnight clearcoat reflections, wet rain-slicked specular asphalt, glowing sodium streetlamp halos & road light pools, twilight sky dome with distant valley city lights, neon hairpin chevron barriers, crimson taillight motion streaks, and metallic collision sparks.
- **4 Iconic Initial D Cars (`static/cars.js`)**: Clearcoat-painted 3D models with authentic decals, Gunma license plates, custom wheels, angled glass, subtle neon underglow, flaring wet-asphalt brake reflections, spinning wheels, headlight road pools, and Nitrous/drift-boost exhaust afterfire:
  - **AE86 Sprinter Trueno GT-APEX** (Player — Takumi's panda two-tone hatchback with pop-ups, yellow fog lamps, Kouki taillight bar, `藤原とうふ店 (自家用)` right-door decal, and 8-spoke RS Watanabe rims)
  - **Mazda RX-7 Type R (FD3S)** (Keisuke — Competition Yellow fastback with wide haunches, curved rear wing, 6-pod taillights, `赤城 RedSuns` decals, and gold 5-spoke wheels)
  - **Mazda Savanna RX-7 ∞ III (FC3S)** (Ryosuke — Crystal White wedge coupe with asymmetric Turbo II hood scoop, dual chrome exhausts, `赤城 RedSuns` decals, and silver 5-spoke wheels)
  - **Nissan Skyline GT-R (BNR32)** (Nakazato — Black Pearl 3-box notchback with fixed headlights, visible intercooler & `GT-R` grille badge, quad round afterburner taillights, and `妙義 NightKids` decals)
- **Physics-Based AI & Solid OBB Collisions**: Precomputed curvature & backward-braking speed profiles, dynamic hairpin look-ahead, inside-apex racing lines, car-to-car overtaking avoidance, distinct grip vs. drift styles, and exact 2D Oriented Bounding Box (OBB SAT) collisions with bounce, scrape friction, yaw deflection, sparks, and camera shake.
- **Nitrous Boost & Multi-Layer Audio**: Drift-charged **N2O Nitrous** (`N` / `E`) with FOV surge and speed-lines, plus a waveshaped Web Audio combustion synth with gear-shift turbo BOV flutter, high-speed wind/road rush, dual-band tire screech, and impact SFX.
- **Mobile Touch Support & GitHub Pages Static Fallback**: Multi-touch on-screen racing controls (`◀ ▶` steer, `GAS`, `BRK`, `DRIFT`, `N2O`, plus `CAM` / `RST` / `SFX`), responsive portrait/landscape mobile HUD, and automatic fallback to `static/track.json` + browser `localStorage` leaderboard when hosted statically on GitHub Pages.
- **Dual Zero-Dependency Backends (Rust & Python)**: Both `src/main.rs` and `server.py` expose identical `/api/track`, `/api/leaderboard`, and `/api/health` endpoints with thread-safe `leaderboard.json` persistence (override path via `LEADERBOARD_PATH`).

---

## Play Online (GitHub Pages — Desktop & Mobile)
Open **https://jasn9.github.io/akina-touge-drift/** directly in any desktop or mobile browser (no server needed; uses `static/track.json` and local browser leaderboard storage).

---

## Run Locally

You can launch the game using **either** the Rust backend or the Python backend—both serve the same frontend and APIs.

### Option 1: Rust Server (Recommended — fast, low memory, production-ready)
Requires Rust / Cargo (`rustc` + `cargo`, zero external crates to download):
```bash
# Build and start on port 8000 (default)
cargo run --release -- 8000
```
Or build once and run the compiled binary directly:
```bash
cargo build --release
PORT=8000 ./target/release/akina-server
```
Run backend unit tests:
```bash
cargo test
```

### Option 2: Python Server (Zero build step)
Requires Python 3 (standard library only, no `pip install` needed):
```bash
python3 server.py 8000
```
Or configure via environment variables (supported by both Rust and Python):
```bash
PORT=8080 LEADERBOARD_PATH=/tmp/leaderboard.json python3 server.py
```

Once either server is running, open **http://localhost:8000** (or your chosen port) in your browser. Verify which backend is active at `GET /api/health`.

---

## Controls
- **`W` / `↑`**: Throttle
- **`S` / `↓`**: Brake / Reverse
- **`A` `D` / `←` `→`**: Steer / Counter-steer
- **`SPACE` / `Shift`**: Handbrake Drift
- **`N` / `E`**: Nitrous Boost (N2O — recharges while drifting)
- **`C`**: Cycle Camera (Chase / Wide / Hood)
- **`R`**: Reset car onto the track
- **`M`**: Toggle engine, turbo & tire audio
