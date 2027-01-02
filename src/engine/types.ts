import type { BUILDINGS, CARD_LEGACIES, CARDS } from "../buildings.ts";
import type { StoryId } from "../stories.ts";

export type Good = "grain" | "materials" | "gold";
export type Tier = "settlement" | "community" | "city";
export type SiteType = "mine" | "floodplain" | "canal" | "oasis";
export type Terrain = "sand" | "hills" | "river" | "mountain";
export type Personality = "builder" | "raider" | "balanced";
export type PeopleId = "qorridim" | "temeshti" | "ashuvari" | "kuhrazi" | "azgharid" | "jundari" | "farhavid" | "vasilarii" | "toghrani" | "nebhari" | "antheriad" | "zahrenid";
export type BuildingId = keyof typeof BUILDINGS;
export type CardId = keyof typeof CARDS;
/** A gift or scar is known by the building that left it, or by its own name if a trouble did. */
export type LegacyId = BuildingId | keyof typeof CARD_LEGACIES;
export type CustomBar = "extraction" | "unity" | "luxury";
/** An Idea. The first nine were the customs of earlier versions, and saves still call them that. The last twelve belong to one people each. */
export type CustomId = "fallow" | "wells" | "digging" | "guestright" | "bloodprice" | "sworn" | "granaries" | "simpletable" | "patronage"
  | "furnace" | "calendar" | "starroads" | "hillwatch" | "harvest" | "ancestors" | "writtenlaw" | "script" | "siegecraft"
  | "longride" | "bills" | "furrow" | "oath" | "barracks" | "shareout" | "ledgers" | "fire" | "muster" | "cord" | "charter" | "paper"
  | "castles" | "banking" | "post" | "fear";
/** An Idea somebody has thought of: who, where and when, and the other peoples who have taken it up since. */
export interface Invention { id: CustomId; by: number; site: HexKey; turn: number; takers: number[]; /** The half it was thought of in, on a map with two. */ side?: 0 | 1; /** Taught by this power, not thought of here. */ from?: Power; /** Nobody knows it any more. */ lost?: boolean }
/** A shared creed: who founded it, where, and the places of other peoples it has won so far. */
export interface Creed { name: string; by: number; site: HexKey; turn: number; won: HexKey[] }
export type TraitId =
  | "highrock" | "ruins" | "holyhill"
  | "copper" | "salt" | "marble" | "pitch" | "pigment" | "turquoise"
  | "cedar" | "clay" | "ford" | "pasture" | "spring" | "crossing" | "incense";
export type HexKey = string; // "q,r"
export type Goods = Record<Good, number>;

export interface Spot {
  type: SiteType;
  /** Oases with the same aquifer id share ground water. */
  aquifer?: number;
  /** Position along a canal; larger numbers are further downstream. */
  canal?: number;
  order?: number;
  /** What is special about the land. Maps from before the land round lack it. */
  traits?: TraitId[];
  /** Hard ground: dear to found, poor to work. */
  poor?: boolean;
}
export interface Hex { q: number; r: number; terrain: Terrain; spot?: Spot }
export interface GameMap {
  radius: number;
  hexes: Record<HexKey, Hex>;
  /** Ordered hex paths, for drawing. The river is one system and shares one flood. */
  rivers: HexKey[][];
  canals: HexKey[][];
  /** Hexes each canal had before anybody dug. Older maps lack it, and had 3. */
  canalStart?: number;
  starts: HexKey[][];
  /** Land for four or more is a wide rectangle: half its width and height in hexes. */
  wide?: { w: number; h: number };
  /** The half each player started in, 0 for the west and 1 for the east. */
  sides?: (0 | 1)[];
  /** Homes nobody started in, where a free City stands. */
  open?: HexKey[];
}

export interface Work { id: BuildingId; paid: number; cost: number; turns: number }

