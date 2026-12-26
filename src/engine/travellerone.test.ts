import { describe, expect, it } from "vitest";
import { SHOP_ITEMS } from "../rules/equipment";
import { buyItem, salePrice } from "./buy";
import { augmentedSkill, possessionText } from "./character";
import { fromTravellerOne, isTravellerOneSave, travellerOneCrew } from "./travellerone";

/** A crew member as TravellerOne stores one (crew.ts CrewMember). */
function member(over: Record<string, unknown> = {}) {
  return {
    post: "pilot",
    postName: "Pilot",
    level: 2,
    name: "Niael Forrwick",
    species: "human",
    gender: "female",
    age: 38,
    upp: "BC8766",
    salary: 7000,
    skills: { Admin: { level: 0, specs: {} }, Pilot: { level: 0, specs: { "small craft": 1, spacecraft: 2 } } },
    careers: "navy (flight) 2 terms; merchant (free-trader) 2 terms; rogue (pirate) 1 term",
    skillText: "",
    benefits: { shipShares: 3, cash: 50000, pension: 0, tas: true, possessions: ["Stunner (TL10) (Range 5m, Dmg 2D+3, Mag 100 (Cr200), Stun)"], ships: ["Free Trader (25% of the mortgage paid)"] },
    sheet: [
      "Niael Forrwick   BC8766   Age 38",
      "Human, female, from Regina",
      "STR 11 (+1)  DEX 12 (+2)  END 8 (+0)  INT 7 (+0)  EDU 6 (+0)  SOC 6 (+0)",
      "",
      "Careers: Navy (Flight), 2 terms, rank O1 Ensign; Merchant (Free Trader), 2 terms, rank 1; Rogue (Pirate), 1 term, rank 1 Henchman",
      "Skills: Admin 0, Pilot (small craft) 1, Pilot (spacecraft) 2",
      "",
      "Cash Cr21,000, Debt Cr5,000, 3 Ship Shares",
      "Ships: Free Trader (25% paid; quirks: Concealed smuggling compartments; Double maintenance costs)",
      "Contacts: Merchant; Port official",
      "Enemies: Pirate captain",
    ].join("\n"),
    history: [{ age: 18, text: "Niael Forrwick begins, aged 18." }],
    ...over,
  };
}

function save(crew: unknown[], ship: Record<string, unknown>) {
  return {
    format: "travellerone-save",
    version: 1,
    data: {
      "traveller1.game": JSON.stringify({ date: "194-1115", ship }),
      "traveller1.crew.v3": JSON.stringify({ seed: 1, crew }),
      "traveller1.ship": JSON.stringify({ name: "Ugly Duckling", design: "" }),
    },
  };
}

const KEY = "Niael Forrwick|BC8766|38";

