# Phone Superpowers — Stage 2 UX Review

## Story and pacing

Use a repeatable presenter rhythm: name one human action, show the small browser API line that enables it, then invite the room to try it. Sense and Capture are the room-wide activities. The Connect, Respond, and Adapt checkpoints can be short presenter-led examples; the QR opens the same target card for people who want to follow along.

Suggested 25-minute pacing: slides 1–2, 2 minutes; the five capability and demo pairs, about 3 minutes each; decision and packaging, 4 minutes; leave 4 minutes for questions.

The deck and gallery now share five chapters in the same order: Sense & motion, Capture & create, Connect nearby, Respond naturally, Adapt the experience. All 21 demos are assigned once. The five checkpoint URLs and QR codes now target the chapter's lead demo card. Slide 16 remains the full gallery.

## Slide-by-slide UX direction

| Slide | Direction |
|---|---|
| 1 · Title | Keep the headline left and one phone object right. Use the question as the opening spoken line. Keep the speaker byline; avoid duplicating the name in the eyebrow. Let the phone settle before advancing. |
| 2 · The idea | Show all five chapter names in gallery order, including Adapt. Use a compact five-row map with one action verb per row. Show the whole map on entry. |
| 3 · Sense | Use the wand flick as the primary example. Give the code enough width; separate the rotation magnitude and threshold into readable lines and briefly highlight the threshold. Keep permission guidance under the code. |
| 4 · Try Sense | Say: open Magic wand duel, tap “Pick up the wand,” flick once. Target demo/#wand; keep the other four Sense demos as secondary chips. |
| 5 · Capture | Keep the torch example short enough to avoid stranded punctuation. Start at the camera track, show torch constraints on their own lines, and retain screen-light fallback plus camera cleanup guidance. |
| 6 · Try Capture | Target demo/#light-show. Ask attendees to choose Rainbow and tap the flashing screen to stop. Keep QR and backdrop steady; put mic and barcode as secondary choices. |
| 7 · Connect | Present one NFC reading flow in the order people experience it: tap Scan a tag, approve, hold the tag near the phone. Put the supported-device requirement next to that instruction. |
| 8 · Try Connect | Target demo/#nfc; invite the presenter to bring a physical NFC tag. Point out “See a code example” for attendees without a tag. |
| 9 · Respond | Let “Share this page” carry the story. Highlight navigator.share() and its copy-link fallback. Put other response APIs underneath or in secondary chips. |
| 10 · Try Respond | Target demo/#share. Ask the room to open then dismiss the system share sheet; no recipient is needed. |
| 11 · Adapt | Focus on two-finger paint. Pair pointer capture with drawing, and make the small artwork echo two short strokes. Keep foldable posture for the next examples rather than competing with this story. |
| 12 · Try Adapt | Target demo/#touch; lead with “Draw with two fingers.” Group device hints, fullscreen, posture, and AR as follow-on options. Keep the QR large and stationary. |
| 13 · Choose a tool | Put the product question centered above two equal branches. Use orthogonal connectors that meet the root and each card. Put the closing line on its own row above the footer. |
| 14 · Native boundary | Align all three signal headings and shorten supporting copy to observable requirements. Keep previous examples readable as the next reveals. End on testing the gap on target devices. |
| 15 · Capacitor | Keep the three-stage diagram on one stable row: web app, Capacitor shell/bridge, platforms. Align build/sync directly below Capacitor; clarify that the command assumes an existing Capacitor project. |
| 16 · Close | Keep the full-gallery QR still for Q&A. Make demo and source URLs keyboard-operable links, allow the repository URL to wrap, emphasize the takeaway, and quiet the speaker byline. |

## Motion, depth, particles, and sound

- **Chapter transitions:** Keep the HUD/backdrop fixed. Fade outgoing content over about 120 ms while shifting it 12 px left; start the incoming content after roughly 100 ms and settle it 18 px into place by 360 ms. Reverse offsets when going Back. Avoid full-slide blur so projected code stays sharp.
- **Capability to demo checkpoint:** Fade the code out over 120 ms, then the invitation in over 160 ms. Keep the chapter marker anchored. Reveal QR at its final size, then hold it still until advance. Use the same target for the QR and visible URL.
- **Ending/build slides:** Use a 200 ms dissolve for slides 13–16. Reveal native signals and Capacitor steps with a 150 ms fade and no more than 6 px movement. Reverse only the current item. Cancel stale animations on rapid navigation.
- **Particles:** Use the existing empty .particle-field for one restrained chapter-boundary accent: six to eight 2–3 px particles in the outer art gutter, drifting 12–20 px over about 300 ms and peaking near 20% opacity. Keep code, text, and QR clear. Do not use particles on reveal steps. Disable on reduced motion or hidden tabs.
- **Depth:** Use one 3D object at a time. Layer phone casing, screen, and icon with up to 12 px of separation and a single ~4° tilt over ~350 ms. Settle at rest. Keep code and QR planes flat. Remove continuous footer waveform movement so progress stays quiet.
- **Sound:** Start muted. Add a keyboard/touch control labeled “Transition sound” with an aria-pressed state. If enabled, play only a locally synthesized low-volume 120–160 ms filtered-noise whoosh at chapter boundaries. Create/resume audio only from the user's toggle gesture. Keep load, reveal steps, QR holds, and Q&A silent. Mute immediately and cancel overlapping sound.

## Legibility, navigation, and performance

- For the 1600×900 design canvas, target 22–24 px projected code and at least 18 px instruction copy. Reformat long statements at meaningful boundaries.
- On portrait phones, switch to one column with scrollable slide content and a direct demo link near the top. The current fixed-canvas scaling makes small text unreadable at 390 px.
- Provide native Previous, Next, and Sound buttons with visible keyboard focus. Preserve arrows, Home/End, fullscreen, and swipe. Ignore shortcuts inside buttons, links, form controls, and editable content; keep code selectable.
- Keep inactive slides/unrevealed items inert and hidden from assistive technology. Announce one concise status such as “Slide 7 of 16, Connect nearby.” Do not move focus when changing slides.
- Treat QR images and art as decorative when an adjacent link offers the same destination.
- Honor reduced motion in CSS and JavaScript: render final geometry immediately; skip particles, depth and sound; clear transition delays; pause hidden-slide animation. Prefer opacity/transform on active artwork, not large-area blur or shadows.

## QA checklist

- Inspect all slides and intermediate builds at 1280×720, 1024×768, and 390×844, plus 200% zoom and a short landscape viewport. Check HUD, footer, captions, and safe-area insets.
- Check code on slides 3, 5, and 11 for overflow, stranded punctuation, and wrapping. Check slide 9 title, slide 13 connector endpoints, slide 15 command alignment, and slide 16 URL wrap.
- Check every QR's four-module quiet zone, all five chapter deep links, the full-gallery link, and visible-link fallback if QR rendering fails. Keep the hosted physical-device scan reminder in TODO.
- Exercise forward/back, Home/End, rapid alternating navigation, build reversal, clickable demo controls, and direct deep links. Ensure stale slide content never overlays the current slide.
- Verify keyboard-only navigation, screen-reader order and slide status, reduced motion, sound muted by default, and immediate mute while playing. QR and demo holds must not trigger recurring visual or audio cues.
