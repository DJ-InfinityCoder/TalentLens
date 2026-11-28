"use client";

import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import type { HTMLAttributes, MouseEvent } from "react";

type CardSpotlightProps = HTMLAttributes<HTMLDivElement> & {
  radius?: number;
  color?: string;
};

// Aceternity Card Spotlight, adapted to use the radial highlight without a WebGL canvas.
export function CardSpotlight({
  children,
  radius = 280,
  color = "#35c5b048",
  className = "",
  ...props
}: CardSpotlightProps) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const reducedMotion = useReducedMotion();
  const maskImage = useMotionTemplate`radial-gradient(${radius}px circle at ${x}px ${y}px, white, transparent 80%)`;

  function move(event: MouseEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    x.set(event.clientX - box.left);
    y.set(event.clientY - box.top);
  }

  return (
    <div
      {...props}
      className={`landing-spotlight ${className}`}
      onMouseMove={reducedMotion ? undefined : move}
    >
      {!reducedMotion && (
        <motion.div
          aria-hidden="true"
          className="landing-spotlight-glow"
          style={{ backgroundColor: color, maskImage }}
        />
      )}
      {children}
    </div>
  );
}
