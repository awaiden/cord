---
name: gortex-routes-authenticated-2-dirs
description: "Work in the routes/_authenticated +2 dirs area — 15 symbols across 4 files (91% cohesion)"
---

# routes/_authenticated +2 dirs

15 symbols | 4 files | 91% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `server/common/errors.ts`
- `src/routes/_authenticated/account.tsx`
- `src/routes/_authenticated/dashboard.tsx`

## Key Files

| File                                      | Symbols                                                         |
| ----------------------------------------- | --------------------------------------------------------------- |
| ``                                        | error                                                           |
| `server/common/errors.ts`                 | errorHandler, c, err                                            |
| `src/routes/_authenticated/account.tsx`   | e, handleProfileSubmit, trimmed, e, res, ...                    |
| `src/routes/_authenticated/dashboard.tsx` | deleteTask.onError, err, createTask.onError, toggleTask.onError |

## Connected Communities

- **. +1 dirs · defaultKeyGenerator** (1 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-56")
explore(operation:"context", task:"understand routes/_authenticated +2 dirs", format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
