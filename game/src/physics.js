// physics.js — stone motion on the sheet: friction, curl, collisions, hog line.
// Units are pixels and seconds. The sheet runs left (hack) to right (house).

export const STONE_R = 15;
export const SHEET = {
  left: 56, right: 1224, top: 118, bottom: 602,
  hackX: 150, centreY: 360,
  nearHogX: 330, farHogX: 870,
  teeX: 1050, backX: 1160,
  houseR: { outer: 112, middle: 78, inner: 46, button: 16 },
};
export const BASE_FRICTION = 52;      // px/s^2, clean ice
export const SWEPT_FRICTION = 26;     // px/s^2 while the brush is working
export const CURL_ACCEL = 6;         // px/s^2 of sideways bend at full speed —
// a full-length draw bends about 70 px (~1.2 m), like real granite.
export const STOP_SPEED = 5;          // below this a stone is at rest
export const RESTITUTION = 0.92;      // stone-on-stone bounce

// The 12-foot house ring is 112 px across, so 1 px is about 1.63 cm of ice.
export const CM_PER_PX = (6 * 30.48) / 112;

/** Human-readable distance on the ice: "82 cm" or "1.4 m". */
export function distanceText(px) {
  const cm = px * CM_PER_PX;
  return cm >= 100 ? `${(cm / 100).toFixed(1)} m` : `${Math.round(cm)} cm`;
}

/** One granite stone. `curl` is -1 (in-turn), 0, or +1 (out-turn). */
export class Stone {
  constructor(team, x, y) {
    this.team = team;               // 'gold' | 'red'
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.curl = 0;
    this.sweeping = false;
    this.resting = true;
    this.removed = false;
    this.spin = Math.random() * Math.PI * 2;
    this.trail = [];                // brush-trail points this stone left behind
    this.path = [];                 // motion-trail points while the stone slides
  }
  get speed() { return Math.hypot(this.vx, this.vy); }
  get moving() { return !this.resting && !this.removed; }
  launch(angle, speed, curl) {
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
    this.curl = curl;
    this.resting = false;
  }
}

/** Advance one stone one step. Returns true while it is still sliding. */
export function stepStone(stone, dt) {
  if (stone.resting || stone.removed) return false;
  const speed = stone.speed;
  if (speed <= STOP_SPEED) {
    stone.vx = 0; stone.vy = 0; stone.resting = true;
    return false;
  }
  // Friction opposes motion; sweeping halves it on the swept ice.
  const friction = stone.sweeping ? SWEPT_FRICTION : BASE_FRICTION;
  const decel = Math.min(friction * dt, speed);
  stone.vx -= (stone.vx / speed) * decel;
  stone.vy -= (stone.vy / speed) * decel;
  // Curl bends the path sideways. Real granite curls late: the sideways
  // force is near-constant, so it has longer to work per foot of ice as
  // the stone slows, and most of the bend happens in the last third of
  // the slide. Sweeping melts the pebble ahead of the stone, so a swept
  // stone also runs straighter while the brush is working.
  if (stone.curl !== 0) {
    const late = 0.45 + 1.05 * (1 - Math.min(1, speed / 800));
    const straighten = stone.sweeping ? 0.35 : 1;
    const bend = CURL_ACCEL * late * straighten * dt;
    const px = -stone.vy / speed, py = stone.vx / speed;
    stone.vx += px * bend * stone.curl;
    stone.vy += py * bend * stone.curl;
  }
  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.spin += (stone.vx / STONE_R) * dt * 0.15;
  // Side boards bounce the stone back softly instead of killing the shot.
  if (stone.y < SHEET.top + STONE_R) { stone.y = SHEET.top + STONE_R; stone.vy = Math.abs(stone.vy) * 0.4; }
  if (stone.y > SHEET.bottom - STONE_R) { stone.y = SHEET.bottom - STONE_R; stone.vy = -Math.abs(stone.vy) * 0.4; }
  return true;
}

/** Elastic collision between two equal-mass stones; separates overlaps too. */
export function collideStones(a, b) {
  if (a.removed || b.removed) return false;
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = STONE_R * 2;
  if (dist === 0 || dist >= min) return false;
  const nx = dx / dist, ny = dy / dist;
  const overlap = (min - dist) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap;
  b.x += nx * overlap; b.y += ny * overlap;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel >= 0) return true; // already separating
  const impulse = -(1 + RESTITUTION) * rel / 2;
  a.vx -= impulse * nx; a.vy -= impulse * ny;
  b.vx += impulse * nx; b.vy += impulse * ny;
  a.resting = false; b.resting = false;
  return true;
}

