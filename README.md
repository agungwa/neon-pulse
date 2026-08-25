# Neon Pulse

Chrome extension for monitoring [NeonDB](https://neon.tech) billing — per-project costs, daily breakdowns, month-end projections, historical trends, and suspicious-activity alerts.

![Manifest V3](https://img.shields.io/badge/Manifest-V3-00e599) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue) ![Tests](https://img.shields.io/badge/tests-vitest-purple)

## Features

- **Billing summary** — org-wide charges to date, per-metric breakdown, and a straight-line month-end projection
- **Per-project costs** — daily cost series (charts), metric-level breakdown, and projections for every project
- **History** — monthly spend over time, merging invoice totals you enter (older months) with API-derived months (current + previous), plus a per-project × month table with trends
- **Suspicious-activity alerts** —
  - usage spikes (last day vs 7-day baseline, configurable multiplier)
  - new projects appearing in the org
  - API key activity (new keys, or a key used from a new IP — possible credential leak)
  - projected spend exceeding a budget
- **Cost-saving recommendations** — compute running 24/7, branches beyond the free allowance, idle projects still accruing cost, top cost drivers, month-over-month trends

## Install (development)

```bash
npm install
npm run build
```

Then in Chrome: `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select the `dist/` folder.

Click the toolbar icon and paste a Neon API key (create one in the [Neon Console](https://console.neon.tech) under Account → API keys).

## Configuration

Open the dashboard (popup → *Open Dashboard*) → **Settings**:

- API key (stored in `chrome.storage.local`, scoped to this extension, sent only to `console.neon.tech`)
- Plan (Launch/Scale) and custom rates
- Polling interval (5–120 min, default 30)
- Alert toggles and thresholds (spike multiplier, monthly budget)
- Historical invoice totals (an invoice issued on the 1st covers the previous month)

## Cost model

Validated against real invoices and the Neon billing console (±0.5%):

| Metric | Billing rule |
|---|---|
| Compute | CU-hours × $0.106 (Launch) / $0.222 (Scale), billed in full |
| Storage (root/child) | GB-months × $0.35 |
| Instant restore | GB-months × $0.20 |
| Snapshots | GB-months × $0.09 |
| Network transfer | max(0, GB − 500) × $0.10 per project |
| Branches | max(0, branches − 10) × $1.50/month |

API notes: the consumption API only serves the current and previous billing period; usage data is delayed ~1 hour; polling does not wake suspended computes.

## Development

```bash
npm run dev        # Vite dev server with HMR
npm test           # unit tests (vitest)
npm run build      # type-check + production build to dist/
```

```
src/
├── background/     # service worker: polling, alerts, badge, notifications
├── core/
│   ├── neonApi/    # typed API client + endpoints
│   ├── pricing.ts  # plan rates and cost math
│   ├── costService.ts
│   ├── history.ts  # monthly aggregation
│   ├── recommendations.ts
│   ├── alerts/     # engine + rules
│   └── storage/    # settings, snapshots, history (chrome.storage.local)
├── popup/          # toolbar popup
└── dashboard/      # full-page dashboard (Summary/Projects/History/Tips/Alerts/Settings)
```

## CI/CD

- **CI** (`.github/workflows/ci.yml`) — on every push/PR to `master`: type-check, unit tests, build, upload `dist/` artifact
- **Release** (`.github/workflows/release.yml`) — push a version tag to package a Chrome-loadable zip and attach it to a GitHub Release:

```bash
# bump version in package.json + src/manifest.config.ts first
git tag v1.0.0
git push origin master v1.0.0
```

## Privacy

All data stays in your browser. The API key is stored only in `chrome.storage.local` and requests go exclusively to `https://console.neon.tech`. Nothing is telemetry'd or synced.

## License

MIT
