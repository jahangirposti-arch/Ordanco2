## Bottom line

For a spaced repetition vocab app, the goal is stats that reinforce genuine learning identity without exploiting loss aversion. The playbook: use streaks with a low-friction floor and recovery mechanics, show trend context not perfection counts, keep charts minimal (bar/line only, direct labels, no pie/donut except single-value rings), format all numeric displays with `fontVariant: ['tabular-nums']`, and avoid any copy that implies judgment on the user's character.

---

## Streaks: the ethical line and how to stay on the right side of it

The core mechanic that makes streaks a dark pattern is not the streak concept itself — it is Loss Aversion exploitation. The psychological pain of losing a streak exceeds the pleasure of maintaining one (https://uxmag.com/articles/gamification-or-manipulation-understanding-the-ethics-of-engagement-loops). For a vocab app, this asymmetry is high-risk because the serious learners you most want to retain are also the ones most likely to abandon when streak anxiety overwhelms learning enjoyment — Hacker News discussions on SRS apps confirm this: users explicitly switch from Duolingo to Anki to escape the psychological pressure, reporting better learning outcomes (https://news.ycombinator.com/item?id=35515112).

**Concrete ethical streak patterns:**

- **Low-friction floor.** Any single review session (even 3 cards, 3 minutes) maintains the streak. Duolingo's streak redesign — decoupling streak maintenance from daily goal completion — increased 7+ day streaks by over 40% (https://uxmag.com/articles/the-psychology-of-hot-streak-game-design-how-to-keep-players-coming-back-every-day-without-shame). The minimal viable action principle is the key design decision: separate "did you practice today" (streak) from "how much" (XP or session count).

- **Recovery mechanics, not hard resets.** Streak Freeze increased Duolingo daily active learners by 0.38%; the Weekend Amulet reduced streak loss by 5% and improved week-later return rates by 4% (same source). For a vocab app, offer a free grace period (24 hours) and an "Earn Back" mechanic (double a session to restore a broken streak through effort, not payment — paywalling recovery is explicitly classified as exploitative).

- **Ramp-down, not cold-turkey reset.** Gradually reduce streak value on a miss (50→40→30→20→10 points) rather than zeroing to day 0 (https://yukaichou.com/gamification-study/master-the-art-of-streak-design-for-short-term-engagement-and-long-term-success/). This is supported by one primary source (Octalysis framework author); other sources discuss recovery mechanics but do not specifically confirm ramp-down implementation details — treat this as directionally sound but not multiply-verified.

- **Trend framing, not perfection framing.** Display "You've practiced 47 out of 50 days — that's remarkable consistency" rather than "47-day streak" with a hard-reset counter. The GitHub Contribution Graph is cited as the anxiety-neutral reference model: it shows actual activity density over time with no explicit streak counter, reducing loss-aversion pressure while reinforcing long-arc identity (https://uxmag.com/articles/the-psychology-of-hot-streak-game-design-how-to-keep-players-coming-back-every-day-without-shame). Show streak count alongside historical performance simultaneously — multiple metrics prevent obsessive single-number focus.

- **Separate streak count from "days learned."** Anki's Review Heatmap (1.77M installs) explicitly separates these: streak length is shown alongside a "days learned" percentage of total days with any activity. Conflating them is an anti-pattern because one missed day zeros streak while the real learning trend is unaffected (https://github.com/glutanimate/review-heatmap/wiki/Use).

**Anti-patterns to avoid:**

- Confirmshaming copy: "Are you really going to give up now?", "Winners don't quit on day 47." This triggers all-or-nothing thinking and abandonment after a single miss (same source).
- Leaderboards. They drove 25% more Duolingo lesson completion after launch, but demotivate the majority — especially beginners. Apple Activity Rings (self-referential personal-goal rings, no head-to-head ranking) is the recommended alternative model (same source).
- Overjustification trap: if users open the app for streaks/XP rather than to learn, the reward system has cannibalized intrinsic motivation. Milestone rewards tied to real mastery (word 100, word 500) feel psychologically distinct from random bonus XP drops (https://uxmag.com/articles/gamification-or-manipulation-understanding-the-ethics-of-engagement-loops).

---

## Charts: minimalism rules, specific chart types

**Always remove:** 3D effects, gradients, decorative textures, shadows, gaudy color schemes, legends when direct labels are possible, y-axis labels when data labels exist, gridlines when data labels exist. Source: NN/G citing Tufte (https://www.nngroup.com/articles/clutter-charts/).

**Encoding hierarchy for at-a-glance stat screens** (NN/G preattentive processing research, https://www.nngroup.com/articles/dashboards-preattentive/):
1. Length (bar height) — most preattentive, use for comparisons
2. 2D Position (line chart) — use for trends over time
3. Color — secondary reinforcement only, never primary encoding; red/green alone fails for ~8% of men (colorblindness)
4. Shape/Grouping — weakest

**What to use:**
- Cards reviewed per day → bar chart (daily comparisons)
- Retention rate over time → line chart
- Single-value completion → progress ring (one filled arc + center KPI number). This is the accepted exception to the "avoid donut charts" rule — it encodes only one number, not a multi-part comparison (https://www.domo.com/learn/charts/donut-charts). The multi-slice donut warning still stands.
- Activity over many days → calendar heatmap styled after GitHub's contribution graph or Anki Review Heatmap. Use adaptive color scaling relative to the user's own average, not fixed absolute thresholds — otherwise power users see uniform dark and beginners see uniform empty (https://github.com/glutanimate/review-heatmap/wiki/Use).

**What to avoid:** pie charts, multi-slice donut charts, stacked area charts, bubble charts, gauge charts. NN/G's dashboard research explicitly lists these as relying on angle/area encoding that people read poorly (https://www.nngroup.com/articles/dashboards-preattentive/, https://www.nngroup.com/articles/choosing-chart-types/).

**Mobile-specific:** use filterable single visualizations (one chart with a "this week / this month / all time" toggle) rather than stacking multiple charts. Click-to-expand for granular data. Avoid dense static graphics requiring pinch-to-zoom (https://www.smashingmagazine.com/2020/05/data-visualization-mobile-web-experience/).

**When to skip the chart entirely:** if a single number communicates identically — "47 cards due today" — show the large number, skip the visualization. Visualization adds value when there are meaningful variations across data points, comparative analysis, or time trends (same source).

---

## Number formatting and tabular-nums in React Native

**`fontVariant: ['tabular-nums']`** is a first-class React Native Text style prop, documented as cross-platform, accepting an array of enums (https://reactnative.dev/docs/text-style-props). It makes every digit (0–9) render at the same advance width, preventing layout jitter when numbers update — canonical use case is a counter updating in real time (https://medium.com/react-native-school/fixed-width-text-in-react-native-c8dfd65b8525).

**Combine with `lining-nums`** for stat displays: `fontVariant: ['tabular-nums', 'lining-nums']`. Lining-nums seats all digits at cap height (the modern, non-editorial look). Together these are the correct combination for a streak counter or score display (https://reactnative.dev/docs/text-style-props).

**Custom font caveat:** with custom fonts loaded via expo-font on iOS, `fontVariant` including `tabular-nums` was reported to have no effect — digits still rendered at different widths. The Expo issue was closed but no confirmed fix version was documented (https://github.com/expo/expo/issues/20048). This is a single-source finding; treat as a known risk to verify in your specific font/Expo version. Fallback: use a monospace typeface for numeric-only Text nodes when custom fonts are in use.

**Large number formatting:** use `Intl.NumberFormat` or `.toLocaleString()` in JS before the string reaches the Text component for locale-aware comma/period grouping. No RN-specific library needed. Pair with `tabular-nums` to handle the layout shift at comma-insertion thresholds (999 → 1,000 adds a character) (https://www.reactnativeschool.com/fixed-width-text-in-react-native/).

---

## What the research was thin on

The findings were thin on two things the question asked about:

1. **Specific React Native chart library recommendations.** No primary sources compared Victory Native, react-native-gifted-charts, or Recharts in the context of minimalism or SRS apps. The chart minimalism principles above are design-level and apply to any library; library selection requires a separate evaluation.

2. **Tabular figures in tables specifically** (as distinct from counters). The research covered numeric display in counters and stats; no source specifically addressed multi-column tabular data layout in RN (e.g., a word list with columns for word, ease factor, next review date). The `tabular-nums` principle applies directly, but row/column alignment in RN typically requires `FlatList` with fixed-width column containers rather than a native table element — this was not covered in the findings.