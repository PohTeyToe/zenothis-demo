# Tiebreak

One feature for Zenothis, built as a working page: what happens when the statement of work and the kickoff minutes disagree.

Live: https://zenothis-demo.vercel.app

Their public intake screenshot shows two documents going in, a list of what was extracted, and two chips: "Resolve budget entries conflict" and "Resolve risks conflict". The public site does not show what opens next. Tiebreak is my take on that screen: both lines side by side, what each answer does to the budget and the dates, and nothing applied until a person confirms. The same screenshot says approvals are held for a person on 23 items. That is their product doing its job, and the page counts the 23 from their sentence.

This is the second version. The first one is not kept here; the claims-check sections below say what changed.

## What you can do on the page

- The sample compares the two previews once, then stops. Pause at any time or choose Preview minutes to see the budget and go-live date change. Confirm to record a decision.
- The first view shows excerpts with build, testing and go-live lines. Open Review to see every difference and both complete pages. Desktop strings pull tight or go slack. On phones the preview sits above the papers and the highlights show the selection.
- Tap a value to confirm it, or confirm all proposals. The losing line is struck out on its page.
- Edit either page in place. Highlights, strings, budget and calendar recompute as you type.
- Confirm a value, then edit it or replace the whole page. The approval reopens and the record keeps what was approved, when, and from which document.
- Drop in your own `.docx`, `.txt` or `.md`, or paste over a page. Both are cleaned by the same function and read in the browser; nothing is uploaded.
- Type a hedged line ("Testing: about $22,000"). It turns grey: seen, not read. Testing goes unverified and leaves the budget until you edit the line.
- Type a label the reader does not know ("Included testing: $20,000", "Travel: $5,000"). It is not read and never added. The plan then says it agrees on the fields read, the budget says "read fields only", and the count of lines not read opens the lines.
- Open the Read tag to see the list of fields the reader knows, in plain words.
- See their intake screen counted by a rule: 84 records extracted, 23 waiting on a person.
- Try to sneak a claim past the check: deny a fact, tack on a clause, reword it, invent an owner. Only an exact quote or an exact value gets through.
- Open any of the five pipeline tags to read the code that is running.

## Run it

```bash
pnpm install
pnpm dev      # http://127.0.0.1:5183
pnpm test     # engine tests
pnpm build    # type-check and production build into dist/
```

With Chrome and Playwright available, run `node browser-test.cjs` against the dev server or pass the deployment URL. The test checks the preview, a changed approval and an uncertain amount at desktop and phone widths.

Static site, no server, no secrets. Deploys to Vercel as a plain Vite project.

## How it works

Five small TypeScript modules in `src/engine`, plus the field list they run on. Tests are in `engine.test.ts`, `findings.test.ts`, `check.test.ts`, `strict.test.ts`, `fields.test.ts`, `fifth.test.ts`, `sixth.test.ts` and `seventh.test.ts`.

| File | Job |
| --- | --- |
| `fields.ts` | The list of fields the reader knows: five cost categories (Design, Build, Testing, Training, Hosting), Total, Kickoff date, Go-live, Clinics, Owner, Lead, and the page's own date (Signed, Held or Dated). Each has its label and at most two exact synonyms. Nothing outside this list is ever read. |
| `read.ts` | Takes a value from a line only when the whole line is `Label: value`, the whole label is on the field list (case aside), and the value is in that field's one fixed format (listed below). It keeps the exact character span of each. Any other line with a digit on it, or one that uses a listed field's words, is reported as not read, together with the fields it names: it is shown in grey and no value comes from it. A field one page gives twice with different values is marked ambiguous. A separate list rule counts the "N things" in Zenothis's published sentences. |
| `pair.ts` | Makes one row per listed field that either page names, then marks it agree, conflict, one page only, or unverified. A field is unverified when a page gives it two values, or when a not-read line on either page names it. Two lines are the same fact only because they are the same listed field, never because their labels look alike. |
| `plan.ts` | Proposes from the trusted page, lets a person's decision override it, and adds up the budget and finish date. The budget adds only the five cost fields, in whole cents. Total is a stated total: it is compared with that sum and never added. An unverified field is in no line, total or date until someone edits the page, and a total with an amount left out, or one that differs from the stated total, is marked unverified. |
| `ledger.ts` | The record. Each confirmation is a frozen entry holding the exact lines the person saw and the name of the document each line was on. If either line is edited the entry is stamped as changed and the decision reopens. Typing the old value back does not revive it. |
| `check.ts` | 88 lines, and it never works out what a sentence means. Words pass only when they are one whole line of one page, word for word (case, spacing and closing punctuation aside). A field picked from the pages plus a value passes only when every line that gives the field gives exactly that value; a different value is "pages say otherwise", and a value the two pages disagree on is "pages disagree". An unverified field is unverified whatever value is claimed, with the reason and the lines beside it. Quoting a line about a field is "pages disagree" when any other line gives or names that field and says something else. A quote only says the words are on the page: a not-read line that stands alone ("Testing was $22,000 last year") still passes as a quote, word for word, and gives no value. Everything else is unverified. |

