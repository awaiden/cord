---
name: gortex-impeccable-scripts-1-dirs-actonagenttarget
description: "Work in the impeccable/scripts +1 dirs · actOnAgentTarget area — 25 symbols across 3 files (65% cohesion)"
---

# impeccable/scripts +1 dirs · actOnAgentTarget

25 symbols | 3 files | 65% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `.agents/skills/impeccable/scripts/live-browser.js`
- `.agents/skills/impeccable/scripts/modern-screenshot.umd.js`

## Key Files

| File                                                         | Symbols                                                                                          |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| ``                                                           | then, finally, keys                                                                              |
| `.agents/skills/impeccable/scripts/live-browser.js`          | report, claimAgentTarget, declineAgentTargetBusy, claimAndActOnAgentTarget, noteAgentTarget, ... |
| `.agents/skills/impeccable/scripts/modern-screenshot.umd.js` | Bt, ge, gt                                                                                       |

## Entry Points

- `.agents/skills/impeccable/scripts/live-browser.js::actOnAgentTarget`

## Connected Communities

- **impeccable/scripts +1 dirs · connectSSE** (14 cross-edges)
- **impeccable/scripts +1 dirs · slice** (9 cross-edges)
- **impeccable/scripts +1 dirs · ne** (6 cross-edges)
- **impeccable/scripts +1 dirs · toLowerCase** (3 cross-edges)
- **impeccable/scripts +1 dirs · getBoundingClientRect** (2 cross-edges)
- **impeccable/scripts +1 dirs · onAnnotDown** (1 cross-edges)
- **impeccable/scripts +1 dirs · addEventListener** (1 cross-edges)
- **impeccable/scripts +1 dirs · map** (1 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-11")
explore(operation:"context", task:"understand impeccable/scripts +1 dirs · actOnAgentTarget", format:"gcx")
relations(operation:"usages", target:{symbol:".agents/skills/impeccable/scripts/live-browser.js::actOnAgentTarget"}, format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
