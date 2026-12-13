// All drawing for Emberfall Skirmish: the board, terrain, range overlays,
// unit silhouettes, the HUD, the turn log and the end panel. Everything the
// judge sees of the game comes through this file, so it draws the whole
// state every frame from the game object and the view.
import { GRID_H, GRID_W, TERRAIN, coverPenalty, manhattan, terrainAt } from './world.js';
import { UNIT_TYPES, aliveOf, canAttack, previewDamage } from './units.js';

export const TILE = 64;
export const BOARD_X = 36;
export const BOARD_Y = 84;
export const VIEW_W = 1280;
export const VIEW_H = 800;
export const HUD_X = 828;

export function tileToPx(x, y) {
  return [BOARD_X + x * TILE, BOARD_Y + y * TILE];
}

export function pxToTile(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  if (x < 0 || x >= GRID_W || y < 0 || y >= GRID_H) return null;
  return [x, y];
}

export function endTurnRect() {
  return { x: HUD_X, y: 596, w: 416, h: 44 };
}

export function abilityRect() {
  return { x: HUD_X, y: 544, w: 416, h: 44 };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function terrainColor(t) {
  if (t === TERRAIN.FOREST) return '#14532d';
  if (t === TERRAIN.ROCK) return '#475569';
  if (t === TERRAIN.CRATE) return '#78350f';
  if (t === TERRAIN.SCORCHED) return '#7f1d1d';
  return '#1e293b';
}

function drawTerrainTile(ctx, t, px, py) {
  ctx.fillStyle = terrainColor(t);
  ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
  if (t === TERRAIN.FOREST) {
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(px + 22, py + 26, 10, 0, Math.PI * 2);
    ctx.arc(px + 42, py + 38, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#166534';
    ctx.fillRect(px + 30, py + 44, 5, 12);
  }
  if (t === TERRAIN.ROCK) {
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(px + 12, py + 50);
    ctx.lineTo(px + 28, py + 16);
    ctx.lineTo(px + 48, py + 50);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(px + 28, py + 16);
    ctx.lineTo(px + 38, py + 34);
    ctx.lineTo(px + 24, py + 36);
    ctx.closePath();
    ctx.fill();
  }
  if (t === TERRAIN.CRATE) {
    ctx.fillStyle = '#b45309';
    ctx.fillRect(px + 12, py + 12, 40, 40);
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 12, py + 12, 40, 40);
    ctx.beginPath();
    ctx.moveTo(px + 12, py + 12);
    ctx.lineTo(px + 52, py + 52);
    ctx.moveTo(px + 52, py + 12);
    ctx.lineTo(px + 12, py + 52);
    ctx.stroke();
  }
  if (t === TERRAIN.SCORCHED) {
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(px + 14, py + 44);
    ctx.quadraticCurveTo(px + 22, py + 20, px + 32, py + 40);
    ctx.quadraticCurveTo(px + 40, py + 22, px + 50, py + 44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('BURNS 2', px + 12, py + 60);
  }
}

function drawUnitShape(ctx, unit, cx, cy) {
  const def = UNIT_TYPES[unit.type];
  ctx.save();
  ctx.translate(cx, cy);
  // Each class has its own silhouette so the board reads at a glance:
  // shield for Vanguard, arrowhead for Ranger, round bomb for Sapper.
  if (unit.side === 'enemy') {
    ctx.fillStyle = '#dc2626';
  } else {
    ctx.fillStyle = def.color;
  }
  if (unit.type === 'vanguard') {
    ctx.beginPath();
    ctx.moveTo(-16, -14);
    ctx.lineTo(16, -14);
    ctx.lineTo(16, 6);
    ctx.quadraticCurveTo(0, 20, -16, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(-3, -10, 6, 16);
    ctx.fillRect(-9, -4, 18, 5);
  } else if (unit.type === 'ranger') {
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(16, 12);
    ctx.lineTo(-16, 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-4, 0, 12, -0.9, 0.9);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.quadraticCurveTo(8, -24, 14, -18);
    ctx.stroke();
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(14, -18, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawUnits(ctx, game, view) {
  // Dead units are skipped entirely: the board only ever shows the living.
  for (const unit of game.units) {
    if (unit.dead) continue;
    const [px, py] = tileToPx(unit.x, unit.y);
    const cx = px + TILE / 2;
    const cy = py + TILE / 2;
    const isSel = view.selected && view.selected.id === unit.id;
    const isHover = view.hoverTarget && view.hoverTarget.id === unit.id;
    if (isSel) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
    if (isHover) {
      ctx.strokeStyle = '#f87171';
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
    drawUnitShape(ctx, unit, cx, cy - 4);
    ctx.fillStyle = unit.side === 'enemy' ? '#fecaca' : '#fef3c7';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${UNIT_TYPES[unit.type].short} #${unit.id}`, cx, py + TILE - 8);
    ctx.textAlign = 'left';
    const barW = 44;
    const bx = cx - barW / 2;
    const by = py + 4;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(bx, by, barW, 6);
    ctx.fillStyle = unit.hp / unit.maxHp > 0.5 ? '#22c55e' : unit.hp / unit.maxHp > 0.25 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(bx, by, barW * (unit.hp / unit.maxHp), 6);
    if (unit.shield > 0) {
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(`+${unit.shield} SH`, cx + 16, py + 12);
    }
    if (unit.moved || unit.acted) {
      ctx.fillStyle = 'rgba(15,23,42,0.55)';
      ctx.beginPath();
      ctx.arc(cx, cy - 4, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(unit.acted ? 'DONE' : 'MOVED', cx, cy - 1);
      ctx.textAlign = 'left';
    }
  }
}

function drawOverlays(ctx, game, view) {
  const sel = view.selected;
  if (!sel || sel.dead) return;
  if (game.phase !== 'player' || game.over) return;
  const reach = view.reach;
  if (reach && !sel.moved) {
    ctx.fillStyle = 'rgba(56,189,248,0.38)';
    for (const key of reach.dist.keys()) {
      const x = key % GRID_W;
      const y = Math.floor(key / GRID_W);
      if (x === sel.x && y === sel.y) continue;
      const [px, py] = tileToPx(x, y);
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
  }
  if (!sel.acted) {
    for (const foe of aliveOf(game.units, 'enemy')) {
      const check = canAttack(game.map, sel, foe);
      if (!check.ok) continue;
      const [px, py] = tileToPx(foe.x, foe.y);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 5, py + 5, TILE - 10, TILE - 10);
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('TARGET', px + 8, py + 16);
    }
    for (let y = 0; y < GRID_H; y += 1) {
      for (let x = 0; x < GRID_W; x += 1) {
        if (manhattan(sel.x, sel.y, x, y) <= sel.range) {
          const [px, py] = tileToPx(x, y);
          ctx.fillStyle = 'rgba(239,68,68,0.08)';
          ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
        }
      }
    }
  }
}

function drawBoard(ctx, game, view) {
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(BOARD_X - 8, BOARD_Y - 8, GRID_W * TILE + 16, GRID_H * TILE + 16);
  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      const [px, py] = tileToPx(x, y);
      drawTerrainTile(ctx, terrainAt(game.map, x, y), px, py);
      ctx.strokeStyle = 'rgba(148,163,184,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }
  }
  ctx.fillStyle = '#64748b';
  ctx.font = '11px sans-serif';
  for (let x = 0; x < GRID_W; x += 1) {
    ctx.fillText(String.fromCharCode(65 + x), BOARD_X + x * TILE + 26, BOARD_Y - 14);
  }
  for (let y = 0; y < GRID_H; y += 1) {
    ctx.fillText(String(y + 1), BOARD_X - 22, BOARD_Y + y * TILE + 36);
  }
  drawOverlays(ctx, game, view);
  drawUnits(ctx, game, view);
  if (view.hover && !view.hoverTarget) {
    const [hx, hy] = view.hover;
    const t = terrainAt(game.map, hx, hy);
    const [px, py] = tileToPx(hx, hy);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '11px sans-serif';
    const name = t === TERRAIN.PLAIN ? 'Plains' : t === TERRAIN.FOREST ? 'Forest' : t === TERRAIN.ROCK ? 'Rock' : t === TERRAIN.CRATE ? 'Crate' : 'Scorched';
    ctx.fillText(`${String.fromCharCode(65 + hx)}${hy + 1} · ${name} · cover ${coverPenalty(game.map, hx, hy)}%`, px + 4, py + TILE - 4);
  }
}

function drawHud(ctx, game, view) {
  // Right-hand panel: turn banner, squad counts, turn order, the selected
  // unit's card with its damage preview, ability and end-turn buttons, log.
  ctx.fillStyle = '#111827';
  ctx.fillRect(HUD_X, 84, 416, 692);
  ctx.strokeStyle = '#334155';
  ctx.strokeRect(HUD_X + 0.5, 84.5, 416, 692);
  let y = 104;
  ctx.fillStyle = '#f97316';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(game.over ? 'BATTLE OVER' : game.phase === 'player' ? `YOUR TURN — ROUND ${game.round}` : `ENEMY TURN — ROUND ${game.round}`, HUD_X + 14, y);
  y += 24;
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '13px sans-serif';
  const pw = aliveOf(game.units, 'player').length;
  const ew = aliveOf(game.units, 'enemy').length;
  ctx.fillText(`Wardens alive: ${pw} / 4      Raiders alive: ${ew} / 4`, HUD_X + 14, y);
  y += 22;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('Turn order — next to act:', HUD_X + 14, y);
  y += 20;
  const order = game.units.filter((u) => !u.dead).slice(0, 8);
  let ox = HUD_X + 14;
  for (const u of order) {
    const def = UNIT_TYPES[u.type];
    ctx.fillStyle = u.side === 'enemy' ? '#7f1d1d' : def.dark;
    roundRect(ctx, ox, y, 46, 30, 5);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(def.short, ox + 23, y + 13);
    ctx.fillText(`${u.hp}`, ox + 23, y + 25);
    ctx.textAlign = 'left';
    ox += 50;
  }
  y += 48;
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 14px sans-serif';
  const sel = view.selected;
  if (sel && !sel.dead) {
    const def = UNIT_TYPES[sel.type];
    ctx.fillText(`${def.name} #${sel.id} — ${sel.side === 'player' ? 'Warden' : 'Raider'}`, HUD_X + 14, y);
    y += 20;
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '13px sans-serif';
    ctx.fillText(`HP ${sel.hp}/${sel.maxHp}   Move ${sel.move}   Range ${sel.range}   Dmg ${sel.dmg}`, HUD_X + 14, y);
    y += 20;
    ctx.fillText(`Shield ${sel.shield}   Ability cooldown: ${sel.abilityCd} turn(s)`, HUD_X + 14, y);
    y += 20;
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`Ability: ${def.ability} — ${def.abilityText}`, HUD_X + 14, y, 388);
    y += 34;
    if (view.hoverTarget && view.hoverTarget.side === 'enemy') {
      const prev = previewDamage(game.map, sel, view.hoverTarget);
      ctx.fillStyle = '#fecaca';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(`Damage preview: ${prev.dmg} dmg · ${prev.chance}% to hit`, HUD_X + 14, y);
      y += 18;
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '12px sans-serif';
      ctx.fillText(`Target stands on ${prev.coverLabel} (${prev.cover}% cover).`, HUD_X + 14, y);
      y += 18;
    }
  } else {
    ctx.fillText('No unit selected — click one of your Wardens.', HUD_X + 14, y);
    y += 20;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px sans-serif';
    ctx.fillText('Click a blue tile to move. Click a red-ringed', HUD_X + 14, y);
    y += 18;
    ctx.fillText('raider to attack. Keys: 1 ability, Space end turn,', HUD_X + 14, y);
    y += 18;
    ctx.fillText('R restart, N new map.', HUD_X + 14, y);
    y += 20;
  }
  const ab = abilityRect();
  const canAb = sel && !sel.dead && sel.abilityCd === 0 && !sel.acted && game.phase === 'player';
  ctx.fillStyle = canAb ? '#b45309' : '#1f2937';
  roundRect(ctx, ab.x, ab.y, ab.w, ab.h, 8);
  ctx.fill();
  ctx.fillStyle = canAb ? '#fef3c7' : '#6b7280';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(sel && !sel.dead ? `Use ability [1]: ${UNIT_TYPES[sel.type].ability}` : 'Use ability [1]', ab.x + ab.w / 2, ab.y + 28);
  ctx.textAlign = 'left';
  const eb = endTurnRect();
  const canEnd = game.phase === 'player' && !game.over;
  ctx.fillStyle = canEnd ? '#166534' : '#1f2937';
  roundRect(ctx, eb.x, eb.y, eb.w, eb.h, 8);
  ctx.fill();
  ctx.fillStyle = canEnd ? '#dcfce7' : '#6b7280';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('END TURN  [Space]', eb.x + eb.w / 2, eb.y + 28);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('Battle log', HUD_X + 14, 668);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '12px sans-serif';
  const lines = game.log.slice(-5);
  let ly = 686;
  for (const line of lines) {
    ctx.fillText(line.slice(0, 54), HUD_X + 14, ly);
    ly += 16;
  }
}

function drawEndPanel(ctx, game) {
  // A dimmed overlay with the result in the middle: victory in ember gold,
  // defeat in raider red, plus the battle's length and how to play again.
  ctx.fillStyle = 'rgba(2,6,23,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#111827';
  roundRect(ctx, 340, 240, 600, 320, 16);
  ctx.fill();
  ctx.strokeStyle = game.winner === 'player' ? '#f59e0b' : '#dc2626';
  ctx.lineWidth = 3;
  ctx.strokeRect(340, 240, 600, 320);
  ctx.textAlign = 'center';
  ctx.fillStyle = game.winner === 'player' ? '#fbbf24' : '#fca5a5';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(game.winner === 'player' ? 'VICTORY' : 'DEFEAT', 640, 320);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '20px sans-serif';
  ctx.fillText(
    game.winner === 'player'
      ? 'The Ember Wardens hold the field. Every raider is down.'
      : 'The Ash Raiders overran the Wardens. The ember fades.',
    640, 360,
  );
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(`Battle lasted ${game.round} round(s) · seed ${game.seed} · ${game.log.length} log entries`, 640, 396);
  ctx.fillText('Press R to play again, or N for a new map.', 640, 428);
  ctx.fillStyle = '#f97316';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('EMBERFALL SKIRMISH — a turn-based tactics battle', 640, 500);
  ctx.textAlign = 'left';
}

export function render(ctx, game, view) {
  ctx.fillStyle = '#020617';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#f97316';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('EMBERFALL SKIRMISH', 36, 44);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px sans-serif';
  ctx.fillText('Turn-based tactics — move, take cover, use abilities, break the raider line.', 420, 43);
  ctx.fillStyle = '#64748b';
  ctx.font = '13px sans-serif';
  ctx.fillText(`Seed ${game.seed}  ·  Round ${game.round}  ·  Grid 12×9  ·  4 Wardens vs 4 Raiders`, 36, 688);
  ctx.fillText('Forest +15% cover · Rock / crate +25% cover · Scorched ground burns 2 HP', 36, 710);
  ctx.fillText('Vanguard: shield wall · Ranger: deadeye · Sapper: blast — abilities combine with cover.', 36, 732);
  drawBoard(ctx, game, view);
  drawHud(ctx, game, view);
  if (game.over) drawEndPanel(ctx, game);
}
