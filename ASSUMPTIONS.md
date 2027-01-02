# Assumptions

Everything here is a guess made while building, not a design decision. Every number is in
[`src/config.ts`](src/config.ts), marked `[guess]`.

## Accepted for testing
- A site needs 20% on its current bar to advance.
- Inherited Unity slows Luxury growth in a City.
- Aim for a good player funding two or three Cities at once. Luxury and gold numbers are the spec's, unchanged.

## Readings of the spec
- **Aquifers:** each oasis gains Extraction every turn equal to 1.5% of the Extraction on every other site of its aquifer, whoever owns it. In a Community the seepage slows the debt's drain, never by more than half. In an oasis City it cuts Culture by 0.1% per point.
- **Inherited Extraction is still Extraction.** A Community with a debt above 80 fouls its neighbours, and floods wash its debt away.
- **Canals** run away from the river and foul canal sites up to two hexes downstream.
- **Pollution** from several sources adds up, to at most 80%.
- **Floods** come every 8 turns and strip 15, 25 or 35 Extraction.
- **Garrison Unity** drains only while an army stands in a City. Marching it out stops the drain.
- **Defunding** is set City by City. When gold runs short, the largest bill is defunded first, then goes unpaid first. City bills are paid before City armies.
- **Buildings** are lost when a site advances.