export interface Site {
  key: HexKey;
  name: string;
  type: SiteType;
  traits?: TraitId[];
  poor?: boolean;
  /** Share of the incense bonus worn away for good. */
  worn?: number;
  tier: Tier;
  /** Player index, or -1 for an independent City. */
  owner: number;
  /** Current tier's bar: Extraction, Unity or Luxury. */
  bar: number;
  /** Inherited bar still draining: Extraction in a Community, Unity in a City. */
  debt: number;
  /** What a Community holds against the garrison that took it. Slows Unity and drains as a debt does. */
  resent?: number;
  /** Granted to an army, which lives off it. It pays nothing and its Extraction climbs faster. */
  fief?: boolean;
  /** Founded outright as a Community: the turn from which it can advance. */
  rooted?: number;
  /** Obelisks raised from its Extraction. */
  obelisks?: number;
  /** Has a patron god from its first day as a Community. The tutorial's places have none. */
  god?: boolean;
  /** The creed it follows, by its place in the list. Without one it keeps its patron god. */
  creed?: number;
  /** How far each creed has got here, 0 to 100. */
  belief?: Record<number, number>;
  /** Turns left of holding to the old gods, and of a preacher's visit. */
  steadfast?: number; preached?: { creed: number; left: number };
  /** The temple of its god is being paid for. */
  temple?: boolean;
  /** Ideas its people know, and how far others have got in reaching it, 0 to 100. */
  knows?: CustomId[]; hears?: Partial<Record<CustomId, number>>;
  /** It has had the one great thought of its life. */
  thought?: boolean;
  /** Was ever besieged as a City. */
  besieged?: boolean;
  /** Turns at 100% that an Idea has held trouble off. */
  eased?: number;
  /** Consecutive turns spent at 100%. */
  trouble: number;
  /** Repairs or feud costs went unpaid last turn. */
  unpaid: boolean;
  /** Went without grain last turn. */
  hungry?: boolean;
  /** Finished buildings. */
  buildings: BuildingId[];
  /** Buildings on the way, with what has been paid of each. Older saves lack this and everything below it. */
  works?: Work[];
  /** What it may build in this tier, settled when it entered it. */
  offer?: BuildingId[];
  /** Upkeep went unpaid, so its buildings stand idle. */
  idle?: boolean;
  /** Great monuments raised here beyond the first. */
  monuments?: number;
  /** What earlier buildings and troubles left, and how strongly: the bar it advanced at, as a share of 100. */
  legacies?: { id: LegacyId; at: number }[];
  byname?: string;
  /** A trouble waiting for an answer, and the troubles already seen. */
  card?: { id: CardId | StoryId; turn: number };
  /** What happens here while it stays at 100: the open stories, how many chapters of each were put off (or settled),
   * turns until the next one, and the story about to end badly. */
  plot?: { open: { id: StoryId; at: number; settled?: boolean }[]; wait: number; ending?: StoryId };
  /** A bill made smaller by a crisis: the share taken off, and turns left. */
  relief?: { off: number; left: number };
  cards?: CardId[];
  /** Turns left without trouble, at half output, without Culture, and with a dearer bill. */
  quiet?: number; slack?: number; strike?: number; fine?: number;
  /** A bill put off: gold owed each turn, turns left, and the turn the lenders will listen again. */
  loan?: { each: number; left: number; ready: number };
  defunded: boolean;
  cooldown: number;
  /** How last turn's City bill was met. */
  lastPay: "full" | "lent" | "defunded" | "forced" | "unpaid" | null;
  /** Paid repairs still needed after a sack. */
  wreck: number;
  /** Set when a City secedes: this player may retake it but not sack it. */
  secededFrom: number | null;
  /** Food behind the walls, 0 to 1. Missing means full. */
  stores?: number;
  /** Just taken: it goes back to `from` unless an army stays there for `left` more turns. */
  held?: { from: number; left: number } | null;
  /** Turns until there is anything left to raid. */
  raided?: number;
  /** A besieger's offer waiting for an answer. */
  terms?: { army: number; kind: "tribute" | "yield"; turn: number } | null;
  /** Bought peace: this player may not attack here for a while. */
  truce?: { with: number; left: number } | null;
}

export interface Army {
  id: number;
  name: string;
  owner: number;
  home: HexKey;
  hex: HexKey;
  health: number; // 0..1
  unity: number; // 0..100
  moves: number;
  /** Settled on granted land: the Unity it brought there, and the most it regains at home. */
  granted?: number;
  /** Culture their songs will be worth once they are home. */
  won?: number;
  /** The place it is besieging. */
  siege?: HexKey | null;
  /** Beaten, or fresh from a host: it must go home before it joins another host or attacks. */
  spent?: "host" | "beaten" | null;
  /** Soldiers of a power, hired by their owner for gold. */
  hired?: Power;
  /** An invader, and what it came to do. Its owner is no player: -2 for the west, -3 for the east. */
  power?: Power; force?: number; bag?: Partial<Goods>;
  job?: { kind: "main" | "second" | "band" | "garrison"; target: number; took: number; most: number; camped?: number };
  /** Turns left of a blessing: it doesn't tire. */
  blessed?: number;
}

export interface Player {
  id: number;
  name: string;
  human: boolean;
  personality: Personality;
  goods: Goods;
  culture: number;
  cultureFromConquest: number;
  /** Where the rest came from, conquest aside. What is missing was made by Cities. Older saves lack it. */
  small?: { songs: number; kin: number; works: number };
  /** Learning in store. Called Ideas before those became things of their own. */
  ideas: number;
  /** Faith in store, and pilgrimages called so far. Older saves lack them. */
  faith?: number; pilgrimages?: number;
  /** The Ideas they live by, one for each bar. Older saves lack it. */
  customs?: CustomId[];
  /** Who they are, and so what they are good at. The tutorial and older saves have none. */
  people?: PeopleId;
  /** Gold promised to the envoy who is here this turn, already taken from the chest. */
  bid?: number;
  /** Ways out of a crisis already used. */
  ways?: Way[];
  alive: boolean;
}

