"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, Columns2, History, Inbox, Users } from "lucide-react";

const sections = [
  { slug: "rubric", label: "Rubric", Icon: ClipboardList },
  { slug: "upload", label: "Intake", Icon: Inbox },
  { slug: "results", label: "Candidates", Icon: Users },
  { slug: "compare", label: "Compare", Icon: Columns2 },
  { slug: "audit", label: "Audit trail", Icon: History },
];

export default function Tabs({ id }: { id: string }) {
  const path = usePathname();
  const base = `/jobs/${id}`;
  const section = path.slice(base.length + 1).split("/")[0];

  return (
    <nav className="tabs" aria-label="Job sections">
      {sections.map(({ slug, label, Icon }) => {
        const active = section === slug || (slug === "results" && section === "candidates");
        const href = `${base}/${slug}`;
        return (
          <Link key={slug} href={href} aria-current={active ? (path === href ? "page" : "location") : undefined}>
            <Icon size={15} aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
