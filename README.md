# Akina Touge Drift 🏎️💨

An Initial D–inspired 3D web drifting and car racing game built with **Three.js** (3D JavaScript) and a **Python** HTTP backend.

## Features
- **Mount Akina Touge Course**: Procedurally generated ~2 km closed-loop mountain pass with consecutive switchback hairpins, elevation changes, steel guardrails, glowing hairpin chevron signs, and pine trees (`/api/track`).
- **4 Cars, 1 Player-Controlled**: Drive the **AE86 Trueno** against 3 AI touge rivals (**RX-7 FD**, **RX-7 FC**, and **GT-R R32**) that brake and slide around corners based on upcoming track curvature.
- **Throttle, Brake & Drift Physics**: Slip-angle drift model with handbrake initiation, counter-steering, drift-exit boost, drift combo scoring, rear tire smoke, and skid marks.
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
