# tactics-game-w171-entry-1

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/prima1999/tactics-game-w171-entry-1/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/prima1999/tactics-game-w171-entry-1/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Emberfall Skirmish — an original 2D turn-based tactics game, built for the make.fun best turn-based tactics game bounty. Command four Ember Wardens (Vanguard, Ranger, Sapper) against four Ash Raiders on a seeded 12×9 battlefield. Move on a grid, take cover behind rock and crates, hide in forest, avoid scorched ground, and combine abilities — Shield Wall, Deadeye and Blast — to break the raider line. The enemy AI plays a full turn of its own every round, so the battle is a real match, not a puzzle. Damage previews show hit chance and cover before you shoot, and the battle log explains every miss. No libraries, no network: vanilla JavaScript and canvas, seeded so every map replays exactly.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. Click a Warden to select it, click a blue tile to move, click a red-ringed Raider to attack. Keys: `1` ability, `Space` end turn, `R` restart, `N` new map. Add `?seed=42` to play another seeded map, or `?shot=cover&seed=171` to jump straight to a mid-battle state. Screenshots live in `screenshots/`; `main.ts` hands the game in by copying `game/` and `screenshots/` to the output directory and writing `dossier.json`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=ftmvnnhb&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
