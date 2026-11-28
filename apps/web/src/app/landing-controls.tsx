"use client";

import Link from "next/link";
import { Accordion, Dialog } from "radix-ui";
import { ChevronDown, Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const questions = [
  [
    "What kinds of resumes can I import?",
    "Upload PDF and DOCX files individually or in ZIP archives. A CSV or Excel sheet can also link to resumes shared from Google Drive.",
  ],
  [
    "Does TalentLens make hiring decisions?",
    "TalentLens provides a recommendation and the resume excerpts behind it. Recruiters review the evidence and record the final decision.",
  ],
  [
    "Can I customize screening criteria?",
    "Yes. Set required and preferred skills, score weights, and screening criteria for each role. Approval saves a version of the rubric.",
  ],
  [
    "Can I export the review?",
    "Yes. The workspace provides CSV and PDF exports alongside a record of recruiter decisions.",
  ],
];

export function LandingMenu() {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button
          className="landing-menu-trigger"
          variant="outline"
          aria-label="Open navigation"
        >
          <Menu aria-hidden="true" />
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="landing-menu-overlay" />
        <Dialog.Content className="landing-menu-panel">
          <header>
            <Dialog.Title>TalentLens menu</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="outline" aria-label="Close navigation">
                <X aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </header>
          <Dialog.Description className="sr-only">
            Jump to a landing page section or sign in.
          </Dialog.Description>
          <nav aria-label="Mobile navigation">
            {["Features", "Workflow", "Pricing", "FAQ"].map((label) => (
              <Dialog.Close asChild key={label}>
                <a href={`#${label.toLowerCase()}`}>{label}</a>
              </Dialog.Close>
            ))}
            <Dialog.Close asChild>
              <Link href="/login">Sign in</Link>
            </Dialog.Close>
          </nav>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function LandingFaq() {
  return (
    <Accordion.Root type="single" collapsible className="landing-faq">
      {questions.map(([question, answer]) => (
        <Accordion.Item value={question} key={question}>
          <Accordion.Header>
            <Accordion.Trigger>
              {question}
              <ChevronDown size={17} aria-hidden="true" />
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Content className="landing-faq-content">
            <p>{answer}</p>
          </Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}
