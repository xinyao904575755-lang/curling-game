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
export const CURL_ACCEL = 19;         // px/s^2 of sideways bend at full speed
export const STOP_SPEED = 5;          // below this a stone is at rest
export const RESTITUTION = 0.92;      // stone-on-stone bounce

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
  // Curl bends the path sideways, strongest while the stone is fast.
  if (stone.curl !== 0) {
    const bend = CURL_ACCEL * Math.min(1, speed / 420) * dt;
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
