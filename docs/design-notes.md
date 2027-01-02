# What the first build showed

Numbers come from AI matches, so they show what these AIs can do, not what a good player can.
The full table is in [balance-report.md](balance-report.md) (200 matches a pairing).
The smaller tests below used 12 to 40 matches each, so treat them as directions.

## Does the triangle hold?

| Intended | First build | With the Raider stopgap |
|---|---|---|
| Raider beats Builder | Yes, 78% | Yes, 60% |
| Balanced beats Raider | No, Raider won 72% | **Still no.** Raider wins 58% |
| Builder beats Balanced when left alone | Yes, 89% with attacks off | Yes, 90% with attacks off. With attacks on, Balanced wins 64% |

**Cause in the first build:** Raider won by taking undefended Settlements and Communities, about eight a
match, more than by sacking Cities, about two. The design doc only prices the conquest of Cities.
When lesser sites could not be taken at all, Balanced beat Raider 93% of the time, but Raider then
beat Builder only 5% of the time, so sacking alone did not pay for a raiding empire.

**Stopgap, until the war round replaced it:** Settlement walls 12 to 15, Community
14 to 17, and a sack pays double Culture (`combat.siteDefence` and `conquest.sackPayout` in config).
Raider now seizes about 5.5 lesser sites a match. With all three in one match the wins split
29% Builder, 36% Raider, 36% Balanced, against 15%, 49% and 37% before.

## The economy round

A shared market, people who eat, grain that spoils and City bills cut 11%. 200 matches a pairing.

| | Before | After |
|---|---|---|
| Raider beats Builder | 60% | 75% |
| Balanced beats Raider | 42% | 45% |
| Builder beats Balanced when left alone | 90% | 80% |
| Wins with all three: Builder, Raider, Balanced | 29%, 36%, 36% | 23%, 34%, 43% |
| Average Culture in the pairings | about 274 | about 256 |

- **Grain has a use.** 60 to 80% of it is now eaten, against about a third before.
- **Cities are a little harder to pay for.** AIs fell short on a City's bill on about 9% of its turns, against 7 to 8% before. They pay 10 to 15 gold for each Culture a City makes, and sales cover about a tenth to a seventh of the bills.
- **Cheaper bills were tried.** Dividing by 40, 45, 50 and 56 (48 matches each) raised Culture by about 4 to 8% a step, without making Cities go short less often, because the AIs then build more. Cheaper bills also seemed to help Raider against Balanced, so 45 stayed.
- **Hunger comes at the end.** Builder's Cities go hungry almost only in the last ten turns, when gold has run out as well. Against Raider it loses river farms and buys back about 260 gold of grain.
- **Raider against Builder is now too one-sided**, and swings by 10 points or more between sets of maps. The war round should settle it.

The rivals were taught to keep farms when grain is short, to sell a little at a time, and to buy grain
rather than starve.

## Customs (replaced by Ideas in round 5)

Ideas now buy customs: three at most, one for each bar, for 5, 15 and 30 Ideas, and 10 to swap. It was a
placeholder. 200 matches a pairing.

| | Before | With customs |
|---|---|---|
| Raider beats Builder | 75% | 76% |
| Balanced beats Raider | 45% | 45% |
| Builder beats Balanced when left alone | 80% | 72% |
| Wins with all three: Builder, Raider, Balanced | 23%, 34%, 43% | 24%, 27%, 50% |
| Average Culture in the pairings | about 256 | about 268 |

- **They are gentle.** One custom alone is worth 0 to 5% more Culture, which 24 matches each can barely tell from luck.
- **Patronage and Deep Digging did best** for all three temperaments. Fallow Years, Shared Wells, Blood-Price and Guest-Right did almost nothing for AIs, which seldom sit at 100%.
- **They come late**, the first around turn 50 to 65, because Ideas only come from Cities.

## The land round

Sixteen traits, a vein in every mine, and two hard-ground spots for each player. 200 matches a pairing.

| | With customs | With the land |
|---|---|---|
| Raider beats Builder | 76% | 75% |
| Balanced beats Raider | 45% | 56% |
| Builder beats Balanced when left alone | 72% | 63% |
| Wins with all three: Builder, Raider, Balanced | 24%, 27%, 50% | 13%, 25%, 63% |
| Average Culture in the pairings | about 268 | about 312 |

