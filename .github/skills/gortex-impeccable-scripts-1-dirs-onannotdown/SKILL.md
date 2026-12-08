---
name: gortex-impeccable-scripts-1-dirs-onannotdown
description: "Work in the impeccable/scripts +1 dirs · onAnnotDown area — 20 symbols across 4 files (64% cohesion)"
---

# impeccable/scripts +1 dirs · onAnnotDown

20 symbols | 4 files | 64% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `.agents/skills/impeccable/scripts/live-browser-dom.js`
- `.agents/skills/impeccable/scripts/live-browser-session.js`
- `.agents/skills/impeccable/scripts/live-browser.js`

## Key Files

| File                                                        | Symbols                                                                                    |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| ``                                                          | splice, dispatchEvent, isInteger                                                           |
| `.agents/skills/impeccable/scripts/live-browser-dom.js`     | watchModalDialogs, syncTopLayerHost, raiseHitModal                                         |
| `.agents/skills/impeccable/scripts/live-browser-session.js` | seedCheckpointRevision                                                                     |
| `.agents/skills/impeccable/scripts/live-browser.js`         | startPlaceholderEdgeResize, cancelEditingPin, localCoords, isRemoveKey, renderAllPins, ... |

## Entry Points

- `.agents/skills/impeccable/scripts/live-browser.js::onAnnotDown`
- `.agents/skills/impeccable/scripts/live-browser-dom.js::watchModalDialogs`
- `.agents/skills/impeccable/scripts/live-browser.js::onAnnotInputKey`

## Connected Communities

- **impeccable/scripts +1 dirs · addEventListener** (7 cross-edges)
- **impeccable/scripts +1 dirs · push** (3 cross-edges)
- **impeccable/scripts +1 dirs · slice** (3 cross-edges)
- **impeccable/scripts +1 dirs · ne** (2 cross-edges)
- **impeccable/scripts +1 dirs · connectSSE** (2 cross-edges)
- **impeccable/scripts +1 dirs · getBoundingClientRect** (2 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-13")
explore(operation:"context", task:"understand impeccable/scripts +1 dirs · onAnnotDown", format:"gcx")
relations(operation:"usages", target:{symbol:".agents/skills/impeccable/scripts/live-browser.js::onAnnotDown"}, format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
