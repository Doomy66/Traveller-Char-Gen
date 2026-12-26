import { describe, expect, it, vi } from "vitest";
import { emptyTraveller } from "../engine/character";
import { DEFAULT_SETTINGS, type Answerer } from "../engine/context";
import { Session } from "./session";

const session = () => new Session(emptyTraveller(), { ...DEFAULT_SETTINGS });
const item = (name: string, cost: number) => ({ name, cost, source: "Bought" });

describe("what is added to a finished Traveller", () => {
  it("is kept while creation is under way again after Undo", () => {
    const s = session();
    s.post = { name: "Ash", goal: "Find home", notes: "Limps", purchases: [] };
    // A question nobody answers yet.
    const waiting = new Proxy({}, { get: () => () => new Promise(() => {}) }) as Answerer;
    void s.run(waiting, [], () => {}, 1);
    expect(s.running).toBe(true);
    expect(s.save().post).toMatchObject({ name: "Ash", goal: "Find home", notes: "Limps" });
    // A second Undo captures before it steps back.
    s.capturePost();
    expect(s.post).toMatchObject({ name: "Ash", goal: "Find home", notes: "Limps" });
  });

  it("is kept when creation fails part way", async () => {
    const s = session();
    s.post = { name: "Ash", goal: "Find home", notes: "Limps", purchases: [] };
    const failing = new Proxy({}, { get: () => () => Promise.reject(new Error("broken")) }) as Answerer;
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    await s.run(failing, [], () => {}, 1);
    quiet.mockRestore();
    expect([s.running, !!s.error]).toEqual([false, true]);
    expect(s.save().post).toMatchObject({ name: "Ash", goal: "Find home", notes: "Limps" });
  });

  it("leaves out the starting equipment the cash no longer pays for", () => {
    const s = session();
    s.t = { ...emptyTraveller(), cash: 1000 };
    s.post.purchases = [item("Autopistol", 200), item("Rifle", 900), item("Blade", 100)];
    s.applyPost();
    expect(s.t.cash).toBe(700);
    expect(s.t.possessions.map((p) => p.name)).toEqual(["Autopistol", "Blade"]);
    expect(s.post.purchases).toEqual(s.t.possessions);
  });
});
