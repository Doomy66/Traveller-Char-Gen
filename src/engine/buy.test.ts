import { describe, expect, it } from "vitest";
import { ITEMS, itemStatChanges } from "../rules/equipment";
import { STARTING_EQUIPMENT_LIMIT } from "../rules/tables";
import { buyItem, cannotBuy, replaces, returnItem, type Purchase } from "./buy";
import { emptyTraveller, type Traveller } from "./character";

const item = (id: string) => ITEMS.find((i) => i.id === id)!;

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

  it("leaves gear with no characteristic in it alone, bought as often as wanted", () => {
    const t = traveller();
    const before = { ...t.stats };
    buyItem(t, item("combat-arm-basic"), { source: "Bought" }, []);
    expect(cannotBuy(t, item("combat-arm-basic"))).toBeUndefined();
    expect(t.stats).toEqual(before);
  });
});
