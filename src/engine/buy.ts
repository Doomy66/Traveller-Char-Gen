import { ITEMS, itemStatChanges, SHOP_ITEMS, type Item } from "../rules/equipment";
import { expertCalled, expertDetail, expertName } from "../rules/expert";
import type { Stat } from "../rules/types";
import { augmentableSkills, hasSkillAugmentation, SKILL_AUGMENTATION, skillAugmentationName, type Possession, type Traveller } from "./character";

/**
 * Buying and selling gear and augments for a finished sheet, with its cash,
 * while it is edited (CharSpec 14.5). An augment that improves a characteristic
 * changes it as it is fitted, and may take it above the species maximum
 * (CRB p106). A higher level of a characteristic augment replaces the lower
 * one already fitted, adding the difference; it costs its full price.
 */

/** A purchase made while editing, with what it changed, so Return can undo exactly that. */
export interface Purchase {
  p: Possession;
  cost: number;
  /** The changes made to characteristics, as made (after any cap or floor). */
  stats: Partial<Record<Stat, number>>;
  /** The lower level it replaced, where that was among the possessions, and its own purchase if it was bought while editing. */
  replaced?: { p: Possession; at: number; was?: Purchase };
}

const baseName = (i: Item) => i.name.replace(/ \([^)]*\)$/, "");
const level = (i: Item) => Math.max(0, ...itemStatChanges(i).map((c) => Math.abs(c.by)));

/** The levels of a characteristic augment, as items: the three Strength Augmentations. Just the item itself for one without levels. */
function levels(i: Item): Item[] {
  if (!itemStatChanges(i).length) return [i];
  return ITEMS.filter((x) => x.category === i.category && baseName(x) === baseName(i) && itemStatChanges(x).length);
}

/** The level of this characteristic augment already fitted, if any: Strength Augmentation (STR +1) when buying STR +2. */
export function fittedLevel(t: Traveller, i: Item): { item: Item; p: Possession } | undefined {
  if (!itemStatChanges(i).length) return undefined;
  for (const x of levels(i)) {
    const p = t.possessions.find((q) => q.name === x.name);
    if (p) return { item: x, p };
  }
  return undefined;
}

/** What buying it would do to each characteristic it changes, from the level already fitted, after caps. */
function changes(t: Traveller, i: Item): Partial<Record<Stat, number>> {
  const from = fittedLevel(t, i)?.item;
  const out: Partial<Record<Stat, number>> = {};
  for (const c of itemStatChanges(i)) {
    const now = t.stats[c.stat];
    if (now === undefined) continue;
    const had = from ? (itemStatChanges(from).find((x) => x.stat === c.stat)?.by ?? 0) : 0;
    let to = now + c.by - had;
    if (c.max !== undefined) to = Math.min(to, Math.max(c.max, now));
    to = Math.max(0, to);
    if (to !== now) out[c.stat] = to - now;
  }
  return out;
}

/** Why the Traveller cannot buy it to any purpose, whatever it costs, or undefined. */
export function cannotBuy(t: Traveller, i: Item): string | undefined {
  if (i.id === "skill-augmentation") {
    if (hasSkillAugmentation(t)) return "You can have only one skill augmentation";
    if (!augmentableSkills(t).length) return "No skill to fit it to";
    return undefined;
  }
  const cs = itemStatChanges(i);
  if (!cs.length) return undefined;
  const fitted = fittedLevel(t, i);
  if (fitted && level(fitted.item) >= level(i)) return fitted.item === i ? "Already fitted" : `${fitted.item.name} is fitted already`;
  if (cs.every((c) => t.stats[c.stat] === undefined)) return `No ${cs.map((c) => c.stat).join(" or ")} to change${cs.some((c) => c.stat === "PSI") ? ": never tested for psionics" : ""}`;
  if (!Object.keys(changes(t, i)).length) return `No gain: ${cs.map((c) => `${c.stat} ${t.stats[c.stat]}`).join(", ")} already`;
  return undefined;
}

/** What buying it would replace, for the button: "Replaces Strength Augmentation (STR +1)". */
export function replaces(t: Traveller, i: Item): string | undefined {
  const f = fittedLevel(t, i);
  return f && f.item !== i ? f.p.name : undefined;
}

/** The level of an Expert program in the lists, which is sold for one skill (rules/expert.ts); 0 for anything else. */
export const expertLevel = (i: Item): number => Number(/^expert-([123])$/.exec(i.id)?.[1] ?? 0);

/** The possession an item is once bought; `skill`, the one a Skill Augmentation or an Expert program is for. */
export function asPossession(i: Item, skill: string | undefined, source: string): Possession {
  const n = expertLevel(i);
  if (skill && i.id === "skill-augmentation") return { name: skillAugmentationName(skill), detail: `DM+1 with ${skill}`, cost: i.cost, source };
  if (skill && n) return { name: expertName(n, skill), detail: expertDetail(n, skill), cost: i.cost, source };
  return { name: i.name, cost: i.cost, source, ...(i.stats ? { detail: i.stats } : {}), ...(i.skill ? { skill: i.skill } : {}) };
}

