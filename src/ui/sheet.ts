import { returnItem, salePrice, takeOff, type KitEdits } from "../engine/buy";
import { augmentedSkill, countedName, grouped, skillCap, skillList, totalSkillLevels, upp, type Possession, type Traveller } from "../engine/character";
import { rankTitle } from "../engine/effects";
import { careerLine, nobleTitle } from "../engine/export";
import { findCareer, hasCareer } from "../rules/careers/index";
import { checkStats, findSkill, SKILLS } from "../rules/skills";
import { findSpecies } from "../rules/species";
import { characteristicDM, STAT_NAMES } from "../rules/tables";
import type { Stat } from "../rules/types";
import { clear, el, fmtCr, keepPlace } from "./dom";

/** A number box that commits on change (Enter or leaving it), clamped to its range. */
function numIn(value: number, min: number, max: number, set: (n: number) => void, redraw: () => void, width = 52): HTMLInputElement {
  return el("input", {
    type: "number",
    class: "num-in",
    min,
    max,
    value: String(value),
    style: `width:${width}px`,
    onchange: (e: Event) => {
      const n = Math.round(Number((e.target as HTMLInputElement).value));
      if (Number.isFinite(n)) set(Math.max(min, Math.min(max, n)));
      redraw();
    },
  });
}

/** Highest skill level the editor allows. */
const MAX_LEVEL = 9;

/** Every skill as a row to change or remove, and a row to add one. CharSpec 14.2. */
function skillEditor(t: Traveller, redraw: () => void): HTMLElement {
  const rows: { label: string; level: number; max: number; set: (n: number) => void; remove: () => void }[] = [];
  for (const [name, st] of Object.entries(t.skills)) {
    const specs = Object.entries(st.specs);
    const hasSpecs = (findSkill(name)?.specialities?.length ?? 0) > 0;
    if (specs.length === 0) rows.push({ label: name, level: st.level, max: hasSpecs ? 0 : MAX_LEVEL, set: (n) => (st.level = n), remove: () => delete t.skills[name] });
    for (const [sp, lv] of specs) {
      rows.push({ label: `${name} (${sp})`, level: lv, max: MAX_LEVEL, set: (n) => (st.specs[sp] = n), remove: () => delete st.specs[sp] });
    }
  }
  rows.sort((a, b) => a.label.localeCompare(b.label));

  const skill = el("select", {}, el("option", { value: "" }, "Add a skill..."), [...SKILLS].sort((a, b) => a.name.localeCompare(b.name)).map((d) => el("option", { value: d.name }, d.name)));
  const spec = el("input", { type: "text", placeholder: "speciality", list: "spec-list", style: "width:130px", hidden: true });
  const specList = el("datalist", { id: "spec-list" });
  const level = numIn(1, 0, MAX_LEVEL, () => {}, () => {});
  skill.addEventListener("change", () => {
    const d = findSkill(skill.value);
    clear(specList);
    for (const x of d?.specialities ?? []) specList.append(el("option", { value: x }));
    spec.hidden = !d?.specialities?.length && !d?.openSpecialities;
    spec.value = "";
  });
  const add = () => {
    const d = findSkill(skill.value);
    if (!d) return;
    const lv = Math.max(0, Math.min(MAX_LEVEL, Math.round(Number(level.value)) || 0));
    const sp = spec.value.trim().toLowerCase();
    if (!sp && d.specialities?.length && lv > 0) {
      spec.focus();
      return;
    }
    const st = (t.skills[d.name] ??= { level: 0, specs: {} });
    if (sp) st.specs[sp] = lv;
    else st.level = lv;
    redraw();
  };
  return el(
    "div",
    { class: "skill-edit" },
    el(
      "ul",
      { class: "skills" },
      rows.map((r) =>
        el(
          "li",
          {},
          el("span", {}, r.label),
          el("span", {}, numIn(r.level, 0, r.max, r.set, redraw, 46), el("button", { type: "button", class: "x", title: `Remove ${r.label}`, onclick: () => (r.remove(), redraw()) }, "×")),
        ),
      ),
    ),
    el("div", { class: "row add-skill" }, skill, spec, specList, level, el("button", { type: "button", onclick: add }, "Add")),
    el("div", { class: "hint" }, "A skill with specialities needs one above level 0: Pilot (spacecraft) 2, not Pilot 2."),
  );
}

