# The Settlement Life Cycle

*A design document for an empire-building strategy game*

**Status:** working draft. Numbers marked ⚙ are tuning knobs. Open questions collected at the end.

---

## 1. Core concept

An empire-builder whose central system is the life cycle of a site and the ambiguity of managing it. Every site passes through three tiers with radically different functions, and the player chooses when to advance it. Advancing is always a loss as well as a gain, and refusing to advance eventually becomes untenable.

The design is genre-agnostic — it works in a sci-fi, fantasy, or historical setting without structural change.

| Tier | Bar | Produces | Founded by |
|---|---|---|---|
| **Settlement** | Extraction (0–100) | Resources / income | Player directly |
| **Community** | Unity (0–100) | Armies (+ resources at reduced rate) | Upgrading a Settlement |
| **City** | Luxury (0–∞) | Culture (VP) and Ideas (tech) | Upgrading a Community |

Only Settlements can be founded. Every City in the empire was once a mine.

### The central bargain

Each bar's **rewards are non-linear and accelerating** while its **downsides are linear**. Going from 0→20% Extraction might buy +10% efficiency; going from 80→100% buys +50%. Waiting is always tempting.

Two things push back:

1. **The threshold.** At 100% the site begins generating negative events. They start bad but bearable and escalate steadily for as long as the player refuses to advance. A de facto community has formed around the lumber yard whether the player acknowledges it or not.
2. **The debt.** The bar you accumulated does not vanish on upgrade. It is inherited by the next tier as a problem to be cleared, and the higher it was, the longer you are stuck with it.

---

## 2. Tier 1 — Settlement

The only site type the player can found. Sites of economic extraction and the empire's primary income.

**Extraction** represents extraction infrastructure — and simultaneously pollution, exhaustion, and ecological damage. Higher Extraction means more efficient resource output, on an accelerating curve.

At Extraction 100 the site starts throwing events: mine collapses requiring repair, protests, work stoppages. These escalate over time.

---

## 3. Tier 2 — Community

Sites that raise armies and the empire's primary source of military force. A Community still produces its original resource, but at roughly **half the rate of a 0%-Extraction Settlement** ⚙.

**Unity** represents group feeling — and simultaneously insularity and distrust of outsiders. Higher Unity means higher army morale and the ability to campaign farther from home for longer without degrading. At very high Unity, an army can campaign indefinitely.

**Army unlock gate:** a Community cannot field an army until it reaches **5% Unity** ⚙ (10% considered, possibly too harsh). For a healthy Community this is a wait of a turn or two. For one inheriting a maxed Settlement it is a long silence — which is the point.

---

## 4. Tier 3 — City

Sites that consume gold to produce Culture (victory points) and Ideas (spent on technology). A City no longer produces its base resource at all.

A City still produces armies, but:

- it **flushes their Unity over time**, degrading their effectiveness
- its armies **demand pay scaling with the City's Luxury**, which must be paid or the army disbanded

Garrison Unity uses the **same flush rule as any other decaying bar** (§5) — one flush formula applied wherever a bar declines. A proud Community keeps its martial character for a while, then loses it faster and faster as a generation of city life wears it down.

**Luxury** represents consumption and decadence. Unlike the other two bars it is **uncapped**, it **grows much more slowly** ⚙, and it is **never flushed out by anything** except losing a consequential war. It is a permanent and slowly growing anxiety that can only be fed by further imperial expansion.

Luxury grows at a **fixed rate per turn**. This is deliberate: it makes Luxury a pure function of city age, which means the entire future cost curve is knowable at the moment the player decides to found the City — the one moment it needs to be legible. Variance belongs in the building layer, where it is opt-in and visible, not in an emergent formula.

---

## 5. The debt system

When a site advances, the previous tier's bar is inherited as a liability that must drain away. Extraction is inherited by the Community; Unity is inherited by the City.

### Flush rate

The inherited bar drains at:

```
flush per turn = 8 × (1 − X / 200)
```

where `X` is the **current** value of the inherited bar. Base rate is 8 ⚙. The rate **recalculates every turn as the bar drains**, so recovery accelerates visibly — the last stretch is fast, and the site can never stall permanently.

Rationale: small ecological damage heals easily; an environmental disaster does not. A young community integrates into a melting pot; an old, proud, stubborn one does not.

