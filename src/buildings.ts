import type { EffectKey } from "./engine/effects.ts";
import type { PeopleId, Tier, TraitId } from "./engine/types.ts";

/**
 * Every building, what it leaves behind and its words. This is the second half of config: 99 buildings,
 * all numbers [guess], to be tuned in matches. What each effect key means is in engine/effects.ts.
 *   by      share added to a figure, or the amount itself for keys that are amounts
 *   in      tiers it works in. A building's own effects work in its own tier
 *   want    how much each rival likes it: [builder, raider, balanced], 0 is never
 *   war     uses a rule of the war round, so nobody is offered it until that round is built
 */
export interface Count { of: "sites" | "communities" | "kinds" | "gifts" | "sacked" | "downstream" | "rivalArmies" | "chronicle" | "cities"; within?: number }
export type Gives = "grain" | "materials" | "gold" | "culture" | "ideas" | "bar";
export interface Fx { on: EffectKey; by: number; good?: Gives; in?: readonly Tier[]; grows?: boolean; fades?: boolean; from?: number; cap?: number; per?: Count }
export interface Legacy { kind: "gift" | "scar"; name: string; byname: string; effects: readonly Fx[] }
export interface Building {
  name: string; tier: Tier; family: string; trait?: TraitId; good: "materials" | "gold"; cost: number; turns: number;
  effects: readonly Fx[]; legacy?: Legacy; line: string; want: readonly [number, number, number];
  /** What a people must have before it is offered: a vein that gives gold, one gift or two at this site, a sack to their name, or an army. */
  needs?: "vein" | "gift" | "gifts2" | "sacked" | "army";
  war?: boolean;
  /** Only this people can build it, at every site of its tier. */
  people?: PeopleId;
  /** One for each people. */
  unique?: boolean;
}
const C: readonly Tier[] = ["community"], Y: readonly Tier[] = ["city"], CY: readonly Tier[] = ["community", "city"];
const give = (good: Fx["good"], by: number, more: Partial<Fx> = {}): Fx => ({ on: "give", good, by, ...more });
const now = (good: Fx["good"], by: number, more: Partial<Fx> = {}): Fx => ({ on: "now", good, by, ...more });
const fx = (on: EffectKey, by: number, more: Partial<Fx> = {}): Fx => ({ on, by, ...more });
const gift = (name: string, byname: string, ...effects: Fx[]): Legacy => ({ kind: "gift", name, byname, effects });
const scar = (name: string, byname: string, ...effects: Fx[]): Legacy => ({ kind: "scar", name, byname, effects });
const set = (family: string, name: string, cost: number, want: Building["want"], line: string, effects: Fx[], legacy?: Legacy, more: Partial<Building> = {}): Building =>
  ({ name, tier: "settlement", family, good: "materials", cost, turns: 4, effects, legacy, line, want, ...more });
const com = (family: string, name: string, cost: number, want: Building["want"], line: string, effects: Fx[], legacy?: Legacy, more: Partial<Building> = {}): Building =>
  ({ name, tier: "community", family, good: "materials", cost, turns: 5, effects, legacy, line, want, ...more });
const cty = (family: string, name: string, cost: number, want: Building["want"], line: string, effects: Fx[], more: Partial<Building> = {}): Building =>
  ({ name, tier: "city", family, good: "materials", cost, turns: 6, effects, line, want, ...more });
const gold: Partial<Building> = { good: "gold" };

