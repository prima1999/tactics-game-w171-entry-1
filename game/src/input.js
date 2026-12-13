// Mouse and keyboard input for Emberfall Skirmish. Click a warden to select
// it, click a blue tile to move, click a red-ringed raider to attack; keys
// cover ability, end turn, restart and a new map. Hovering a raider with a
// warden selected previews the shot in the HUD.
import { abilityRect, endTurnRect, pxToTile } from './render.js';
import { unitAt } from './units.js';

function insideRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

export function attachInput(canvas, game, view, hooks) {
  function canvasPoint(evt) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return [(evt.clientX - rect.left) * scaleX, (evt.clientY - rect.top) * scaleY];
  }

  canvas.addEventListener('mousemove', (evt) => {
    const [px, py] = canvasPoint(evt);
    const tile = pxToTile(px, py);
    view.hover = tile;
    view.hoverTarget = null;
    if (tile) {
      const u = unitAt(game.units, tile[0], tile[1]);
      if (u && u.side === 'enemy' && view.selected) view.hoverTarget = u;
    }
  });

  canvas.addEventListener('mouseleave', () => {
    view.hover = null;
    view.hoverTarget = null;
  });

  canvas.addEventListener('click', (evt) => {
    if (game.over || game.busy) return;
    const [px, py] = canvasPoint(evt);
    if (insideRect(px, py, endTurnRect())) {
      hooks.endTurn();
      return;
    }
    if (insideRect(px, py, abilityRect())) {
      hooks.useAbility();
      return;
    }
    const tile = pxToTile(px, py);
    if (!tile) return;
    const [tx, ty] = tile;
    const clicked = unitAt(game.units, tx, ty);
    if (clicked && clicked.side === 'player') {
      hooks.select(clicked);
      return;
    }
    if (clicked && clicked.side === 'enemy' && view.selected) {
      hooks.attack(clicked);
      return;
    }
    if (view.selected) hooks.moveTo(tx, ty);
  });

  window.addEventListener('keydown', (evt) => {
    if (evt.key === ' ') {
      evt.preventDefault();
      hooks.endTurn();
    } else if (evt.key === '1') {
      hooks.useAbility();
    } else if (evt.key === 'Escape') {
      hooks.select(null);
    } else if (evt.key === 'r' || evt.key === 'R') {
      hooks.restart();
    } else if (evt.key === 'n' || evt.key === 'N') {
      hooks.newMap();
    }
  });
}
