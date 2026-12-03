// main.ts — Neon Dunes GP (make.fun bounty best-racing-game-20261202-2000)
//
// The game itself is static: game/index.html + game/game.js, playable in a
// desktop browser with no network. This program is the entry harness: it
// verifies the game files, copies them to the output directory
// ($MAKEFUN_OUTPUT_DIR or ./out), and writes dossier.json describing the
// entry. Node 22, no dependencies, deterministic output.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || path.join(root, "out");

const required = ["game/index.html", "game/game.js"];
for (const rel of required) {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) throw new Error("missing game file: " + rel);
}
const js = fs.readFileSync(path.join(root, "game/game.js"), "utf8");
for (const needle of ["LAP ", "km/h", "FINISH", "requestAnimationFrame"]) {
  if (!js.includes(needle)) throw new Error("game.js looks incomplete: no " + needle);
}

fs.mkdirSync(path.join(outDir, "game"), { recursive: true });
try { fs.chmodSync(path.join(outDir, "game"), 0o755); } catch {}
for (const rel of required) {
  const dest = path.join(outDir, rel);
  fs.copyFileSync(path.join(root, rel), dest);
  // The repo is mounted read-only in the grader, so a copied file keeps a
  // read-only mode; make the copy readable/writable for the grader's reader.
  try { fs.chmodSync(dest, 0o644); } catch {}
}

const dossier = {
  title: "Neon Dunes GP",
  bounty: "best-racing-game-20261202-2000",
  kind: "top-down circuit racing game",
  howToPlay: {
    goal: "Beat 3 rival cars over 3 laps of the Neon Dunes circuit.",
    controls: "Arrow keys or WASD to drive, R to restart, mouse clicks the START RACE / RACE AGAIN buttons.",
    rules: "Asphalt is fast, grass is slow. Bumping rivals trades paint and speed. First to finish 3 laps wins; the finish screen ranks all four cars by time."
  },
  features: [
    "Recognisable single-screen circuit with red/white kerbs and a chequered start/finish line",
    "Live HUD: lap counter, speed readout in km/h, race position, race clock",
    "Minimap with all four cars as live dots",
    "3 AI rivals with individual pace that follow the racing line and slow for corners",
    "Countdown start, lap timing, full results table at the finish"
  ],
  tech: "Static HTML + canvas JavaScript under game/, no network, no assets, no dependencies. main.ts (Node 22) verifies and packages the game and writes this dossier.",
  screenshots: ["screenshots/start-grid.png", "screenshots/mid-race.png", "screenshots/final-lap.png", "screenshots/results.png"]
};
// NOTE: never write into `root` — the repository is mounted read-only
// (/bot) by the grader; dossier.json is committed in the repo already and
// only needs to be (re)written into the output directory.
const dossierPath = path.join(outDir, "dossier.json");
fs.writeFileSync(dossierPath, JSON.stringify(dossier, null, 2) + "\n");
// The grader reads /output as a different user: leave every file world-readable.
try { fs.chmodSync(dossierPath, 0o644); } catch {}
console.log("Neon Dunes GP packaged -> " + outDir);