- **All three legs of the triangle now point the right way**, for the first time. But Balanced is strong in a three-way match, and Builder weak.
- **River traits don't make Builder's losses to Raider worse.** On the same 100 maps Raider won 70 with them, 79 with river traits removed, and 79 with only the ford removed. That is within luck. Raider took about as many river farms either way.
- **Hard ground is used about once a match** when Builder plays, and about once in four when Balanced meets Raider. It makes no clear difference to the score. Players run out of ordinary places around turn 45 to 85, usually near 68.

### Does the best time to advance now differ between sites?

Yes, for nearly all of them. One mine on its own, founded on turn 5 and worked to the end, with every
Extraction and Unity from 20 to 100 tried. How much Culture is worth in gold moves every answer, so three values are shown.

| Mine | Best Extraction, 18 gold for each Culture | 21 gold | 24 gold |
|---|---|---|---|
| Plain | 100 | 85 | 45 |
| Copper | 85 | 45 | 20 |
| Marble | 100 | 100 | 55 |
| Pitch | 85 | 70 | 40 |
| Salt | 100 | 75 | 40 |
| Old ruins | 100 | 85 | 55 |
| Turquoise | 100 | 65 | 20 |
| Holy hill | 85 | 20 | 20 |
| Pigment | 70 | 20 | 20 |
| High rock | 70 | 25 | 20 |

Using the plain mine's timing everywhere would cost a pigment mine about 15 to 20% of its value and a
high rock 10 to 20%.

Copper, marble and pitch were changed on 1 January 2027, because at first they didn't move the moment at all.
Copper now pays early, marble pays late and heals fast, and pitch pays at a flat rate but leaves a debt that
takes twice as long to clear (36 turns from 100 Extraction, against 18). The first versions are kept
as comments in `src/config.ts` and `src/ui/land.ts`. Over 50 matches a pairing the balance stayed put: Raider beats Builder
74%, Balanced beats Raider 54%, Builder beats Balanced 60% in a truce.
This ignores rivals and everything else an empire is doing.

## The buildings round

Every place is offered a short list of its own, paid for over several turns. A building is gone when its site
advances, but it leaves a gift or a scar whose strength is the bar at that moment. So gifts reward staying and
scars reward leaving early, and the next tier's list is on show before you decide.

Small ways to score were added with it: some buildings and gifts make a little Culture, a proud Community makes
up to 0.15 a turn, and an army that comes home from a victory brings a song. Together they are 10 to 15% of a
winning score in rivals' matches, under the fifth that was asked for.

City bills went back from Luxury x (Luxury + 30) / 45 to / 40, the first design's number. They had been lowered
when dumping grain for gold stopped working, and buildings now bring that gold back.

## The war round

Sieges, raids, armies that fight as a host, beaten armies that go home, ground, five kinds of army and offers
of terms. 200 matches a pairing, with the land and buildings rounds in place.

| | With the land | With buildings and war |
|---|---|---|
| Raider beats Builder | 75% | 48% |
| Balanced beats Raider | 56% | 47% |
| Builder beats Balanced when left alone | 63% | 64% |
| Wins with all three: Builder, Raider, Balanced | 13%, 25%, 63% | 35%, 27%, 38% |
| Average Culture in the pairings | about 312 | about 355 |

- **Nobody is hopeless any more**, in a pair or with all three. But the triangle has flattened: only Builder over Balanced is clear. The other two are within luck of even, and the design wants Raider ahead of Builder and Balanced ahead of Raider.
- **Raider now lives by raiding**: 6 to 10 raids a match, 2 to 4 small places taken, and about one City sacked.
- **`war.wallsEmpty` is the strongest lever found.** It is the share of its defence a starved place keeps, now 0.35. At 0.3 Raider beat Builder 51 to 60% and Raider beat Balanced about 55%. At 0.45 Raider lost to Builder 57% of the time (small samples). Raids, sack payouts, bigger walls and longer holding times moved little.
- **Wall bonuses add up and stop at +120%.** Multiplied, as first written, a fortified City could reach a defence of 154 and never fall. Now a plain City falls to one strong army within three turns of siege, and the strongest needs two or three armies together.
- **Rivals never opened their gates on terms in these matches**, and Balanced and Builder hardly raid.

