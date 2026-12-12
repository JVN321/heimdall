import { describe, expect, it } from "vitest";

import { badgeVariants } from "./components/ui/badge.js";
import { buttonVariants } from "./components/ui/button.js";
import { cn } from "./lib/utils.js";
import { color, palette, themeCss } from "./tokens.js";

describe("cn", () => {
  it("joins truthy inputs and drops falsy ones", () => {
    const falsy: string | null | undefined = null;
    expect(cn("a", falsy, "", "c")).toBe("a c");
  });

  it("resolves conflicting hd-ui button variants last-wins", () => {
    expect(cn("hd-ui-btn-default", "hd-ui-btn-primary")).toBe("hd-ui-btn-primary");
  });

  it("resolves conflicting hd-ui badge variants last-wins", () => {
    expect(cn("hd-ui-badge-secondary", "hd-ui-badge-orange")).toBe("hd-ui-badge-orange");
  });

  it("keeps base and size classes alongside the variant", () => {
    expect(cn("hd-ui-btn", "hd-ui-btn-ghost", "hd-ui-btn-size-sm")).toBe(
      "hd-ui-btn hd-ui-btn-ghost hd-ui-btn-size-sm",
    );
  });
});

describe("buttonVariants", () => {
  it("defaults to the white/orange primary", () => {
    expect(buttonVariants()).toContain("hd-ui-btn-default");
    expect(buttonVariants()).toContain("hd-ui-btn-size-md");
  });

  it("supports the legacy variant names", () => {
    expect(buttonVariants({ variant: "primary" })).toContain("hd-ui-btn-primary");
    expect(buttonVariants({ variant: "ghost" })).toContain("hd-ui-btn-ghost");
    expect(buttonVariants({ variant: "danger" })).toContain("hd-ui-btn-danger");
    expect(buttonVariants({ variant: "quiet" })).toContain("hd-ui-btn-quiet");
  });

  it("supports every size", () => {
    expect(buttonVariants({ size: "sm" })).toContain("hd-ui-btn-size-sm");
    expect(buttonVariants({ size: "lg" })).toContain("hd-ui-btn-size-lg");
    expect(buttonVariants({ size: "icon" })).toContain("hd-ui-btn-size-icon");
  });
});

describe("badgeVariants", () => {
  it("defaults to the orange fill", () => {
    expect(badgeVariants()).toContain("hd-ui-badge-default");
  });

  it("supports the Heimdall and legacy tones", () => {
    expect(badgeVariants({ variant: "success" })).toContain("hd-ui-badge-success");
    expect(badgeVariants({ variant: "orange" })).toContain("hd-ui-badge-orange");
    expect(badgeVariants({ variant: "quiet" })).toContain("hd-ui-badge-quiet");
    expect(badgeVariants({ variant: "destructive" })).toContain("hd-ui-badge-destructive");
  });
});

describe("tokens", () => {
  it("maps the legacy gold/yellow tokens onto vibrant orange", () => {
    expect(palette.yellow).toBe("#F97316");
    expect(palette.gold).toBe("#F97316");
    expect(palette.goldBright).toBe("#FED7AA");
    expect(palette.goldDeep).toBe("#9A3412");
  });

  it("uses dark obsidian as the base surface", () => {
    expect(palette.noir0).toBe("#120F17");
    expect(palette.paper0).toBe("#120F17");
  });

  it("keeps semantic color tokens as var references", () => {
    expect(color.yellow).toBe("var(--hd-yellow)");
    expect(color.gold).toBe("var(--hd-yellow)");
    expect(color.ink900).toBe("var(--hd-ink-900)");
  });

  it("exposes the full shadcn/ui CSS variable contract", () => {
    const variables = [
      "--background",
      "--foreground",
      "--card",
      "--card-foreground",
      "--popover",
      "--popover-foreground",
      "--primary",
      "--primary-foreground",
      "--secondary",
      "--secondary-foreground",
      "--muted",
      "--muted-foreground",
      "--accent",
      "--accent-foreground",
      "--destructive",
      "--destructive-foreground",
      "--border",
      "--input",
      "--ring",
      "--radius",
    ];
    for (const variable of variables) {
      expect(themeCss).toContain(`${variable}:`);
    }
    // Both theme blocks are present.
    expect(themeCss).toContain('[data-theme="dark"]');
    expect(themeCss).toContain('[data-theme="light"]');
  });

  it("enforces upright type globally (no italics)", () => {
    expect(themeCss).toContain("em, i { font-style: normal; }");
  });
});
