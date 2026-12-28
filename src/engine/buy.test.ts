import { expertCalled, expertSkills, jackAmong, MENTAL_EXPERTS, PHYSICAL_EXPERTS } from "../rules/expert";
import { describe, expect, it } from "vitest";
import { ITEMS, itemStatChanges, SHOP_ITEMS } from "../rules/equipment";
import { STARTING_EQUIPMENT_LIMIT } from "../rules/tables";
import { buyItem, cannotBuy, cannotUndo, itemOf, replaces, returnItem, salePrice, takeOff, undoGone, type Gone, type Purchase } from "./buy";
import { emptyTraveller, type Traveller } from "./character";

const item = (id: string) => SHOP_ITEMS.find((i) => i.id === id)!;

function traveller(): Traveller {
  const t = emptyTraveller();
  t.stats = { STR: 7, DEX: 8, END: 6, INT: 9, EDU: 10, SOC: 5 };
  t.skills = { Pilot: { level: 0, specs: { spacecraft: 2 } } };
  t.cash = 10_000_000;
  t.possessions = [{ name: "Vacc Suit", source: "Benefit" }];
  return t;
}

describe("characteristic changes read from the augment lists", () => {
  it("are found only on the augments that change a characteristic", () => {
    const changing = ITEMS.filter((i) => itemStatChanges(i).length).map((i) => i.id);
    expect(changing.sort()).toEqual(
      [
        ...["cognitive", "dexterity", "endurance", "strength"].flatMap((k) => [1, 2, 3].map((n) => `${k}-augmentation-${n}`)),
        "genetic-microgravity-adaption",
        "muscular-bridging",
        "psi-taps",
      ].sort(),
    );
    expect(itemStatChanges(item("genetic-microgravity-adaption"))).toEqual([
      { stat: "STR", by: 1 },
      { stat: "DEX", by: 1 },
      { stat: "END", by: -1 },
    ]);
    expect(itemStatChanges(item("psi-taps"))).toEqual([{ stat: "PSI", by: 2, max: 10 }]);
  });

  it("are all beyond the starting allowance, which buys without fitting them", () => {
    for (const i of ITEMS.filter((x) => itemStatChanges(x).length)) expect(i.cost).toBeGreaterThan(STARTING_EQUIPMENT_LIMIT);
  });
});