### Growth suppression

The inherited bar also suppresses the growth of the current tier's bar:

```
growth multiplier = 1 − (X / 100)
```

One point of inherited bar costs 1% of current growth. This is what makes greed expensive in the currency that matters: **time in the pipeline**. Since Culture accrues per turn, time-to-City is the real victory currency, and a Settlement milked to 100% is a site that becomes a City many turns later than its neighbour.

### The resulting curve

Combining both, for a site inheriting a maxed bar (X = 100), with `k = 8/200 = 0.04`:

```
X(t) = 200 − 100·e^(0.04t)
growth multiplier(t) = e^(0.04t) − 1
```

The multiplier starts at exactly zero and recovers on an exponential tail. The two suppressions compound at the worst moment — when the inherited bar is at its peak, the flush that would relieve it is also at its slowest.

A useful identity falls out: **flush speed = (1 + growth multiplier) / 2**. The site always flushes at at least half speed even when growth is fully stalled, so recovery has a built-in floor. Worth preserving if either number is retuned.

### Anchor numbers at flush 8

Assuming a base Unity growth of 2/turn ⚙:

| Inherited Extraction | Bar clear | First army (5% Unity) |
|---|---|---|
| 100 | ~17 turns | ~turn 10 |
| 50 | ~7 turns | ~turn 4 |

A difference the player can feel without a spreadsheet. **The base flush rate is the real knob in this system, not the 1% suppression** — it sets how many complete life cycles fit inside a match.

---

## 6. The Luxury economy

### Exchange rate

```
Culture per turn    = L / 10
Gold per Culture    = (L + 30) / 4
Gold per turn       = L × (L + 30) / 40
```

| Luxury | Culture/turn | Gold/turn | Gold per point |
|---|---|---|---|
| 10 | 1 | 10 | 10 |
| 25 | 2.5 | 34 | 13.75 |
| 50 | 5 | 100 | 20 |
| 100 | 10 | 325 | 32.5 |
| 150 | 15 | 675 | 45 |
| 200 | 20 | 1,150 | 57.5 |

Culture rises linearly; gold rises quadratically. The **30** is the tuning knob ⚙ — raise it and efficiency decays more gently, lower it and Luxury bites sooner.

### Young vs. old cities

This produces a deliberate double edge:

- a **young City is gold-efficient** — cheap points, low output
- an **old City is high-throughput** — many points per turn, at a punishing rate

Two Cities at Luxury 20 produce 4 Culture for 50 gold; one City at Luxury 40 produces the same 4 Culture for 70. Whenever land and tempo allow, founding another young City is simply cheaper points than feeding an old one — **and every young City becomes an old City.** This is the engine of imperial expansion: you expand because youth is cheap, and expansion manufactures the liabilities that make you expand again.

Old Cities remain worth holding because city slots are not free: each costs a Settlement, a Community, and the full flush cycle in between. Given a fixed number of developed sites, older Cities produce strictly more points per turn. The recurring question is whether the player has the land and tempo to renew their portfolio or is stuck riding existing Cities up the cost curve.

### Inflation control

The diminishing gold-to-points exchange rate is the primary control on money inflation. A player who grows too rich is incentivised to convert economy into troops that protect the economy, then cash those troops out in the points and technology race — but must avoid becoming the lottery winner who takes on debt he cannot afford.

### Defunding

Luxury expenditure is effectively **mandatory**. City populations expect it the way New Yorkers expect the drinking water maintained — without gratitude.

The one relief is **Defund City Expenses**:

- pay **25%** of what you owe and receive **nothing** in return
- a **toggle with a short cooldown** ⚙
- **Luxury keeps growing while defunded.** Defunding is not a pause, it is borrowing at interest — you return to a larger bill than the one you could not pay. Since 25% of a growing number also grows, defunding delays death rather than preventing it.

**Forced defunding.** If the player cannot afford full expenses in a turn, defunding activates automatically. A forced defund **does not start the cooldown** — activating the toggle is a political decision, while insolvency is merely not having enough money.

**Insolvency floor.** If the player cannot afford even the 25%, they pay nothing and there is a flat **50% chance per turn** that the City secedes, delivered as an event. This does not scale — it is 50% every turn the shortfall continues.

---

