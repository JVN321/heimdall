# Project Brief #06 of 30

**DOMAIN: CASINOS & ENTERTAINMENT RESORTS**

## Resort Loyalty Rewards, Show Booking & Play-Limit App

*Agentic AI & Skills HACKATHON — MNCs looking for Brilliant Minds*

---

> **Note:** The project is a reference but you are free to mould and make changes to requirements as you see fit to gain maximum points, you have max flexibility, the project is a reference point for you to start. Sections 1–3 are the brief as given; **Section 4 is our own added scope** and is where the differentiating work lives.

---

## 1. Business Scenario & Problem Statement

Guests at large casino resorts often do not know how many loyalty points they have earned or what free dining, show tickets, or room upgrades they qualify for—while operators also need easy tools for guests to set personal spending and time limits. Build a Web and Mobile resort app that tracks live loyalty rewards, lets guests redeem perks, and enforces self-set budget limits.

## 2. Core Product Workflows

- **Live Loyalty Points & Perk Redemption:** Shows current tier status and lets guests redeem points directly for concert tickets, spa passes, or restaurant credits.
- **Personal Budget & Time-Limit Controls:** Allows guests to set daily spend or session-time reminders that lock gaming wallet top-ups automatically when reached.
- **Resort Event & Table Reservation Hub:** Books dinner tables, poolside cabanas, and evening shows in one place with digital QR passes.

## 3. Technical Architecture Mapping

| Layer / Requirement              | Suggested Implementation                                                                                                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Cross-Platform & MFE**   | Single Web/Mobile app built from *Loyalty Wallet MFE*, *Shows & Dining MFE*, and *Play Limits MFE* behind a BFF.                                                               |
| **Caching & Polyglot DBs** | Cache for live point balances and show seat availability; Relational DB for reward transactions, bookings, and limit settings; NoSQL DB for guest preferences and resort event logs. |
| **Event Streaming & CDC**  | Event streaming + CDC on spending-limit updates and reward redemptions to enforce limits immediately across all resort channels.                                                     |
| **Security & Monitoring**  | Automated security scans protecting member accounts and wallets, plus real-time alerts if limit-enforcement checks fail or lag.                                                      |

---

> **Legacy System Integration (PPT Diagram):** Show how your app connects to an on-premise resort loyalty and cage-accounting mainframe running legacy Java/SOAP services.22

---

## 4. Extra Features (Self-Added Scope)

Section 2 is the minimum the brief asks for. This section is what we add on top —
each feature is chosen because it either (a) makes the demo visibly smarter than a
CRUD app, or (b) exercises an architecture row we already committed to (streaming,
caching, polyglot persistence, observability). Nothing here replaces a core
workflow; everything degrades gracefully if it is cut.

### 4.1 Flagship — "Pace Coach": Predictive Play & Spend Forecast

**The idea.** The Play Limits MFE should not only stop a guest at the limit — it
should tell them, *before* they get there, what "at this rate" means:

> "At your current pace ($312 spent, $41/hour) you'll reach your **$500 daily limit
> around 21:40 — about 2h 10m from now**. Estimated loyalty points at that point:
> **+4,800**, which puts you at **Gold** on Saturday."

The same forecast answers the inverse question for rewards: *"You need 3,400 more
points for Platinum. At your current play rate that is roughly 4 visits."*

**Model design (deliberately two-tier, so it is honest and demo-safe):**

| Tier                 | Method                                                                                                                                                              | Why                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Baseline (always on) | Exponentially-weighted burn rate + session-curve regression over the wallet transaction stream. Runs in-service, no training needed.                                | Explainable, instant, survives a cold demo. Every number on screen is traceable to "your last N transactions". |
| Learned (demo star)  | Quantile gradient-boosted regressor (time-to-limit, P50/P90) trained offline on synthetic session data shaped like real cage data; small enough to serve from ONNX. | Gives a confidence band and handles session shape (slow start, late-night acceleration) that a line cannot.    |

**Inputs:** wallet debits/credits and game type from the CDC stream, current
balance, self-set daily spend limit and session-time limit, last 30–90 days of
session history, time-of-day / day-of-week.

**Outputs:**

- Predicted minutes and wall-clock time until the spend limit is hit.
- Probability of hitting the limit before the session/check-out ends (P50 / P90).
- Projected points earned and projected tier-progress date.
- A "what-if" branch: *"if you break for 30 minutes"* / *"if you lower your average
  bet to $15"* — recomputed client-side from the same baseline.

**Guardrails (this is a responsible-gaming feature, not an upsell):**

- Framing is neutral-to-cautious; no "play longer" copy, no predicted-jackpot
  nonsense, no dark patterns. Copy is reviewed against the same rules as the
  reality-check messages.
- Fully consent-gated; guests can turn forecasting off, and self-exclusion
  overrides everything (forecast service returns `suppressed: true`).
- Every forecast shown and every nudge acted on is appended to an immutable audit
  log (who, when, model version, inputs hash, output) — this is what makes the
  feature defensible in a compliance review.
