# Reference extraction manifest

Source page: https://chat.codely360.com/ (room "الغرفة العامة"), read live in a cloud browser, joined as a guest, nothing open on the page.

## Stylesheets the page loads

| sheet | origin URL | bytes | read how |
|---|---|---|---|
| main bundle | https://chat.codely360.com/assets/codely-B8IZJmIq.css | 459,151 | same-origin, rules walked in the page |
| header sheet | https://chat.codely360.com/codely-header.css | 3,184 | same-origin, rules walked in the page |
| web fonts | https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&family=Vazirmatn:wght@400;500;600;700;800;900&display=swap | 15,488 | cross-origin, fetched from inside the page context |

Total: 477,823 bytes of stylesheet across 3 sheets, of which the main bundle is 96%.

## What was taken out of them

- 318 rules matched the classes the chat page's own elements use, covering 20 roles.
- From those, 490 winning declarations: the value that actually applies after specificity and sheet order, each with the selector that won it and a count of the other rules that set the same property.
- Result: `docs/reference/values-table.md`, 34 KB, 20 role sections.

## What was deliberately not kept

- No copy of either stylesheet, in whole or in part, and no rule text.
- No copy of the page's HTML. The structure was read as a spec (tag, nesting, order of parts) and is described in the table's role sections rather than stored.
- No font files. The two families the page loads are Tajawal and Vazirmatn, both open-licence families published on Google Fonts; if we want the same faces we load them ourselves from Google Fonts, not from their server.

Reason, and it is worth recording: the main stylesheet opens with a copyright notice naming CodelyChat as the owner of a proprietary engine and forbidding copying, modification, redistribution, or removal of that notice without written permission. Reading values from a page to reproduce a design is one thing; shipping their file is another. The user's instruction says the same thing, so both point the same way.

## Gaps the sheets do not fill

1. Gradient stops that are painted by a background image rather than a gradient function: none found so far, but the promo bar needs a check per viewport because its background is set in more than one rule.
2. Icon glyphs: the page uses an icon font by glyph name. Names are recorded (see `docs/NEXT-STEPS.md`); the font itself is not copied, we use the open package.
3. Colours that come from the page's own theme variables at runtime, if any are set by script rather than by a rule. The winning values in the table are the resolved ones at 1440; the 390 values are a separate pass.

## Status

Values table and manifest exist. No restyling has been applied from them yet.
