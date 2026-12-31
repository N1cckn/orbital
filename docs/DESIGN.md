# Design notes

## The two directions

Both were built as working pages, not drawings. Screenshots of each are in `docs/design/`.

| | Direction A: "Instrument" (chosen) | Direction B: "Blueprint" |
|---|---|---|
| Globe | ![A globe](design/a-globe.jpg) | ![B globe](design/b-globe.jpg) |
| Company page | ![A company](design/a-company.jpg) | ![B company](design/b-company.jpg) |
| Typeface | IBM Plex Sans (stored in the repo, no outside font service) | The device's own system font |
| Color | Black ink on white. Color appears only on company markers and bars | Navy ink with a cobalt blue accent on numbers, buttons and the active tab |
| Sky | Black, with the real stars | Deep navy |
| Shapes | Square corners, thin rules between sections | Square corners, heavy rules between sections |

## Why Direction A

1. **Color means one thing.** In A, the only colors on the site are the five company colors, so a colored mark always answers "which company?". In B, the cobalt accent on the big numbers is decoration, and it sits next to SpaceX's blue marker, which is confusing.
2. **The satellites show up better.** The five company colors were checked against a near-black background. On B's navy sky the blue and olive dots lose contrast.
3. **It looks less like a template.** A system font with a blue accent is the most common look on the web. Plex with plain ink is quieter and more like a research note.

This was a judgment call made while you were away, as you asked. Switching takes one change:

- To preview B on any page, add `?direction=b` to the address, for example `index.html?direction=b#/company/RKLB`.
- To make B the default, change `<html lang="en">` to `<html lang="en" data-direction="b">` in `index.html`.
- All of B's rules are in one block at the bottom of `css/site.css`.

## What was avoided

- No beige, serif headlines, rust accent, small capital labels above headings, or rows of rounded cards.
- No purple gradients, neon glow, glass panels or emoji icons.
- Sections are separated by a thin rule and white space, not boxes.

## Company colors

Five colors have to stay distinguishable for the roughly 1 in 12 men who are color-blind, on both a dark sky and a white page. They were chosen with a script that measures how far apart every pair of colors looks under normal vision and under the common kinds of color-blindness, and all ten pairs pass on both backgrounds.

| Company | Shape | Dark sky | White page |
|---|---|---|---|
| SpaceX | circle | `#338ced` | `#2a78d6` |
| Rocket Lab | diamond | `#d28e05` | `#c98500` |
| Lockheed Martin | square | `#667815` | `#5c6e10` |
| AST SpaceMobile | triangle | `#b5347d` | `#b5347d` |
| Planet Labs | plus | `#3bb693` | `#22a583` |

Results of the check (higher is better; the pass marks are 8 for color-blind separation and 15 for normal vision):

- Dark sky (checked against pure black): worst pair 11.5 for color-blind viewers, 19.0 for normal vision. All five pass 3:1 contrast against the sky.
- White page: worst pair 10.2 for color-blind viewers, 17.1 for normal vision. All five pass 3:1 contrast against white.

Each company also has its own shape, and its name is always written next to its mark, so nothing depends on color alone.

There is no red or green for "down" or "up" anywhere. Falls and rises are written in words ("58.7% below today's price") and with a minus or plus sign.

## Accessibility checks that were run in a real browser

Run with Chromium at 1440 x 900 (laptop) and 390 x 844 (phone):

- Links, refresh, back and forward all land on the right page.
- Every control can be reached and used from the keyboard: the company list, the panel (Escape closes it and returns focus), the valuation sliders, the finance-term explanations and the chart bars.
- With "reduce motion" switched on in the operating system, the globe starts paused and nothing moves. A Pause/Play button is always available.
- If the globe cannot run, a still picture is shown and the company list still works.
- If a data file fails to load, the affected figure says "Not available". No number is filled in.
- The globe ran at about 60 frames a second in a test browser with no graphics card.

## The globe

The first version of the rebuilt globe was a flat blue-and-grey drawing with a different shape for each company's satellites. It read as a diagram, not as Earth. The current one is built from real pictures and real positions:

| What you see | Where it comes from |
|---|---|
| The sunlit side of Earth | NASA's Blue Marble photograph for the current month (snow cover changes with the season) |
| The night side and city lights | NASA's Black Marble photograph |
| The line between day and night | Calculated from the Sun's actual position at the moment shown (`js/astro.js`, checked by tests against known solstice, equinox and sundial values) |
| The thin blue edge | The atmosphere, drawn brighter on the sunlit side and warm where day meets night |
| The stars | The Yale Bright Star Catalogue: about 9,000 real stars at their true positions, brightness and color. Turning the globe turns the sky with it |
| Each point of light | One real satellite, with a short trail showing where it has just been |

Choices made:

- **The sky is black**, not navy, because space is.
- **Satellites are round points of light** in the company's color, with a thin dark edge so they stay visible over bright ice and desert. The shapes (diamond, square and so on) are gone from the globe. They are still used on the light pages next to bars and table rows.
- **The opening view always has the Sun off to the left**, so most of the face is in daylight and the right-hand edge is in night. As Earth turns, places roll into evening and their lights come on. Which continent you see first depends on the time of day you open the page.
- **No clouds.** NASA's picture is a cloud-free composite. Adding a cloud layer would look good but would not be today's weather, so it is left out.
- **No glow for its own sake.** The only glows are the atmosphere and a small halo on each satellite.

If the browser cannot draw the photographs, the globe falls back to a plain drawn map with the same satellites. If it cannot run at all, a still picture is shown.

## Light and dark pages

The globe page is always a night sky. Every other page comes in a light and a dark version, switched with the "Dark mode" / "Light mode" button at the top right.

- A visitor who has never pressed the button gets whichever their device is set to. Once they press it, the choice is remembered on that device.
- The button is not shown on the globe page, because that page does not change.
- The dark version is a neutral near-black (`#0b0c0f`), not navy, to sit with the globe's black sky. It uses the same dark steps of the five company colors as the globe, checked again against this background (worst pair 11.5 for color-blind viewers, 19.0 for normal vision, all five above 3:1 contrast).
- Both versions pass the automated accessibility scan on every page at laptop and phone widths.


- Every dot is a real, tracked satellite. Its position is calculated from its published orbit (CelesTrak) with SGP4, the standard orbit model.
- It is **not** a live feed. The date of the orbit data is shown under the company list.
- Time runs 60 times faster than real life so the motion is visible. This is stated on the page.
- Heights are compressed. GPS satellites really fly about 20,000 km up, which would not fit on screen. This is stated on the page.
- Starlink is a sample of 300 of more than 11,000 satellites, labelled as such.
- Lockheed Martin is shown through the ten GPS III satellites it built. The page says they are owned and operated by the US Space Force, not by Lockheed.
- Rocket Lab is shown through the Iridium network it bought in December 2026.
