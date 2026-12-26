import "./style.css";
import "./app.css";
import { SKILL_MAX_LEVEL } from "./rules/tables";
import { emptyTraveller, upp, type Gender, type Traveller } from "./engine/character";
import { DEFAULT_SETTINGS, type Settings, type Step } from "./engine/context";
import { CREW_TRIES, crewAnswerer, crewLevel, roleHints, roleStatAdvice } from "./engine/crew";
import { newSeed } from "./engine/dice";
import type { KitEdits } from "./engine/buy";
import { makeNpc, npcSpecies } from "./engine/npc";
import { careerLine, toCsv, toMarkdown, toText } from "./engine/export";
import { fromFoundry, isFoundryActor } from "./engine/foundry";
import { fromTravellerOne, isTravellerOneSave, travellerOneCrew } from "./engine/travellerone";
import { CREW_POSITIONS, crewSkillText, crewVariant, skillGroups, type CrewPosition } from "./rules/crew";
import { randomName } from "./rules/names";
import { SPECIES } from "./rules/species";
import { ScreenAnswerer } from "./ui/ask";
import { clear, download, el, fmtCr, toast } from "./ui/dom";
import { exportCrew, leaveCrew, renderCrew } from "./ui/crew";
import { renderRules } from "./ui/rules";
import { Session, type SavedTraveller } from "./ui/session";
import { renderSheet } from "./ui/sheet";
import { renderShop } from "./ui/shop";
import { APP_VERSION, HELP, RELEASE_NOTES, suggestionLink } from "./version";

/**
 * The application: a landing, a setup form, the conversation that makes a
 * Traveller, the finished sheet, a crowd of NPCs and a rules browser.
 * CharSpec 10.
 */

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const left = $("left");
const sheet = $("sheet");
const barSub = $("bar-sub");
const STORE = "traveller-char-gen.session";
const SETTINGS_STORE = "traveller-char-gen.settings";

let session: Session | undefined;
let answerer: ScreenAnswerer | undefined;
let mode: "setup" | "create" | "done" | "crowd" | "crew" | "rules" | "npc" | "imported" = "setup";
/** How many Travellers "Roll it all for me" rolled to find one for the role aimed at. */
let aimTries: number | undefined;
/** Bumped when the user goes Home, so a role roll still running knows to stop. */
let homeVisits = 0;

/** The post a Traveller is aiming for, with any narrower skill chosen. CharSpec 5.5. */
function aimedPost(s: Settings): CrewPosition | undefined {
  const p = s.aim && CREW_POSITIONS.find((x) => x.id === s.aim!.post);
  return p ? crewVariant(p, s.aim!.option) : undefined;
}

/** The skill level a new Traveller's role is aimed at unless the setup says otherwise (CharSpec 5.5). */
const AIM_LEVEL = 2;

/** The skill level the role is aimed at; 1 in files saved before the level could be chosen. */
function aimLevel(s: Settings): number {
  return s.aim?.level ?? 1;
}

/** What a post needs: "Pilot (spacecraft)", "Engineer (j-drive) or Engineer (m-drive)", "Pilot (spacecraft) and Astrogation". */
function postNeeds(p: CrewPosition): string {
  return skillGroups(p)
    .map((g) => g.map(crewSkillText).join(" or "))
    .join(" and ");
}

$("landing-version").textContent = `Version ${APP_VERSION}`;
($("landing-help") as HTMLAnchorElement).href = HELP;
($("landing-notes") as HTMLAnchorElement).href = RELEASE_NOTES;
($("landing-suggest") as HTMLAnchorElement).href = suggestionLink();

// ---------------------------------------------------------------- storage

function store(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private window or full: nothing to do */
  }
}
function recall<T>(key: string): T | undefined {
  try {
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : undefined;
  } catch {
    return undefined;
  }
}
let saveTimer: number | undefined;
function autosave(): void {
  if (!session) return;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => session && store(STORE, session.save()), 300);
}
if (recall<SavedTraveller>(STORE)) $("landing-resume").hidden = false;

// ---------------------------------------------------------------- screens

function show(screen: "landing" | "work"): void {
  document.body.classList.toggle("at-landing", screen === "landing");
}

