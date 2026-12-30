// render.js — everything the player sees: ice, sheet markings, stones,
// brush trails, aim guide, scoreboard and overlays. All drawing is canvas 2D.

import { SHEET, STONE_R, distanceToButton, distanceText } from './physics.js';

export const VIEW = { w: 1280, h: 720 };

/** Title-screen practice button — game.js hit-tests this same rect. */
export const PRACTICE_BTN = { x: 440, y: 602, w: 400, h: 42 };

// Pre-computed ice pebble speckle so the sheet reads as pebbled ice, not flat paint.
function makePebblePattern(ctx) {
  const tile = document.createElement('canvas');
  tile.width = 140; tile.height = 140;
  const t = tile.getContext('2d');
  t.clearRect(0, 0, 140, 140);
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 140, y = Math.random() * 140, r = 0.6 + Math.random() * 1.4;
    t.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.20)' : 'rgba(160,200,230,0.16)';
    t.beginPath(); t.arc(x, y, r, 0, Math.PI * 2); t.fill();
  }
  return ctx.createPattern(tile, 'repeat');
}

let pebble = null;

export function drawIce(ctx) {
  if (!pebble) pebble = makePebblePattern(ctx);
  // Arena around the sheet.
  const arena = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  arena.addColorStop(0, '#0e2233'); arena.addColorStop(1, '#0a1826');
  ctx.fillStyle = arena; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Sheet base: pale blue-white ice with a soft centre sheen.
  const ice = ctx.createLinearGradient(0, SHEET.top, 0, SHEET.bottom);
  ice.addColorStop(0, '#dceefb'); ice.addColorStop(0.5, '#f2f9ff'); ice.addColorStop(1, '#d3e7f7');
  ctx.fillStyle = ice;
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 14);
  ctx.fill();
  ctx.save();
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 14);
  ctx.clip();
  ctx.fillStyle = pebble; ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  // Centre sheen.
  const sheen = ctx.createLinearGradient(SHEET.left, 0, SHEET.right, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen; ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  // Diagonal glare streaks, like arena lights on fresh ice.
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.beginPath();
  ctx.moveTo(420, SHEET.top); ctx.lineTo(520, SHEET.top);
  ctx.lineTo(360, SHEET.bottom); ctx.lineTo(260, SHEET.bottom);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.moveTo(760, SHEET.top); ctx.lineTo(800, SHEET.top);
  ctx.lineTo(640, SHEET.bottom); ctx.lineTo(600, SHEET.bottom);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // Boards.
  ctx.strokeStyle = '#274b6d'; ctx.lineWidth = 5;
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 14);
  ctx.stroke();
}

function drawLine(ctx, x, color, width = 6) {
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x, SHEET.top + 4); ctx.lineTo(x, SHEET.bottom - 4); ctx.stroke();
}

