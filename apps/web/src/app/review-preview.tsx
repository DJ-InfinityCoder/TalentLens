"use client";

import { Check, FileText, ListChecks, Quote, SlidersHorizontal } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function ReviewPreview() {
  return (
    <section className="landing-preview" aria-label="Sample candidate review">
      <header className="preview-header">
        <span className="preview-icon"><FileText size={19} /></span>
        <div><strong>Candidate review</strong><span>Platform Engineer</span></div>
        <small>Sample review</small>
      </header>
      <div className="preview-candidate">
        <div><span>Candidate</span><strong>C-0001</strong></div>
        <div><span>Recommendation</span><strong className="preview-tier">Shortlist</strong></div>
        <div><span>Score</span><strong>88<small> / 100</small></strong></div>
      </div>
      <Tabs defaultValue="evidence">
        <TabsList aria-label="Sample review details" className="preview-tabs">
          <TabsTrigger value="evidence"><Quote size={15} /> Evidence</TabsTrigger>
          <TabsTrigger value="criteria"><ListChecks size={15} /> Criteria</TabsTrigger>
          <TabsTrigger value="rubric"><SlidersHorizontal size={15} /> Rubric</TabsTrigger>
        </TabsList>
        <TabsContent className="preview-detail" value="evidence">
          <p className="preview-detail-label"><Check size={15} /> Verified resume excerpt</p>
          <blockquote>“Reduced PostgreSQL query latency by 32% using indexed queries.”</blockquote>
          <p>Technical contribution · Database performance</p>
        </TabsContent>
        <TabsContent className="preview-detail" value="criteria">
          <p className="preview-detail-label"><Check size={15} /> Screening criteria</p>
          <dl className="preview-facts"><div><dt>PostgreSQL experience</dt><dd>Pass</dd></div><div><dt>TypeScript experience</dt><dd>Pass</dd></div></dl>
        </TabsContent>
        <TabsContent className="preview-detail" value="rubric">
          <p className="preview-detail-label"><Check size={15} /> Approved rubric · Version 1</p>
          <dl className="preview-facts"><div><dt>Technical</dt><dd>50%</dd></div><div><dt>Impact</dt><dd>30%</dd></div><div><dt>Potential</dt><dd>20%</dd></div></dl>
        </TabsContent>
      </Tabs>
    </section>
  );
}
