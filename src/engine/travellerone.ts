import { hasCareer } from "../rules/careers/index";
import { SHIPS } from "../rules/equipment";
import { SPECIES } from "../rules/species";
import type { AssociateKind, Stat } from "../rules/types";
import { itemOf } from "./buy";
import { emptyTraveller, possessionText, type CareerRecord, type Gender, type Possession, type ShipBenefit, type Traveller } from "./character";

/**
 * Reading a crew member from a TravellerOne saved game (.travellerone). The
 * save holds TravellerOne's own record of each crew member, made from the
 * .traveller file they were hired from: UPP, skills, careers, what they
 * mustered out with, the sheet as text and their history. It comes in as a
 * finished sheet, like a Foundry character. CharSpec 14.
 *
 * Also worked out, as TravellerOne works it out (its funds.ts), is what the
 * crew member would take from the ship if they left on the save's date: their
 * part of the pooled account, and their stake in a paid-off ship. That goes in
 * `Traveller.pooled`, which is shown and saved but which TravellerOne ignores
 * when it loads the character back. Leaving is TravellerOne's business. With
 * it go the name, cash and possessions they came with (`sent`), which it does read,
 * to tell what was bought, sold and spent here (CharSpec 14.6).
 */

export const T1_FORMAT = "travellerone-save";
const GAME_KEY = "traveller1.game";
const CREW_KEY = "traveller1.crew.v3";
const SHIP_KEY = "traveller1.ship";
/** What a ship share in a paid-off ship pays out, Cr (TravellerOne's house rule). */
const SHARE_CR = 1_000_000;

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const obj = (x: unknown): Obj => (isObj(x) ? x : {});
const num = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? x : 0);
const str = (x: unknown): string => (typeof x === "string" ? x : "");
const cr = (s: string): number => Number(s.replace(/[^\d]/g, "")) || 0;

/** A crew member as TravellerOne stores one (its crew.ts CrewMember), the fields read here. */
interface Member {
  name: string;
  species: string;
  gender: string;
  age: number;
  upp: string;
  post: string;
  postName: string;
  skills: Traveller["skills"];
  careers: string;
  benefits: { shipShares?: number; cash?: number; pension?: number; tas?: boolean; possessions?: string[]; ships?: string[] };
  sheet: string;
  history: { age: number; text: string }[];
  wounds?: { STR: number; DEX: number; END: number };
  /** The date they died, if they have. */
  dead?: string;
}

interface Holding {
  units: number;
  paidIn: number;
  shares: number;
}

interface Game {
  date: string;
  ship: {
    credits: number;
    fundUnits?: number;
    pooled?: Record<string, Holding>;
    paidShares?: Record<string, number>;
    spentShares?: Record<string, number>;
    laidUp?: { vessel?: { paidShares?: Record<string, number> } }[];
  };
}

/** One of the crew, to choose from. */
export interface T1CrewEntry {
  index: number;
  name: string;
  post: string;
  upp: string;
  age: number;
}

export interface T1Import {
  t: Traveller;
  warnings: string[];
}

/** The save's text fields parsed, or undefined if it is not a TravellerOne save. */
function parts(data: unknown): { game: Game; crew: Member[]; ship: string } | undefined {
  if (!isObj(data) || data.format !== T1_FORMAT || !isObj(data.data)) return undefined;
  const d = data.data;
  try {
    const game = JSON.parse(str(d[GAME_KEY])) as Game;
    const crew = (JSON.parse(str(d[CREW_KEY]) || "{}") as { crew?: Member[] }).crew ?? [];
    const ship = str(obj(d[SHIP_KEY] ? JSON.parse(str(d[SHIP_KEY])) : {}).name).trim() || "the ship";
    if (!isObj(game) || !isObj(game.ship)) return undefined;
    return { game, crew: crew.filter((m) => isObj(m) && typeof m.name === "string" && typeof m.upp === "string").map(whole), ship };
  } catch {
    return undefined;
  }
}