function bar(): void {
  const creating = mode === "create" || mode === "done";
  $<HTMLButtonElement>("btn-undo").hidden = !creating;
  $<HTMLButtonElement>("btn-auto").hidden = mode !== "create";
  $<HTMLButtonElement>("btn-save").hidden = !creating && mode !== "npc" && mode !== "imported";
  $<HTMLButtonElement>("btn-export").hidden = !(creating || mode === "npc" || mode === "crowd" || mode === "crew" || mode === "imported");
  $<HTMLButtonElement>("btn-print").hidden = mode === "setup" || mode === "rules";
  $<HTMLButtonElement>("btn-undo").disabled = !session || session.decisions === 0;
  if (session && (mode === "create" || mode === "done")) {
    const t = session.t;
    barSub.textContent = `${t.name || "New Traveller"} · ${upp(t)} · age ${t.age}${mode === "done" ? " · finished" : ""}`;
  } else if (mode === "imported" && imported) {
    barSub.textContent = `${imported.t.name || "Imported Traveller"} · ${upp(imported.t)} · age ${imported.t.age} · ${imported.from === EDITED_FROM ? "edited" : "imported"}`;
  } else barSub.textContent = { setup: "New Traveller", crowd: "A crowd of NPCs", crew: "A ship's crew", rules: "The rules", npc: "Quick NPC", create: "", done: "", imported: "" }[mode];
}

$("home").addEventListener("click", () => {
  homeVisits++;
  answerer?.cancel();
  if (session?.ctx) session.ctx.aborted = true;
  leaveCrew();
  show("landing");
  if (recall<SavedTraveller>(STORE)) $("landing-resume").hidden = false;
});

// ---------------------------------------------------------------- setup

