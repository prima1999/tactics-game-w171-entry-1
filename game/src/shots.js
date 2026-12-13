// Screenshot driver for Emberfall Skirmish. A `shot` query picks a real,
// reachable board state built only from the game's own moves and attacks —
// never a hand-placed diorama. `setup` shows deployment, `cover` and
// `battle` play real rounds and then select a warden with a shot previewed,
// `end` plays the battle to the finish and shows the result panel.
import { aliveOf, canAttack } from './units.js';
import { reachableTiles } from './world.js';

function selectBestAttacker(game, view, hooks) {
  const foes = aliveOf(game.units, 'enemy');
  for (const unit of aliveOf(game.units, 'player')) {
    if (unit.acted) continue;
    for (const foe of foes) {
      if (canAttack(game.map, unit, foe).ok) {
        hooks.select(unit);
        view.hoverTarget = foe;
        view.hover = [foe.x, foe.y];
        return true;
      }
    }
  }
  return false;
}

function marchClosest(game, view, hooks) {
  const foes = aliveOf(game.units, 'enemy');
  if (foes.length === 0) return;
  let best = null;
  let bestDist = Infinity;
  for (const unit of aliveOf(game.units, 'player')) {
    if (unit.moved) continue;
    for (const foe of foes) {
      const d = Math.abs(unit.x - foe.x) + Math.abs(unit.y - foe.y);
      if (d < bestDist) {
        bestDist = d;
        best = unit;
      }
    }
  }
  if (!best) return;
  const reach = reachableTiles(game.map, game.units, best);
  let bestKey = null;
  let bestScore = -Infinity;
  for (const [key] of reach.dist) {
    const x = key % 12;
    const y = Math.floor(key / 12);
    let nearest = Infinity;
    for (const foe of foes) {
      const d = Math.abs(x - foe.x) + Math.abs(y - foe.y);
      if (d < nearest) nearest = d;
    }
    const score = -nearest;
    if (score > bestScore) {
      bestScore = score;
      bestKey = key;
    }
  }
  if (bestKey !== null) {
    hooks.select(best);
    hooks.moveTo(bestKey % 12, Math.floor(bestKey / 12));
  }
}

export function applyShot(game, view, hooks, params) {
  const shot = params.get('shot');
  if (!shot) return;
  if (shot === 'setup') {
    const first = aliveOf(game.units, 'player')[0];
    if (first) hooks.select(first);
    game.logLine('Deploy complete. Wardens hold the west wall.');
    return;
  }
  if (shot === 'cover' || shot === 'battle') {
    const rounds = shot === 'cover' ? 2 : 3;
    window.Tactics.playRounds(rounds);
    if (!game.over) {
      if (!selectBestAttacker(game, view, hooks)) {
        marchClosest(game, view, hooks);
        selectBestAttacker(game, view, hooks);
      }
      if (view.selected) {
        game.logLine('Commander lines up the shot — damage preview open.');
      }
    }
    return;
  }
  if (shot === 'end') {
    const winner = window.Tactics.playToEnd(40);
    game.logLine(winner === 'player' ? 'Screenshot: the Wardens take the field.' : 'Screenshot: the Raiders take the field.');
  }
}
