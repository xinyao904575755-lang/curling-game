// ai.js — the rival skip's shot calling.
// The skip tries every sensible shot on a simulated copy of the sheet and
// calls the one that leaves the best score, then plays it with human-sized
// error. Guards, draws, freezes and takeouts are all on the table.

import {
  SHEET, STONE_R, speedForDistance, distanceToButton, simulateThrow, scoreEnd,
  aimAt,
} from './physics.js';

/** Difficulty sets how human the rival's execution is. */
export const DIFFICULTY = {
  club: { label: 'CLUB', error: 1.6, speedError: 0.05 },
  league: { label: 'LEAGUE', error: 1.0, speedError: 0.03 },
  championship: { label: 'CHAMPIONSHIP', error: 0.55, speedError: 0.018 },
};

/** Pick a shot for the AI. Returns { targetX, targetY, speed, curl, kind }. */
export function chooseShot(stones, throwsLeft, hammer, opts = {}) {
  const difficulty = opts.difficulty || 'league';
  const goldLeft = opts.goldLeft ?? 8;
  const live = stones.filter((s) => !s.removed);
  const theirs = live.filter((s) => s.team === 'gold');
  const inHouse = (s) => distanceToButton(s) <= SHEET.houseR.outer + STONE_R;
  const ranked = [...live].sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const best = ranked[0];
  const lastStone = throwsLeft <= 1;
  const score = scoreEnd(live);
  const ahead = score && score.team === 'red' ? score.points : 0;
  const behind = score && score.team === 'gold' ? score.points : 0;
  const late = throwsLeft + goldLeft <= 4;

  const candidates = [];

  // Draw to the button — the default shot when nothing better is on.
  candidates.push({
    kind: 'draw',
    targetX: SHEET.teeX, targetY: SHEET.centreY + jitter(18), weight: 1.0,
  });

  // Freeze onto their shot stone: sit touching it so it cannot be hit clean.
  if (best && best.team === 'gold' && inHouse(best)) {
    const dx = SHEET.hackX - best.x, dy = SHEET.centreY - best.y;
    const d = Math.hypot(dx, dy) || 1;
    candidates.push({
      kind: 'freeze',
      targetX: best.x + (dx / d) * (STONE_R * 2 + 2),
      targetY: best.y + (dy / d) * (STONE_R * 2 + 2),
      weight: 1.0,
    });
  }

  // Take out every one of their stones in the house.
  // On the last stone this is how a skip steals the end, so it stays on
  // even with one throw left — the old code refused takeouts there.
  for (const t of theirs.filter(inHouse)) {
    candidates.push({ kind: 'takeout', targetX: t.x, targetY: t.y, weight: 1.45 });
  }

  // Draw behind a guard: use their own guard as cover.
  for (const g of live.filter((s) => s.x > SHEET.farHogX && s.x < SHEET.teeX - 130)) {
    candidates.push({
      kind: 'draw', targetX: g.x + 64, targetY: g.y, weight: 1.0, behindGuard: true,
    });
  }

  // Early in the end, nothing in the house: lay a guard in front of it.
  // The guard must stop past the far hog line (870) or it is removed, so
  // it sits at 900 — just in front of the house edge, not short of the hog.
  if (live.length <= 3 && throwsLeft >= 6) {
    const guardX = SHEET.teeX - 150;
    const guardY = SHEET.centreY + (Math.random() < 0.5 ? -95 : 95);
    candidates.push({ kind: 'guard', targetX: guardX, targetY: guardY, weight: 1.0 });
  }

  // Ahead late in the end, sitting shot: guard our own shot stone.
  // The guard sits dead on the line from the hack to the shot stone, so
  // it actually blocks a draw to the button and a hit on the shot stone —
  // a guard parked 40 px off the line guards nothing. Clamped past the
  // hog line for the same reason — a short guard is a dead stone.
  if (best && best.team === 'red' && ahead > 0 && late && !lastStone) {
    candidates.push({
      kind: 'guard',
      targetX: Math.max(best.x - 170, SHEET.farHogX + 40),
      targetY: best.y,
      weight: 1.0,
    });
  }

  // Behind late: a takeout is worth more than a draw, and a draw is worth
  // more than a guard — the simulation below already prices that in, but
  // weight the candidates so a tied takeout beats a tied draw.
  // Each candidate is judged on a clean throw plus two throws with
  // human-sized execution error, so a guard that cannot go wrong beats a
  // takeout that only works when it is perfect — that is what makes the
  // skip protect a lead late instead of chasing another point.
  let pick = null;
  let pickValue = -Infinity;
  for (const c of candidates) {
    const d = Math.hypot(c.targetX - SHEET.hackX, c.targetY - SHEET.centreY);
    const speed = speedForDistance(d) * c.weight;
    const curl = pickCurl({ x: c.targetX, y: c.targetY });
    // Aim off the line so the curl bends the stone onto the target.
    const angle = aimAt(c.targetX, c.targetY, speed, curl);
    const value = evaluateCandidate({ ...c, speed, curl, angle }, live, difficulty, { behind, lastStone, ahead, late, goldLeft });
    if (value > pickValue) {
      pickValue = value;
      pick = { ...c, speed, curl };
    }
  }
  return pick;
}

/**
 * Judge one candidate shot: a clean simulation plus two with human-sized
 * execution error, averaged. Safe shots keep their value; flashy shots
 * that only work when perfect lose theirs.
 * Late in the end the points term is scored AFTER gold's best reply, so
 * a guard that blocks gold's last draw is worth more than a second point
 * that leaves the button open for gold to steal.
 */