describe("buying while editing", () => {
  it("pays from cash and adds the item, and Return undoes both", () => {
    const t = traveller();
    const bought: Purchase[] = [];
    const x = buyItem(t, item("neural-comm-tl12"), { source: "Bought" }, bought);
    expect(t.cash).toBe(10_000_000 - 5000);
    expect(t.possessions.map((p) => p.name)).toEqual(["Vacc Suit", "Neural Comm (TL12)"]);
    expect(bought).toEqual([x]);
    returnItem(t, x, bought);
    expect(t.cash).toBe(10_000_000);
    expect(t.possessions.map((p) => p.name)).toEqual(["Vacc Suit"]);
    expect(bought).toEqual([]);
  });

  it("fits a characteristic augment, raising the characteristic", () => {
    const t = traveller();
    buyItem(t, item("strength-augmentation-2"), { source: "Bought" }, []);
    expect(t.stats.STR).toBe(9);
    expect(cannotBuy(t, item("strength-augmentation-2"))).toBe("Already fitted");
    expect(cannotBuy(t, item("strength-augmentation-1"))).toBe("Strength Augmentation (STR +2) is fitted already");
    expect(cannotBuy(t, item("dexterity-augmentation-1"))).toBeUndefined();
  });

  it("can take a characteristic above 15 (CRB p106)", () => {
    const t = traveller();
    t.stats.INT = 15;
    buyItem(t, item("cognitive-augmentation-3"), { source: "Bought" }, []);
    expect(t.stats.INT).toBe(18);
  });

  it("replaces a lower level with a higher one, adding the difference, and Return puts the lower one back", () => {
    const t = traveller();
    const bought: Purchase[] = [];
    const first = buyItem(t, item("strength-augmentation-1"), { source: "Bought" }, bought);
    expect(t.stats.STR).toBe(8);
    expect(replaces(t, item("strength-augmentation-3"))).toBe("Strength Augmentation (STR +1)");
    const up = buyItem(t, item("strength-augmentation-3"), { source: "Bought" }, bought);
    expect(t.stats.STR).toBe(10);
    expect(up.stats).toEqual({ STR: 2 });
    expect(t.possessions.map((p) => p.name)).toEqual(["Vacc Suit", "Strength Augmentation (STR +3)"]);
    // The lower level's purchase now travels with the upgrade.
    expect(bought).toEqual([up]);
    expect(t.cash).toBe(10_000_000 - 500_000 - 5_000_000);
    returnItem(t, up, bought);
    expect(t.stats.STR).toBe(8);
    expect(t.possessions.map((p) => p.name)).toEqual(["Vacc Suit", "Strength Augmentation (STR +1)"]);
    expect(bought).toEqual([first]);
    returnItem(t, first, bought);
    expect(t.stats.STR).toBe(7);
    expect(t.cash).toBe(10_000_000);
  });

  it("upgrades an augment that came with the sheet, which is not returned with it", () => {
    const t = traveller();
    t.stats.END = 8; // 6 and an END +2 fitted before
    t.possessions.push({ name: "Endurance Augmentation (END +2)", source: "TravellerOne" });
    const bought: Purchase[] = [];
    const up = buyItem(t, item("endurance-augmentation-3"), { source: "Bought" }, bought);
    expect(t.stats.END).toBe(9);
    returnItem(t, up, bought);
    expect(t.stats.END).toBe(8);
    expect(t.possessions.map((p) => p.name)).toEqual(["Vacc Suit", "Endurance Augmentation (END +2)"]);
    expect(bought).toEqual([]);
  });

  it("caps Psi-taps at PSI 10, and greys them without PSI or with PSI 10", () => {
    const t = traveller();
    expect(cannotBuy(t, item("psi-taps"))).toBe("No PSI to change: never tested for psionics");
    t.stats.PSI = 9;
    const x = buyItem(t, item("psi-taps"), { source: "Bought" }, []);
    expect(t.stats.PSI).toBe(10);
    expect(x.stats).toEqual({ PSI: 1 });
    const u = traveller();
    u.stats.PSI = 10;
    expect(cannotBuy(u, item("psi-taps"))).toBe("No gain: PSI 10 already");
  });

  it("lowers as well as raises, and Return restores", () => {
    const t = traveller();
    const bought: Purchase[] = [];
    const x = buyItem(t, item("genetic-microgravity-adaption"), { source: "Bought" }, bought);
    expect([t.stats.STR, t.stats.DEX, t.stats.END]).toEqual([8, 9, 5]);
    expect(cannotBuy(t, item("genetic-microgravity-adaption"))).toBe("Already fitted");
    returnItem(t, x, bought);
    expect([t.stats.STR, t.stats.DEX, t.stats.END]).toEqual([7, 8, 6]);
  });

  it("fits a Skill Augmentation to the skill chosen, one only", () => {
    const t = traveller();
    expect(cannotBuy(t, item("skill-augmentation"))).toBeUndefined();
    buyItem(t, item("skill-augmentation"), { skill: "Pilot", source: "Bought" }, []);
    expect(t.possessions.at(-1)).toMatchObject({ name: "Skill Augmentation (Pilot)", detail: "DM+1 with Pilot" });
    expect(cannotBuy(t, item("skill-augmentation"))).toBe("You can have only one skill augmentation");
  });

  it("names an Expert program for its skill, and knows it again", () => {
    const t = traveller();
    buyItem(t, item("expert-2"), { skill: "Electronics (sensors)", source: "Bought" }, []);
    const p = t.possessions.at(-1)!;
    expect(p).toMatchObject({ name: "Expert/2 (Electronics (sensors))", detail: "Software, Bandwidth 2; Electronics (sensors) 1 (or DM+1)" });
    expect(itemOf(p)?.id).toBe("expert-2");
    expect(salePrice(p)).toBe(5000);
    expect(expertCalled(p.name)).toEqual({ level: 2, skill: "Electronics (sensors)" });
    // As TravellerOne keeps it, its detail after it: not a name of its own, but the same program.
    expect(itemOf({ name: `${p.name} (${p.detail})` })).toBeUndefined();
    expect(expertCalled(`${p.name} (${p.detail})`)).toEqual({ level: 2, skill: "Electronics (sensors)" });
    expect(expertCalled("Expert/1 (Software, Bandwidth 1; skill 0 (or DM+1))")).toBeUndefined();
    expect(expertCalled("Expert/2 (Gun Combat (slug))")).toBeUndefined();
  });

  it("offers programs for physical skills only at Expert/1, and only with a way to the nerves", () => {
    const has = (level: number, ...names: string[]) => expertSkills(level, names).includes("Gun Combat (slug)");
    expect([has(1), has(1, "Wafer Jack (TL13)"), has(1, "Neural Link"), has(2, "Neural Jack")]).toEqual([false, false, false, false]);
    expect([has(1, "Neural Jack"), has(1, "Wafer Jack (TL13)", "Neural Link")]).toEqual([true, true]);
    expect(expertSkills(3, [])).toContain("Tactics (military)");
    expect(jackAmong(["Wafer Jack (TL15)"])).toMatchObject({ bandwidth: 3, neural: false });
    expect(new Set([...MENTAL_EXPERTS, ...PHYSICAL_EXPERTS]).size).toBe(MENTAL_EXPERTS.length + PHYSICAL_EXPERTS.length);
  });

  it("leaves gear with no characteristic in it alone, bought as often as wanted", () => {
    const t = traveller();
    const before = { ...t.stats };
    buyItem(t, item("combat-arm-basic"), { source: "Bought" }, []);
    expect(cannotBuy(t, item("combat-arm-basic"))).toBeUndefined();
    expect(t.stats).toEqual(before);
  });
});

