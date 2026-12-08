import type { ReactNode } from "react";

function renderInline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|@[a-zA-Z0-9_]+|#(?:[a-z0-9_-]+))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    key += 1;

    if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={key}
          className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={key} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith("@") || token.startsWith("#")) {
      parts.push(
        <span
          key={key}
          className="rounded bg-primary/15 px-1 py-0.5 font-medium text-primary"
        >
          {token}
        </span>,
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

export function MessageMarkdown({ content }: { content: string }) {
  const blocks = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="min-w-0 max-w-full space-y-1 text-sm leading-relaxed break-words [overflow-wrap:anywhere] text-foreground/95">
      {blocks.map((block, i) => {
        if (block.startsWith("```") && block.endsWith("```")) {
          const inner = block.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, "");
          return (
            <pre
              key={i}
              className="max-w-full overflow-x-auto rounded-md border border-border bg-card p-2.5 font-mono text-xs text-foreground"
            >
              <code>{inner}</code>
            </pre>
          );
        }

        const lines = block.split("\n");
        return lines.map((line, j) => {
          if (!line.trim()) {
            return <div key={`${i}-${j}`} className="h-1" />;
          }
          if (line.startsWith("> ")) {
            return (
              <blockquote
                key={`${i}-${j}`}
                className="border-l-3 border-muted-foreground/50 pl-3 text-muted-foreground"
              >
                {renderInline(line.slice(2))}
              </blockquote>
            );
          }
          return <p key={`${i}-${j}`}>{renderInline(line)}</p>;
        });
      })}
    </div>
  );
}