describe("TravellerOne import", () => {
  it("knows a TravellerOne save and lists its crew", () => {
    const s = save([member(), member({ name: "Jim McSmooth", upp: "333BA7", age: 46, postName: "Astrogator" })], { credits: 100000 });
    expect(isTravellerOneSave(s)).toBe(true);
    expect(isTravellerOneSave({ format: "traveller-char-gen" })).toBe(false);
    expect(travellerOneCrew(s).map((c) => [c.name, c.post])).toEqual([
      ["Niael Forrwick", "Pilot"],
      ["Jim McSmooth", "Astrogator"],
    ]);
  });

  it("reads the sheet: UPP, skills, careers with ranks, gear, people", () => {
    const { t, warnings } = fromTravellerOne(save([member()], { credits: 0 }), 0);
    expect(warnings).toEqual([]);
    expect(t.stats).toEqual({ STR: 11, DEX: 12, END: 8, INT: 7, EDU: 6, SOC: 6 });
    expect([t.age, t.gender, t.homeworld]).toEqual([38, "female", "Regina"]);
    expect(t.skills.Pilot).toEqual({ level: 0, specs: { "small craft": 1, spacecraft: 2 } });
    expect(t.careers.map((c) => [c.careerId, c.assignmentId, c.terms, c.officer, c.rank])).toEqual([
      ["navy", "flight", 2, true, 1],
      ["merchant", "free-trader", 2, false, 1],
      ["rogue", "pirate", 1, false, 1],
    ]);
    expect(t.possessions[0]).toMatchObject({ name: "Stunner (TL10)", detail: "Range 5m, Dmg 2D+3, Mag 100 (Cr200), Stun" });
    expect(t.ships).toEqual([{ shipId: "free-trader", name: "Free Trader", paidPercent: 25, quirks: ["Concealed smuggling compartments", "Double maintenance costs"] }]);
    expect(t.associates.map((a) => [a.kind, a.note])).toEqual([
      ["contact", "Merchant"],
      ["contact", "Port official"],
      ["enemy", "Pirate captain"],
    ]);
    expect([t.cash, t.debt, t.shipShares, t.tasMember]).toEqual([50000, 5000, 3, true]);
    expect(t.finished).toBe(true);
  });

  it("works out the pooled credits and stake they would take if they left", () => {
    // The account holds Cr3,000,000 in 300 units: the ship's 100 and this member's 200, bought for Cr40,000.
    const ship = {
      credits: 3_000_000,
      fundUnits: 100,
      pooled: { [KEY]: { units: 200, paidIn: 40000, shares: 0 } },
      paidShares: { [KEY]: 2 },
    };
    const { t } = fromTravellerOne(save([member()], ship), 0);
    expect(t.cash).toBe(10000);
    // Two thirds of the account, then the stake (Cr2,000,000 due) from what is left (Cr1,000,000).
    expect(t.pooled).toMatchObject({ credits: 2_000_000, stake: 1_000_000, ship: "Ugly Duckling", date: "194-1115" });
  });

  it("notes the cash and things they came with, as TravellerOne has them, untouched by what is bought", () => {
    const possessions = [
      "Stunner (TL10) (Range 5m, Dmg 2D+3, Mag 100 (Cr200), Stun)",
      "Autopistol magazine",
      "Survival Kit (TL5) (Four days' food, water, fire, a compass)",
      "Stunner (TL10)",
      "Strength Augmentation (STR +1)",
      "Alien artefact",
      "Skill Augmentation (Pilot) (DM+1 with Pilot)",
      "Skill Augmentation (Skill DM+1 (one skill only))",
      "Blade (to choose)",
    ];
    const { t } = fromTravellerOne(save([member({ benefits: { ...member().benefits, possessions } })], { credits: 0 }), 0);
    expect(t.pooled?.sent).toMatchObject({ cash: 50000, possessions });
    expect(t.possessions.map((p) => p.name)).toEqual([
      "Stunner (TL10)",
      "Autopistol magazine",
      "Survival Kit (TL5)",
      "Stunner (TL10)",
      "Strength Augmentation (STR +1)",
      "Alien artefact",
      "Skill Augmentation (Pilot)",
      "Skill Augmentation",
      "Blade (to choose)",
    ]);
    expect(augmentedSkill(t)).toBe("Pilot");
    expect(salePrice(t.possessions.at(-1)!)).toBeUndefined();
    expect(t.possessions.map(possessionText)).toEqual(possessions);
    buyItem(t, SHOP_ITEMS.find((i) => i.id === "mag:autopistol")!, { source: "Bought" }, []);
    expect(t.pooled?.sent).toMatchObject({ cash: 50000, possessions });
    // Each time they are brought in is a going of its own.
    expect(fromTravellerOne(save([member()], { credits: 0 }), 0).t.pooled?.sent?.id).not.toBe(t.pooled?.sent?.id);
  });

  it("opens a record with parts missing", () => {
    const { benefits: _b, sheet: _s, careers: _c, ...bare } = member();
    const { t } = fromTravellerOne(save([bare], { credits: 0 }), 0);
    expect([t.name, t.cash, t.possessions, t.careers]).toEqual(["Niael Forrwick", 0, [], []]);
  });

  it("notes the name they went under, which renaming them does not change", () => {
    const { t } = fromTravellerOne(save([member()], { credits: 0 }), 0);
    t.name = "Somebody Else";
    expect(t.pooled?.sent?.name).toBe("Niael Forrwick");
  });

  it("warns that the dead may not own all that is on the sheet, and leaves it there", () => {
    const possessions = ["Blade (Range Melee, Dmg 2D)", "Skill Augmentation (Pilot) (DM+1 with Pilot)", "Alien artefact"];
    const { t, warnings } = fromTravellerOne(save([member({ dead: "190-1115", benefits: { ...member().benefits, possessions } })], { credits: 0 }), 0);
    expect(t.possessions.map(possessionText)).toEqual(possessions);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("died on 190-1115");
  });

  it("reads back every item the shop sells as itself", () => {
    const possessions = SHOP_ITEMS.map((i) => possessionText({ name: i.name, ...(i.stats ? { detail: i.stats } : {}), source: "" }));
    const { t } = fromTravellerOne(save([member({ benefits: { ...member().benefits, possessions } })], { credits: 0 }), 0);
    expect(t.possessions.map(({ name, detail }) => [name, detail])).toEqual(SHOP_ITEMS.map((i) => [i.name, i.stats]));
  });

  it("reads PSI, TER and the rite from the sheet, which the UPP leaves out", () => {
    const sheet = member().sheet.replace("SOC 6 (+0)", "SOC 6 (+0)  PSI 9 (+1)  TER 4 (-1)\nRite of passage 8");
    const { t } = fromTravellerOne(save([member({ sheet })], { credits: 0 }), 0);
    expect([t.stats.PSI, t.stats.TER, t.rite]).toEqual([9, 4, 8]);
    const without = fromTravellerOne(save([member()], { credits: 0 }), 0).t;
    expect(["PSI" in without.stats, "TER" in without.stats, without.rite]).toEqual([false, false, undefined]);
  });

  it("drops ship benefits and shares spent on the ship", () => {
    // 3 shares plus a quarter of a Free Trader (11) is 14: all spent.
    const { t } = fromTravellerOne(save([member()], { credits: 0, spentShares: { [KEY]: 14 } }), 0);
    expect(t.shipShares).toBe(0);
    expect(t.ships).toEqual([]);
    expect(t.notes).toContain("Free Trader benefit and Ship Shares (14 shares in all)");
    expect(t.pooled).toMatchObject({ credits: 0, stake: 0 });
  });
});
