import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AmbientBackground } from "./backgrounds/AmbientBackground.js";
import { GrainientPattern } from "./backgrounds/GrainientPattern.js";
import { badgeVariants } from "./components/ui/badge.js";
import { buttonVariants } from "./components/ui/button.js";
import { DropdownMenu, stepOption, type DropdownMenuOption } from "./components/ui/dropdown-menu.js";
import { Skeleton, SkeletonCard, SkeletonText } from "./components/ui/skeleton.js";
import { cn } from "./lib/utils.js";
import { color, font, palette, radius, themeCss } from "./tokens.js";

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
  it("defaults to the orange primary", () => {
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
  it("uses the Vice Noir night-abyss surface with cream type and one coral accent", () => {
    expect(palette.page).toBe("#0C0D1B");
    expect(palette.surface).toBe("#171830");
    expect(palette.surface2).toBe("#1F1F38");
    expect(palette.field).toBe("#0A0B16");
    expect(palette.text).toBe("#FFF1DC");
    expect(palette.muted).toBe("#A9A3C2");
    expect(palette.accent).toBe("#F76685");
  });

  it("maps the legacy gold/yellow tokens onto the coral accent", () => {
    expect(palette.yellow).toBe("#F76685");
    expect(palette.gold).toBe("#F76685");
    expect(palette.goldBright).toBe("#FFC98A");
    expect(palette.goldDeep).toBe("#813DBB");
  });

  it("keeps legacy noir/paper aliases on the night-abyss page colour", () => {
    expect(palette.noir0).toBe("#0C0D1B");
    expect(palette.paper0).toBe("#0C0D1B");
    expect(palette.noir1).toBe("#171830");
    expect(palette.noir2).toBe("#1F1F38");
  });

  it("ships the Vice Noir flat page colours with no gradient wash", () => {
    expect(themeCss).toContain("--hd-page: #0C0D1B");
    expect(themeCss).toContain("--hd-page: #FFF7EE");
    expect(themeCss).toContain("--hd-accent: #A81E72");
    expect(themeCss).not.toContain("--hd-sunset:");
    expect(themeCss).not.toContain("--hd-night:");
    expect(themeCss).not.toContain("linear-gradient");
    expect(themeCss).not.toContain("radial-gradient");
  });

  it("uses Archivo for display and keeps Manrope for body copy", () => {
    expect(font.display).toContain("Archivo");
    expect(font.display).not.toContain("Sora");
    expect(font.body).toContain("Manrope");
  });

  it("uses 10px cards and 8px controls", () => {
    expect(radius.card).toBe(10);
    expect(radius.soft).toBe(8);
    expect(radius.pill).toBe(999);
  });

  it("keeps semantic color tokens as var references", () => {
    expect(color.yellow).toBe("var(--hd-yellow)");
    expect(color.gold).toBe("var(--hd-yellow)");
    expect(color.ink900).toBe("var(--hd-ink-900)");
    expect(color.page).toBe("var(--hd-page)");
    expect(color.accent).toBe("var(--hd-accent)");
    expect(color.hairline).toBe("var(--hd-hairline)");
    expect(color.muted).toBe("var(--hd-muted)");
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

  it("keeps cards flat with no blur; only overlays carry one subtle shadow", () => {
    expect(themeCss).not.toContain("blur(");
    expect(themeCss).not.toContain("backdrop-filter");
    expect(themeCss).toContain("0 16px 40px -24px rgba(0, 0, 0, 0.55)");
  });

  it("styles the dropdown and skeleton primitives", () => {
    expect(themeCss).toContain(".hd-ui-dropdown-trigger");
    expect(themeCss).toContain(".hd-ui-dropdown-panel");
    expect(themeCss).toContain(".hd-ui-dropdown-item[aria-selected=\"true\"]");
    expect(themeCss).toContain(".hd-ui-skeleton");
    expect(themeCss).not.toContain("@keyframes hd-ui-shimmer");
  });

  it("ships the Vice Noir night ambient as a flat solid page fill", () => {
    expect(themeCss).toContain(".hd-ambient");
    expect(themeCss).not.toContain("hd-ambient-drift");
    expect(themeCss).not.toContain("radial-gradient");
    // Still no canvas / rAF hooks in the token stylesheet.
    expect(themeCss).not.toContain("requestAnimationFrame");
    expect(themeCss).not.toContain("<canvas");
  });

  it("enforces upright type globally (no italics)", () => {
    expect(themeCss).toContain("em, i { font-style: normal; }");
  });
});

describe("AmbientBackground", () => {
  it("renders the ambient surface with no canvas", () => {
    const html = renderToStaticMarkup(createElement(AmbientBackground, { theme: "dark" }));
    expect(html).toContain("hd-ambient");
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("<canvas");
  });

  it("keeps the GrainientPattern alias canvas-free", () => {
    const html = renderToStaticMarkup(createElement(GrainientPattern, {}));
    expect(html).toContain("hd-ambient");
    expect(html).not.toContain("<canvas");
  });
});

describe("DropdownMenu", () => {
  const groups = [
    {
      label: "Guests",
      items: [
        { value: "aarav", label: "Aarav Sharma", description: "GUEST" },
        { value: "meera", label: "Meera Iyer", description: "GUEST" },
      ],
    },
    {
      label: "Staff",
      items: [{ value: "desk", label: "Desk · Palm Cove Goa", description: "STAFF" }],
    },
  ] as const;

  it("renders an accessible closed trigger with the selected label", () => {
    const html = renderToStaticMarkup(
      createElement(DropdownMenu, {
        value: "aarav",
        onValueChange: () => undefined,
        groups,
        "aria-label": "Demo account",
      }),
    );
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("Aarav Sharma");
    expect(html).toContain("GUEST");
    // The panel only mounts when open, so no stray listbox in SSR.
    expect(html).not.toContain('role="listbox"');
    expect(html).toContain("hd-ui-dropdown-chevron");
  });

  it("steps through enabled options and wraps", () => {
    const options: ReadonlyArray<DropdownMenuOption> = [
      { value: "a", label: "A" },
      { value: "b", label: "B" },
      { value: "c", label: "C", disabled: true },
      { value: "d", label: "D" },
    ];
    expect(stepOption(options, "a", "next")).toBe("b");
    expect(stepOption(options, "b", "next")).toBe("d");
    expect(stepOption(options, "d", "next")).toBe("a");
    expect(stepOption(options, "a", "prev")).toBe("d");
    expect(stepOption(options, "d", "prev")).toBe("b");
  });

  it("jumps to the first/last enabled option and handles empty lists", () => {
    const options: ReadonlyArray<DropdownMenuOption> = [
      { value: "a", label: "A", disabled: true },
      { value: "b", label: "B" },
    ];
    expect(stepOption(options, null, "first")).toBe("b");
    expect(stepOption(options, null, "last")).toBe("b");
    expect(stepOption([], null, "next")).toBeNull();
    expect(stepOption(options, "b", "next")).toBe("b");
  });
});

describe("Skeleton", () => {
  it("renders a decorative block with explicit dimensions", () => {
    const html = renderToStaticMarkup(
      createElement(Skeleton, { width: 40, height: 8, radius: 4 }),
    );
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("hd-ui-skeleton");
    expect(html).toContain("width:40px");
    expect(html).toContain("height:8px");
    expect(html).toContain("border-radius:4px");
  });

  it("renders the requested number of text lines", () => {
    const html = renderToStaticMarkup(createElement(SkeletonText, { lines: 2 }));
    expect((html.match(/hd-ui-skeleton-line/g) ?? []).length).toBe(2);
  });

  it("composes a card placeholder with a media block", () => {
    const html = renderToStaticMarkup(createElement(SkeletonCard, { lines: 2, media: true }));
    expect(html).toContain("hd-ui-skeleton-card");
    expect(html).toContain("hd-ui-skeleton-media");
    expect((html.match(/hd-ui-skeleton-line/g) ?? []).length).toBe(2);
  });
});
