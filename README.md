# Glory Under the Sun

A turn-based strategy game about one decision: when do I advance this site?

Found Settlements, let them grow into Communities that raise armies, then into Cities that turn
gold into Culture. Whatever you built up in one tier becomes a debt in the next.

## Run it

    npm install
    npm run dev        # play at the address it prints
    npm run build      # one self-contained file, dist/index.html
    npm test
    npm run balance    # 200 AI matches per pairing; add "-- 20" for a quick look

Needs Node 22.18 or later.

## Where things are

- `src/config.ts`: every tunable number, commented
- `src/buildings.ts`: the 99 buildings (and one more for each people), what they leave behind, and the troubles that want an answer
- `src/engine/`: the rules, as pure functions with a seeded random generator and no browser code
- `src/ai/`: the Builder, Raider and Balanced rivals, which play through the same actions as you
- `src/ui/peoples.ts`: what each people is called, its colours and its gift and price in words
- `src/ui/`: the map, the panels, war screens (`war.ts`) and the tutorial (`tutorial.ts` holds every lesson)
- `scripts/balance.ts`: plays the rivals against each other
- `scripts/peoples.ts`: plays each people against tribes with no gift (`npm run peoples`)
- `docs/`: the design doc, the build prompt and the latest balance report
- `ASSUMPTIONS.md`: what was guessed
- `AGENTS.md`: a guide for coding agents, mainly for interface work