function setupScreen(): void {
  mode = "setup";
  show("work");
  bar();
  const saved = recall<Partial<Settings>>(SETTINGS_STORE) ?? {};
  const s: Settings = { ...DEFAULT_SETTINGS, ...saved };
  const t = emptyTraveller();
  clear(left);
  clear(sheet);

  const name = el("input", { type: "text", placeholder: "Name your Traveller first; trust the book on this", value: "" });
  const rollName = el("button", { type: "button", title: "A random name", onclick: () => (name.value = randomName(Math.random, species.value)) }, "Random");
  const gender = el("select", {}, el("option", { value: "female" }, "Female"), el("option", { value: "male" }, "Male"), el("option", { value: "other", selected: true }, "Other or unstated"));
  const homeworld = el("input", { type: "text", placeholder: "Optional: name and UWP, e.g. Regina A788899-C" });
  const setting = el("select", {}, el("option", { value: "core", selected: s.setting === "core" }, "Third Imperium (Core Rulebook)"), el("option", { value: "glorious-empire", selected: s.setting === "glorious-empire" }, "Glorious Empire (Aslan and their slaves)"));
  const species = el("select", {});
  const fillSpecies = () => {
    clear(species);
    for (const sp of SPECIES.filter((x) => x.settings.includes(setting.value as Settings["setting"]))) species.append(el("option", { value: sp.id }, sp.name));
    speciesNote.textContent = SPECIES.find((x) => x.id === species.value)?.description ?? "";
  };
  const speciesNote = el("div", { class: "hint" });
  setting.addEventListener("change", fillSpecies);
  species.addEventListener("change", () => (speciesNote.textContent = SPECIES.find((x) => x.id === species.value)?.description ?? ""));
  const statMethod = el(
    "select",
    {},
    el("option", { value: "assign", selected: s.statMethod === "assign" }, "Roll six times, arrange as you like"),
    el("option", { value: "order", selected: s.statMethod === "order" }, "Roll in order, STR to SOC"),
    el("option", { value: "manual", selected: s.statMethod === "manual" }, "Type in characteristics rolled elsewhere"),
  );
  const check = (label: string, on: boolean, hint: string) => {
    const box = el("input", { type: "checkbox", checked: on });
    return { box, row: [el("label", { class: "check full" }, box, label), el("div", { class: "hint" }, hint)] };
  };
  const psi = check("Psionics are in play", s.psionics, "PSI is tested only with the referee's leave (CRB p228); off, psionic events come to nothing.");
  const basic = check("Basic training replaces the first term's skill roll", s.basicTrainingReplacesRoll, "As CRB p18 reads. Off, a first term gets basic training and a skill roll too.");
  const manual = check("I roll my own dice", s.manualDice, "Every roll asks for the dice you threw.");
  const group = el("input", { type: "number", min: 1, max: 12, value: String(s.groupSize), style: "width:70px" });
  fillSpecies();
  const aimPost = el(
    "select",
    {},
    el("option", { value: "" }, "No particular role"),
    // Not remembered from the last Traveller: a role carried over unnoticed would steer this one.
    CREW_POSITIONS.map((p) => el("option", { value: p.id }, p.name)),
  );
  const aimOption = el("select", {});
  // The skill level wanted: 2 unless changed (CharSpec 5.5).
  const aimLevelSel = el("select", { title: "The skill level the job needs" }, [1, 2, 3, 4].map((lv) => el("option", { value: String(lv), selected: lv === AIM_LEVEL }, `at level ${lv}`)));
  const aimNote = el("div", { class: "hint" });
  const fillAim = () => {
    const keep = aimOption.value || "0";
    clear(aimOption);
    const p = CREW_POSITIONS.find((x) => x.id === aimPost.value);
    aimOption.hidden = !p?.options?.length;
    if (p?.options?.length) {
      aimOption.append(
        el("option", { value: "0" }, `Any: ${postNeeds(p)}`),
        ...p.options.map((o, i) => el("option", { value: String(i + 1), selected: keep === String(i + 1) }, o.label)),
      );
    }
    aimLevelSel.hidden = !p;
    const lv = Number(aimLevelSel.value) || AIM_LEVEL;
    const v = p && crewVariant(p, Number(aimOption.value) || 0);
    aimNote.textContent = v
      ? `The job needs ${postNeeds(v)} at level ${lv}. Roll it all for me rolls Travellers until one has it, as TravellerOne hires crew (${CREW_TRIES} at most). Finish for me, at any point, makes the choices someone wanting the job would.`
      : "Optional: a ship's post to aim for, as TravellerOne's crew are rolled.";
  };
  aimPost.addEventListener("change", () => ((aimOption.value = "0"), fillAim()));
  aimOption.addEventListener("change", fillAim);
  aimLevelSel.addEventListener("change", fillAim);
  fillAim();

  const begin = (auto: boolean) => {
    const settings: Settings = {
      setting: setting.value as Settings["setting"],
      statMethod: statMethod.value as Settings["statMethod"],
      psionics: psi.box.checked,
      basicTrainingReplacesRoll: basic.box.checked,
      manualDice: manual.box.checked && !auto,
      groupSize: Math.max(1, Number(group.value) || 4),
      ...(aimPost.value ? { aim: { post: aimPost.value, option: Number(aimOption.value) || 0, level: Number(aimLevelSel.value) || AIM_LEVEL } } : {}),
    };
    store(SETTINGS_STORE, settings);
    t.name = name.value.trim() || (auto ? randomName(Math.random, species.value) : "");
    t.speciesId = species.value;
    t.gender = gender.value as Gender;
    t.homeworld = homeworld.value.trim();
    session = new Session(t, settings);
    aimTries = undefined;
    if (auto && aimedPost(settings)) void rollForRole();
    else startCreation(auto);
  };

  left.append(
    el("h2", { class: "section" }, "A new Traveller"),
    el(
      "div",
      { class: "setup" },
      el("label", {}, "Name"),
      el("div", { class: "row" }, name, rollName),
      el("label", {}, "Setting"),
      setting,
      el("label", {}, "Species"),
      species,
      speciesNote,
      el("label", {}, "Gender"),
      gender,
      el("div", { class: "hint" }, "Matters only in the Glorious Empire, where some assignments are for one sex."),
      el("label", {}, "Homeworld"),
      homeworld,
      el("label", {}, "Characteristics"),
      statMethod,
      el("label", {}, "Aiming for"),
      el("div", { class: "row" }, aimPost, aimOption, aimLevelSel),
      aimNote,
      el("label", {}, "Players"),
      el("div", { class: "row" }, group, el("span", { class: "muted" }, "in the group, to share out the skills package")),
      psi.row,
      basic.row,
      manual.row,
    ),
    el("div", { class: "begin" }, el("button", { class: "primary", onclick: () => begin(false) }, "Begin"), el("button", { onclick: () => begin(true) }, "Roll it all for me")),
  );
  sheet.append(
    el("h2", { class: "section" }, "How it goes"),
    el(
      "ol",
      { class: "muted", style: "padding-left:18px;line-height:1.7" },
      el("li", {}, "Roll characteristics and pick background skills."),
      el("li", {}, "Each four-year term: university, an academy, or a career. Qualify, train, survive, meet the term's event, advance."),
      el("li", {}, "Leave a career to muster out: cash, gear, ship shares, contacts."),
      el("li", {}, "From the fourth term, age. Anagathics hold it back, at a price."),
      el("li", {}, "Stop when you like: pick the group's skills package, add connections, buy starting gear."),
    ),
    el("p", { class: "muted" }, "Every roll is in the history. Undo takes back the last decision you made, dice and all after it."),
  );
  name.focus();
}

// ---------------------------------------------------------------- creation

function historyList(t: Traveller): HTMLElement {
  return el(
    "ul",
    { class: "history" },
    t.history.map((h) => el("li", { class: `${h.kind ?? ""}${/^Term \d+ \(age/.test(h.text) ? " term" : ""}` }, h.text)),
  );
}

let histHost: HTMLElement;
let askHost: HTMLElement;
function drawCreation(): void {
  if (!session) return;
  const t = session.t;
  clear(histHost);
  histHost.append(historyList(t));
  renderSheet(sheet, t, mode === "done" ? { editable: true, onEdit: () => (session!.capturePost(), autosave(), bar()) } : { aim: aimProgress(t) });
  bar();
  autosave();
}

