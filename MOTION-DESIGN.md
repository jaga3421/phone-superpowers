# Phone Superpowers motion design

The cover asks what a phone can do. Five bright contours in its screen give the audience five things to follow. On the first advance, each contour straightens into the rule under one chapter on the agenda. The next advance picks up the first rule and carries its light to the Sense marker. The remaining chapters repeat this shorter gesture. All motion settles so the presenter controls the pace.

## Opening storyboard

| Moment | Picture | Timing from navigation |
| --- | --- | --- |
| Enter the cover | Show the headline, question and byline immediately. A grazing light catches the bevel as the phone settles through 4° of additional tilt. Five traces brighten above the existing dim contour field. A small group of sparks follows the highlights within the phone. | Tilt and light settle within 600 ms. Hold the final artwork indefinitely. |
| Cover → agenda | Commit the full agenda on input. Let the copy occupy its final position immediately. Lift five colored traces from the phone glass, fan them vertically through the illustration area and straighten each into its chapter rule. Fade the outgoing casing in the first 120 ms. | Start the traces at 0, 15, 30, 45 and 60 ms. The last lands by 680 ms. Blend the last 80 ms into the resting rule. |
| Agenda at rest | Each row has its existing number, chapter name, verb and a fine colored rule. Give the rule a small brighter leading edge. Use a static low-contrast pool of reflected light behind the list. | No loop or extra advance. Direct entry to slide 2 shows this composition immediately. |
| Agenda → Sense | Gather the first rule to its leading edge, then carry one spark with a short taper to the existing flick marker on slide 3. Later boundaries hand the light from the departing checkpoint to the incoming chapter marker. | 340–420 ms. Code and headings remain on a flat plane. |

Use five distinguishable hues within the existing palette in chapter order, for example mint, cyan, blue, lavender and orchid. Persist that assignment on each chapter’s rule, traveling strand and kicker mark. Numbers, names and existing marker shapes identify chapters independently of color. Keep the first slide’s physical depth concentrated in the case, glass and earpiece. Make the agenda feel shallower through the taper and reflection on its rules. Keep lettering crisp, QR squares stationary and motion out of the HUD.

## Where the current effect disappears

`go()` calls `boundaryAccent()` only for an incoming capability slide outside the ending sequence. Cover → agenda never qualifies. The capability/checkpoint branch returns before the accent, and its result differs from crossing between two chapters in reverse. Every new call to `go()` cancels all previous animations. Hiding the document or changing motion preferences also cancels them. All 24 particles sit in the backdrop, and their hard-coded horizontal displacements range from 80 to 960 CSS pixels even on a 390 px screen. Some trajectories leave the viewport or pass behind content. Treat intentional quiet states and interrupted effects explicitly.

## Files and ownership

| File | Implementation changes |
| --- | --- |
| `index.html` | Replace the 24 inline particle vectors with one decorative, noninteractive `.motion-overlay` in `.viewport` beside `#deck`. Add five `.screen-strand` paths inside the phone’s clipped screen, above `#screen-art`. Add a real measurable `.story-rule` element inside each `.story-beat`. Set matching `data-chapter` keys on the paths, rows and ten capability/checkpoint sections. Mark each existing kicker icon as a `data-motion-marker`. Keep the five ordinary list items and their link-free reading order. Hide all new decorative elements from assistive technology. |
| `deck.css` | Replace `.particle-field` and the independently triggered `.cover.active .phone-hero` settle with controller-owned artwork. Style `.motion-overlay`, `.screen-strand`, `.story-rule`, the casing reflection and a finite spark pool. Size the overlay to the content viewport and clip overflow. Keep it above slide art and below the HUD with `pointer-events: none`. Remove the old row bottom border where the new rule takes its place. Scope the existing `.story-beat span` number styling to the number. Supply static resting styles first, optional 3D via feature detection and an immediate reduced-motion state. |
| `deck.js` | Extract the canvas contour equation into `contourY(x,t)` and reuse it for the five bright paths. Replace `boundaryAccent()`, the global `transitions` array and `go()`’s inline effect branches with `classifyMove()`, `measureAnchors()`, `playMove()` and `finishMotion()`. Split the sound part into `playBoundarySound()`. Use `fit()`, `syncMotionPreference()`, visibility and viewport events to settle the active effect. Route startup, slide navigation and existing build navigation through the same ownership rules. Keep `paint()` responsible for semantic state and URL updates. |

