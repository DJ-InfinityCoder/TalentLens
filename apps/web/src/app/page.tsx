import Link from "next/link";
import localFont from "next/font/local";
import { Check, ScanSearch } from "lucide-react";
import { LandingHeader, LensGauge, StartScreening } from "./landing-preview";
import "./landing.css";

const manrope = localFont({ src: "./fonts/manrope.ttf", weight: "200 800", display: "swap" });

export default function Home() {
  return (
    <div id="top" className={manrope.className + " tl-home"}>
      <LandingHeader />
      <main>
        <section className="tl-hero">
          <div className="tl-wrap tl-grid">
            <div>
              <span className="tl-pill">
                <ScanSearch size={15} aria-hidden="true" />
                Evidence-led resume screening
              </span>
              <h1>
                <span className="ln"><span>See the</span></span>
                <span className="ln"><span>candidate,</span></span>
                <span className="ln"><span>not the keywords.</span></span>
              </h1>
              <p className="lede">Define what matters for the role, import resumes, and review every recommendation against your approved rubric, with a verified quote behind each score.</p>
              <div className="cta">
                <StartScreening />
                <Link className="tl-btn btn-s" href="#evidence"><i aria-hidden="true" />See a sample review</Link>
              </div>
              <ul className="trust">
                {["Every score traces back to a quoted excerpt", "Each evaluation records its rubric version", "You record the final decision"].map(item =>
                  <li key={item}><Check aria-hidden="true" />{item}</li>
                )}
              </ul>
            </div>
            <LensGauge />
          </div>
        </section>
      </main>
    </div>
  );
}