/** A member with nothing missing that is read without asking, so a damaged record still opens. */
const whole = (m: Member): Member => ({ ...m, benefits: isObj(m.benefits) ? m.benefits : {}, sheet: str(m.sheet), careers: str(m.careers) });

/** Whether parsed JSON is a TravellerOne saved game. */
export function isTravellerOneSave(data: unknown): boolean {
  return parts(data) !== undefined;
}

/** The crew in a TravellerOne save, to pick one from. */
export function travellerOneCrew(data: unknown): T1CrewEntry[] {
  const p = parts(data);
  if (!p) throw new Error("Not a TravellerOne saved game.");
  return p.crew.map((m, index) => ({ index, name: m.name, post: str(m.postName) || str(m.post) || "no post", upp: m.upp, age: num(m.age) }));
}

/** Who a crew member is in TravellerOne's accounts (funds.ts memberKey). */
const memberKey = (m: Member): string => `${m.name}|${m.upp}|${m.age}`;

/** "Dagger (Range Melee, Dmg 1D+2)" to its name and the detail in the last brackets; "Stunner (TL10)" and "Blade (to choose)" are all name. */
function splitDetail(text: string): { name: string; detail?: string } {
  if (!text.endsWith(")") || text.endsWith("(to choose)") || itemOf({ name: text })) return { name: text };
  let depth = 0;
  for (let i = text.length - 1; i >= 0; i--) {
    if (text[i] === ")") depth++;
    else if (text[i] === "(" && --depth === 0) {
      const name = text.slice(0, i).trim();
      return name ? { name, detail: text.slice(i + 1, -1) } : { name: text };
    }
  }
  return { name: text };
}

/** A line of the sheet that starts with `label`, without it. */
function sheetLine(sheet: string, label: string): string | undefined {
  const line = sheet.split("\n").find((l) => l.startsWith(`${label}: `));
  return line?.slice(label.length + 2);
}

function genderOf(text: string): Gender {
  return text === "female" || text === "male" ? text : "other";
}

/** "navy (line) 3 terms; scout (courier) 1 term" with ranks from the sheet's Careers line. */
function careersOf(m: Member, warnings: string[]): CareerRecord[] {
  const ranks = (sheetLine(m.sheet, "Careers") ?? "").split("; ").map((seg) => /rank (O?)(\d+)/.exec(seg));
  const out: CareerRecord[] = [];
  m.careers
    .split("; ")
    .filter(Boolean)
    .forEach((seg, i) => {
      const x = /^(\S+?)(?: \(([^)]+)\))? (\d+) terms?$/.exec(seg.trim());
      if (!x) {
        warnings.push(`Could not read the career "${seg}".`);
        return;
      }
      const [, careerId, assignmentId = "", terms] = x;
      if (!hasCareer(careerId!)) warnings.push(`Char-Gen does not know the career "${careerId}"; it is kept as written.`);
      const r = ranks[i];
      const rank = r ? Number(r[2]) : 0;
      out.push({
        careerId: careerId!,
        assignmentId,
        assignments: assignmentId ? [assignmentId] : [],
        terms: Number(terms),
        rank,
        officer: r?.[1] === "O",
        highestRank: rank,
        benefitRolls: 0,
        benefitDMs: [],
        benefitDMAll: 0,
        survivalDM: 0,
        ended: true,
        mustered: true,
      });
    });
  return out;
}

/** "Free Trader (25% of the mortgage paid)", with quirks from the sheet's Ships line. */
function shipsOf(m: Member, warnings: string[]): ShipBenefit[] {
  const line = sheetLine(m.sheet, "Ships") ?? "";
  return (m.benefits.ships ?? []).flatMap((text) => {
    const part = /^(.*) \((\d+)% of the mortgage paid\)$/.exec(text);
    const whole = /^(.*) \(owned outright\)$/.exec(text);
    const name = part?.[1] ?? whole?.[1] ?? text;
    const ref = SHIPS.find((s) => s.name === name);
    if (!ref) warnings.push(`The ship "${text}" is not one Char-Gen knows; it is kept as written.`);
    const at = line.indexOf(`${name} (`);
    const quirks = at >= 0 ? /^[^;)]*paid(?:; quirks: ([^)]*))?\)/.exec(line.slice(at + name.length + 2))?.[1] : undefined;
    return [{ shipId: ref?.id ?? name, name, paidPercent: part ? Number(part[2]) : 100, quirks: quirks ? quirks.split("; ") : [] }];
  });
}

