"use client";

import { useEffect } from "react";

export type StarMode = "lumiere";

const STORAGE_KEY = "okapi-star-mode";

type Star = {
  id: number;
  x: number;
  y: number;
  size: number;
  delay: number;
  duration: number;
  tone: "blue" | "yellow" | "red";
  spark: boolean;
};

function mulberry32(seed: number) {
  return function next() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildStars(): Star[] {
  const rand = mulberry32(19600630);
  const tones: Star["tone"][] = ["blue", "yellow", "red"];
  return Array.from({ length: 84 }, (_, id) => ({
    id,
    x: rand() * 100,
    y: rand() * 100,
    size: rand() > 0.78 ? 12 + rand() * 8 : 4 + rand() * 6,
    delay: rand() * 4.8,
    duration: 2.2 + rand() * 3.4,
    tone: tones[id % 3],
    spark: rand() > 0.58,
  }));
}

const STARS = buildStars();

function applyMode(mode: StarMode) {
  document.documentElement.dataset.starMode = mode;
}

export function StarField() {
  useEffect(() => {
    applyMode("lumiere");
    window.localStorage.setItem(STORAGE_KEY, "lumiere");
  }, []);

  return (
    <>
      <div className="okapi-starfield" aria-hidden="true">
        {STARS.map((star) => (
          <span
            key={star.id}
            className={`okapi-star okapi-star--${star.tone}${star.spark ? " okapi-star--spark" : ""}`}
            style={{
              left: `${star.x}%`,
              top: `${star.y}%`,
              width: star.size,
              height: star.size,
              animationDelay: `${star.delay}s`,
              animationDuration: `${star.duration}s`,
            }}
          />
        ))}
      </div>
      <p className="okapi-new-year">Happy New Year</p>
    </>
  );
}
