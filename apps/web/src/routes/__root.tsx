import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Outlet, createRootRoute } from "@tanstack/react-router";
import { TanStackDevtools } from "@tanstack/react-devtools";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { ThemeProvider } from "@/components/theme-provider";
import { PwaProvider } from "@/components/pwa/pwa-context";
import { PwaStatusBar } from "@/components/pwa/pwa-status-bar";
import { Toaster } from "@/components/ui/sonner";

import "../styles.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
    },
  },
});

export const Route = createRootRoute({
  component: RootComponent,
  errorComponent: ({ error }) => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-background p-6 text-foreground">
          <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 text-center">
            <h1 className="text-lg font-semibold">You're offline</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              This part of Cord could not be loaded without a connection.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 h-10 w-full rounded-lg bg-primary text-sm font-semibold text-primary-foreground"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-background p-8 text-foreground">
        <div className="mx-auto max-w-2xl rounded-lg border border-destructive/40 bg-destructive/10 p-6">
          <h1 className="text-lg font-semibold text-destructive">Something went wrong</h1>
          <p className="mt-2 font-mono text-sm text-destructive">
            {error instanceof Error ? error.message : String(error)}
          </p>
        </div>
      </div>
    );
  },
});

function RootComponent() {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <PwaProvider>
          <div className="min-h-screen bg-background text-foreground">
            <Outlet />
            <PwaStatusBar />
            <Toaster />
            <TanStackDevtools
              config={{
                position: "bottom-right",
              }}
              plugins={[
                {
                  name: "TanStack Router",
                  render: <TanStackRouterDevtoolsPanel />,
                },
              ]}
            />
          </div>
        </PwaProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
