---
name: gortex-components-ui-6-dirs
description: "Work in the components/ui +6 dirs area — 122 symbols across 19 files (99% cohesion)"
---

# components/ui +6 dirs

122 symbols | 19 files | 99% cohesion

## When to Use

Use this skill when working on files in:

- ``
- `external-call::stdlib:react`
- `src/components/theme-toggle.tsx`
- `src/components/ui/button.tsx`
- `src/components/ui/card.tsx`
- `src/components/ui/input.tsx`
- `src/components/ui/label.tsx`
- `src/components/ui/password-input.tsx`
- `src/components/ui/sonner.tsx`
- `src/components/ui/table.tsx`
- `src/lib/utils.ts`
- `src/routes/__root.tsx`
- `src/routes/_auth/forgot-password.tsx`
- `src/routes/_auth/reset-password.tsx`
- `src/routes/_auth/sign-in.tsx`
- `src/routes/_auth/sign-up.tsx`
- `src/routes/_authenticated/account.tsx`
- `src/routes/_authenticated/dashboard.tsx`
- `src/routes/index.tsx`

## Key Files

| File                                      | Symbols                                                                           |
| ----------------------------------------- | --------------------------------------------------------------------------------- |
| ``                                        | map                                                                               |
| `external-call::stdlib:react`             | react                                                                             |
| `src/components/theme-toggle.tsx`         | setTheme, resolvedTheme, ThemeToggle                                              |
| `src/components/ui/button.tsx`            | Button, buttonVariants                                                            |
| `src/components/ui/card.tsx`              | CardTitle, Card, CardFooter, CardHeader, CardDescription, ...                     |
| `src/components/ui/input.tsx`             | Input                                                                             |
| `src/components/ui/label.tsx`             | Label                                                                             |
| `src/components/ui/password-input.tsx`    | PasswordInput, setVisible, visible                                                |
| `src/components/ui/sonner.tsx`            | Toaster                                                                           |
| `src/components/ui/table.tsx`             | TableHead, TableRow, TableCell, TableBody, TableHeader, ...                       |
| `src/lib/utils.ts`                        | cn, inputs                                                                        |
| `src/routes/__root.tsx`                   | session, RootComponent                                                            |
| `src/routes/_auth/forgot-password.tsx`    | setSent, email, loading, ForgotPasswordPage, handleSubmit, ...                    |
| `src/routes/_auth/reset-password.tsx`     | e, navigate, resetError, token, setNewPassword, ...                               |
| `src/routes/_auth/sign-in.tsx`            | error, password, email, signInError, e, ...                                       |
| `src/routes/_auth/sign-up.tsx`            | password, success, signUpError, setPassword, e, ...                               |
| `src/routes/_authenticated/account.tsx`   | confirmPassword, setCurrentPassword, setSavingPassword, setName, newPassword, ... |
| `src/routes/_authenticated/dashboard.tsx` | cell, session, header, cell, cell, ...                                            |
| `src/routes/index.tsx`                    | helloQuery, Home, session                                                         |

## Entry Points

- `src/routes/_authenticated/dashboard.tsx::DashboardPage`
- `src/routes/_auth/reset-password.tsx::handleSubmit`
- `src/routes/_authenticated/account.tsx::AccountPage`
- `src/routes/_auth/forgot-password.tsx::handleSubmit`
- `src/routes/_auth/sign-in.tsx::handleSubmit`

## Connected Communities

- **routes/\_authenticated +2 dirs** (2 cross-edges)

## How to Explore

```
analyze(operation:"communities", id:"community-55")
explore(operation:"context", task:"understand components/ui +6 dirs", format:"gcx")
relations(operation:"usages", target:{symbol:"src/routes/_authenticated/dashboard.tsx::DashboardPage"}, format:"gcx")
```

_`format: "gcx"` returns the [GCX1 compact wire format](../../docs/wire-format.md) — round-trippable, ~27% fewer tokens than JSON. Drop it for JSON output; agents using `@gortex/wire` or the Go `github.com/gortexhq/gcx-go` package decode either._
