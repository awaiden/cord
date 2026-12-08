---
name: gortex-impeccable-scripts-1-dirs-connectsse
description: "Work in the impeccable/scripts +1 dirs · connectSSE area — 169 symbols across 3 files (75% cohesion)"
---

# impeccable/scripts +1 dirs · connectSSE

169 symbols | 3 files | 75% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `.agents/skills/impeccable/scripts/live-browser-session.js`
- `.agents/skills/impeccable/scripts/live-browser.js`

## Key Files

| File                                                        | Symbols                                                                                                                     |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| ``                                                          | replaceChild, log, stringify, querySelector, error, ...                                                                     |
| `.agents/skills/impeccable/scripts/live-browser-session.js` | clearSession                                                                                                                |
| `.agents/skills/impeccable/scripts/live-browser.js`         | completeParameterPublication, maybeShowFirstSaveToast, updateSelectedElement, hideAnnotOverlay, scheduleCyclingBarSync, ... |

## Entry Points

- `.agents/skills/impeccable/scripts/live-browser.js::handleKeyDown`
- `.agents/skills/impeccable/scripts/live-browser.js::handleClick`
- `.agents/skills/impeccable/scripts/live-browser.js::applyEditing`
- `.agents/skills/impeccable/scripts/live-browser.js::connectSSE`
- `.agents/skills/impeccable/scripts/live-browser.js::tick`

## Connected Communities

- **impeccable/scripts +1 dirs · addEventListener** (63 cross-edges)
- **impeccable/scripts +1 dirs · slice** (61 cross-edges)
- **impeccable/scripts +1 dirs · ne** (28 cross-edges)
- **impeccable/scripts +1 dirs · getBoundingClientRect** (19 cross-edges)
- **. +1 dirs · handleManualEditActivity** (16 cross-edges)
- **impeccable/scripts +1 dirs · actOnAgentTarget** (11 cross-edges)
- **impeccable/scripts · mountSvelteComponentVariant** (9 cross-edges)
- **impeccable/scripts +1 dirs · map** (8 cross-edges)
- **impeccable/scripts +1 dirs · toLowerCase** (8 cross-edges)
- **. +1 dirs · ensureAcceptedDomClean** (8 cross-edges)
- **. +1 dirs · focusSteerChat** (7 cross-edges)
- **impeccable/scripts +1 dirs · push** (6 cross-edges)
- **impeccable/scripts · positionParamsPanel** (6 cross-edges)
- **. +1 dirs · createElement** (6 cross-edges)
- **impeccable/scripts +1 dirs · stripManualEditRuntimeState** (6 cross-edges)
- **impeccable/scripts +1 dirs · getElementById** (6 cross-edges)
- **impeccable/scripts +1 dirs · onAnnotDown** (6 cross-edges)
- **impeccable/scripts · startScrollLock** (5 cross-edges)
- **impeccable/scripts · loadSession** (4 cross-edges)
- **. +1 dirs · wrapMixedContentTextNodes** (4 cross-edges)
- **impeccable/scripts · updateGlobalBarState** (3 cross-edges)
- **. +1 dirs · unlockSteerChat** (3 cross-edges)
- **impeccable/scripts · startVoice** (3 cross-edges)
- **. +1 dirs · loadInteractionPrefs** (2 cross-edges)
- **impeccable/scripts +1 dirs · teardown** (2 cross-edges)
- **impeccable/scripts · showShaderOverlay** (2 cross-edges)
- **impeccable/scripts · onNoWrapper** (1 cross-edges)
- **impeccable/scripts · contextElementForManualEdit** (1 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-18")
explore(operation:"context", task:"understand impeccable/scripts +1 dirs · connectSSE", format:"gcx")
relations(operation:"usages", target:{symbol:".agents/skills/impeccable/scripts/live-browser.js::handleKeyDown"}, format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
