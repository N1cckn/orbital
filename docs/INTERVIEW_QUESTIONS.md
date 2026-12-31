# The ten hardest questions an interviewer could ask

For each one: what the site can back up (facts you can point to), and the part only you can answer. Nothing here is an opinion written for you.

## 1. "Did you build this, or did an AI?"

**Facts.** The About page says it was built with AI coding tools. The code is public.

**Your part.** Say plainly what you did: you set the rules (every number sourced or not shown, no simulated data, which five companies, what order a page follows), you checked the numbers against the filings, and you can explain every formula. Then offer to walk through one number end to end (see the demo script). Do not claim to have hand-written the code.

## 2. "Why value everything on a multiple of sales? Nobody values Lockheed that way."

**Facts.** Four of the five companies lose money, so earnings-based measures do not exist for them (the site shows price to earnings only for Lockheed). A sales multiple is the one measure that works for all five. The cost is stated on the About page and on Lockheed's own page: the model ignores profit, dividends and buybacks, so it undervalues Lockheed. With the starting cases, even the bull case ($562) is below Lockheed's price ($634).

**Your part.** How would you value Lockheed properly? (Earnings or free cash flow multiple, dividend yield, a discounted cash flow.) Be ready to say which you would use and why.

## 3. "Where do your bear, base and bull numbers come from?"

**Facts.** Right now they come from one fixed rule, the same for every company, written out on the About page: growth is the recent rate (bull), half of it (base) or a quarter (bear), each capped; the year-five multiple runs from Lockheed's own EV to sales (bear) up to the company's current multiple capped at five times Lockheed's (bull); the discount rate is 10%.

**Your part.** These are placeholders, and the site says so. An interviewer will push on this. Replace them with your own assumptions in `data/cases.json` and be ready to defend each number.

## 4. "Why a 10% discount rate for every company?"

**Facts.** It is a single round number applied to all five so the cases are comparable. It is not a calculated cost of capital. The slider runs from 6% to 15% so anyone can see how much the answer moves.

**Your part.** Should a company that is still building its network (AST) have the same rate as Lockheed? What would you use for each, and how would you estimate it (for example with CAPM)?

## 5. "Your Rocket Lab numbers are wrong. They bought Iridium."

**Facts.** Correct, and the page says so at the top. The deal closed on December 17, 2026 ($27.00 in cash plus 0.4 Rocket Lab shares per Iridium share, per the 8-K). The latest quarterly report covers the period to September 30, 2026, before the deal. So the cash, debt, share count and revenue on the page do not include Iridium. The site shows only what has been filed; it does not estimate the combined company.

There is a second, smaller issue, also stated on the page. The share count is the 632.0 million common shares on the report's cover. That leaves out 7.5 million shares pledged under forward sale contracts and 41.0 million preferred shares that the report treats as common stock for earnings per share. So the $33.8 billion market value is on the low side. Every figure affected is marked "Before the Iridium deal" wherever it appears.

**Your part.** What do you expect to change when the annual report comes out? (Less cash, more debt, more shares, more revenue.) Which way does that move EV to sales?

## 6. "SpaceX is growing 97%? Really?"

**Facts.** Three caveats, all shown on the page. First, that figure compares the first nine months of 2026 with the first nine months of 2025, not twelve months with twelve months, because SpaceX has not filed enough reports yet. Second, the reported figures include xAI, which merged with SpaceX on February 2, 2026, and Cursor from August 2026, so some of the growth comes from acquisitions. Third, the 2023 to 2025 full-year figures were typed in by hand from the IPO prospectus and are marked that way.

**Your part.** How much of the growth do you think is the space business? (The prospectus and 10-Q break out segments; read them before you answer.)

## 7. "How do I know your numbers are right?"

**Facts.** Before the handover, every stored figure was checked against the financial statements in the filings by a separate review. It found one wrong number (AST SpaceMobile's 2024 revenue was stored as a rounded $4.4 million when the income statement says $4.418 million), which was fixed along with its cause, and a test was added so it cannot come back. Four kinds of automated test run on every change and before every data update. One recalculates every ratio from the raw stored inputs with separate code and compares it with what the page shows. One fails if any figure lacks a form type, period, filing date or link. One fails if a listed upcoming event is in the past. One fails if a random number generator appears anywhere in the code. Every figure links to its filing, and `docs/FIGURES.md` lists all of them.

**Your part.** Pick three figures, open the filings and check them yourself before the interview, so you can say you did.

## 8. "Why is the share price typed in by hand? Why not live prices?"

**Facts.** No free price service clearly permits showing its data on a public site and storing it in a public repository. Rather than break a licence, the site stores one dated closing price per company, labels it "entered by hand", and shows no price chart or one-year return. The code for a daily feed is written and switched off until a provider gives written permission. Details are in `docs/PRICE_FEED.md`.

**Your part.** Whether you have emailed for permission yet, and what they said.

## 9. "What is 'last 12 months' and why not just use the annual report?"

**Facts.** Last full fiscal year, plus this year so far, minus the same stretch last year. It uses the newest data and puts every company on a full year. It matters here because Planet's financial year ends on January 31 and the others end on December 31. Even so, Planet's 12 months end one month later than the rest, and the Compare page says so.

**Your part.** Be able to do the Rocket Lab revenue sum on paper (it is in the demo script).

## 10. "So is Rocket Lab worth its price?"

**Facts.** The site gives you the inputs: about 33 times sales, 59% growth, an operating loss of about 28 cents per dollar of revenue, and a price that, at the base case multiple, needs about 63% revenue growth a year for five years.

**Your part.** This is your opinion and it has to be yours. The site has no "My take" section yet for exactly this reason. For Rocket Lab, Lockheed Martin and SpaceX, decide: what does the market believe, what do you think and why, which numbers support you, and what would prove you wrong.
