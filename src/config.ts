/**
 * Every tunable number in the game lives here.
 *
 * [spec]  = given by the design doc or the build prompt
 * [prov]  = provisional answer given in the build prompt, expected to change
 * [guess] = chosen while building; listed in ASSUMPTIONS.md
 */
export const CONFIG = {
  match: {
    turns: 100, //            [prov]  highest Culture after this many turns wins
    startingGoods: { grain: 40, materials: 60, gold: 60 }, // [guess]
    startingExtraction: 20, // [guess] so the first advance decision is live on turn 1
  },

  /** The debt system: one rule for every inherited or draining bar. */
  debt: {
    flushBase: 8, //          [spec]  flush per turn = flushBase × (1 − X / flushDivisor)
    flushDivisor: 200, //     [spec]
    suppressDivisor: 100, //  [spec]  growth multiplier = 1 − X / suppressDivisor
  },

  advance: {
    minimumBar: 20, //        [prov]  % on the current bar before a site may advance
  },

  extraction: {
    growth: 4, //             [spec]  per turn
    baseOutput: 10, //        [spec]  output = base × (1 + E/linear + E²/square)
    linear: 400, //           [spec]
    square: 8000, //          [spec]
  },

  pollution: {
    threshold: 80, //         [spec]
    cutPerPoint: 0.02, //     [spec]  each point above the threshold cuts neighbours 2%
    maxCut: 0.8, //           [guess] total cut from several polluters never exceeds this
    canalReach: 2, //         [guess] a canal pollutes this many hexes downstream
  },

  siteTypes: {
    mine: { good: "materials", sideGood: "gold", extractionGrowthMult: 1 }, //        [spec]
    floodplain: { good: "grain", sideGood: "materials", extractionGrowthMult: 1 }, // [spec]
    canal: { good: "grain", sideGood: "materials", extractionGrowthMult: 1.5 }, //    [spec] "fast growth"; 1.5 is a [guess]
    oasis: { good: "gold", sideGood: "grain", extractionGrowthMult: 1 }, //           [spec]
  },

  flood: {
    period: 8, //             [guess] turns between floods
    strengths: [15, 25, 35], // [guess] Extraction stripped by a low, normal or high flood
    chances: [0.25, 0.5, 0.25], // [guess]
  },

  aquifer: {
    seepPerPoint: 0.015, //   [guess] Extraction gained each turn per point on each other oasis
    maxSeepShareOfFlush: 0.5, // [guess] seepage can never cancel more than this share of a debt's flush
    cityCultureCutPerPoint: 0.001, // [guess] an oasis City loses 0.1% Culture per point on each other oasis
  },

  unity: {
    growth: 2, //             [prov]
    communityOutput: 5, //    [spec]  flat, original good
    armyUnlock: 5, //         [prov]
  },

  luxury: {
    growth: 1, //             [prov]  per turn, suppressed by inherited Unity [prov]
    culturePerLuxury: 1 / 10, // [spec]
    costOffset: 30, //        [spec]  gold per turn = L × (L + offset) / divisor
    costDivisor: 50, //       [spec] was 40; bills 20% lower since round 6, agreed with the designer
    ideasPerLuxury: 1 / 20, // [guess] Learning, spent on changing and copying Ideas
  },

  defund: {
    payShare: 0.2, //         [spec] was 0.25, lowered by the designer on 2027-01-02
    cooldown: 5, //           [guess] turns before the toggle can be used again
    secessionChance: 0.5, //  [spec]  per turn, when even that share can't be paid
  },

  /**
   * Ideas: lasting habits of a whole people. A place whose bar runs high thinks of one that suits its land,
   * and from there it travels to open places nearby. `born` is the land it comes to, `people` the only ones who
   * can think of it, and `want` how much each rival likes it: [builder, raider, balanced]. In an effect, `by`
   * is the share added to a figure, `grows` means it grows with the site's own bar, and `types` limits the land.
   * From the round 5 page. [prov]
   */
  customs: {
    swapCost: 10, //          Learning to change one you live by for another
    copyCost: 10, //          Learning to teach one to a second place
    thinkAt: { extraction: 90, unity: 70, luxury: 20 }, // the bar at which a place can have its great thought
    perTurn: 10, //           points a turn towards knowing an Idea, in a wholly open place with one neighbour living by it
    links: 2, //              neighbours that count
    reach: 3, water: 6, //    hexes an Idea or a creed crosses over land, and along the river and its canals
    luxuryPerHex: 20, //      a City reaches a hex farther for every this much Luxury
    crossing: 2, //           and a caravan crossing this many farther
    fame: { first: 0.2, more: 0.05 }, // Culture a turn for a birthplace once one other people has taken the Idea up, and for each after that
    fullAtLuxury: 50, //      growing effects are complete at this Luxury in a City, and at 100 elsewhere
    list: {
      fallow: { name: "Fallow Years", bar: "extraction", born: ["floodplain"], want: [1, 1, 1], effects: [{ on: "trouble", in: ["settlement"], by: -0.5 }] },
      wells: { name: "Shared Wells", bar: "extraction", born: ["canal", "oasis"], want: [1, 1, 1], effects: [{ on: "foul", in: ["settlement", "community"], by: -0.4, grows: true }] }, // grows with the Extraction doing the fouling
      digging: { name: "Deep Digging", bar: "extraction", born: ["mine"], want: [4, 3, 4], effects: [{ on: "output", in: ["settlement"], by: 0.2, grows: true }, { on: "extractionDrain", in: ["community"], by: -0.25 }] },
      furnace: { name: "Furnace Craft", bar: "extraction", born: ["mine"], want: [3, 3, 3], effects: [{ on: "sideGold", in: ["settlement"], by: 0.15, grows: true, types: ["mine"] }] },
      calendar: { name: "River Calendar", bar: "extraction", born: ["floodplain", "canal"], want: [3, 2, 3], effects: [{ on: "onFlood", in: ["settlement", "community"], by: 15, good: "grain", types: ["floodplain", "canal"] }] },
      starroads: { name: "Star Roads", bar: "extraction", born: ["oasis", "crossing"], want: [2, 2, 2], effects: [{ on: "foundReach", by: 1 }, { on: "foundPrice", by: -0.25 }] },
      guestright: { name: "Guest-Right", bar: "unity", born: ["canal", "oasis"], want: [4, 1, 3], effects: [{ on: "unityDrain", in: ["city"], by: 0.3 }] },
      bloodprice: { name: "Blood-Price", bar: "unity", born: ["floodplain", "oasis"], want: [1, 2, 1], effects: [{ on: "trouble", in: ["community"], by: -0.5 }] },
      sworn: { name: "Sworn Brothers", bar: "unity", born: ["mine", "pasture"], want: [1, 4, 2], effects: [{ on: "tiring", in: ["community"], by: -0.3, grows: true }] },
      hillwatch: { name: "Hill Watch", bar: "unity", born: ["mine", "highrock"], want: [3, 1, 3], effects: [{ on: "defence", in: ["community"], by: 0.25, grows: true }] },
      harvest: { name: "Shared Harvest", bar: "unity", born: ["floodplain", "canal"], want: [2, 3, 3], effects: [{ on: "armyUpkeep", in: ["settlement", "community", "city"], by: -0.5 }] },
      ancestors: { name: "Ancestor Songs", bar: "unity", born: ["holyhill", "ruins"], want: [3, 5, 4], effects: [{ on: "songs", in: ["settlement", "community", "city"], by: 1 }, { on: "festivals", in: ["community"], by: 1 }] },
      granaries: { name: "Public Granaries", bar: "luxury", born: ["floodplain", "canal"], want: [2, 2, 2], effects: [{ on: "appetite", in: ["city"], by: -0.3, grows: true }, { on: "defundShare", in: ["city"], by: -0.4 }] }, // 25% to 15%
      simpletable: { name: "The Simple Table", bar: "luxury", born: ["floodplain", "holyhill"], want: [0, 1, 0], effects: [{ on: "luxuryGrowth", in: ["city"], by: -0.25 }, { on: "ideas", in: ["city"], by: -0.5 }] },
      patronage: { name: "Patronage", bar: "luxury", born: ["mine", "oasis"], want: [5, 3, 5], effects: [{ on: "culture", in: ["city"], by: 0.2, grows: true }, { on: "bill", in: ["city"], by: 0.15, grows: true }] },
      writtenlaw: { name: "Written Law", bar: "luxury", born: ["canal", "clay"], want: [1, 1, 1], effects: [{ on: "secession", in: ["city"], by: -0.5 }] },
      script: { name: "Trading Script", bar: "luxury", born: ["oasis", "crossing"], want: [4, 4, 4], effects: [{ on: "sellPrice", by: 0.25 }] },
      siegecraft: { name: "Siege Craft", bar: "luxury", born: ["mine", "besieged"], want: [0, 5, 2], effects: [{ on: "hungrier", by: 0.3 }] },
      // Taught by the two powers to whoever bids highest, and never thought of here
      castles: { name: "Stone Castles", bar: "unity", power: 0, want: [4, 2, 4], effects: [{ on: "defence", in: ["community", "city"], by: 0.4 }] },
      banking: { name: "Banking", bar: "luxury", power: 0, want: [5, 4, 5], effects: [{ on: "bill", in: ["city"], by: -0.12 }] },
      post: { name: "The Mounted Post", bar: "extraction", power: 1, want: [1, 5, 3], effects: [{ on: "moves", by: 1 }] },
      fear: { name: "A Name of Fear", bar: "unity", power: 1, want: [0, 5, 3], effects: [{ on: "dread", by: 0.2 }] },
      // One for each people, which only they can think of
      longride: { name: "The Long Ride", bar: "unity", people: "qorridim", want: [2, 5, 4], effects: [{ on: "raiseHealth", in: ["community", "city"], by: 1 }] },
      bills: { name: "Bills of Exchange", bar: "luxury", people: "temeshti", want: [2, 2, 2], effects: [{ on: "buyPrice", by: -0.25 }] },
      furrow: { name: "The Long Furrow", bar: "extraction", people: "ashuvari", want: [3, 2, 3], effects: [{ on: "foulsFrom", in: ["settlement", "community"], by: 0.125 }] },
      oath: { name: "The Village Oath", bar: "unity", people: "kuhrazi", want: [2, 4, 2], effects: [{ on: "grace", in: ["community"], by: 5 }] },
      barracks: { name: "The Barracks School", bar: "luxury", people: "azgharid", want: [2, 4, 3], effects: [{ on: "cityDrill", in: ["city"], by: 25 }, { on: "garrisonDrain", in: ["city"], by: -0.5 }] },
      shareout: { name: "The Share-Out", bar: "unity", people: "jundari", want: [0, 5, 3], effects: [{ on: "raids", by: 0.5 }] },
      ledgers: { name: "The Ledger", bar: "luxury", people: "farhavid", want: [3, 2, 3], effects: [{ on: "buildCost", in: ["settlement", "community", "city"], by: -0.2 }, { on: "repairCost", in: ["city"], by: -0.2 }] },
      fire: { name: "Liquid Fire", bar: "luxury", people: "vasilarii", want: [3, 1, 2], effects: [{ on: "attackerLoss", in: ["city"], by: 0.5 }] },
      muster: { name: "The Muster Roll", bar: "unity", people: "toghrani", want: [2, 4, 3], effects: [{ on: "raiseCost", in: ["community", "city"], by: -0.5 }] },
      cord: { name: "Level and Cord", bar: "extraction", people: "nebhari", want: [4, 3, 4], effects: [{ on: "monumentCost", in: ["city"], by: -0.25 }, { on: "obeliskCost", in: ["settlement"], by: -0.25 }] },
      charter: { name: "The Founders’ Charter", bar: "extraction", people: "antheriad", want: [4, 3, 4], effects: [{ on: "foundStart", by: 15 }] },
      paper: { name: "Paper", bar: "luxury", people: "zahrenid", want: [3, 1, 3], effects: [{ on: "ideas", in: ["city"], by: 0.5, grows: true }, { on: "freeCopies", by: 1 }] },
    },
  },

  /** Faith: made by Communities, spent on the land, on armies and on creeds. From the round 5 page. [prov] */
  faith: {
    from: 30, perUnity: 1 / 50, // a Community makes Faith from this Unity, this much a turn for each point
    cleanse: { cost: 15, debt: 15 }, //      takes this much off a Community's inherited Extraction
    bless: { cost: 10, turns: 8 }, //        an army doesn't tire
    pilgrimage: { cost: 20, more: 10, culture: 3 }, // each one after costs `more` more
    preach: { cost: 10, turns: 10, times: 2 }, // a creed reaches one place this many times as fast
    steadfast: { cost: 10, turns: 10 }, //   a place holds to its old god
    found: { cost: 40, more: 10, unity: 80, holyhill: 0.5 }, // `more` for each creed already in the world
    /** The god a Community keeps until it takes up a creed. */
    patron: { name: "Its patron god", home: 0.2, within: 2, temple: { gold: 15, culture: 1 }, effects: [{ on: "unityGrowth", in: ["community"], by: 0.1 }, { on: "unityDrain", in: ["city"], by: -0.2 }] },
    creed: {
      name: "The shared creed", effects: [{ on: "unityDrain", in: ["city"], by: 0.25 }],
      perTurn: 10, //         points a turn towards converting, from a believing Community at 100 Unity
      foreign: 0.5, settled: 0.5, // at this speed into another people's place, and into one that already has a creed
      order: 1.1, //          strength of a host of believers, instead of war.hostOrder
      tiring: -0.5, //        they tire this much less
      kin: 20, //             Unity it costs an army to attack a place of its own creed
      emptyAt: 50, //         Luxury at which nothing is left of it
      convert: 1, //          Culture to the founder for each place won from another people
    },
  },

  /**
   * The peoples. Each leans into one bar and pays for it on a bar. Effects work like customs, for every site
   * of that people. The plain numbers beside them are rules of their own. `ai` shifts a rival's temper to suit
   * the people it leads: it changes what the rival chooses, never what it may do. All [guess], from AI matches.
   * Their words are in ui/peoples.ts, and the building each one alone can raise is in buildings.ts.
   */
  peoples: {
    qorridim: { name: "Clans of Qorridim", short: "Qorridim", effects: [{ on: "unityGrowth", in: ["community"], by: 0.25 }, { on: "unityDrain", in: ["city"], by: -0.5 }], ai: {} },
    temeshti: { name: "Merchant Princes of Temesh", short: "Temeshti", effects: [{ on: "luxuryGrowth", in: ["city"], by: 0.25 }], ai: {} },
    ashuvari: { name: "Land-Breakers of Ashuvar", short: "Ashuvari", effects: [{ on: "extractionGrowth", in: ["settlement"], by: 0.25 }, { on: "output", in: ["settlement"], by: 0.2, grows: true }, { on: "extractionDrain", in: ["community"], by: -0.25 }], ai: {} },
    kuhrazi: { name: "Highland Villages of Kuhraz", short: "Kuhrazi", effects: [{ on: "festivals", in: ["community"], by: 6 }, { on: "luxuryGrowth", in: ["city"], by: -0.25 }], ai: { maxCities: 4, settlementShare: 0.4 } },
    azgharid: { name: "Slave-Sultans of Azghar", short: "Azgharid", effects: [{ on: "garrisonDrain", in: ["city"], by: -1 }, { on: "cityPay", in: ["city"], by: 0.5 }], ai: {},
      bought: { gold: 60, health: 1, unity: 60 }, // an army raised in a City
      seizes: true }, // an unpaid army takes its City
    jundari: { name: "Conquerors of Jundar", short: "Jundari", effects: [], ai: { keepBias: 2, searchRange: 6, marchUnity: 40 },
      keepsUnity: 0.5, // share of its Unity an army keeps after taking a place. The rest turns against it there
      // In a City the rest is inherited Unity. In a Community it is resentment, which slows Unity and drains like a debt.
      // "debt" brings back the first rule: inherited Extraction, which also fouls the land.
      community: "resentment" as "resentment" | "debt",
      holdTurns: 2 }, // instead of war.holdTurns
    farhavid: { name: "Farhavid Vezierate", short: "Farhavid", effects: [], ai: {},
      spreads: { share: 0.25, within: 4 } }, // this much of the debt goes to sites near it still in the tier it left, when a site advances
    vasilarii: { name: "Old Empire of Vasilaros", short: "Vasilarii", effects: [], ai: {},
      capital: { luxury: 10, gold: 150 } }, // a fourth site, already a City, and savings to run it. Its slow Luxury is the `oldcapital` scar
    toghrani: { name: "Toghranid Sultanate", short: "Toghranid", effects: [], ai: {},
      grants: { growth: 2, most: 1 } }, // Extraction grows this many times as fast on granted land. `most` is for rivals only
    nebhari: { name: "God-Kings of Nebhar-Ta", short: "Nebhari", effects: [], ai: {},
      obelisk: { from: 60, bar: 40, materials: 40, culture: 6, less: 2 } }, // Extraction needed, Extraction spent, price, Culture, and how much less each further one gives
    antheriad: { name: "Colonists of Antheria", short: "Antheriad", effects: [{ on: "unityGrowth", in: ["community"], by: -0.25 }], ai: {},
      plants: { cost: 1.5, unity: 60, settle: 10 } }, // a Community can be founded outright, for this many times the price of a Settlement, it starts with this much Unity, and it needs this many turns before it can become a City
    zahrenid: { name: "Poet-Princes of Zahren", short: "Zahrenid", effects: [{ on: "unityGrowth", in: ["community"], by: -0.1 }], ai: {}, // the design had -0.25, which left rivals about 15% behind on Culture
      learns: { hears: 2, tells: 2, lives: 4 } }, // Ideas reach them, and leave them, this many times as fast. How many they live by
  },

  /**
   * What the land itself gives a place, for life. `worth` only orders them: better ones lie nearer the
   * middle, and rivals look for them. Effects follow the land page. [prov]
   * `fades` means in full on fresh ground and gone at 100, `from` that it starts at that much on the bar.
   */
  land: {
    others: 5, //             sites in each player's land, mines aside, that carry a trait
    doubleMines: 1, //        [guess] mines that also get one of the common traits
    crossingRange: 3, //      hexes around a caravan crossing that count
    incenseLimit: 60, //      Extraction above which incense trees are harmed
    incenseWear: 0.05, //     [guess] share of their bonus lost for good each turn above it
    traits: {
      highrock: { name: "High rock", found: ["mine", "floodplain", "canal", "oasis"], worth: 3, effects: [{ on: "extractionGrowth", in: ["settlement"], by: -0.25 }, { on: "defence", in: ["settlement", "community"], by: 0.5, grows: true }, { on: "defence", in: ["city"], by: 1, grows: true }, { on: "luxuryGrowth", in: ["city"], by: -0.25 }] },
      ruins: { name: "Old ruins", found: ["mine", "floodplain", "canal", "oasis"], worth: 3, effects: [{ on: "unityGrowth", in: ["community"], by: 0.25 }, { on: "monumentCulture", in: ["city"], by: 0.5, grows: true }] },
      holyhill: { name: "Holy hill", found: ["mine", "floodplain", "canal", "oasis"], worth: 3, effects: [{ on: "unityGrowth", in: ["community"], by: 0.25 }, { on: "unityDrain", in: ["city"], by: -0.2 }, { on: "pilgrims", in: ["city"], by: 0.1 }] },
      copper: { name: "Copper hills", found: ["mine"], worth: 3, effects: [{ on: "sideGold", in: ["settlement"], by: 0.6, fades: true }, { on: "army", in: ["city"], by: 0.25, grows: true }, { on: "bill", in: ["city"], by: -0.15, grows: true }] },
      salt: { name: "Salt pan", found: ["mine"], worth: 4, effects: [{ on: "sideGold", in: ["settlement", "community"], by: 0.3, grows: true }, { on: "output", in: ["settlement", "community"], by: -0.2 }, { on: "culture", in: ["city"], by: 0.2, grows: true }, { on: "luxuryGrowth", in: ["city"], by: 0.25 }] },
      marble: { name: "Marble face", found: ["mine"], worth: 2, effects: [{ on: "sideGold", in: ["settlement"], by: 0.5, from: 60 }, { on: "trouble", in: ["settlement"], by: 1 }, { on: "extractionDrain", in: ["community"], by: 0.8 }, { on: "monumentCost", in: ["city"], by: -0.4, grows: true }] },
      pitch: { name: "Pitch seep", found: ["mine"], worth: 1, effects: [{ on: "output", in: ["settlement", "community"], by: 0.4 }, { on: "extractionDrain", in: ["community"], by: -0.5 }, { on: "foul", in: ["settlement", "community"], by: 0.5 }, { on: "attackerLoss", in: ["city"], by: 0.5, grows: true }] },
      pigment: { name: "Pigment cliffs", found: ["mine"], worth: 5, effects: [{ on: "sideGold", in: ["settlement", "community"], by: 0.25, grows: true }, { on: "foulsFrom", in: ["settlement", "community"], by: -0.25 }, { on: "culture", in: ["city"], by: 0.25, grows: true }] },
      turquoise: { name: "Turquoise vein", found: ["mine"], worth: 6, effects: [{ on: "sideGold", in: ["settlement", "community"], by: 0.4, grows: true }, { on: "extractionGrowth", in: ["settlement"], by: 0.25 }, { on: "culture", in: ["city"], by: 0.3, grows: true }, { on: "bill", in: ["city"], by: 0.15, grows: true }] },
      cedar: { name: "Cedar stand", found: ["floodplain"], worth: 4, effects: [{ on: "sideMaterials", in: ["settlement", "community"], by: 0.3, grows: true }, { on: "extractionGrowth", in: ["settlement"], by: 0.25 }, { on: "buildCost", in: ["city"], by: -0.3, grows: true }, { on: "repairCost", in: ["city"], by: -0.3 }] },
      clay: { name: "Clay banks", found: ["floodplain", "canal"], worth: 2, effects: [{ on: "buildCost", in: ["settlement", "community"], by: -0.3, grows: true }, { on: "ideas", in: ["city"], by: 0.5, grows: true }] },
      ford: { name: "River ford", found: ["floodplain"], worth: 1, effects: [{ on: "extractionGrowth", in: ["settlement"], by: 0.25 }, { on: "defence", in: ["settlement", "community"], by: -0.25 }, { on: "ideas", in: ["city"], by: 0.5, grows: true }] },
      pasture: { name: "Horse pasture", found: ["floodplain", "oasis"], worth: 2, effects: [{ on: "tiring", in: ["community"], by: -0.5, grows: true }, { on: "garrisonDrain", in: ["city"], by: -0.4, grows: true }] },
      spring: { name: "Sweet spring", found: ["canal", "oasis"], worth: 3, effects: [{ on: "extractionDrain", in: ["community"], by: 0.25 }, { on: "bill", in: ["city"], by: -0.15, grows: true }] },
      crossing: { name: "Caravan crossing", found: ["oasis"], worth: 6, effects: [{ on: "crossing", in: ["settlement", "community"], by: 2, grows: true, cap: 10 }, { on: "crossing", in: ["city"], by: 2, grows: true, cap: 15 }] },
      incense: { name: "Incense trees", found: ["oasis"], worth: 5, effects: [{ on: "output", in: ["settlement", "community"], by: 0.4, grows: true, wears: true }, { on: "unityDrain", in: ["city"], by: 0.25 }] },
      // The first copper, marble and pitch. To bring them back, swap these in for their namesakes above, and
      // restore their cityPull (copper -5, no marble or pitch) and their words in ui/land.ts.
      // copper: { name: "Copper hills", found: ["mine"], worth: 3, effects: [{ on: "sideGold", in: ["settlement", "community"], by: 0.2, grows: true }, { on: "army", in: ["city"], by: 0.25, grows: true }] },
      // marble: { name: "Marble face", found: ["mine"], worth: 2, effects: [{ on: "output", in: ["settlement", "community"], by: 0.3, grows: true }, { on: "trouble", in: ["settlement"], by: 1 }, { on: "monumentCost", in: ["city"], by: -0.4, grows: true }] },
      // pitch: { name: "Pitch seep", found: ["mine"], worth: 1, effects: [{ on: "output", in: ["settlement", "community"], by: 0.3, grows: true }, { on: "foul", in: ["settlement", "community"], by: 0.5 }, { on: "attackerLoss", in: ["city"], by: 0.5, grows: true }] },
    },
  },

  /** The late way in: poor spots nobody sees until they have nothing better in reach. [prov] */
  hardGround: {
    spots: ["oasis", "oasis"], // in each player's land. Dry wells only: a played-out mine could never earn back the materials it costs
    costMult: 2,
    output: 0.6,
  },

  /** Trouble at 100% on a capped bar. n = consecutive turns spent there. */
  threshold: {
    costBase: 2, //           [guess] cost = base + perTurn × n (materials, or grain in Communities)
    costPerTurn: 2, //        [guess]
    outputCutPerTurn: 0.05, // [guess] output lost, × n
    maxOutputCut: 0.9, //     [guess]
    unpaidExtraCut: 0.25, //  [guess] additional output lost the turn after repairs go unpaid
    armyDamagePerTurn: 0.02, // [guess] Communities: feuds cost the army this much health × n
  },

  founding: {
    baseCost: 30, //          [guess] materials
    costPerOwnedSite: 10, //  [prov]  the stand-in brake on sprawl
    range: 3, //              [guess] hexes from a site you own
  },

  /** One market for everybody. Selling lowers a good's price, buying raises it, and it drifts back. */
  trade: {
    surplusPerGold: 3, //     [prov]  grain or materials sold for 1 gold, at the normal price
    halving: 300, //          [guess] the price halves for every this many sold, and doubles for every this many bought
    recovery: 0.2, //         [guess] share of that change undone each turn
    buyMarkup: 2, //          [guess] buying costs this many times the selling price
    lot: 3, //                [guess] smallest amount to trade
  },

  /** Who eats, and what hunger does. */
  food: {
    community: 2, //          [guess] grain a turn
    cityBase: 3, //           [guess] grain a turn for a City = base + Luxury² / luxurySquare
    luxurySquare: 400, //     [guess]
    hungryCulture: 0.5, //    [guess] share of its Culture a hungry City still makes
    storeLimit: 100, //       [guess] grain above this spoils
    spoilage: 0.05, //        [guess] share of the excess lost each turn
  },

  army: {
    baseStrength: 10, //      [guess]
    unityLinear: 800, //      [prov]  multiplier = 1 + U/linear + U²/square
    unitySquare: 16000, //    [prov]
    raiseCost: 25, //         [guess] grain in a Community, gold in a City
    startHealth: 0.5, //      [guess]
    healPerTurn: 0.1, //      [guess] while at home
    unityPerTurnAtHome: 10, // [guess] catches up with the home Community's Unity
    moves: 2, //              [guess] hexes per turn
    grainUpkeep: 3, //        [guess] Community armies
    cityPayBase: 3, //        [guess] City armies: gold = base + perLuxury × Luxury
    cityPayPerLuxury: 0.2, // [guess]
    unfedDamage: 0.2, //      [guess] health lost per turn without grain
    attritionPerHex: 0.015, // [guess] health lost per turn per hex from home, at zero Unity
    tirelessUnity: 90, //     [guess] at this Unity an army campaigns indefinitely
  },

  combat: {
    luck: 0.15, //            [guess] each side's strength varies by up to this share
    lossExponent: 1.5, //     [guess] winner's losses = (loser / winner) ^ exponent × lossScale
    lossScale: 0.6, //        [guess]
    siteDefence: { settlement: 17, community: 19, city: 20 }, // [guess] before any garrison; the strongest lever on the triangle. Started at 12, 14 and 15
    seizeUnityLoss: 1, //     [guess] taking a Settlement or Community costs the same as Occupy
    seizedCommunityUnityLoss: 0.5, // [guess] share of its Unity a conquered Community loses
  },

  /** Round 3. All [guess], tuned in AI matches. */
  war: {
    raidDefence: 0.75, //     share of a site's own defence that meets a raid
    raidOutputTurns: 3, //    loot, in turns of the site's output
    raidCityGold: 0.8, //     loot from a City, in gold for each point of Luxury
    raidBar: 10, //           taken off a raided site's bar; a City loses raidLuxury
    raidLuxury: 4,
    raidUnityLoss: 0.15,
    raidRest: 6, //           turns before the same site is worth raiding again
    hostOrder: 0.9, //        strength kept when several armies fight as one
    siegeQuarrel: 4, //       Unity each besieger loses a turn for each army beyond the first
    hostQuarrel: 8, //        Unity each army loses in a fight for each army beyond the first
    beatenLoss: 0.35, //      health a beaten army loses,
    beatenPerHex: 0.05, //    and more for each hex from home
    scatterBelow: 0.12, //    an army left with less than this is gone
    camp: 0.4, //             besiegers fight this much better from behind their own ditch
    hill: 0.25, //            defenders on hills
    river: -0.15, //          attackers coming at a river hex from dry land
    holdTurns: 5, //          an army must stay this long in a place it took
    wallsMost: 1.2, //         land, buildings and memories together add at most this share to a site's walls,
    wallsLeast: -0.6, //      and take away at most this
    wallsEmpty: 0.35, //       share of its defence a starved place keeps
    storesCity: 0.06, //      share of stores eaten each turn of siege in a City,
    storesPerLuxury: 0.002, // and more for each point of Luxury
    storesCommunity: 0.1, //  the same in a Community,
    storesPerUnity: -0.0005, // and less for each point of Unity
    storesGarrison: 0.04, //  and more for an army inside
    storesRefill: 0.15,
    siegeUnity: 5, //         Unity a besieger loses each turn
    siegeCulture: 0.5, //     Culture a besieged City still makes
    tributeBills: 3, truceTurns: 12,
    yieldUnityLoss: 0.5,
    kinds: { // all grow with the army's Unity
      sappers: 0.5, // stores fall faster
      levy: 0.25, levyTiring: 0.5, // stronger, and tires faster
      barge: 0, // no river penalty
      camel: -0.5, // tires less
      riders: 0.2, // stronger in open sand, and a hex faster
    },
  },

  conquest: {
    occupyLuxuryLoss: 0.15, // [guess] "reduced a little"
    occupyUnityLoss: 1, //    [spec]  the army's Unity is destroyed
    sackLuxuryLoss: 1, //     [spec]
    sackUnityLoss: 0.2, //    [guess] "reduced a little"
    culturePerLuxury: 1, //   [guess] one payout function for both branches
    culturePerUnity: 0.1, //  [guess]
    sackPayout: 2, //         [guess] a sack pays this many times over (was 1)
    repairTurns: 8, //        [guess] a wrecked City needs this many paid repairs
    repairCost: 10, //        [guess] materials each
    formerOwnerMaySack: false, // [guess] closes the secede-then-sack loophole
    formerOwnerPayout: false, // [guess] no Culture for retaking a City that seceded from you
  },

  slots: {
    unlockAt: {
      settlement: [20, 60], // [guess] bar needed for each slot
      community: [15, 50], //  [guess]
      city: [10, 30, 50], //   [guess]
    },
    /** What each site is offered: so many from its own land and from any land, or so many from each family. */
    offer: { own: 3, any: 1, family: 1 }, // [guess]
    upkeep: { settlement: 0, community: 1, city: 2 }, // [guess] materials a turn for each finished building
    monumentAgain: 0.5, //     [guess] each further great monument costs this much more, where they can repeat
    guardRange: 2, //          [guess] hexes that Signal Fires watch over
    supplyRange: 3, //         [guess] hexes a Supply Track makes cheaper to found in
    dryCost: 3, //             [guess] grain a turn for Terraced Gardens with no aquifer to draw on
    lender: { turns: 5, rest: 10 }, // [guess] a bill put off is repaid over so many turns, and the lenders listen again after so many
  },

  /** Troubles that ask for a choice. The cards themselves are in buildings.ts. */
  /** Three stories open when a place reaches 100, and every few turns one of them moves on. Their words are in stories.ts. [prov] */
  stories: { open: 3, every: 5, settle: [40, 90, 160], // gold that closes a story at its first, second and third chapter
    calm: 4, putOff: [4, 3, 0] }, // turns without trouble after settling, and after putting off each chapter
  /** A canal starts this long and can be dug on from its end. Each further hex of the same canal costs `more` times the last. [prov] */
  digging: { start: 2, gold: 80, materials: 40, more: 1.5 },
  /** Ways out when the gold can't cover the Cities, each once in a match. [prov] */
  /** Two powers beyond the map, in matches of four or more. All [guess], tuned in rival matches. */
  powers: {
    visits: { first: 5, every: 5, last: 50 }, // an envoy every five turns, from the west and the east in turn
    rep: { start: 40, drift: 0.5, top: 20, good: 8, bottom: -10 },
    least: 10, //              gold: the smallest bid that counts
    sell: 0.25, //             west, trade: everything sells for this much more
    moves: 1, //               east, trade: every army marches this much farther
    hire: { gold: 120, pay: 15, most: 2, unity: 60 },
    choose: 2, //              turns the winner has to pick a prize
    kinds: { // as invaders, and as hired soldiers
      castle: { siege: 0.3, moves: 2 }, // stronger against places
      steppe: { open: 0.3, moves: 4 }, //  stronger in the open
    },
    dislike: { rep: 0.6, rich: 30, near: 10, far: -15, clear: 10 }, // `clear`: how far ahead of the third to be singled out
    loan: { gold: 250, owed: 350, rep: -30 },
    signs: 50, lands: 60, ends: 80,
    west: { main: 1.3, second: 0.8, band: 0.5, garrison: 0.35, takes: [1, 1], waits: 3, camps: 7, storms: 0.8 },
    east: { main: 1.2, second: 0.7, band: 0.5, garrison: 0, takes: [2, 1], waits: 0, camps: 0, storms: 0.55 },
    floor: 14, //              no main army is weaker than this, however weak the half it lands in
    helpSong: 2, //            Culture for beating an invader who came for somebody else, once the army is home
  },

  crisis: {
    letGo: { off: 0.25, turns: 10 }, //       one City goes free, and the others cost this much less for a while
    strip: { share: 0.5, gold: 8 }, //        one City loses this share of its Luxury, for this much gold a point
    levy: { gold: 200, extraction: 15, unity: 15 }, // added in every Settlement, lost in every Community
    faithful: { faith: 30, off: 0.5, turns: 5 }, // Cities of your own creed
  },
  cards: {
    fine: 0.25, //            [guess] added to the bill after a preacher is thrown out
    slack: 0.5, //            [guess] output while a field rests or a well is rationed
  },

  /** Small ways to score. Cities stay the main source. */
  scoring: {
    /** Culture when an army comes home singing: the best thing it did on that campaign. */
    songs: { raid: 0.5, field: 1, seize: 1, city: 3 }, // [guess]
    kinFrom: 50, //           [guess] Unity from which a Community's festivals make Culture
    kinMost: 0.15, //         [guess] Culture a turn at 100 Unity
  },

  map: {
    radius: 6, //             [guess] 127 hexes
    /** Land for 4, 6 or 8 players. */
    big: {
      home: 7, //             [guess] hexes across for each home; with eight there are four homes side by side
      rows: 8, //             [guess] rows north and south of the middle one
      north: 5, //            [guess] how far from the middle row a home lies
      openCity: 35, //        [guess] Luxury of the free City in a home nobody took
      uneven: 0.1, //         how much better the best home may be than the worst,
      moves: 8, //            how many outlying mines may be moved to get there,
      tries: 200, //          and how many maps to draw before settling for the evenest so far
    },
  },

  /**
   * AI personalities. These change only what a rival chooses to do: every rival plays by the
   * same rules as the player, through the same actions, with no bonuses. All [guess].
   */
  ai: {
    /** Gold a rival offers an envoy, as a share of what it has beyond its next five turns of bills. */
    bids: { builder: 0.1, raider: 0.05, balanced: 0.07, hated: 1.8, wanted: 1.6, most: 400 },
    builder: {
      extractionTarget: 55,     // advance a Settlement at this Extraction
      unityTarget: 75,          // advance a Community at this Unity
      settlementShare: 0.6,     // keep at least this share of sites as Settlements
      keepMines: 1,             // working mines to keep, short of serious trouble
      oasisPatience: 0,         // extra Extraction it waits for before giving up a gold source
      maxCities: 9,             // won't choose to found more than this
      lookahead: 40,            // turns ahead it checks a new City's bill against its gold
      armyShare: 1,             // share of Communities and Cities that keep an army
      attackChance: 0.75,        // only attack at or above this chance to win
      rescueChance: 0.7,       // but to save a besieged place it will take odds like these
      searchRange: 0,           // how far from home it looks for victims
      marchUnity: 100,          // Unity an army needs before leaving on campaign
      sackBias: 0.5,            // above 1 prefers Sack, below 1 prefers Occupy
      keepBias: 1, raidBias: 0,
      goldNeed: 0.25,           // the mix of sites it wants
      grainNeed: 0.25,
      materialsNeed: 0.35,
    },
    raider: {
      extractionTarget: 35,
      unityTarget: 40,
      settlementShare: 0.3,
      maxCities: 1,
      keepMines: 2,
      oasisPatience: 35,
      lookahead: 40,
      armyShare: 1,
      attackChance: 0.62,
      rescueChance: 0.45,
      searchRange: 9,
      marchUnity: 20,
      sackBias: 4,
      keepBias: 0.7, raidBias: 0.7,
      goldNeed: 0.25,
      grainNeed: 0.4,
      materialsNeed: 0.35,
    },
    balanced: {
      extractionTarget: 55,
      unityTarget: 55,
      settlementShare: 0.5,
      maxCities: 3,
      keepMines: 1,
      oasisPatience: 0,
      lookahead: 60,
      armyShare: 1,
      attackChance: 0.65,
      rescueChance: 0.4,
      searchRange: 2,
      marchUnity: 10,
      sackBias: 1.3,
      keepBias: 1.2, raidBias: 0.4,
      goldNeed: 0.35,
      grainNeed: 0.25,
      materialsNeed: 0.33,
    },
    landPull: 0.35, //        how much it wants a trait, for each point of the trait's worth
    digBefore: 25, //         [guess] digs canals only with more turns left than this
    letGoBefore: 15, //       [guess] lets a City go only with more turns left than this
    creedBefore: 20, // turns that must be left for a creed to be worth founding
    roughReturn: 1.3, //      founds on hard ground only if it should earn this many times what its price would sell for
    /** How many points sooner it hurries a place with this land towards being a City, or later if below zero. */
    cityPull: { pigment: 25, turquoise: 20, salt: 20, holyhill: 10, highrock: 10, spring: 10, copper: 20, marble: -30, pitch: 10, crossing: -20, incense: -10 } as Partial<Record<string, number>>,
    wantAtLeast: 2, //        builds nothing it likes less than this (see `want` in buildings.ts)
    payback: { settlement: 4, community: 6, city: 10 }, // turns of use it wants from a building once it stands
    foundFirst: 0.5, //       share of a new site's price it keeps back before building, while there is land to take
    foodAhead: 15, //         turns of City growth it allows for when it judges its grain
    farmsWanted: 15, //       keep every farm while grain grows by less than this a turn
    farmsNeeded: 5, //        and look for more while it grows by less than this
    farmPull: 0.25, //        how much more it then wants new farms
    dumpLimit: 0.6, //        won't push a price below this share of normal, unless gold is short
    keepSettlements: 4, //     never thin out working Settlements below this
    keepWorking: { grain: 1, gold: 2 }, // Settlements of each good to keep, short of serious trouble
    reserve: { grain: 30, materials: 30 }, // kept back before selling surplus
  },

  forecast: {
    wait: 5, //               [spec]  "advance now" against "wait 5 turns"
    outputWindow: 25, //      [guess] turns over which output is compared
    cityWindow: 50, //        [spec]
  },
} as const;
