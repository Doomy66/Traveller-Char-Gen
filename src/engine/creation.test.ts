import { describe, expect, it } from "vitest";
import { emptyTraveller, type Traveller } from "./character";
import { Ctx, DEFAULT_SETTINGS, randomAnswerer, type Settings, type Step } from "./context";
import { createTraveller } from "./creation";
import { seededRandom } from "./dice";

/** Roll a whole Traveller with random answers. CharSpec 8. */
async function roll(seed: number, over: Partial<Settings> = {}, setup: Partial<Traveller> = {}, replay: Step[] = []) {
  const t = { ...emptyTraveller(), name: `T${seed}`, ...setup };
  const answerRandom = seededRandom(seed * 7 + 1);
  const ctx = new Ctx(t, { ...DEFAULT_SETTINGS, ...over }, randomAnswerer(answerRandom), seededRandom(seed), replay);
  await createTraveller(ctx);
  return ctx;
}

describe("creation", () => {
  it("rolls 300 human Travellers to the end without error", async () => {
    for (let seed = 1; seed <= 300; seed++) {
      const ctx = await roll(seed);
      const t = ctx.t;
      expect(t.finished, `seed ${seed}`).toBe(true);
      expect(t.age).toBe(18 + 4 * t.terms);
      for (const s of Object.values(t.skills)) {
        expect(s.level).toBeLessThanOrEqual(4);
        for (const v of Object.values(s.specs)) expect(v).toBeLessThanOrEqual(4);
      }
      for (const r of t.careers) expect(r.ended, `seed ${seed} ${r.careerId}`).toBe(true);
      expect(t.cashRolls).toBeLessThanOrEqual(3);
    }
  }, 120000);

  it("rolls Aslan, Vargr and every statistic method", async () => {
    for (let seed = 1; seed <= 60; seed++) {
      const species = ["aslan", "vargr"][seed % 2]!;
      const statMethod = (["assign", "order", "manual"] as const)[seed % 3]!;
      const ctx = await roll(seed, { statMethod, basicTrainingReplacesRoll: seed % 2 === 0 }, { speciesId: species, gender: seed % 2 ? "male" : "female" });
      expect(ctx.t.finished).toBe(true);
    }
  }, 60000);

  it("rolls Glorious Empire Aslan and human slaves", async () => {
    for (let seed = 1; seed <= 120; seed++) {
      const species = seed % 3 === 0 ? "ge-human-slave" : "ge-aslan";
      const ctx = await roll(seed, { setting: "glorious-empire" }, { speciesId: species, gender: seed % 2 ? "male" : "female" });
      expect(ctx.t.finished || ctx.t.dead).toBe(true);
    }
  }, 60000);

  it("replays a transcript to the same Traveller", async () => {
    const a = await roll(42);
    const b = await roll(42, {}, {}, a.transcript);
    expect(JSON.stringify(b.t)).toBe(JSON.stringify(a.t));
  });

  it("reaches every core career", async () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const ctx = await roll(seed);
      for (const r of ctx.t.careers) seen.add(r.careerId);
    }
    for (const id of ["agent", "army", "citizen", "drifter", "entertainer", "marine", "merchant", "navy", "rogue", "scholar", "scout"]) expect(seen, id).toContain(id);
  }, 120000);
});

describe("career choices", () => {
  it("disable careers no roll could qualify for", async () => {
    const { cannotQualify } = await import("./creation");
    const { findCareer } = await import("../rules/careers/index");
    const { emptyTraveller } = await import("./character");
    const t = { ...emptyTraveller(), name: "Q", stats: { STR: 7, DEX: 7, END: 7, INT: 7, EDU: 7, SOC: 2 } };
    const ctx = new Ctx(t, DEFAULT_SETTINGS, randomAnswerer(seededRandom(1)), seededRandom(2));
    const noble = findCareer("noble");
    // SOC 2 is DM-2: a 12 makes 10, just enough for SOC 10+.
    expect(cannotQualify(ctx, noble)).toBeUndefined();
    // Three earlier careers at DM-1 each put it out of reach.
    for (const id of ["army", "navy", "scout"]) t.careers.push({ careerId: id, assignmentId: "", assignments: [], terms: 1, rank: 0, officer: false, highestRank: 0, benefitRolls: 0, benefitDMs: [], ended: true } as never);
    expect(cannotQualify(ctx, noble)).toMatch(/Even a 12/);
    expect(cannotQualify(ctx, findCareer("drifter"))).toBeUndefined();
    t.ageingCrisis = true;
    expect(cannotQualify(ctx, findCareer("navy"))).toMatch(/ageing crisis/);
  });
});

