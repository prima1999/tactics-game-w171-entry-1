// The enemy commander for Emberfall Skirmish. It plays a full turn for every
// raider: it takes the shot it has, uses an ability when the board calls
// for it, and otherwise marches to the nearest warden and digs into cover.
// The same brain drives the player side during autoplay, so scripted
// battles play by exactly the rules a human plays by.
import { aliveOf, canAttack, hitChance, unitAt, useAbility } from './units.js';
import { losClear, manhattan, neighborsOf, pathTo, reachableTiles, terrainAt, TERRAIN } from './world.js';

function bestTarget(map, units, attacker, foeSide) {
  // Score every foe the unit can hit: likely hits count double, wounded
  // foes are worth finishing, healthy ones less so.
  const foes = aliveOf(units, foeSide);
  let best = null;
  let bestScore = -1;
  for (const foe of foes) {
    const check = canAttack(map, attacker, foe);
    if (!check.ok) continue;
    const hc = hitChance(map, attacker, foe);
    const score = hc.chance * 2 + (foe.maxHp - foe.hp) * 6 - foe.hp;
    if (score > bestScore) {
      bestScore = score;
      best = foe;
    }
  }
  return best;
}

function neighboursHit(units, tx, ty, foeSide) {
  let count = 0;
  const centre = unitAt(units, tx, ty);
  if (centre && centre.side === foeSide && !centre.dead) count += 1;
  for (const [nx, ny] of neighborsOf(tx, ty)) {
    const u = unitAt(units, nx, ny);
    if (u && u.side === foeSide && !u.dead) count += 1;
  }
  return count;
}

// Walk toward the nearest foe and stop on the best tile: one inside attack
// range with cover beats a merely close one, and a close tile beats a far
// one. Cover is worth more than a single step of distance.
function advanceToward(game, unit, foeSide) {
  const foes = aliveOf(game.units, foeSide);
  if (foes.length === 0) return;
  const reach = reachableTiles(game.map, game.units, unit);
  let bestKey = null;
  let bestScore = -Infinity;
  for (const [key, dist] of reach.dist) {
    const x = key % 12;
    const y = Math.floor(key / 12);
    if (x === unit.x && y === unit.y) continue;
    let nearest = Infinity;
    let inRange = false;
    for (const foe of foes) {
      const d = manhattan(x, y, foe.x, foe.y);
      if (d < nearest) nearest = d;
      if (d <= unit.range && (unit.type === 'vanguard' || losClear(game.map, x, y, foe.x, foe.y))) inRange = true;
    }
    let cover = 0;
    if (terrainAt(game.map, x, y) === TERRAIN.FOREST) cover = 1;
    for (const [nx, ny] of neighborsOf(x, y)) {
      const t = terrainAt(game.map, nx, ny);
      if (t === TERRAIN.ROCK || t === TERRAIN.CRATE) cover = 2;
    }
    const score = (inRange ? 100 : 0) + cover * 8 - nearest * 10 - dist;
    if (score > bestScore) {
      bestScore = score;
      bestKey = key;
    }
  }
  if (bestKey === null) return;
  const tx = bestKey % 12;
  const ty = Math.floor(bestKey / 12);
  const path = pathTo(reach, tx, ty);
  if (path && path.length > 1) game.moveUnit(unit, tx, ty);
}

// One unit's turn, for either side: shoot if a target is in reach, move
// first if none is, and spend an ability only when it clearly helps.
export function playUnitTurn(game, unit, foeSide) {
  if (unit.dead) return;
  let target = bestTarget(game.map, game.units, unit, foeSide);
  if (!target && !unit.moved) advanceToward(game, unit, foeSide);
  target = bestTarget(game.map, game.units, unit, foeSide);
  if (!target) return;
  if (unit.type === 'ranger' && unit.abilityCd === 0 && !unit.acted) {
    const hc = hitChance(game.map, unit, target);
    if (hc.cover > 0) {
      game.logLine(`${unit.name} #${unit.id} takes a Deadeye aim.`);
      useAbility(unit);
    }
  }
  if (unit.type === 'sapper' && unit.abilityCd === 0 && !unit.acted) {
    if (neighboursHit(game.units, target.x, target.y, foeSide) >= 2) {
      game.logLine(`${unit.name} #${unit.id} loads a Blast charge.`);
      useAbility(unit);
    }
  }
  // A hurt Vanguard turtles instead of swinging: the shield is worth more
  // than one more axe blow when the unit might not survive the reply.
  if (unit.type === 'vanguard' && unit.abilityCd === 0 && !unit.acted && unit.hp <= 7) {
    game.logLine(`${unit.name} #${unit.id} raises a shield wall.`);
    useAbility(unit);
    return;
  }
  game.attackUnit(unit, target);
}

// The whole enemy phase, one raider after another.
export function playEnemyTurn(game) {
  for (const unit of aliveOf(game.units, 'enemy')) {
    if (game.over) break;
    playUnitTurn(game, unit, 'player');
  }
}

// A full turn for one side, used by autoplay and by the screenshot driver.
export function playSideTurn(game, side) {
  const foeSide = side === 'player' ? 'enemy' : 'player';
  for (const unit of aliveOf(game.units, side)) {
    if (game.over) break;
    playUnitTurn(game, unit, foeSide);
  }
}
