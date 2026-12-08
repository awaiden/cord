---
name: gortex-1-dirs-handlemanualeditactivity
description: "Work in the . +1 dirs · handleManualEditActivity area — 31 symbols across 2 files (74% cohesion)"
---

# . +1 dirs · handleManualEditActivity

31 symbols | 2 files | 74% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `.agents/skills/impeccable/scripts/live-browser.js`

## Key Files

| File                                                | Symbols                                                                                                                          |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| ``                                                  | isFinite                                                                                                                         |
| `.agents/skills/impeccable/scripts/live-browser.js` | refreshLiveControlsForManualApply, clampVariantIndex, handleManualEditActivity, pendingApplyLabel, resetManualApplyProgress, ... |

## Entry Points

- `.agents/skills/impeccable/scripts/live-browser.js::onPendingPillClick`
- `.agents/skills/impeccable/scripts/live-browser.js::handleManualEditActivity`
- `.agents/skills/impeccable/scripts/live-browser.js::onPendingKeepFixingClick`
- `.agents/skills/impeccable/scripts/live-browser.js::attempt`

## Connected Communities

- **impeccable/scripts +1 dirs · connectSSE** (17 cross-edges)
- **impeccable/scripts +1 dirs · addEventListener** (6 cross-edges)
- **impeccable/scripts +1 dirs · ne** (3 cross-edges)
- **impeccable/scripts +1 dirs · slice** (2 cross-edges)
- **impeccable/scripts +1 dirs · actOnAgentTarget** (2 cross-edges)
- **. +1 dirs · focusSteerChat** (1 cross-edges)
- **. +1 dirs · loadInteractionPrefs** (1 cross-edges)
- **impeccable/scripts · updateGlobalBarState** (1 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-12")
explore(operation:"context", task:"understand . +1 dirs · handleManualEditActivity", format:"gcx")
relations(operation:"usages", target:{symbol:".agents/skills/impeccable/scripts/live-browser.js::onPendingPillClick"}, format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
