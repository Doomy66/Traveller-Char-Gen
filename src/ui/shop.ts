import { buyItem, cannotBuy, replaces, returnItem, type Purchase } from "../engine/buy";
import { augmentableSkills, SKILL_AUGMENTATION, skillAugmentationName, skillLevel, type Possession, type Traveller } from "../engine/character";
import { ITEMS, itemSkill, type Item, type ItemCategory } from "../rules/equipment";
import { STARTING_EQUIPMENT_LIMIT } from "../rules/tables";
import { clear, el, fmtCr } from "./dom";

/**
 * The equipment lists to buy from, in one of two ways:
 * - starting equipment: up to Cr10,000 of personal gear out of the
 *   Traveller's cash before play (CRB p46). Purchases are kept apart from the
 *   creation transcript so undo does not lose them;
 * - editing a finished sheet: anything the cash pays for, augments fitted as
 *   they are bought (engine/buy.ts, CharSpec 14.5). Purchases are kept for
 *   Return while the sheet stays open.
 */
export type ShopMode = { kind: "starting"; purchases: Possession[] } | { kind: "edit"; bought: Purchase[] };

/** The highest TL in the lists: editing shows everything until a lower limit is set. */
const TOP_TL = Math.max(...ITEMS.map((i) => i.tl));

const CATEGORIES: { id: ItemCategory | "all"; name: string }[] = [
  { id: "all", name: "Everything" },
  { id: "armour", name: "Armour" },
  { id: "gun", name: "Guns" },
  { id: "blade", name: "Blades" },
  { id: "melee", name: "Melee" },
  { id: "heavy", name: "Heavy weapons" },
  { id: "grenade", name: "Grenades and explosives" },
  { id: "survival", name: "Survival" },
  { id: "toolkit", name: "Toolkits" },
  { id: "science", name: "Scientific" },
  { id: "medical", name: "Medical" },
  { id: "drug", name: "Drugs" },
  { id: "comms", name: "Comms" },
  { id: "computer", name: "Computers and software" },
  { id: "sensor", name: "Sensors" },
  { id: "augment", name: "Augments" },
  { id: "vehicle", name: "Vehicles" },
  { id: "other", name: "Options and other" },
];

/** The item's skill as text and the Traveller's level in it, if the lists give it one. */
function skillFor(t: Traveller, i: Item): { text: string; level?: number; ok: boolean } | undefined {
  const s = itemSkill(i);
  if (!s) return undefined;
  const level = skillLevel(t, s.name, s.spec);
  const text = `${s.name}${s.spec ? ` (${s.spec})` : ""}${s.min ? ` ${s.min}` : ""}`;
  return { text, ...(level !== undefined ? { level } : {}), ok: level !== undefined && level >= s.min };
}

/**
 * Draw the shop. Returns a refresh for when the Traveller changes elsewhere
 * (cash, skills or gear edited on the sheet); it redraws only if something
 * the shop shows has changed.
 */
