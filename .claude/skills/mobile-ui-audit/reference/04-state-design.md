## UI State Design: Decision-Ready Patterns for Mobile Apps

### Bottom Line

Design UI states against three axes: **duration** (how long will this take?), **reversibility** (can we roll back?), and **scope** (full page or component?). Get those three right and the skeleton-vs-spinner debate, the optimistic-UI decision, and the error recovery pattern all fall out naturally.

---

## 1. Loading States: Skeleton vs Spinner Decision Tree

**The threshold rule** (NNG, high confidence):
- Under 1s: show nothing. A flash of any indicator annoys users more than it helps.
- 1–10s: skeleton screens or looping spinners.
- 10s+: determinate progress bar required. Users need a duration estimate.

**Skeleton vs spinner** comes down to scope, not preference:
- Skeleton = full-page or large content area loads (feed, dashboard, article). Twitter popularized this in 2012 for exactly that use case.
- Spinner = single-module refresh (one card reloading, a video buffering). https://www.nngroup.com/articles/skeleton-screens/
- Using a skeleton for a small widget is a mismatch anti-pattern: the placeholder shape doesn't map to the content and creates visual jarring.

**Why skeletons beat spinners perceptually**: Users overestimate passive waiting (watching a spinner) by ~36% (Katz et al., 1991, cited in Smart Interface Design Patterns). Skeletons give users page structure to interpret — active rather than passive waiting — which cuts that overestimation. https://smart-interface-design-patterns.com/articles/designing-better-loading-progress-ux/

**Skeleton implementation rules**:
- Apply only to container-based components: cards, grids, tables, structured lists.
- Do NOT apply to buttons, labels, or form fields — the shape mismatch is jarring.
- Use animation (shimmer/pulsing) for any load over ~1s. Static grey boxes only for sub-second flashes.
- Group sub-elements into a single skeleton rather than many tiny placeholders (e.g., one chart skeleton, not six bar placeholders).
- Never show frame-only skeletons (header + footer shell with blank content): users read blank content areas as broken and abandon. https://blog.logrocket.com/ux-design/skeleton-loading-screen-design/

**Accessibility flag** (single source, NNG only): Animated skeleton shimmer can cause problems for users with vestibular disorders. Add `prefers-reduced-motion` support to disable or slow shimmer animations.

**Positioning rule**: Pull-to-refresh indicator goes at the top (user initiated a downward gesture). Infinite-scroll indicator goes at the bottom. A centered spinner on an infinite-scroll trigger is an anti-pattern.

**Progress bar tip**: Bars that accelerate at the start then slow are perceived faster than constant-speed bars (Buell & Norton, 2011). Apply this to upload or sync flows.

---

## 2. Empty States

Three contexts, three different copy/CTA approaches (Eleken, high confidence):
1. **First-time/onboarding**: Explain what belongs here + CTA to populate it. ("No projects yet — Create your first one")
2. **Cleared/reset data**: Confirm the action was intentional + offer to repopulate.
3. **No search results**: Confirm the search ran + suggest broadening the query or clearing filters.

Treating all three identically is a named anti-pattern. https://www.eleken.co/blog-posts/empty-state-ux

**The formula**: one clear explanation + one primary CTA + optional brand-consistent illustration. Not multiple buttons, not a feature tour, not an essay.

**What works in the real world**: Slack uses contextual sidebar prompts and celebratory emoji for task completion; Notion uses short unobtrusive messages; GitHub uses a mascot illustration with encouragement. All follow the single-message, single-CTA pattern. (Confidence: medium — these are qualitative observations from Eleken, not instrumented studies.)

**Anti-patterns to skip**:
- Blank screen: users assume load failure, not intentional empty state.
- "Nothing here yet" with no explanation of what's missing or how to fix it.
- Solo emoji with no text.
- "It's as empty as your fridge on a Sunday night" — wit without a CTA is noise.
- Copy-pasted empty state message from an unrelated screen.

---

## 3. Error States