function startCreation(auto: boolean, replay = session?.transcript ?? []): void {
  if (!session) return;
  mode = "create";
  show("work");
  answerer?.cancel();
  clear(left);
  histHost = el("div");
  askHost = el("div");
  left.append(histHost, askHost);
  answerer = new ScreenAnswerer(() => askHost, Math.random, () => {
    drawCreation();
    left.scrollTop = left.scrollHeight;
  });
  if (auto) answerer.auto = true;
  const s = session;
  const post = aimedPost(s.settings);
  if (post) {
    answerer.fallback = crewAnswerer(() => s.t, Math.random, post, aimLevel(s.settings));
    // The job's careers stay marked past level 1, toward a better skill, up to the most creation allows (CharSpec 5.5.1).
    answerer.roleHint = { name: post.name.toLowerCase(), pick: (a) => roleHints(s.t, post, SKILL_MAX_LEVEL, a), suggest: (a) => roleStatAdvice(post, a) };
  }
  bar();
  void s.run(answerer, replay, () => drawCreation()).then(() => {
    if (session !== s || s.running) return;
    if (s.error) {
      askHost.append(el("div", { class: "ask" }, el("h3", { class: "warn" }, "Something went wrong"), el("p", {}, String(s.error)), el("p", { class: "muted" }, "Undo and try another path, and please report it.")));
      return;
    }
    if (s.ctx && !s.ctx.aborted) doneScreen();
  });
}

/**
 * "Roll it all for me" with a role: roll Travellers making the choices someone
 * wanting the job would, until one has its skill at level 1, as TravellerOne
 * hires crew; at most CREW_TRIES, keeping the closest. The one kept is then
 * replayed from its transcript, so Undo works on it as on any other.
 * CharSpec 5.5.
 */
async function rollForRole(): Promise<void> {
  const s = session;
  const post = s && aimedPost(s.settings);
  if (!s || !post) return;
  const want = aimLevel(s.settings);
  mode = "create";
  show("work");
  answerer?.cancel();
  clear(left);
  clear(sheet);
  const status = el("p", { class: "muted" });
  left.append(el("h2", { class: "section" }, `Rolling for the ${post.name.toLowerCase()}'s job`), el("p", {}, `Looking for a Traveller with ${postNeeds(post)} at level ${want}.`), status);
  bar();
  let best: { transcript: Step[]; level: number; tries: number } | undefined;
  const visit = homeVisits;
  for (let i = 1; i <= CREW_TRIES; i++) {
    status.textContent = `Traveller ${i} of up to ${CREW_TRIES}`;
    // Let the page draw, and let the user leave.
    await new Promise((r) => setTimeout(r));
    if (session !== s || mode !== "create" || homeVisits !== visit) return;
    const probe = new Session(s.setup, s.settings);
    await probe.run(crewAnswerer(() => probe.t, Math.random, post, want), [], () => {});
    const level = probe.error ? -9 : probe.t.dead ? -2 : crewLevel(probe.t, post);
    if (!best || level > best.level) best = { transcript: probe.transcript, level, tries: i };
    if (level >= want) break;
  }
  if (session !== s || mode !== "create" || homeVisits !== visit || !best) return;
  aimTries = best.level >= want ? best.tries : CREW_TRIES;
  startCreation(true, best.transcript);
}

/** The skills a Traveller does a post's job with, at their levels: "Science (physics) 1", "Pilot (spacecraft) 2 and Astrogation 1". */
function postHeld(t: Traveller, p: CrewPosition): string {
  return skillGroups(p)
    .map((g) => {
      let best = { text: "", level: -1 };
      for (const k of g) {
        const e = t.skills[k.skill];
        if (!e) continue;
        const cands: [string, number | undefined][] = k.spec ? [[k.spec, e.specs[k.spec] ?? e.level]] : [["", e.level], ...Object.entries(e.specs)];
        for (const [spec, level] of cands) if (level !== undefined && level > best.level) best = { text: spec ? `${k.skill} (${spec})` : k.skill, level };
      }
      return `${best.text} ${best.level}`;
    })
    .join(" and ");
}

/** While a Traveller is being made: how they stand for the role aimed at, if any. */
function aimProgress(t: Traveller): string | undefined {
  const post = session && aimedPost(session.settings);
  if (!post) return undefined;
  const level = crewLevel(t, post);
  const want = aimLevel(session!.settings);
  const job = `Aiming for the ${post.name.toLowerCase()}'s job: `;
  if (level >= SKILL_MAX_LEVEL) return `${job}${postHeld(t, post)}, the most creation allows.`;
  if (level >= want) return `${job}${postHeld(t, post)}, enough for the job; its careers stay marked, toward more.`;
  return `${job}needs ${postNeeds(post)} ${want}${level >= 0 ? `; has ${postHeld(t, post)}` : ""}.`;
}

