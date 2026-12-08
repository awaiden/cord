---
name: gortex-impeccable-scripts-1-dirs-push
description: "Work in the impeccable/scripts +1 dirs · push area — 36 symbols across 3 files (60% cohesion)"
---

# impeccable/scripts +1 dirs · push

36 symbols | 3 files | 60% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `.agents/skills/impeccable/scripts/live-browser.js`
- `.agents/skills/impeccable/scripts/modern-screenshot.umd.js`

## Key Files

| File                                                         | Symbols                                                                                              |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| ``                                                           | repeat, replace, sort, match, push                                                                   |
| `.agents/skills/impeccable/scripts/live-browser.js`          | groupSiblingRows, parseManualEditRefSegment, escapeRegExp, flushPara, componentModuleCandidates, ... |
| `.agents/skills/impeccable/scripts/modern-screenshot.umd.js` | ue, Ht, Lt                                                                                           |

## Entry Points

- `.agents/skills/impeccable/scripts/live-browser.js::renderMarkdown`

## Connected Communities

- **impeccable/scripts +1 dirs · slice** (21 cross-edges)
- **. +1 dirs · createElement** (5 cross-edges)
- **impeccable/scripts +1 dirs · ne** (5 cross-edges)
- **impeccable/scripts +1 dirs · map** (4 cross-edges)
- **impeccable/scripts +1 dirs · toLowerCase** (2 cross-edges)
- **impeccable/scripts +1 dirs · addEventListener** (1 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-28")
explore(operation:"context", task:"understand impeccable/scripts +1 dirs · push", format:"gcx")
relations(operation:"usages", target:{symbol:".agents/skills/impeccable/scripts/live-browser.js::renderMarkdown"}, format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
