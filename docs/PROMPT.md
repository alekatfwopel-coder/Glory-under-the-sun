# Build prompt: desert life cycle strategy game

Read `settlement-lifecycle-design.md` in this folder first. It is the design spec. This prompt adds decisions made since it was written, and wins wherever the two disagree.

Build a playable prototype of this game: a single-player, turn-based empire builder that runs in the browser, on a small hex map, against AI rivals. The purpose of the prototype is to find out whether one decision is fun: **when do I advance this site?** Judge every choice you make by whether it sharpens that decision. If a mechanic doesn't read through a site's progress bar, it doesn't belong.

## Setting

A generic, history-adjacent ancient and medieval Middle East that draws on Egypt and Phoenicia. Use no real peoples, places, rulers or religions. Use plain English for mechanics (Extraction, Unity, Luxury, Settlement, Community, City) and invented, ancient-flavoured names for peoples and places.

## Decisions made since the design doc

**Three goods**
- Grain feeds Community armies.
- Materials found sites, build slots and repair damage.
- Gold pays for Cities and City armies.
- Goods are pooled across the empire.

**Extraction**
- Output per turn = 10 × (1 + E/400 + E²/8000), so 10 at E = 0 and 25 at E = 100.
- Extraction grows 4 per turn.
- A Community produces a flat 5 of its original good. A City produces none.

**Pollution**
- Each point of Extraction above 80 cuts each neighbouring site's output by 2%.
- It crosses borders. In Cities it cuts Culture instead.

**Site types**, each with one rule that changes the decision:

| Type | Good | Rule |
|---|---|---|
| Mine | Materials | The baseline. Pollutes all neighbours above 80. |
| Floodplain | Grain | Periodic floods strip some Extraction, so it rarely reaches 100. All floodplains on a river share the same flood. |
| Canal | Grain | Fast growth. Pollutes only sites downstream. |
| Oasis | Gold (dates, incense) | Sites on one aquifer share part of each other's Extraction at every level, instead of using the 80 threshold. |

## Provisional answers to open questions

These are guesses to get the prototype running, not design decisions. Put them in config and expect them to change.

- Trade is left out, so surplus grain and materials can be sold for gold at a poor rate (start at 3 for 1). Otherwise oases would be the only source of gold, and a City at Luxury 50 already costs 100 gold a turn.
- Luxury grows 1 per turn. Unity grows 2 per turn.
- Army strength multiplier = 1 + U/800 + U²/16000.
- Armies unlock at 5% Unity.
- Founding a Settlement costs more materials for each site you already own. This is a stand-in brake on sprawl.
- Threshold events at 100% begin small and escalate every turn the site stays there.
- A seceded City becomes an independent neutral City that anyone can conquer.
- A City flushes Unity only in its own garrison.
- Occupy and Sack share one Culture payout function.
- Match length is about 100 turns, and the highest Culture wins.

Choose sensible values for anything still missing, and list them in `ASSUMPTIONS.md`.

## Leave out of this version

Trade routes, nomadic tribes, religion, the full tech tree, multiplayer, sound, and saved accounts. Bank Ideas as a visible number for now. For the slot layer, include only two or three options per tier, with at least one restraint and one double-down option for Cities.

## How to build it

- Use TypeScript and Vite, with no backend.
- Keep the rules engine separate from the interface: pure functions, a seeded random generator, and no rendering code. The same engine must run without a browser.
- Put every tunable number in one commented config file.
- Test the formulas against the design doc's anchor numbers: stepped turn by turn, a site inheriting 100 clears on turn 18 and reaches 5% Unity on turn 12; one inheriting 50 clears on turn 8 and reaches it on turn 5. (The doc's slightly lower figures come from the continuous formula.) Test the Luxury table, forced defunding, the 50% secession roll, and the ban on sacking your own City.

## What the interface must do

The advance decision has to be legible. When I select a site, show:
- its bar, its inherited debt, and what each is doing to output or growth right now
- a forecast comparing "advance now" with "wait 5 turns": turns to clear the debt, turns to first army, and output gained or lost
- for a Community about to become a City, the projected gold bill and Culture over the next 50 turns

Before I confirm an attack, show the expected result, and then the costs and payoffs of Occupy and Sack side by side. Always show next turn's income and expenses, and warn me before a forced defund.

Give it a deliberate visual identity that suits the setting. The three tiers should be recognisable on the map at a glance, and a site's condition should show on the map itself.

## AI rivals and balance

Write three AI personalities that follow the same rules as the player, with no cheating: Builder, Raider and Balanced. Then write a script that plays them against each other a few hundred times without the interface and reports win rates, average advance timing, and how often Cities go bankrupt.

The design intends that Raider beats Builder, Balanced beats Raider, and Builder beats Balanced when left alone. Report honestly whether that holds. If it doesn't, tell me what you think the cause is and propose changes. Do not quietly change my design to make it true.

## Order of work

1. Give me a short plan, and raise any contradictions in the spec that you can't resolve yourself.
2. Build the engine, config and tests.
3. Build the playable interface with one simple AI rival. **Stop here so I can play it.**
4. Add the three AI personalities and the balance script, then report.

At each stop, tell me how to run it, what you assumed, and what felt wrong about the design as you built it.
