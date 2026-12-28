# Sample mesh: three people's brains and their team brain

All fictional. The same Fernhill Web Studio pursuit as
[the proposal sample](../sample-brain-proposal/README.md), but as four
real brains instead of one: each person's own brain, with their own
agent and their own private records, and the team brain they contribute
to. This is the seed of the multiplayer test harness
([test-harness/](../../test-harness/README.md)); a run copies it and
never changes it.

| Folder | Brain | Kind | Links |
|---|---|---|---|
| [team/](team/) | `fernhill-pursuits` | team | `has-member` priya (owner), tomas, nora |
| [priya/](priya/) | `priya` | person | `member-of` fernhill-pursuits |
| [tomas/](tomas/) | `tomas` | person | `member-of` fernhill-pursuits |
| [nora/](nora/) | `nora` | person | `member-of` fernhill-pursuits |

What each brain shares is decided by the brain that holds it: a person's
`evidence/` carries `share: [groups]`, the team's pursuit files carry
`share: [members]`, and each person keeps one record marked `finance`,
`health` or `family` that never crosses. Links go up, copies come down:
the team brain never cites a person's brain; what it needs is contributed
as a copy.

Two things here are separate, and either is useful without the other. **The
mesh** is who holds what and who may see it, and it works for people who
only share what they know. **The claims files** come in when the three have
to produce something, here a proposal and a deck
([producing, not logging](../lineage.md#when-it-is-worth-it-producing-not-logging)).
How a run of this mesh is used to test the engine:
[testing multiplayer AI with AI](../testing-multiplayer-ai.md).

One of Priya's records is
[how our winning decks are built](priya/bundle/evidence/how-our-winning-decks-are-built.md):
knowing how to sell is evidence too. She brings it to the team, and the
deck the editor builds from the signed claims follows it.

The seed's configs send every agent to the `fake` provider, so nothing
here calls a model by accident; an ai-mode run points them at a real
harness in its own copy.

```bash
pnpm cli validate docs/sample-mesh-proposal/team    # each brain: PASS, 0 warnings
pnpm cli brains --instance docs/sample-mesh-proposal/team
pnpm mesh-harness run                               # a scripted run of the whole pursuit
```
