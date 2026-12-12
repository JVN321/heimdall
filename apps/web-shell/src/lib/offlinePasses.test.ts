import { describe, expect, it } from "vitest";
import { parseOfflinePasses } from "./offlinePasses.js";

describe("parseOfflinePasses", () => {
  it("reads the mfe-shows shape", () => {
    const raw = JSON.stringify([
      {
        reservationId: "res_123",
        title: "Neon Tide Live",
        propertyName: "Marina Bay Resort",
      },
    ]);
    expect(parseOfflinePasses(raw)).toEqual([
      { reservationId: "res_123", title: "Neon Tide Live", property: "Marina Bay Resort" },
    ]);
  });

  it("accepts the { passes: [...] } envelope and field aliases", () => {
    const raw = JSON.stringify({
      passes: [{ id: 42, showName: "Harbor Table", property: "Riverbend" }],
    });
    expect(parseOfflinePasses(raw)).toEqual([
      { reservationId: "42", title: "Harbor Table", property: "Riverbend" },
    ]);
  });

  it("drops entries without an id and fills safe labels", () => {
    const raw = JSON.stringify([{ title: "no id" }, { reservationId: "ok" }]);
    expect(parseOfflinePasses(raw)).toEqual([
      { reservationId: "ok", title: "Saved pass", property: "Resort property" },
    ]);
  });

  it("returns an empty list for malformed or empty input", () => {
    expect(parseOfflinePasses(null)).toEqual([]);
    expect(parseOfflinePasses("")).toEqual([]);
    expect(parseOfflinePasses("{not json")).toEqual([]);
    expect(parseOfflinePasses(JSON.stringify("a string"))).toEqual([]);
  });
});