export const BUILDINGS = {
  // ---------------- Settlements: mine ----------------
  deepgalleries: set("mine", "Deep Galleries", 25, [1, 1, 1], "They dug past the last lamp and kept going.", [fx("extractionGrowth", 0.5)], scar("The Undercity", "of the Tunnels", fx("defence", -0.3, { in: CY }))),
  smelting: set("mine", "Smelting Row", 32, [3, 3, 3], "The furnaces never cooled, and the goats stopped coming near.", [fx("sideGold", 0.3), fx("foulsFrom", -0.25)], gift("Smiths’ Quarter", "of the Smiths", fx("army", 0.2, { in: CY }))),
  condemned: set("mine", "Condemned Pits", 25, [1, 2, 1], "Men were sent here instead of to the rope.", [fx("output", 0.35), fx("trouble", 1)], scar("The Unburied", "of the Unburied", fx("unityGrowth", -0.3, { in: C }))),
  timbered: set("mine", "Timbered Shafts", 28, [2, 0, 2], "Every prop was cut, carried and blessed by hand.", [fx("extractionGrowth", -0.35), fx("trouble", -0.5)], gift("Miners’ Brotherhood", "of the Brotherhood", fx("unityGrowth", 0.3, { in: C }))),
  openpit: set("mine", "Open Pit", 28, [2, 2, 2], "They simply took the hill away.", [fx("output", 0.8, { fades: true })], scar("The Great Hole", "of the Great Hole", fx("slotBar", 20, { in: Y }))),
  firesetting: set("mine", "Fire-Setting", 20, [1, 2, 1], "Wood was stacked against the rock and lit, and the rock screamed.", [now("materials", 50), now("bar", 20)], scar("The Burnt Hills", "of the Burnt Hills", fx("extractionDrain", -0.35, { in: C }))),
  drainage: set("mine", "Drainage Tunnel", 42, [1, 0, 1], "A tunnel for the water, wide enough for a man who stoops.", [fx("foul", -0.5)], gift("The Hidden Gate", "of the Hidden Gate", fx("defence", 0.15, { in: CY }), fx("sortie", 0.4, { in: CY }))),
  assayers: set("mine", "Assayers’ Hut", 38, [3, 2, 3], "A man with a scale and a very good memory.", [fx("vein", 0.6)], gift("The Weighing House", "of the Scales", give("gold", 4, { in: Y })), { needs: "vein" }),

  // ---------------- Settlements: floodplain ----------------
  dykes: set("floodplain", "Flood Dykes", 25, [1, 0, 1], "The river was asked, and then it was told.", [fx("floodLoss", -0.5)], gift("The Old Embankment", "behind the Dykes", fx("fouledBy", -0.4, { in: CY }))),
  terraces: set("floodplain", "Silt Terraces", 28, [2, 1, 2], "Each step of the bank holds its own small harvest.", [fx("onFlood", 30, { good: "grain" })], gift("Feast of the Rising", "of the Rising", fx("onFlood", 10, { good: "bar", in: C }), fx("onFlood", 3, { good: "culture", in: Y }))),
  threshing: set("floodplain", "Threshing Floors", 28, [1, 3, 1], "From dusk to dawn, the sound of feet.", [fx("output", 0.35, { grows: true })], scar("Exhausted Fields", "of the Bare Fields", fx("output", -0.5, { in: C }))),
  boatyards: set("floodplain", "Reed Boatyards", 30, [3, 3, 3], "A boat of reeds lasts one season, so they are always building.", [fx("sideMaterials", 0.3)], gift("Ferrymen’s Landing", "of the Ferrymen", fx("moves", 1, { in: CY }))),
  secondsowing: set("floodplain", "Second Sowing", 25, [1, 2, 1], "They asked the field for everything, twice.", [fx("output", 0.25), fx("extractionGrowth", 0.4)], scar("The Thin Soil", "of the Thin Soil", fx("armyUpkeep", 0.5, { in: CY }))),
  doves: set("floodplain", "Dove Towers", 28, [2, 0, 2], "Ten thousand birds, and every one of them pays rent.", [give("grain", 3)], gift("The White Towers", "of the Doves", give("culture", 0.4, { in: Y }))),

  // ---------------- Settlements: canal ----------------
  sluice: set("canal", "Great Sluice", 25, [1, 1, 1], "Open it, and somebody downstream goes without.", [fx("extractionGrowth", 0.4), fx("output", 0.15), fx("canalReach", 1)], scar("The Stinking Channel", "of the Black Water", fx("extractionDrain", -0.35, { in: C }))),
  dredgers: set("canal", "Dredgers’ Camp", 28, [2, 0, 2], "They stand in the mud all day and sing to keep time.", [fx("extractionGrowth", -0.35), fx("foul", -0.5)], gift("The Sworn Diggers", "of the Diggers", fx("unityGrowth", 0.3, { in: C }))),
  waterwheels: set("canal", "Water Wheels", 32, [2, 2, 2], "The wheels groan all night. Strangers cannot sleep here.", [fx("output", 0.4), give("materials", -2)], gift("Wheelwrights’ Street", "of the Wheels", fx("buildCost", -0.25, { in: CY }))),
  tolls: set("canal", "Toll Locks", 30, [3, 2, 3], "The lock-keeper is the richest poor man on the water.", [give("gold", 2, { per: { of: "downstream" }, cap: 6 })], gift("The Customs House", "of the Locks", give("gold", 4, { in: Y }))),
  covered: set("canal", "Covered Channel", 34, [1, 0, 1], "Cold, dark and clean, running under everybody’s feet.", [fx("fouledBy", -1)], gift("The Cool Cellars", "of the Cellars", fx("appetite", -0.2, { in: Y }), fx("stores", 0.3, { in: CY }))),
  fishponds: set("canal", "Fish Ponds", 28, [2, 2, 2], "No one grows tired of bread and fish, they say, tiredly.", [give("grain", 4)], gift("The Fishmongers’ Steps", "of the Fish Steps", fx("heal", 0.5, { in: CY }))),

  // ---------------- Settlements: oasis ----------------
  deepwells: set("oasis", "Deep Wells", 30, [3, 3, 3], "The rope is longer every year.", [fx("output", 0.3), fx("draws", 1)], scar("Sinking Streets", "the Sinking", fx("bill", 0.12, { in: Y }))),
  groves: set("oasis", "Shaded Groves", 28, [2, 0, 2], "Plant for shade, and your grandson will rest here.", [fx("extractionGrowth", -0.35), fx("draws", -0.5)], gift("The Garden Quarter", "of the Gardens", fx("culture", 0.1, { in: Y }))),
  caravanserai: set("oasis", "Caravanserai", 34, [3, 2, 3], "A locked gate, a lit lamp, and forty camels complaining.", [give("gold", 0.8, { per: { of: "sites", within: 3 }, cap: 5 })], gift("The Inn of Many Tongues", "of the Many Tongues", fx("unityDrain", 0.3, { in: Y }))),
  datepresses: set("oasis", "Date Presses", 26, [2, 3, 2], "Everything here is sticky, including the accounts.", [fx("sideGrain", 0.4)], gift("The Long Tables", "of the Long Tables", fx("heal", 0.3, { in: CY }), fx("armyUpkeep", -0.3, { in: CY }))),
  walledspring: set("oasis", "Walled Spring", 30, [1, 2, 1], "The water belonged to everyone until the wall was finished.", [fx("rivalWells", -0.25), give("gold", 2)], scar("The Grudge", "of the Grudge", fx("defence", -0.2, { in: CY }))),
  tentmarket: set("oasis", "Tent Market", 28, [2, 2, 2], "Here on Thursday, gone by Saturday, back with better carpets.", [fx("windfall", 8)], gift("The Night Stalls", "of the Night Stalls", fx("sellPrice", 0.15, { in: Y }))),

  // ---------------- Settlements: any land ----------------
  overseers: set("any", "Overseer’s House", 24, [1, 1, 1], "It is the only house here with a door that locks.", [fx("extractionGrowth", 0.35), fx("output", 0.15), fx("troubleFrom", -10)], scar("The Hated Manor", "of the Burnt Manor", fx("raiseHealth", -0.5, { in: C }))),
  workerswell: set("any", "Workers’ Well", 26, [2, 0, 2], "Nobody ordered it. They dug it on their day of rest.", [fx("output", -0.12), fx("inherits", -0.3)], gift("The Common Well", "of the Common Well", fx("trouble", -0.4, { in: C }))),
  boundary: set("any", "Boundary Stones", 22, [1, 0, 1], "Move one in the night and you will be found by morning.", [fx("fouledBy", -0.4)], gift("The Old Boundary", "within the Stones", fx("defence", 0.15, { in: CY }))),
  supplytrack: set("any", "Supply Track", 26, [2, 2, 2], "Two ruts in the gravel, pointing at the future.", [fx("foundCost", -0.25)], gift("The Paved Road", "on the Paved Road", fx("moves", 1, { in: CY }))),
  taxfarmers: set("any", "Tax Farmers", 10, [0, 2, 1], "They paid the whole year in advance, and smiled.", [now("gold", 40), fx("output", -0.25)], scar("The Broken Seals", "of the Broken Seals", fx("defundShare", 0.4, { in: Y }))),
  seasonal: set("any", "Seasonal Camps", 20, [2, 0, 2], "When the heat comes they go home, and they always come back.", [fx("extractionGrowth", -0.25)], gift("The Returning Families", "of the Returning", fx("unityStart", 20, { in: C }))),

  // ---------------- Trait buildings ----------------
  cliffstair: set("trait", "Cliff Stair", 24, [1, 1, 1], "Nine hundred steps, and everything must be carried.", [fx("extractionGrowth", 0.34), fx("defence", -0.33)], undefined, { trait: "highrock" }),
  eaglesnest: com("trait", "Eagles’ Nest", 45, [1, 1, 1], "From up here an army is a line of ants with a flag.", [fx("defence", 0.3), fx("slowsFoes", 1)], undefined, { trait: "highrock" }),
  citadel: cty("trait", "The Citadel", 110, [3, 1, 2], "It has never been taken. It says so over the gate.", [fx("defence", 0.6), fx("stores", 0.5), fx("luxuryGrowth", -0.2)], { trait: "highrock" }),
  spoilheaps: set("trait", "Spoil Heaps", 10, [0, 2, 1], "Kings’ faces, face down, in the foundations of a shed.", [now("materials", 60), fx("loseTrait", 1)], undefined, { trait: "ruins" }),
  borrowedkings: com("trait", "Hall of Borrowed Kings", 45, [3, 2, 3], "We are descended from whoever built this. Obviously.", [fx("unityGrowth", 0.5)], undefined, { trait: "ruins" }),
  restoredpalace: cty("trait", "Restored Palace", 250, [3, 0, 3], "The old throne fits the new ruler, with a cushion.", [now("culture", 18)], { trait: "ruins", ...gold, turns: 8 }),
  forbidden: set("trait", "Forbidden Slopes", 24, [2, 0, 2], "The ore goes right on up the hill. Nobody mentions it.", [fx("extractionCap", 60), fx("output", 0.25)], undefined, { trait: "holyhill" }),
  sanctuary: com("trait", "Sanctuary", 45, [2, 1, 2], "Inside the white line, no one may draw a blade.", [fx("awe", 25)], undefined, { trait: "holyhill" }),
  greattemple: cty("trait", "Great Temple", 100, [2, 2, 3], "Every village sends a lamp.", [give("culture", 0.4, { per: { of: "communities" }, cap: 2 })], { trait: "holyhill" }),
  bronzefoundry: com("trait", "Bronze Foundry", 60, [0, 3, 2], "They melted the bells first.", [fx("army", 0.4), give("materials", -4)], undefined, { trait: "copper" }),
  saltcaravans: set("trait", "Salt Caravans", 34, [3, 2, 3], "White slabs, lashed like tombstones, two to a camel.", [give("gold", 2, { per: { of: "communities", within: 4 }, cap: 8 })], undefined, { trait: "salt" }),
  sculptors: cty("trait", "Sculptors’ Yard", 80, [3, 0, 2], "Forty half-finished generals stand about in the dust.", [fx("monumentCost", -0.2), fx("monumentAgain", 1)], { trait: "marble" }),
  pitchworks: com("trait", "Pitch Works", 45, [2, 1, 1], "The cauldrons are kept warm, just in case.", [fx("attackerLoss", 1)], undefined, { trait: "pitch" }),
  dyevats: cty("trait", "Dye Vats", 90, [3, 2, 3], "The gutters run purple down to the neighbours.", [fx("culture", 0.25), fx("fumes", 0.15)], { trait: "pigment" }),
  jewellers: cty("trait", "Jewellers’ Row", 90, [2, 2, 2], "A whole street that talks in whispers.", [give("gold", 8), fx("luxuryGrowth", 0.4)], { trait: "turquoise" }),
  timberslides: set("trait", "Timber Slides", 24, [2, 2, 2], "You hear the tree for a full minute before you see it.", [now("materials", 35), fx("sideMaterials", 0.25), fx("fellsAt", 100)], undefined, { trait: "cedar" }),
  tablethouse: cty("trait", "Tablet House", 80, [3, 0, 2], "Here every debt, birth and insult is baked hard.", [fx("ideas", 0.5), give("culture", 0.05, { per: { of: "chronicle" }, cap: 1 })], { trait: "clay" }),
  bridge: com("trait", "Bridge of Boats", 45, [1, 2, 2], "Sixty hulls, one road, and a man with a cash box.", [fx("moves", 1), give("gold", 5, { per: { of: "rivalArmies", within: 2 }, cap: 10 })], undefined, { trait: "ford" }),
  studfarm: com("trait", "Stud Farm", 50, [0, 3, 2], "They know the horses’ grandmothers by name.", [fx("tiring", -0.5), fx("moves", 1)], undefined, { trait: "pasture" }),
  cistern: cty("trait", "Bottomless Cistern", 90, [3, 1, 2], "Drop a stone. Go and have your supper. Listen.", [fx("bill", -0.12), fx("stores", 0.5)], { trait: "spring" }),
  hallofweights: cty("trait", "Hall of Weights", 90, [3, 1, 3], "Every people’s pound is different. Here they all balance.", [give("gold", 3, { per: { of: "kinds" } })], { trait: "crossing" }),
  perfumers: cty("trait", "Perfumers’ Court", 80, [2, 2, 2], "The old families sell their secrets, a drop at a time.", [fx("pilgrims", 0.15)], { trait: "incense" }),

  // ---------------- Communities: war ----------------
  raidershall: com("war", "Raiders’ Hall", 50, [0, 3, 3], "Every shield on the wall has a story and a dent.", [fx("army", 0.25)], gift("The Old Guard", "of the Old Guard", fx("garrisonDrain", -0.4, { in: Y }))),
  horselines: com("war", "Horse Lines", 45, [0, 2, 1], "Saddled at dawn, whether or not there is anywhere to go.", [fx("moves", 1)], gift("The Parade Ground", "of the Horse Lines", fx("raiseHealth", 0.6, { in: Y }))),
  signalfires: com("war", "Signal Fires", 40, [3, 0, 3], "One fire means visitors. Two means run.", [fx("guards", 0.4)], gift("The Beacon Wall", "of the Beacons", fx("defence", 0.3, { in: Y }))),
  homecoming: com("war", "Homecoming Gate", 40, [0, 2, 1], "Whoever passes under it is a neighbour again, not a soldier.", [fx("heal", 1), fx("homeUnity", 0.5)], gift("The Triumphal Way", "of the Triumph", fx("songs", 1, { in: Y }))),
  bloodoath: com("war", "Blood-Oath Stone", 42, [0, 3, 1], "It is rust-coloured, and it is not rust.", [fx("tiring", -0.5)], scar("The Feud Ledger", "of the Oath", fx("unityDrain", -0.25, { in: Y }))),

  // ---------------- Communities: kinship ----------------
  elders: com("kinship", "Elders’ Tent", 40, [2, 2, 2], "They have not agreed on anything since the flood, and it holds us together.", [fx("unityGrowth", 0.5)], scar("The Closed Council", "of the Elders", fx("ideas", -0.3, { in: Y }))),
  ancestors: com("kinship", "Ancestors’ Tombs", 42, [2, 0, 1], "You do not move away from your grandmother.", [fx("unityHold", 1), fx("defence", 0.15)], gift("The City of Tombs", "of the Tombs", fx("monumentCulture", 0.3, { in: Y }))),
  guesthouse: com("kinship", "Guest House", 36, [2, 0, 2], "Three days free, no questions. On the fourth you carry water.", [fx("unityGrowth", -0.25)], gift("The Strangers’ Quarter", "of the Strangers", fx("unityDrain", 0.5, { in: Y }))),
  storytellers: com("kinship", "Storytellers’ Fire", 38, [2, 1, 2], "The hero gets taller every winter.", [give("culture", 0.5, { from: 40 })], gift("The Poets’ Steps", "of the Poets", fx("culture", 0.3, { in: Y, fades: true }))),
  marriagefair: com("kinship", "Marriage Fair", 38, [1, 1, 1], "Two villages, one well, and a great many cousins.", [fx("matchmaking", 0.8)], gift("The Great Families", "of the Great Families", fx("secession", -0.5, { in: Y }))),

  // ---------------- Communities: work ----------------
  companytown: com("work", "Company Town", 40, [3, 2, 2], "One bell for waking, one for work, one for everything else.", [fx("output", 1)], scar("The Tenements", "of the Tenements", fx("bill", 0.12, { in: Y }))),
  granarycourt: com("work", "Granary Court", 40, [1, 3, 2], "Cats are on the payroll.", [fx("armyUpkeep", -0.5), fx("appetite", -0.5)], gift("The Grain Dole", "of the Free Bread", fx("defundShare", -0.3, { in: Y }))),
  potters: com("work", "Potters’ Row", 32, [1, 0, 1], "Half the town is made of broken pots, and the other half of pots.", [fx("buildCost", -0.3), give("gold", 1)], gift("The Painted Quarter", "the Painted", fx("repairCost", -0.3, { in: Y }), give("culture", 0.2, { in: Y }))),
  weavers: com("work", "Weavers’ Yard", 42, [3, 1, 3], "Gossip goes in with the thread.", [give("gold", 5, { fades: true })], gift("The Cloth Hall", "of the Weavers", give("gold", 4, { in: Y }))),
  tanneries: com("work", "Tanneries", 38, [1, 2, 1], "Downwind is cheaper. Everybody knows why.", [give("materials", 6), fx("fumes", 0.1)], scar("The Reeking Ward", "the Reeking", fx("culture", -0.1, { in: Y }))),

  // ---------------- Communities: rites ----------------
  shrine: com("rites", "Hilltop Shrine", 38, [2, 2, 2], "Small, whitewashed, and visible for two days’ walk.", [fx("unityGrowth", 0.8, { fades: true })], gift("The High Temple", "of the High Temple", fx("unityDrain", 0.25, { in: Y }))),
  healingpool: com("rites", "Healing Pool", 38, [3, 1, 3], "The water is the colour of milk and smells of eggs, and it works.", [fx("extractionDrain", 0.4)], gift("The Bathhouse Spring", "of the Waters", fx("bill", -0.25, { in: Y, fades: true }))),
  pilgrimsrest: com("rites", "Pilgrims’ Rest", 42, [2, 2, 2], "They arrive with blisters and leave without their savings.", [give("gold", 1.5, { per: { of: "communities", within: 4 }, cap: 6 })], gift("The Pilgrim Gate", "of the Pilgrims", give("gold", 1.5, { in: Y, per: { of: "communities" }, cap: 6 }))),
  procession: com("rites", "Procession Road", 40, [1, 1, 1], "Once a year the god goes visiting, carried by the neighbours.", [fx("lift", 0.25, { per: { of: "communities", within: 4 }, cap: 1 })], gift("The Sacred Way", "on the Sacred Way", give("culture", 0.2, { in: Y, per: { of: "communities", within: 4 }, cap: 0.8 }))),
  oracle: com("rites", "Oracle’s Cave", 38, [1, 1, 1], "She is always right, and never once useful until afterwards.", [fx("foresight", 1), fx("trouble", -0.4)], gift("The House of Omens", "of the Oracle", fx("ideas", 0.4, { in: Y }))),

  // ---------------- Cities: restraint ----------------
  austerity: cty("restraint", "House of Austere Law", 60, [1, 1, 1], "No silk, no wine, no singing after dark.", [fx("luxuryGrowth", -0.5), fx("culture", -0.1), fx("ideas", -0.5)]),
  sumptuary: cty("restraint", "Sumptuary Court", 75, [3, 1, 2], "A clerk with a ruler measures your sleeves.", [fx("bill", -0.2, { grows: true }), fx("luxuryUse", 55)]),
  breakers: cty("restraint", "Breakers of Images", 30, [0, 0, 0], "They came with hammers, and with their eyes shining.", [now("bar", -25), now("culture", -8)], { ...gold, turns: 2 }),
  soldiers: cty("restraint", "Soldiers’ Government", 65, [0, 2, 1], "The general lives above the treasury now.", [fx("cityPay", -1), fx("ideas", -0.5), fx("secession", 0.5)], { needs: "army" }),
  almshouses: cty("restraint", "Almshouses", 65, [2, 1, 2], "The line forms before dawn and nobody pushes.", [give("grain", -4), fx("secession", -1), fx("defundShare", -0.3)]),

  // ---------------- Cities: splendour ----------------
  festival: cty("splendour", "Festival Ground", 60, [0, 3, 1], "It was meant to last three days.", [fx("luxuryGrowth", 1)]),
  gardens: cty("splendour", "Terraced Gardens", 90, [3, 2, 3], "Water climbs four storeys so that a lemon tree can see the sea.", [fx("culture", 0.18), fx("drinks", 0.1)]),
  palace: cty("splendour", "Palace of a Hundred Doors", 130, [0, 2, 1], "There are ninety-nine. Nobody will say which one is missing.", [now("bar", 15), fx("noRestraint", 1)], gold),
  baths: cty("splendour", "Perfumed Baths", 70, [2, 1, 2], "The steam smells of roses and other people’s money.", [give("culture", 1), give("gold", -14)]),
  lantern: cty("splendour", "Lantern Market", 70, [2, 2, 2], "You can see it from the desert, and so can they.", [give("gold", 6), fx("luxuryGrowth", 0.25), fx("prize", 0.25)]),

  // ---------------- Cities: trade ----------------
  bazaar: cty("trade", "Great Bazaar", 75, [3, 2, 3], "If it isn’t here it hasn’t been stolen yet.", [fx("oldGood", 14), fx("luxuryGrowth", 0.1)]),
  mint: cty("trade", "Mint", 75, [2, 2, 2], "The ruler’s nose, ten thousand times over.", [fx("sellPrice", 0.3)], { unique: true }),
  exchange: cty("trade", "Caravan Exchange", 80, [3, 1, 3], "Men shout at each other all day about things that are far away.", [give("gold", 2, { per: { of: "kinds" } })]),
  arcade: cty("trade", "Moneylenders’ Arcade", 60, [2, 1, 2], "They remember your father, and what he owed.", [fx("lender", 1.4)]),
  dyers: cty("trade", "Dyers’ Quarter", 75, [2, 2, 2], "You can tell a dyer by the hands, and a rich one by the gloves.", [fx("culture", 0.12), give("gold", 4), fx("fumes", 0.12)]),

  // ---------------- Cities: learning ----------------
  translation: cty("learning", "House of Translation", 65, [2, 0, 2], "Six languages in one room, and only one good chair.", [fx("unityDrain", 0.2), fx("ideasFromUnity", 0.05)]),
  startower: cty("learning", "Star Tower", 75, [1, 0, 1], "They have mapped the heavens and lost the key to the stairs.", [fx("ideas", 1, { grows: true }), give("culture", 0.3)]),
  scribes: cty("learning", "Scribes’ School", 90, [3, 1, 3], "Somebody finally counted the spoons.", [fx("bill", -0.08), fx("ideas", 0.25)], gold),
  physicians: cty("learning", "Hall of Physicians", 65, [0, 2, 1], "They cure fevers, arrows and, for a fee, in-laws.", [fx("healAll", 0.6), fx("appetite", -0.2)], { unique: true }),
  waterengineers: cty("learning", "Water Engineers’ College", 70, [2, 0, 1], "An argument about gradients, now in its third generation.", [fx("cleanAll", -0.35)], { unique: true }),

  // ---------------- Cities: memory ----------------
  monument: cty("memory", "Monument", 200, [3, 1, 3], "So that they will know we were here, and that we could afford it.", [now("culture", 12)], gold),
  tomb: cty("memory", "Tomb of the Founders", 120, [3, 1, 3], "The first well-digger lies here, dressed as a king.", [now("culture", 5, { per: { of: "gifts" }, cap: 20 })], { ...gold, needs: "gifts2" }),
  column: cty("memory", "Victory Column", 110, [0, 3, 2], "Read it from the bottom. It gets worse.", [now("culture", 6, { per: { of: "sacked" }, cap: 24 }), fx("hated", 0.1)], { ...gold, needs: "sacked" }),
  archive: cty("memory", "Archive of the First Camp", 80, [2, 0, 2], "A tent peg, under glass.", [fx("remember", 1)], { needs: "gift" }),
  colossus: cty("memory", "The Colossus", 360, [2, 0, 1], "One foot is finished, and already there are pigeons.", [now("culture", 30)], { ...gold, turns: 12, unique: true }),

  // ---------------- One for each people ----------------
  blacktents: com("people", "Black Tents", 40, [1, 3, 2], "Goat hair, struck at dawn and pitched by dusk. Nobody has ever counted them.", [fx("armyUpkeep", -0.5), fx("tiring", -0.3)], undefined, { people: "qorridim" }),
  countingquay: cty("people", "Counting Quay", 80, [3, 2, 3], "Purple cloth goes out, and everything else comes in.", [give("gold", 10, { grows: true })], { people: "temeshti" }),
  lawstele: set("people", "Law Stele", 26, [3, 1, 3], "Who may dig, how deep, and what it costs him if he lies.", [fx("trouble", -0.25)], gift("The Old Law", "of the Law", fx("extractionDrain", 0.4, { in: C })), { people: "ashuvari" }),
  beaconstair: com("people", "Beacon Stair", 40, [2, 2, 3], "The goats use it more than the watchmen do.", [fx("stores", 0.5), fx("defence", 0.2)], undefined, { people: "kuhrazi" }),
  drillcourt: cty("people", "Drill Court", 70, [1, 3, 2], "They were bought as boys. Look who gives the orders now.", [fx("drill", 15), fx("heal", 0.5)], { people: "azgharid" }),
  garrisontown: com("people", "Garrison Town", 42, [1, 3, 2], "Streets as straight as spears, and not one local on them.", [fx("heal", 1), fx("defence", 0.2)], undefined, { people: "jundari" }),
  houserecords: cty("people", "House of Records", 70, [3, 1, 3], "Every debt in the province is written here, and most are owed by someone else.", [fx("clears", 0.5)], { people: "farhavid" }),
  triplewall: cty("people", "Triple Wall", 80, [3, 1, 2], "The third wall has never been tested. They mention this often.", [fx("stores", 1), fx("defence", 0.2)], { people: "vasilarii" }),
  musterground: set("people", "Muster Ground", 26, [1, 3, 1], "A ploughed field on most days, and a thousand lances on the others.", [fx("army", 0.3, { grows: true })], gift("The Old Muster", "of the Muster", fx("raiseHealth", 0.4, { in: CY })), { people: "toghrani" }),
  causeway: set("people", "Causeway", 26, [3, 1, 1], "Wide enough for forty men abreast, pulling one stone.", [fx("hauling", -0.25)], gift("The Kings’ Road", "of the Kings’ Road", give("culture", 0.4, { in: Y })), { people: "nebhari" }),
  assemblyhall: com("people", "Assembly Hall", 42, [3, 2, 3], "Everyone may speak. The language is not theirs, but everyone may speak.", [fx("lift", 0.5, { per: { of: "cities", within: 4 }, cap: 1 })], undefined, { people: "antheriad" }),
  housewisdom: cty("people", "House of Wisdom", 80, [4, 2, 4], "They argue until the lamps go out, and then they argue about the lamps.", [fx("thought", 1)], { people: "zahrenid" }),
} satisfies Record<string, Building>;

