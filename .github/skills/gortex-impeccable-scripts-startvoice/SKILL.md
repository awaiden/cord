---
name: gortex-impeccable-scripts-startvoice
description: "Work in the impeccable/scripts · startVoice area — 16 symbols across 2 files (61% cohesion)"
---

# impeccable/scripts · startVoice

16 symbols | 2 files | 61% cohesion

## When to Use

Use this skill when working on files in:

- `.agents/skills/impeccable/scripts/live-browser-dom.js`
- `.agents/skills/impeccable/scripts/live-browser.js`

## Key Files

| File                                                    | Symbols                                                                                       |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `.agents/skills/impeccable/scripts/live-browser-dom.js` | stop                                                                                          |
| `.agents/skills/impeccable/scripts/live-browser.js`     | stopVoice, configureVoiceContext, voiceBtn.onClick, finishVoiceSession, voiceBtn.onClick, ... |

## Connected Communities

- **impeccable/scripts +1 dirs · connectSSE** (6 cross-edges)
- **impeccable/scripts +1 dirs · addEventListener** (5 cross-edges)
- **impeccable/scripts +1 dirs · slice** (4 cross-edges)
- **impeccable/scripts +1 dirs · ne** (2 cross-edges)
- **. +1 dirs · unlockSteerChat** (1 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-21")
explore(operation:"context", task:"understand impeccable/scripts · startVoice", format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
