# Product

register: brand

## Outcome

A CTO who opens the link sees, in a few seconds, that the sender looked at their product closely enough to spot a real moment in it (two documents in, two conflicts to resolve) and then built a finished answer to that moment. The page should leave them with one question: how did he do it.

## Who it is for

The CTO of Zenothis, on a laptop or phone, between other things. They built the product and know project management software. They do not need the domain explained. They are judging care, product sense and whether the code underneath is real.

## The idea

When two project documents disagree, somebody has to break the tie, and the plan should not move until they do. The page shows that as a physical scene: a typed statement of work, handwritten minutes on a legal pad, and strings running from the disputed lines to a plan panel. The side that is winning pulls its string tight. The side that is losing goes slack and gets struck out.

## Wow moments

1. On load, the plan flips between two readings and the strings swap tension, so the insight lands before any reading: these two pages are $13,500 and 14 days apart. On a phone the pages sit above the plan and the strings hang down both edges.
2. The headline is one finding about their own screen: their "Resolve budget entries conflict" chip, opened, with the dollars that ride on the answer computed from the two pages. The chip is quoted beside it with its source.
3. Tap a value and the PM's decision is visible everywhere at once: the chip fills, the string turns from red to settled green, the losing line is struck out on its page.
4. Confirm a number, then change it. The approval reopens and the record shows what was approved, when, and that the page moved since.
5. Their intake sentence becomes a tray of 84 slips, then 23 flagged ones, and a stamp says whether their own two figures add up.
6. Drop a real `.docx` on the desk and it works on that, tables included.
7. Try to sneak a claim past the check. Deny a fact, tack on a clause, invent an owner. The stamp says what it found and shows the lines.

## Design choices

- Light, colourful desk instead of a dark developer look. The only dark surface is the plan tablet, in colours close to their site, so their product reads as the object on the desk.
- Three kinds of paper (typed page, yellow legal pad, manila tags) carry the structure. No card grid.
- Three typefaces, one per object: Courier Prime for the typed statement of work, Patrick Hand for the minutes, Bricolage Grotesque for everything said by the page.
- Highlighter colours mean something: pink is disputed, green is agreed or confirmed, blue is on one page only, grey with a red strike is the value that lost, a dotted underline is the page's own date, a faint grey wash is a line that was seen and not read, a dashed orange box is a value of an unverified field (two values on one page, or a not-read line that names it).
- Motion shows state: tension on a string, a number counting to its new value, a stamp landing. Nothing moves just to move. All of it stops under reduced motion and the autoplay has a pause button. Nothing waits on a scroll to appear.
- About 60 words of copy on the first screen and under 500 on the page. Code, file names and method notes sit one click down.

## What I chose not to do

- No live model call. It would add a key, a rate limit and a failure mode for a page that has 30 seconds. Rules do the reading and the page says so.
- No attempt to rebuild their intake, RAID log, gates or timeline. One moment, finished.
- No invented metrics about time saved. The headline number is computed from the two pages; the counts about their screen are counted from their sentence.
- No login, no API, no copy of their screenshots or video.
- No backend. The record shows the rows and a table sketch, clearly marked as not running. A Go endpoint writing them is the next step inside their stack, and I would rather talk that through than fake it.
