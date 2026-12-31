# A cited answer arrives in many text blocks: join them with nothing

**Symptom**: reports written with web search break in the middle of
sentences. A line ends after "According to the tracker, ", or the next one
opens with a full stop. Reports written without web search are fine.

**The rule: with server-side web search on, the Messages API starts a new
`text` block at every citation, and each block carries its own spaces and
line breaks. Neighbouring text blocks are one text: concatenate them as they
are. Only where another block (a search, its result, thinking) stands between
two texts does the second one start on its own line.**

## Evidence (2026-12-31)

One live answer from claude-sonnet-5-6 with web search: 13 text blocks for a
report of two short paragraphs and three bullets, cut like this:

| Block | Text |
|---|---|
| plain | `"## Brief\n\n"` |
| cited | `"... on October 28, 2026."` |
| plain | `" Its "` |
| cited | `"end-of-life falls on ..."` |
| plain | `".\n\n- According to ... tracker, "` |

In two production brains, at least 36 of 70 December reports of one and 22
of 58 of the other had a line that opens with the closing punctuation of the
line before. The fault had been there since web search was added, and nothing
failed: every word was in the report.

## Where the engine encodes it

`messageText` in `src/providers/anthropic-api.ts`;
`test/providers-anthropic.test.ts` "joins the pieces of a cited sentence as
they are" uses the shape of that answer.