- Drift monitoring: MAE / calibration of the P50 band per model version on a
  SigNoz dashboard; a bad model is a visible alert, not a silent wrong number.

**Where it lives:** an enhancement to the *Play Limits MFE* and *Loyalty Wallet
MFE*, served by a small `forecast` service behind the BFF (GraphQL query +
SSE/GraphQL subscription for live re-forecast as spend changes). Also exposed as
an MCP tool (`forecast_play`) so the concierge agent in §4.3 can answer "how much
longer can I play tonight?" in natural language.

**What it demonstrates:** real ML in the product loop, features sourced from the
event spine, cached/streamed results, explainability, audit trail, and a model
health dashboard — one feature that touches six rubric rows.

### 4.2 Additional stretch features

| #   | Feature                                                     | What it does                                                                                                                                                                             | Why it earns its place                                                                             |
| --- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| E1  | **Tier-trajectory & points-expiry forecast**          | Projects Platinum date from current play rate; warns 30/14/7 days before points expire and suggests the cheapest redemption to avoid losing them.                                        | Turns the loyalty wallet from a balance into a plan; cheap to build on the same forecast service.  |
| E2  | **Agentic concierge (MCP + streaming)**               | Natural-language: *"Saturday, dinner for 4 under $200, then the 21:00 show"* → agent plans across dining, shows, and points, shows the cost breakdown, and executes on confirmation.  | This is the hackathon's namesake; makes the MFEs composable through an agent instead of a menu.    |
| E3  | **Explainable perk recommender**                      | Ranks redeemable perks by fit (history, party size, remaining points) and always shows a "because…" reason; every recommendation is logged for feedback.                                | Personalization without a black box; pairs with E2 and reuses the reward catalogue.                |
| E4  | **Reality-check guardrails + loss-chasing detection** | Beyond hard limits: velocity anomaly (spend rate vs. the guest's own baseline), cool-off prompts, session-length nudges, one-tap self-exclusion that propagates to all channels via CDC. | Responsible gaming is the brief's stated operator need; the detection half is the differentiator.  |
| E5  | **Wait-time & crowd forecast**                        | Predicts table/pool/show wait times from reservations and footfall; suggests the quiet window and pushes an off-peak perk.                                                               | Makes the booking hub feel alive; a second, independent forecasting use case for the same service. |
| E6  | **Demand-aware show & table offers**                  | Yield management: unsold inventory near showtime becomes a points-only or discounted offer targeted at guests already on property.                                                       | Ties revenue ops to loyalty; a genuinely resort-native feature.                                    |
| E7  | **Wallet fraud & account-takeover detection**         | Scores redemptions for anomalies (new device, geo-jump, points-drain burst), steps up auth, and auto-freezes points pending review.                                                      | Security story judges remember; reuses the anomaly scoring from E4.                                |
| E8  | **What-if budget simulator**                          | Guest drags sliders (daily limit, session time, average bet) and sees projected points, tier date, and limit hit time before committing.                                                 | Turns the forecast into an exploratory tool; runs entirely on the baseline model, so it is cheap.  |
|     |                                                             |                                                                                                                                                                                          |                                                                                                    |
| E10 | **Group booking & points split**                      | One guest books for a party, invites via link, splits the points/deposit, and tracks who has paid.                                                                                       | Real resort behaviour; exercises conflict handling and idempotency on the wallet.                  |
| E11 | **Multilingual voice concierge + accessibility**      | Speak a request, get a spoken confirmation; full screen-reader and large-text support across web and mobile.                                                                             | Cheap to add on top of E2, and a visible inclusivity win in the demo.                              |
| E12 | **Partner marketplace**                               | Spa, golf, retail, and transport partners list points-earn/burn offers with the same catalogue and QR-pass flow.                                                                         | Extends the loyalty economy beyond the casino floor; shows the platform is not single-tenant.      |

### 4.3 Feature-to-architecture checklist

- **Event spine (§4.1, E4, E7):** every forecast, nudge, and fraud decision is
  driven by the same Postgres → outbox → Debezium → Redpanda pipeline. No polling.
- **Caching (§4.1, E3, E5):** forecasts are cached per guest+limit with a short
  TTL and invalidated by the wallet/limit change events; recommender results are
  cached per guest segment.
- **Polyglot persistence:** transactions and limits stay in Postgres; model
  inputs, forecast audit rows, and agent transcripts go to MongoDB; Valkey holds
  hot forecasts and seat/table availability.
- **Security & monitoring:** model version, input hash, and nudge outcome are
  traceable end-to-end; forecast MAE, suppression rate, and nudge-to-action rate
  are on the same dashboard as cache hit ratio and CDC lag.
- **Cut line:** with 4 hours left, keep §4.1 baseline + E4 and E9, drop the
  learned model and E2/E3/E5/E12. A working, explainable forecast beats a
  half-finished agent.

---

**Reminder:** Submit PPT, screen-recorded voice walkthrough + live demo, and GitHub link by Nov 13th, 5:00 PM.
