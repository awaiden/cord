---
name: gortex-impeccable-scripts-1-dirs-getboundingclientrect
description: "Work in the impeccable/scripts +1 dirs · getBoundingClientRect area — 37 symbols across 3 files (58% cohesion)"
---

# impeccable/scripts +1 dirs · getBoundingClientRect

37 symbols | 3 files | 58% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `.agents/skills/impeccable/scripts/live-browser-dom.js`
- `.agents/skills/impeccable/scripts/live-browser.js`

## Key Files

| File                                                    | Symbols                                                                                                               |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| ``                                                      | click                                                                                                                 |
| `.agents/skills/impeccable/scripts/live-browser-dom.js` | makeFrozenAnchor, rectIsUsableAnchor, getBoundingClientRect                                                           |
| `.agents/skills/impeccable/scripts/live-browser.js`     | resolveInsertHover, popoverDirection, layoutFlowChildren, shouldShowHighlightTagTooltip, syncEditBadgeHitProxies, ... |

## Entry Points

- `.agents/skills/impeccable/scripts/live-browser.js::handleMouseMove`

## Connected Communities

- **impeccable/scripts +1 dirs · addEventListener** (15 cross-edges)
- **impeccable/scripts +1 dirs · ne** (7 cross-edges)
- **impeccable/scripts +1 dirs · slice** (6 cross-edges)
- **impeccable/scripts +1 dirs · push** (5 cross-edges)
- **. +1 dirs · createElement** (5 cross-edges)
- **impeccable/scripts +1 dirs · connectSSE** (4 cross-edges)
- **impeccable/scripts +1 dirs · map** (4 cross-edges)
- **impeccable/scripts +1 dirs · toLowerCase** (2 cross-edges)
- **. +1 dirs · unlockSteerChat** (1 cross-edges)
- **impeccable/scripts +1 dirs · stripManualEditRuntimeState** (1 cross-edges)
- **impeccable/scripts +1 dirs · onAnnotDown** (1 cross-edges)
- **. +1 dirs · focusSteerChat** (1 cross-edges)
- **. +1 dirs · handleManualEditActivity** (1 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-14")
explore(operation:"context", task:"understand impeccable/scripts +1 dirs · getBoundingClientRect", format:"gcx")
relations(operation:"usages", target:{symbol:".agents/skills/impeccable/scripts/live-browser.js::handleMouseMove"}, format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