// ---------------- Troubles with choices ----------------
/** What troubles can leave behind, for good. They count in full, whatever the bar was. */
export const CARD_LEGACIES = {
  sealedshift: scar("The Sealed Shift", "of the Sealed Shift", fx("unityGrowth", -0.2, { in: C })),
  saltfields: scar("The Salt Fields", "of the Salt Fields", fx("output", -0.5, { in: C })),
  foulreach: scar("The Foul Reach", "of the Foul Reach", fx("extractionDrain", -0.2, { in: C })),
  bitterwell: scar("The Bitter Well", "of the Bitter Well", fx("bill", 0.08, { in: Y })),
  exiles: scar("The Exiles", "of the Exiles", fx("unityDrain", -0.2, { in: Y })),
  newcomers: gift("The Newcomers", "of the Newcomers", fx("unityDrain", 0.2, { in: Y })),
  shutgate: scar("The Shut Gate", "of the Shut Gate", fx("ideas", -0.2, { in: Y })),
  lostwell: scar("The Lost Well", "of the Lost Well", fx("appetite", 0.25, { in: Y })),
  oldcapital: scar("The Old Capital", "the Old", fx("luxuryGrowth", -0.5, { in: Y })),
  penitents: gift("The Penitents", "of the Penitents", fx("bill", -0.08, { in: Y })),
} satisfies Record<string, Legacy>;