/** A line on the finished screen about the role aimed at, if any. */
function aimLine(t: Traveller): HTMLElement | string {
  const post = session && aimedPost(session.settings);
  if (!post || t.dead) return "";
  const level = crewLevel(t, post);
  const want = aimLevel(session!.settings);
  const rolled = aimTries ? ` ${aimTries === 1 ? "The first Traveller rolled." : `${aimTries} Travellers rolled.`}` : "";
  const held = level >= 0 ? ` Has ${postHeld(t, post)}.` : "";
  return el(
    "p",
    { class: level >= want ? "detail" : "detail warn" },
    level >= want
      ? `Aimed at the ${post.name.toLowerCase()}'s job: ${postHeld(t, post)}.${rolled}`
      : `Aimed at the ${post.name.toLowerCase()}'s job, but no ${postNeeds(post)} at level ${want}.${held}${aimTries ? ` The closest of ${aimTries}.` : ""}`,
  );
}

function doneScreen(): void {
  if (!session) return;
  mode = "done";
  const t = session.t;
  clear(askHost);
  const shopHost = el("div");
  askHost.append(
    el(
      "div",
      { class: "ask done" },
      el("h3", {}, t.dead ? "The Traveller did not survive." : `${t.name || "Your Traveller"} is ready to travel.`),
      el("p", { class: "detail" }, `Age ${t.age}, ${fmtCr(t.cash)} in hand${t.debt ? `, ${fmtCr(t.debt)} owed` : ""}. Name them, say why they travel, and spend up to Cr10,000 on gear.`),
      aimLine(t),
      el(
        "div",
        { class: "foot" },
        el("button", { class: "primary", onclick: () => saveFile() }, "Save"),
        el("button", { onclick: () => exportDialog(t) }, "Export"),
        el("button", { onclick: () => printSheet() }, "Print"),
        el("button", { title: "Change characteristics, age, skills and money by hand, and buy equipment and augments", onclick: () => editFinished() }, "Edit"),
        el("button", { onclick: () => setupScreen() }, "Another"),
      ),
    ),
    shopHost,
  );
  if (!t.dead) renderShop(shopHost, t, { kind: "starting", purchases: session.post.purchases }, () => (renderSheet(sheet, t, { editable: true, onEdit: () => (session!.capturePost(), autosave()) }), autosave()));
  drawCreation();
}

$("btn-undo").addEventListener("click", undo);
function undo(): void {
  if (!session || mode === "setup") return;
  const tr = session.undoTranscript();
  if (!tr) return;
  // The count of Travellers rolled for a role describes the one rolled, not one changed by hand.
  aimTries = undefined;
  session.capturePost();
  startCreation(false, tr);
}
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "z" && (mode === "create" || mode === "done") && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
    e.preventDefault();
    undo();
  }
});
$("btn-auto").addEventListener("click", () => answerer?.finishForMe());
$("btn-print").addEventListener("click", () => printSheet());
$("btn-save").addEventListener("click", () => saveFile());
$("btn-export").addEventListener("click", () => {
  if (mode === "crowd") exportCrowd();
  else if (mode === "crew") exportCrew();
  else if (mode === "imported" && imported) exportDialog(imported.t);
  else if (session) exportDialog(session.t);
  else if (npc) exportDialog(npc);
});

function fileName(t: Traveller, ext: string): string {
  return `${(t.name || "traveller").replace(/[^\w\- ]+/g, "").trim() || "traveller"}.${ext}`;
}

function saveFile(): void {
  if (mode === "npc" && npc) {
    download(fileName(npc, "md"), toMarkdown(npc), "text/markdown");
    return;
  }
  if (mode === "imported" && imported) {
    download(fileName(imported.t, "traveller"), JSON.stringify(importedSave(imported), null, 1), "application/json");
    toast("Saved");
    return;
  }
  if (!session) return;
  download(fileName(session.t, "traveller"), JSON.stringify(session.save(), null, 1), "application/json");
  toast("Saved");
}

const PRINT_STORE = "traveller-char-gen.print-history";

/**
 * Print the sheet, asking first whether to include the history (term by term) or only the sheet itself:
 * characteristics, skills, careers, finances, gear and people. The choice is remembered. CharSpec 10.
 */