export function drawSheetMarkings(ctx) {
  // Hog lines (red), tee line (red), back line, centre line.
  drawLine(ctx, SHEET.nearHogX, '#d8443c', 7);
  drawLine(ctx, SHEET.farHogX, '#d8443c', 7);
  drawLine(ctx, SHEET.teeX, '#d8443c', 5);
  drawLine(ctx, SHEET.backX, '#d8443c', 5);
  ctx.strokeStyle = 'rgba(216,68,60,0.55)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(SHEET.left, SHEET.centreY); ctx.lineTo(SHEET.right, SHEET.centreY); ctx.stroke();
  // Hack: two footholds at the delivery end.
  ctx.fillStyle = '#1c3a55';
  ctx.beginPath(); ctx.ellipse(SHEET.hackX, SHEET.centreY - 26, 9, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(SHEET.hackX, SHEET.centreY + 26, 9, 15, 0, 0, Math.PI * 2); ctx.fill();
  // House rings: 12ft blue, 8ft white, 4ft red, button white.
  const { teeX, centreY, houseR } = SHEET;
  ring(ctx, teeX, centreY, houseR.outer, '#2b6cb0');
  ring(ctx, teeX, centreY, houseR.middle, '#ffffff');
  ring(ctx, teeX, centreY, houseR.inner, '#d8443c');
  ring(ctx, teeX, centreY, houseR.button, '#ffffff');
  // Labels for the lines, small and out of the way.
  ctx.fillStyle = 'rgba(28,58,85,0.75)';
  ctx.font = '600 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('HOG', SHEET.farHogX, SHEET.top + 22);
  ctx.fillText('HOG', SHEET.nearHogX, SHEET.top + 22);
  ctx.fillText('TEE', SHEET.teeX, SHEET.top + 22);
  ctx.fillText('BACK', SHEET.backX, SHEET.top + 22);
}

function ring(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(28,58,85,0.25)'; ctx.lineWidth = 1.5; ctx.stroke();
}

export function drawBrushTrails(ctx, stones) {
  for (const s of stones) {
    if (s.trail.length < 2) continue;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let i = 1; i < s.trail.length; i++) {
      const p = s.trail[i - 1], q = s.trail[i];
      const age = 1 - i / s.trail.length;
      ctx.strokeStyle = `rgba(190,225,255,${0.10 + 0.30 * age})`;
      ctx.lineWidth = 26 * (0.5 + 0.5 * age);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
    ctx.restore();
  }
}

const STONE_COLORS = {
  gold: { base: '#f2b705', dark: '#a67c00', handle: '#c98f00', rim: '#7a5c00' },
  red: { base: '#e0312d', dark: '#8f1d1a', handle: '#b02020', rim: '#6e1414' },
};

export function drawStone(ctx, stone, highlight = false) {
  if (stone.removed) return;
  const c = STONE_COLORS[stone.team];
  // Soft shadow, offset down-right, plus a faint reflection on the ice.
  ctx.fillStyle = 'rgba(20,40,60,0.30)';
  ctx.beginPath(); ctx.ellipse(stone.x + 4, stone.y + 5, STONE_R, STONE_R * 0.92, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(20,40,60,0.14)';
  ctx.beginPath(); ctx.ellipse(stone.x + 7, stone.y + 8, STONE_R * 0.9, STONE_R * 0.7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = stone.team === 'gold' ? 'rgba(242,183,5,0.13)' : 'rgba(224,49,45,0.13)';
  ctx.beginPath(); ctx.ellipse(stone.x + 2, stone.y + STONE_R + 7, STONE_R * 0.85, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  // Granite body.
  const g = ctx.createRadialGradient(stone.x - 5, stone.y - 6, 2, stone.x, stone.y, STONE_R + 1);
  g.addColorStop(0, '#f4f6f8'); g.addColorStop(0.55, c.base); g.addColorStop(1, c.dark);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = c.rim; ctx.lineWidth = 1.6; ctx.stroke();
  // Speckles on the granite.
  ctx.fillStyle = 'rgba(60,60,70,0.25)';
  for (let i = 0; i < 5; i++) {
    const a = stone.spin + i * 1.7, r = 4 + (i % 3) * 3;
    ctx.beginPath(); ctx.arc(stone.x + Math.cos(a) * r, stone.y + Math.sin(a) * r, 1.1, 0, Math.PI * 2); ctx.fill();
  }
  // Handle, pointing back along the slide (or up when at rest).
  const ha = stone.moving ? Math.atan2(stone.vy, stone.vx) + Math.PI : -Math.PI / 2;
  ctx.save();
  ctx.translate(stone.x, stone.y); ctx.rotate(ha);
  ctx.fillStyle = c.handle;
  roundRect(ctx, -STONE_R - 2, -4.5, 13, 9, 4.5); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
  // Shot-stone marker: a gold ring on the stone closest to the button.
  if (highlight) {
    ctx.strokeStyle = '#ffd94a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(stone.x, stone.y, STONE_R + 5, 0, Math.PI * 2); ctx.stroke();
  }
}

/** Dotted aim line from the hack with a curl preview curve and a landing marker. */
export function drawAimGuide(ctx, fromX, fromY, angle, curl, power, landing) {
  const len = 120 + power * 260;
  ctx.save();
  ctx.setLineDash([9, 8]);
  ctx.strokeStyle = 'rgba(20,60,100,0.85)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(fromX, fromY);
  const steps = 26;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = fromX + Math.cos(angle) * len * t;
    const y = fromY + Math.sin(angle) * len * t + curl * 46 * t * t * (0.4 + power);
    ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  // Arrowhead at the end of the guide.
  const ex = fromX + Math.cos(angle) * len;
  const ey = fromY + Math.sin(angle) * len + curl * 46 * (0.4 + power);
  ctx.fillStyle = 'rgba(20,60,100,0.85)';
  ctx.save(); ctx.translate(ex, ey); ctx.rotate(angle + (curl >= 0 ? 0.35 : -0.35) * 0.6);
  ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -6); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  // Predicted landing spot: where this release would stop on empty ice.
  if (landing && !landing.hogged) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(20,60,100,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(landing.x, landing.y, STONE_R + 3, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(20,60,100,0.7)';
    ctx.beginPath(); ctx.arc(landing.x, landing.y, 3, 0, Math.PI * 2); ctx.fill();
    // How far the landing ring sits from the button, in real ice units.
    const d = distanceToButton({ x: landing.x, y: landing.y });
    const label = d <= SHEET.houseR.outer + STONE_R ? `≈ ${distanceText(d)} FROM THE BUTTON` : `LANDS ${distanceText(d)} FROM THE BUTTON`;
    ctx.font = '700 12px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 16;
    const lx = Math.max(8, Math.min(VIEW.w - w - 8, landing.x - w / 2));
    const ly = Math.max(SHEET.top + 6, landing.y - STONE_R - 30);
    ctx.fillStyle = 'rgba(10,24,38,0.85)';
    roundRect(ctx, lx, ly, w, 20, 10); ctx.fill();
    ctx.fillStyle = '#ffd94a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, lx + w / 2, ly + 11);
    ctx.restore();
  }
}

/** Small "SHOT · 0.4 m" tag floating over the stone closest to the button. */
export function drawShotLabel(ctx, stone, text) {
  ctx.save();
  ctx.font = '700 12px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 16;
  const x = Math.max(8, Math.min(VIEW.w - w - 8, stone.x - w / 2));
  const y = stone.y - STONE_R - 26;
  ctx.fillStyle = 'rgba(10,24,38,0.88)';
  roundRect(ctx, x, y, w, 20, 10); ctx.fill();
  ctx.strokeStyle = '#ffd94a'; ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, 20, 10); ctx.stroke();
  ctx.fillStyle = '#ffd94a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + 11);
  ctx.restore();
}

/** Fading motion trails behind stones that are sliding. */
export function drawStonePaths(ctx, stones) {
  for (const s of stones) {
    if (!s.path || s.path.length < 2) continue;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const color = s.team === 'gold' ? '242,183,5' : '224,49,45';
    for (let i = 1; i < s.path.length; i++) {
      const age = i / s.path.length;
      ctx.strokeStyle = `rgba(${color},${0.05 + 0.20 * age})`;
      ctx.lineWidth = 3 + 4 * age;
      ctx.beginPath(); ctx.moveTo(s.path[i - 1].x, s.path[i - 1].y); ctx.lineTo(s.path[i].x, s.path[i].y); ctx.stroke();
    }
    ctx.restore();
  }
}

/** Ice-chip spray from hard collisions. */
export function drawParticles(ctx, particles) {
  if (!particles || particles.length === 0) return;
  ctx.save();
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** The broom head sweeping in front of a sliding stone. */
export function drawBroom(ctx, stone) {
  if (!stone.moving) return;
  const a = Math.atan2(stone.vy, stone.vx);
  const bx = stone.x + Math.cos(a) * (STONE_R + 26);
  const by = stone.y + Math.sin(a) * (STONE_R + 26);
  ctx.save();
  ctx.translate(bx, by); ctx.rotate(a + Math.PI / 2 + Math.sin(Date.now() / 45) * 0.35);
  // Handle.
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -46); ctx.lineTo(0, 8); ctx.stroke();
  // Head.
  ctx.fillStyle = '#3d6fb4';
  roundRect(ctx, -17, 4, 34, 13, 5); ctx.fill();
  ctx.fillStyle = '#e8b64c';
  roundRect(ctx, -17, 4, 34, 4, 2); ctx.fill();
  ctx.restore();
}

// ---- HUD: scoreboard, power meter, messages ----

export function drawScoreboard(ctx, match) {
  const { end, scores, hammer, stonesLeft, turn, phase, mode, difficultyLabel, muted } = match;
  ctx.save();
  // Top bar.
  ctx.fillStyle = 'rgba(10,24,38,0.92)';
  roundRect(ctx, 0, 0, VIEW.w, 92, 0); ctx.fill();
  ctx.fillStyle = '#16324a'; ctx.fillRect(0, 92, VIEW.w, 3);
  ctx.textBaseline = 'middle';
  // Title.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd94a'; ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText('STONE & BROOM', 24, 34);
  ctx.fillStyle = '#9fc3e0'; ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(mode === 'practice'
    ? `PRACTICE  •  FREE THROWS  •  R CLEARS THE SHEET  •  ${muted ? 'MUTED (M)' : 'SOUND ON (M)'}`
    : `CURLING  •  6 ENDS  •  ${difficultyLabel || ''}  •  ${muted ? 'MUTED (M)' : 'SOUND ON (M)'}`, 24, 64);
  // End indicator.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff'; ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText(mode === 'practice' ? 'MODE' : 'END', 560, 26);
  ctx.fillStyle = '#ffd94a'; ctx.font = '800 34px system-ui, sans-serif';
  ctx.fillText(mode === 'practice' ? '∞' : String(end), 560, 60);
  ctx.fillStyle = '#9fc3e0'; ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(mode === 'practice' ? 'free throws' : 'of 6', 560, 84);
  // Score boxes.
  scoreBox(ctx, 640, 14, 'YOU  •  GOLD', scores.gold, hammer === 'gold', '#f2b705');
  scoreBox(ctx, 880, 14, 'RIVALS  •  RED', scores.red, hammer === 'red', '#e0312d');
  // Stones remaining + turn.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff'; ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(mode === 'practice' ? 'Practice — no rival, no score'
    : `${stonesLeft.gold} gold  •  ${stonesLeft.red} red stones left`, 1256, 30);
  ctx.fillStyle = '#9fc3e0'; ctx.font = '600 13px system-ui, sans-serif';
  const turnText = phase === 'endSummary' ? 'End over — tallying the stones…'
    : phase === 'matchEnd' ? 'Match over'
    : phase === 'endIntro' ? 'Next end coming up…'
    : turn === 'gold' ? 'Your throw — aim, set weight, release' : 'Rivals are throwing…';
  ctx.fillText(turnText, 1256, 56);
  ctx.fillText('Mouse aim  •  Hold click  •  S sweep', 1256, 78);
  ctx.restore();
}

function scoreBox(ctx, x, y, label, score, hasHammer, accent) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  roundRect(ctx, x, y, 220, 64, 10); ctx.fill();
  ctx.strokeStyle = hasHammer ? accent : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = hasHammer ? 3 : 1.5;
  roundRect(ctx, x, y, 220, 64, 10); ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff'; ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(label, x + 14, y + 16);
  if (hasHammer) {
    ctx.fillStyle = accent; ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillText('HAMMER', x + 150, y + 16);
  }
  ctx.fillStyle = '#ffffff'; ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(String(score), x + 14, y + 46);
  ctx.restore();
}

/** Bottom power meter with draw / takeout weight zones. */
export function drawPowerMeter(ctx, power, charging, curl) {
  const x = 340, y = 668, w = 600, h = 22;
  ctx.save();
  ctx.fillStyle = 'rgba(10,24,38,0.85)';
  roundRect(ctx, x - 90, y - 12, w + 180, h + 26, 10); ctx.fill();
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff'; ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('WEIGHT', x - 12, y + h / 2);
  // Zones: draw (green), normal (amber), takeout (red).
  zone(ctx, x, y, w, h, 0, 0.55, '#2e9e5b');
  zone(ctx, x, y, w, h, 0.55, 0.68, '#d9a521');
  zone(ctx, x, y, w, h, 0.68, 1, '#c0392b');
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 5); ctx.stroke();
  // Fill.
  const fill = ctx.createLinearGradient(x, 0, x + w, 0);
  fill.addColorStop(0, '#7fd6a4'); fill.addColorStop(0.6, '#ffd94a'); fill.addColorStop(1, '#ff7a5c');
  ctx.fillStyle = fill;
  if (power > 0.005) { roundRect(ctx, x + 2, y + 2, (w - 4) * power, h - 4, 4); ctx.fill(); }
  // Marker + labels.
  ctx.fillStyle = '#ffffff'; ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('DRAW', x + w * 0.27, y + h + 13);
  ctx.fillText('NORMAL', x + w * 0.61, y + h + 13);
  ctx.fillText('TAKEOUT', x + w * 0.84, y + h + 13);
  ctx.textAlign = 'left';
  ctx.fillStyle = charging ? '#ffd94a' : '#9fc3e0';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(charging ? 'HOLD… RELEASE TO THROW' : 'Hold click to charge weight', x + w + 16, y + h / 2);
  // Curl indicator.
  ctx.fillStyle = '#ffffff'; ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(`CURL: ${curl === 0 ? '— straight' : curl > 0 ? '↷ out-turn' : '↶ in-turn'}  (Q / E)`, x - 90, y + h + 14);
  ctx.restore();
}

