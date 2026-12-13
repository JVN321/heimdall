import { describe, expect, it } from "vitest";

import { passDetailsCopy } from "./PassDetails.js";
import { formatDateTime } from "../lib/format.js";
import { passViewStatus, type PassViewData } from "../lib/passView.js";

const view = (overrides: Partial<PassViewData> = {}): PassViewData => ({
  reservationId: "res_2f1c9a4e",
  title: "Sunset Lagoon Show",
  createdAt: "2026-12-13T10:00:00.000Z",
  token: "hd1:res_2f1c9a4e:1797156000:8f3a1c",
  expiresAt: "2026-12-14T10:00:00.000Z",
  ...overrides,
});

const NOW = new Date("2026-12-13T12:00:00.000Z").getTime();

const perkView = (overrides: Partial<PassViewData> = {}): PassViewData =>
  view({
    reservationId: "rdm_2f1c9a4e",
    title: "Dining Credit",
    token: "hp1:rdm_2f1c9a4e:1797156000:8f3a1c9d4b2e7f01",
    ...overrides,
  });

describe("passDetailsCopy — reservation pass", () => {
  it("keeps the signed-pass wording unchanged", () => {
    const pass = view();
    expect(passDetailsCopy(pass, passViewStatus(pass, NOW))).toEqual({
      eyebrow: "Pass token",
      status: `Valid once · until ${formatDateTime("2026-12-14T10:00:00.000Z")}`,
      hint: "Staff scan the QR or type this value at the door.",
    });
  });

  it("labels a legacy pass by its reservation id", () => {
    const pass = view({ token: null, expiresAt: null });
    expect(passDetailsCopy(pass, passViewStatus(pass, NOW)).eyebrow).toBe("Reservation id");
  });

  it("keeps the check-in wording for a used pass", () => {
    const pass = view({ usedAt: "2026-12-13T09:30:00.000Z" });
    const copy = passDetailsCopy(pass, passViewStatus(pass, NOW));

    expect(copy.status).toMatch(/^Checked in .* this one-time pass is used\.$/);
    expect(copy.hint).toBe("");
  });

  it("renders the unparseable-expiry fallback without a false next step", () => {
    const pass = view({ token: null, expiresAt: null });
    expect(passDetailsCopy(pass, passViewStatus(pass, NOW)).status).toBe(
      "Unsigned pass · refresh it in Bookings so the door can scan a signed token.",
    );
  });
});

describe("passDetailsCopy — perk voucher", () => {
  it("names the token a perk token and keeps the venue hint", () => {
    const perk = perkView();
    const copy = passDetailsCopy(perk, passViewStatus(perk, NOW), "perk");

    expect(copy.eyebrow).toBe("Perk token");
    expect(copy.status).toMatch(/^Valid once · until /);
    expect(copy.hint).toBe("Staff scan the QR or type this token at the venue.");
  });

  it("explains a used voucher instead of a checked-in pass", () => {
    const perk = perkView({ usedAt: "2026-12-13T09:30:00.000Z" });
    const copy = passDetailsCopy(perk, passViewStatus(perk, NOW), "perk");

    expect(copy.status).toMatch(/^Used .* · this one-time voucher is used\.$/);
    expect(copy.status).not.toContain("Checked in");
    expect(copy.hint).toBe("");
  });

  it("keeps the used copy when the redemption time is missing", () => {
    const perk = perkView();
    expect(passDetailsCopy(perk, "used", "perk").status).toBe(
      "This one-time voucher has already been used.",
    );
  });

  it("sends the guest to the venue, not Bookings, when the voucher expired", () => {
    const copy = passDetailsCopy(perkView(), "expired", "perk");

    expect(copy.status).toMatch(/^Expired .* · the venue will reject it\.$/);
    expect(copy.status).not.toContain("Refresh it in Bookings");
    expect(copy.hint).toBe("");
  });
});