/** What a ship benefit is worth in shares, as TravellerOne counts it (crew.ts shipEquity). */
function equityShares(ships: ShipBenefit[]): number {
  return ships.reduce((n, s) => {
    const ref = SHIPS.find((x) => x.id === s.shipId);
    return n + (ref ? Math.floor((ref.costMCr * s.paidPercent) / 100) : 0);
  }, 0);
}

/**
 * A member's shares in paid-off ships, the one flown and those laid up (funds.ts stakeOf): the shares spent on a ship
 * that has since been paid off. They are the same shares as the spent ship benefits and Ship Shares, not more.
 */
function stakeOf(g: Game, key: string): number {
  return num(g.ship.paidShares?.[key]) + (g.ship.laidUp ?? []).reduce((n, l) => n + num(l.vessel?.paidShares?.[key]), 0);
}

/** Crew member `index` of a TravellerOne save as a finished Traveller. */
export function fromTravellerOne(data: unknown, index: number): T1Import {
  const p = parts(data);
  if (!p) throw new Error("Not a TravellerOne saved game.");
  const m = p.crew[index];
  if (!m) throw new Error("That crew member is not in the save.");
  const warnings: string[] = [];
  const t = emptyTraveller();
  t.finished = true;
  t.name = m.name;
  t.speciesId = SPECIES.some((s) => s.id === m.species) ? m.species : "human";
  if (t.speciesId !== m.species) warnings.push(`Species "${m.species}" is not one Char-Gen knows; shown as human.`);
  t.gender = genderOf(m.gender);
  t.age = num(m.age);
  (["STR", "DEX", "END", "INT", "EDU", "SOC"] as Stat[]).forEach((s, i) => {
    const v = parseInt(m.upp[i] ?? "", 36);
    if (Number.isFinite(v)) t.stats[s] = v;
    else warnings.push(`No ${s} in the UPP "${m.upp}".`);
  });
  // Those the UPP leaves out, from the sheet: "... SOC 6 (+0)  PSI 9 (+1)", and an Aslan's "Rite of passage 8".
  const line = m.sheet.split("\n").find((l) => /^STR \d/.test(l)) ?? "";
  for (const s of ["PSI", "TER"] as const) {
    const v = new RegExp(`\\b${s} (\\d+) \\(`).exec(line);
    if (v) t.stats[s] = Number(v[1]);
  }
  const rite = /^Rite of passage (\d+)$/m.exec(m.sheet);
  if (rite) t.rite = Number(rite[1]);
  const who = m.sheet.split("\n")[1] ?? "";
  const from = /, from (.+)$/.exec(who);
  if (from) t.homeworld = from[1]!;
  t.skills = JSON.parse(JSON.stringify(m.skills ?? {})) as Traveller["skills"];
  t.careers = careersOf(m, warnings);
  t.terms = Math.max(
    t.careers.reduce((n, c) => n + c.terms, 0),
    Math.max(0, Math.floor((t.age - 18) / 4)),
  );

  // Money: the account's view, not the sheet's (TravellerOne updates the cash a member holds).
  const g = p.game;
  const key = memberKey(m);
  const holding = g.ship.pooled?.[key];
  t.cash = Math.max(0, num(m.benefits.cash) - num(holding?.paidIn));
  t.pension = num(m.benefits.pension);
  t.tasMember = m.benefits.tas === true;
  const money = m.sheet.split("\n").find((l) => l.startsWith("Cash ")) ?? "";
  const debt = /Debt (Cr[\d,]+)/.exec(money);
  if (debt) t.debt = cr(debt[1]!);
  const clan = /(\d+) Clan Shares?/.exec(money);
  if (clan) t.clanShares = Number(clan[1]);

  // Ship benefits count as shares in TravellerOne. Shares spent on a ship (paid off, sold or repossessed) are gone.
  const ships = shipsOf(m, warnings);
  const spent = num(g.ship.spentShares?.[key]);
  if (spent > 0) {
    const all = num(m.benefits.shipShares) + equityShares(ships);
    t.shipShares = Math.max(0, all - spent);
    const what = ships.length ? `their ${ships.map((s) => s.name).join(" and ")} benefit${ships.length === 1 ? "" : "s"} and Ship Shares` : "their Ship Shares";
    t.notes = `In TravellerOne, ${what} (${spent} share${spent === 1 ? "" : "s"} in all) went into a ship${stakeOf(g, key) ? "; she is paid off, so they are now their stake in her, under Finances" : ""}.`;
  } else {
    t.shipShares = num(m.benefits.shipShares);
    t.ships = ships;
  }

  // What they would take if they left now: their part of the account, then their stake in a paid-off ship.
  const units = (g.ship.fundUnits ?? 0) + Object.values(g.ship.pooled ?? {}).reduce((n, h) => n + num(h.units), 0);
  const account = Math.max(0, num(g.ship.credits));
  const credits = holding && units > 0 ? Math.round((num(holding.units) * account) / units) : 0;
  const stake = Math.min(stakeOf(g, key) * SHARE_CR, Math.max(0, account - credits));

  t.possessions = (m.benefits.possessions ?? []).map((text): Possession => {
    const { name, detail } = splitDetail(text);
    return { name, ...(detail ? { detail } : {}), source: "TravellerOne" };
  });
  if (m.dead) {
    // Its own files leave out what the locker took (TravellerOne's chargen-export.ts); a save doesn't say what that was.
    warnings.push(`${m.name} died on ${m.dead}. TravellerOne puts a dead crew member's gear in the ship's locker and leaves their pooled credits with the ship, so some of the cash and equipment here may no longer be theirs.`);
  }
  t.pooled = { credits, stake, ship: p.ship, date: str(g.date), sent: { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, name: m.name, cash: t.cash, possessions: t.possessions.map(possessionText) } };
  const kinds: [string, AssociateKind][] = [["Allies", "ally"], ["Contacts", "contact"], ["Rivals", "rival"], ["Enemies", "enemy"]];
  for (const [label, kind] of kinds) {
    for (const note of (sheetLine(m.sheet, label) ?? "").split("; ").filter(Boolean)) t.associates.push({ kind, note, origin: "TravellerOne" });
  }
  t.traits = (sheetLine(m.sheet, "Traits") ?? "").split("; ").filter(Boolean);
  t.wounds = (sheetLine(m.sheet, "Wounds") ?? "").split(", ").filter(Boolean);
  t.goal = sheetLine(m.sheet, "Why travelling") ?? "";
  const notes = [sheetLine(m.sheet, "Notes"), t.notes].filter(Boolean);
  const hurt = m.wounds ? (["STR", "DEX", "END"] as const).filter((s) => num(m.wounds![s]) > 0).map((s) => `${s} -${m.wounds![s]}`) : [];
  if (hurt.length) notes.push(`Unhealed damage in TravellerOne: ${hurt.join(", ")}.`);
  t.notes = notes.join(" ");

  t.history = [
    { term: 0, age: t.age, text: `Imported from TravellerOne: ${m.postName || m.post || "crew"} of the ${p.ship}, ${g.date}.`, kind: "info" },
    ...(m.history ?? []).map((h) => ({ term: Math.max(0, Math.floor((num(h.age) - 18) / 4)), age: num(h.age), text: str(h.text), kind: "info" as const })),
  ];
  return { t, warnings };
}
