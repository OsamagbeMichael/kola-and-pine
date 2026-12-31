# Kola & Pine Imports (demo)

A shipment of food comes with four papers: the order, the invoice, the packing list and the bill of lading. This reads them, lines up the products even when the names differ, and marks every number that disagrees. Then it drafts an email to the supplier, and the owner approves it. **The company, suppliers and papers are invented, and nothing is really sent.**

AI points at each number and matches the names. Code reads the numbers and does all the arithmetic. A person decides.

Next.js 16, TypeScript, Tailwind 4, Postgres 17. The AI is swappable: an open model on Groq, or Claude.

## Run it
| Command | What it does |
|---|---|
| `docker compose up -d` | Starts this project's own database on port 5447. Safe to repeat. |
| `cp -n .env.example .env` | Makes your settings file. `-n` means it never overwrites one you have. |
| `npm install` | Downloads the packages into `node_modules`. |
| `npm run dev` | Opens the site on http://localhost:3095. Ctrl+C stops it. |
| `npm test` | 31 checks on numbers, names, comparisons and emails. No AI is called. |
| `npm run test:mine` | Checks `gapPercent`, the practice function. |
| `npm run score` | Scores the recorded readings against what each paper was written to say. No AI is called. |
| `npm run record` | Asks the AI every question the demo needs that has no recorded answer. Run it after changing a prompt or a paper. Add `-- --held` for the scoring papers. |
| `npm run papers` | Draws the papers again and reads them with Apple Vision. macOS only. |
| `node tools/walk.mjs` | Clicks through the running site in a real browser, at desktop and phone size. |

The site works with no AI key. The five shipments use recorded answers. On lines a visitor types, code joins equal names and the visitor decides the rest.

## Measured on 2026-12-30
The model used is named under `by` in `src/data/score.json`. An AI also wrote the papers and the planted mistakes, so real ones will be harder.

| Set | Papers | Planted mistakes found | False alarms | Different names, same food |
|---|---|---|---|---|
| Used while writing the prompts | 27 | 12 of 12 | 0 | 67 matched, 6 asked, 0 wrong |
| First unseen set, **after** two code fixes it led to | 28 | 7 of 7 | 0 (2 before the fixes) | 30 matched, 8 asked, 0 wrong |
| Second unseen set, nothing changed afterwards | 16 | 7 of 7 | 0 | 19 matched, 3 asked, 0 wrong |

Changing 783 numbers one at a time: 771 were noticed. The other 12 were on lines already marked unreadable, or missing from another paper.
