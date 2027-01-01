# State and next steps

## Method (mandatory, from the parent)
Measure, do not eyeball. Harness in `tools/`:
- `collect-body.js` — DOM walker: path, tag, class, id, rect + 50 computed properties.
- `measure.js <baseUrl> <w> <h> <outPrefix>` — guest-joins, enters the room, dumps JSON + screenshot.
- `diff-pixels.py <ref.png> <ours.png> <heat.png> [label]` — changed-pixel count, percentage, heat map.
- `differ.js <ref-roles.json> <ours.json>` — role mapping, differing property values, unmatched pairs.
- `fixture.json` + `seed-fixture.js <dataDir>` — the reference's own content (room, 15 members, 21 rows) so the pixel diff measures style, not content.

Rule: reseed the fixture before every capture and post nothing, or the numbers move for content reasons.

## Numbers at the end of this run (clean reseeded state)
- 1440x900 pixel diff: 32.99% (38.97% before the font stack change)
- 390x844 pixel diff: 64.95% (65.31% before the mobile panel fix)
- Visible elements: ours 555 vs ref 514 at 1440; ours 372 vs ref 373 at 390
- Differ: 10 mapped pairs, see /tmp/d3.json

## What is done this run
- Font stack is Tahoma, "Noto Sans Arabic", Arial, sans-serif (was Vazirmatn).
- Mobile panel is display:none until opened (was 186 off-canvas elements in the tree).
- Promo bar: 34px tall, radius 17, pink glow, centred (computed values verified).
- Avatar image upload: WS `avatar_set`, files in `DATA_DIR/avatars/`, served at `/avatars/<file>`, 200KB cap, magic-byte check, client canvas crop to 128px, letter fallback, CSP img-src now allows blob:.
- Join/system lines persist (`messages.kind`), history renders them as system rows.