## The peoples round

Each people against tribes with no gift, the same temperament on both sides, seats swapped. 14 matches a cell, 26 for
Kuhraz and Azghar, 12 for Nebhar-Ta and 10 for the last four, so any
cell could be off by 20 points, and by 30 in the last five rows.

| Wins | Builder | Raider | Balanced |
|---|---|---|---|
| Clans of Qorridim | 86% | 57% | 36% |
| Merchant Princes of Temesh | 64% | 50% | 57% |
| Land-Breakers of Ashuvar | 50% | 50% | 43% |
| Conquerors of Jundar | 64% | 43% | 64% |
| Highland Villages of Kuhraz | 31% | 62% | 42% |
| Slave-Sultans of Azghar | 46% | 42% | 27% |
| God-Kings of Nebhar-Ta | 58% | 58% | 50% |
| Farhavid Vezierate | 70% | 60% | 30% |
| Old Empire of Vasilaros | 70% | 70% | 60% |
| Toghranid Sultanate | 40% | 50% | 20% |
| Colonists of Antheria | 20% | 40% | 30% |

- **Nobody runs away with it.** Among the first six, average Culture stays within about 18% of the other side in every cell. The widest gap since is God-Kings as Raider, 336 to 251.
- **Slave-Sultans look weakest in a rival's hands.** Removing their extra army pay only moved Balanced from 27% to 38%, so the price is not the whole reason: rivals don't yet plan around buying an army the moment they need one.
- **The Colonists and the Toghranids look weakest of the newer five.** Rivals grant one piece of land at most, and two made them poorer. Both ask for timing that a person can judge better than these rules do.
- **Highland Villages suit Raider**, who already keeps Communities. They made about 60 Culture from festivals a match, against 2 to 20 for anyone else.

## The faith and Ideas round

Plain tribes, 24 matches a pairing, so any win rate could be off by 20 points.

| | Wins |
|---|---|
| Raider v Builder | 46% v 54% |
| Balanced v Raider | 38% v 63% |
| Builder v Balanced | 67% v 33% |
| All three: Builder, Raider, Balanced | 38%, 33%, 29% |

- **Ideas:** two rivals end up knowing about five each. The first creed is founded around turn 50 to 65, and in four trial matches about nine places in ten followed it at the end.
- **Temples are the biggest new source of Culture**, about a sixth of it in rivals' hands. Watch that they stay behind Cities.
- **Poet-Princes of Zahren**, 10 to 12 matches a cell against plain tribes: Builder 42%, Raider 50%, Balanced 8%. On
  Culture they trail by 2%, 16% and 9%. With the designed price, a 25% slower Unity, Builder trailed by about 14%. Balanced stays
  weak in a rival's hands, as it does for the Toghranids and the Slave-Sultans.

Ideas live in `src/engine/ideas.ts` and `links.ts`, Faith in `faith.ts`, all numbers in `customs` and `faith` in config.

## Is the advance decision real?

Partly. Playing Builder with attacks off and changing only when it advances its Settlements (12 matches each):

| Advance at Extraction | 25 | 45 | 65 | 85 | 100 |
|---|---|---|---|---|---|
| Final Culture | 242 | 259 | 277 | 289 | 243 |

There is a best moment, and both extremes lose. But the best moment is late, near the 80 pollution
threshold, and the slope up to it is gentle. For Communities it is steeper: advancing at 20, 40, 60, 80
and 100 Unity gave 201, 225, 264, 289 and 135.

## What felt wrong

- **Culture arrives very late.** AIs found their first City around turn 32 to 50, and most Culture lands in the last 40 turns. The first half of a match has almost no score to read.
- **A last-turn sack is free.** Nothing punishes it, because the match ends.
- **Low Unity is rarely worth cashing in.** A Community's flat 5 goods and growing army make waiting comfortable until about 80.
- **The 20% minimum is an on/off gate**, which cuts against bars mattering at every level. It could become a cost that falls as the bar rises.
- **Gold piles up before it is needed.** AIs often hold 1,000 to 2,500 gold by turn 50, then run dry near the end.

## What the rules mean

Reasons given by the designer. Keep in-game text consistent with them.