/** `quiet` holds trouble off, `slack` halves output, `strike` stops Culture and `fine` adds a quarter to the bill, each for so many turns. */
export interface Answer {
  label: string; did: string; pay?: readonly ["grain" | "materials" | "gold", number]; halfBill?: boolean; bar?: number; downstream?: number;
  quiet?: number; slack?: number; strike?: number; fine?: number; leaves?: keyof typeof CARD_LEGACIES; /** Gives up its creed. */ leavesCreed?: boolean;
}
export interface Card { title: string; text: string; luxury?: number; /** Only where a creed is followed, and every time it grows this rich. */ creed?: boolean; answers: readonly [Answer, Answer] }
export const CARDS = {
  mine: { title: "A gallery has slumped", text: "There are men inside, and they are knocking.", answers: [
    { label: "Dig them out", did: "dug the men out", pay: ["materials", 20], bar: -15 }, { label: "Seal it and go on", did: "sealed the gallery and went on digging", quiet: 4, leaves: "sealedshift" }] },
  floodplain: { title: "White crust on the fields", text: "It is salt. The fields have been watered too long and rested too little.", answers: [
    { label: "Let them lie", did: "let the fields lie", bar: -25, slack: 2 }, { label: "Sow anyway", did: "sowed the salted fields anyway", quiet: 4, leaves: "saltfields" }] },
  canal: { title: "Silt has choked the channel", text: "The water is standing still, and it has begun to smell.", answers: [
    { label: "Call everyone to dig", did: "called everyone out to dig", pay: ["grain", 20], bar: -15 }, { label: "Flush it downstream", did: "flushed the silt downstream", quiet: 4, downstream: 10, leaves: "foulreach" }] },
  oasis: { title: "The well has gone brackish", text: "The camels refuse it. People are still drinking it.", answers: [
    { label: "Ration it", did: "rationed the water", bar: -20, slack: 2 }, { label: "Dig deeper", did: "dug deeper for sweeter water", quiet: 4, leaves: "bitterwell" }] },
  blood: { title: "Two families are at blood", text: "It began over a goat. Nobody remembers the goat.", answers: [
    { label: "Pay the blood-price", did: "paid the blood-price", pay: ["gold", 20], bar: -15 }, { label: "Exile the weaker one", did: "drove a family into the desert", quiet: 4, leaves: "exiles" }] },
  strangers: { title: "Strangers are camped at the gate", text: "They have children with them, and nothing to sell.", answers: [
    { label: "Let them in", did: "let the strangers in", bar: -25, leaves: "newcomers" }, { label: "Drive them off", did: "drove the strangers off", quiet: 4, leaves: "shutgate" }] },
  workshops: { title: "The workshops have stopped", text: "No hammer has fallen all morning. They want to be paid like the people they work for.", luxury: 30, answers: [
    { label: "Pay them", did: "paid the workshops", halfBill: true }, { label: "Refuse", did: "turned the workshops away", strike: 2 }] },
  garden: { title: "The rich want the common well", text: "It would look very well in a garden.", luxury: 50, answers: [
    { label: "Say no", did: "kept the common well", bar: -5 }, { label: "Say yes", did: "gave the common well away", bar: 5, leaves: "lostwell" }] },
  reformers: { title: "The faithful won’t come in", text: "They are praying outside the walls, where the ground is honest.", luxury: 50, creed: true, answers: [
    { label: "Give the gold away", did: "gave gold away at the gates", bar: -10 }, { label: "Silence them", did: "silenced the faithful, and the creed went with them", leavesCreed: true }] },
  preacher: { title: "A preacher calls the City rotten", text: "The crowd is bigger than yesterday's, and quieter.", luxury: 70, answers: [
    { label: "Listen", did: "listened to the preacher", bar: -10, leaves: "penitents" }, { label: "Throw the preacher out", did: "threw the preacher out", fine: 2 }] },
} satisfies Record<string, Card>;
