---
type: reference
title: "The content scripts"
description: "What Fernhill's content scripts can and cannot move from one platform to another; Tomas wrote the scripts and these notes."
date: 2026-02-10
share: [groups]
generated: { by: human:tomas, at: "2026-02-10T15:30:00-05:00" }
sources:
  - { id: notes, resource: "shared-drive:Engineering/content-scripts/notes-2026-02-10.md", title: "Content scripts, notes for the people who run them, 2026-02-10", x-animamesh-role: evidence, x-animamesh-read-at: 2026-02-10 }
---

# The content scripts

The scripts move a page from one platform to another when the page was
built from a template.[^notes] They cannot move a page that was built by
hand, because it has no template for them to read.[^notes] A page the
scripts moved still has to be checked by a person.[^notes]

A page can be moved only once the components it is made of
exist.[^notes] A picture or a download has no components, so assets can
be moved at any time.[^notes]

They were written for the Port Wren job and have been used on no other
site.[^notes]

[^notes]: Content scripts, notes for the people who run them, 2026-02-10