function printSheet(): void {
  const hist = sheet.querySelector<HTMLDetailsElement>("details.hist");
  if (!hist) {
    window.print();
    return;
  }
  const last = recall<boolean>(PRINT_STORE) === true;
  const go = (withHistory: boolean) => {
    d.close();
    store(PRINT_STORE, withHistory);
    const wasOpen = hist.open;
    hist.open = withHistory;
    document.body.classList.toggle("print-brief", !withHistory);
    // After the dialog has gone from the page.
    requestAnimationFrame(() => {
      window.print();
      hist.open = wasOpen;
      document.body.classList.remove("print-brief");
    });
  };
  const brief = el("button", { class: last ? "" : "primary", onclick: () => go(false) }, "Sheet only");
  const full = el("button", { class: last ? "primary" : "", onclick: () => go(true) }, "Sheet and history");
  const d = el(
    "dialog",
    {},
    el("h3", { style: "margin-top:0" }, "Print"),
    el("p", { class: "muted", style: "margin-top:0" }, "The sheet alone (characteristics, skills, careers, finances, gear and people), or with their history, term by term, after it."),
    el("div", { class: "begin" }, brief, full, el("button", { onclick: () => d.close() }, "Cancel")),
  );
  d.addEventListener("close", () => d.remove());
  document.body.append(d);
  d.showModal();
  (last ? full : brief).focus();
}

function exportDialog(t: Traveller): void {
  const text = toText(t);
  const pre = el("pre", {}, text);
  const d = el(
    "dialog",
    {},
    el("h3", { style: "margin-top:0" }, "Export"),
    pre,
    el(
      "div",
      { class: "begin" },
      el("button", { class: "primary", onclick: () => navigator.clipboard?.writeText(text).then(() => toast("Copied")) }, "Copy text"),
      el("button", { onclick: () => download(fileName(t, "md"), toMarkdown(t), "text/markdown") }, "Download Markdown"),
      el("button", { onclick: () => download(fileName(t, "txt"), text) }, "Download text"),
      el("button", { onclick: () => d.close() }, "Close"),
    ),
  );
  d.addEventListener("close", () => d.remove());
  document.body.append(d);
  d.showModal();
}

// ---------------------------------------------------------------- open and resume

$("landing-new").addEventListener("click", () => setupScreen());
$("landing-open").addEventListener("click", () => $<HTMLInputElement>("file-open").click());
$("file-open").addEventListener("change", async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = "";
  if (!f) return;
  try {
    const data: unknown = JSON.parse(await f.text());
    if (isFoundryActor(data)) {
      const { t, warnings } = fromFoundry(data);
      importedScreen({ t, warnings, from: "Foundry VTT (Mongoose Traveller 2e)" });
    } else if (isTravellerOneSave(data)) crewPicker(data, f.name);
    else openSaved(data as SavedTraveller);
  } catch (err) {
    alert(`That file could not be opened: ${String(err)}`);
  }
});
$("landing-resume").addEventListener("click", () => {
  const s = recall<SavedTraveller>(STORE);
  if (s) openSaved(s);
});
function openSaved(s: SavedTraveller): void {
  if (s.imported && s.traveller) {
    importedScreen({ t: s.traveller, warnings: s.imported.warnings ?? [], from: s.imported.from });
    return;
  }
  session = Session.load(s);
  aimTries = undefined;
  startCreation(false, s.transcript);
}

// ---------------------------------------------------------------- imported

/**
 * A finished sheet with no transcript, so no undo: a character brought in from elsewhere (CharSpec 13, 14), or one
 * made here and then edited by hand (CharSpec 14.2).
 */
let imported: { t: Traveller; warnings: string[]; from: string } | undefined;
const EDITED_FROM = "Traveller-Char-Gen, edited by hand";

/** An imported or edited sheet as a .traveller file: the Traveller is all there is. */
function importedSave(x: { t: Traveller; warnings: string[]; from: string }): SavedTraveller {
  return {
    format: "traveller-char-gen",
    version: 1,
    setup: emptyTraveller(),
    settings: { ...DEFAULT_SETTINGS },
    transcript: [],
    post: { name: x.t.name, goal: x.t.goal, notes: x.t.notes, purchases: [] },
    traveller: x.t,
    imported: { from: x.from, warnings: x.warnings },
  };
}

/** Edit a character made here: hand changes cannot be replayed, so it becomes a fixed sheet without undo. */
function editFinished(): void {
  if (!session) return;
  if (!confirm("Changes made by hand can't be replayed from the dice, so Undo stops working for this Traveller. Edit the sheet?")) return;
  session.capturePost();
  importedScreen({ t: session.t, warnings: [], from: EDITED_FROM }, true);
}

