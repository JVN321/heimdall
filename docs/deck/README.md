# Heimdall deck

**Files**

- `heimdall-deck.html` — self-contained light deck, 18 slides, rounded cards, single big heading per slide, no external assets or fonts.
- `heimdall-deck.pdf` — print export, 13.333 × 7.5 in (16:9), 18 pages.
- `PRESENTATION-OUTLINE.md` — full slide-by-slide outline, live demo script, and plain-English abstract architecture explanations.
- `cover.png` — rendered cover for previews.

**Use**

Open the HTML in any browser:

- `→` / `Space` / `PageDown` — next slide
- `←` / `PageUp` — previous
- `Home` / `End` — first / last
- `F` — fullscreen
- `P` — print / save as PDF

The PDF is generated from the same file. To regenerate on this host:

```bash
google-chrome --headless=new --no-sandbox --disable-gpu \
  --no-pdf-header-footer --run-all-compositor-stages-before-draw \
  --virtual-time-budget=3000 \
  --print-to-pdf=docs/deck/heimdall-deck.pdf \
  "file://$PWD/docs/deck/heimdall-deck.html"
```

**Content**

18-slide presentation structured for a clean, conceptual walkthrough: Cover (Brief #06 of 30), Problem Statement, Live Demo, 5-Zone Zero-Overlap Architecture Map, Cross-Platform & MFEs, Dual BFFs, Polyglot Persistence (#5), Read-Through Valkey Cache (#4), Event Spine & CDC (#6), Predictive Pace Forecast, Signed One-Time `hd1:`/`hp1:` QR Passes, Automated Security Scans & CodeRabbit (#7), OpenTelemetry, Grafana Dashboards & Live Alerts (#8), Legacy Mainframe & Reservation Integration (#10), Per-Component Cloud Scaling (#9), Testing & Verified Results (`438+` tests, `52/40/19/64`, `527 ms` CDC, `358 ms` cache UNLINK, `272 ms` k6 p95), Low-Cost Multi-Agent Workflow (`T3 Code` + `Antigravity` + `OpenCode`), and a simple 3-pillar Conclusion & Q&A.