`src/pages.ts` holds the one cleaning step for text from outside (`tidy`, `fileText`, `pasteInto`): line endings, non-breaking and other odd spaces, tabs, smart quotes, invisible characters and trailing spaces all come out plain. A paste, a multi-line insert (dictation, autofill, a script) and an uploaded file all go through it. The editor reads a `<br>` or a block as a line break, so lines a browser wraps are never run together.

`src/docx.ts` reads `.docx` files with no library: it finds `word/document.xml` in the zip and inflates it with the browser's `DecompressionStream`. A table row becomes one line, and a two-cell row reads as label and value.

The highlights and strings are drawn from the real text. `Desk.tsx` turns each value's character span into a DOM range, measures it, and draws the marker stroke and the string from that rectangle, so they stay correct while you type and at any width.

## Where AI fits, and where it does not

No model runs on this page, and there is no server or key. `read.ts` is a set of rules. My suggestion for a real system: a model could do the reading, and the same check would still decide what gets through. The parts meant to survive that move are the check (nothing passes without a line that says it) and the record (an approval covers only the lines it saw). The page says this beside the checker.

## Real and sample

Real:
- Everything quoted from Zenothis comes from their public site, https://staging.zenothis.ai/, read 2026-12-14. Each quote is saved with its URL and date in `sources/zenothis-public-site.json`. A test checks that every quote the page uses is in that file.
- The headline counts the pending budget entries and the link quotes the budget action from the saved capture, and the sample dollars are computed from the two pages on the desk. The 23 and the 84 in the intake section are not typed: a list rule in `read.ts` counts them from their saved sentences. A test checks both sums.
- Their intake screenshot is shown from their own server at view time, credited beside the image, and not copied into this repo. If it fails to load, the page quotes the text instead.
- All code paths: reading, pairing, the plan, the record, the claim check, `.docx` parsing, and everything a visitor types or drops in.
- Every number on screen is computed: the gap in dollars and days, the calendar, Ontario's holidays, and "five small parts" (the length of the pipeline list).

Sample:
- The two starting documents are written by me. The project and the people in them are made up. Every line in them that gives a value is `Label: value` with a label from the field list, the one shape the reader takes. Each one is labelled as a sample beside it, and stays labelled until a file replaces it.

Not theirs:
- The dark preview panel is my own design. Confirmations count only resolved disagreements. If a line is unread or a value cannot be verified, the panel says Needs review even when every remaining proposal has been confirmed.
- The `plan_decision` table in the record is a sketch. Nothing is stored; the rows are built from the visitor's clicks and stay in the page.
- I have no knowledge of how their product works inside beyond what the public site shows.

## The nine findings from the version 1 claims check

Each has a test in `src/engine/findings.test.ts`, written before the fix.

