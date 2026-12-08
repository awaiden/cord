---
name: gortex-1-dirs-unlocksteerchat
description: "Work in the . +1 dirs · unlockSteerChat area — 17 symbols across 2 files (57% cohesion)"
---

# . +1 dirs · unlockSteerChat

17 symbols | 2 files | 57% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `.agents/skills/impeccable/scripts/live-browser.js`

## Key Files

| File                                                | Symbols                                                                                                            |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| ``                                                  | resolve                                                                                                            |
| `.agents/skills/impeccable/scripts/live-browser.js` | lockSteerChat, loadModernScreenshot, preparePageChatInputForTyping, pageChatExpandedWidth, focusPageChatInput, ... |

## Connected Communities

- **impeccable/scripts +1 dirs · addEventListener** (11 cross-edges)
- **impeccable/scripts +1 dirs · connectSSE** (6 cross-edges)
- **impeccable/scripts +1 dirs · getBoundingClientRect** (2 cross-edges)
- **impeccable/scripts · startVoice** (2 cross-edges)
- **. +1 dirs · focusSteerChat** (2 cross-edges)
- **. +1 dirs · handleManualEditActivity** (1 cross-edges)
- **impeccable/scripts +1 dirs · actOnAgentTarget** (1 cross-edges)
- **impeccable/scripts +1 dirs · slice** (1 cross-edges)
- **impeccable/scripts +1 dirs · stripManualEditRuntimeState** (1 cross-edges)
- **. +1 dirs · createElement** (1 cross-edges)
- **impeccable/scripts · loadSession** (1 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-15")
explore(operation:"context", task:"understand . +1 dirs · unlockSteerChat", format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
