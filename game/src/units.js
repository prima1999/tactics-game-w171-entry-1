// Unit classes, stats and combat for Emberfall Skirmish. Three classes with
// distinct silhouettes, ranges and abilities that combine: the Vanguard
// holds the line, the Ranger picks targets off, the Sapper breaks cover
// with area blasts. Every unit is built here, nowhere else.
import { coverName, coverPenalty, losClear, manhattan, terrainAt, TERRAIN } from './world.js';

export const UNIT_TYPES = {
  vanguard: {
    name: 'Vanguard',
    short: 'VAN',
    hp: 16,
    move: 4,
    range: 1,
    dmg: 6,
    ability: 'Shield Wall',
    abilityText: '+4 shield until your next turn. Cooldown 3.',
    color: '#f59e0b',
    dark: '#92400e',
  },
  ranger: {
    name: 'Ranger',
    short: 'RNG',
    hp: 10,
    move: 3,
    range: 5,
    dmg: 5,
    ability: 'Deadeye',
    abilityText: 'Next shot +4 damage and ignores cover. Cooldown 3.',
    color: '#38bdf8',
    dark: '#075985',
  },
  sapper: {
    name: 'Sapper',
    short: 'SAP',
    hp: 11,
    move: 3,
    range: 3,
    dmg: 4,
    ability: 'Blast',
    abilityText: 'Next attack hits the target tile and neighbours. Cooldown 3.',
    color: '#a3e635',
    dark: '#3f6212',
  },
};

let nextId = 1;

export function makeUnit(side, type, x, y) {
  const def = UNIT_TYPES[type];
  const id = nextId;
  nextId += 1;
  return {
    id,
    side,
    type,
    name: def.name,
    x,
    y,
    hp: def.hp,
    maxHp: def.hp,
    move: def.move,
    range: def.range,
    dmg: def.dmg,
    moved: false,
    acted: false,
    abilityCd: 0,
    shield: 0,
    deadeye: false,
    blast: false,
    dead: false,
  };
}

export function resetUnitIds() {
  nextId = 1;
}

// Both squads deploy in mirrored columns: Wardens on the west edge, Raiders
// on the east. Four units a side, two Vanguards holding the front.
export function makeSquads() {
  resetUnitIds();
  const player = [
    makeUnit('player', 'vanguard', 0, 2),
    makeUnit('player', 'sapper', 0, 4),
    makeUnit('player', 'ranger', 1, 4),
    makeUnit('player', 'vanguard', 0, 6),
  ];
  const enemy = [
    makeUnit('enemy', 'vanguard', 11, 2),
    makeUnit('enemy', 'sapper', 11, 4),
    makeUnit('enemy', 'ranger', 10, 4),
    makeUnit('enemy', 'vanguard', 11, 6),
  ];
  return player.concat(enemy);
}

export function unitAt(units, x, y) {
  return units.find((u) => !u.dead && u.x === x && u.y === y) || null;
}

export function aliveOf(units, side) {
  return units.filter((u) => !u.dead && u.side === side);
}

export function canAttack(map, attacker, target) {
  if (attacker.acted || attacker.dead || target.dead) return { ok: false, why: 'already acted' };
  const dist = manhattan(attacker.x, attacker.y, target.x, target.y);
  if (dist > attacker.range) return { ok: false, why: 'out of range' };
  if (attacker.type !== 'vanguard' && !losClear(map, attacker.x, attacker.y, target.x, target.y)) {
    return { ok: false, why: 'no line of sight' };
  }
  return { ok: true, why: '' };
}

// Hit chance: 95 base, minus cover, minus a long-shot penalty past half
// range. Deadeye ignores cover entirely.
export function hitChance(map, attacker, target) {
  let chance = 95;
  let cover = 0;
  if (!attacker.deadeye) {
    cover = coverPenalty(map, target.x, target.y);
    chance -= cover;
  }
  const dist = manhattan(attacker.x, attacker.y, target.x, target.y);
  if (dist > Math.ceil(attacker.range / 2)) chance -= 10;
  return { chance: Math.max(30, chance), cover, coverLabel: coverName(map, target.x, target.y) };
}

export function previewDamage(map, attacker, target) {
  const hc = hitChance(map, attacker, target);
  let dmg = attacker.dmg + (attacker.deadeye ? 4 : 0);
  return { dmg, chance: hc.chance, cover: hc.cover, coverLabel: hc.coverLabel };
}

// Resolve one attack. Returns the outcome so the log can say why a shot
// missed instead of silently doing nothing.
export function resolveAttack(map, rng, attacker, target) {
  const preview = previewDamage(map, attacker, target);
  const roll = Math.floor(rng() * 100) + 1;
  attacker.acted = true;
  attacker.deadeye = false;
  if (roll > preview.chance) {
    return {
      hit: false,
      dmg: 0,
      roll,
      chance: preview.chance,
      reason: `missed (${roll} vs ${preview.chance}%) — ${preview.coverLabel}`,
    };
  }
  const dealt = applyDamage(target, preview.dmg);
  return { hit: true, dmg: dealt, roll, chance: preview.chance, reason: '' };
}

export function applyDamage(target, raw) {
  let left = raw;
  if (target.shield > 0) {
    const blocked = Math.min(target.shield, left);
    target.shield -= blocked;
    left -= blocked;
  }
  target.hp -= left;
  if (target.hp <= 0) {
    target.hp = 0;
    target.dead = true;
  }
  return left;
}

export function scorchDamage(map, unit) {
  if (terrainAt(map, unit.x, unit.y) === TERRAIN.SCORCHED && !unit.dead) {
    applyDamage(unit, 2);
    return true;
  }
  return false;
}

export function useAbility(unit) {
  if (unit.acted || unit.abilityCd > 0 || unit.dead) return null;
  if (unit.type === 'vanguard') {
    unit.shield = 4;
    unit.abilityCd = 3;
    unit.acted = true;
    return 'raises a shield wall (+4 shield)';
  }
  if (unit.type === 'ranger') {
    unit.deadeye = true;
    unit.abilityCd = 3;
    return 'takes a Deadeye aim (next shot +4, ignores cover)';
  }
  unit.blast = true;
  unit.abilityCd = 3;
  return 'loads a Blast charge (next attack hits neighbours too)';
}

export function abilityReady(unit) {
  return !unit.dead && !unit.acted && unit.abilityCd === 0;
}

export function tickCooldowns(unit) {
  if (unit.abilityCd > 0) unit.abilityCd -= 1;
}
