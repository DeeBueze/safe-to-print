# Safe to Print

**Is it true, or just repeated?** An entry for HackOrbit, Problem 3: *Five sources, one claim*.

Paste a headline. Safe to Print follows it back to where it started, shows what the original really says, and gives you a sentence you can safely share, with the proof attached.

- **Check a claim** (`/`) works on real news. Paste a claim or a link, add pages if you have them, and get a result you can share as a link or a picture.
- **Newsroom demo** (`/practice.html`) plays the case in the brief, with its late update and its correction.

## How a real claim is checked

1. **The server reads the pages** (`server/read.js`), and looks for more, and for anyone who already checked the claim, if fewer than four are given (`server/find.js`).
2. **AI points at words**, in three short jobs. One finds who each page credits. If nobody here is that source, the server looks for its own page. One finds the exact quote that backs each part of the claim, goes against it, or backs only something narrower. One reads each quote again without seeing the first answer, and a quote they disagree on counts for less or not at all. None of them is asked for a verdict.
3. **Code checks and decides** (`public/core/real.js`). A quote that is not on the page is thrown out. Code compares the numbers and works out percentages from before and after figures. Then it gives the verdict.

Rules that matter:
- **Ten copies are one source.** Pages that lead to the same place count once.
- **A figure needs its original.** If every page is a retelling, we say the source was not found, and name what nobody has shown. That does not mean it is false.
- **An event needs people who would know.** A death or an election is confirmed when at least three separate sites report it, one of them quotes family, a spokesperson or an official, or is a reference work (two are enough if one is a reference work), and nobody credible denies it. A rumour that only cites a viral post stays unconfirmed, and one that people have checked and denied "looks false".
- **A withdrawn source stops counting**, however many people still cite it.
- **We never say "true".** We say what the given sources support. Pasted text is always marked, because it could be made up.
- **People can disagree.** Anyone can change what a source is. The verdict updates, and the result says a reader changed it.

Shared links hold the whole result and a signature, so nothing is stored and an edited link will not open. The reader of links only visits public addresses, checks every redirect, and limits size and time. Checks and searches have hourly and daily limits.

The two saved examples are real claims with real pages. We picked the quotes by hand, and they go through the same code as live ones.

## The newsroom demo: what it does with the case in the brief

| Time | What arrives | "Cut water use by 40% across its factories" | Strongest line you can print |
|---|---|---|---|
| 08:50 | Five stories, East's records | Not proven | East mill used 40% less water per metre of cloth, but 20% more water in total |
| 08:56 | West's water log | Wrong | Riverloom used 20% less water in total across both mills |
| 08:59 | West corrects 10,000 to 13,000 litres | Wrong | Riverloom used 5% less water in total across both mills |
| After | A university confirms East's metres of cloth | Still wrong | No change: the team checked cloth, not water |

The five stories trace back to one pilot at the East mill. They add no measurements.

## How the demo works

1. **AI reads language.** It turns a headline into a question (what, where, which way, how much), finds where each story got its number, and suggests wordings.
2. **Code does the sums and gives every verdict** (`public/core/engine.js`). The AI is never asked whether a headline is true.
3. **Code checks the AI** (`public/core/guard.js`). A number that is not in the headline, a quote that is not in the source, or a place that does not exist is refused. Headlines the AI writes are read again by separate word rules and shown only if the records back them.
4. **The question bar** (`public/core/desk.js`) takes any question about the reports. AI only works out what is being asked, or points at exact lines. Code works out amounts and sources from the records, so the answer changes as the clock moves, and it says so when the reports do not answer.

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

Set `GEMINI_API_KEY`, `OPENAI_API_KEY` or `MISTRAL_API_KEY` for live AI. Without one, the demo uses simple word rules and says so, and new real claims cannot be checked. `FIRECRAWL_API_KEY` and `TAVILY_API_KEY` are optional and search the whole web. If one is out of credit, the other takes over. Without either, the server finds the Wikipedia article, follows its references, and looks at recent news through GDELT.

On Render: New, Web Service, choose this repository, and it reads `render.yaml`. Add one AI key under Environment. After each later upload, press Manual Deploy.

## What was measured

- **Checking**, 20,000 random cases with gaps, copies and corrections, against a separate brute-force judge (`bench/compare.js`): checking the records gave the right verdict 100% of the time, trusting the most-cited file 92.7%, counting agreeing stories 27.5%. Counting approved a headline it should not have in 66.4% of cases, trusting the most-cited file in 6.1%, checking the records in none. The cases are invented, so this shows how the methods differ, not how often real papers are wrong.
- **Reading, word rules only** (`bench/headlines.js`): 22 of 24 headlines they were tuned on and 11 of 16 others. This is why live AI matters. Live AI has not been measured yet.
- **Real claims**: the rules have tests (`test/real.test.js`, `test/web.test.js`), but how often live AI finds the right words on real pages has not been measured.
- **Trick headlines** (`bench/awkward.js`): we wrote 89 headlines meant to fool the word rules, such as "each mill used less water" or "experts confirm". 40 first got a verdict we did not accept. We changed the rules so that a headline with a word they do not know is never called safe, then added 14 more. All 103 now get a fair verdict and run as tests. They were used to fix the rules, so they do not show how the rules do on headlines nobody has tried.

## Limits

- Real claims: up to seven pages at a time, and the AI can miss a quote or misjudge who is the original. That is why every quote is linked and every label can be changed. Some sites refuse to be read, so their text has to be pasted.
- An original can be wrong or dishonest. We show what it says, not whether to believe it.
- The demo: two periods, up to five places, amounts only. It cannot check causes, and says so.
- It trusts what you mark as an original record. It cannot tell if a meter log is dishonest.
- If the headline is misread, the verdict answers the wrong question. That is why the reading is always shown and can be changed.
- All companies, papers and records in the demo are fictional.

Font: Sansation, under the licence in `public/sansation-license.txt`.
