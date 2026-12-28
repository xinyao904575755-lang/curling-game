// ai.js — the rival skip's shot calling: guards, draws and takeouts,
// picked from the sheet, with human-sized error.

import { SHEET, speedForDistance, distanceToButton } from './physics.js';

/** Pick a shot for the AI. Returns { targetX, targetY, speed, curl, kind }. */
export function chooseShot(stones, throwsLeft, hammer) {
  const live = stones.filter((s) => !s.removed);
  const mine = live.filter((s) => s.team === 'red');
  const theirs = live.filter((s) => s.team === 'gold');
  const inHouse = (s) => distanceToButton(s) <= SHEET.houseR.outer + 15;
  const ranked = [...live].sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const best = ranked[0];

  // 1) They sit shot and we can hit them: take the closest one out.
  if (best && best.team === 'gold' && inHouse(best) && throwsLeft > 1) {
    const d = Math.hypot(best.x - SHEET.hackX, best.y - SHEET.centreY);
    return {
      kind: 'takeout',
      targetX: best.x, targetY: best.y,
      speed: speedForDistance(d) * 1.45,
      curl: pickCurl(best),
    };
  }
  // 2) Early in the end, nothing in the house: lay a guard in front of it.
  if (live.length <= 3 && throwsLeft >= 6) {
    const guardX = SHEET.teeX - 210;
    const guardY = SHEET.centreY + (Math.random() < 0.5 ? -95 : 95);
    const d = Math.hypot(guardX - SHEET.hackX, guardY - SHEET.centreY);
    return {
      kind: 'guard',
      targetX: guardX, targetY: guardY,
      speed: speedForDistance(d) * 1.0,
      curl: pickCurl({ x: guardX, y: guardY }),
    };
  }
  // 3) Otherwise draw to the button (or just behind their best stone).
  const spot = best && best.team === 'red'
    ? { x: SHEET.teeX + 6, y: SHEET.centreY + jitter(30) }
    : { x: SHEET.teeX, y: SHEET.centreY + jitter(24) };
  const d = Math.hypot(spot.x - SHEET.hackX, spot.y - SHEET.centreY);
  return {
    kind: 'draw',
    targetX: spot.x, targetY: spot.y,
    speed: speedForDistance(d) * (0.98 + Math.random() * 0.06),
    curl: pickCurl(spot),
  };
}

/** Curl toward the target's side of the centre line, like a real skip calls it. */
function pickCurl(target) {
  if (target.y < SHEET.centreY - 12) return -1;
  if (target.y > SHEET.centreY + 12) return 1;
  return Math.random() < 0.5 ? -1 : 1;
}

function jitter(px) { return (Math.random() * 2 - 1) * px; }

/** Turn a chosen shot into a release: angle from the hack, with aim error. */
export function shotToRelease(shot) {
  const dx = shot.targetX - SHEET.hackX;
  const dy = shot.targetY - SHEET.centreY;
  const baseAngle = Math.atan2(dy, dx);
  // Aim error shrinks with the shot's difficulty: draws are steadier than takeouts.
  const error = shot.kind === 'takeout' ? 0.012 : 0.007;
  const angle = baseAngle + (Math.random() * 2 - 1) * error;
  const speed = shot.speed * (0.97 + Math.random() * 0.06);
  return { angle, speed, curl: shot.curl };
}
