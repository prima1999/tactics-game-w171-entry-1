// Emberfall Skirmish — game state, turn flow and boot. The player moves each
// warden once and acts once, then the raiders play their whole turn through
// the AI, and the battle ends when one squad is gone. This file owns the
// rules; rendering lives in render.js and input in input.js.
import { makeRng } from './random.js';
import { buildMap, pathTo, reachableTiles, terrainAt, TERRAIN } from './world.js';
import {
  abilityReady,
  aliveOf,
  applyDamage,
  canAttack,
  makeSquads,
  previewDamage,
  resolveAttack,
  scorchDamage,
  tickCooldowns,
  unitAt,
  useAbility,
} from './units.js';
import { playEnemyTurn, playSideTurn } from './ai.js';
import { VIEW_H, VIEW_W, render } from './render.js';
import { attachInput } from './input.js';
import { applyShot } from './shots.js';

export function createGame(seed) {
  const rng = makeRng(seed);
  const game = {
    seed,
    rng,
    map: buildMap(rng),
    units: makeSquads(),
    round: 1,
    phase: 'player',
    over: false,
    winner: null,
    busy: false,
    log: [],
    logLine(text) {
      game.log.push(`R${game.round} ${text}`);
      if (game.log.length > 200) game.log.shift();
    },
    moveUnit(unit, tx, ty) {
      // A move is legal only inside the unit's reachable set, and a unit
      // moves once per turn; the path is retraced from the BFS parents.
      if (unit.moved || unit.dead || game.over) return false;
      const reach = reachableTiles(game.map, game.units, unit);
      const path = pathTo(reach, tx, ty);
      if (!path || path.length < 2) return false;
      unit.x = tx;
      unit.y = ty;
      unit.moved = true;
      const t = terrainAt(game.map, tx, ty);
      const where = t === TERRAIN.FOREST ? ' into the forest' : t === TERRAIN.SCORCHED ? ' onto scorched ground' : '';
      game.logLine(`${unit.name} #${unit.id} moves to ${String.fromCharCode(65 + tx)}${ty + 1}${where}.`);
      return true;
    },
    attackUnit(attacker, target) {
      if (attacker.dead || target.dead || game.over) return false;
      const check = canAttack(game.map, attacker, target);
      if (!check.ok) {
        game.logLine(`${attacker.name} #${attacker.id} cannot attack: ${check.why}.`);
        return false;
      }
      const blast = attacker.blast;
      attacker.blast = false;
      const result = resolveAttack(game.map, game.rng, attacker, target);
      const who = `${attacker.name} #${attacker.id}`;
      const whom = `${target.name} #${target.id}`;
      if (result.hit) {
        game.logLine(`${who} hits ${whom} for ${result.dmg} (rolled ${result.roll} vs ${result.chance}%).`);
        if (target.dead) game.logLine(`${whom} is down.`);
        if (blast) {
          for (const [nx, ny] of [[target.x + 1, target.y], [target.x - 1, target.y], [target.x, target.y + 1], [target.x, target.y - 1]]) {
            const extra = unitAt(game.units, nx, ny);
            if (extra && extra.side === target.side && !extra.dead) {
              const splash = applyDamage(extra, 3);
              game.logLine(`Blast catches ${extra.name} #${extra.id} for ${splash}.`);
              if (extra.dead) game.logLine(`${extra.name} #${extra.id} is down.`);
            }
          }
        }
      } else {
        game.logLine(`${who} shoots at ${whom} and ${result.reason}.`);
      }
      game.checkEnd();
      return result.hit;
    },
    checkEnd() {
      if (game.over) return;
      if (aliveOf(game.units, 'enemy').length === 0) {
        game.over = true;
        game.winner = 'player';
        game.phase = 'over';
        game.logLine('Every raider is down — the Wardens take the field.');
      } else if (aliveOf(game.units, 'player').length === 0) {
        game.over = true;
        game.winner = 'enemy';
        game.phase = 'over';
        game.logLine('Every warden is down — the Raiders take the field.');
      }
    },
    startRound() {
      // A new round refreshes every living unit: move and action back,
      // cooldowns ticking down, and scorched ground burning whoever stands
      // on it before they can step off.
      for (const u of game.units) {
        if (u.dead) continue;
        u.moved = false;
        u.acted = false;
        tickCooldowns(u);
        if (u.side === 'player' && scorchDamage(game.map, u)) {
          game.logLine(`${u.name} #${u.id} burns on scorched ground (-2).`);
          if (u.dead) game.logLine(`${u.name} #${u.id} is down.`);
        }
      }
      game.checkEnd();
    },
    endPlayerTurn() {
      if (game.phase !== 'player' || game.over || game.busy) return;
      game.phase = 'enemy';
      game.busy = true;
      game.logLine('Wardens hold. The raiders advance...');
      const step = () => {
        if (game.over) {
          game.busy = false;
          return;
        }
        playEnemyTurn(game);
        if (game.over) {
          game.busy = false;
          return;
        }
        game.round += 1;
        game.phase = 'player';
        game.startRound();
        game.busy = false;
        game.logLine(`Round ${game.round} — your move, Commander.`);
      };
      if (game.fast) step();
      else window.setTimeout(step, 450);
    },
  };
  game.logLine('Emberfall Skirmish begins. Destroy the Ash Raiders.');
  game.logLine('Forest hides you, rock and crates shield you, scorched ground burns.');
  return game;
}