function zone(ctx, x, y, w, h, a, b, color) {
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.35;
  ctx.fillRect(x + w * a, y, w * (b - a), h);
  ctx.globalAlpha = 1;
}

export function drawMessage(ctx, text, sub = '') {
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = Math.max(360, ctx.measureText(text).width + 90);
  ctx.fillStyle = 'rgba(10,24,38,0.88)';
  roundRect(ctx, (VIEW.w - w) / 2, 108, w, sub ? 66 : 48, 12); ctx.fill();
  ctx.strokeStyle = '#ffd94a'; ctx.lineWidth = 2;
  roundRect(ctx, (VIEW.w - w) / 2, 108, w, sub ? 66 : 48, 12); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText(text, VIEW.w / 2, sub ? 130 : 132);
  if (sub) {
    ctx.fillStyle = '#ffd94a'; ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText(sub, VIEW.w / 2, 156);
  }
  ctx.restore();
}

export function drawTitleScreen(ctx, difficulty = 'league') {
  ctx.save();
  ctx.fillStyle = 'rgba(6,16,28,0.72)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Two stones flanking the title, like a face-off at the hack.
  drawStone(ctx, { team: 'gold', x: 168, y: 208, spin: 0.6, removed: false, moving: false, resting: true });
  drawStone(ctx, { team: 'red', x: 1112, y: 208, spin: 2.1, removed: false, moving: false, resting: true });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94a'; ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillText('STONE & BROOM', VIEW.w / 2, 210);
  ctx.fillStyle = '#ffffff'; ctx.font = '600 26px system-ui, sans-serif';
  ctx.fillText('A curling game of draws, guards and takeouts', VIEW.w / 2, 258);
  ctx.fillStyle = '#9fc3e0'; ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('Six ends. Eight stones a side. Last stone wins the end.', VIEW.w / 2, 292);
  // How to play card.
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  roundRect(ctx, 330, 330, 620, 150, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.5;
  roundRect(ctx, 330, 330, 620, 150, 14); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = '700 18px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const lines = [
    'Move the mouse to aim the dotted guide.',
    'Hold the mouse button to charge weight — release to throw.',
    'Q / E picks the curl. While the stone slides, hold S (or the mouse)',
    'to sweep: the brush trail makes the ice faster and bends the line.',
    'Arrow keys aim and set weight; Space throws. M mutes the sound.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 360, 362 + i * 24));
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fc3e0'; ctx.font = '600 16px system-ui, sans-serif';
  const diffLine = 'RIVAL SKIP —  1  Club (friendly)    2  League    3  Championship (sharp)';
  ctx.fillText(diffLine, VIEW.w / 2, 512);
  ctx.fillStyle = '#ffd94a'; ctx.font = '800 18px system-ui, sans-serif';
  const diffName = difficulty === 'club' ? 'CLUB' : difficulty === 'championship' ? 'CHAMPIONSHIP' : 'LEAGUE';
  ctx.fillText(`Playing: ${diffName}`, VIEW.w / 2, 540);
  ctx.fillStyle = '#ffd94a'; ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('CLICK TO PLAY  —  you throw gold, rivals throw red', VIEW.w / 2, 572);
  // Practice button: free throws, no rival — hit-tested in game.js.
  ctx.fillStyle = 'rgba(255,217,74,0.10)';
  roundRect(ctx, PRACTICE_BTN.x, PRACTICE_BTN.y, PRACTICE_BTN.w, PRACTICE_BTN.h, 12); ctx.fill();
  ctx.strokeStyle = '#ffd94a'; ctx.lineWidth = 2;
  roundRect(ctx, PRACTICE_BTN.x, PRACTICE_BTN.y, PRACTICE_BTN.w, PRACTICE_BTN.h, 12); ctx.stroke();
  ctx.fillStyle = '#ffd94a'; ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText('PRACTICE — FREE THROWS, NO RIVAL', VIEW.w / 2, PRACTICE_BTN.y + 22);
  ctx.restore();
}

export function drawEndScreen(ctx, match, winnerText) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,16,28,0.78)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94a'; ctx.font = '800 52px system-ui, sans-serif';
  ctx.fillText(winnerText, VIEW.w / 2, 170);
  ctx.fillStyle = '#ffffff'; ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText(`Final score — You ${match.scores.gold}  :  ${match.scores.red} Rivals`, VIEW.w / 2, 224);
  // End-by-end table.
  const x0 = 480, y0 = 270, cw = 70;
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillStyle = '#9fc3e0';
  ctx.fillText('END', x0, y0);
  for (let e = 0; e < 6; e++) ctx.fillText(String(e + 1), x0 + (e + 1) * cw, y0);
  ctx.fillStyle = '#f2b705'; ctx.fillText('YOU', x0, y0 + 40);
  ctx.fillStyle = '#e0312d'; ctx.fillText('RIVALS', x0, y0 + 76);
  ctx.fillStyle = '#ffffff';
  for (let e = 0; e < 6; e++) {
    ctx.fillText(String(match.endScores.gold[e] ?? '–'), x0 + (e + 1) * cw, y0 + 40);
    ctx.fillText(String(match.endScores.red[e] ?? '–'), x0 + (e + 1) * cw, y0 + 76);
  }
  // Match stats: what your throws actually did.
  if (match.stats) {
    ctx.fillStyle = '#9fc3e0'; ctx.font = '700 17px system-ui, sans-serif';
    const s = match.stats;
    const inHouse = s.throws > 0 ? ` · ${s.inHouse} stayed in the house` : '';
    ctx.fillText(`Your throws: ${s.throws}${inHouse} · Takeouts: ${s.takeouts}`, VIEW.w / 2, 396);
    if (s.best !== null && s.best !== undefined) {
      ctx.fillStyle = '#ffd94a';
      ctx.fillText(`Best shot: ${distanceText(s.best)} from the button`, VIEW.w / 2, 424);
    }
  }
  ctx.fillStyle = '#ffd94a'; ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText('Click to play again', VIEW.w / 2, 480);
  ctx.restore();
}

