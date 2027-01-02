import type { Answer, Card, CARD_LEGACIES } from "./buildings.ts";
import { CONFIG as C } from "./config.ts";

/**
 * What happens in a place that stays at 100. Each has three chapters. A chapter can be settled for gold,
 * which closes the story for good, or put off, which is cheap and lets the next, worse chapter come.
 * Put off the third and the story ends: the place advances whether you are ready or not, with a scar.
 */
export interface Story { name: string; tier: "settlement" | "community"; /** The land it belongs to. Without one it can happen anywhere. */ land?: string;
  chapters: readonly [Chapter, Chapter, Chapter]; end: string; scar: keyof typeof CARD_LEGACIES }
export interface Chapter { title: string; text: string; settle: [label: string, did: string]; putOff: [label: string, did: string, cost: Pick<Answer, "pay" | "slack" | "downstream" | "army">] }

const grain = (n: number) => ({ pay: ["grain", n] as const }), materials = (n: number) => ({ pay: ["materials", n] as const }), slack = (n: number) => ({ slack: n });

export const STORIES = {
  knocking: { name: "The knocking", tier: "settlement", land: "mine", scar: "sealedshift", end: "The hill sat down at noon, and took the mine with it.", chapters: [
    { title: "A gallery has slumped", text: "There are men inside, and they are knocking.", settle: ["Dig them out", "dug the men out"], putOff: ["Seal it and go on", "sealed the gallery and went on digging", materials(15)] },
    { title: "The knocking has not stopped", text: "It has been nine days. Nobody will work that side of the hill.", settle: ["Open it, and bury them well", "opened the gallery and buried the dead"], putOff: ["Tell everyone to sing louder", "told the miners to sing louder", slack(2)] },
    { title: "The old miners have packed their tools", text: "They won’t say why. They only keep looking at the roof.", settle: ["Prop the whole hill with cedar", "propped the hill with cedar"], putOff: ["Send the new ones down", "sent the new miners down", materials(60)] },
  ] },
  saltcrust: { name: "The white fields", tier: "settlement", land: "floodplain", scar: "saltfields", end: "At harvest there was nothing to cut but salt.", chapters: [
    { title: "White crust on the fields", text: "It is salt. The fields have been watered too long and rested too little.", settle: ["Dig drains", "dug drains under the fields"], putOff: ["Sow anyway", "sowed the salted fields anyway", grain(15)] },
    { title: "The barley came up white", text: "It is very beautiful. The goats won’t touch it.", settle: ["Cart in sweet silt", "carted in sweet silt"], putOff: ["Plant the far field twice", "planted the far field twice", slack(2)] },
    { title: "The farmers are selling the topsoil", text: "To each other, by the basket.", settle: ["Buy it back and spread it", "bought the topsoil back"], putOff: ["Look the other way", "looked the other way", grain(50)] },
  ] },
  stillwater: { name: "The still water", tier: "settlement", land: "canal", scar: "foulreach", end: "The ditch ran backwards for a day. Then it did not run at all.", chapters: [
    { title: "Silt has choked the channel", text: "The water is standing still, and it has begun to smell.", settle: ["Hire crews to dredge it", "had the channel dredged"], putOff: ["Flush it downstream", "flushed the silt downstream", { downstream: 10, pay: ["grain", 10] }] },
    { title: "The children have a fever", text: "They all drink from the same ditch. So does everybody else.", settle: ["Dig a clean cistern", "dug a clean cistern"], putOff: ["Boil it, and say nothing", "said nothing about the fever", grain(25)] },
    { title: "Somebody broke the sluice in the night", text: "Two villages blame each other. Both were holding hammers.", settle: ["Build a sluice for each", "built a sluice for each village"], putOff: ["Post guards on the ditch", "posted guards on the ditch", slack(3)] },
  ] },
  brackish: { name: "The brackish well", tier: "settlement", land: "oasis", scar: "bitterwell", end: "The caravans stopped coming. They had simply heard.", chapters: [
    { title: "The well has gone brackish", text: "The camels refuse it. People are still drinking it.", settle: ["Dig a new well", "dug a new well"], putOff: ["Sweeten it with dates", "sweetened the water with dates", grain(15)] },
    { title: "The palms are dying from the top", text: "The oldest woman here has seen this before. She won’t say how it ended.", settle: ["Bring water from the hills", "brought water down from the hills"], putOff: ["Cut the dead ones down", "cut the dead palms down", slack(2)] },
    { title: "Someone is selling water by the cup", text: "There is a queue.", settle: ["Buy the well for everyone", "bought the well for everyone"], putOff: ["Tax the queue", "taxed the queue", slack(3)] },
  ] },
  twobooks: { name: "The foreman’s two books", tier: "settlement", scar: "longsitting", end: "They left the tools in a neat pile and elected somebody.", chapters: [
    { title: "The foreman keeps two books", text: "One of them is for you.", settle: ["Pay what the other one says", "paid what the other book said"], putOff: ["Admire the handwriting", "admired the handwriting", materials(15)] },
    { title: "The workers have learned to count", text: "They started with their wages.", settle: ["Pay the difference", "paid the difference"], putOff: ["Send their teacher away", "sent the teacher away", slack(2)] },
    { title: "Nobody came to work", text: "They are sitting in the road, in rows. It is the neatest work they have ever done.", settle: ["Give them a share", "gave the workers a share"], putOff: ["Wait until they are hungry", "waited for the workers to get hungry", slack(3)] },
  ] },
  oldowners: { name: "The old owners", tier: "settlement", scar: "twohouseholds", end: "At dawn, half the village swore itself to the old family.", chapters: [
    { title: "The old owners have come back", text: "They have a clay tablet. It says this is their land, and it is very old.", settle: ["Buy the tablet", "bought the tablet"], putOff: ["Say you can’t read it", "claimed not to read the tablet", materials(15)] },
    { title: "There are forty of them now", text: "They have camped where the carts turn.", settle: ["Give them the north field", "gave the old owners the north field"], putOff: ["Take the carts the long way", "took the carts the long way round", slack(2)] },
    { title: "Your own people have read the tablet", text: "Some of them think it is a good tablet.", settle: ["Pay a judge both sides trust", "paid for an honest judge"], putOff: ["Drop the tablet", "dropped the tablet, twice", materials(60)] },
  ] },
  twobrothers: { name: "The two brothers", tier: "community", scar: "exiles", end: "Half the town left in the night, and took the gates with them.", chapters: [
    { title: "Two brothers are fighting over a well", text: "It is not a very good well.", settle: ["Dig a second well", "dug a second well"], putOff: ["Make them share it", "made the brothers share it", grain(15)] },
    { title: "One of them has been found in the well", text: "People have stopped drinking from it. Some have stopped speaking.", settle: ["Pay the blood-price", "paid the blood-price"], putOff: ["Call it an accident", "called it an accident", slack(2)] },
    { title: "His sons have come of age", text: "They have friends, and the friends have horses.", settle: ["Marry the two houses", "married the two houses"], putOff: ["Stand the army between them", "stood the army between the two houses", { army: 1 / 3, pay: ["grain", 40] }] },
  ] },
  strangers: { name: "The camp at the gate", tier: "community", scar: "shutgate", end: "One morning there were two towns, with a wall between them.", chapters: [
    { title: "Strangers are camped at the gate", text: "They have children with them, and nothing to sell.", settle: ["Build them houses", "built the strangers houses"], putOff: ["Feed them outside", "fed the strangers outside the wall", grain(15)] },
    { title: "The camp has a street now", text: "It has a baker, too. Theirs is better than yours.", settle: ["Give the street a name", "made the camp part of the town"], putOff: ["Shut the gate at dusk", "shut the gate at dusk", slack(2)] },
    { title: "Your children talk like them", text: "The grandmothers have noticed, and they have sharpened things.", settle: ["Feast both sides for a week", "feasted both sides for a week"], putOff: ["Let the grandmothers talk", "let the grandmothers talk", { army: 1 / 3, pay: ["grain", 40] }] },
  ] },
  cousins: { name: "A town of cousins", tier: "community", scar: "familytown", end: "They agreed on everything at last, and there was nobody left to tell.", chapters: [
    { title: "Everyone here is a cousin", text: "It was a joke, until somebody counted the marriages.", settle: ["Pay for weddings on the coast", "paid for weddings on the coast"], putOff: ["Stop counting", "stopped counting", grain(15)] },
    { title: "Only cousins sell in the market", text: "There is no law. The others just stopped coming.", settle: ["Open a second market", "opened a second market"], putOff: ["Call it tradition", "called it tradition", slack(2)] },
    { title: "They asked who your grandmother was", text: "At the gate. Of your own town.", settle: ["Buy every family a seat in council", "bought every family a seat in council"], putOff: ["Give them a good answer", "gave them a good answer", grain(60)] },
  ] },
} satisfies Record<string, Story>;
export type StoryId = keyof typeof STORIES;
export const STORY_IDS = Object.keys(STORIES) as StoryId[];

/** A chapter as a card: the first answer settles it, the second puts it off. */
export function chapterCard(id: StoryId, at: number): Card {
  const h = (STORIES[id] as Story).chapters[at], [label, did, cost] = h.putOff;
  return { title: h.title, text: h.text, answers: [{ label: h.settle[0], did: h.settle[1], pay: ["gold", C.stories.settle[at]] }, { label, did, ...cost }] };
}