| # | Finding | Fix | Test |
| --- | --- | --- | --- |
| 1 | A negated claim passed | The check no longer reads negation (see below): a sentence passes only as a whole line of a page. A page line that denies a value is not read. | `F1 a negated claim never passes on the value it denies` |
| 2 | An unsupported clause passed | Same rule: a line plus anything extra is not that line. | `F2 an extra clause with no evidence leaves the claim unverified` |
| 3 | Editing a confirmed value kept it confirmed | Approvals are frozen entries with the evidence they saw; any edit to that evidence reopens the decision. | `F3 editing the confirmed value asks for a fresh confirmation` |
| 4 | An included amount was added twice | An amount on a line with anything else on it is not read, so it is never added. A stated total is checked against the sum. | `F4 an amount inside another amount stays out of the total` |
| 5 | The sample label vanished after one upload | Each page carries its own origin and label. | `F5 uploading one file leaves the other page labelled as a sample` |
| 6 | A claim about vector search in their product | Removed. A test scans the source for it. | `F6 nothing in the source says how their product searches` |
| 7 | A lone date was dropped as metadata | A date is the page's own only when its line is labelled Signed, Held or Dated. | `F7 a page with one date keeps it as a date` |
| 8 | Quotes had no saved capture | `sources/zenothis-public-site.json`, shown on the page. | `F8 every quote and image the page uses is in the saved capture` |
| 9 | "Four small parts" was typed | Built from the pipeline list. | `F9 the pipeline heading is built from the pipeline array` |

## The second claims check, and why the check was rewritten

The version 2 check read free text and tried to decide whether a sentence was true: it split clauses, looked for "not", and matched words. Two rounds of fixes each left new holes, because that approach cannot be made safe by patching. So the check was replaced, not patched. It now has no negation, clause or word matching at all (a test reads the file to make sure), and it went from 172 lines to 88. Tests are in `src/engine/check.test.ts`, written before the code.

| # | Finding | Fix | Test |
| --- | --- | --- | --- |
| 1 | "No testing costs $22,000" passed | Words pass only as a whole line of a page. On a page, that line is not read. | `R1 a claim that denies a value never passes on that value` |
| 2 | "before May 17" and "after May 17" both passed | Same rule. No relation is read, so none can be dropped. | `R2 before, after and by do not pass on a date the page gives` |
| 3 | "Testing costs $22,000 in 2035" passed | Same rule. Every word and digit of the claim has to be on the line. | `R3 an extra number or year leaves the claim unverified` |
| 4 | "The pages agree" shown beside "0 agree" | "Agree" is said only when every fact is on both pages with the same value. Otherwise the panel says the facts are unmatched. | `R4 facts that sit on one page each are called unmatched, not agreeing` |
| 5 | "two documents" and "Two chips" were typed | Both are read from their saved text. | `R5 the number of documents is read from their sentence` |

## The third claims check, and why the reader was made strict

The second rewrite made the check exact, but the reader under it still pulled values out of loose text, so a hedged, signed or repeated value could reach the check looking like a plain fact. Same lesson, one layer down: the reader no longer interprets a line. It takes a value only when the whole line is one of these, with nothing else on it but closing punctuation, a list bullet in front, or `|` in place of the colon:

| Format | Example |
| --- | --- |
| `Label: $N` or `Label: N dollars`, digits with optional thousands commas and cents | `Testing: $22,000` |
| `Label: Month D, YYYY` or `Label: YYYY-MM-DD`, a real day | `Go-live: May 17, 2027` |
| `Label: N`, a whole number | `Clinics: 14` |
| `Label: Name`, where the label is an owner field (Owner or Lead) | `Owner: Priya Nair` |

At this point the label only had to be a plain name, and two pages paired on the same label. The fourth check showed that was still too trusting; the next section replaces it with a fixed list. The old reader's amount scales, default year, sentence patterns and included/unclear roles are deleted, and so is the word-overlap matching in `pair.ts`; `read.ts` went from 344 lines to 178 and `pair.ts` from 80 to 35. Tests are in `src/engine/strict.test.ts`, written before the code.

