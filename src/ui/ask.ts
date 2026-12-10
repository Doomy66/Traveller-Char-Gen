import { randomAnswerer, type Answerer, type Ask } from "../engine/context";
import { clear, el } from "./dom";

/**
 * The screen's side of the conversation: draws each question as a card of
 * buttons and resolves when one is pressed. In auto mode it answers itself
 * with the engine's suggestions, for "Finish for me" and NPCs.
 */
export class ScreenAnswerer implements Answerer {
  auto = false;
  private pending: { resolve: (v: number[]) => void; card: HTMLElement } | undefined;
  /** Answers "Finish for me" and auto mode: random with the hints, or steered toward a role. */
  fallback: Answerer;
  /** A role the player is aiming for: the options to mark as the job's choices. CharSpec 5.5. */
  roleHint?: { name: string; pick: (a: Ask) => number[]; suggest?: (a: Ask) => { pick: number[]; note: string; reserved: Map<number, string> } | undefined };

  constructor(
    private host: () => HTMLElement,
    random: () => number,
    private onAsk: () => void = () => {},
  ) {
    this.fallback = randomAnswerer(random);
  }

  /** Answer the question on screen with its suggestion, and every one after. */
  finishForMe(): void {
    this.auto = true;
    const p = this.pending;
    if (p) {
      this.pending = undefined;
      p.card.remove();
      // Let the engine's suggestion stand in for the click.
      p.resolve([-1]);
    }
  }

  async ask(a: Ask): Promise<number[]> {
    if (this.auto) return this.fallback.ask(a);
    const got = await new Promise<number[]>((resolve) => {
      const card = this.card(a, resolve);
      this.pending = { resolve, card };
      this.host().append(card);
      this.onAsk();
      card.scrollIntoView({ block: "nearest" });
      (card.querySelector("button.opt:not([disabled]), input") as HTMLElement | null)?.focus({ preventScroll: true });
    });
    if (got[0] === -1) return this.fallback.ask(a);
    return got;
  }

  async dice(count: number, label: string): Promise<number[]> {
    if (this.auto) return Array.from({ length: count }, () => 1 + Math.floor(Math.random() * 6));
    return new Promise<number[]>((resolve) => {
      const inputs = Array.from({ length: count }, () => el("input", { type: "number", min: 1, max: 6, value: "" }));
      const go = () => {
        const v = inputs.map((i) => Number(i.value));
        if (v.some((x) => !(x >= 1 && x <= 6))) {
          inputs.find((i) => !(Number(i.value) >= 1 && Number(i.value) <= 6))?.focus();
          return;
        }
        card.remove();
        this.pending = undefined;
        resolve(v);
      };
      const card = el(
        "div",
        { class: "ask" },
        el("h3", {}, `Roll ${count}D: ${label}`),
        el("p", { class: "detail" }, "Type what your dice show."),
        el("div", { class: "foot" }, el("div", { class: "dice-in" }, inputs), el("button", { class: "primary", onclick: go }, "Done")),
      );
      inputs.forEach((i, n) =>
        i.addEventListener("keydown", (e) => {
          if (e.key === "Enter") n === inputs.length - 1 ? go() : inputs[n + 1]!.focus();
        }),
      );
      // "Finish for me" on this card rolls the dice for you, as it does for every one after.
      this.pending = { resolve: () => resolve(Array.from({ length: count }, () => 1 + Math.floor(Math.random() * 6))), card };
      this.host().append(card);
      this.onAsk();
      inputs[0]!.focus();
    });
  }

  /** A key to the marks on this card's options, only those it shows. */
  private legend(a: Ask, hint: Set<number>, role: Set<number>, reserved: Map<number, string>): HTMLElement | null {
    // A number box has no options to mark: its hint is only the value it starts at.
    if (a.kind === "number") return null;
    const live = (i: number) => i >= 0 && i < a.options.length && !a.options[i]!.disabled;
    const parts: (HTMLElement | string)[] = [];
    if (a.kind === "many") parts.push(el("span", { class: "key picked" }, "\u2713 Green"), " your picks so far; pick again to undo. ");
    // One meaning per colour: orange is only ever the NPC default, blue only ever advice for the role.
    if ([...hint].some(live)) parts.push(el("span", { class: "key hinted" }, "Orange border"), " the default an NPC would take; not advice. ");
    if ([...role].some(live)) parts.push(el("span", { class: "key role" }, this.roleHint!.name), ` advice: helps toward the ${this.roleHint!.name}'s job. `);
    if ([...reserved.keys()].some(live)) parts.push(el("span", { class: "key reserved" }, "Dashed"), " keep for the job's characteristics still to come; you can still pick it. ");
    if (a.options.some((o, i) => o.faded && live(i))) parts.push(el("span", { class: "key faded" }, "Greyed"), " gives nothing now, for the reason on it; you can still pick it. ");
    return parts.length ? el("p", { class: "legend" }, parts) : null;
  }

