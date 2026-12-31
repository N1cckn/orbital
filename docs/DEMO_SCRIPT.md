# Two-minute demo script

Numbers below are the ones on the site as of the data dated December 31, 2026. Read the current number off the screen when you demo, because the data updates.

Words in **bold** are what you click. Everything in quotes is a suggestion: put it in your own words.

## 0:00 to 0:20 — What it is (Globe page)

"This is ORBITAL. It takes five space and defense companies and asks one question about each: is it worth its price? The rule I built it on is that every number comes from an SEC filing, with a link and a date, or it isn't shown."

Point at the globe.

"These dots are real satellites tied to each company, placed from published orbit data. It says on the page that this is calculated, not a live feed."

## 0:20 to 0:40 — Pick a company

**Click "Rocket Lab" in the list.**

"One sentence, three numbers. Market value about $33.8 billion, revenue $882 million over the last twelve months, growing 59%."

**Click "See the full analysis".**

## 0:40 to 1:20 — The company page

"Every company page is in the same order. First the question. Then a warning I had to add: Rocket Lab closed its Iridium acquisition on December 17, and the latest filing is from before that, so I say so right here."

Point at the three numbers.

"It trades at about 33 times sales, and the page flags that this is from before the Iridium deal. It's growing 59%. And it loses about 28 cents on every dollar of revenue."

Scroll to the model. **Click "Bear case", then "Bull case", then back to "Base case".**

"This is a simple model: grow revenue for five years, value it at a multiple of sales, bring it back to today. The line I find most useful is this one: 'what today's price assumes'. With the base case selected, the price needs revenue to grow about 63% a year for five years."

**Drag the growth slider.**

"I can test my own assumptions and it tells me in plain English how it got the answer."

## 1:20 to 1:40 — Proof

Scroll to the bottom. **Open "Full financials".**

"Every figure shows how it's calculated and links to the filing it came from. Ratios aren't typed in. The site stores the raw inputs and calculates the rest, and I have automated tests that fail if a ratio doesn't match its inputs or a figure is missing its source."

## 1:40 to 2:00 — Compare, and the limits

**Click "Compare"** (Rocket Lab against Lockheed Martin).

"Comparing these two is partly misleading, and the page says why: Lockheed has about 90 times the revenue, and one is profitable and the other isn't."

"The limits are on the About page. The model values sales, not profit, and it ignores dividends and buybacks, so it undervalues Lockheed. I built it with AI coding tools, and I can walk you through any number on it."

## If they ask "show me one number end to end"

Use Rocket Lab's revenue for the last 12 months, $882 million:

- Full year 2025: $601.8 million (10-K)
- Plus the first nine months of 2026: $702.2 million (10-Q)
- Minus the first nine months of 2025: $422.1 million (same 10-Q)
- 601.8 + 702.2 − 422.1 = 881.9

Open "Full financials", then "The reported numbers behind them", and click the links.