/** Speed a stone needs at the hack to stop after travelling `distance` px. */
export function speedForDistance(distance, sweeping = false) {
  const f = sweeping ? SWEPT_FRICTION : BASE_FRICTION;
  return Math.sqrt(2 * f * Math.max(0, distance));
}

/** Where a lone stone released now would come to rest (no collisions). */
export function predictLanding(angle, speed, curl, sweeping = false) {
  const ghost = new Stone('gold', SHEET.hackX, SHEET.centreY);
  ghost.launch(angle, speed, curl);
  ghost.sweeping = sweeping;
  const dt = 1 / 120;
  for (let i = 0; i < 60 * 120; i++) {
    if (!stepStone(ghost, dt)) break;
  }
  return { x: ghost.x, y: ghost.y, hogged: ghost.x < SHEET.farHogX };
}

/** Y where a released stone crosses the vertical line x = targetX (or its rest y). */
export function crossY(angle, speed, curl, targetX) {
  const ghost = new Stone('gold', SHEET.hackX, SHEET.centreY);
  ghost.launch(angle, speed, curl);
  const dt = 1 / 120;
  let prevX = ghost.x, prevY = ghost.y;
  for (let i = 0; i < 60 * 120; i++) {
    if (!stepStone(ghost, dt)) break;
    if (ghost.x >= targetX) {
      const t = (targetX - prevX) / (ghost.x - prevX || 1);
      return prevY + (ghost.y - prevY) * t;
    }
    prevX = ghost.x; prevY = ghost.y;
  }
  return ghost.y;
}

/**
 * Release angle that puts the stone on (targetX, targetY) despite the curl.
 * Iterates the angle until the stone crosses the target's line on-target —
 * a takeout passes through the line, a draw stops on it, both are handled.
 */
export function aimAt(targetX, targetY, speed, curl) {
  const dx = targetX - SHEET.hackX, dy = targetY - SHEET.centreY;
  const dist = Math.hypot(dx, dy) || 1;
  let angle = Math.atan2(dy, dx);
  for (let i = 0; i < 4; i++) {
    const err = crossY(angle, speed, curl, targetX) - targetY;
    if (Math.abs(err) < 2) break;
    angle -= Math.atan2(err, dist);
  }
  return angle;
}

function cloneStone(s) {
  const c = new Stone(s.team, s.x, s.y);
  c.vx = s.vx; c.vy = s.vy; c.curl = s.curl; c.resting = s.resting;
  return c;
}

/**
 * Play one throw out on a copy of the sheet and return the settled result:
 * { stones, score, thrown }. The AI uses it to try shots before calling one.
 */
export function simulateThrow(stones, angle, speed, curl, team = 'red') {
  const clones = stones.filter((s) => !s.removed).map(cloneStone);
  const thrown = new Stone(team, SHEET.hackX, SHEET.centreY);
  thrown.launch(angle, speed, curl);
  clones.push(thrown);
  const dt = 1 / 120;
  for (let i = 0; i < 60 * 120; i++) {
    let any = false;
    for (const s of clones) if (stepStone(s, dt)) any = true;
    for (let a = 0; a < clones.length; a++) {
      for (let b = a + 1; b < clones.length; b++) collideStones(clones[a], clones[b]);
    }
    if (!any) break;
  }
  applyHouseRules(clones);
  return { stones: clones, score: scoreEnd(clones), thrown };
}

/** Hog-line and back-line rulings once every stone has stopped. */
export function applyHouseRules(stones) {
  const rulings = [];
  for (const s of stones) {
    if (s.removed || !s.resting) continue;
    if (s.x < SHEET.farHogX) {
      s.removed = true;
      rulings.push({ stone: s, reason: 'hogged' });
    } else if (s.x > SHEET.backX + STONE_R) {
      s.removed = true;
      rulings.push({ stone: s, reason: 'out the back' });
    }
  }
  return rulings;
}

/** Distance from the button (tee) — the only number scoring cares about. */
export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y - SHEET.centreY);
}

/** Score one finished end: { team, points } or null for a blank end. */
export function scoreEnd(stones) {
  const live = stones.filter((s) => !s.removed);
  if (live.length === 0) return null;
  const ranked = [...live].sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const best = ranked[0];
  const bestDist = distanceToButton(best);
  if (bestDist > SHEET.houseR.outer + STONE_R) return null; // nobody in the house
  let points = 0;
  for (const s of ranked) {
    if (s.team !== best.team) break;
    if (distanceToButton(s) > SHEET.houseR.outer + STONE_R) break;
    points++;
  }
  return { team: best.team, points };
}
