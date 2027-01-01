# Safe to Print

**Is it true, or just repeated?** An entry for HackOrbit, Problem 3: *Five sources, one claim*.

Paste a headline. Safe to Print follows it back to where it started, shows what the original really says, and gives you a sentence you can safely share, with the proof attached.

**Try it: https://safe-to-print.onrender.com** (free hosting, so the first visit can take about a minute to wake up)

**Watch the demo video:** [2:39 on Google Drive](https://drive.google.com/file/d/1I7SL9of4YBI4Fs22j9udaNsKpmyEO8iK/view)

- **Check a claim** (`/`) works on real news. Paste a claim or a link, and get a result you can share.
- **Newsroom demo** (`/practice.html`) plays the case in the brief, with its late update and its correction, and lets you ask questions about it.

![A real claim, followed back to where it started](docs/check-a-claim.png)

*One of the two saved examples. The pages are real, and we picked the quotes by hand.*

## What the brief asked for, and where it is

| The problem | What we built |
|---|---|
| Five stories agree because they copied each other | Each story is followed back to its starting point. Copies count once. |
| One percentage can hide different questions | Water per metre, water at one mill and water at both mills are kept apart, in words and in charts. |
| Records arrive late, and one is corrected | The verdict and the strongest safe headline change at 08:50, 08:56 and 08:59. A corrected figure replaces the old one, even if more people cite the old one. |
| An expert confirms something else | The demo shows which figures the university checked (cloth) and which it did not (water). |
| The editor needs a line to print now | It always offers the strongest line the records support, and says what is missing for a stronger one. |

## The extra steps, so that real people can use it

The brief could be met with one made-up story. We went further, because a checker is only useful if it works on the claim in your own group chat.

- **Real claims and real pages.** It searches the web, reads the pages, and goes looking for the original if everyone credits somebody else. You can also give it links, or paste text from a site that refuses to be read.
- **Different proof for different claims.** In our own testing, a true report of an actor's death first came out as "repeated, not proven", because we wanted an original document for everything. Now figures need the original, events need people who would know, and general facts need reference works.
- **Two readings of every quote.** A second AI reading, which does not see the first answer, has to agree before a quote counts in full.
- **Ask anything about the demo's reports.** A question bar answers in plain words with the exact lines highlighted. The answer changes as records arrive, and it says so when the reports do not answer.
- **Results you can share.** A link opens the whole result for anyone, and there is a picture for chats. Links are signed, so nobody can edit a verdict and pass it off as ours.
- **Readers can correct us.** Anyone can change what a source is. The verdict updates and shows that a reader changed it.
- **No account, no database.** We do not save claims or results in a database. Recent results stay in the server's memory for up to six hours, so repeats are quick, and are lost when it restarts. Claims and page text do go to the AI service and the search service.
- **Safe to leave open to strangers.** The link reader refuses private network addresses at every redirect and limits size and time. Keys stay on the server.
- **Fair use.** By default a visitor gets 15 real checks an hour, and everyone together gets 150 a day, so one person cannot use up the free allowance. Visitors are told apart by the address the network reports, not by one they can type in themselves.
- **It keeps going when a service fails.** If one AI model is busy, the next takes over. If one search service fails, another is tried, then Wikipedia's references and recent news. The demo still works with no AI at all, and says so.
- **Phone and desktop, light and dark.** It also respects the "reduce motion" setting.

![The question bar in the newsroom demo](docs/question-bar.png)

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

## How we got here

1. We started with the mill story and word rules. 89 trick headlines showed that rules alone misread too much, so AI reads and rules double-check.
2. We kept AI away from verdicts. It can sound sure and be wrong, while sums have one right answer that anyone can check.
3. The first version only knew made-up stories. We added real claims so people could use it, and redesigned the pages around that.
4. Trying real claims kept showing us mistakes: a true death that was not confirmed, rounding treated as an error, one odd figure outweighing six good ones. Each fix has a test, so it should not come back.

Built during the HackOrbit window with an AI coding agent (Claude Code), which the rules allow. The commit history shows the order.

## Run it

Node.js 20 or newer. No packages to install.

```
npm start          # http://localhost:3000
npm test
npm run bench      # compares ways of checking, no AI
node bench/real-claims.js   # the twelve real claims, on the live site
npm run eval       # compares AI and word rules at reading headlines, needs a key
```

Set `GEMINI_API_KEY`, `OPENAI_API_KEY` or `MISTRAL_API_KEY` for live AI. Without one, the demo uses simple word rules and says so, and new real claims cannot be checked. `FIRECRAWL_API_KEY` and `TAVILY_API_KEY` are optional and search the whole web. If one is out of credit, the other takes over. Without either, the server finds the Wikipedia article, follows its references, and looks at recent news through GDELT.

On Render: New, Web Service, choose this repository, and it reads `render.yaml`. Add one AI key under Environment. After each later upload, press Manual Deploy.

## What was measured

- **Checking**, 20,000 random cases with gaps, copies and corrections, against a separate brute-force judge (`bench/compare.js`): checking the records gave the right verdict 100% of the time, trusting the most-cited file 92.7%, counting agreeing stories 27.5%. Counting approved a headline it should not have in 66.4% of cases, trusting the most-cited file in 6.1%, checking the records in none. The cases are invented, so this shows how the methods differ, not how often real papers are wrong.
- **Reading, word rules only** (`bench/headlines.js`): 22 of 24 headlines they were tuned on and 11 of 16 others. This is why live AI matters. Live AI has not been measured on this set.
- **Real claims**: the rules have tests (`test/real.test.js`, `test/web.test.js`), and live AI has been tried on the small sets of claims below.
- **Trick headlines** (`bench/awkward.js`): we wrote 89 headlines meant to fool the word rules, such as "each mill used less water" or "experts confirm". 40 first got a verdict we did not accept. We changed the rules so that a headline with a word they do not know is never called safe, then added 14 more. All 103 now get a fair verdict and run as tests. They were used to fix the rules, so they do not show how the rules do on headlines nobody has tried.

- **Automatic tests**: 62, all passing. They cover the sums, the verdicts, invented quotes and numbers, hostile links, edited share links, usage limits and the question bar.

### A small accuracy test: 10 of 12

We wrote down twelve real claims and the answers we would accept before the first run, and then ran each one once on the live site (`bench/real-claims.js`, results in `bench/real-claims.json`). None of them had been used to build the checker.

| | Claims | Right | Unsure | Wrong |
|---|---|---|---|---|
| True | 5 | 4 | 1 | 0 |
| False | 5 | 5 | 0 | 0 |
| Nobody knows yet | 2 | 1 | 0 | 1 |

- **Right:** Queen Elizabeth II is dead. Nigeria gained independence from Britain in 1960. Canberra is the capital of Australia. Argentina won the 2022 World Cup. Paul McCartney died in 1966. The Great Wall of China is visible from the Moon. Humans only use 10% of their brains. Vaccines cause autism. Nigeria won the 2022 World Cup. A cure for cancer will be found by 2030.
- **Unsure:** "Nigeria's population is more than 200 million" got "Repeated, source not found". It is true, but the checker did not find the original figure.
- **Wrong:** "There is life on other planets" got "Looks false". Nobody knows, so it should have said "Not enough to tell".

No false claim was passed as true. The run was on the live version just before the last small fix (an amount misread as a percentage). Twelve well-known claims are far too few to call this an accuracy rate, and most are easier than the average rumour.

### Tried on the live site, with real AI and real pages (1 January 2027)

| Claim | Result | Our view |
|---|---|---|
| Jason David Frank is dead | Confirmed | Right |
| Tom Hanks is dead | Looks false | Right |
| Lagos is the capital of Nigeria | Looks false | Right |
| You must drink 8 glasses of water a day | Looks false | Right |
| Nigeria's inflation rate fell to 15% in December 2025 | Reported from a good source | Right, after two fixes. First it objected to rounding 15.15%, then one paper's different figure made it look disputed |
| Your attention span is now 8 seconds, shorter than a goldfish | Disputed, and not shown. On a later run, Looks false | Both are fair: two or more reports say no research backs it. The answer can shift between runs, because the search and the AI do not always pick the same lines |
| Humans now have a shorter attention span than a goldfish | Disputed, and not shown | Fair, after a fix. At first a news headline passed as the original |
| Nigeria will win the 2030 World Cup | Not enough to tell | Right, after two fixes. At first it took pages about qualifying as evidence |

Each check took about 10 to 17 seconds. We also asked the question bar 14 questions on the live site. None of the answers was wrong, and one question it could have answered got "the reports do not say". That one now works.

## How ready is it?

**Ready now:** anyone with the link can check a claim, see the evidence, and share the result. No sign-up.

**Before a big launch, it would need:**
- a proper accuracy test on a few hundred real claims that people have already judged
- paid hosting and AI, because the free ones sleep, slow down and run out
- usage limits kept in shared storage, because a restart resets them today
- testing in languages other than English

## Limits

- Real claims: up to seven pages at a time, and the AI can miss a quote or misjudge who is the original. That is why every quote is linked and every label can be changed. Some sites refuse to be read, so their text has to be pasted.
- An original can be wrong or dishonest. We show what it says, not whether to believe it.
- The demo: two periods, up to five places, amounts only. It cannot check causes, and says so.
- It trusts what you mark as an original record. It cannot tell if a meter log is dishonest.
- If the headline is misread, the verdict answers the wrong question. That is why the reading is always shown and can be changed.
- All companies, papers and records in the demo are fictional.

## Credits

What we used that we did not make ourselves:

| What | Made by | Licence or terms |
|---|---|---|
| Sansation, the font | Bernd Montag | SIL Open Font License 1.1, in `public/sansation-license.txt` |
| Live AI | Google Gemini. OpenAI and Mistral also work with a key | Online services, each under its own terms |
| Web search and page reading | [Firecrawl](https://www.firecrawl.dev) and [Tavily](https://tavily.com) | Online services, each under its own terms |
| Recent news, when web search is not available | [The GDELT Project](https://www.gdeltproject.org) | Free to use with this credit and link |
| Background pages and references | [Wikipedia](https://en.wikipedia.org) and its contributors | CC BY-SA 4.0 |
| Hosting | [Render](https://render.com) | Online service, under its own terms |
| Computer voice in the demo video | [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) by hexgrad, voice "af_heart" | Apache 2.0 |

**Articles quoted in the two saved examples.** We use short quotes, each named and linked to its page. The words belong to their publishers.

- **Bacon and smoking:** [IARC press release](https://www.iarc.who.int/wp-content/uploads/2018/07/pr240_E.pdf), [IARC questions and answers](https://www.iarc.who.int/wp-content/uploads/2018/11/Monographs-QA_Vol114.pdf), [NPR](https://www.npr.org/sections/thesalt/2015/10/26/451211964/bad-day-for-bacon-processed-red-meats-cause-cancer-says-who), [CBC News](https://www.cbc.ca/1.3288355), [PBS NewsHour](https://www.pbs.org/newshour/science/red-meat-bacon-hot-dogs-processed-meats-cause-cancer-dangerous-smoking), [ScienceDaily](https://www.sciencedaily.com/releases/2015/10/151027135116.htm), [Full Fact](https://fullfact.org/health/processed-meat-isnt-big-cause-cancer-smoking)
- **Attention span and goldfish:** [TIME](https://time.com/3858309/attention-spans-goldfish/), [IFLScience](https://iflscience.com/brain/do-you-have-lower-attention-span-goldfish), [Phys.org](https://m.phys.org/news/2015-05-microsoft-human-attention-span-lags.html), [Fox News](https://www.foxnews.com/tech/our-attention-span-is-now-worse-than-a-goldfishs.print), [Fast Company](https://www.fastcompany.com/91023619/8-second-attention-span-is-bs-this-is-why)

Live checks, and the results in `bench/real-claims.json`, also quote short lines from the pages they name.

- The music in the demo video was generated by our own code, with no samples or recordings.
- The project was built with an AI coding agent, [Claude Code](https://claude.com/claude-code) by Anthropic. It also made the demo video.
- The Riverloom case comes from HackOrbit's Problem 3.
