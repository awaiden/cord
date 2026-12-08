---
name: gortex-impeccable-scripts-1-dirs-addeventlistener
description: "Work in the impeccable/scripts +1 dirs · addEventListener area — 117 symbols across 3 files (74% cohesion)"
---

# impeccable/scripts +1 dirs · addEventListener

117 symbols | 3 files | 74% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `.agents/skills/impeccable/scripts/live-browser-dom.js`
- `.agents/skills/impeccable/scripts/live-browser.js`

## Key Files

| File                                                    | Symbols                                                                                                                |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| ``                                                      | toFixed, blur, assign, addEventListener, appendChild, ...                                                              |
| `.agents/skills/impeccable/scripts/live-browser-dom.js` | defangOutsideHandlers, uiAppendStyle                                                                                   |
| `.agents/skills/impeccable/scripts/live-browser.js`     | buildDots, buildConfigureTrailingCluster, syncPageChatExpandedWidth, buildConfigureActionControl, buildCyclingRow, ... |

## Entry Points

- `.agents/skills/impeccable/scripts/live-browser.js::initGlobalBar`
- `.agents/skills/impeccable/scripts/live-browser.js::initPageChat`
- `.agents/skills/impeccable/scripts/live-browser.js::onAnnotMove`
- `.agents/skills/impeccable/scripts/live-browser.js::onAnnotUp`
- `.agents/skills/impeccable/scripts/live-browser.js::buildCyclingRow`

## Connected Communities

- **impeccable/scripts +1 dirs · connectSSE** (38 cross-edges)
- **. +1 dirs · createElement** (28 cross-edges)
- **. +1 dirs · unlockSteerChat** (14 cross-edges)
- **impeccable/scripts +1 dirs · slice** (11 cross-edges)
- **. +1 dirs · focusSteerChat** (10 cross-edges)
- **impeccable/scripts +1 dirs · ne** (9 cross-edges)
- **impeccable/scripts +1 dirs · onAnnotDown** (8 cross-edges)
- **impeccable/scripts +1 dirs · getBoundingClientRect** (5 cross-edges)
- **impeccable/scripts +1 dirs · push** (5 cross-edges)
- **impeccable/scripts +1 dirs · stripManualEditRuntimeState** (5 cross-edges)
- **impeccable/scripts · mountSvelteComponentVariant** (3 cross-edges)
- **impeccable/scripts +1 dirs · toLowerCase** (3 cross-edges)
- **impeccable/scripts +1 dirs · map** (2 cross-edges)
- **impeccable/scripts +1 dirs · teardown** (2 cross-edges)
- **. +1 dirs · handleManualEditActivity** (2 cross-edges)
- **impeccable/scripts · startVoice** (1 cross-edges)
- **impeccable/scripts · updateGlobalBarState** (1 cross-edges)
- **. +1 dirs · wrapMixedContentTextNodes** (1 cross-edges)
- **impeccable/scripts · copyTextViaSelection** (1 cross-edges)
- **impeccable/scripts · count.onClick** (1 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-29")
explore(operation:"context", task:"understand impeccable/scripts +1 dirs · addEventListener", format:"gcx")
relations(operation:"usages", target:{symbol:".agents/skills/impeccable/scripts/live-browser.js::initGlobalBar"}, format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