| # | Finding | Fix | Test |
| --- | --- | --- | --- |
| 1 | "Go-live: before May 17, 2027" on both pages verified May 17; "Testing was $22,000 last year" passed as a current fact | Neither line is in a fixed format, so neither is read. There is no fact to pick. | `S1 a hedged or historical line is not read, so no picked value can pass on it` |
| 2 | "Testing: -$22,000" verified $22,000 and went into the budget | A sign is not part of any format. The line is not read. | `S2 a signed amount is not read as a positive amount, and is not in the budget` |
| 3 | One page gave Testing as $22,000 and $30,000; $22,000 passed and the budget added both | A label a page gives twice with different values is ambiguous: unverified for any value, and left out of the plan and the budget until the page is edited. | `S3 a field one page gives two values is unverified: no value passes and it stays out of the budget` |

The same file has one test per loose form ("about", "up to", a range, a minus, brackets, "was … last year", "by", "after", "or"), and for a repeated field with the same value (fine) and with different values (ambiguous).

## The fourth claims check, and why the reader got a fixed field list

The strict reader still trusted any label as a field name, so "Last year's testing: $22,000" was a budget line, and a plain line could pass while the other page hedged the same field. Same lesson a third time: stop interpreting. The reader now works like an extraction schema. `fields.ts` lists the fields it knows; a line is read only when its whole label is one of them; everything else is not read. A not-read line that names a listed field, on either page, leaves that field unverified: no value passes the check and it is in no total until the page is edited. The label-denial rule, the role-word rule, the total-label pattern and label matching by word in `pair.ts` are deleted, because the list replaces them. Tests are in `src/engine/fields.test.ts`, written before the code.

| # | Finding | Fix | Test |
| --- | --- | --- | --- |
| 1 | One page said `Testing: $22,000`, the other `Testing: about $30,000` (not read), and $22,000 passed | A not-read line that names a field leaves the field unverified, with the reason and both lines beside the stamp. | `T1 a not-read line about a field leaves it unverified on both pages, with the reason beside it` |
| 2 | `Included testing: $20,000` and `Last year's testing: $22,000` were added to the budget | Only the listed cost fields add up. A label with a word added is not read. | `T2 a label with a word added is not that field: its amount is never added to the budget` |
| 3 | Two $0.49 items showed `$0 + $0 = $1`; May 17, 2027 and May 17, 2035 made two identical "May 17" buttons | Cents are shown when an amount has them and summed in whole cents. Dates carry their year whenever the dates on screen are not all in one year. | `T3 cents are shown when an amount has them, and they add up` and `T3 the same day in two years is shown with its year` |

The same file pins the list itself, an unlisted label, a listed label with a qualifier word added, a listed label with the wrong kind of value, Total never being added however often it is stated, and the sample pages staying inside the list with the same numbers ($118,000, $131,500, $13,500, 14 days).

## The fifth claims check, and a paste bug

Tests are in `src/engine/fifth.test.ts`, written before the code.

| # | Finding | Fix | Test |
| --- | --- | --- | --- |
| 1 | Replacing the SOW with another document renamed an old approval's `source_doc` and its "as approved" tooltip | Each side of an entry freezes the page's name beside its line at confirmation. The record reads only the entry, never the page as it is now. | `P1 replacing the page leaves the stored row naming the document that was approved` |
| 2 | An unread "Test budget: $30,000" beside "Testing: $22,000" still showed "The pages agree" and a clean budget | While any line is not read, the panel says "Agree on every field read · 1 line not read", the count opens the lines, and the budget is marked "read fields only". | `P2 an unread amount beside agreeing pages: agreement covers the fields read, and says how many lines were not` |
| 3 | This file said quoting a not-read line never passes | It does when the line stands alone: it is a real line of the page. The wording above now says so, and a test pins it. | `P4 a not-read line that stands alone passes as a quote, word for word, and gives no value` |
| 4 | Text put into a page in one piece (the way a script, dictation or autofill does it) was wrapped in blocks by the browser, read as one line, and left every field unverified | One cleaning path for a paste, a multi-line insert and an upload, and an editor that reads blocks as line breaks. | `P3 pasting the sample over a whole page gives the same text, and the same read, as uploading it` |

