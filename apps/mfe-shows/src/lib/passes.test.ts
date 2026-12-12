import { describe, expect, it } from "vitest";

import {
  PASS_GRID_SIZE,
  PASS_GRID_SIZE as SIZE,
  passMatrix,
  removeOfflinePass,
  upsertOfflinePass,
} from "./passes.js";
import type { OfflinePass } from "./passes.js";

const pass = (id: string): OfflinePass => ({
  reservationId: id,
  title: `Show ${id}`,
  propertyName: "Marina Bay Resort",
  createdAt: "2026-12-12T00:00:00.000Z",
  seed: id,
});

describe("pass matrix", () => {
  it("is a 21x21 grid", () => {
    expect(SIZE).toBe(21);
    expect(passMatrix("res_1")).toHaveLength(PASS_GRID_SIZE * PASS_GRID_SIZE);
  });

  it("is deterministic for the same reservation", () => {
    expect(passMatrix("res_1")).toEqual(passMatrix("res_1"));
  });

  it("differs for a different reservation", () => {
    expect(passMatrix("res_1")).not.toEqual(passMatrix("res_2"));
  });

  it("draws the three finder squares in the corners", () => {
    const cells = passMatrix("res_finder");
    const at = (x: number, y: number) => cells[y * SIZE + x];
    const origins = [
      [0, 0],
      [SIZE - 7, 0],
      [0, SIZE - 7],
    ] as const;
    for (const [ox, oy] of origins) {
      expect(at(ox, oy)).toBe(true);
      expect(at(ox + 6, oy + 6)).toBe(true);
      expect(at(ox + 3, oy + 3)).toBe(true);
    }
  });
});

describe("offline pass list", () => {
  it("upserts without duplicating and keeps newest first", () => {
    const list = upsertOfflinePass([pass("a")], pass("b"));
    expect(list.map((p) => p.reservationId)).toEqual(["b", "a"]);

    const replaced = upsertOfflinePass(list, { ...pass("a"), title: "Updated" });
    expect(replaced.map((p) => p.reservationId)).toEqual(["a", "b"]);
    expect(replaced[0]?.title).toBe("Updated");
  });

  it("removes by reservation id", () => {
    expect(removeOfflinePass([pass("a"), pass("b")], "a").map((p) => p.reservationId)).toEqual(["b"]);
  });
});
