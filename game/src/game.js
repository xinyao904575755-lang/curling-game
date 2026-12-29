// game.js — match state: ends, turns, hammer, scoring, input and sweeping.
// One match is 6 ends; each end is 16 stones, 8 a side, alternating throws.

import {
  Stone, SHEET, STONE_R, stepStone, collideStones,
  applyHouseRules, scoreEnd, distanceToButton, distanceText,
  speedForDistance, predictLanding,
} from './physics.js';
import { chooseShot, shotToRelease } from './ai.js';
import { SoundFX } from './audio.js';
import {
  drawIce, drawSheetMarkings, drawBrushTrails, drawStone, drawAimGuide,
  drawBroom, drawScoreboard, drawPowerMeter, drawMessage, drawTitleScreen,
  drawEndScreen, drawShotLabel,
} from './render.js';

export const TEAMS = {
  gold: { name: 'YOU', color: '#f2b705' },
  red: { name: 'RIVALS', color: '#e0312d' },
};
const STONES_PER_END = 8;
const TOTAL_ENDS = 6;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sfx = new SoundFX();
    this.phase = 'title';            // title | aim | sliding | endSummary | matchEnd
    this.end = 1;
    this.scores = { gold: 0, red: 0 };
    this.endScores = { gold: [], red: [] };
    this.hammer = 'gold';            // gold (you) has last stone in end 1
    this.turn = 'gold';
    this.stones = [];
    this.throwsLeft = { gold: STONES_PER_END, red: STONES_PER_END };
    this.aimAngle = 0;
    this.power = 0;
    this.charging = false;
    this.chargeDir = 1;
    this.curl = 1;
    this.mouse = { x: 640, y: 360, down: false };
    this.keys = new Set();
    this.message = null;             // { title, sub, until }
    this.summary = null;             // end summary banner
    this.aiTimer = 0;
    this.aiShot = null;
    this.difficulty = 'league';      // club | league | championship (keys 1/2/3)
    this.forceSweep = false;         // staged shots hold the broom down
    this.last = performance.now();
    this.shotStone = null;           // stone closest to the button, ringed
    this.bindInput();
  }

  // ---- match flow ----

  startMatch() {
    this.end = 1;
    this.scores = { gold: 0, red: 0 };
    this.endScores = { gold: [], red: [] };
    this.hammer = 'gold';
    this.startEnd();
  }

  startEnd() {
    this.stones = [];
    this.throwsLeft = { gold: STONES_PER_END, red: STONES_PER_END };
    this.turn = this.hammer === 'gold' ? 'red' : 'gold'; // non-hammer throws first
    this.phase = 'aim';
    this.summary = null;
    this.aimAngle = 0;
    this.power = 0;
    this.curl = 1;
    this.showMessage(`END ${this.end}`, this.hammer === 'gold' ? 'You hold the hammer — last stone is yours' : 'Rivals hold the hammer', 2600);
    if (this.turn === 'red') this.planAiThrow(900);
  }

  /** The non-hammer team throws first; turns then alternate, hammer last. */
  nextTurn() {
    const other = this.turn === 'gold' ? 'red' : 'gold';
    if (this.throwsLeft[other] > 0) this.turn = other;
    else if (this.throwsLeft[this.turn] > 0) { /* same team throws again (can't happen) */ }
    else this.finishEnd();
  }

  finishEnd() {
    this.phase = 'endSummary';
    const result = scoreEnd(this.stones);
    let title, sub;
    if (!result) {
      title = `END ${this.end} — BLANK`;
      sub = 'Nobody scored. The hammer stays where it was.';
    } else {
      this.scores[result.team] += result.points;
      this.endScores.gold.push(result.team === 'gold' ? result.points : 0);
      this.endScores.red.push(result.team === 'red' ? result.points : 0);
      const who = result.team === 'gold' ? 'You score' : 'Rivals score';
      title = `END ${this.end} — ${who} ${result.points}`;
      sub = result.points === 1 ? 'One stone closer than anything of theirs.' : `${result.points} stones counting.`;
      if (result.team === 'gold') this.sfx.chime();
      // The team that scores gives the hammer away next end.
      this.hammer = result.team === 'gold' ? 'red' : 'gold';
    }
    if (result === null) {
      this.endScores.gold.push(0);
      this.endScores.red.push(0);
    }
    this.summary = { title, sub };
    this.sfx.whistle();
    this.sfx.setSlide(0);
    setTimeout(() => {
      if (this.phase !== 'endSummary') return;
      if (this.end >= TOTAL_ENDS) {
        this.phase = 'matchEnd';
      } else {
        this.end++;
        this.startEnd();
      }
    }, 3400);
  }

  // ---- throwing ----

  throwStone(team, angle, speed, curl) {
    const stone = new Stone(team, SHEET.hackX, SHEET.centreY);
    stone.launch(angle, speed, curl);
    this.stones.push(stone);
    this.throwsLeft[team]--;
    this.phase = 'sliding';
    this.sfx.ensure();
    this.sfx.release();
    return stone;
  }

  /** Player release: power maps non-linearly so draws live near half power. */
  playerThrow() {
    if (this.phase !== 'aim' || this.turn !== 'gold') return;
    const speed = 800 * Math.pow(Math.max(0.04, this.power), 1.6);
    this.throwStone('gold', this.aimAngle, speed, this.curl);
    this.power = 0;
    this.charging = false;
  }

  planAiThrow(delayMs) {
    this.aiTimer = delayMs;
    this.aiShot = null;
  }

  aiThrow() {
    const shot = chooseShot(this.stones, this.throwsLeft.red, this.hammer, {
      difficulty: this.difficulty, goldLeft: this.throwsLeft.gold,
    });
    const release = shotToRelease(shot, this.difficulty);
    const kindText = shot.kind === 'takeout' ? 'Takeout — clearing your stone'
      : shot.kind === 'guard' ? 'Guard — stone in front of the house'
      : shot.kind === 'freeze' ? 'Freeze — sitting right on your stone'
      : 'Draw — coming to the button';
    this.showMessage('RIVALS THROW', kindText, 1400);
    this.throwStone('red', release.angle, release.speed, release.curl);
  }

  // ---- update ----

  update(now) {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;

    if (this.phase === 'aim') {
      this.updateAim(dt);
      if (this.turn === 'red') {
        this.aiTimer -= dt * 1000;
        if (this.aiTimer <= 0 && !this.aiShot) {
          this.aiShot = true;
          this.aiThrow();
        }
      }
    }

    if (this.phase === 'sliding') {
      this.updateSliding(dt);
    }

    // Expire the message banner.
    if (this.message && now > this.message.until) this.message = null;
  }

  updateAim(dt) {
    // Mouse aim: point the guide from the hack toward the cursor.
    const dx = this.mouse.x - SHEET.hackX;
    const dy = this.mouse.y - SHEET.centreY;
    if (Math.hypot(dx, dy) > 30) {
      const a = Math.atan2(dy, dx);
      // Keep the aim on the sheet: no backwards throws, no wild angles.
      this.aimAngle = Math.max(-0.62, Math.min(0.62, a));
    }
    // Keyboard fine aim.
    if (this.keys.has('ArrowLeft')) this.aimAngle -= 0.5 * dt;
    if (this.keys.has('ArrowRight')) this.aimAngle += 0.5 * dt;
    this.aimAngle = Math.max(-0.62, Math.min(0.62, this.aimAngle));
    if (this.keys.has('ArrowUp')) this.power = Math.min(1, this.power + 0.6 * dt);
    if (this.keys.has('ArrowDown')) this.power = Math.max(0, this.power - 0.6 * dt);
    // Charging: power ping-pongs while the button is held.
    if (this.charging) {
      this.power += this.chargeDir * 1.1 * dt;
      if (this.power >= 1) { this.power = 1; this.chargeDir = -1; }
      if (this.power <= 0) { this.power = 0; this.chargeDir = 1; }
    }
    if (this.keys.has(' ')) { /* Space throws on keydown, handled there */ }
  }

  updateSliding(dt) {
    let anyMoving = false;
    let loudest = 0;
    const sweeping = this.forceSweep || this.keys.has('s') || this.keys.has('S') || this.mouse.down;
    for (const s of this.stones) {
      if (!s.moving) continue;
      // Only the live stone can be swept.
      s.sweeping = sweeping && s === this.stones[this.stones.length - 1];
      if (s.sweeping) {
        // The brush trail follows the stone's nose.
        const a = Math.atan2(s.vy, s.vx);
        s.trail.push({ x: s.x + Math.cos(a) * (STONE_R + 30), y: s.y + Math.sin(a) * (STONE_R + 30) });
        if (s.trail.length > 90) s.trail.shift();
      }
      const wasMoving = stepStone(s, dt);
      if (wasMoving) {
        anyMoving = true;
        loudest = Math.max(loudest, s.speed / 800);
      }
    }
    // Stone-on-stone collisions.
    for (let i = 0; i < this.stones.length; i++) {
      for (let j = i + 1; j < this.stones.length; j++) {
        if (collideStones(this.stones[i], this.stones[j])) {
          const impact = Math.abs(this.stones[i].vx - this.stones[j].vx) / 800
            + Math.abs(this.stones[i].vy - this.stones[j].vy) / 800;
          this.sfx.knock(Math.min(1, impact));
        }
      }
    }
    this.sfx.setSlide(anyMoving ? loudest : 0);
    this.sfx.setSweep(sweeping && anyMoving);
    if (!anyMoving) this.settleStones();
  }

  settleStones() {
    this.sfx.setSlide(0);
    this.sfx.setSweep(false);
    const rulings = applyHouseRules(this.stones);
    for (const r of rulings) {
      this.showMessage(
        r.reason === 'hogged' ? 'HOGGED!' : 'OUT THE BACK!',
        r.stone.team === 'gold' ? 'Your stone never crossed the hog line — removed.' : 'The rivals’ stone is out of play.',
        1800,
      );
    }
    this.markShotStone();
    // Tell the player what the throw actually did, in real ice units.
    if (rulings.length === 0 && this.shotStone) {
      const who = this.shotStone.team === 'gold' ? 'YOU SIT SHOT' : 'RIVALS SIT SHOT';
      this.showMessage(who, `${distanceText(distanceToButton(this.shotStone))} from the button`, 1800);
    }
    const done = this.throwsLeft.gold === 0 && this.throwsLeft.red === 0;
    if (done) {
      this.phase = 'resolving';
      setTimeout(() => this.finishEnd(), 700);
    } else {
      this.nextTurn();
      this.phase = 'aim';
      this.aimAngle = 0;
      this.power = 0;
      if (this.turn === 'red') this.planAiThrow(1100);
    }
  }

  markShotStone() {
    const live = this.stones.filter((s) => !s.removed);
    if (live.length === 0) { this.shotStone = null; return; }
    this.shotStone = live.reduce((a, b) => (distanceToButton(a) <= distanceToButton(b) ? a : b));
  }

  showMessage(title, sub, ms) {
    this.message = { title, sub, until: performance.now() + ms };
  }

  // ---- input ----

  bindInput() {
    const canvas = this.canvas;
    const toGame = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) * (canvas.width / rect.width),
        y: (e.clientY - rect.top) * (canvas.height / rect.height),
      };
    };
    canvas.addEventListener('mousemove', (e) => { this.mouse = { ...toGame(e), down: this.mouse.down }; });
    canvas.addEventListener('mousedown', (e) => {
      this.sfx.ensure();
      const p = toGame(e);
      this.mouse = { ...p, down: true };
      if (this.phase === 'title') { this.startMatch(); return; }
      if (this.phase === 'matchEnd') { this.startMatch(); return; }
      if (this.phase === 'aim' && this.turn === 'gold') {
        this.charging = true;
        this.chargeDir = 1;
      }
    });
    window.addEventListener('mouseup', (e) => {
      const p = toGame(e);
      this.mouse = { ...p, down: false };
      if (this.charging) this.playerThrow();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === ' ') e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      const k = e.key.toLowerCase();
      if (k === 'q') this.curl = -1;
      if (k === 'e') this.curl = 1;
      if (k === 'm') this.sfx.toggleMute();
      if (this.phase === 'title') {
        if (k === '1') this.difficulty = 'club';
        if (k === '2') this.difficulty = 'league';
        if (k === '3') this.difficulty = 'championship';
      }
      if (k === ' ' && this.phase === 'aim' && this.turn === 'gold') this.playerThrow();
      if (k === 'enter' && this.phase === 'title') this.startMatch();
      if (k === 'enter' && this.phase === 'matchEnd') this.startMatch();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
    window.addEventListener('blur', () => { this.keys.clear(); this.charging = false; });
  }

  // ---- render ----

  render() {
    const ctx = this.ctx;
    drawIce(ctx);
    drawSheetMarkings(ctx);
    drawBrushTrails(ctx, this.stones);
    const live = this.stones.filter((s) => !s.removed);
    for (const s of live) drawStone(ctx, s, s === this.shotStone);
    const liveStone = this.stones[this.stones.length - 1];
    if (this.phase === 'sliding' && liveStone && liveStone.moving && liveStone.sweeping) {
      drawBroom(ctx, liveStone);
    }
    if (this.phase === 'aim' && this.turn === 'gold') {
      const speed = 800 * Math.pow(Math.max(0.04, this.power), 1.6);
      const landing = predictLanding(this.aimAngle, speed, this.curl);
      drawAimGuide(ctx, SHEET.hackX, SHEET.centreY, this.aimAngle, this.curl, this.power, landing);
      // The stone waiting on the hack.
      drawStone(ctx, new Stone('gold', SHEET.hackX, SHEET.centreY));
    }
    if (this.shotStone && (this.phase === 'aim' || this.phase === 'sliding')) {
      drawShotLabel(ctx, this.shotStone, `SHOT · ${distanceText(distanceToButton(this.shotStone))}`);
    }
    drawScoreboard(ctx, {
      end: this.end,
      scores: this.scores,
      hammer: this.hammer,
      stonesLeft: this.throwsLeft,
      turn: this.turn,
      phase: this.phase,
    });
    if (this.phase === 'aim' && this.turn === 'gold') {
      drawPowerMeter(ctx, this.power, this.charging, this.curl);
    }
    if (this.message) drawMessage(ctx, this.message.title, this.message.sub);
    if (this.phase === 'title') drawTitleScreen(ctx, this.difficulty);
    if (this.phase === 'matchEnd') {
      const winner = this.scores.gold === this.scores.red
        ? 'A DEAD HEAT — TIED!'
        : this.scores.gold > this.scores.red ? 'YOU WIN THE MATCH!' : 'RIVALS WIN THE MATCH';
      drawEndScreen(ctx, this, winner);
    }
    // Screen-reader status line.
    const status = document.getElementById('status');
    if (status) {
      status.textContent = `End ${this.end} of 6. You ${this.scores.gold}, rivals ${this.scores.red}. `
        + (this.phase === 'aim' ? (this.turn === 'gold' ? 'Your throw.' : 'Rivals throwing.') : this.phase);
    }
  }
}