### Data and pair classification

Use the ordered chapter keys `sense`, `capture`, `connect`, `respond` and `adapt`. Index the five screen paths and five rules by key at startup. Use normalized contour samples from the existing 272 × 544 screen coordinate system, such as `t = .16, .32, .48, .64, .80`. The measured anchor type is either a sampled polyline or a single point at the center of a chapter mark. A chapter owns its resting color through one CSS custom property. Animation never changes a chapter’s name, number or demo target.

Keep `current` and `currentStep` as the presentation state. A motion run owns a generation number, a transition kind, source/destination indices, direction, its measured geometry, its animation handles, its optional frame request, and leased overlay nodes. Keep at most one run. Sound retains its existing mute/consent state and stops when its run ends or is superseded.

Classify structural pairs before choosing a renderer. Apply the first matching row.

| Input | Kind | Cue |
| --- | --- | --- |
| Cold load | Entry | Cover gets its one highlight. A direct hash into another slide shows its resting state. |
| Same slide, same step | Idle | Preserve the current run. |
| Same slide, different build | Build | Settle preceding travel. Use the existing build reveal/reversal only. |
| Nonadjacent jump, including Home/End | Jump | Commit the target directly. Landing on the cover may run its 600 ms entry cue. |
| Cover ↔ agenda | Opening | Transfer all five traces. Reverse the geometry on Back. Avoid stacking another phone-entry tilt on the return. |
| Agenda ↔ first capability | Chapter | Same Sense strand in both directions with measured endpoints swapped on Back. |
| Capability ↔ its matching checkpoint | Checkpoint | Keep the chapter mark steady and use a 120/160 ms body crossfade. The QR appears at its final size. |
| Checkpoint ↔ following capability | Chapter | On forward navigation carry the arriving chapter’s color from the departing marker to its own. On Back retrace the same physical path in its original color. When both marker centers are visible and less than 18 CSS px apart, use a local arc. Brighten the destination icon once in place over the final 140 ms, then restore its resting appearance. |
| Remaining adjacent pairs, including 12 ↔ 13 | Dissolve | Use the existing quiet 200 ms ending treatment. |

### Rendering and interruption

