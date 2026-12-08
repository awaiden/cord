---
name: gortex-modules-users-4-dirs
description: "Work in the modules/users +4 dirs area — 16 symbols across 6 files (86% cohesion)"
---

# modules/users +4 dirs

16 symbols | 6 files | 86% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `server/common/errors.ts`
- `server/modules/tasks/tasks.service.ts`
- `server/modules/users/users.schema.ts`
- `server/modules/users/users.service.ts`
- `shared/schemas.ts`

## Key Files

| File                                    | Symbols                                      |
| --------------------------------------- | -------------------------------------------- |
| ``                                      | set                                          |
| `server/common/errors.ts`               | code, constructor, message, NotFoundError    |
| `server/modules/tasks/tasks.service.ts` | tasksService.update, id, task, input, userId |
| `server/modules/users/users.schema.ts`  | UserRoleInput                                |
| `server/modules/users/users.service.ts` | updated, usersService.updateRole, id, role   |
| `shared/schemas.ts`                     | UpdateTaskInput                              |

## How to Explore

```
analyze(operation:"communities", id:"community-46")
explore(operation:"context", task:"understand modules/users +4 dirs", format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
