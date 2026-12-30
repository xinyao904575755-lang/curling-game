// shots.js — deterministic scenes for the entry's screenshots.
// ?shot=start  aim at the hack, guide line out, clean sheet
// ?shot=play   mid-end: stones in the house, brush trail, a stone sliding
// ?shot=end    end scored, summary banner over a full house

import { Stone, SHEET } from './physics.js';

function place(game, team, x, y) {
  const s = new Stone(team, x, y);
  game.stones.push(s);
  return s;
}

export function stageShot(game, name) {
  game.phase = 'aim';
  game.end = 3;
  game.scores = { gold: 4, red: 3 };
  game.endScores = { gold: [1, 0, 2, 1], red: [0, 2, 0, 1] };
  game.hammer = 'gold';
  game.turn = 'gold';
  game.stones = [];
  game.throwsLeft = { gold: 5, red: 4 };

  if (name === 'start') {
    game.end = 1;
    game.scores = { gold: 0, red: 0 };
    game.endScores = { gold: [], red: [] };
    game.throwsLeft = { gold: 8, red: 8 };
    game.aimAngle = -0.07;
    game.power = 0.55;
    game.curl = 1;
    // Park the mouse where the staged aim angle points, so the loop keeps it.
    // -0.07 rad lands the ring ~10 px from the button at this weight.
    game.mouse = { x: 898, y: 308, down: false };
    game.showMessage('END 1', 'You hold the hammer — last stone is yours', 60000);
    return;
  }

  if (name === 'play') {
    // A busy house: gold shot stone on the button, red close behind it,
    // a gold guard short of the house and a red stone biting the rings.
    place(game, 'gold', SHEET.teeX - 4, SHEET.centreY + 2);
    place(game, 'red', SHEET.teeX + 26, SHEET.centreY - 22);
    place(game, 'red', SHEET.teeX + 58, SHEET.centreY + 48);
    place(game, 'gold', SHEET.teeX - 96, SHEET.centreY - 62);
    place(game, 'gold', SHEET.teeX - 208, SHEET.centreY + 70);
    place(game, 'red', SHEET.teeX - 150, SHEET.centreY - 120);
    // A sliding gold stone mid-sheet with a fresh brush trail behind it.
    const slider = place(game, 'gold', 640, 330);
    slider.vx = 260; slider.vy = 18; slider.resting = false; slider.curl = 1; slider.sweeping = true;
    for (let i = 0; i < 46; i++) {
      slider.trail.push({ x: 640 - i * 6.4, y: 330 - i * 0.4 });
    }
    game.phase = 'sliding';
    game.forceSweep = true; // keep the broom and trail visible for the capture
    game.markShotStone();
    game.showMessage('SWEEP!  HOLD S', 'The brush trail makes the ice faster', 60000);
    return;
  }

  if (name === 'end') {
    place(game, 'gold', SHEET.teeX - 4, SHEET.centreY + 2);
    place(game, 'gold', SHEET.teeX + 34, SHEET.centreY - 30);
    place(game, 'red', SHEET.teeX + 62, SHEET.centreY + 44);
    place(game, 'gold', SHEET.teeX - 88, SHEET.centreY - 58);
    place(game, 'red', SHEET.teeX - 170, SHEET.centreY + 90);
    place(game, 'gold', SHEET.teeX - 220, SHEET.centreY - 40);
    game.scores = { gold: 6, red: 3 };
    game.endScores = { gold: [1, 0, 2, 3], red: [0, 2, 0, 1] };
    game.throwsLeft = { gold: 0, red: 0 };
    game.phase = 'endSummary';
    game.summary = { title: 'END 3 — You score 2', sub: 'Two stones counting.' };
    game.markShotStone();
    game.showMessage('END 3 — You score 2', 'Two stones counting.', 60000);
    return;
  }
}