  /** Drop any question on screen (undo, restart). */
  cancel(): void {
    this.pending?.card.remove();
    this.pending = undefined;
  }

  private card(a: Ask, resolve: (v: number[]) => void): HTMLElement {
    const done = (v: number[]) => {
      card.remove();
      this.pending = undefined;
      resolve(v);
    };
    // Orange: the engine's default, what an NPC would take. Blue: advice for the role, the
    // characteristic rolls included (its note and the rolls kept back come from `suggest`).
    const advice = this.roleHint?.suggest?.(a);
    const hint = new Set(a.hint ?? []);
    const hintText = "The default an NPC would take; not advice";
    const role = new Set([...(this.roleHint?.pick(a) ?? []), ...(advice?.pick ?? [])]);
    // On the career and assignment lists the role's own come first, in book order, so they need no hunting for.
    // Only the order on screen changes: each option keeps its index, so answers and replays are unaffected.
    const roleFirst = role.size > 0 && /what next\?$|must try a career|choose an assignment$/.test(a.prompt);
    const order = a.options.map((_, i) => i);
    if (roleFirst) order.sort((x, y) => Number(role.has(y)) - Number(role.has(x)) || x - y);
    const roleTitle = this.roleHint ? `For the ${this.roleHint.name}'s job` : "";
    const reserved = advice?.reserved ?? new Map<number, string>();
    const roleTag = (i: number) =>
      reserved.has(i) ? el("span", { class: "keep-tag" }, `keep for ${reserved.get(i)}`) : role.has(i) ? el("span", { class: "role-tag" }, this.roleHint!.name) : null;
    const optClass = (i: number) => `opt${hint.has(i) ? " hinted" : ""}${role.has(i) ? " role" : ""}${reserved.has(i) ? " reserved" : ""}${a.options[i]!.faded ? " faded" : ""}`;
    const optTitle = (i: number) => a.options[i]!.faded ?? (reserved.has(i) ? `Keep this roll for ${reserved.get(i)}` : role.has(i) ? roleTitle : hint.has(i) ? hintText : "");
    /** The line under an option's label: why it cannot be picked, why it would give nothing, or its detail. */
    const optLine = (o: (typeof a.options)[number]) => {
      const text = o.disabled ?? [o.faded, o.detail].filter(Boolean).join(" · ");
      return text ? el("span", { class: "d" }, text) : null;
    };
    let body: HTMLElement;
    let foot: HTMLElement | null = null;
    if (a.kind === "number") {
      const input = el("input", { type: "number", min: a.min ?? 0, max: a.max ?? 99, value: String(a.hint?.[0] ?? a.min ?? 0), style: "width:80px" });
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") done([Number(input.value)]);
      });
      body = el("div", { class: "foot" }, input, el("button", { class: "primary", onclick: () => done([Number(input.value)]) }, "OK"));
    } else if (a.kind === "many") {
      const picked = new Set<number>();
      const count = a.count ?? 1;
      const okBtn = el("button", { class: "primary", disabled: true }, `Choose ${count}`);
      const btns = a.options.map((o, i) => {
        const b = el(
          "button",
          { class: optClass(i), type: "button", disabled: !!o.disabled, title: o.disabled ?? optTitle(i) },
          el("span", {}, o.label, roleTag(i)),
          optLine(o),
        );
        b.addEventListener("click", () => {
          if (picked.has(i)) picked.delete(i);
          else if (picked.size < count) picked.add(i);
          b.classList.toggle("picked", picked.has(i));
          okBtn.disabled = picked.size !== count;
          okBtn.textContent = picked.size === count ? "OK" : `Choose ${count - picked.size} more`;
        });
        return b;
      });
      okBtn.addEventListener("click", () => done([...picked]));
      body = el("div", { class: `options${a.options.length > 6 ? " grid" : ""}` }, btns);
      foot = el("div", { class: "foot" }, okBtn);
    } else {
      body = el(
        "div",
        { class: `options${a.options.length > 8 && a.options.every((o) => !o.detail) ? " grid" : ""}` },
        order.map((i) => [a.options[i]!, i] as const).map(([o, i]) =>
          el(
            "button",
            {
              class: optClass(i),
              type: "button",
              disabled: !!o.disabled,
              title: o.disabled ?? optTitle(i),
              onclick: () => done([i]),
            },
            el("span", {}, o.label, roleTag(i)),
            optLine(o),
          ),
        ),
      );
    }
    const card = el(
      "div",
      { class: "ask" },
      el("h3", {}, a.prompt),
      a.detail ? el("p", { class: "detail" }, a.detail) : null,
      advice ? el("p", { class: "detail role-note" }, advice.note) : null,
      body,
      foot,
      this.legend(a, hint, role, reserved),
    );
    return card;
  }
}

export function clearHost(h: HTMLElement): void {
  clear(h);
}
