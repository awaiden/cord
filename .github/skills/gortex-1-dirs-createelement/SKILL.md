---
name: gortex-1-dirs-createelement
description: "Work in the . +1 dirs · createElement area — 30 symbols across 2 files (56% cohesion)"
---

# . +1 dirs · createElement

30 symbols | 2 files | 56% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `.agents/skills/impeccable/scripts/live-browser.js`

## Key Files

| File                                                | Symbols                                                                                                          |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| ``                                                  | charAt, createElement                                                                                            |
| `.agents/skills/impeccable/scripts/live-browser.js` | renderDosDontsCollapsible, renderOverviewCollapsible, buildCollapsible, renderDesignBody, designBtn.onClick, ... |

## Connected Communities

- **impeccable/scripts +1 dirs · addEventListener** (74 cross-edges)
- **impeccable/scripts +1 dirs · push** (9 cross-edges)
- **impeccable/scripts +1 dirs · map** (6 cross-edges)
- **impeccable/scripts +1 dirs · connectSSE** (4 cross-edges)
- **impeccable/scripts +1 dirs · ne** (2 cross-edges)
- **impeccable/scripts +1 dirs · slice** (2 cross-edges)
- **impeccable/scripts +1 dirs · getBoundingClientRect** (1 cross-edges)
- **. +1 dirs · loadInteractionPrefs** (1 cross-edges)
- **impeccable/scripts +1 dirs · actOnAgentTarget** (1 cross-edges)
- **impeccable/scripts · updateGlobalBarState** (1 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-30")
explore(operation:"context", task:"understand . +1 dirs · createElement", format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