/** Pick which of a TravellerOne save's crew to bring in. CharSpec 14. */
function crewPicker(data: unknown, file: string): void {
  answerer?.cancel();
  if (session?.ctx) session.ctx.aborted = true;
  session = undefined;
  mode = "imported";
  imported = undefined;
  show("work");
  clear(left);
  clear(sheet);
  const crew = travellerOneCrew(data);
  left.append(
    el(
      "div",
      { class: "ask" },
      el("h3", {}, "Which crew member?"),
      el("p", { class: "detail" }, `${file} is a TravellerOne saved game. Pick the crew member to bring in, for a solo adventure away from the ship.`),
      crew.length ? null : el("p", { class: "warn" }, "There is no crew in this save."),
      el(
        "div",
        { class: "opts" },
        crew.map((c) =>
          el(
            "button",
            {
              type: "button",
              class: "opt",
              onclick: () => {
                const { t, warnings } = fromTravellerOne(data, c.index);
                importedScreen({ t, warnings, from: `TravellerOne (${t.pooled?.ship ?? "the ship"}, ${t.pooled?.date ?? "saved game"})` });
              },
            },
            el("span", {}, c.name),
            el("span", { class: "faint" }, ` ${c.post} · ${c.upp} · age ${c.age}`),
          ),
        ),
      ),
    ),
  );
  bar();
}

function importedScreen(x: { t: Traveller; warnings: string[]; from: string }, editing = false): void {
  answerer?.cancel();
  if (session?.ctx) session.ctx.aborted = true;
  session = undefined;
  // A pending autosave of the session left behind must not overwrite this sheet.
  window.clearTimeout(saveTimer);
  imported = x;
  mode = "imported";
  show("work");
  clear(left);
  const t = x.t;
  const save = () => {
    bar();
    store(STORE, importedSave(x));
  };
  // While editing, the shop sells from cash (CharSpec 14.5); what is bought or sold can be undone while this screen is open.
  const shopHost = el("div");
  const kit: KitEdits = { bought: [], gone: [] };
  let refreshShop: (() => void) | undefined;
  const edited = () => {
    save();
    refreshShop?.();
  };
  const draw = () => renderSheet(sheet, t, { editable: true, ...(editing ? { edit: kit } : {}), onEdit: edited });
  const drawShop = () => {
    clear(shopHost);
    refreshShop = editing ? renderShop(shopHost, t, { kind: "edit", kit }, () => (draw(), save())) : undefined;
  };
  const editBtn = el("button", { title: "Change characteristics, age, skills and money by hand, and buy equipment and augments" }, editing ? "Done editing" : "Edit");
  editBtn.addEventListener("click", () => {
    editing = !editing;
    editBtn.textContent = editing ? "Done editing" : "Edit";
    draw();
    drawShop();
  });
  const handMade = x.from === EDITED_FROM;
  left.append(
    el(
      "div",
      { class: "ask done" },
      el("h3", {}, `${t.name || "This Traveller"}, ${handMade ? "edited" : "imported"}`),
      el(
        "p",
        { class: "detail" },
        handMade
          ? "Made here, then changed by hand. The sheet is kept as it stands, so there is nothing to undo or replay. Save it as a .traveller file."
          : `From ${x.from}. The file holds the finished character, not how they were made, so there is nothing to undo or replay. Check the sheet, then save it here as a .traveller file.`,
      ),
      x.warnings.length ? el("ul", { class: "warn-list" }, x.warnings.map((w) => el("li", { class: "warn" }, w))) : null,
      el(
        "div",
        { class: "foot" },
        el("button", { class: "primary", onclick: () => saveFile() }, "Save"),
        editBtn,
        el("button", { onclick: () => exportDialog(t) }, "Export"),
        el("button", { onclick: () => printSheet() }, "Print"),
      ),
    ),
    shopHost,
    el("h2", { class: "section" }, "From the file"),
    historyList(t),
  );
  draw();
  drawShop();
  bar();
  if (editing) store(STORE, importedSave(x));
}

// ---------------------------------------------------------------- quick NPC

let npc: Traveller | undefined;
function rollNpc(settings: Settings, species: string, seed = newSeed()): Promise<Traveller> {
  return makeNpc(settings, species, seed);
}

