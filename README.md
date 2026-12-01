# Akina Touge Drift 🏎️💨

An Initial D–inspired 3D web drifting and car racing game built with **Three.js** (3D JavaScript) and a **Python** HTTP backend.

## Features
- **Mount Akina Touge Course**: Procedurally generated ~2 km closed-loop mountain pass with consecutive switchback hairpins, elevation changes, steel guardrails, glowing hairpin chevron signs, sodium rim lighting, and pine trees (`/api/track`).
- **4 Iconic Initial D Cars (`static/cars.js`)**: Sculpted 3D models with authentic decals, Gunma license plates, custom wheels, angled glass, spinning wheels, headlight road pools, and drift-boost exhaust afterfire:
  - **AE86 Sprinter Trueno GT-APEX** (Player — Takumi's panda two-tone hatchback with pop-ups, yellow fog lamps, Kouki taillight bar, `藤原とうふ店 (自家用)` right-door decal, and 8-spoke RS Watanabe rims)
  - **Mazda RX-7 Type R (FD3S)** (Keisuke — Competition Yellow fastback with wide haunches, curved rear wing, 6-pod taillights, `赤城 RedSuns` decals, and gold 5-spoke wheels)
  - **Mazda Savanna RX-7 ∞ III (FC3S)** (Ryosuke — Crystal White wedge coupe with asymmetric Turbo II hood scoop, dual chrome exhausts, `赤城 RedSuns` decals, and silver 5-spoke wheels)
  - **Nissan Skyline GT-R (BNR32)** (Nakazato — Black Pearl 3-box notchback with fixed headlights, visible intercooler & `GT-R` grille badge, quad round afterburner taillights, and `妙義 NightKids` decals)
- **Physics-Based AI Touge Rivals**: Precomputed curvature & backward-braking speed profiles, dynamic hairpin look-ahead, inside-apex racing lines, car-to-car overtaking avoidance, distinct grip vs. drift driving styles, proactive wall-margin steering, and anti-stuck recovery.
- **Throttle, Brake & Drift Physics**: Slip-angle drift model with handbrake initiation, counter-steering, smooth frame-rate-independent guardrail deflection, drift-exit boost flames, drift combo scoring, rear tire smoke, and skid marks.
- **Python HTTP Server & Leaderboard**: Zero-dependency Python standard-library server hosting the game over HTTP and persisting top runs via `/api/leaderboard`.

## Run Locally
```bash
python3 server.py 8000
```
Then open http://localhost:8000 in your browser.

## Controls
- **`W` / `↑`**: Throttle
- **`S` / `↓`**: Brake / Reverse
- **`A` `D` / `←` `→`**: Steer / Counter-steer
- **`SPACE` / `Shift`**: Handbrake Drift
- **`C`**: Cycle Camera (Chase / Wide / Hood)
- **`R`**: Reset car onto the track
- **`M`**: Toggle synthesized engine & tire audio
