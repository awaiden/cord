---
name: gortex-middleware-3-dirs
description: "Work in the middleware +3 dirs area — 15 symbols across 5 files (91% cohesion)"
---

# middleware +3 dirs

15 symbols | 5 files | 91% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `server/common/errors.test.ts`
- `server/middleware/auth.test.ts`
- `server/middleware/auth.ts`
- `server/modules/users/users.test.ts`

## Key Files

| File                                 | Symbols                                                            |
| ------------------------------------ | ------------------------------------------------------------------ |
| ``                                   | get, includes                                                      |
| `server/common/errors.test.ts`       | createTestApp, app                                                 |
| `server/middleware/auth.test.ts`     | createTestApp, app, allowedRoles, userRole                         |
| `server/middleware/auth.ts`          | requireRole, OptionalAuthVariables, AuthVariables, UserRole, roles |
| `server/modules/users/users.test.ts` | requireRole, roles                                                 |

## Connected Communities

- **modules/users +4 dirs** (1 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-49")
explore(operation:"context", task:"understand middleware +3 dirs", format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
