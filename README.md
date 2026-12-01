# TREASURE HUNT: LAST SURVIVOR - online multiplayer

Express + Socket.IO server serving the Three.js game from `public/`.

## Run locally
    npm install
    npm start            # http://localhost:3000
Open it in 2+ browser tabs. Everyone with the same `?room=NAME` joins the same lobby; the first player is host and presses START MATCH (2-20 players).
"SOLO (AI RIVALS)" still works offline.

## Deploy (pick one; the game needs a host that supports WebSockets and a long-running Node process)
**Render (free tier)**: push this folder to a GitHub repo -> Render dashboard -> New -> Blueprint (reads `render.yaml`) or New Web Service (build `npm install`, start `node server.js`). Your URL is `https://<name>.onrender.com`. Free instances sleep after idle time, so the first load is slow.

**Railway**: New Project -> Deploy from GitHub repo. It detects Node and runs `npm start`. Generate a public domain in Settings -> Networking.

**Fly.io**: `fly launch` (uses the Dockerfile), accept defaults, then `fly deploy`. Keep a single instance: `fly scale count 1`.

**Any VPS / Docker**: `docker build -t treasure-hunt . && docker run -p 80:3000 treasure-hunt` (put Nginx/Caddy with HTTPS in front for production).

Share the URL (with `?room=friends`) to play.

## How it works / limits
- Server validates: treasure rate and per-stage counts, stage completion, lives (client can only lower them), movement speed, punch hits (distance + cooldown + same stage), the vault win (min 2 min), and last-survivor / disconnect wins.
- Client still decides enemy AI, its own health, and treasure positions (random per player). Fully server-authoritative combat/world and persistent profiles/database are the next phase.
- State is in memory on one instance; restart clears matches.