/** Big sliding "END N" card between ends (t goes 0 → 1). */
export function drawEndIntro(ctx, end, hammer, t) {
  ctx.save();
  const ease = 1 - (1 - t) * (1 - t);
  ctx.fillStyle = `rgba(6,16,28,${0.45 * Math.min(1, t * 3)})`;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.globalAlpha = Math.min(1, t * 3);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const x = VIEW.w / 2 - (1 - ease) * 160;
  ctx.fillStyle = '#ffd94a'; ctx.font = '800 84px system-ui, sans-serif';
  ctx.fillText(`END ${end}`, x, 330);
  ctx.fillStyle = '#ffffff'; ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText(hammer === 'gold' ? 'You hold the hammer — last stone is yours' : 'Rivals hold the hammer', x, 396);
  ctx.restore();
}

/** How-to-play card, toggled with H during a match. */
export function drawHelpOverlay(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,16,28,0.78)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  roundRect(ctx, 330, 170, 620, 330, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.5;
  roundRect(ctx, 330, 170, 620, 330, 14); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94a'; ctx.font = '800 26px system-ui, sans-serif';
  ctx.fillText('HOW TO PLAY', VIEW.w / 2, 210);
  ctx.fillStyle = '#ffffff'; ctx.font = '700 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const lines = [
    'Move the mouse (or drag a finger) to aim the dotted guide.',
    'Hold the mouse button / finger to charge weight — release to throw.',
    'The dashed ring shows where this release would stop, and how',
    'far from the button — green is draw weight, red is takeout.',
    'Q / E picks the curl. While the stone slides, hold S (or the',
    'mouse button) to sweep: the ice runs faster and straighter.',
    'Arrow keys aim and set weight; Space throws. M mutes. P pauses.',
    'R restarts the match. 1 / 2 / 3 on the title picks the rival skip.',
    'Closest stone to the button scores — one point per stone closer',
    'than the rival’s best. The scorer gives the hammer away.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 360, 248 + i * 24));
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94a'; ctx.font = '800 18px system-ui, sans-serif';
  ctx.fillText('Press H to close', VIEW.w / 2, 478);
  ctx.restore();
}

