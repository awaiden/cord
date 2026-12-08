---
name: gortex-impeccable-scripts-1-dirs-ne
description: "Work in the impeccable/scripts +1 dirs · ne area — 131 symbols across 4 files (78% cohesion)"
---

# impeccable/scripts +1 dirs · ne

131 symbols | 4 files | 78% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `.agents/skills/impeccable/scripts/impeccable`
- `.agents/skills/impeccable/scripts/live-browser.js`
- `.agents/skills/impeccable/scripts/modern-screenshot.umd.js`

## Key Files

| File                                                         | Symbols                                                                                                                             |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| ``                                                           | has, forEach, from, set, all, ...                                                                                                   |
| `.agents/skills/impeccable/scripts/impeccable`               | fetch_url                                                                                                                           |
| `.agents/skills/impeccable/scripts/live-browser.js`          | clearHandledWrapperReloadStamp, cloneWithoutElements, hideCaptureChromeForShaderProxy, handledWrapperReloadKey, inlineFontUrls, ... |
| `.agents/skills/impeccable/scripts/modern-screenshot.umd.js` | nt, tr, we, warn, $, ...                                                                                                            |

## Entry Points

- `.agents/skills/impeccable/scripts/modern-screenshot.umd.js::u_L726`
- `.agents/skills/impeccable/scripts/modern-screenshot.umd.js::qt`
- `.agents/skills/impeccable/scripts/modern-screenshot.umd.js::Jt`
- `.agents/skills/impeccable/scripts/modern-screenshot.umd.js::Rt`
- `.agents/skills/impeccable/scripts/modern-screenshot.umd.js::ye`

## Connected Communities

- **impeccable/scripts +1 dirs · slice** (44 cross-edges)
- **impeccable/scripts +1 dirs · push** (25 cross-edges)
- **impeccable/scripts +1 dirs · addEventListener** (21 cross-edges)
- **impeccable/scripts +1 dirs · connectSSE** (10 cross-edges)
- **impeccable/scripts +1 dirs · map** (10 cross-edges)
- **impeccable/scripts +1 dirs · actOnAgentTarget** (7 cross-edges)
- **. +1 dirs · createElement** (7 cross-edges)
- **. +1 dirs · ensureAcceptedDomClean** (4 cross-edges)
- **impeccable/scripts +1 dirs · teardown** (4 cross-edges)
- **impeccable/scripts +1 dirs · toLowerCase** (4 cross-edges)
- **. +1 dirs · wrapMixedContentTextNodes** (2 cross-edges)
- **impeccable/scripts +1 dirs · stripManualEditRuntimeState** (2 cross-edges)
- **impeccable/scripts +1 dirs · getBoundingClientRect** (1 cross-edges)
- **impeccable/scripts +1 dirs · getElementById** (1 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-26")
explore(operation:"context", task:"understand impeccable/scripts +1 dirs · ne", format:"gcx")
relations(operation:"usages", target:{symbol:".agents/skills/impeccable/scripts/modern-screenshot.umd.js::u_L726"}, format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