- **Armies are raiding kin, not professionals.** After a victory they are not disgraced. They have what they came for and want to go home, so they only regain Unity and health there.
- **Extraction debt is spoiled land.** A polluted place is hard to live around, so a Community is slow to form.
- **Unity debt is parochialism.** Exclusive local loyalty resists the openness to many peoples that a great City needs. It has to loosen before Luxury can flourish.
- **Every proper noun is a link** to its hex, and every term or worked-out number has a tooltip whose own terms open further tooltips (`src/ui/glossary.ts`, `src/ui/tips.ts`).
- **Every figure shows its working**: the parts of the sum, the total, and why the rule is so (`src/ui/working.ts`). `tests/working.test.ts` plays whole matches and checks that each tooltip contains the figure it explains.

## Round 6: stories, canals and the crisis (2027-01-02)

- **Stories.** A place at 100 opens three stories of three chapters (`src/stories.ts`), and every five turns one moves on. Settling costs 40, 90 or 160 gold and closes the story. Putting off costs goods, output or army health. A third chapter put off ends in a forced advance with a scar. With all three settled the place advances by itself five turns later, without a scar. No answer lowers the bar, so the old trick of wearing down the debt before advancing is gone. Stories wait if the bar falls, and go on from there.
- Each answer brings calm: 4 turns after settling, and 4, 3 and 0 after putting off the first, second and third chapter. Without the calm, the growing trouble cost punished staying twice, and rivals' gold income fell by more than half (Culture 273 a match, against 424 before).
- **Canals** start two hexes long and are dug from the end: 80 gold and 40 materials, half as much again for each further hex of that canal. Each dug hex has one trait, fixed by the map number and shown beforehand. Not beside another people's place. Matches saved earlier keep their longer canals and start at the first price.
- **Bills** are Luxury x (Luxury + 30) / 50, 20% lower.
- **Crisis.** While the gold can't cover the Cities, four ways out are open, each once a match: let a City go, strip the palaces, tax the camps, ask the faithful.
- Ten matches between three rivals: Culture 407 on average (424 over six matches before), gold in store peaks near 1,820 (2,490 before), and they end with about 4.2 Cities each (2.7 before). Late City turns left unpaid: 3% and 6% in the two halves (5% before). With the old bills, Culture was 360 against 391 over the same five matches. In five matches rivals taxed the camps 10 times, stripped palaces 9 times, let one City go and dug 5 canal hexes. They rarely let a story end badly (once).

## Rounds 7 and 8: the map for eight and the two powers (2027-01-02)

**The map.** Matches of four, six and eight use `engine/bigmap.ts`: a wide land with two rivers, and homes on both banks. Each home gets the same kinds of sites; far mines are then moved until the best home is at most about 10% better than the worst. With six, one home in each half stays empty and has a free City. Matches of two and three use the old map and have no powers.

**The powers.** `engine/powers.ts` holds envoys, bids, prizes, hiring and dislike; `engine/invasion.ts` holds the landing and the campaign. All numbers are in `CONFIG.powers`. An Idea can now be thought of once in each half.

**Rival matches, all numbers average Culture at the end:**

| Players | Matches | West | East | Matches won, West and East |
| --- | --- | --- | --- | --- |
| 4 | 72 | 317 | 350 | 28, 44 |
| 8 | 32 | 361 | 377 | 16, 16 |
| 6, before the West was softened | 21 | 398 | 408 | 9, 12 |

- The West first took up to two Cities with its main army. With four players that cost its half clearly more than the East's sacking did, since a sacked City stays with its owner. It now takes one.
- Winning the most envoys rarely wins the match: 14 of 72 with four players, 3 of 32 with eight.
- Envoys alone cost about 11% of Culture with four players (383 against 429 over 20 matches), a little above the 5 to 10% the plan wanted.
- A people singled out ends with about as much Culture as the others with four players (334 against 331), and about 11% less with eight (332 against 373).
- **Raiding rivals win too often in large matches:** 27 of 32 with eight players and 44 of 72 with four, holding about a third of the seats. Nearly all of their lead is conquest and war songs (about 130 Culture a match), because there are more weak neighbours to take. It is so without the powers too. Changing their reach or boldness made no difference, so it is left for a decision on the war rules.
- The slowest turn with eight players took half a second in the browser.

To repeat: `newGame` with four, six or eight players, and `aiTurn` for each.
