"use client";

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Accordion } from "radix-ui";
import { cn } from "cn";

// Single-section composition of the shadcn/ui Radix accordion.
export function AccordionSection({ title, icon, children, className }: {
  title: string;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Accordion.Root type="single" collapsible className={cn("workspace-accordion", className)}>
      <Accordion.Item value="section">
        <Accordion.Header>
          <Accordion.Trigger className="secondary workspace-accordion-trigger">
            {icon}
            <span>{title}</span>
            <ChevronDown className="workspace-accordion-chevron" size={16} aria-hidden="true" />
          </Accordion.Trigger>
        </Accordion.Header>
        <Accordion.Content className="workspace-accordion-content">{children}</Accordion.Content>
      </Accordion.Item>
    </Accordion.Root>
  );
}