function boot() {
  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get('seed') || 171);
  const canvas = document.getElementById('board');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const ctx = canvas.getContext('2d');
  const game = createGame(seed);
  game.fast = params.get('fast') === '1';
  const view = {
    selected: null,
    hover: null,
    hoverTarget: null,
    reach: null,
  };
  const refreshReach = () => {
    if (view.selected && !view.selected.moved && !view.selected.dead && game.phase === 'player') {
      view.reach = reachableTiles(game.map, game.units, view.selected);
    } else {
      view.reach = null;
    }
  };
  const hooks = {
    select(unit) {
      view.selected = unit;
      refreshReach();
    },
    moveTo(tx, ty) {
      if (!view.selected) return;
      if (game.moveUnit(view.selected, tx, ty)) refreshReach();
    },
    attack(target) {
      if (!view.selected) return;
      if (game.attackUnit(view.selected, target)) {
        view.selected = null;
        view.reach = null;
      }
    },
    useAbility() {
      const sel = view.selected;
      if (!sel || game.phase !== 'player' || game.over) return;
      if (!abilityReady(sel)) {
        game.logLine(`${sel.name} #${sel.id} cannot use its ability yet.`);
        return;
      }
      const text = useAbility(sel);
      if (text) game.logLine(`${sel.name} #${sel.id} ${text}.`);
    },
    endTurn() {
      game.endPlayerTurn();
      view.selected = null;
      view.reach = null;
    },
    restart() {
      const fresh = createGame(game.seed);
      fresh.fast = game.fast;
      Object.assign(game, fresh);
      game.log = fresh.log;
      view.selected = null;
      view.reach = null;
    },
    newMap() {
      const fresh = createGame(game.seed + 1);
      fresh.fast = game.fast;
      Object.assign(game, fresh);
      game.log = fresh.log;
      view.selected = null;
      view.reach = null;
    },
  };
  attachInput(canvas, game, view, hooks);
  const loop = () => {
    render(ctx, game, view);
    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);
  window.Tactics = {
    game,
    view,
    hooks,
    preview: (a, t) => previewDamage(game.map, a, t),
    playRounds(n) {
      for (let i = 0; i < n && !game.over; i += 1) {
        playSideTurn(game, 'player');
        if (game.over) break;
        playEnemyTurn(game);
        if (game.over) break;
        game.round += 1;
        game.phase = 'player';
        game.startRound();
      }
    },
    playToEnd(maxRounds) {
      const limit = maxRounds || 40;
      for (let i = 0; i < limit && !game.over; i += 1) {
        playSideTurn(game, 'player');
        if (game.over) break;
        playEnemyTurn(game);
        if (game.over) break;
        game.round += 1;
        game.phase = 'player';
        game.startRound();
      }
      return game.winner;
    },
  };
  applyShot(game, view, hooks, params);
  window.__tacticsReady = true;
}

document.addEventListener('DOMContentLoaded', boot);