$("landing-npc").addEventListener("click", () => npcScreen());
function npcScreen(): void {
  mode = "npc";
  show("work");
  session = undefined;
  const s: Settings = { ...DEFAULT_SETTINGS, ...(recall<Partial<Settings>>(SETTINGS_STORE) ?? {}) };
  clear(left);
  const setting = el("select", {}, el("option", { value: "core", selected: s.setting === "core" }, "Third Imperium"), el("option", { value: "glorious-empire", selected: s.setting === "glorious-empire" }, "Glorious Empire"));
  const species = el("select", {});
  const fill = () => {
    clear(species);
    species.append(el("option", { value: "*" }, "Any"));
    for (const sp of SPECIES.filter((x) => x.settings.includes(setting.value as Settings["setting"]))) species.append(el("option", { value: sp.id }, sp.name));
  };
  setting.addEventListener("change", fill);
  fill();
  const hist = el("div");
  const go = async () => {
    const st = { ...s, setting: setting.value as Settings["setting"] };
    const pool = SPECIES.filter((x) => x.settings.includes(st.setting));
    const sp = species.value === "*" ? pool[Math.floor(Math.random() * pool.length)]!.id : species.value;
    npc = await rollNpc(st, sp);
    renderSheet(sheet, npc, { editable: true });
    clear(hist);
    hist.append(el("h2", { class: "section" }, "How they got here"), historyList(npc));
    bar();
  };
  left.append(
    el("h2", { class: "section" }, "Quick NPC"),
    el("div", { class: "setup" }, el("label", {}, "Setting"), setting, el("label", {}, "Species"), species),
    el("div", { class: "begin" }, el("button", { class: "primary", onclick: go }, "Roll another"), el("button", { onclick: () => npc && exportDialog(npc) }, "Export")),
    hist,
  );
  bar();
  void go();
}

// ---------------------------------------------------------------- a crowd

let crowd: Traveller[] = [];
$("landing-batch").addEventListener("click", () => crowdScreen());
function crowdScreen(): void {
  mode = "crowd";
  show("work");
  session = undefined;
  clear(left);
  clear(sheet);
  const count = el("input", { type: "number", min: 1, max: 200, value: "12", style: "width:80px" });
  const setting = el("select", {}, el("option", { value: "core" }, "Third Imperium"), el("option", { value: "glorious-empire" }, "Glorious Empire"));
  const table = el("div");
  const draw = () => {
    clear(table);
    table.append(
      el(
        "table",
        { class: "t crowd" },
        el("thead", {}, el("tr", {}, el("th", {}, "Name"), el("th", {}, "UPP"), el("th", { class: "n" }, "Age"), el("th", {}, "Careers"))),
        el(
          "tbody",
          {},
          crowd.map((t) =>
            el(
              "tr",
              { onclick: () => renderSheet(sheet, t, { editable: true }) },
              el("td", {}, t.name, el("div", { class: "faint" }, SPECIES.find((s) => s.id === t.speciesId)?.name ?? "")),
              el("td", { style: "font-family:monospace" }, upp(t)),
              el("td", { class: "n" }, t.age),
              el("td", { class: "muted" }, t.careers.map(careerLine).join("; ")),
            ),
          ),
        ),
      ),
    );
  };
  const go = async () => {
    const n = Math.max(1, Math.min(200, Number(count.value) || 12));
    const st: Settings = { ...DEFAULT_SETTINGS, setting: setting.value as Settings["setting"] };
    crowd = [];
    for (let i = 0; i < n; i++) {
      crowd.push(await rollNpc(st, npcSpecies(st.setting)));
    }
    draw();
    if (crowd[0]) renderSheet(sheet, crowd[0], { editable: true });
  };
  left.append(
    el("h2", { class: "section" }, "A crowd of NPCs"),
    el("div", { class: "setup" }, el("label", {}, "How many"), count, el("label", {}, "Setting"), setting),
    el("div", { class: "begin" }, el("button", { class: "primary", onclick: go }, "Roll them"), el("button", { onclick: exportCrowd }, "Export all")),
    el("p", { class: "muted" }, "Click one to see the sheet."),
    table,
  );
  bar();
  void go();
}
function exportCrowd(): void {
  if (!crowd.length) return;
  const d = el(
    "dialog",
    {},
    el("h3", { style: "margin-top:0" }, `Export ${crowd.length} NPCs`),
    el(
      "div",
      { class: "begin" },
      el("button", { class: "primary", onclick: () => download("npcs.csv", toCsv(crowd), "text/csv") }, "CSV"),
      el("button", { onclick: () => download("npcs.md", crowd.map((t) => toMarkdown(t, false)).join("\n\n---\n\n"), "text/markdown") }, "Markdown"),
      el("button", { onclick: () => download("npcs.txt", crowd.map(toText).join("\n\n")) }, "Text"),
      el("button", { onclick: () => d.close() }, "Close"),
    ),
  );
  d.addEventListener("close", () => d.remove());
  document.body.append(d);
  d.showModal();
}

// ---------------------------------------------------------------- a crew

$("landing-crew").addEventListener("click", () => {
  mode = "crew";
  show("work");
  session = undefined;
  bar();
  renderCrew(left, sheet);
});

// ---------------------------------------------------------------- rules

$("landing-rules").addEventListener("click", () => {
  mode = "rules";
  show("work");
  bar();
  renderRules(left, sheet);
});
