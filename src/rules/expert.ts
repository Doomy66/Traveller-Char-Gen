import { SKILLS } from "./skills";

/**
 * Expert programs and the implants that run them, for one person (CRB pp106, 111; CSC pp60-61, 70). TravellerOne reads
 * these too, so that both know a program by the same name.
 *
 * A program is for one skill, or one speciality of one that has them. Without the skill, they check as if they had it at
 * the program's level less one; with it, at DM+1. A wafer jack runs programs for checks made with INT or EDU. A neural
 * jack, or a wafer jack with a neural link, runs those for physical skills too, which come only as Expert/1 (CSC p70).
 */
export const EXPERT_LEVELS = [1, 2, 3] as const;
export type ExpertLevel = (typeof EXPERT_LEVELS)[number];

/** Each speciality of a skill that has them, but for `not`; or the skill. */
const each = (name: string, not: readonly string[] = []): string[] => {
  const specs = SKILLS.find((s) => s.name === name)!.specialities;
  return specs ? specs.filter((s) => !not.includes(s)).map((s) => `${name} (${s})`) : [name];
};

/** The Catalogue's list (CSC p70), with Diplomat and Streetwise, which TravellerOne sells for a ship's computer. */
export const MENTAL_EXPERTS: readonly string[] = [
  ...["Admin", "Advocate"].flatMap((s) => each(s)),
  "Animals (veterinary)",
  ...["Astrogation", "Broker", "Diplomat", "Electronics", "Engineer", "Explosives", "Gambler", "Language", "Mechanic", "Medic", "Navigation", "Profession", "Science", "Steward", "Streetwise", "Survival", "Tactics"].flatMap((s) => each(s)),
];

/** The skills that normally go with STR, DEX or END. Claws and teeth can't be lent. */
export const PHYSICAL_EXPERTS: readonly string[] = [
  ...["Athletics", "Drive", "Flyer", "Gunner", "Gun Combat", "Heavy Weapons"].flatMap((s) => each(s)),
  ...each("Melee", ["natural"]),
  ...["Pilot", "Seafarer", "Stealth", "Vacc Suit"].flatMap((s) => each(s)),
];

/** The possession name of a program: "Expert/2 (Medic)". */
export const expertName = (level: number, skill: string): string => `Expert/${level} (${skill})`;
/** What it does, as its detail on the sheet. */
export const expertDetail = (level: number, skill: string): string => `Software, Bandwidth ${level}; ${skill} ${level - 1} (or DM+1)`;

/** The program a possession is, by its name, with or without its detail after it. Undefined for anything else, one bought with no skill named included. */
export function expertCalled(name: string): { level: ExpertLevel; skill: string } | undefined {
  const m = /^Expert\/([123]) \((.+?)\)(?: \(Software\b.*)?$/.exec(name);
  if (!m) return undefined;
  const level = Number(m[1]) as ExpertLevel, skill = m[2]!;
  return MENTAL_EXPERTS.includes(skill) || (level === 1 && PHYSICAL_EXPERTS.includes(skill)) ? { level, skill } : undefined;
}

/** What somebody with these possessions can run programs on: its Bandwidth, and whether it reaches the nerves. Undefined with no jack. */
export function jackAmong(names: readonly string[]): { name: string; bandwidth: number; neural: boolean } | undefined {
  const wafer = Math.max(0, ...names.map((n) => Number(/^Wafer Jack \(TL(\d+)\)/.exec(n)?.[1] ?? 0)));
  const jack = names.some((n) => /^Neural Jack\b/.test(n));
  if (!wafer && !jack) return undefined;
  return { name: jack ? "Neural Jack" : `Wafer Jack (TL${wafer})`, bandwidth: wafer >= 15 ? 3 : 2, neural: jack || names.some((n) => /^Neural Link\b/.test(n)) };
}

/** The skills a program of this level can be bought for: the physical ones only for somebody who could run them. */
export const expertSkills = (level: number, names: readonly string[]): readonly string[] => (level === 1 && jackAmong(names)?.neural ? [...MENTAL_EXPERTS, ...PHYSICAL_EXPERTS] : MENTAL_EXPERTS);