describe("what the shop sells beyond the lists", () => {
  it("is a magazine straight after each weapon that takes one, at the price in its line", () => {
    const n = SHOP_ITEMS.findIndex((i) => i.id === "autopistol");
    expect(SHOP_ITEMS[n + 1]).toMatchObject({ id: "mag:autopistol", name: "Autopistol magazine", cost: 10, holds: 15 });
    // A launcher's is a load of frag grenades at Cr30.
    expect(item("mag:grenade-launcher")).toMatchObject({ cost: 180, holds: 6 });
    for (const i of SHOP_ITEMS.filter((x) => x.holds)) expect(i.cost, i.name).toBeGreaterThan(0);
  });

  it("is under names and ids of its own, and leaves the lists mustering out picks from alone", () => {
    expect(new Set(SHOP_ITEMS.map((i) => i.id)).size).toBe(SHOP_ITEMS.length);
    expect(new Set(SHOP_ITEMS.map((i) => i.name.toLowerCase())).size).toBe(SHOP_ITEMS.length);
    expect(SHOP_ITEMS.filter((i) => !ITEMS.includes(i) && !i.holds).map((i) => i.name)).toEqual([
      "Emergency Softsuit",
      "Survival Kit (TL5)",
      "Survival Kit (TL10)",
      "Bulkhead Patches",
      "Iris Valve Opener",
      "Portable Airlock",
    ]);
    expect(ITEMS.some((i) => i.holds)).toBe(false);
  });
});

describe("selling while editing", () => {
  const start = () => ({ t: traveller(), bought: [] as Purchase[], gone: [] as Gone[] });

  it("knows a possession by its name, wherever it came from", () => {
    expect(itemOf({ name: "Blade" })?.id).toBe("blade");
    expect(itemOf({ name: "Skill Augmentation (Broker)" })?.id).toBe("skill-augmentation");
    expect(itemOf({ name: "Alien artefact" })).toBeUndefined();
  });

  it("pays half the price, and Undo puts it back where it was", () => {
    const { t, bought, gone } = start();
    t.possessions = [{ name: "Blade", source: "TravellerOne" }, { name: "Vacc Suit", source: "Benefit" }];
    const p = t.possessions[0]!;
    const half = Math.floor(item("blade").cost / 2);
    expect(salePrice(p)).toBe(half);
    takeOff(t, p, half, bought, gone);
    expect([t.cash, t.possessions.map((x) => x.name)]).toEqual([10_000_000 + half, ["Vacc Suit"]]);
    undoGone(t, gone[0]!, bought, gone);
    expect([t.cash, t.possessions.map((x) => x.name), gone.length]).toEqual([10_000_000, ["Blade", "Vacc Suit"], 0]);
  });

  it("has no price for an augment or for what the lists do not have", () => {
    expect(salePrice({ name: "Skill Augmentation (Broker)", source: "" })).toBeUndefined();
    expect(salePrice({ name: item("strength-augmentation-1").name, source: "" })).toBeUndefined();
    expect(salePrice({ name: "Alien artefact", source: "" })).toBeUndefined();
  });

  it("cannot be undone once the money is spent", () => {
    const { t, bought, gone } = start();
    t.possessions = [{ name: "Blade", source: "TravellerOne" }];
    const p = t.possessions[0]!;
    takeOff(t, p, salePrice(p)!, bought, gone);
    t.cash = 1;
    expect(cannotUndo(t, gone[0]!)).toBe("What it was sold for has been spent");
    undoGone(t, gone[0]!, bought, gone);
    expect([t.cash, t.possessions.length, gone.length]).toEqual([1, 0, 1]);
  });

  it("can be undone for nothing whatever the cash, if nothing was paid", () => {
    const { t, bought, gone } = start();
    t.cash = -200;
    takeOff(t, t.possessions[0]!, 0, bought, gone);
    expect(cannotUndo(t, gone[0]!)).toBeUndefined();
  });

  it("takes a purchase off with ×, and Undo makes it returnable again", () => {
    const { t, bought, gone } = start();
    const x = buyItem(t, item("strength-augmentation-1"), { source: "Bought" }, bought);
    const paid = t.cash;
    takeOff(t, x.p, 0, bought, gone);
    expect([bought.length, t.cash, t.stats.STR]).toEqual([0, paid, 8]);
    undoGone(t, gone[0]!, bought, gone);
    returnItem(t, bought[0]!, bought);
    expect([t.cash, t.stats.STR, t.possessions.length]).toEqual([10_000_000, 7, 1]);
  });

  it("does not put back an augment another has taken the place of", () => {
    const { t, bought, gone } = start();
    const x = buyItem(t, item("strength-augmentation-1"), { source: "Bought" }, bought);
    takeOff(t, x.p, 0, bought, gone);
    buyItem(t, item("strength-augmentation-2"), { source: "Bought" }, bought);
    expect(cannotUndo(t, gone[0]!)).toMatch(/is fitted now$/);
  });
});
