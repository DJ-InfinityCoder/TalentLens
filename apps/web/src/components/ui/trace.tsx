"use client";

import type { ComponentProps, HTMLAttributes } from "react";
import { ChevronRight } from "lucide-react";
import { Collapsible } from "radix-ui";
import { cn } from "cn";

// Trace composition adapted from the shadcn/ui Radix Trace component.
export function Trace(props: ComponentProps<"ul">) {
  return <ul data-slot="trace" {...props} />;
}

export function TraceCollapsible({ children, ...props }: ComponentProps<typeof Collapsible.Root>) {
  return <Collapsible.Root {...props} asChild><li data-slot="trace-collapsible">{children}</li></Collapsible.Root>;
}

export function TraceCollapsibleTrigger({ children, ...props }: ComponentProps<typeof Collapsible.Trigger>) {
  return (
    <Collapsible.Trigger data-slot="trace-trigger" {...props}>
      {children}
      <ChevronRight className="trace-chevron size-3.5 shrink-0" aria-hidden="true" />
    </Collapsible.Trigger>
  );
}

export function TraceIcon(props: ComponentProps<"span">) {
  return <span data-slot="trace-icon" aria-hidden="true" {...props} />;
}

export function TraceTitle(props: ComponentProps<"span">) {
  return <span data-slot="trace-title" {...props} />;
}

export function TraceLine({ className, status, ...props }: HTMLAttributes<HTMLElement> & {
  status?: "done" | "error" | "running" | "pending";
}) {
  if (status) return <li data-slot="trace-step" data-status={status} className={className} {...props} />;
  return <span data-slot="trace-line" className={cn("flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5", className)} {...props} />;
}

export function TraceCollapsibleContent(props: ComponentProps<typeof Collapsible.Content>) {
  return <Collapsible.Content data-slot="trace-content" {...props} />;
}
