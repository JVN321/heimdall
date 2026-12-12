/**
 * Pass-token + QR acceptance suite (docs/13-REDESIGN-PLAN.md §6, R5).
 *
 * Runs with `tsx --test`, so it imports the TypeScript sources directly — no
 * build step and no duplicated logic. `pass-token.ts` reads its secret at
 * module load, so the env var is set before the dynamic import.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";

process.env.PASS_TOKEN_SECRET = "heimdall-test-pass-secret-0123456789abcdef";

const { issuePassToken, verifyPassToken } = await import(
  "../apps/bff-web/src/graphql/pass-token.ts"
);
const { encodeQr, PASS_PREFIX, parsePassPayload } = await import("../apps/mfe-shows/src/lib/qr.ts");

// jsQR ships as UMD; require it through the MFE that owns the dependency.
const requireFromShows = createRequire(new URL("../apps/mfe-shows/package.json", import.meta.url));
const jsQR = requireFromShows("jsqr");

const CLAIMS = {
  reservationId: "res_01HTEST000000000000000000",
  accountId: "acc_01HTEST000000000000000000",
  propertyId: "prop_marina_bay",
};

const NOW = new Date("2026-12-12T10:00:00.000Z");

function flipLastHexChar(hex) {
  const last = hex.at(-1);
  return hex.slice(0, -1) + (last === "a" ? "b" : "a");
}

function tamperMac(token) {
  const [version, reservationId, exp, mac] = token.split(":");
  return [version, reservationId, exp, flipLastHexChar(mac)].join(":");
}

describe("pass token (hd1) — issue and verify", () => {
  it("round-trips a token bound to reservation, account and property", () => {
    const { token, expiresAt } = issuePassToken(CLAIMS, NOW);

    assert.match(token, new RegExp(`^${PASS_PREFIX}:res_01HTEST[^:]*:\\d+:[0-9a-f]{64}$`));
    assert.equal(expiresAt.toISOString(), "2026-12-13T10:00:00.000Z", "24 h TTL");

    const verdict = verifyPassToken(token, CLAIMS, NOW);
    assert.equal(verdict.ok, true);
    assert.equal(verdict.expiresAt.toISOString(), "2026-12-13T10:00:00.000Z");
  });

  it("is stateless: the same pass verifies until the DB transition rejects the replay", () => {
    // Replay protection is the atomic CHECKED_IN transition in core; the token
    // itself carries no counter, so two verifies must agree.
    const { token } = issuePassToken(CLAIMS, NOW);
    assert.equal(verifyPassToken(token, CLAIMS, NOW).ok, true);
    assert.equal(verifyPassToken(token, CLAIMS, NOW).ok, true);
  });

  it("rejects a tampered MAC without changing the claims", () => {
    const { token } = issuePassToken(CLAIMS, NOW);
    const verdict = verifyPassToken(tamperMac(token), CLAIMS, NOW);
    assert.equal(verdict.ok, false);
    assert.equal(verdict.reason, "invalid");
  });

  it("rejects a token issued for a different reservation", () => {
    const { token } = issuePassToken(CLAIMS, NOW);
    const verdict = verifyPassToken(token, { ...CLAIMS, reservationId: "res_OTHER" }, NOW);
    assert.equal(verdict.ok, false);
    assert.equal(verdict.reason, "invalid");
  });

  it("rejects a token when the account does not own the reservation", () => {
    const { token } = issuePassToken(CLAIMS, NOW);
    const verdict = verifyPassToken(token, { ...CLAIMS, accountId: "acc_OTHER" }, NOW);
    assert.equal(verdict.ok, false);
    assert.equal(verdict.reason, "invalid");
  });

  it("rejects a token at the wrong property (staff cross-property attempt)", () => {
    const { token } = issuePassToken(CLAIMS, NOW);
    const verdict = verifyPassToken(token, { ...CLAIMS, propertyId: "prop_other_resort" }, NOW);
    assert.equal(verdict.ok, false);
    assert.equal(verdict.reason, "invalid");
  });

  it("rejects an expired token with pass_expired's `expired` reason", () => {
    // Issued 25 h ago: the 24 h expiry already passed one hour before NOW.
    const issuedAt = new Date(NOW.getTime() - 25 * 60 * 60 * 1000);
    const { token } = issuePassToken(CLAIMS, issuedAt);
    const verdict = verifyPassToken(token, CLAIMS, NOW);
    assert.equal(verdict.ok, false);
    assert.equal(verdict.reason, "expired");
  });

  it("rejects malformed and wrong-version tokens", () => {
    assert.equal(verifyPassToken("hd1:res_01HTEST000000000000000000", CLAIMS, NOW).reason, "malformed");
    assert.equal(
      verifyPassToken(`${CLAIMS.reservationId}:123:abcd`, CLAIMS, NOW).reason,
      "malformed",
    );

    const { token } = issuePassToken(CLAIMS, NOW);
    const wrongVersion = `hd2${token.slice(3)}`;
    assert.equal(verifyPassToken(wrongVersion, CLAIMS, NOW).reason, "invalid");

    const [, reservationId, , mac] = token.split(":");
    assert.equal(
      verifyPassToken(`hd1:${reservationId}:not-a-number:${mac}`, CLAIMS, NOW).reason,
      "malformed",
    );
  });
});

describe("QR encoder (qrcode-generator)", () => {
  const payload = "hd1:res_qr:1765600000:0123456789abcdef";

  it("is deterministic for the same payload", () => {
    assert.deepEqual(encodeQr(payload), encodeQr(payload));
  });

  it("is a square matrix with a legal module count", () => {
    const matrix = encodeQr(payload);
    assert.equal(matrix.cells.length, matrix.size * matrix.size);
    assert.equal(matrix.size % 4, 1, "model-2 symbols are 17 + 4 * version modules");
    assert.equal(matrix.version, Math.max(1, Math.floor((matrix.size - 17) / 4)));
    assert.equal(matrix.errorCorrection, "M");
  });

  it("carries three finder patterns (top-left, top-right, bottom-left)", () => {
    const matrix = encodeQr(payload);
    const dark = (x, y) => matrix.cells[y * matrix.size + x];
    const origins = [
      [0, 0],
      [matrix.size - 7, 0],
      [0, matrix.size - 7],
    ];

    for (const [ox, oy] of origins) {
      for (let y = 0; y < 7; y += 1) {
        for (let x = 0; x < 7; x += 1) {
          const edge = x === 0 || x === 6 || y === 0 || y === 6;
          const core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
          assert.equal(dark(ox + x, oy + y), edge || core, `module ${ox + x},${oy + y}`);
        }
      }
    }
  });

  it("changes with the payload", () => {
    assert.notDeepEqual(encodeQr(payload).cells, encodeQr(`${payload}x`).cells);
  });

  it("round-trips through jsQR pixel data (scan path without a camera)", () => {
    const matrix = encodeQr(payload);
    const scale = 4;
    const quiet = 4;
    const dimension = (matrix.size + quiet * 2) * scale;
    const data = new Uint8ClampedArray(dimension * dimension * 4).fill(255);

    for (let row = 0; row < matrix.size; row += 1) {
      for (let col = 0; col < matrix.size; col += 1) {
        if (!matrix.cells[row * matrix.size + col]) continue;
        for (let dy = 0; dy < scale; dy += 1) {
          for (let dx = 0; dx < scale; dx += 1) {
            const pixel = ((row + quiet) * scale + dy) * dimension + (col + quiet) * scale + dx;
            data[pixel * 4] = 0;
            data[pixel * 4 + 1] = 0;
            data[pixel * 4 + 2] = 0;
            data[pixel * 4 + 3] = 255;
          }
        }
      }
    }

    const decoded = jsQR(data, dimension, dimension, { inversionAttempts: "dontInvert" });
    assert.ok(decoded, "jsQR must find the symbol");
    assert.equal(decoded.data, payload);
  });
});

describe("parsePassPayload", () => {
  const token = "hd1:res_abc123:1765600000:0123456789abcdef0123456789abcdef";

  it("accepts a signed hd1 token and keeps it intact", () => {
    assert.deepEqual(parsePassPayload(token), { reservationId: "res_abc123", passToken: token });
    assert.deepEqual(parsePassPayload(`  ${token}\n`), {
      reservationId: "res_abc123",
      passToken: token,
    });
  });

  it("accepts a link carrying ?pass= (QR printed on a ticket)", () => {
    const url = `https://heimdall.local/pass?pass=${encodeURIComponent(token)}`;
    assert.deepEqual(parsePassPayload(url), { reservationId: "res_abc123", passToken: token });
  });

  it("accepts a link carrying only a reservation id", () => {
    assert.deepEqual(parsePassPayload("https://heimdall.local/desk?r=res_abc123"), {
      reservationId: "res_abc123",
      passToken: null,
    });
  });

  it("accepts a bare reservation id (manual entry, legacy pass)", () => {
    assert.deepEqual(parsePassPayload("res_abc123"), {
      reservationId: "res_abc123",
      passToken: null,
    });
  });

  it("rejects junk, truncated tokens and unrelated links", () => {
    const junk = [
      "",
      "   ",
      "hello world!",
      "abc",
      "hd1:res_abc123:1765600000",
      "hd1:res_abc123:not-a-number:0123456789abcdef",
      "hd1:res_abc123:1765600000:dead",
      "https://example.com/no-pass-here",
      "<script>alert(1)</script>",
    ];
    for (const value of junk) {
      assert.equal(parsePassPayload(value), null, `expected null for ${JSON.stringify(value)}`);
    }
  });
});