/**
 * Buy it: pay from cash, add it to the possessions, fit it. A Skill
 * Augmentation or an Expert program needs the skill it is for. The purchase goes on the end of
 * `bought`; a lower level it replaces is taken off, with its purchase if it
 * is in `bought`, kept so Return can put both back.
 */
export function buyItem(t: Traveller, i: Item, o: { skill?: string; source: string }, bought: Purchase[]): Purchase {
  const p = asPossession(i, o.skill, o.source);
  const stats = changes(t, i);
  const fitted = fittedLevel(t, i);
  let replaced: Purchase["replaced"];
  if (fitted && fitted.item !== i) {
    const at = t.possessions.indexOf(fitted.p);
    t.possessions.splice(at, 1);
    const n = bought.findIndex((x) => x.p === fitted.p);
    const was = n >= 0 ? bought.splice(n, 1)[0] : undefined;
    replaced = { p: fitted.p, at, ...(was ? { was } : {}) };
  }
  for (const [s, d] of Object.entries(stats) as [Stat, number][]) t.stats[s] = t.stats[s]! + d;
  t.possessions.push(p);
  t.cash -= i.cost;
  const x: Purchase = { p, cost: i.cost, stats, ...(replaced ? { replaced } : {}) };
  bought.push(x);
  return x;
}

/** Return it: refund the price, take it off, undo what it did to characteristics and put back what it replaced. */
export function returnItem(t: Traveller, x: Purchase, bought: Purchase[]): void {
  const n = bought.indexOf(x);
  if (n >= 0) bought.splice(n, 1);
  const at = t.possessions.indexOf(x.p);
  if (at >= 0) t.possessions.splice(at, 1);
  for (const [s, d] of Object.entries(x.stats) as [Stat, number][]) if (t.stats[s] !== undefined) t.stats[s] = Math.max(0, t.stats[s]! - d);
  t.cash += x.cost;
  if (x.replaced) {
    t.possessions.splice(Math.min(x.replaced.at, t.possessions.length), 0, x.replaced.p);
    if (x.replaced.was) bought.push(x.replaced.was);
  }
}

/** A possession sold or taken off while editing, so Undo can put it back. */
export interface Gone {
  p: Possession;
  /** Where it was among the possessions. */
  at: number;
  /** What it was sold for; 0 if it was only taken off. */
  got: number;
  /** Its purchase, if it was bought while editing. */
  was?: Purchase;
}

/** What has been bought and sold since the sheet was opened to edit. */
export interface KitEdits {
  bought: Purchase[];
  gone: Gone[];
}

const BY_NAME = new Map(SHOP_ITEMS.map((i) => [i.name.toLowerCase(), i]));

/** The item in the lists that a possession is, by its name, wherever it came from. Undefined for anything else. */
export function itemOf(p: Pick<Possession, "name">): Item | undefined {
  // "Expert/2 (Medic)", with no detail after it.
  const e = expertCalled(p.name);
  if (e && p.name === expertName(e.level, e.skill)) return BY_NAME.get(`expert/${e.level}`);
  // "Skill Augmentation (Pilot)": the skill, and nothing after it.
  return BY_NAME.get(p.name.toLowerCase().replace(/^skill augmentation \([^()]+\)$/, SKILL_AUGMENTATION.toLowerCase()));
}

/** What it sells for: half its price (CRB p97), as in TravellerOne. Undefined for an augment, which is part of them, and for what the lists have no price for. */
export function salePrice(p: Possession): number | undefined {
  const i = itemOf(p);
  return i && i.category !== "augment" && i.cost >= 2 ? Math.floor(i.cost / 2) : undefined;
}

/** Take a possession off the sheet, sold for `got` or for nothing. Characteristics stay as they are. */
export function takeOff(t: Traveller, p: Possession, got: number, bought: Purchase[], gone: Gone[]): void {
  const at = t.possessions.indexOf(p);
  if (at < 0) return;
  t.possessions.splice(at, 1);
  t.cash += got;
  const n = bought.findIndex((x) => x.p === p);
  const was = n >= 0 ? bought.splice(n, 1)[0] : undefined;
  gone.push({ p, at, got, ...(was ? { was } : {}) });
}

/** Why what was sold or taken off cannot be put back, or undefined. */
export function cannotUndo(t: Traveller, g: Gone): string | undefined {
  if (g.got && g.got > t.cash) return "What it was sold for has been spent";
  const i = itemOf(g.p);
  if (i?.id === "skill-augmentation" && hasSkillAugmentation(t)) return "You can have only one skill augmentation";
  const fitted = i && fittedLevel(t, i);
  return fitted ? `${fitted.p.name} is fitted now` : undefined;
}

/** Put back what was sold or taken off, for what it fetched. */
export function undoGone(t: Traveller, g: Gone, bought: Purchase[], gone: Gone[]): void {
  const n = gone.indexOf(g);
  if (n < 0 || cannotUndo(t, g)) return;
  gone.splice(n, 1);
  t.possessions.splice(Math.min(g.at, t.possessions.length), 0, g.p);
  t.cash -= g.got;
  if (g.was) bought.push(g.was);
}