describe("an ageing crisis", () => {
  /** Characteristics of 2 entered by hand, then sent straight to prison: parole is hard to win. */
  async function frailPrisoner(seed: number) {
    const t = { ...emptyTraveller(), name: `P${seed}`, forcedNext: { career: "prisoner" } };
    const random = randomAnswerer(seededRandom(seed * 7 + 1));
    const answerer = { ask: (a: Parameters<typeof random.ask>[0]) => (a.kind === "number" && a.prompt.startsWith("Enter") ? Promise.resolve([2]) : random.ask(a)) };
    const ctx = new Ctx(t, { ...DEFAULT_SETTINGS, statMethod: "manual" }, answerer, seededRandom(seed));
    await createTraveller(ctx);
    return ctx.t;
  }

  it("ends the career it happens in, prison included", async () => {
    let crises = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const t = await frailPrisoner(seed);
      expect(t.finished, `seed ${seed}`).toBe(true);
      expect(t.terms, `seed ${seed}`).toBeLessThan(20);
      if (!t.ageingCrisis) continue;
      crises++;
      const i = t.careers.findIndex((r) => r.endReason === "ageing crisis" || r.endReason === "released on medical grounds");
      expect(i, `seed ${seed}`).toBeGreaterThanOrEqual(0);
    }
    expect(crises).toBeGreaterThan(0);
  }, 60000);
});

describe("assigning characteristic rolls automatically (CharSpec 5.2)", () => {
  it("places the rolls at random, not the best in STR every time", async () => {
    let strBest = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { t } = await roll(seed);
      const line = t.history.find((h) => /^UPP STR/.test(h.text))!.text;
      const v = [...line.matchAll(/(STR|DEX|END|INT|EDU|SOC) (\d+)/g)].map((m) => Number(m[2]));
      if (v[0]! >= Math.max(...v)) strBest++;
    }
    // At random STR has the best roll (or ties for it) about a third of the time; it used to be every time.
    expect(strBest).toBeLessThan(25);
  });
});

describe("options that would give nothing (CharSpec 5.2)", () => {
  it("knows a skill already at the level an option sets", async () => {
    const { noGainReason, effectsNoGain } = await import("./effects");
    const { parseGain } = await import("./grammar");
    const t = emptyTraveller();
    t.skills.Steward = { level: 1, specs: {} };
    t.stats = { STR: 7, DEX: 7, END: 7, INT: 7, EDU: 7, SOC: 7 };
    expect(noGainReason(t, parseGain("Steward 1"))).toBe("already at 1");
    expect(noGainReason(t, parseGain("Diplomat 1"))).toBeUndefined();
    expect(noGainReason(t, parseGain("Steward"))).toBeUndefined();
    expect(effectsNoGain(t, [{ t: "gain", what: "Steward 1" }])).toBe("already at 1");
    expect(effectsNoGain(t, [{ t: "associate", kind: "contact" }])).toBeUndefined();
  });

  it("is never taken automatically while anything else is left", async () => {
    const options = [{ label: "Recon 1" }, { label: "Steward 1", faded: "No gain: already at 1" }, { label: "Diplomat 1" }];
    for (let seed = 1; seed <= 50; seed++) {
      const [i] = await randomAnswerer(seededRandom(seed)).ask({ kind: "one", prompt: "Choose", options });
      expect(i).not.toBe(1);
    }
    const [only] = await randomAnswerer(seededRandom(1)).ask({ kind: "one", prompt: "Choose", options: [{ label: "Steward 1", faded: "No gain: already at 1" }, { label: "X", disabled: "no" }] });
    expect(only).toBe(0);
  });
});

describe("the characteristics a skill is checked with (CharSpec 9.1.1)", () => {
  it("follows the Core Rulebook's example checks", async () => {
    const { checkStats, SKILLS } = await import("../rules/skills");
    expect(checkStats("Electronics", "computers")).toEqual(["INT"]);
    expect(checkStats("Engineer", "j-drive")).toEqual(["EDU"]);
    expect(checkStats("Engineer", "m-drive")).toEqual(["INT"]);
    expect(checkStats("Admin")).toEqual(["EDU"]);
    expect(checkStats("Carouse")).toEqual(["END", "SOC"]);
    expect(checkStats("Melee", "unarmed")).toEqual(["STR", "DEX"]);
    expect(checkStats("Pilot", "spacecraft")).toEqual(["DEX"]);
    expect(checkStats("Vacc Suit")).toEqual(["EDU"]);
    expect(checkStats("Profession", "belter")).toEqual([]);
    // Every Core skill but Jack-of-all-Trades and Profession has one.
    const none = SKILLS.filter((s) => !s.group && checkStats(s.name).length === 0).map((s) => s.name);
    expect(none).toEqual(["Jack-of-all-Trades", "Profession"]);
  });
});

