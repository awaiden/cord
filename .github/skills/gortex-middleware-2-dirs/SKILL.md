---
name: gortex-middleware-2-dirs
description: "Work in the middleware +2 dirs area — 28 symbols across 4 files (93% cohesion)"
---

# middleware +2 dirs

28 symbols | 4 files | 93% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `server/middleware/rate-limit.test.ts`
- `server/middleware/rate-limit.ts`
- `server/modules/tasks/tasks.service.ts`

## Key Files

| File                                    | Symbols                                      |
| --------------------------------------- | -------------------------------------------- |
| ``                                      | keys, size, delete                           |
| `server/middleware/rate-limit.test.ts`  | keyGenerator, c                              |
| `server/middleware/rate-limit.ts`       | options, now, windowMs, key, maxEntries, ... |
| `server/modules/tasks/tasks.service.ts` | deleted, tasksService.remove, userId, id     |

## Connected Communities

- **modules/users +4 dirs** (1 cross-edges)
- **. +1 dirs · defaultKeyGenerator** (1 cross-edges)
- **middleware +3 dirs** (1 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-42")
explore(operation:"context", task:"understand middleware +2 dirs", format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