/** What can be done with a possession while editing: returned if it was just bought, else sold; or taken off. CharSpec 14.5. */
function kitButtons(t: Traveller, p: Possession, kit: KitEdits, redraw: () => void): HTMLElement[] {
  const purchase = kit.bought.find((x) => x.p === p);
  const price = salePrice(p);
  const button = (text: string, title: string, act: () => void, cls = "") => el("button", { type: "button", class: cls, title, onclick: () => (act(), redraw()) }, text);
  return [
    ...(purchase
      ? [button("Return", `Return the ${p.name} just bought: ${fmtCr(purchase.cost)} back`, () => returnItem(t, purchase, kit.bought))]
      : price
        ? [button("Sell", `Sell ${p.name} for half its price: ${fmtCr(price)}`, () => takeOff(t, p, price, kit.bought, kit.gone))]
        : []),
    button("×", `Remove ${p.name}. Nothing is refunded and characteristics stay as they are; change them by hand if need be. Undo is in the shop.`, () => takeOff(t, p, 0, kit.bought, kit.gone), "x"),
  ];
}

/**
 * The character sheet, redrawn whenever the Traveller changes. `editable`
 * lets the name, goal and notes be typed into once creation is done; `edit`
 * also opens the characteristics, age, skills, finances and equipment, and is
 * what has been bought and sold since. CharSpec 14.4, 14.5.
 */
