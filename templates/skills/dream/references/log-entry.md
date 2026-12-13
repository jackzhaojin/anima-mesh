# The log entry

Every dream adds one entry to the brain's root `log.md`. It is the brain's
history of the dream, and `okf dream check` reads it (rule D14).

## Where it goes

`log.md` is newest first, grouped under `## YYYY-MM-DD` day headings.

- If today's heading is already at the top, add your entry as the first
  `###` block under it.
- Otherwise add `## <today>` at the top, above the previous day, with your
  entry under it.
- Never edit, reorder or reflow an older line. The check fails a dream
  that changed or dropped any line the log already had.

## What it says

```markdown
## 2026-12-02

### Dream: talk prep

Folded 10 working notes from `notes/talk/` into [Talk prep](topics/talk-prep.md).
Before: 10 files, 4,210 words. After: 1 file, 780 words.
Kept: 3 history entries, the `finance` marking, 2 flagged edges (the rate card changed since the notes cited it).
Added evidence edges: the rehearsal transcript for the timing claims.
Proposed (not made): `offers/2026-12-quote.md` could cite `facts/rate-card.md` directly.
Open: whether the demo runs live or recorded.
```

- **The counts line is required, and its shape is fixed.** One line that
  starts with `Before:` and gives `<n> files` (or `1 file`) and
  `<n> words`, and one that starts with `After:` the same way. They may sit
  on one line. Count the absorbed notes for "before" and the pages you
  wrote for "after": files, and words in their bodies (not frontmatter).
  The check fails without both.
- Name the pages written (a link) and the notes absorbed (their folder and
  count, or the list when there are few).
- Name any split (a note whose content went to two pages) and any prune
  (a note retired with no successor, and why).
- Name what was kept that a reader might worry about: history entries,
  markings (by name only), flagged edges.
- Evidence edges you added (amplify), and edges you propose on other
  concepts but did not make.
- Anything still open.
- A topic you dreamed while the plan called it recent, and why (the
  person asked for it, or it is clearly over); and the recent topics you
  held, when the person asked for "whatever is ready".

## What it never says

- Marked text. `log.md` carries no marking, so a marked note's content
  never appears here; name the marking, not what it hides.
- Secrets, personal details beyond what the notes already state, or
  anything copied from outside the brain.

The same summary, in a few lines, is your closing message to the person.
