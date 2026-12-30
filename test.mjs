// test.mjs — headless tests for the optimized curling game (opt2).
// Run: node test.mjs   (exit 0 = all pass)
import {
  Stone, SHEET, STONE_R, stepStone, collideStones, applyHouseRules,
  scoreEnd, distanceToButton, distanceText, speedForDistance,
  predictLanding, simulateThrow,
} from './game/src/physics.js';
import { chooseShot, shotToRelease } from './game/src/ai.js';

const R = './game/src';
let pass = 0, fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${extra}`); }
}
function slide(stone, dt = 1 / 120) {
  let n = 0;
  while (stepStone(stone, dt) && n < 60 * 120) n++;
  return n;
}

// 1. speedForDistance round-trip: launch at the computed speed, stop ~distance.
{
  const s = new Stone('gold', SHEET.hackX, SHEET.centreY);
  const d = 900;
  s.launch(0, speedForDistance(d), 0);
  slide(s);
  check('speedForDistance(900) stops within 15px', Math.abs((s.x - SHEET.hackX) - d) < 15, `got ${s.x - SHEET.hackX}`);
}

// 2. Curl breaks late: lateral deflection in the last third exceeds the first third,
// and a full draw bends a realistic ~1 m (40–110 px), not three metres.
{
  const s = new Stone('gold', SHEET.hackX, SHEET.centreY);
  s.launch(0, speedForDistance(900), 1);
  const ys = [];
  let n = 0;
  while (stepStone(s, 1 / 120) && n < 60 * 120) { n++; if (n % 40 === 0) ys.push(s.y); }
  const first = Math.abs(ys[Math.floor(ys.length / 3)] - SHEET.centreY);
  const last = Math.abs(s.y - ys[Math.floor((2 * ys.length) / 3)]);
  check('curl bends late (last-third deflection > first-third)', last > first, `first=${first.toFixed(1)} last=${last.toFixed(1)}`);
  check('full-draw curl is realistic (40–110px)', Math.abs(s.y - SHEET.centreY) > 40 && Math.abs(s.y - SHEET.centreY) < 110, `dy=${(s.y - 360).toFixed(1)}`);
}

// 3. Sweeping: same release travels further and curls less per foot of ice.
{
  const crossAt = (sweeping) => {
    const s = new Stone('gold', SHEET.hackX, SHEET.centreY);
    s.launch(0, speedForDistance(900), 1); s.sweeping = sweeping;
    let prevX = s.x, prevY = s.y;
    while (stepStone(s, 1 / 120)) {
      if (s.x >= 800) {
        const t = (800 - prevX) / (s.x - prevX || 1);
        return { y: prevY + (s.y - prevY) * t, restX: null };
      }
      prevX = s.x; prevY = s.y;
    }
    return { y: s.y, restX: s.x };
  };
  const a = new Stone('gold', SHEET.hackX, SHEET.centreY);
  a.launch(0, speedForDistance(900), 1); slide(a);
  const b = new Stone('gold', SHEET.hackX, SHEET.centreY);
  b.launch(0, speedForDistance(900), 1); b.sweeping = true; slide(b);
  check('swept stone travels further', b.x > a.x + 20, `unswept=${a.x.toFixed(0)} swept=${b.x.toFixed(0)}`);
  const ya = crossAt(false).y, yb = crossAt(true).y;
  check('swept stone curls less at the same point', Math.abs(yb - SHEET.centreY) < Math.abs(ya - SHEET.centreY), `unswept dy@800=${(ya - 360).toFixed(1)} swept dy@800=${(yb - 360).toFixed(1)}`);
}

// 4. Head-on collision conserves momentum and hands the speed over.
{
  const a = new Stone('gold', 500, 360); a.launch(0, 300, 0);
  const b = new Stone('red', 529, 360);
  const p0 = a.vx + b.vx;
  collideStones(a, b);
  check('collision conserves momentum', Math.abs((a.vx + b.vx) - p0) < 1e-6);
  check('struck stone takes most of the speed', b.vx > 250 && a.vx < 50, `a.vx=${a.vx.toFixed(1)} b.vx=${b.vx.toFixed(1)}`);
}

// 5. Scoring: blank, one point, two points, opponent closer.
{
  const mk = (team, x, y) => { const s = new Stone(team, x, y); return s; };
  check('scoreEnd blank when nobody in house', scoreEnd([mk('gold', 800, 360)]) === null);
  const two = scoreEnd([mk('gold', 1050, 360), mk('gold', 1060, 380), mk('red', 1100, 360)]);
  check('scoreEnd counts 2 gold', two && two.team === 'gold' && two.points === 2, JSON.stringify(two));
  const opp = scoreEnd([mk('red', 1045, 360), mk('gold', 1060, 360)]);
  check('scoreEnd gives it to the closer team', opp && opp.team === 'red' && opp.points === 1, JSON.stringify(opp));
}

// 6. Hog rule removes short stones; distance text formats.
{
  const s = new Stone('gold', 800, 360);
  applyHouseRules([s]);
  check('stone short of far hog is removed', s.removed === true);
  check('distanceText 62px is about 1.0 m', distanceText(62) === '1.0 m', distanceText(62));
  check('distanceText 12px is centimetres', distanceText(12) === '20 cm', distanceText(12));
}

// 7. predictLanding matches a real slide on empty ice.
{
  const p = predictLanding(0.05, speedForDistance(900), 1);
  const s = new Stone('gold', SHEET.hackX, SHEET.centreY);
  s.launch(0.05, speedForDistance(900), 1); slide(s);
  check('predictLanding within 5px of actual rest', Math.hypot(p.x - s.x, p.y - s.y) < 5, `pred=(${p.x.toFixed(1)},${p.y.toFixed(1)}) actual=(${s.x.toFixed(1)},${s.y.toFixed(1)})`);
}

// 8. AI: with gold sitting shot and one red stone left, it calls a takeout.
{
  const stones = [];
  const g = new Stone('gold', SHEET.teeX, SHEET.centreY); stones.push(g);
  const shot = chooseShot(stones, 1, 'red', { difficulty: 'league', goldLeft: 0 });
  check('AI calls takeout on last stone vs shot stone', shot.kind === 'takeout', `kind=${shot.kind}`);
}

// 9. AI: its early guard survives the hog line in simulation.
{
  const sim = simulateThrow([], Math.atan2(-95, 900 - 150), speedForDistance(Math.hypot(900 - 150, -95)), 1);
  const thrown = sim.thrown;
  check('AI guard at 900 is not hogged', thrown.removed === false && thrown.x > SHEET.farHogX, `x=${thrown.x.toFixed(0)} removed=${thrown.removed}`);
}

// 10. AI: simulation picks the takeout when it wins the end.
{
  const stones = [];
  stones.push(new Stone('gold', SHEET.teeX, SHEET.centreY));
  stones.push(new Stone('gold', SHEET.teeX + 40, SHEET.centreY + 30));
  const shot = chooseShot(stones, 3, 'red', { difficulty: 'championship', goldLeft: 2 });
  const rel = shotToRelease(shot, 'championship');
  const sim = simulateThrow(stones, rel.angle, rel.speed, rel.curl);
  check('AI shot leaves red scoring or closer', !sim.score || sim.score.team === 'red' || distanceToButton(sim.stones.filter((s) => s.team === 'red' && !s.removed)[0] || { x: 1e9, y: 0 }) < 60, `kind=${shot.kind} score=${JSON.stringify(sim.score)}`);
}

// ---- opt2: verify the AI's late-game claims in simulation ----

// 11. AI protects a lead late: red sits shot, ahead, 3 stones left in the end
// -> it guards its own shot stone instead of drawing for more.
// Gold lies 15 px short of the button, right in front of red's shot stone,
// so a takeout would drive gold into red's own stone and a draw would
// collide with it — the guard is the safe play that keeps the point.
{
  const stones = [];
  stones.push(new Stone('red', SHEET.teeX, SHEET.centreY));
  stones.push(new Stone('gold', SHEET.teeX - 15, SHEET.centreY));
  let guardKinds = 0;
  for (let i = 0; i < 5; i++) {
    const shot = chooseShot(stones, 2, 'red', { difficulty: 'championship', goldLeft: 1 });
    if (shot.kind === 'guard') guardKinds++;
  }
  check('AI guards to protect a late lead (5/5)', guardKinds === 5, `guard ${guardKinds}/5`);
}

// 12. AI steals with its last stone: gold on the button, red to throw last,
// the called shot really removes gold from the button in simulation.
{
  const stones = [];
  stones.push(new Stone('gold', SHEET.teeX, SHEET.centreY));
  const shot = chooseShot(stones, 1, 'red', { difficulty: 'championship', goldLeft: 0 });
  const rel = shotToRelease(shot, 'championship');
  const sim = simulateThrow(stones, rel.angle, rel.speed, rel.curl);
  const goldStillShot = sim.stones.some((s) => s.team === 'gold' && !s.removed && distanceToButton(s) < 30);
  check('AI last-stone steal clears gold from the button', shot.kind === 'takeout' && !goldStillShot, `kind=${shot.kind} goldStillShot=${goldStillShot} score=${JSON.stringify(sim.score)}`);
}

// ---- opt2: headless Game tests (DOM stub) ----
function makeHarness() {
  const listeners = {};
  const winListeners = {};
  const ctxStub = new Proxy({}, {
    get: (t, k) => {
      if (k === 'measureText') return () => ({ width: 50 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop: () => {} });
      if (k === 'createPattern') return () => ({});
      if (k === 'getLineDash') return () => [];
      if (k === 'canvas') return {};
      return () => {};
    },
    set: () => true,
  });
  const canvasStub = {
    width: 1280, height: 720,
    getContext: () => ctxStub,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
    addEventListener: (ev, fn) => { (listeners[ev] ??= []).push(fn); },
  };
  globalThis.window = {
    addEventListener: (ev, fn) => { (winListeners[ev] ??= []).push(fn); },
    AudioContext: undefined,
  };
  globalThis.document = {
    getElementById: () => ({ textContent: '' }),
    createElement: () => ({ width: 0, height: 0, getContext: () => ctxStub }),
  };
  return { listeners, winListeners, canvasStub };
}
const { Game } = await import(`${R}/game.js`);

function driveUntil(game, cond, maxIters = 200000) {
  let now = performance.now();
  let guard = 0;
  while (!cond(game) && guard < maxIters) { guard++; now += 16; game.update(now); game.render(); }
  return guard < maxIters;
}

// 13. End intro: startMatch opens with the animated END 1 card, then reaches aim.
{
  makeHarness();
  const { Game: G } = await import(`${R}/game.js`);
  const game = new G(makeHarness().canvasStub);
  game.startMatch();
  check('match opens on endIntro', game.phase === 'endIntro', `phase=${game.phase}`);
  const ok = driveUntil(game, (g) => g.phase === 'aim', 200);
  check('endIntro advances to aim', ok && game.phase === 'aim', `phase=${game.phase}`);
}

// 14. Pause freezes the game: power does not charge while paused.
{
  const h = makeHarness();
  const game = new Game(h.canvasStub);
  game.startMatch();
  driveUntil(game, (g) => g.phase === 'aim', 200);
  game.charging = true;
  game.power = 0.2;
  game.togglePause();
  check('togglePause sets paused', game.paused === true);
  let now = performance.now();
  for (let i = 0; i < 30; i++) { now += 16; game.update(now); }
  check('power frozen while paused', Math.abs(game.power - 0.2) < 1e-9, `power=${game.power}`);
  game.togglePause();
  check('togglePause resumes', game.paused === false);
}

// 15. Practice mode: free throws, no rival, throws stay available, stats track.
{
  const h = makeHarness();
  const game = new Game(h.canvasStub);
  game.startPractice();
  check('practice starts in aim, turn gold', game.phase === 'aim' && game.turn === 'gold' && game.mode === 'practice');
  game.aimAngle = 0; game.power = 0.55; game.playerThrow();
  const settled = driveUntil(game, (g) => g.phase === 'aim' && g.stones.length >= 1, 200000);
  check('practice throw settles back to aim', settled, `phase=${game.phase}`);
  check('practice keeps throwing (99 left)', game.throwsLeft.gold === 99, `left=${game.throwsLeft.gold}`);
  check('practice stats count the throw', game.stats.throws === 1, JSON.stringify(game.stats));
  check('practice draw stays in the house', game.stats.inHouse === 1, JSON.stringify(game.stats));
  check('practice best shot recorded', game.stats.best !== null && game.stats.best < 130, `best=${game.stats.best}`);
}

// 16. Hard collision sprays particles and shakes the camera.
{
  const h = makeHarness();
  const game = new Game(h.canvasStub);
  game.startMatch();
  driveUntil(game, (g) => g.phase === 'aim', 200);
  // Park a red stone mid-sheet, then drive gold into it at takeout weight.
  const parked = new Stone('red', 700, 360);
  game.stones.push(parked);
  game.throwsLeft.gold = 8;
  game.turn = 'gold';
  game.throwStone('gold', 0, speedForDistance(550) * 1.45, 0);
  let maxParticles = 0, maxShake = 0;
  let now = performance.now();
  for (let i = 0; i < 20000; i++) {
    now += 16; game.update(now); game.render();
    maxParticles = Math.max(maxParticles, game.particles.length);
    maxShake = Math.max(maxShake, game.shake);
    if (game.phase === 'aim') break;
  }
  check('hard hit sprays particles', maxParticles > 0, `maxParticles=${maxParticles}`);
  check('hard hit shakes the camera', maxShake > 0, `maxShake=${maxShake.toFixed(2)}`);
}

// 17. Touch input: pointer events drive aim/charge/throw (no mouse events needed).
{
  const h = makeHarness();
  const game = new Game(h.canvasStub);
  check('game listens for pointer events, not mouse events', (h.listeners.pointerdown || []).length > 0 && (h.listeners.mousedown || []).length === 0, `events=${Object.keys(h.listeners).join(',')}`);
  game.startMatch();
  driveUntil(game, (g) => g.phase === 'aim' && g.turn === 'gold', 200000);
  const pd = h.listeners.pointerdown[0];
  const pm = h.listeners.pointermove[0];
  pm({ clientX: 900, clientY: 435 });
  game.update(performance.now() + 16);
  check('pointermove aims the guide', Math.abs(game.aimAngle - 0.10) < 0.05, `aimAngle=${game.aimAngle.toFixed(3)}`);
  pd({ clientX: 900, clientY: 435 });
  check('pointerdown starts charging', game.charging === true);
  const pu = h.winListeners.pointerup[0];
  game.power = 0.55;
  pu({ clientX: 900, clientY: 435 });
  check('pointerup releases the throw', game.phase === 'sliding' && game.stones[game.stones.length - 1].team === 'gold', `phase=${game.phase} stones=${game.stones.length}`);
}

// 18. Full headless match: play 6 ends, reach matchEnd.
{
  const h = makeHarness();
  const game = new Game(h.canvasStub);
  game.startMatch();
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn) => { fn(); return 0; };
  let now = performance.now();
  let guard = 0;
  while (game.phase !== 'matchEnd' && guard < 200000) {
    guard++;
    now += 16;
    if (game.phase === 'aim' && game.turn === 'gold') {
      game.aimAngle = (Math.random() * 2 - 1) * 0.02;
      game.power = 0.55 + (Math.random() * 2 - 1) * 0.05;
      game.playerThrow();
    }
    game.update(now);
    game.render();
  }
  globalThis.setTimeout = realSetTimeout;
  check('headless match reaches matchEnd', game.phase === 'matchEnd', `phase=${game.phase} end=${game.end}`);
  check('headless match played 6 ends', game.end === 6, `end=${game.end}`);
  check('scores are sane', game.scores.gold + game.scores.red <= 48 && game.scores.gold >= 0, JSON.stringify(game.scores));
  check('match stats tracked', game.stats.throws > 0 && game.stats.best !== null, JSON.stringify(game.stats));
  console.log(`  final score: YOU ${game.scores.gold} : ${game.scores.red} RIVALS`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