export function renderShop(host: HTMLElement, t: Traveller, mode: ShopMode, changed: () => void, maxTL = mode.kind === "edit" ? TOP_TL : 12): () => void {
  let cat: ItemCategory | "all" = "gun";
  let query = "";
  let tl = maxTL;
  let onlySkilled = false;
  const starting = mode.kind === "starting" ? mode.purchases : undefined;
  const spent = () => (starting ?? []).reduce((a, p) => a + (p.cost ?? 0), 0);
  const list = el("div", { class: "shop-list" });
  const status = el("p", { class: "muted" });
  const key = () => JSON.stringify([t.cash, t.stats, t.skills, t.possessions.map((p) => p.name)]);
  let drawn = "";

  const draw = () => {
    drawn = key();
    // Purchases taken off the sheet by hand can no longer be returned.
    if (mode.kind === "edit") for (const x of [...mode.bought]) if (!t.possessions.includes(x.p)) mode.bought.splice(mode.bought.indexOf(x), 1);
    const allowance = Math.max(0, starting ? Math.min(STARTING_EQUIPMENT_LIMIT - spent(), t.cash) : t.cash);
    status.textContent = starting
      ? `Spent ${fmtCr(spent())} of the ${fmtCr(STARTING_EQUIPMENT_LIMIT)} starting allowance. Cash left ${fmtCr(t.cash)}.`
      : `Cash ${fmtCr(t.cash)}. An augment that improves a characteristic changes it when fitted, and a higher level replaces the lower one. Return refunds the price and undoes what it changed, while this sheet stays open.`;
    clear(bought);
    // What has been bought, to return: listed above the items, and beside each item bought.
    const rows: { p: Possession; give: () => void; did?: string }[] =
      mode.kind === "starting"
        ? mode.purchases.map((p, n) => ({
            p,
            give: () => {
              mode.purchases.splice(n, 1);
              const at = t.possessions.indexOf(p);
              if (at >= 0) t.possessions.splice(at, 1);
              t.cash += p.cost ?? 0;
            },
          }))
        : mode.bought.map((x) => ({
            p: x.p,
            give: () => returnItem(t, x, mode.bought),
            did: [...Object.entries(x.stats).map(([s, d]) => `${s} ${d > 0 ? "+" : ""}${d}`), ...(x.replaced ? [`replaced ${x.replaced.p.name}`] : [])].join(", "),
          }));
    /** The last purchase of this item, to return from its row. */
    const lastOf = (i: Item) => [...rows].reverse().find((r) => r.p.name === i.name || (i.id === "skill-augmentation" && r.p.name.startsWith(`${SKILL_AUGMENTATION} (`)));
    const items = ITEMS.filter((i) => (cat === "all" || i.category === cat) && i.tl <= tl && (!query || i.name.toLowerCase().includes(query)) && (!onlySkilled || skillFor(t, i)?.ok)).sort((a, b) => a.cost - b.cost);
    clear(list);
    if (!items.length) list.append(el("p", { class: "muted" }, onlySkilled ? "Nothing here that uses a skill you have." : "Nothing matches."));
    else list.append(
      el(
        "table",
        { class: "t" },
        el("thead", {}, el("tr", {}, el("th", {}, "Item"), el("th", {}, "Skill"), el("th", { class: "n" }, "TL"), el("th", { class: "n" }, "Cost"), el("th", {}, ""))),
        el(
          "tbody",
          {},
          items.map((i) =>
            el(
              "tr",
              {},
              el("td", {}, i.name, i.stats ? el("div", { class: "faint" }, i.stats) : null),
              (() => {
                const sk = skillFor(t, i);
                if (!sk) return el("td", { class: "faint" }, "-");
                return el("td", { class: sk.ok ? "good" : "faint", title: sk.ok ? `You have ${sk.text.replace(/ \d+$/, "")} ${sk.level}` : sk.level === undefined ? "Untrained" : `You have ${sk.level}` }, sk.text, el("div", { class: "faint" }, sk.level === undefined ? "untrained" : `you: ${sk.level}`));
              })(),
              el("td", { class: "n" }, i.tl),
              el("td", { class: "n" }, fmtCr(i.cost)),
              (() => {
                // Skill Augmentation: fitted to one skill already held, one per Traveller (CRB p106).
                const aug = i.id === "skill-augmentation";
                const skills = aug ? augmentableSkills(t) : [];
                const best = Math.max(0, ...skills.map((x) => x.level));
                const pickSkill = aug
                  ? el("select", { title: "The skill it gives DM+1 with" }, ...skills.map((x) => el("option", { value: x.skill, selected: x.level === best && x === skills.find((y) => y.level === best) }, `${x.skill} ${x.level}`)))
                  : null;
                const why = cannotBuy(t, i) ?? (i.cost > allowance ? (starting ? "Over what is left of the allowance" : "More than your cash") : "");
                const upgrade = starting ? undefined : replaces(t, i);
                return el(
                  "td",
                  {},
                  pickSkill && !why ? pickSkill : null,
                  el(
                    "button",
                    {
                      disabled: !!why,
                      title: why || (upgrade ? `Replaces ${upgrade}` : ""),
                      onclick: () => {
                        const skill = pickSkill?.value;
                        if (mode.kind === "edit") buyItem(t, i, { ...(skill ? { skill } : {}), source: "Bought" }, mode.bought);
                        else {
                          const p: Possession = skill
                            ? { name: skillAugmentationName(skill), detail: `DM+1 with ${skill}`, cost: i.cost, source: "Bought" }
                            : { name: i.name, cost: i.cost, source: "Bought", ...(i.stats ? { detail: i.stats } : {}), ...(i.skill ? { skill: i.skill } : {}) };
                          mode.purchases.push(p);
                          t.possessions.push(p);
                          t.cash -= i.cost;
                        }
                        changed();
                        draw();
                      },
                    },
                    upgrade ? "Upgrade" : "Buy",
                  ),
                  (() => {
                    const r = lastOf(i);
                    return r
                      ? el(
                          "button",
                          {
                            class: "return",
                            title: `Return the ${r.p.name} just bought: ${fmtCr(r.p.cost ?? 0)} back${r.did ? `, and undo ${r.did}` : ""}`,
                            onclick: () => {
                              r.give();
                              changed();
                              draw();
                            },
                          },
                          "Return",
                        )
                      : null;
                  })(),
                );
              })(),
            ),
          ),
        ),
      ),
    );
    if (rows.length) {
      bought.append(
        el("h2", { class: "section" }, starting ? "Bought" : "Bought while editing"),
        el(
          "table",
          { class: "t" },
          el(
            "tbody",
            {},
            rows.map((r) =>
              el(
                "tr",
                {},
                el("td", {}, r.p.name, r.did ? el("div", { class: "faint" }, r.did) : null),
                el("td", { class: "n" }, fmtCr(r.p.cost ?? 0)),
                el(
                  "td",
                  {},
                  el(
                    "button",
                    {
                      onclick: () => {
                        r.give();
                        changed();
                        draw();
                      },
                    },
                    "Return",
                  ),
                ),
              ),
            ),
          ),
        ),
      );
    }
  };
  const bought = el("div");
  clear(host);
  host.append(
    el("h2", { class: "section" }, starting ? "Starting equipment" : "Buy equipment and augments"),
    status,
    bought,
    el(
      "div",
      { class: "shop-bar" },
      el(
        "select",
        { onchange: (e: Event) => ((cat = (e.target as HTMLSelectElement).value as ItemCategory), draw()) },
        CATEGORIES.map((c) => el("option", { value: c.id, selected: c.id === cat }, c.name)),
      ),
      el("input", { type: "search", placeholder: "Search", oninput: (e: Event) => ((query = (e.target as HTMLInputElement).value.toLowerCase()), draw()) }),
      el("label", { class: "check muted" }, el("input", { type: "checkbox", onchange: (e: Event) => ((onlySkilled = (e.target as HTMLInputElement).checked), draw()) }), " Only what I have the skill for"),
      el("label", { class: "muted" }, "Max TL ", el("input", { type: "number", min: 0, max: 20, value: String(tl), style: "width:56px", oninput: (e: Event) => ((tl = Number((e.target as HTMLInputElement).value) || 0), draw()) })),
    ),
    list,
  );
  draw();
  return () => {
    if (key() !== drawn) draw();
  };
}