export type EventKind =
  | "advance" | "found" | "trouble" | "flood" | "battle" | "occupy" | "sack"
  | "defund" | "secede" | "army" | "build" | "repair" | "hunger" | "custom" | "card" | "song" | "siege" | "raid" | "end" | "idea" | "faith" | "power";
export interface GameEvent { turn: number; kind: EventKind; players: number[]; hex?: HexKey; text: string;
  /** Figures in the text that can show their working: the words, and the tooltip behind them. */
  marks?: [string, string][] }

/** `sold` and `spent` are gold from selling and gold spent buying; `bills` is gold paid to Cities. */
export interface Flow { grown: number; eaten: number; spoiled: number; hungry: number; sold: number; spent: number; bills: number; gold: number }
export interface Stats {
  advances: { turn: number; owner: number; to: "community" | "city"; bar: number; type: SiteType }[];
  conquests: { turn: number; owner: number; from: number; kind: "seize" | "occupy" | "sack" | "raid" | "yield"; culture: number;
    /** For showing the working: the site, the Luxury destroyed, the Unity spent and the Unity before. Older saves lack these. */
    name?: string; luxury?: number; unity?: number; before?: number }[];
  secessions: { turn: number; owner: number }[];
  cityTurns: number[];
  forcedTurns: number[];
  unpaidTurns: number[];
  /** Running totals for each player, for the balance report. Older saves lack it. */
  flow?: Flow[];
}

export interface GameState {
  seed: number;
  rng: number;
  turn: number;
  map: GameMap;
  players: Player[];
  sites: Record<HexKey, Site>;
  armies: Army[];
  nextArmyId: number;
  events: GameEvent[];
  history: { culture: number[]; sites: number[] }[];
  stats: Stats;
  /** How flooded the market is: units sold and not yet absorbed. Below zero, units bought. Saves from before the market lack it. */
  market?: { grain: number; materials: number };
  /** Every Idea thought of so far, and every creed founded. Older saves lack them. */
  invented?: Invention[]; creeds?: Creed[]; powers?: Powers;
  over: boolean;
  winner: number | null;
}

/** Ways out when the treasury is empty. */
export type Way = "letGo" | "strip" | "levy" | "faithful" | "borrow";
/** The two powers beyond the map: 0 in the west, 1 in the east. */
export type Power = 0 | 1;
export type Prize = "trade" | "soldiers" | CustomId;
/** One visit by envoys, with every bid as it was opened. `rank` counts from 1, and is 0 for the dead. */
export interface Visit { turn: number; power: Power; bids: number[]; rank: number[]; change: number[]; winner: number | null; prize?: Prize }
/** Everything between the players and the two powers. Only matches of four or more have it. */
export interface Powers {
  /** Reputation, 0 to 100, by power and then by player. */
  rep: [number[], number[]];
  visits: Visit[];
  /** What the last winner enjoys from each power. */
  deals: [Deal | null, Deal | null];
  /** Gold lent in a crisis, by player. */
  loans: ({ power: Power; owed: number } | null)[];
  /** Whom each came for when they landed. Without targets their armies split up and raid. */
  landed?: [Landing, Landing];
}
export interface Deal { by: number; kind: "trade" | "soldiers"; hired: number }
export interface Landing { main: number | null; second: number | null; list: number[] }
export type Choice = "occupy" | "sack" | "raid";
export type Action =
  | { type: "advance"; site: HexKey }
  | { type: "found"; site: HexKey; as?: "community" }
  | { type: "grant"; army: number; site: HexKey }
  | { type: "obelisk"; site: HexKey }
  | { type: "build"; site: HexKey; building: BuildingId }
  | { type: "abandon"; site: HexKey; building: BuildingId }
  | { type: "answer"; site: HexKey; answer: 0 | 1 }
  | { type: "defund"; site: HexKey }
  | { type: "dig"; canal: number; to: HexKey }
  | { type: "bid"; gold: number }
  | { type: "prize"; power: Power; prize: Prize }
  | { type: "hire"; power: Power; site: HexKey }
  | { type: "repay" }
  | { type: "crisis"; way: Way; site?: HexKey }
  | { type: "sell"; good: "grain" | "materials"; amount: number }
  | { type: "buy"; good: "grain" | "materials"; amount: number }
  | { type: "think"; site: HexKey; id: CustomId }
  | { type: "custom"; id: CustomId }
  | { type: "copy"; site: HexKey; id: CustomId }
  | { type: "cleanse" | "preach" | "steadfast" | "creed" | "temple"; site: HexKey }
  | { type: "bless"; army: number }
  | { type: "pilgrimage" }
  | { type: "raise"; site: HexKey }
  | { type: "disband"; army: number }
  | { type: "move"; army: number; to: HexKey }
  | { type: "attack"; army: number; to: HexKey; choice: Choice; alone?: boolean }
  | { type: "besiege"; army: number; to: HexKey }
  | { type: "terms"; army: number; kind: "tribute" | "yield" }
  | { type: "reply"; site: HexKey; yes: boolean };
