// main.js — bootstrap: create the game, run the loop, stage screenshot shots.
// Open with ?shot=start | play | end to render a fixed scene for screenshots.

import { Game } from './game.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const game = new Game(canvas);
window.__game = game;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  stageShot(game, shot);
  // Render the staged scene at once, then keep the loop running for the capture.
  game.render();
}

function loop(now) {
  game.update(now);
  game.render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