describe("choosing a speciality to raise (CharSpec 5.2)", () => {
  it("greys a speciality only when a raise gives nothing, not when it is already held", async () => {
    const { gainSkill } = await import("./effects");
    const t = { ...emptyTraveller(), stats: { STR: 7, DEX: 7, END: 7, INT: 9, EDU: 9, SOC: 7 } } as Traveller;
    t.skills.Pilot = { level: 0, specs: { "small craft": 1, spacecraft: 4 } };
    let seen: { label: string; faded?: string }[] = [];
    const answerer = { ask: async (a: { options: { label: string; faded?: string }[] }) => ((seen = a.options), [0]) };
    const ctx = new Ctx(t, DEFAULT_SETTINGS, answerer as never, seededRandom(1));
    await gainSkill(ctx, undefined, "Pilot");
    expect(seen.map((o) => [o.label, o.faded])).toEqual([
      ["Pilot (small craft)", undefined],
      ["Pilot (spacecraft)", "No gain: already at the limit of 4"],
      ["Pilot (capital ships)", undefined],
    ]);
    expect(t.skills.Pilot!.specs["small craft"]).toBe(2);
  });
});

describe("any skill (CharSpec 5.2)", () => {
  it("greys a skill the gain cannot raise, and never takes it automatically", async () => {
    const { anySkill } = await import("./effects");
    const make = () => {
      const t = { ...emptyTraveller(), stats: { STR: 7, DEX: 7, END: 7, INT: 9, EDU: 9, SOC: 7 } } as Traveller;
      t.skills.Admin = { level: 3, specs: {} };
      t.skills.Steward = { level: 1, specs: {} };
      return t;
    };
    let seen: { label: string; faded?: string }[] = [];
    const spy = { ask: async (a: { options: { label: string; faded?: string }[] }) => ((seen = a.options), [0]) };
    // Connections: +1, not above 3.
    await anySkill(new Ctx(make(), DEFAULT_SETTINGS, spy as never, seededRandom(1)), undefined, undefined, [], 3);
    expect(seen.find((o) => o.label === "Admin")?.faded).toBe("No gain: already at the limit of 3");
    expect(seen.find((o) => o.label === "Steward")?.faded).toBeUndefined();
    // "Any skill at level 1": Admin and Steward already there.
    await anySkill(new Ctx(make(), DEFAULT_SETTINGS, spy as never, seededRandom(1)), undefined, 1);
    expect(seen.find((o) => o.label === "Steward")?.faded).toBe("No gain: already at 1");
    expect(seen.find((o) => o.label === "Pilot")?.faded).toBeUndefined();
    for (let seed = 1; seed <= 30; seed++) {
      const t = make();
      await anySkill(new Ctx(t, DEFAULT_SETTINGS, randomAnswerer(seededRandom(seed)), seededRandom(seed)), undefined, 1);
      expect(t.skills.Admin!.level).toBe(3);
      expect(t.skills.Steward!.level).toBe(1);
      expect(Object.keys(t.skills).length).toBe(3);
    }
  });
});

describe("no-gain choices across creation (CharSpec 5.2)", () => {
  it("greys University skills already held at the level given", async () => {
    const { fadeNoGain } = await import("./effects");
    const t = { ...emptyTraveller(), stats: { STR: 7, DEX: 7, END: 7, INT: 9, EDU: 9, SOC: 7 } } as Traveller;
    t.skills.Language = { level: 0, specs: {} };
    t.skills.Admin = { level: 1, specs: {} };
    expect(fadeNoGain(t, "Language 0")).toEqual({ faded: "No gain: already trained" });
    expect(fadeNoGain(t, "Language 1")).toEqual({});
    expect(fadeNoGain(t, "Admin 1")).toEqual({ faded: "No gain: already at 1" });
    expect(fadeNoGain(t, "Profession 0")).toEqual({});
    expect(fadeNoGain(t, "Science 1")).toEqual({}); // depends on the speciality still to choose
    t.skills.Melee = { level: 0, specs: { blade: 4 } };
    expect(fadeNoGain(t, "Melee (blade)")).toEqual({ faded: "No gain: already at the limit of 4" });
  });

  it("never takes a greyed option while a useful one is left, hint or no hint", async () => {
    const options = [{ label: "A", faded: "No gain: already at 1" }, { label: "B" }, { label: "C", faded: "No gain: already at 1" }, { label: "D" }];
    for (let seed = 1; seed <= 30; seed++) {
      const r = randomAnswerer(seededRandom(seed));
      expect(await r.ask({ kind: "one", prompt: "x", options, hint: [0] })).not.toEqual([0]);
      const many = await r.ask({ kind: "many", prompt: "x", options, count: 2, hint: [0, 2] });
      expect(many.sort()).toEqual([1, 3]);
    }
    // All greyed: the hint stands.
    expect(await randomAnswerer(seededRandom(1)).ask({ kind: "one", prompt: "x", options: [options[0]!, options[2]!], hint: [1] })).toEqual([1]);
  });

  it("University terms never take a skill already held while another is left", async () => {
    let checked = 0;
    for (let seed = 1; seed <= 400 && checked < 60; seed++) {
      const t = { ...emptyTraveller(), name: `U${seed}` } as Traveller;
      const ctx = new Ctx(t, DEFAULT_SETTINGS, {
        ask: async (a) => {
          if (/^Term 1: what next/.test(a.prompt)) {
            const u = a.options.findIndex((o) => o.label === "University" && !o.disabled);
            if (u >= 0) return [u];
          }
          if (/^University: choose/.test(a.prompt)) {
            const useful = a.options.some((o) => !o.disabled && !o.faded);
            const [i] = await randomAnswerer(seededRandom(seed)).ask(a);
            if (useful) expect(a.options[i!]!.faded).toBeUndefined();
            checked++;
            return [i!];
          }
          return randomAnswerer(seededRandom(seed))!.ask(a);
        },
      }, seededRandom(seed));
      await createTraveller(ctx);
    }
    expect(checked).toBeGreaterThan(20);
  });
});