function evaluateCandidate(c, live, difficulty, ctx) {
  const d = DIFFICULTY[difficulty] || DIFFICULTY.league;
  const angleErr = (c.kind === 'takeout' ? 0.012 : 0.007) * d.error;
  const speedErr = d.speedError;
  let total = 0;
  const TRIES = 3;
  // Gold's best reply, once, off the clean throw — what the end looks
  // like after gold answers. Only late, when gold still has a stone.
  // Stays undefined otherwise, so evaluateShot falls back to the
  // immediate end score (null here would zero the points term).
  let replyScore;
  if (ctx.late && ctx.goldLeft > 0) {
    const clean = simulateThrow(live, c.angle, c.speed, c.curl);
    replyScore = bestGoldReply(clean.stones);
  }
  for (let i = 0; i < TRIES; i++) {
    const angle = i === 0 ? c.angle : c.angle + (Math.random() * 2 - 1) * angleErr;
    const speed = i === 0 ? c.speed : c.speed * (1 + (Math.random() * 2 - 1) * speedErr);
    const sim = simulateThrow(live, angle, speed, c.curl);
    total += evaluateShot(sim, c, ctx, replyScore);
  }
  return total / TRIES;
}

/**
 * Gold's best answer to the sheet as it stands: a draw to the button, or
 * a takeout on red's shot stone if red sits shot. Returns the end score
 * after that reply, from red's point of view ({ team, points } | null).
 */
function bestGoldReply(stones) {
  const live = stones.filter((s) => !s.removed);
  const ranked = [...live].sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const best = ranked[0];
  const replies = [{ kind: 'draw', targetX: SHEET.teeX, targetY: SHEET.centreY, weight: 1.0 }];
  if (best && best.team === 'red') {
    replies.push({ kind: 'takeout', targetX: best.x, targetY: best.y, weight: 1.45 });
  }
  let bestValue = -Infinity;
  let bestScore = null;
  for (const r of replies) {
    const dist = Math.hypot(r.targetX - SHEET.hackX, r.targetY - SHEET.centreY);
    const speed = speedForDistance(dist) * r.weight;
    const curl = pickCurl({ x: r.targetX, y: r.targetY });
    const angle = aimAt(r.targetX, r.targetY, speed, curl);
    const sim = simulateThrow(live, angle, speed, curl, 'gold');
    // Score the reply from gold's point of view: points, then closeness.
    let v = 0;
    if (sim.score) v += (sim.score.team === 'gold' ? sim.score.points : -sim.score.points) * 100;
    const mine = sim.stones.filter((s) => !s.removed && s.team === 'gold');
    if (mine.length > 0) v += Math.max(0, 160 - Math.min(...mine.map(distanceToButton))) * 0.25;
    if (!sim.thrown.removed && distanceToButton(sim.thrown) <= SHEET.houseR.outer + STONE_R) v += 8;
    if (v > bestValue) { bestValue = v; bestScore = sim.score; }
  }
  return bestScore;
}

/** Score a simulated outcome from the rival's point of view.
 * `replyScore` (late in the end) replaces the immediate end score with
 * the score after gold's best reply — the points that actually survive. */
function evaluateShot(sim, candidate, ctx, replyScore = undefined) {
  let v = 0;
  const sc = replyScore !== undefined ? replyScore : sim.score;
  if (sc) v += (sc.team === 'red' ? sc.points : -sc.points) * 100;
  // Sitting close to the button is worth something even when it scores 0.
  const mine = sim.stones.filter((s) => !s.removed && s.team === 'red');
  if (mine.length > 0) {
    const closest = Math.min(...mine.map(distanceToButton));
    v += Math.max(0, 160 - closest) * 0.25;
  }
  // Keeping the thrown stone alive in the house beats losing it out the back.
  if (!sim.thrown.removed && distanceToButton(sim.thrown) <= SHEET.houseR.outer + STONE_R) v += 8;
  // A freeze that ties a draw wins the tie: it is the harder shot to undo.
  if (candidate.kind === 'freeze') v += 3;
  // Ahead late in the end, a guard that protects the shot stone is worth
  // more than a draw that only pads the lead — guard the lead, don't chase it.
  if (candidate.kind === 'guard' && ctx.ahead > 0 && ctx.late) v += 12;
  // When behind on the last stone, a takeout that steals the end is the
  // only shot that matters — the end score above already prices it.
  if (ctx.behind > 0 && ctx.lastStone && candidate.kind === 'takeout') v += 2;
  return v;
}

/** Curl toward the target's side of the centre line, like a real skip calls it. */
function pickCurl(target) {
  if (target.y < SHEET.centreY - 12) return -1;
  if (target.y > SHEET.centreY + 12) return 1;
  return Math.random() < 0.5 ? -1 : 1;
}

function jitter(px) { return (Math.random() * 2 - 1) * px; }

/** Turn a chosen shot into a release: angle from the hack, with aim error. */
export function shotToRelease(shot, difficulty = 'league') {
  const d = DIFFICULTY[difficulty] || DIFFICULTY.league;
  // Aim off the line so the curl bends the stone onto the target, then
  // add the human error on top of the corrected aim.
  const baseAngle = aimAt(shot.targetX, shot.targetY, shot.speed, shot.curl);
  // Aim error shrinks with the shot's difficulty: draws are steadier than takeouts.
  const error = shot.kind === 'takeout' ? 0.012 : 0.007;
  const angle = baseAngle + (Math.random() * 2 - 1) * error * d.error;
  const speed = shot.speed * (1 + (Math.random() * 2 - 1) * d.speedError);
  return { angle, speed, curl: shot.curl };
}
