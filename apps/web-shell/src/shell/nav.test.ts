import { describe, expect, it } from "vitest";

import { tabsForRole } from "./nav.js";

describe("tabsForRole", () => {
  it("gives both admin workspaces the group ladder and no one else", () => {
    expect(tabsForRole("PROPERTY_ADMIN").map((tab) => tab.id)).toContain("tiers");
    expect(tabsForRole("GROUP_ADMIN").map((tab) => tab.id)).toContain("tiers");
    expect(tabsForRole("GUEST").map((tab) => tab.id)).not.toContain("tiers");
    expect(tabsForRole("STAFF").map((tab) => tab.id)).not.toContain("tiers");
  });
});
