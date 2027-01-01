# Safe to Print

**Five stories say 40%. Can you print it?** An entry for HackOrbit, Problem 3: *Five sources, one claim*.

An editor pastes a headline. Safe to Print says whether the original records support it, why, and what the strongest line is that could be printed right now.

## What it does with the case in the brief

| Time | What arrives | "Cut water use by 40% across its factories" | Strongest line you can print |
|---|---|---|---|
| 08:50 | Five stories, East's records | Not proven | East mill used 40% less water per metre of cloth, but 20% more water in total |
| 08:56 | West's water log | Wrong | Riverloom used 20% less water in total across both mills |
| 08:59 | West corrects 10,000 to 13,000 litres | Wrong | Riverloom used 5% less water in total across both mills |
| After | A university confirms East's metres of cloth | Still wrong | No change: the team checked cloth, not water |

The five stories trace back to one pilot at the East mill. They add no measurements.

## How it works

1. **AI reads language.** It turns a headline into a question (what, where, which way, how much), finds where each story got its number, and suggests wordings.
2. **Code does the sums and gives every verdict** (`public/core/engine.js`). The AI is never asked whether a headline is true.
3. **Code checks the AI** (`public/core/guard.js`). A number that is not in the headline, a quote that is not in the source, or a place that does not exist is refused. Headlines the AI writes are read again by separate word rules and shown only if the records back them.

The idea underneath: a percentage is an answer, and it is worthless without its question. Water per metre, total water at one mill and total water at both mills are three questions.

Other choices:
- **Missing is not zero.** With gaps, a claim is "not proven", unless the known readings already settle it.
- **Corrections win because they replace a reading**, not because they are newer or more cited.
- **True can still mislead.** If a related figure for the same place points the other way, a fair headline must give both.

## Run it

Node.js 20 or newer. No packages to install.

```
npm start          # http://localhost:3000
npm test
npm run bench      # compares ways of checking, no AI
npm run eval       # compares AI and word rules at reading headlines, needs a key
```

Set `GEMINI_API_KEY`, `OPENAI_API_KEY` or `MISTRAL_API_KEY` for live AI. Without one, simple word rules take over and the label at the top says so.

## What was measured

- **Checking**, 20,000 random cases with gaps, copies and corrections, against a separate brute-force judge (`bench/compare.js`): checking the records gave the right verdict 100% of the time, trusting the most-cited file 92.7%, counting agreeing stories 27.5%. Counting approved a headline it should not have in 66.4% of cases, trusting the most-cited file in 6.1%, checking the records in none. The cases are invented, so this shows how the methods differ, not how often real papers are wrong.
- **Reading, word rules only**: 23 of 24 headlines they were tuned on, and 10 of 16 new ones. One more fix after that brought the new set to 12. This is why live AI matters. Live AI has not been measured yet.

## Limits

- Two periods, up to five places, amounts only. It cannot check causes, and says so.
- It trusts what you mark as an original record. It cannot tell if a meter log is dishonest.
- If the headline is misread, the verdict answers the wrong question. That is why the reading is always shown and can be changed.
- All companies, papers and records here are fictional.

Font: Montserrat, under the licence in `public/montserrat-license.txt`.