/** Pause veil. */
export function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,16,28,0.66)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd94a'; ctx.font = '800 56px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW.w / 2, 330);
  ctx.fillStyle = '#ffffff'; ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('Press P (or Esc) to resume  •  R restarts the match', VIEW.w / 2, 384);
  ctx.restore();
}

/** Small first-throw hint pill above the power meter. */
export function drawHint(ctx, text) {
  ctx.save();
  ctx.font = '600 14px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 32;
  const x = (VIEW.w - w) / 2, y = 626;
  ctx.fillStyle = 'rgba(10,24,38,0.85)';
  roundRect(ctx, x, y, w, 28, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,74,0.6)'; ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, 28, 14); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, VIEW.w / 2, y + 15);
  ctx.restore();
}

/** End-by-end strip shown with the end summary banner. */
export function drawEndStrip(ctx, endScores, end) {
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const x0 = 440, y0 = 206, cw = 64;
  // Dark pill behind the table so it reads on the pale ice.
  ctx.fillStyle = 'rgba(10,24,38,0.85)';
  roundRect(ctx, x0 - 78, y0 - 22, 7 * cw + 96, 92, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,74,0.6)'; ctx.lineWidth = 1.5;
  roundRect(ctx, x0 - 78, y0 - 22, 7 * cw + 96, 92, 12); ctx.stroke();
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillStyle = '#9fc3e0';
  ctx.fillText('END', x0, y0);
  for (let e = 0; e < 6; e++) ctx.fillText(String(e + 1), x0 + (e + 1) * cw, y0);
  ctx.fillStyle = '#f2b705'; ctx.fillText('YOU', x0, y0 + 28);
  ctx.fillStyle = '#e0312d'; ctx.fillText('RIVALS', x0, y0 + 54);
  ctx.fillStyle = '#ffffff';
  for (let e = 0; e < end; e++) {
    ctx.fillText(String(endScores.gold[e] ?? 0), x0 + (e + 1) * cw, y0 + 28);
    ctx.fillText(String(endScores.red[e] ?? 0), x0 + (e + 1) * cw, y0 + 54);
  }
  ctx.restore();
}

export function drawEndSummary(ctx, summary) {
  drawMessage(ctx, summary.title, summary.sub);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
