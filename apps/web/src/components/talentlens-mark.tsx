import { useId } from "react";

export function TalentLensMark({ size = 28 }: { size?: number }) {
  const clip = useId();
  return (
    <svg className="talentlens-mark" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <defs><clipPath id={clip}><circle cx="28" cy="28" r="17" /></clipPath></defs>
      <g className="talentlens-ring" fill="none" strokeWidth="5.5">
        <path stroke="#6A9BFE" d="M42.14 13.86A20 20 0 0 0 13.86 42.14" />
        <path stroke="#3074FE" d="M42.14 13.86A20 20 0 0 1 13.86 42.14" />
      </g>
      <g clipPath={`url(#${clip})`}><rect className="talentlens-scan" x="8" y="10" width="40" height="4" rx="2" fill="#6A9BFE" /></g>
      <path d="M19.5 27.5h17M28 27.5v10" fill="none" stroke="#3074FE" strokeWidth="5" strokeLinecap="round" />
      <circle className="talentlens-head" cx="28" cy="19" r="3.8" fill="#6A9BFE" />
      <path d="M43 43l13 13" fill="none" stroke="#3074FE" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}
