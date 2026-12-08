---
name: gortex-impeccable-scripts-1-dirs-slice
description: "Work in the impeccable/scripts +1 dirs · slice area — 89 symbols across 6 files (64% cohesion)"
---

# impeccable/scripts +1 dirs · slice

89 symbols | 6 files | 64% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `.agents/skills/impeccable/scripts/live-browser-dom.js`
- `.agents/skills/impeccable/scripts/live-browser-ignores.js`
- `.agents/skills/impeccable/scripts/live-browser-session.js`
- `.agents/skills/impeccable/scripts/live-browser.js`
- `.agents/skills/impeccable/scripts/modern-screenshot.umd.js`

## Key Files

| File                                                         | Symbols                                                                                                                                              |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| ``                                                           | reduce, getElementsByTagName, values, slice, indexOf, ...                                                                                            |
| `.agents/skills/impeccable/scripts/live-browser-dom.js`      | id8, hasFrameworkHmrOwnership                                                                                                                        |
| `.agents/skills/impeccable/scripts/live-browser-ignores.js`  | resolveDetectIgnores, asArray, normalizeIgnoreRule, addSuffixes, normalizeIgnoreValue, ...                                                           |
| `.agents/skills/impeccable/scripts/live-browser-session.js`  | randomUUID, createLiveBrowserSessionState, isHandled, readHandledIds, safeRemove, ...                                                                |
| `.agents/skills/impeccable/scripts/live-browser.js`          | findAdoptableServerSession, normalizeElementClassName, restoreMixedTextNodeManualEdit, findManualEditRestoreElement, normalizeManualContextText, ... |
| `.agents/skills/impeccable/scripts/modern-screenshot.umd.js` | Ve                                                                                                                                                   |

## Entry Points

- `.agents/skills/impeccable/scripts/live-browser-dom.js::id8`

## Connected Communities

- **impeccable/scripts +1 dirs · push** (18 cross-edges)
- **impeccable/scripts +1 dirs · connectSSE** (17 cross-edges)
- **impeccable/scripts +1 dirs · toLowerCase** (17 cross-edges)
- **impeccable/scripts +1 dirs · ne** (14 cross-edges)
- **impeccable/scripts +1 dirs · map** (10 cross-edges)
- **. +1 dirs · wrapMixedContentTextNodes** (5 cross-edges)
- **. +1 dirs · loadInteractionPrefs** (3 cross-edges)
- **impeccable/scripts +1 dirs · stripManualEditRuntimeState** (2 cross-edges)
- **impeccable/scripts +1 dirs · getElementById** (2 cross-edges)
- **impeccable/scripts · loadSession** (1 cross-edges)
- **impeccable/scripts +1 dirs · getBoundingClientRect** (1 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-9")
explore(operation:"context", task:"understand impeccable/scripts +1 dirs · slice", format:"gcx")
relations(operation:"usages", target:{symbol:".agents/skills/impeccable/scripts/live-browser-dom.js::id8"}, format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