export function renderSheet(host: HTMLElement, t: Traveller, o: { editable?: boolean; edit?: KitEdits; onEdit?: () => void; aim?: string } = {}): void {
  clear(host);
  const redraw = () =>
    keepPlace(host, () => {
      o.onEdit?.();
      renderSheet(host, t, o);
    });
  const sp = findSpecies(t.speciesId);
  const title = nobleTitle(t);
  const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

  const nameEl = o.editable
    ? el("input", {
        class: "inline",
        value: t.name,
        placeholder: "Name",
        style: "font-size:22px;font-weight:600;width:100%",
        oninput: (e: Event) => {
          t.name = (e.target as HTMLInputElement).value;
          o.onEdit?.();
        },
      })
    : el("h1", {}, `${title ? `${title} ` : ""}${t.name || "Unnamed Traveller"}`);

  const stats: Stat[] = ["STR", "DEX", "END", "INT", "EDU", "SOC", "PSI", "TER"];
  const statBoxes = stats
    .filter((s) => t.stats[s] !== undefined)
    .map((s) => {
      const v = t.stats[s]!;
      const lost = t.injuryLoss[s] ?? 0;
      return el(
        "div",
        { class: `stat${lost ? " lost" : ""}`, title: `${STAT_NAMES[s]}${lost ? `; ${lost} lost to injury` : ""}` },
        el("div", { class: "k" }, s),
        el("div", { class: "v" }, o.edit ? numIn(v, 0, 20, (n) => (t.stats[s] = n), redraw, 54) : v),
        el("div", { class: "m" }, `DM${sign(characteristicDM(v))}`),
      );
    });
  if (t.rite !== undefined) statBoxes.push(el("div", { class: "stat", title: "Rite of passage" }, el("div", { class: "k" }, "RITE"), el("div", { class: "v" }, t.rite), el("div", { class: "m" }, `DM${sign(characteristicDM(t.rite))}`)));

  const skills = skillList(t);
  // A Skill Augmentation's DM+1 shows on its skill's lines, beside the characteristic DMs (CRB p106).
  const aug = augmentedSkill(t);
  const careerRows = t.careers.map((r) => {
    const c = hasCareer(r.careerId) ? findCareer(r.careerId) : undefined;
    return el(
      "tr",
      {},
      el("td", {}, careerLine(r).replace(/, \d+ terms?, rank .*$/, "")),
      el("td", { class: "n" }, r.terms),
      el("td", {}, `${r.officer ? "O" : ""}${r.rank}${c && rankTitle(c, r) ? ` ${rankTitle(c, r)}` : ""}`),
      el("td", { class: "muted" }, r.ended ? (r.endReason ?? "left") : "serving"),
    );
  });

  const money: [string, string | HTMLElement | (string | HTMLElement)[]][] = [];
  if (o.edit) {
    money.push(["Cash", numIn(t.cash, 0, 1e12, (n) => (t.cash = n), redraw, 130)]);
    money.push(["Debt", numIn(t.debt, 0, 1e12, (n) => (t.debt = n), redraw, 130)]);
    money.push(["Pension", [numIn(t.pension, 0, 1e9, (n) => (t.pension = n), redraw, 110), " a year"]]);
    money.push(["Ship Shares", numIn(t.shipShares, 0, 10000, (n) => (t.shipShares = n), redraw, 70)]);
  } else {
    money.push(["Cash", fmtCr(t.cash)]);
    if (t.debt) money.push(["Debt", fmtCr(t.debt)]);
    if (t.pension) money.push(["Pension", `${fmtCr(t.pension)} a year`]);
    if (t.shipShares) money.push(["Ship Shares", String(t.shipShares)]);
  }
  if (t.pooled) {
    const p = t.pooled;
    money.push(["Pooled credits", [fmtCr(p.credits), el("div", { class: "faint" }, `Their part of the ${p.ship}'s account on ${p.date}, if they left her (TravellerOne)`)]]);
    if (p.stake) money.push(["Stake in paid-off ships", [fmtCr(p.stake), el("div", { class: "faint" }, "Their ship benefits and Ship Shares, spent on a ship now paid off: Cr1,000,000 a share from the account if they leave, as far as it holds")]]);
  }
  if (t.clanShares) money.push(["Clan Shares", String(t.clanShares)]);
  if (t.tasMember) money.push(["TAS", "Member of the Travellers' Aid Society"]);
  if (t.skillPackage) money.push(["Skills package", t.skillPackage]);
  if (t.anagathics.everUsed) money.push(["Anagathics", `${t.anagathics.terms} term${t.anagathics.terms === 1 ? "" : "s"}${t.anagathics.active ? ", still taking them" : ""}`]);
  if (t.ageingCrisis) money.push(["Ageing crisis", "Survived one; qualification rolls fail"]);

  const assocKinds = ["ally", "contact", "rival", "enemy"] as const;

  host.append(
    el(
      "div",
      { class: "sheet" },
      nameEl,
      el(
        "div",
        { class: "sub" },
        `${sp.name}${t.gender !== "other" ? `, ${t.gender}` : ""}, age `,
        o.edit ? numIn(t.age, 0, 999, (n) => (t.age = n), redraw, 60) : String(t.age),
        `${t.homeworld ? `, from ${t.homeworld}` : ""}${t.slave ? ", slave" : ""}`,
        " ",
        el("span", { class: "upp" }, upp(t)),
      ),
      o.aim ? el("div", { class: "aim no-print" }, o.aim) : null,
      el("div", { class: "stats" }, statBoxes),

      el("h2", { class: "section" }, `Skills `, el("span", { class: "faint" }, `(${totalSkillLevels(t)} of ${skillCap(t)} levels)`)),
      o.edit
        ? skillEditor(t, redraw)
        : skills.length
          ? el(
              "ul",
              { class: "skills" },
              skills.map((s) => {
                // The DMs of the characteristics the book's examples check it with (rules/skills.ts checkStats), beside the level.
                const dms = checkStats(s.skill, s.spec)
                  .filter((st) => t.stats[st] !== undefined)
                  .map((st) => ({ st, d: characteristicDM(t.stats[st]!) }));
                const augmented = aug !== undefined && (aug === s.skill || aug === s.name);
                return el(
                  "li",
                  {},
                  el("span", {}, s.name),
                  el(
                    "span",
                    { class: "sdm", title: dms.length ? `Checked with ${dms.map((x) => STAT_NAMES[x.st]).join(" or ")} in the Core Rulebook's examples; the referee picks for each check` : "" },
                    dms.flatMap((x, i) => [i ? " / " : "", el("span", { class: x.d ? "" : "zero" }, `${x.st} ${sign(x.d)}`)]),
                    augmented ? [dms.length ? " · " : "", el("span", { class: "aug", title: `Skill Augmentation: DM+1 on every ${aug} check, on top of the level` }, "aug +1")] : null,
                  ),
                  el("span", { class: "lv" }, s.level),
                );
              }),
            )
          : el("p", { class: "muted" }, "None yet."),

      t.careers.length
        ? [
            el("h2", { class: "section" }, "Careers"),
            el("table", { class: "t" }, el("thead", {}, el("tr", {}, el("th", {}, "Career"), el("th", { class: "n" }, "Terms"), el("th", {}, "Rank"), el("th", {}, ""))), el("tbody", {}, careerRows)),
          ]
        : null,

      el("h2", { class: "section" }, "Finances"),
      el("dl", { class: "kv" }, money.flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v)])),

      t.ships.length
        ? [
            el("h2", { class: "section" }, "Ships"),
            t.ships.map((s) =>
              el(
                "div",
                { style: "margin-bottom:6px" },
                el("strong", {}, s.name),
                ` ${s.paidPercent >= 100 ? (s.note ? "" : "owned outright") : `${s.paidPercent}% of the mortgage paid`}`,
                s.note ? el("div", { class: "muted" }, s.note) : null,
                s.quirks.length ? el("div", { class: "muted" }, `Quirks: ${s.quirks.join("; ")}`) : null,
              ),
            ),
          ]
        : null,

      t.possessions.length
        ? [
            el("h2", { class: "section" }, "Equipment"),
            el(
              "table",
              { class: "t" },
              el(
                "tbody",
                {},
                // Several of a thing are one line. While editing, those just bought are apart, since they can be returned.
                grouped(t.possessions, (p) => JSON.stringify([p.name, p.detail, p.source, o.edit?.bought.some((x) => x.p === p)])).map(({ p, all }) =>
                  el(
                    "tr",
                    {},
                    el("td", {}, countedName(p.name, all.length), p.detail ? el("div", { class: "faint" }, p.detail) : null),
                    el("td", { class: "muted" }, p.source),
                    o.edit ? el("td", { class: "no-print acts" }, kitButtons(t, all.at(-1)!, o.edit, redraw)) : null,
                  ),
                ),
              ),
            ),
          ]
        : null,

      t.associates.length
        ? [
            el("h2", { class: "section" }, "People you know"),
            el(
              "div",
              {},
              assocKinds.flatMap((k) =>
                t.associates
                  .filter((a) => a.kind === k)
                  .map((a) => el("span", { class: `pill ${k}`, title: a.origin }, `${k[0]!.toUpperCase()}${k.slice(1)}${a.note ? `: ${a.note}` : ""}`, el("span", { class: "faint" }, ` · ${a.origin}`))),
              ),
            ),
          ]
        : null,

      t.traits.length || t.wounds.length
        ? [
            el("h2", { class: "section" }, "Traits and wounds"),
            el("ul", { style: "margin:0;padding-left:18px" }, [...t.traits, ...t.wounds.map((w) => `Wound: ${w}`), ...Object.entries(t.injuryLoss).map(([s, n]) => `${s} -${n} from injury, not restored`)].map((x) => el("li", {}, x))),
          ]
        : null,

      o.editable
        ? [
            el("h2", { class: "section" }, "Why are you travelling?"),
            el("textarea", {
              class: "inline",
              rows: 2,
              placeholder: "The lure of the unknown? A fortune? Running from the past?",
              value: t.goal,
              oninput: (e: Event) => {
                t.goal = (e.target as HTMLTextAreaElement).value;
                o.onEdit?.();
              },
            }),
            el("h2", { class: "section" }, "Notes"),
            el("textarea", {
              class: "inline",
              rows: 3,
              placeholder: "Appearance, quirks, names for your contacts...",
              value: t.notes,
              oninput: (e: Event) => {
                t.notes = (e.target as HTMLTextAreaElement).value;
                o.onEdit?.();
              },
            }),
          ]
        : t.goal || t.notes
          ? [el("h2", { class: "section" }, "Notes"), el("p", {}, [t.goal, t.notes].filter(Boolean).join(" "))]
          : null,

      t.history.length
        ? el(
            "details",
            { class: "hist", open: o.editable === true },
            el("summary", {}, "Previous history"),
            el(
              "ul",
              { class: "history" },
              t.history.filter((h) => h.kind !== "roll").map((h) => el("li", { class: h.kind ?? "" }, `${h.age}: ${h.text}`)),
            ),
          )
        : null,
    ),
  );
}
