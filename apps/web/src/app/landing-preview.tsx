"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { TalentLensMark } from "@/components/talentlens-mark";

const dimensions = [
  { name: "Technical", score: 88, weight: 40, color: "var(--b)", tint: "var(--t1)", quote: "Built the ranking pipeline in Python and PostgreSQL, serving search at scale." },
  { name: "Impact", score: 80, weight: 35, color: "var(--a)", tint: "var(--t2)", quote: "Moved 40 services to Kubernetes and cut deploys from 3 days to 4 hours." },
  { name: "Potential", score: 84, weight: 25, color: "var(--s3)", tint: "var(--t3)", quote: "Mentored six junior engineers and set up the team’s first on-call rotation." },
];

const weightedScore = Math.round(
  dimensions.reduce((total, { score, weight }) => total + score * weight / 100, 0),
);

export function LandingHeader() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    window.addEventListener("scroll", update, { passive: true });
    update();
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <header className={scrolled ? "scrolled" : undefined}>
      <div className="tl-wrap tl-bar">
        <Link className="tl-brand" href="/" aria-label="TalentLens home"><TalentLensMark size={34} />TalentLens</Link>
        <div className="tl-actions">
          <Link className="signin" href="/login">Sign in</Link>
          <Link className="tl-btn btn-p tl-sm" href="/jobs">Start screening</Link>
        </div>
      </div>
    </header>
  );
}

export function StartScreening() {
  return (
    <Link className="tl-btn btn-p" href="/jobs"
      onPointerMove={event => {
        if (event.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const link = event.currentTarget;
        const box = link.getBoundingClientRect();
        const x = ((event.clientX - box.left) / box.width - .5) * 10;
        const y = ((event.clientY - box.top) / box.height - .5) * 8;
        link.style.transform = `translate(${x}px, ${y}px)`;
      }}
      onPointerLeave={event => { event.currentTarget.style.transform = ""; }}
    >Start screening</Link>
  );
}

export function LensGauge() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setActive(index => (index + 1) % dimensions.length), 3600);
    return () => window.clearInterval(timer);
  }, [paused]);

  const radius = 185;
  const circumference = 2 * Math.PI * radius;
  const selected = dimensions[active];

  return (
    <div className="tl-panel" id="evidence" aria-label="Sample candidate evidence"
      onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false); }}>
      <div className="stage">
        <span className="noise n1" aria-hidden="true">synergy</span>
        <span className="noise n2" aria-hidden="true">team player</span>
        <span className="noise n3" aria-hidden="true">results-driven</span>
        <svg viewBox="-10 -10 520 520" aria-hidden="true">
          <g transform="rotate(-99 250 250)">
            {dimensions.map((dimension, index) => {
              const length = circumference * dimension.weight / 100 - 10;
              const start = dimensions.slice(0, index).reduce((sum, item) => sum + item.weight, 0);
              return <circle className="seg" key={dimension.name} cx={250} cy={250} r={radius}
                stroke={active === index ? dimension.color : dimension.tint} strokeWidth={34}
                strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-circumference * start / 100}
                onPointerEnter={() => setActive(index)} onClick={() => setActive(index)} />;
            })}
          </g>
          <path className="tl-handle" d="M394 394L468 468" style={{transform: `rotate(${active % 2 ? -7 : 7}deg)`}} />
        </svg>
        <div className="tl-centre">
          <div className="nm swap" key={selected.name}>{selected.name} · {selected.weight}%</div>
          <div className="sc">{selected.score}</div>
          <div className="q swap" key={selected.quote}>{selected.quote}</div>
          <div className="vf"><Check aria-hidden="true" />Verified in resume</div>
        </div>
      </div>
      <div className="tl-legend" aria-label="Assessment dimensions">
        {dimensions.map((dimension, index) =>
          <button type="button" key={dimension.name} aria-pressed={active === index}
            onClick={() => setActive(index)} onPointerEnter={() => setActive(index)}>
            <i aria-hidden="true" style={{background: dimension.color}} /><b>{dimension.name}</b><span>{dimension.weight}% of score</span>
          </button>
        )}
      </div>
      <div className="tl-total"><span>Weighted score <em>{weightedScore} / 100</em></span><span>Recommend: Shortlist · Decision: Pending</span></div>
    </div>
  );
}
