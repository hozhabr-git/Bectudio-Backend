"use client";

import type { ComponentPropsWithoutRef } from "react";
import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";

import { sanitizeAgentOutputText } from "@/lib/ai/agent-output";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/locale-provider";

// Blocks inherit a single document direction so Latin-first Persian headings
// and list items cannot move their markers to the opposite side.
const components = {
  h1: (props: ComponentPropsWithoutRef<"h1">) => (
    <h1
      {...props}
      className="mt-8 mb-3 text-2xl font-semibold tracking-tight text-foreground first:mt-0"
    />
  ),
  h2: (props: ComponentPropsWithoutRef<"h2">) => (
    <h2
      {...props}
      className="mt-7 mb-2.5 text-xl font-semibold tracking-tight text-foreground first:mt-0"
    />
  ),
  h3: (props: ComponentPropsWithoutRef<"h3">) => (
    <h3
      {...props}
      className="mt-6 mb-2 text-lg font-semibold text-foreground first:mt-0"
    />
  ),
  h4: (props: ComponentPropsWithoutRef<"h4">) => (
    <h4
      {...props}
      className="mt-5 mb-2 text-base font-semibold text-foreground first:mt-0"
    />
  ),
  p: (props: ComponentPropsWithoutRef<"p">) => (
    <p {...props} className="my-3 leading-7 text-foreground/90" />
  ),
  ul: (props: ComponentPropsWithoutRef<"ul">) => (
    <ul
      {...props}
      className="my-3 list-outside list-disc space-y-1.5 ps-6 text-foreground/90"
    />
  ),
  ol: (props: ComponentPropsWithoutRef<"ol">) => (
    <ol
      {...props}
      className="my-3 list-outside list-decimal space-y-1.5 ps-6 text-foreground/90"
    />
  ),
  li: (props: ComponentPropsWithoutRef<"li">) => (
    <li {...props} className="leading-7" />
  ),
  a: (props: ComponentPropsWithoutRef<"a">) => (
    <a
      {...props}
      dir="auto"
      style={{ unicodeBidi: "isolate" }}
      className="font-medium text-primary underline underline-offset-2"
      rel="noopener noreferrer"
      target="_blank"
    />
  ),
  strong: (props: ComponentPropsWithoutRef<"strong">) => (
    <strong {...props} className="font-semibold text-foreground" />
  ),
  blockquote: (props: ComponentPropsWithoutRef<"blockquote">) => (
    <blockquote
      {...props}
      className="my-4 border-s-2 border-border ps-4 text-muted-foreground italic"
    />
  ),
  hr: (props: ComponentPropsWithoutRef<"hr">) => (
    <hr {...props} className="my-6 border-border" />
  ),
  code: (props: ComponentPropsWithoutRef<"code">) => (
    <code
      {...props}
      dir="ltr"
      style={{ unicodeBidi: "isolate" }}
      className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.85em]"
    />
  ),
  pre: (props: ComponentPropsWithoutRef<"pre">) => (
    <pre
      dir="ltr"
      {...props}
      className="my-4 overflow-x-auto rounded-lg bg-muted p-4 text-left text-[0.85em]"
    />
  ),
  table: (props: ComponentPropsWithoutRef<"table">) => (
    <div className="my-4 overflow-x-auto">
      <table
        {...props}
        className="w-full border-collapse text-sm [&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_th]:border [&_th]:border-border [&_th]:bg-muted [&_th]:px-3 [&_th]:py-2 [&_th]:text-start [&_th]:font-semibold"
      />
    </div>
  ),
};

export function MarkdownContent({
  markdown,
  className,
}: {
  markdown: string;
  className?: string;
}) {
  const { locale } = useI18n();
  const direction = locale === "fa" || /[\u0600-\u06ff]/u.test(markdown) ? "rtl" : "ltr";
  return (
    <div dir={direction} className={cn("text-start text-[15px]", className)}>
      <ReactMarkdown
        components={components}
        rehypePlugins={[rehypeSanitize]}
        remarkPlugins={[remarkGfm]}
      >
        {sanitizeAgentOutputText(markdown)}
      </ReactMarkdown>
    </div>
  );
}
