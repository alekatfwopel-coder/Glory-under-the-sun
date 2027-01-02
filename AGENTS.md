# Guide for coding agents

Glory Under the Sun is a turn-based strategy game that runs in the browser: TypeScript and Vite, with no UI framework and no runtime dependencies. `README.md` lists the folders. This file covers what you need to change the interface safely.

## Branches

- The current game is on `claude/project-thread-s94hw2`, which is the default branch. There is no `main`.
- Start a new branch from it and open a pull request back into it. Keep each pull request to one subject.

## Commands

Needs Node 22.18 or later.

    npm install
    npm run dev          # play at the address it prints
    npx tsc --noEmit     # type check
    npx vitest run tests/glossary.test.ts tests/todo.test.ts tests/tutorial.test.ts tests/powers.test.ts
                         # quick tests close to the interface, for while you work
    npx vitest run tests/working.test.ts
                         # checks the sums behind numbers; about a minute and a half; run after changing working.ts
    npm test             # all tests, a minute or two; run once before a pull request
    npm run build        # type check, then one self-contained file, dist/index.html

There is no CI, so run the type check, all tests and the build yourself. `dist/` is not committed. A merge does not update the copy people play; that is published separately.

## What interface work covers

Yours to change: `src/ui/`, `index.html`, and tests for them.

Leave alone unless asked: `src/engine/`, `src/ai/`, `src/config.ts`, `src/buildings.ts` and `src/stories.ts`. They hold the rules, the rivals and the balance. If a screen seems to need a rule changed, say so in the pull request instead of changing it.

## How the interface works

- The whole screen is drawn from the game state as HTML strings. `render()` in `src/ui/main.ts` redraws the top bar, the panel and the pieces after every action. Don't keep state in the page's elements, because it will be lost.
- Buttons carry `data-do="verb"` and `data-arg`. The verbs are in the `verbs` table in `main.ts`.
- Player actions go through `act` in `src/engine/game.ts`, and `whyNot` says why one isn't allowed. Show that reason on a disabled button instead of hiding the button.
- The engine is pure. Never change a game state from the interface.
- `tips.ts` finds names and game terms in drawn text and links them by itself. `glossary.ts` holds the tooltips for names and terms, and `working.ts` the ones that explain a number. A tooltip is attached with `data-tip="key"`.
- Text from names goes through `esc()` in `text.ts`.

| To change | Look in |
| --- | --- |
| Top bar, site panel, ledger, start and end screens, help | `panels.ts` |
| Map, pieces, map drawings | `map.ts`, `art.ts`, `land.ts` |
| Zoom and drag on large maps | `camera.ts` |
| Reminder strip | `todo.ts` |
| Armies, battles, sieges | `war.ts` |
| Buildings and stories | `buildings.ts` |
| Ideas, Faith, the two powers, crisis | `ideas.ts`, `faith.ts`, `powers.ts`, `crisis.ts` |
| Peoples and colours | `peoples.ts`, `colours.ts` |
| Charts | `chart.ts` |
| All styles | `style.css` |

## Standing wishes of the game's owner

- **Every calculated number explains itself.** Its tooltip shows the parts of the sum, the total and why the rule is so. A new number needs this too. Read values from the engine and config, never retype them.
- **Every name is clickable.** A place, army or people, wherever it appears, leads to where it is.
- **Tooltips nest.** Hover opens one, a click pins it, and underlined words inside open more.
- **One decimal on screen.** Use `n1` from `text.ts` for anything that can have a decimal. Tooltips use `full`, which shows up to three. Things counted whole, such as turns, use `n0`.
- **Plain, short text.** The player may be new to strategy games. Use the game's own words: Settlement, Community, City, Extraction, Unity, Luxury, Culture.
- **Armies are raiders, not a standing army.** After a victory their goal is to return home. Never write that they lost their pride.
- **A people's name contains what it does,** such as Merchant Princes of Temesh. Don't rename them.

## What must keep working

- **Saved matches.** They live in the browser's `localStorage` under `glory-under-the-sun:1`, and finished lessons under `glory-under-the-sun:1:lessons`. Keep both keys, and the `v: 1` format. Old saves pass through `upgrade()` in `game.ts`.
- **The tutorial.** Its steps point at parts of the screen with CSS selectors (`at` in `tutorial.ts`). If you rename a class, move a button or change a `data-do`, update them and walk through the lessons it touches. The tests don't catch a selector that no longer finds anything.
- **Phones.** Check 390 px wide as well as a desktop window. Nothing may scroll sideways except the small map and the reminder strip.
- **Both kinds of map.** One or two rivals use a small map with no powers. Three, five or seven use a wide map with zoom, envoys from turn 5 and invaders from turn 60. Check both.
- **Keyboard use.** Focus stays visible, and panels keep focus and scroll position when redrawn.
- **Shape as well as colour.** Each player has a flag shape, invaders are diamonds and hired soldiers squares.
- **One file.** The build must stay a single HTML file without outside scripts. The fonts come from Google Fonts.

## Known rough edges

- The top bar is crowded on large maps, especially below 1,400 px.
- On a phone the top bar takes about a third of the screen, and on large maps the zoom buttons cover part of the map.
- Raiding is too strong on large maps. That is a balance question, not an interface one.

## More to read

- `docs/design-notes.md`: what each round added, and why
- `ASSUMPTIONS.md`: choices that are not confirmed yet
- `docs/PROMPT.md` and `docs/settlement-lifecycle-design.md`: the first design. Later rounds changed parts of it, so the code wins where they differ.
