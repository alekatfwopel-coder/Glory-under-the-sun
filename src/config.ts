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
    costDivisor: 40, //       [spec]
    ideasPerLuxury: 1 / 20, // [guess] banked and shown, not spendable in this version
  },

  defund: {
    payShare: 0.25, //        [spec]
    cooldown: 5, //           [guess] turns before the toggle can be used again
    secessionChance: 0.5, //  [spec]  per turn, when even the 25% can't be paid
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

  trade: {
    surplusPerGold: 3, //     [prov]  grain or materials sold for 1 gold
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
    siteDefence: { settlement: 3, community: 5, city: 8 }, // [guess] before any garrison
    seizeUnityLoss: 0.3, //   [guess] share of army Unity lost taking a Settlement or Community
    seizedCommunityUnityLoss: 0.5, // [guess] share of its Unity a conquered Community loses
  },

  conquest: {
    occupyLuxuryLoss: 0.15, // [guess] "reduced a little"
    occupyUnityLoss: 1, //    [spec]  the army's Unity is destroyed
    sackLuxuryLoss: 1, //     [spec]
    sackUnityLoss: 0.2, //    [guess] "reduced a little"
    culturePerLuxury: 1, //   [guess] one payout function for both branches
    culturePerUnity: 0.1, //  [guess]
    repairTurns: 8, //        [guess] a wrecked City needs this many paid repairs
    repairCost: 10, //        [guess] materials each
    formerOwnerMaySack: false, // [guess] closes the secede-then-sack loophole
  },

  slots: {
    unlockAt: {
      settlement: [20, 60], // [guess] bar needed for the first and second slot
      community: [15, 50], //  [guess]
      city: [10, 40], //       [guess]
    },
    buildings: {
      deepworks: { tier: "settlement", good: "materials", cost: 25, growthMult: 1.5 }, //   [guess]
      tending: { tier: "settlement", good: "materials", cost: 25, growthMult: 0.5 }, //     [guess]
      sideworks: { tier: "settlement", good: "materials", cost: 30, sideShare: 0.3 }, //    [guess]
      companytown: { tier: "community", good: "materials", cost: 40, outputMult: 2 }, //    [guess]
      pridework: { tier: "community", good: "materials", cost: 40, growthMult: 1.5 }, //    [guess]
      barracks: { tier: "community", good: "materials", cost: 50, strengthMult: 1.5 }, //   [guess]
      austerity: { tier: "city", good: "materials", cost: 60, growthMult: 0.5, cultureMult: 0.85, ideasMult: 0.5 }, // [guess] restraint
      festival: { tier: "city", good: "materials", cost: 60, growthMult: 2 }, //            [guess] double-down
      monument: { tier: "city", good: "gold", cost: 200, cultureLump: 12 }, //              [guess]
    },
  },

  map: {
    radius: 6, //             [guess] 127 hexes
  },

  forecast: {
    wait: 5, //               [spec]  "advance now" against "wait 5 turns"
    outputWindow: 25, //      [guess] turns over which output is compared
    cityWindow: 50, //        [spec]
  },
} as const;
