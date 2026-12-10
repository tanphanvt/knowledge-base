---
sidebar_position: 3
sidebar_label: Motion rules
---

# Motion without changing interaction

## When to use this

Use this convention when you add motion to a page or shared interface component. It helps reviewers confirm that motion adds feedback without changing the interface or delaying a user action.

## Before you start

Treat the non-animated interface as the reference. Motion may change how the interface appears while it runs, but it must not change the final layout, reachable content, or interaction. Do not add a new interaction, such as parallax or a new hover response, as part of an animation change.

## Steps

1. Identify the original rendered state and the final frame of the proposed animation. Keep the content, element positions, and available actions equivalent at those points.
2. Animate visual properties that do not change layout: `transform`, `opacity`, and `clip-path`. Remove a temporary `clip-path` at the final frame. Keep the final scale at `1`.
3. Do not animate layout properties such as `width`, `padding`, or `left`. They can move content or change its size. A translated table row can also extend the scroll area and make the vertical scrollbar flash. Prefer an opacity-only entrance for table rows.
4. Preserve content structure. Wrap text by line, not by word. Any added wrapper must remain neutral in its layout context. Do not split a heading into word-level inline blocks.
5. Keep interaction available during motion. A user must not need to wait for an animation before using the page. For a closing dialog, return focus when the fade starts and prevent the exiting dialog and background from receiving interaction.
6. Respect the user's reduced-motion preference. Remove transform motion, but do not assume that every visual change must disappear. Opacity and `clip-path` can still run. Use a fade for animated line reveals, and show a count-up value immediately at its final value.

## Verify

Compare rendered output at the final frame, after the animation completes, with output from the original interface. Do not use a mid-animation frame as proof of a layout change. Check that the same content remains reachable, the same actions remain available, and positions and dimensions match. A pixel comparison can help; also compare the original render against itself to identify text-rendering noise. Check reduced-motion behavior separately. Confirm that a dialog remains usable without waiting for its fade to finish.

## Notes and gotchas

The rejected approach was to add closing motion with `AnimatePresence` at every place that opens a dialog or dropdown. That approach would change many call sites and duplicate focus and inert-state handling, which makes omissions likely. View Transitions were also rejected because they capture the whole page and block interaction while running.

The first motion demo exposed two real layout defects. Mouse-driven parallax forced the background image to stay zoomed, so it could not reach its original framing. The fix is to omit parallax. Splitting a heading into word-level inline blocks shifted italic text by about one pixel in Chrome. The fix is to wrap text by line instead.

A later table-row entrance moved rows downward. This lengthened the table scroll area, which made the Windows scrollbar flash as the table resized. The fix is to fade rows without translating them. A transform on the main page container can also change the containing block for fixed-position content. Use opacity-only page transitions.

Reduced motion does not mean “no animation.” Opacity can preserve a clear transition without movement, and an immediate final count preserves the information without counting through intermediate values.

## Source

Rewritten and translated from the `sti` decision record `docs/adr/0024-hieu-ung-chuyen-dong-motion.md`. The design document provided supporting context for safe and layout-changing properties. This page omits component names, implementation paths, design-specific timings, color values, and dated status.