describe("Skill Augmentation (CRB p106)", () => {
  const make = () => {
    const t = { ...emptyTraveller(), name: "Aug", stats: { STR: 7, DEX: 7, END: 7, INT: 9, EDU: 9, SOC: 7 } } as Traveller;
    t.skills.Pilot = { level: 0, specs: { spacecraft: 2 } };
    t.skills.Admin = { level: 1, specs: {} };
    t.skills["Jack-of-all-Trades"] = { level: 1, specs: {} };
    return t;
  };
  it("asks which skill it is for, records it, and allows only one", async () => {
    const { pickItem } = await import("./benefits");
    const { augmentedSkill } = await import("./character");
    const t = make();
    const asked: { prompt: string; options: { label: string; disabled?: string }[]; hint?: number[] }[] = [];
    const answerer = {
      ask: async (a: { prompt: string; options: { label: string; disabled?: string }[]; hint?: number[] }) => {
        asked.push(a);
        if (/choose one/.test(a.prompt)) {
          const aug = a.options.findIndex((o) => o.label.startsWith("Skill Augmentation") && !o.disabled);
          return [aug >= 0 ? aug : a.options.findIndex((o) => !o.disabled)];
        }
        return [a.options.findIndex((o) => o.label === "Admin 1")];
      },
    };
    const ctx = new Ctx(t, DEFAULT_SETTINGS, answerer as never, seededRandom(1));
    await pickItem(ctx, "Cybernetic Implant", (i) => i.category === "augment" && i.cost <= 75000 && i.tl <= 12);
    const which = asked.find((a) => /DM\+1 with which skill/.test(a.prompt))!;
    expect(which.options.map((o) => o.label)).toEqual(["Admin 1", "Pilot 2"]);
    expect(which.options[which.hint![0]!]!.label).toBe("Pilot 2");
    expect(t.possessions.at(-1)).toMatchObject({ name: "Skill Augmentation (Admin)", detail: "DM+1 with Admin", cost: 50000 });
    expect(augmentedSkill(t)).toBe("Admin");
    // A second implant benefit cannot be another one.
    asked.length = 0;
    await pickItem(ctx, "Cybernetic Implant", (i) => i.category === "augment" && i.cost <= 75000 && i.tl <= 12);
    expect(asked[0]!.options.find((o) => o.label.startsWith("Skill Augmentation"))?.disabled).toBe("You can have only one skill augmentation");
  });

  it("is fitted to the job's skill when rolled for a role", async () => {
    const { pickItem } = await import("./benefits");
    const { crewAnswerer } = await import("./crew");
    const { CREW_POSITIONS, crewVariant } = await import("../rules/crew");
    const t = make();
    const pilot = crewVariant(CREW_POSITIONS.find((p) => p.id === "pilot")!, 0);
    const inner = crewAnswerer(t, seededRandom(3), pilot, 1);
    const answerer = {
      ask: async (a: Parameters<typeof inner.ask>[0]) =>
        /choose one/.test(a.prompt) ? [a.options.findIndex((o) => o.label.startsWith("Skill Augmentation"))] : inner.ask(a),
    };
    await pickItem(new Ctx(t, DEFAULT_SETTINGS, answerer, seededRandom(3)), "Cybernetic Implant", (i) => i.category === "augment" && i.cost <= 75000 && i.tl <= 12);
    expect(t.possessions.at(-1)!.name).toBe("Skill Augmentation (Pilot)");
  });
});