## Suites
protocol 40/40, browser 35/35 (green at the end of this run; the browser suite's four stale assertions were updated to the new design: avatar 21px, avatar left-anchored, flat text by transparent background, mobile panel display:none).

## Open finding
The reference's promo element is a flex wrapper that owns the chrome itself (height 34, radius 17, pink glow, justify center, gap 6, padding 1px 6px). Ours is a bare span with the chrome on the outer bar. Same pixels, wrong owning element, which is why that band stayed red. Restructure the promo to match their nesting before chasing more numbers in that band.

## State at the end of the last run
- 1440 pixel diff 32.82% (was 38.97% before the font change). 390 pixel diff 64.95%.
- Rect match 0/10 on the ten mapped pairs; mapping NOT widened yet.
- Rows: leading tile rule implemented (system rows = tan square + orange speaker glyph; message rows without a photo = pale pink square + our green mark; uploaded photos show). Row text 15px/600, line-height 20.
- Room chip left-anchored, panel tabs in reference order (count left, rooms right), active tab dark navy rgb(28,47,77) sampled off the reference.
- Suites: protocol 40/40, browser 35/35.
- Cloud browser lease released and reported.

## Report discipline (parent, this run)
Report only when: the widened mapping is done with a real rect-match fraction; a whole verified batch is in with before/after crops taken at each element's own rect; or a decision is blocked on the parent. Otherwise keep working and keep this file current.

## Harness rule (learned the hard way)
Never crop or sample by fixed coordinates. Every crop and every colour sample is derived from each side's own element rect (`tools/pair-crop.py` does this: pass the reference skeleton + our measurement JSON, it crops both at their own rect and prints both rects).

## Fixed this pass (verified with pair-crop at own rects)
- Message rows: reference x=16 width 1154; ours was x=8 width 1188 -> now x=16 width 1172. Right edge still 18px wider than theirs; the list's right padding needs +18px without moving the panel.

## Ground truth (exists now)
- `docs/measure/` + `/tmp/ref-full-1440.json` and `/tmp/ref-full-390.json`: the full reference property dump (520 and 379 visible elements, 50 computed properties each), chunked execute-js, merged. Copies live in the workspace at those same paths.
- `tools/wide-diff.js` pairs every reference element with our same-tag element by global-greedy rect distance and reports rect match, property match, unmatched both ways and the biggest remaining rect deltas.
- Fresh reference screenshots: `docs/ref-1440.png`, `docs/ref-390.png`.

## Current numbers (fixture-seeded, nothing posted)
1440: rect 9/520, property 7868/11050, matched pairs 221, ref unmatched 299, ours unmatched 353.
390: rect 3/379, property 6262/8900, matched pairs 178.
Top rect deltas: app root (ours starts at y=47), main (ours 8..1196 vs theirs 0..1440), list z1yq (ours 8,120 1188x599 vs theirs 16,137 1164x615), panel z2gq (ours 1196,47 236x845 vs theirs 1187,54 238x833).
Top property diffs across matched pairs: border colours 215, color 208, width 178, text-align 159, height 157.

## Restructure attempt (this run)
- Added `<div id="app">` as a single root around the topbar and the views; `#app` is position:fixed inset:0 flex column. Rect match 9/520 -> 10/520.
- Tried making `.chat-col` span the full width with the panel absolutely positioned inside it: rect match fell to 3/520 and the panel landed at x=1457, off the page. Reverted.
- Tried structural pairing (same tag, depth, ordinal) instead of geometric: only 54 pairs match, because our DOM depth differs from theirs everywhere. Kept as `--structural`, default stays geometric (222 pairs).

## Twin method (phase 1, in progress)
- `tools/twin.js` builds a nested twin from the dump; it does not work: per-element computed values re-applied in a different tree lose their layout, 409 of 431 elements fall off the viewport.
- `tools/twin-flat.js` builds a flat paint twin (every element absolutely positioned at its measured rect). Current: 29.04% changed pixels at 1440 against a screenshot captured at dump time.
- Floor on that number: their icon font (proprietary, cannot be taken), their images, doubled text where their DOM nests the same string twice.
- Dump with text + pseudo elements: `/tmp/ref-twin-1440.json` (431 elements, room state).
- Rule: every twin diff uses a screenshot captured at dump time. Comparing across moments is meaningless (77.6% vs 29.0% on the same twin).

## Container lock loop (current method)
`test/containers.test.js` asserts each container's geometry at both viewports against the reference numbers; a container counts as locked when it passes.
Locked (7 of 15, 32 assertions green at both viewports): root (0,0 viewport), topbar (h47 full width both), strip (1440 x15 y54 h28 / 390 x8 y52 h32), promo (1440 x16 y83 h54 / 390 x9 y85 h54), list (1440 x16 y137 w1164 / 390 x9 y139 w372), row (1440 x16 w1154 h28 / 390 x9 w372 h28), welcome (w217 both).
Next: row tile, panel, panel header, panel tabs, panel search, member row, composer, footer.
Reference numbers still to measure: welcome, list (1440 16,137 1164x615), row (28 tall, 1154 wide), tile (20x20), panel (1440 1187,54 238x833), panel header, tabs, search, member row, composer, footer.
Framework7 Icons 5.0.5 in public/vendor/f7/ (MIT, LICENSE copied), topbar uses the reference glyph names.

## Count rule (settled)
The number on screen equals the number of rows in the member list. The fixture now seeds 14 demo members so the viewing guest is the 15th and the count reads 15, matching the reference exactly. Verified: count 15, rows 15.

## Open items on the locked containers
- Topbar glyph weight: ours render outline weight of the fill names; read the icon element's own ligature off the reference page before changing (their AX tree names the third icon camera_fill while the pixels show a pin - do not guess).
- Chip glyph: theirs is a blue speech bubble, ours a pale dot.
- Member count rule: their pill reads 15, ours 16 (15 demo members + the viewing guest). Read how their count is computed before matching the number.
- Done: bell dot only for moderation notices; mobile count pill exists now.

## Next batch (in order)
1. Widen the mapping: store the full reference property dump at 1440 and 390 (chunked execute-js, ~100 elements per call) into docs/measure/ref-<w>.json, then report rect match as N of the full visible set.
2. Prove or disprove the brand-mark tile with `pair-crop.py` at the element's own rect.
3. Re-measure tab fill (target rgb(155,173,193)) and pill fill (target rgb(216,226,235)) at each element's own rect.
4. Compare speaker glyph weight the same way.
5. Side-by-sides at both viewports for the parent.

## Next
1. Re-measure the reference at both viewports with the FULL property dump (chunk the execute-js result, 100 elements per call) and store it in `docs/measure/ref-<w>.json`.
2. Widen the mapping to all 514 reference elements; unmatched in both directions is the completeness measure.
3. Fix in heat order: promo bar region, panel tabs, member list, composer strip.
4. Build items, not style: session/day separators (60px in the reference), rank badges (our own artwork), the two-edition split, both suites.

## Icon names read off the reference DOM (do not guess these again)
Topbar, left to right, exactly as their elements carry them:
1. envelope_fill
2. bell_fill
3. camera_fill
4. doc_text_fill (this one is 19px; the others sit in 32x28 boxes with the glyph sized by their parent)
5. gift_fill
6. gear_alt_fill
Colour on all six: rgb(64,137,208). Note: the third icon is camera_fill in their DOM even though it reads like a pin at small size; the DOM wins.

Strip and panel:
- room chip icon: bubble_left_fill (17x17 at 25,60)
- strip: videocam_fill, person_badge_plus_fill, dot_radiowaves_left_right (the live dot), person_2_fill (the member count), gear_alt, money_dollar_circle_fill
- message rows: speaker_3_fill (20x20)