## 7. Conquest

Taking a City presents a fork. Both branches cost the attacker something.

### Occupy

- you keep the City, its slots, and its output
- the army's **Unity is destroyed** — the conquerors settle into the city they took
- the City's **Luxury is reduced a little** — occupation is always somewhat destructive

### Sack

- the City's **Luxury is destroyed** and the City is **wrecked**, producing nothing until repaired
- you do **not** hold the City, and your army marches on
- the army's **Unity is reduced a little** — loot corrupts the warrior
- you receive a **lump sum of Culture** scaling on Luxury destroyed and Unity lost

Luxury should be **slow and expensive to rebuild** after a sack, so that a rich neighbour cannot become a renewable culture farm.

**A player may not sack their own City.** Otherwise anyone tired of their exchange rate simply liquidates and feels good about it, and Luxury stops being a permanent anxiety.

Using a single payout function of Luxury destroyed across both branches means Occupy yields a small trickle of Culture and Sack yields the lump, with no special-casing.

### The strategic triangle

Sacking is the intended catch-up mechanic, and the triangle closes:

- **Raider beats Builder** — an empire dedicated to converting wealth into points is plundered by a horde
- **Balanced beats Raider** — a player who banks on plundering is fended off and never catches up on point generation
- **Builder beats Balanced** — on points, *if left alone*

That third leg is a tuning requirement, not an assumption. If an unmolested Builder does not clearly out-score a Balanced player, Balanced becomes dominant and the other two strategies are traps. The Builder outscores while carrying more risk; that risk assessment is one of the game's core decision spaces.

---

## 8. Neighbour effects

Sites with **very high** progress pollute their neighbours. Only at very high levels — this is not a general adjacency penalty.

The intended side effect is that players sprawl, founding new sites far from their maxed ones to avoid the spillover.

---

## 9. The slot layer

Every tier develops building/status slots as its bar advances. This is where variance, personality, and player expression live — deliberately in an opt-in visible layer rather than in emergent formulas.

**Settlement**
- modifiers that increase or decrease extraction speed
- structures allowing a second resource

**Community**
- company towns — greater resource output than normal
- barracks — ally two armies
- pride buildings — a community's signature works, which raise Unity

**City — restraint family** (buys Luxury restraint, each with a different currency)
- religious or ideological orthodoxy — gains Luxury slower, but reduces Idea rate or raises technology cost
- sumptuary law, austerity, military government, iconoclasm — variations trading tech, Culture rate, Unity in nearby Communities, or unrest

**City — double-down family** (accelerates Luxury growth)
- sells throughput to a player rich in gold but poor in turns, who founded their City late and must convert a treasury into points quickly

**City — other**
- economic centre — re-enables resource extraction
- monument — buy a large lump of Culture for a large lump of gold

The restraint and double-down families give two clean failure modes facing opposite directions: the austerity player runs out of time, the double-down player runs out of money.

---

## 10. Open questions

**Needs a number**
- Luxury growth per turn. This is effectively the length of a match — every player's Cities eventually cost more than the empire produces, and the exits are conquer more, be beaten badly enough to reset, or lose. Tune against target game length.
- Base Unity growth rate (assumed 2/turn above).
- Army unlock gate: 5% or 10% Unity.
- Neighbour pollution: threshold, radius, and exactly what it does.
- The escalation curve on threshold events at 100%.
- Sack rebuild cost and time.

**Needs a decision**
- **A brake on sprawl.** Settlements being the only foundable site plus cheap young Cities makes a permanent frontier the natural line — keep founding fresh sites, milk them, let the old ones age. That is an ordinary 4X land grab and it may outcompete the life cycle the game is about. Population is the natural constraint: Cities attract people, Settlements need them to be founded, so expanding costs the thing Cities produce.
- Does a City flush Unity only in its own garrison, or in nearby Communities as well? The latter adds a desert-and-sown geography — Communities far from Cities stay dangerous.
- Does the Occupy branch use the same Culture payout function as Sack?
- What happens to a seceded City — does it become a neutral power, join a rival, or persist as a hostile site?

**Needs verification in play**
- That an unmolested Builder clearly out-scores a Balanced player (the third leg of the triangle).
- That the threshold events at 100% are strong enough to force advancement but not so strong they collapse the decision into a rush.
