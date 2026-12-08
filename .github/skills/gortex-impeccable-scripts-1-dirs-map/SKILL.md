---
name: gortex-impeccable-scripts-1-dirs-map
description: "Work in the impeccable/scripts +1 dirs · map area — 17 symbols across 3 files (45% cohesion)"
---

# impeccable/scripts +1 dirs · map

17 symbols | 3 files | 45% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `.agents/skills/impeccable/scripts/live-browser-dom.js`
- `.agents/skills/impeccable/scripts/live-browser.js`

## Key Files

| File                                                    | Symbols                                                                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| ``                                                      | entries, map, parseFromString                                                                                                  |
| `.agents/skills/impeccable/scripts/live-browser-dom.js` | createLiveBrowserDomHelpers                                                                                                    |
| `.agents/skills/impeccable/scripts/live-browser.js`     | buildSveltePropValuesFromLiveElement, variantParamDecls, humanizeKey, updateVariantStateStylesheet, buildTypographyModels, ... |

## Entry Points

- `.agents/skills/impeccable/scripts/live-browser.js::buildSveltePropValuesV2`

## Connected Communities

- **impeccable/scripts +1 dirs · slice** (10 cross-edges)
- **impeccable/scripts +1 dirs · ne** (9 cross-edges)
- **impeccable/scripts +1 dirs · push** (7 cross-edges)
- **impeccable/scripts +1 dirs · connectSSE** (5 cross-edges)
- **impeccable/scripts +1 dirs · getElementById** (2 cross-edges)
- **. +1 dirs · createElement** (2 cross-edges)
- **impeccable/scripts +1 dirs · toLowerCase** (1 cross-edges)
- **impeccable/scripts +1 dirs · addEventListener** (1 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-27")
explore(operation:"context", task:"understand impeccable/scripts +1 dirs · map", format:"gcx")
relations(operation:"usages", target:{symbol:".agents/skills/impeccable/scripts/live-browser.js::buildSveltePropValuesV2"}, format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