1. Resolve and clamp the requested slide and step. Ignore genuine no-ops. Capture visible source anchors before hiding or resetting the outgoing slide. If the presenter advances during the phone’s 600 ms settle, sample its current transform and contour anchors together. Hold the casing at that sampled transform for its 120 ms exit fade. Preserve its current opacity as well when interrupting a return to the cover, since opacity affects how the glass projects in 3D. The opening run owns the hold and releases it immediately on interruption.
2. Invalidate the previous generation. Cancel its frame request and animation handles, release its overlay nodes and stop its sound. A stale completion callback must check generation ownership before touching the pool. Keep the base DOM styled in its final state so cancellation always reveals readable content. `Element.animate()` returns a handle immediately and cancelling an active animation rejects its current `finished` promise. Use handled settlement or finish/cancel listeners. [MDN on Element.animate](https://developer.mozilla.org/en-US/docs/Web/API/Element/animate) · [MDN on Animation.cancel](https://developer.mozilla.org/en-US/docs/Web/API/Animation/cancel)
3. Update `current`, `currentStep`, destination scroll position, then call `paint()` once. Set the outgoing slide inert immediately. Keep a focused HUD control in place. If navigation would strand focus inside a newly inert slide, move focus to a persistent navigation control with `preventScroll`. Keep the existing unique status announcement, counter, timer behavior and hash. The opening effect targets decoration exclusively. Never apply the existing delayed incoming whole-slide opacity animation to the agenda.
4. Measure destination anchors in their resting positions before starting artwork transforms. If hidden, reduced motion is active, or animation APIs are unavailable, finish immediately. Else render the chosen cue. Each valid click, key, swipe or hash move takes effect immediately, even while an earlier cue is running.
5. On tab hide, a preference change, resize/rotation, fullscreen change, or scrolling a slide during travel, finish the run and show the committed composition. Fit the new viewport before measuring any future run. Returning to a tab or clearing reduced motion leaves the current slide at rest. A subsequent move starts normally. Do not replay missed events.

### Geometry and drawing budget

Use CSS-pixel coordinates local to the overlay. Subtract its bounding rectangle origin from viewport measurements. This accounts for the scaled 1600 × 900 desktop deck, its letterboxing and the responsive CSS override that removes the scale and sets safe-area insets on mobile. Never multiply a rendered rectangle by the deck scale again.

For the rotated phone, measure five to nine tiny, zero-size HTML sample anchors along each contour inside the same plane as the screen artwork using `getBoundingClientRect()`. Set their local percentages from the shared contour equation. This captures perspective and current tilt more accurately than interpolating across an axis-aligned bounding box. For each resting agenda rule, sample matching positions along its actual rendered length. Reset the destination scroll position before taking that measurement.

Use a fixed pool of five SVG polylines with equal vertex counts for the transfer. One short-lived animation frame loop interpolates corresponding points from each measured curve to its straight rule with eased progress and a small perpendicular arc. Multiply the arc by `sin(πt)` so both endpoints land exactly. On Back, swap shapes and evaluate the same route backwards. Reuse up to ten small particle nodes, at most two per strand. Position them along the measured paths using transforms and opacity. Give every transfer the same chapter-based offsets on every replay. No continuous simulation, per-frame layout reads or canvas redraw is necessary.

Clip routing to the intersection of the content viewport, deck and visible slide scrollport. Keep spark centers at least 6 CSS px inside that box. Limit arc amplitude to the smallest of 32 CSS px, 5% of visible width and the local art gutter. Fade traveling strokes where they traverse headline glyphs, code or the QR quiet zone by using a mask built from those elements’ rectangles once per move. Keep the resting chapter rules fully visible. If a source or target lies outside the scrollport, use a short arrival on the visible rule/marker or departure from the visible source. If both are clipped, skip that strand. Never scroll a slide to reveal an effect.

Keep broad glows as static gradients and animate opacity on a narrow prepainted reflection. Use transform and opacity for casing, small sparks and crossfades. The five small vector strokes are the deliberately bounded paint work. Verify their real cost in a performance trace. [Chrome animation performance guide](https://web.dev/articles/animations-guide)

### Accessible and static paths

Base CSS shows complete copy, a still phone and five agenda rules. If WAAPI or the SVG renderer is missing, skip the affected enhancement and let `go()` complete normally. Without 3D support, the phone uses its flat casing and the transfer can use 2D geometry. Retain a screen gradient if the canvas context is unavailable. Check CSS and JS motion preferences together, including changes during a cue. A reduced-motion user gets immediate final geometry and the deck’s existing mute behavior. The system setting supplies a way to disable nonessential interaction-triggered motion. [WCAG 2.2, Understanding 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)

Keep keyboard shortcuts, swipe, selectable code and visible focus. Transition sound stays opt-in and plays once on chapter boundaries. Loading, holding, building and scanning a QR remain quiet.

## Acceptance checks

| Exercise | Pass condition |
| --- | --- |
| Record cover → agenda → Sense, then reverse, at 1280 × 720 | Five recognizable traces settle on the cover in about 600 ms. Five traveling shapes match the five resting agenda rules in chapter order by 680 ms. Visible endpoints land within 2 CSS px of their measured anchors. All five agenda names and verbs appear with the first destination frame. The subsequent cue reaches the Sense marker. |
| Walk all 16 slides in both directions | Four inter-chapter crossings and agenda ↔ Sense cue the correct strand. Five capability/checkpoint pairs maintain a steady marker and QR geometry. Ending slides, deep links and forward/reverse builds retain their existing behavior. |
| Try 390 × 844, 844 × 390, 1024 × 768 and 200% zoom | Visible effects stay inside the content area, clipped rows appear normally on scroll, text is readable, and controls are reachable. No spark crosses a QR quiet zone or HUD. |
| Send ten alternating advances/backs about 60 ms apart, interrupt opening with Home/End, then resize, scroll or background the tab | Final index, step, hash, title and status match the most recent input. Only one slide is active and accessible. Reused nodes clear, animations settle and audio stops. The next ordinary advance plays its complete cue. |
| Toggle reduced motion during transfer, load directly at #2 and #11, and test with `Element.prototype.animate` unavailable | Static artwork and controls work immediately. Reduced motion produces zero travel or sound. Keyboard focus stays visible and the status announces each actual move once. No console errors or rejected animation promises. |
| Profile five consecutive openings and a 10 s hold in Chrome at normal speed and 4× CPU slowdown | Anchors are read during setup. Frames perform bounded vector and transform writes. The motion controller requests zero frames while settled. Check for long tasks over 50 ms attributable to the effects and layout reads during playback. Reduce sparks or samples if either occurs. |