**Severity-to-pattern mapping** (Figr + Smashing Magazine):

| Severity | Pattern | Example |
|---|---|---|
| Background/transient | Toast with optional Retry action button | Auto-save failure |
| Persistent connection loss | Sticky banner | Google Docs offline indicator |
| Showstopper | Full-page error screen with Retry + navigation escape | Crashed feed |
| Field-level input | Inline error below field | Card number invalid |
| Timeout | Modal with "Cancel" or "Keep Waiting" (not just dismiss) | Slow upload |
| Rate limit | Banner or modal (systemic, not tied to field) | API throttling |

https://figr.design/blog/error-state-design-patterns-bfd69

**Copy rule**: Be specific and actionable. "Card expired" beats "Payment failed." Every error message must state what went wrong and what the next step is. "An error occurred" with no recovery path is the canonical dead-end anti-pattern (Smashing Magazine cites Spotify's generic error screen as the real-world example). https://www.smashingmagazine.com/2016/09/how-to-design-error-states-for-mobile-apps/

**Validation timing**: Validate on field blur/completion, not on every keypress. Show success immediately once the user corrects the input.

**Tone**: Match severity to register. Casual copy ("Uh oh!") on a data-loss error erodes trust. Buffer is cited as an example of adequate visual design with copy that fails to explain what went wrong.

**Never**: Show raw error codes or developer strings to end users.

---

## 4. Optimistic UI

**The gating question is reversibility, not speed.**

Apply optimistic updates when:
- The operation is binary (succeed or fail, not multi-outcome).
- The server responds in under 2 seconds on a reliable API.
- Failure rate is low enough that most users will never see a rollback.

Do NOT apply to:
- Payment processing.
- Permanent deletes without undo.
- Permission or role changes.
- Operations with complex server-side validation prone to failure.
- Any context where a user seeing briefly incorrect state causes real harm.

https://www.smashingmagazine.com/2016/11/true-lies-of-optimistic-user-interfaces/, https://medium.com/@didemsahin1789/optimistic-updates-offline-thinking-in-react-native-274b702f0652

**Graduated optimism in the real world**:
- Twitter's Like: color changes instantly (optimistic), counter increments only after server confirmation.
- Facebook's Like: both color and counter update immediately (fully optimistic).
Both are valid depending on your error rate and the cost of a wrong count briefly being visible.

**Rollback timing**: Communicate failure within 2 seconds of the user's action. After 2 seconds, users have moved on mentally and a reversal feels jarring and trust-breaking. Simple failures (a failed like) warrant a subtle visual revert; complex failures warrant an explicit notification with a Retry action.

**Pending state indicator**: While the round-trip is in flight, show a subtle "Sending..." or reduced-opacity state. Users who see the pending indicator are less surprised by rollback because they understood the action wasn't confirmed yet. (Confidence: medium — single source, LogRocket.)

**Partial rollback**: For batched or concurrent actions, track independent mutations by operation ID. If three likes fire and one fails, only that one reverts. Full rollback on concurrent operations is unnecessarily punitive. https://murtazaweb.com/blog/2026-03-22-optimistic-ui-updates-patterns/

**The offline mental model shift**: For offline-capable apps, reframe from "did the request succeed?" to "has this change been synchronized yet?" Maintain a pendingChanges queue with timestamps; flush on connectivity restore using NetInfo. This is more robust than treating every action as a request-response pair. https://medium.com/@didemsahin1789/optimistic-updates-offline-thinking-in-react-native-274b702f0652

---

## 5. React Native Implementation

### Skeleton libraries

**react-native-shimmer-placeholder**: Uses a `visible` boolean — `false` shows shimmer, `true` shows children. Factory pattern `createShimmerPlaceholder(LinearGradient)` lets you swap between Expo and bare RN gradient without changing call sites. For staggered Facebook-style shimmer: set `stopAutoRun={true}`, grab animations via `ref.current.getAnimated()`, compose with `Animated.stagger(400, [...])` in `Animated.loop()`. https://github.com/tomzaku/react-native-shimmer-placeholder

**react-native-skeleton-placeholder**: Builds skeletons from `SkeletonPlaceholder.Item` components that accept any View style. Root props: `backgroundColor`, `highlightColor`, `speed` (ms, 0 disables animation), `direction` ('right' | 'left'), `enabled` (false hides skeleton, shows real content). https://github.com/chramos/react-native-skeleton-placeholder

### Optimistic updates with TanStack Query v5

Two patterns, choose by scope:

**Cache-write pattern** (multiple screens need to reflect the update simultaneously):
```
onMutate: cancelQueries + getQueryData (snapshot) + setQueryData (optimistic) → return {previousData}
onError: setQueryData(['key'], context.previousData)  // rollback
onSettled: invalidateQueries  // refetch ground truth either way
```

**Variables pattern** (only one component needs the optimistic state, simpler):
- While `isPending`: render item at 50% opacity using `variables` value.
- If `isError`: render in red with a Retry button that calls `mutate(variables)`.
- No cache manipulation required.

https://tanstack.com/query/v5/docs/framework/react/guides/optimistic-updates

### React 19 useOptimistic (React Native with RN New Arch or Expo SDK 52+)

- Must be called inside a `startTransition` or React Action — hard constraint, not style preference.
- Auto-rolls back on Action failure; no explicit rollback code needed.
- For multi-field updates (toggling `isFollowing` + updating `count`), use the reducer form: `useOptimistic(state, (current, action) => nextState)`.
- Detect pending state: `optimisticState !== value` means a round-trip is in flight.

https://react.dev/reference/react/useOptimistic

### Error boundaries in React Native

Async network errors are never caught by error boundaries — only render errors are. Bridge pattern: pass an `onError` callback into your fetch function that calls a `forceError` setter in boundary state, channeling async failures into the same fallback UI used for render errors.

Three-tier hierarchy:
1. Top-level boundary: minimal fallback, prevents full-app crash.
2. Feature/navigator-level boundary: fallback includes `navigation.goBack()` so users can escape.
3. Server/data boundary: accepts `forceError` prop for async failures, renders graceful degradation.

https://www.reactnative.university/blog/react-native-error-boundaries

---

## 6. Anti-Pattern Summary

| Anti-pattern | Why it fails | Fix |
|---|---|---|
| Frame-only skeleton (header + footer, blank content) | Reads as broken | Show content-area placeholders too |
| Skeleton on small widgets/buttons | Shape mismatch | Use spinner or nothing |
| Multiple simultaneous spinners | Fragmented system signal | Consolidate or switch to skeleton |
| Infinite spinner on 10s+ operation | No duration feedback | Determinate progress bar |
| Blank empty state | Perceived as load failure | Explanation + CTA |
| "Nothing here yet" with no CTA | Blocks recovery | Specific message + action |
| Generic error ("An error occurred") | Dead end | What + next step + Retry |
| Raw error codes shown to users | Incomprehensible | Plain language always |
| Keystroke-level validation | Fires while user is mid-thought | Validate on blur |
| Optimistic update on payments/deletes | Rollback is harmful or impossible | Wait for server confirmation |
| Full rollback on concurrent mutations | Punishes successful actions | Partial rollback by operation ID |
| Queue-jumping loaders | Earlier action resolves after later one | Cancel stale requests or sequence them |

---

## Gaps in the Findings

The research is thin on:
- **Success state design** specifically — the findings cover loading/error/empty/optimistic thoroughly but don't cite primary sources on success states beyond implied "show real content." Success micro-animations (checkmarks, confetti, color flashes) aren't covered.
- **Quantitative empty state conversion data** — all empty state guidance is qualitative/practitioner-based. No A/B test data on CTA placement or copy effectiveness was found.
- **React Native-specific skeleton performance profiling** — library comparisons are feature-based, not benchmarked. For lists with 50+ skeleton items, you'd want to profile both libraries before committing.