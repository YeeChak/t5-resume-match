# Vitae Design System — Warm Atelier Studio

> Synthesizes **Warm Editorial Workspace** materiality (Warm Rag Paper, Espresso Ink, Burnished Terracotta, Editorial Serif Display) with **Studio Precision** workflows (Living Document Canvas, Contextual Inline Matching & AI Diff, Direct Apply, Undo/Redo, Purpose-Built Spatial Layouts).
>
> Every token contract, contrast invariant, and anti-regression ban is programmatically enforced in `frontend/tests/design-system.test.mjs` and `frontend/tests/visual-workflow-regression.cjs`.

## 1. Materiality & Unified Semantic Color System

| Role | Light ("Warm Rag Paper") | Dark ("Evening Study") | Semantic Usage |
|---|---|---|---|
| Canvas | `#F6F3EC` | `#141210` | Warm editorial desk canvas |
| Paper | `#FFFEFB` | `#1D1A17` | Elevated primary documents, A4 resume sheet, active dossier |
| Surface | `#FBF9F5` | `#191613` | Secondary panels, inline diff panes, inset batch bar |
| Subtle | `#EFEAE0` | `#26221E` | Pill trays, neutral skill chips, progress tracks |
| Primary Ink | `#1B1815` | `#F3EEE6` | Headlines, document body |
| Secondary Ink | `#534C44` | `#C0B8AC` | Reading prose, labels |
| Muted Ink | `#6E665C` | `#988F83` | Metadata, hints, counts |
| Primary Action | `#1B1815` on `#FAF7F2` | `#F3EEE6` on `#141210` | Calm Espresso Ink pill CTAs |
| Brand Accent | `#B34522` (`#F7EAE3` soft) | `#E37E5B` | Editorial seal, active coverage, matched skill highlights |
| Success | `#2A6847` (`#EAF4EE` bg) | `#68B88A` | Saved versions, verified facts, accepted AI edits |
| Warning | `#945814` (`#FBF2E4` bg) | `#E5A956` | Missing JD skills, `【待补充】` fact-check placeholders |
| Modified | `#6D4C2D` (`#F5ECE0` bg) | `#D9B080` | Unsaved draft state, modified fields |
| Danger | `#AD3028` (`#FCECEB` bg) | `#EC7E75` | Destructive delete actions, errors, diff deletions |

## 2. Typography & CJK/Latin Rhythm

- **Editorial Display (`--font-display`)**: `Instrument Serif` + `Noto Serif SC` — Brand wordmark, Home editorial headline, Job Reader title.
- **Editorial Serif (`--font-serif`)**: `Newsreader` + `Noto Serif SC` — Resume candidate name, editorial KPI numerals, optional serif resume print typography, section headings.
- **Interface & Reading Sans (`--font-sans`)**: `Inter` + `Noto Sans SC` with `cv02/cv03/cv04/cv11` & `tabular-nums`.
- **Technical Mono (`--font-mono`)**: `JetBrains Mono` — Bullet indices (`01`, `02`), shortcut keycaps (`⌘K`, `⌘Z`), batch skill input.

## 3. Architectural Responsibilities (Inline vs. Full-Screen)

- **Resume Studio Inline Dock (`/resume`)**: Fast writing-time feedback loop — real-time JD skill coverage, clickable `+ missing skill` chips, inline word-level AI redline diff with bullet traceability (`关联经历 #n`), `【待补充】` fact-check alerts, explicit Accept (`接受并应用`) / Reject (`忽略`) controls, and `⌘Z` Undo.
- **Full-Screen Matching (`/matching`)**: Deep evidence audit & interview preparation — sculptural fit ring + DeepSeek 3-dimension evidence scorecard with source quotes, open two-column skill audit, scoring rationale, and full-width `EvidenceAgent`.
- **Full-Screen AI Optimization (`/diagnosis`)**: Dedicated redline editorial workbench — keyboard-navigable index, side-by-side / inline redline diff, fact-check alerts, Accept & Save New Version, Bring to Canvas, and Reject/Skip tracking.
- **Jobs Reading Room (`/jobs`)**: Split inbox (`↑`/`↓` keyboard nav + live match %) paired with a Warm Rag Paper serif JD dossier.
- **Market Intelligence (`/analytics`)**: Borderless editorial hairline KPI strip (zero 4-box dashboard grid) + Terracotta vs Warm Stone ranked skill demand chart with personal resume coverage overlay.

## 4. Automated Anti-Regression Guardrails

- `frontend/tests/design-system.test.mjs`: Blocks v1 Codex green (`#1b5e4b`, `#275641`), v2 enterprise cobalt (`#2451f5`, `#1a40d6`), and v4 cold gray admin panel (`#f7f7f5`, `#0d0d0f`, `#bd3e2b`); enforces Light/Dark semantic parity, 20+ WCAG AA contrast checks, zero hardcoded hex colors in TSX, and zero decorative uppercase template eyebrows.
- `frontend/tests/visual-workflow-regression.cjs`: Real Chromium verification of warm editorial tokens, serif display typography, dark mode surfaces, zero horizontal overflow (`1440px` & `390px`), inline AI diff Accept/Reject/Undo loop, and full cross-route workflows.