## Rules the spec did not cover
- **Taking Settlements and Communities:** they can be raided or occupied. Occupying costs the army all its Unity, as with a City. A conquered Community loses half its own Unity. This turns out to matter a great deal to the balance.
- **Site defence without a garrison:** Settlement 17, Community 19 (raised by its Unity), City 20. A full-strength army is 10 to 17.5, before anything its home adds. Land, buildings and memories add up, to at most +120%, because multiplied together they made some Cities impossible to take.
- **Seceded Cities:** the former owner may retake one, but may not sack it and earns no Culture for taking it. Otherwise letting a City secede and retaking it is a Culture farm. A free City's Luxury stands still.
- **Ruins:** 8 paid repairs of 10 materials, then Luxury starts again from nothing.
- **The market:** one for all players. 3 grain or materials sell for 1 gold at the normal price, and buying costs twice as much. The price halves for every 300 sold and doubles for every 300 bought, and a fifth of the change wears off each turn.
- **Food:** a Community eats 2 grain a turn, a City 3 + Luxury²/400. Ruined and free Cities eat nothing. Communities eat first, then armies, then Cities, smallest first.
- **Hunger:** a Community's Unity stops growing and a City makes half its Culture. Ideas and the gold bill are not affected.
- **Spoilage:** grain above 100 in store loses 5% of the excess each turn.
- **City bills** are Luxury × (Luxury + 30) ÷ 50 since round 6, agreed with the designer. The spec had ÷ 40.
- **Round 6** (stories, canals, crisis): Claude chose the calm after each answer, the costs of putting off, the words of the nine stories, the one trait of each dug hex, and that a canal can't be dug beside another people's place. Numbers are in config under `stories`, `digging` and `crisis`.
- **Trouble at 100%:** costs 2 + 2n materials (grain in a Community) and cuts output 5% x n, where n is the turns spent there. Community feuds also wound its army.
- **Armies:** one per Community or City, 25 grain or gold to raise, starting at half health, 2 hexes a turn. Away from home they lose health with distance, less with Unity, none at 90%.
- **Battle:** strengths are compared after each swings by up to 15%. A beaten attacker or a beaten garrison goes straight home, losing 35% of its health and 5% more for each hex, and is gone if less than 12% is left. An army beaten in its own home is gone.
- **Sieges:** only Communities and Cities can be besieged. Their goods stop, and a City makes half its Culture. Empty stores leave a place part of its defence (`war.wallsEmpty`). A garrison eats from the stores, and goes hungry when they are gone.
- **Hosts:** armies standing beside a fight join it on both sides, except that nobody gets in to help a besieged place.
- **Holding:** a conquest goes back to its old owner unless an army stays 5 turns. Opening the gates on terms skips that.
- **Terms:** a rival answers on the same turn. You have until the end of your turn.
- **Payout:** Culture = Luxury destroyed + a tenth of the Unity lost, for both Occupy and Sack. A sack then pays double.
- **Founding:** 30 materials plus 10 per site owned, within 3 hexes of a site you own.
- **Start:** three Settlements each (mine, canal, oasis) at 20% Extraction. Each player's land is an identical rotated copy.
- **Winning:** highest Culture after 100 turns, or the last people left holding land.
- **Ideas** follow the round 5 page. The points Cities make (Luxury / 20 a turn) are called Learning on screen, so that "Ideas" means only the Ideas themselves.
- **Great thoughts:** three for each people, one a bar, and its own unique one on top. A House of Wisdom gives Zahren one more, on any bar.
- **The Barracks School** adds 25 Unity to an army bought in a City and halves what city life drains. The page's "start with 40 Unity" did nothing for the Slave-Sultans. **Level and Cord** also covers obelisks.
- **Festival bonuses add up** rather than multiply: Kuhraz with Ancestor Songs makes 8 times the Culture, not 14.
- **Creeds:** a City at 50 Luxury or more can't be converted. One that silences its preachers goes back to its old god. A people can found a creed in a place that already follows another. The preachers come back while the City stays rich.
- **Poet-Princes of Zahren:** the page slowed Unity by 25%. It is 10%, because rivals leading them made about 15% less Culture than plain tribes.
- **A defunded City** still costs 20% of its bill. The spec had 25%; the designer lowered it after playing, and may lower it again.
- **Reminders** above the map only list things that can be done this turn. They are hidden in the lessons.
- **Numbers** show one decimal on screen and up to three in tooltips. Things that can only be counted (turns, sites, prices set as whole numbers) have none, and Culture amounts below 1 show two.
- **The tutorial and older saves:** lessons teach Ideas and Faith in their last steps. A saved match keeps its customs as Ideas and gains gods and Faith.
- **Land traits:** numbers are the land page's, except copper, marble and pitch, which Claude redrew so that each moves the best time to advance (the first versions are kept as comments in config). Mine: incense loses 5% of its bonus for each turn above 60 Extraction; marble's double trouble covers lost output too; cedar's cheaper City repairs don't grow with Luxury, because a sacked City has none; one mine in each player's land also carries a common trait, such as high rock; the two starting sites that aren't mines carry none.
- **Hard ground:** both spots are dry wells (poor oases on no aquifer). The page also suggested a played-out mine, but one founded around turn 70 makes about 250 materials and costs about 400. A dry well that becomes a City is an ordinary City.
- **Buildings:** the nine first buildings are now 99, from the roadmap's building list. All of their numbers are guesses. Simplified on purpose: a Procession Road lifts Unity by a flat 0.25 a turn for each Community near it; an Archive doubles the strongest gift and scar once, when it is finished; an Assayers' Hut is offered only on veins that give gold; one rule reduces every kind of outside harm, including walled springs and thirsty gardens.
- **Troubles with choices:** a Settlement or Community that says nothing endures. A City that says nothing for two turns gets the second answer.
- "Ally two armies" (the old Barracks) became Raiders' Hall, a 25% stronger army.
- **Peoples:** twelve, each with a gift, a price and one building. All their numbers are guesses. The Highland Villages' festivals went from the approved 5 times the Culture to 7, because rivals leading them lost nearly every match as Builder. A bought army costs 60 gold, like any other, but starts ready.
- **Conquerors of Jundar in a Community:** the approved design left the army's lost half there as debt. A Community's debt is spoiled land, so it is now resentment: it slows Unity and drains as a debt does, but fouls nothing. `peoples.jundari.community: "debt"` in config brings the old rule back.
- **Colonists of Antheria:** the approved design founded a Community at 0 Unity for double the price. A Settlement is ready to advance after five turns, so that gift was worth less than it cost, and rivals using it lost nearly every match. It now costs 1.5 times the price and starts at 60% Unity, but it can't become a City for 10 turns, or a City could be bought in one. All three are in `peoples.antheriad.plants`.
- **Obelisks** of the God-Kings are worth 6 Culture, then 4, then 2, instead of the approved 4, 3, 2, 1, which was too little for 40 materials and 40 Extraction.
- **Farhavid Vezierate:** the moved debt is split evenly between the places that can take it, which must be within 4 hexes, in the same tier and below 100. With none, it all stays.
- **Toghranid Sultanate:** land is granted to an army standing on it. That army then counts as coming from there, so it fights as the people of that land do, and regains Unity at home up to what it had that day. The land pays nothing at all, buildings included, but its owner still pays for trouble. The grant ends when the army is disbanded, is granted other land, or the place advances.
- **Old Empire of Vasilaros:** the starting City stands on the free spot nearest to the other three places. Its slow Luxury is a scar, so whoever takes the City gets that too.
- **Seized Cities** rule themselves, as if they had seceded: their old people can occupy them again but not sack them.
- **The tutorial and older saves** have peoples with no gift, so every lesson still teaches the plain rules.
- **Peoples left to chance** follow from the map number, so one number always gives the same match.

## Rounds 7 and 8, chosen by Claude and not yet confirmed

- A people must be 10 points more disliked than the rest to be singled out (the plan said 15, which almost never happened).
- With one clear target, the main army goes for it and the others in that half are raided.
- "Living near" counts for up to 10 points, falling with distance, instead of all or nothing.
- Hired soldiers stay as long as they are paid. Only the right to hire more ends with the next envoy.
- Two equal highest bids go to whoever that power likes better.
- Whoever beats a raider in the open gets the goods it carried.
- The West takes one City with each of its two armies, and waits at least three turns before storming.
- The powers' four Ideas: Stone Castles (+40% defence in Communities and Cities), Banking (City bills 12% lower), Mounted Post (armies march one hex farther), A Name of Fear (+20% against places).
