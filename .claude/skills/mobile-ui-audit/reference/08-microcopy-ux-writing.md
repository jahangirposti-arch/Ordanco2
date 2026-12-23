## Mobile Microcopy Best Practices: Decision-Ready Summary

### Bottom line

Every word in a mobile UI should earn its place by serving one purpose: helping users understand what to do and what will happen. The consistent failure mode across all categories is the same — generic language that applies to any situation, which means it communicates nothing about this one. Specificity is the master principle. Voice, tone, and hierarchy all derive from it.

---

### 1. Button and label specificity

**The core rule: action verb + direct object, 2–4 words maximum.**

NNG states this plainly: pair verbs with nouns when disambiguation is needed. "Delete Folder" is stronger than "Delete" because it confirms the scope. "Publish" is stronger than "Submit" because it names the consequence (public visibility). Strip articles — "Print" not "Print the Document." ([NNG UI Copy](https://www.nngroup.com/articles/ui-copy/))

**Connotation precision matters at the word level.**

"Delete" vs. "Remove" is not stylistic variation — it is semantic precision. "Delete" implies permanent erasure from the system. "Remove" implies detachment while the item persists elsewhere. In a playlist, "Remove from playlist" is correct; "Delete song" is wrong. ([UX Movement](https://uxmovement.com/buttons/5-rules-for-choosing-the-right-words-on-button-labels/))

**Future-state rule: label the next state, not the current one.**

A play/pause toggle shows "Pause" when playing — what the button *will do* — not "Playing" (where the user already is). ([NNG UI Copy](https://www.nngroup.com/articles/ui-copy/))

**Anti-patterns:**

- "OK", "Yes", "No", "Submit", "Finish" — these are generic enough to fit any dialog, so they communicate nothing. Replace with the specific action: "Discard", "Delete Account", "Save Changes". ([NNG](https://www.nngroup.com/articles/ui-copy/), [Labcodes](https://labcodes.com.br/blog/en-us/design/writing-labels/))
- Branded or cutesy command names. NNG's prescription: keep personality in menus and Help sections, never in primary action labels. ([NNG UI Copy](https://www.nngroup.com/articles/ui-copy/))
- Jargon. "Alphanumeric string" → "letters and numbers." ([Shopify](https://www.shopify.com/enterprise/blog/how-to-write-microcopy-that-influences-customers-even-if-they-don-t-read-it))

**Ellipsis convention:** commands that require additional user input before executing should carry a trailing ellipsis ("Save As…", "Share…"). Commands without it execute immediately on tap. ([NNG UI Copy](https://www.nngroup.com/articles/ui-copy/))

**Anticipatory copy for high-stakes actions:** subscription CTAs must surface commitment terms at or immediately adjacent to the button — "Cancel anytime", "Four interest-free payments" — not buried in fine print. This is Shopify's documented rule for reducing chargebacks and trust erosion. ([Shopify](https://www.shopify.com/enterprise/blog/how-to-write-microcopy-that-influences-customers-even-if-they-don-t-read-it))

---

### 2. Tone and voice

**Voice is fixed; tone is contextual — but clarity is never subordinate to either.**

Apple's WWDC24 UX writing session defines the split precisely: voice is the consistent expression of brand and values; tone is how that voice adapts per situation. They enumerate four voice qualities on a spectrum — Clarity, Simplicity, Friendliness, Helpfulness — that are dialed up or down by context. A health alert with abnormal readings: Clarity HIGH, Helpfulness HIGH, Friendliness LOW. A celebration after a fitness milestone: Friendliness HIGH, Simplicity MEDIUM. ([Apple WWDC24](https://developer.apple.com/videos/play/wwdc2024/10140/))

NNG's 3 C's framework independently establishes the same priority stack: Clarity first, Concision second, Character third. Character (personality, tone) must never compromise the first two. ([NNG 3 C's](https://www.nngroup.com/articles/3-cs-microcopy/))

**Tone calibration by emotional moment:**

- Onboarding: enthusiastic, encouraging.
- Error: serious, direct, helpful — not witty. Applying a playful tone when a credit card is declined is a named anti-pattern. ([UX Writing Hub](https://uxwritinghub.com/ux-writing-best-practices/))
- Achievement moments: personality injection is appropriate. Duolingo's "You're on fire!" works because it lands at a genuine win, not a routine confirmation. ([User Onboarding Academy](https://useronboarding.academy/post/onboarding-ux-writing))
- Slack's "#channel — don't screw it up!" works for the same reason: low-stakes, celebratory moment. ([User Onboarding Academy](https://useronboarding.academy/post/onboarding-ux-writing))

**Concrete rules from primary sources:**

- Present tense, not future, for product behavior (Google Material Design). ([Google Material Codelab](https://codelabs.developers.google.com/codelabs/material-communication-guidance))
- "You/your" consistently — never mix "I/me" with "you/your" in the same phrase. ([Google Material Codelab](https://codelabs.developers.google.com/codelabs/material-communication-guidance))
- Contractions ("you're", not "you are") to avoid robotic register. ([Google Material Codelab](https://codelabs.developers.google.com/codelabs/material-communication-guidance))
- Active voice always: "Download your report", not "Your report can be downloaded." ([UX Writing Hub](https://uxwritinghub.com/ux-writing-best-practices/))
- Double negatives are a named anti-pattern: "Keep my subscription" not "I do not want to unsubscribe." ([CreateWithSwift](https://www.createwithswift.com/writing-better-copies-for-your-apps/))
- Start sentences with the objective, then the action — goal before method. ([CreateWithSwift](https://www.createwithswift.com/writing-better-copies-for-your-apps/))
- "Your settings" not "My settings" — the interface belongs to the user, not the system. ([Labcodes](https://labcodes.com.br/blog/en-us/design/writing-labels/))

**Technical jargon substitutions (Google Material Design):**
"Authenticating" → "Checking". "Buffering" → "Loading". Rule: use the user's vocabulary, not the system's. ([Google Material Codelab](https://codelabs.developers.google.com/codelabs/material-communication-guidance))

**Length:** No primary source specifies hard character or word limits for standard UI elements beyond Google's two-line maximum for snackbars and 125-character cap for alt text. All other length guidance is principle-based: short, clear, scannable. If a sentence requires two reads, it has failed. Treating "conciseness" as arbitrary brevity is itself an anti-pattern — remove words that add no value, not words that add precision. ([Google Material Codelab](https://codelabs.developers.google.com/codelabs/material-communication-guidance))

**Capitalization:** Sentence case is the recommended default for mobile labels (friendly register). Title Case reads as formal. ALL CAPS reads as aggressive and reduces readability for dyslexic users. *Single source (UX Movement) — treat as convention, not confirmed primary-source rule.*

**Emoji:** Use sparingly, only in welcoming or positive notifications, never in serious contexts (financial errors, medical alerts). Avoid ambiguous emoji. *Single source (CreateWithSwift) — not corroborated by Apple or Google primary sources.*

**Consistency:** Synonym variation across a product is a documented anti-pattern. Using "Sign In," "Log In," and "Enter App" interchangeably on different screens creates measurable friction. Unify to one term per action. *Single source (UX Writing Hub) — but the principle is consistent with all other guidance.* ([UX Writing Hub](https://uxwritinghub.com/ux-writing-best-practices/))

---

### 3. Empty states and error messages

**Empty states: two categories, two strategies.**

Action-focused empty states (blank inbox, no search results, no items in list): [What's missing] + [Why it's missing] + [What to do next]. "No messages yet. Start a conversation by saying hello to your first match!" not "No items." ([UX Writing Medium](https://medium.com/@rounakbajoriastar/ux-writing-for-empty-states-errors-and-success-messages-tiny-texts-big-impact-70559a28306d))

Celebration-focused empty states (all tasks complete, zero unread notifications): communicate that emptiness is the goal. "All caught up!" for an empty inbox. ([Raw Studio](https://raw.studio/blog/empty-states-error-states-onboarding-the-hidden-ux-moments-users-notice/))

Search-result empty states: offer alternative search terms or category refinements — not just "No results found." ([Raw Studio](https://raw.studio/blog/empty-states-error-states-onboarding-the-hidden-ux-moments-users-notice/))

Notion's "Start with a blank page or pick a template" is the documented model for action-forked empty states — exactly two concrete paths, which reduces decision paralysis. *Medium confidence — sourced from Raw Studio, not verified against Notion's own copy directly.*

**Error messages: three required parts.**

[What happened] + [What went wrong] + [How to fix it].

Good: "Looks like our servers are taking a coffee break. Please try again in a moment." (Conveys what happened; attributes cause to system not user; provides next action.)

Anti-pattern: "Error 504: Gateway Timeout." (Technical code means nothing to users; no recovery path.) ([UX Writing Medium](https://medium.com/@rounakbajoriastar/ux-writing-for-empty-states-errors-and-success-messages-tiny-texts-big-impact-70559a28306d))

**Never blame the user.**

"You entered the wrong password" → "That password doesn't match our records. Want to try again or reset it?" Supportive framing over accusatory framing. ([UX Writing Medium](https://medium.com/@rounakbajoriastar/ux-writing-for-empty-states-errors-and-success-messages-tiny-texts-big-impact-70559a28306d))

**Mailchimp's validation error pattern** is the gold standard for inline field errors: "You forgot the @ symbol! We need an email address like name@email.com." — names the exact problem, shows the expected format. ([User Onboarding Academy](https://useronboarding.academy/post/onboarding-ux-writing))

**Progress framing over rule-stating for password errors:** "Almost there — make sure your password has at least 8 characters" rather than "Password must be 8 characters." The progress frame reduces abandonment at a high-drop-off moment. ([Raw Studio](https://raw.studio/blog/empty-states-error-states-onboarding-the-hidden-ux-moments-users-notice/))

**Accessibility requirement:** Error states must never rely solely on color. Screen-reader compatibility and explicit text explanations are required. ([Raw Studio](https://raw.studio/blog/empty-states-error-states-onboarding-the-hidden-ux-moments-users-notice/))

**NNG's Owala case study** shows the same verb-object specificity rule applied to disabled button states: replacing a generic disabled "Add to Cart" with "Out of stock — notify me" names the barrier first, solution second. ([NNG 3 C's](https://www.nngroup.com/articles/3-cs-microcopy/))

---

### 4. Onboarding copy

**The overarching principle: value before registration data.**

Dropbox lets users upload a file before completing their profile. Trello pre-populates a sample board so new users see real functionality before building their own. Duolingo gets users into a lesson in the first session, before asking anything except one personalization question ("Why are you learning?"). ([Raw Studio](https://raw.studio/blog/empty-states-error-states-onboarding-the-hidden-ux-moments-users-notice/))

The anti-pattern is the inverse: requiring extensive personal information, mandatory tutorials with no skip option, or multiple screens of feature explanation before the user has experienced the product. Financial apps are specifically cited as a recurring failure pattern here. ([Raw Studio](https://raw.studio/blog/empty-states-error-states-onboarding-the-hidden-ux-moments-users-continue/))

**Copy rules for onboarding flows:**
- Active voice, not passive.
- Positive framing — avoid "you can't" constructions.
- Conversational language, no jargon.
- Consistent tone across the entire flow.
([User Onboarding Academy](https://useronboarding.academy/post/onboarding-ux-writing))

**Personality in onboarding:** reserve it for achievement moments (Duolingo's "You're on fire!" after lesson completion), not routine confirmations. Overusing exclamation marks is an Apple-cited anti-pattern. ([Apple WWDC24](https://developer.apple.com/videos/play/wwdc2024/10140/))

---

### 5. Labels-vs-values hierarchy

**Labels are a last resort.**

The core principle from Refactoring UI: data should lead the hierarchy. Values like email addresses, prices, and phone numbers are self-identifying by format and require no label. Context within the page eliminates others. ([Refactoring UI](https://refactoringui.com/previews/labels-are-a-last-resort/))

**The database anti-pattern:** listing every field with its label at equal visual weight ("Product name: Elegant dress / Category: Dresses / Price: $119") makes hierarchy impossible. Strip the labels, let format and position carry meaning: "Elegant dress", "Dresses", "$119". ([Material Minimal](https://material-minimal.com/learn/hierarchy/label-overload/))

**When a label is necessary, fold it into the value.** "In stock: 12" → "12 left in stock". "Bedrooms: 3" → "3 bedrooms". Semantic clarity is preserved; typographic emphasis can now fall on the number. ([Refactoring UI](https://refactoringui.com/previews/labels-are-a-last-resort/))

**When labels must remain standalone, de-emphasize them:** smaller, lighter, lower contrast than the value. The exception is specification-heavy pages (modem spec sheets, technical data tables) where users are actively scanning for the label term itself — in those cases, the label is the thing users seek, so it gets emphasis. ([Refactoring UI](https://refactoringui.com/previews/labels-are-a-last-resort/))

**Action menu grammar (Labcodes):**
- Actions: imperative verb + noun, max 3 words, no articles. "Move item", "Edit description", "Add bookmark".
- Navigation destinations: noun only. "Keyboard shortcuts", "Profile editor".
([Labcodes](https://labcodes.com.br/blog/en-us/design/writing-labels/))

**Placeholder text anti-pattern:** NNG explicitly warns against using placeholder text as a substitute for field labels. Once a user starts typing, the placeholder disappears and the label's anchoring function is destroyed. Placeholder text should specify input format only (e.g., "mm/dd/yyyy"), never replace the label. ([NNG 3 Is of Microcopy](https://www.nngroup.com/articles/3-is-of-microcopy/))

**NNG's 3 Is framework** classifies all microcopy under three goals: Inform, Influence, Interact. Every label or value should have one dominant purpose. Interaction microcopy (button labels, placeholder text, category names) must prioritize wayfinding clarity above tone or influence. ([NNG 3 Is](https://www.nngroup.com/articles/3-is-of-microcopy/))

---

### What the findings were thin on

The question asked about "premium app" examples. Most cited examples (Duolingo, Mailchimp, Notion, Dropbox, Trello, Slack) are widely documented. Apple's own WWDC24 session provides first-party Apple copy examples. The findings did not surface concrete documented examples from premium consumer mobile apps in the finance or health categories — those examples exist in the UX writing community but were not captured in the angles researched.

No primary source provides hard numeric limits (character counts, word counts) for standard mobile UI elements beyond Google's two-line snackbar rule and 125-character alt text cap. Any specific counts you see elsewhere (e.g., "button labels max 3 words") come from practitioner convention or secondary sources, not Apple or Google platform documentation.