Also in this round: on a phone the intake screenshot fits the width and code wraps, so no section scrolls sideways.

## The sixth claims check

Tests are in `src/engine/sixth.test.ts`, written before the code.

| # | Finding | Fix | Test |
| --- | --- | --- | --- |
| 1 | Text inserted with U+2028 between its lines (or U+2029, U+0085, `\r`, `\r\n`, `\v`, `\f`) left every field unverified, while the same text uploaded was fine | The editor no longer has its own idea of a line break. Before an insert, `insertInto` asks `tidy`, the function an upload goes through, and puts the text in as a paste does. Chromium does not announce a script's insert, so after every edit `relined` asks `tidy` again and cleans a page that holds such a separator. | `X1 the sample inserted with U+2028 between its lines reads exactly as the same file uploaded` (one per separator) |
| 2 | With Testing given as $22,000 and $30,000 on one page, the cost section still said "the plan below is the only reading" | The sentence comes from `undisputed` in `model.ts`. When any field is unverified or any line is not read it says the plan is not the only reading, and names them. | `X2 Testing given as $22,000 and $30,000 on one page: the sentence names it, and no longer says "the only reading"` |
| 3 | `Clinics: 9007199254740992` and `Clinics: 9007199254740993` agreed, because a JavaScript number holds both as one value | A number is read only when it is held exactly: a whole number within the safe range, money exact to the cent. A sum of amounts too large to hold to the cent is unverified. | `X3 9007199254740992 and 9007199254740993 are not read, so they can never agree or pass` |
| 4 | `Go-live: 0027-05-17` and `Go-live: 1927-05-17` agreed and passed, because year 27 was read as 1927 | A day keeps the exact year it was written with, and a year outside 1990 to 2100 is not read. | `X4 0027-05-17 and 1927-05-17 are not read, so they neither agree nor pass` |

## Three regressions from the sixth check

Tests are in `src/engine/seventh.test.ts`, written before the code.

| # | Finding | Fix | Test |
| --- | --- | --- | --- |
| 1 | After a page with a line separator was cleaned, the caret sat before a space the page kept, so the next keys landed in the wrong place | `relined` cleans the text on each side of the caret and puts the caret between the two, so it stays after the same text, a space just before it included. A page with no such separator is never rewritten. | `Y1 text inserted with U+2028, then typed after: the Owner line reads exactly what was typed` (one per separator) |
| 2 | A sum too large to hold to the cent ($60T + $60T) said "an amount is left out, or the stated total differs" | The words beside the total come from `totalNote` in `model.ts`, which says "too large to add up to the cent". | `Y2 $60T + $60T: the total says it is too large to add up to the cent, not that an amount is left out` |
| 3 | The page said 139 tests when 160 ran, because the count was taken from the text of the test files and some tests are made in a loop | The count is removed from the page. | `Y3 no test count is built into the page or typed on it` |

## Limits

- The reader knows twelve fields and nothing else, so it reads little of an ordinary document. "Travel: $5,000", prose ("Build revised to $109,500"), `$96k`, a date with no year and number words are all shown as not read. A real system would put a model or a person between a loose document and these lines; the page does not pretend to.
- It over-blocks on purpose. Any not-read line that uses a listed field's word leaves that field unverified, even harmless prose ("The build team met twice"). A person clears it by editing the line.
- A not-read line is tied to a field only by the field's listed words. "Test budget: $30,000" is greyed but does not name Testing, so `Testing: $22,000` still passes the check beside it. The plan panel and the budget do say they cover the read fields only.
- An approval follows its lines, not its file. If a replacement document has the very same two lines, the approval still stands, under the name of the document it was made on.
- A not-read line is spotted by a digit or a listed field's word. A line with neither ("Sponsor: Dana Kim") is left as plain text, with no grey mark.
- The claim check is strict on purpose. A true statement worded differently from the page ("go-live slipped two weeks", or even "Testing costs $22,000") comes back unverified. Part of a line is not a quote either.
- A long uploaded document makes a long page; there is no paging.
- English only.
