import { afterEach, describe, expect, it, vi } from "vitest";

import {
  copyPassToken,
  passTokenLabel,
  passViewFromOfflinePass,
  passViewStatus,
  type PassViewData,
} from "./passView.js";
import type { OfflinePass } from "./passes.js";

const view = (overrides: Partial<PassViewData> = {}): PassViewData => ({
  reservationId: "res_2f1c9a4e",
  title: "Sunset Lagoon Show",
  createdAt: "2026-12-13T10:00:00.000Z",
  token: "hd1:res_2f1c9a4e:1797156000:8f3a1c",
  expiresAt: "2026-12-14T10:00:00.000Z",
  ...overrides,
});

const NOW = new Date("2026-12-13T12:00:00.000Z").getTime();

describe("passTokenLabel", () => {
  it("prefers the signed token", () => {
    expect(passTokenLabel(view())).toBe("hd1:res_2f1c9a4e:1797156000:8f3a1c");
  });

  it("trims the token before showing it", () => {
    expect(passTokenLabel(view({ token: "  hd1:abc  " }))).toBe("hd1:abc");
  });

  it("falls back to the reservation id for a legacy pass", () => {
    expect(passTokenLabel(view({ token: null }))).toBe("res_2f1c9a4e");
    expect(passTokenLabel(view({ token: "   " }))).toBe("res_2f1c9a4e");
  });
});

describe("passViewStatus", () => {
  it("is valid before the expiry", () => {
    expect(passViewStatus(view(), NOW)).toBe("valid");
  });

  it("is expired at or after the expiry", () => {
    expect(passViewStatus(view({ expiresAt: "2026-12-13T11:59:59.000Z" }), NOW)).toBe("expired");
    expect(passViewStatus(view({ expiresAt: "2026-12-13T12:00:00.000Z" }), NOW)).toBe("expired");
  });

  it("is valid with no expiry, which renders 'show at the door'", () => {
    expect(passViewStatus(view({ expiresAt: null }), NOW)).toBe("valid");
  });

  it("treats an unparseable expiry as valid instead of expired", () => {
    expect(passViewStatus(view({ expiresAt: "not-a-date" }), NOW)).toBe("valid");
  });

  it("is unsigned when the pass has no token", () => {
    expect(passViewStatus(view({ token: null, expiresAt: null }), NOW)).toBe("unsigned");
  });

  it("is used once the reservation checked in, even with a token left over", () => {
    expect(passViewStatus(view({ usedAt: "2026-12-13T09:00:00.000Z" }), NOW)).toBe("used");
  });
});

describe("passViewFromOfflinePass", () => {
  it("carries the cached token and expiry into the dialog model", () => {
    const pass: OfflinePass = {
      reservationId: "res_legacy",
      title: "Candlelit Dinner",
      propertyName: "Marina Bay Resort",
      createdAt: "2026-12-12T18:30:00.000Z",
      seed: "res_legacy",
      passToken: "hd1:res_legacy:1797156000:8f3a1c",
      passExpiresAt: "2026-12-13T18:30:00.000Z",
      expiredPassToken: "hd1:res_legacy:1797069600:aaaa",
    };

    expect(passViewFromOfflinePass(pass)).toEqual({
      reservationId: "res_legacy",
      title: "Candlelit Dinner",
      createdAt: "2026-12-12T18:30:00.000Z",
      token: "hd1:res_legacy:1797156000:8f3a1c",
      expiresAt: "2026-12-13T18:30:00.000Z",
    });
  });

  it("defaults a legacy cached pass to null token and expiry", () => {
    const legacy: OfflinePass = {
      reservationId: "res_old",
      title: "Pool Cabana",
      propertyName: "Marina Bay Resort",
      createdAt: "2026-12-01T08:00:00.000Z",
      seed: "res_old",
    };

    expect(passViewFromOfflinePass(legacy)).toMatchObject({ token: null, expiresAt: null });
  });
});

type FakeTextarea = {
  value: string;
  readOnly: boolean;
  tabIndex: number;
  style: Record<string, string>;
  setAttribute: (name: string, value: string) => void;
  select: () => void;
  setSelectionRange: (start: number, end: number) => void;
  remove: () => void;
};

/** Minimal DOM surface `copyWithTextarea` touches; no jsdom dependency. */
function stubDocument(execCommand: () => boolean): {
  appended: FakeTextarea[];
  removed: () => number;
  commands: string[];
} {
  const appended: FakeTextarea[] = [];
  const commands: string[] = [];
  let removed = 0;

  const area = (): FakeTextarea => ({
    value: "",
    readOnly: false,
    tabIndex: 0,
    style: {},
    setAttribute: () => undefined,
    select: () => undefined,
    setSelectionRange: () => undefined,
    remove: () => {
      removed += 1;
    },
  });

  vi.stubGlobal("document", {
    body: {
      appendChild: (node: FakeTextarea) => {
        appended.push(node);
      },
    },
    createElement: (tag: string) => {
      expect(tag).toBe("textarea");
      return area();
    },
    getSelection: () => null,
    execCommand: (command: string) => {
      commands.push(command);
      return execCommand();
    },
  });

  return { appended, removed: () => removed, commands };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("copyPassToken", () => {
  it("returns false for an empty value", async () => {
    expect(await copyPassToken("")).toBe(false);
  });

  it("never throws when neither clipboard nor DOM exists", async () => {
    vi.stubGlobal("navigator", {});
    await expect(copyPassToken("hd1:abc")).resolves.toBe(false);
  });

  it("writes through the async clipboard when it is available", async () => {
    const writes: string[] = [];
    vi.stubGlobal("navigator", {
      clipboard: {
        writeText: async (text: string) => {
          writes.push(text);
        },
      },
    });

    await expect(copyPassToken("hd1:abc")).resolves.toBe(true);
    expect(writes).toEqual(["hd1:abc"]);
  });

  it("falls back to a hidden textarea when the clipboard is denied", async () => {
    vi.stubGlobal("navigator", {
      clipboard: {
        writeText: async () => {
          throw new Error("denied");
        },
      },
    });
    const dom = stubDocument(() => true);

    await expect(copyPassToken("hd1:full-token")).resolves.toBe(true);
    expect(dom.commands).toEqual(["copy"]);
    expect(dom.appended[0]?.value).toBe("hd1:full-token");
    expect(dom.appended[0]?.readOnly).toBe(true);
    expect(dom.removed()).toBe(1);
  });

  it("reports false when the legacy copy command fails", async () => {
    vi.stubGlobal("navigator", {});
    stubDocument(() => false);

    await expect(copyPassToken("hd1:abc")).resolves.toBe(false);
  });
});
