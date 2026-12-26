"use client";

import Link from "next/link";
import { PointerEvent, useEffect, useRef, useState } from "react";

import type { FunzaDiorama } from "@/components/home/funza-diorama";

const LITE_KEY = "funza-home-lite";
const MIN_FPS = 20;

type NetworkInformation = { saveData?: boolean; effectiveType?: string };

function prefersLiteScene() {
  const saved = window.localStorage.getItem(LITE_KEY);
  if (saved === "1") return true;
  if (saved === "0") return false;
  const nav = navigator as Navigator & { connection?: NetworkInformation; deviceMemory?: number };
  if (nav.connection?.saveData) return true;
  if (nav.connection?.effectiveType && /2g|3g/.test(nav.connection.effectiveType)) return true;
  if (nav.deviceMemory !== undefined && nav.deviceMemory <= 2) return true;
  if (nav.hardwareConcurrency && nav.hardwareConcurrency <= 2) return true;
  return false;
}

const MODULES = [
  { href: "/ai", title: "FUNZA Tuteur", text: "Comprendre et s'exercer." },
  { href: "/ai/teacher", title: "FUNZA Enseignant", text: "Préparer et valider." },
  { href: "/ai/exam", title: "FUNZA Examens", text: "S'entraîner aux examens." },
  { href: "/#dashboard", title: "Tableau FUNZA", text: "Indicateurs dans Okapi." },
];

const ROLES = ["Élève", "Enseignant", "Parent", "Direction"];

function TiltCard({ href, title, text }: { href: string; title: string; text: string }) {
  const ref = useRef<HTMLAnchorElement>(null);

  function onMove(event: PointerEvent<HTMLAnchorElement>) {
    const node = ref.current;
    if (!node) return;
    const box = node.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    node.style.transform = `rotateX(${(-y * 9).toFixed(2)}deg) rotateY(${(x * 12).toFixed(2)}deg) translateZ(18px)`;
  }

  function onLeave() {
    if (ref.current) ref.current.style.transform = "";
  }

  return (
    <Link
      ref={ref}
      href={href}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      className="funza-tilt-card block rounded-[28px] p-6"
    >
      <h2 className="font-[family-name:var(--font-fraunces)] text-2xl text-white">{title}</h2>
      <p className="mt-2 text-sm text-white/65">{text}</p>
    </Link>
  );
}

export function CinematicHome() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dioramaRef = useRef<FunzaDiorama | null>(null);
  const scrollRef = useRef(0);
  const [progress, setProgress] = useState(0);
  const [lite, setLite] = useState<boolean | null>(null);
  const [sceneReady, setSceneReady] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the choice depends on browser-only APIs
    setLite(prefersLiteScene());
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const next = max > 0 ? window.scrollY / max : 0;
      scrollRef.current = next;
      dioramaRef.current?.setScroll(next);
      setProgress(next);
    };
    const onPointer = (event: globalThis.PointerEvent) => {
      dioramaRef.current?.setPointer((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
    };
  }, []);

  useEffect(() => {
    if (lite !== false) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cancelled = false;
    let probe = 0;
    let diorama: FunzaDiorama | null = null;

    import("@/components/home/funza-diorama")
      .then(({ mountFunzaDiorama }) => {
        if (cancelled) return;
        try {
          diorama = mountFunzaDiorama(canvas, { reducedMotion });
        } catch (error) {
          console.error(error);
          setLite(true);
          return;
        }
        dioramaRef.current = diorama;
        diorama.setScroll(scrollRef.current);
        setSceneReady(true);

        let frames = 0;
        let start = 0;
        const measure = (now: number) => {
          if (!start) start = now + 1000;
          if (now >= start) frames += 1;
          if (now - start < 3000) {
            probe = window.requestAnimationFrame(measure);
            return;
          }
          const fps = frames / ((now - start) / 1000);
          const chosen3d = window.localStorage.getItem(LITE_KEY) === "0";
          if (!chosen3d && document.visibilityState === "visible" && fps < MIN_FPS) setLite(true);
        };
        probe = window.requestAnimationFrame(measure);
      })
      .catch((error) => {
        console.error(error);
        if (!cancelled) setLite(true);
      });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(probe);
      diorama?.dispose();
      dioramaRef.current = null;
      setSceneReady(false);
    };
  }, [lite]);

  const toggleLite = () => {
    const next = !lite;
    window.localStorage.setItem(LITE_KEY, next ? "1" : "0");
    setLite(next);
  };

  return (
    <div className="funza-cinema relative min-h-screen overflow-x-hidden text-white">
      <img
        src="/home/scene-1600.webp"
        srcSet="/home/scene-960.webp 960w, /home/scene-1600.webp 1600w"
        sizes="100vw"
        alt=""
        aria-hidden="true"
        fetchPriority="high"
        className="funza-cinema-poster"
        data-hidden={sceneReady ? "true" : undefined}
      />
      <canvas
        ref={canvasRef}
        className="funza-cinema-canvas"
        aria-hidden="true"
        style={{ visibility: lite === false ? "visible" : "hidden" }}
      />
      <div className="funza-cinema-vignette" aria-hidden="true" />
      <div className="funza-cinema-grain" aria-hidden="true" />
      <div className="funza-cinema-progress" aria-hidden="true">
        <span style={{ transform: `scaleX(${progress})` }} />
      </div>

      <header className="fixed inset-x-0 top-0 z-30 border-b border-white/5 bg-[#050b1c]/88 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 sm:px-6">
          <div className="flex items-center gap-3">
            <img src="/ai/logo.png" alt="FUNZA AI" className="h-12 w-auto object-contain drop-shadow-[0_8px_24px_rgba(0,0,0,0.45)]" />
            <p className="font-[family-name:var(--font-fraunces)] text-xl text-white sm:text-2xl">MMC SARL</p>
          </div>
          <div className="flex gap-2">
            <Link href="/ai/signup" className="rounded-full bg-ai px-4 py-2 text-sm font-semibold text-white shadow-[0_10px_30px_rgba(29,107,255,0.35)]">
              Créer mon compte
            </Link>
            <Link href="/school/login" className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/25 backdrop-blur-md">
              Espace école
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        <section className="mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-end px-5 pb-16 pt-28 lg:mx-0 lg:max-w-none lg:justify-start lg:px-[4vw] lg:pb-24 lg:pt-[15vh]">
          <div className="funza-hero-card max-w-[23rem] rounded-[28px] p-6 sm:max-w-md sm:rounded-[32px] sm:p-9 lg:max-w-[35rem] lg:p-11">
            <p className="flex items-center gap-3 whitespace-nowrap text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-[#f5c542] sm:text-[0.7rem] sm:tracking-[0.3em]">
              <span aria-hidden className="h-px w-6 shrink-0 bg-gradient-to-r from-transparent to-[#f5c542] sm:w-8" />
              Éducation intelligente · RDC
            </p>
            <h1 className="funza-hero-title mt-6 font-[family-name:var(--font-fraunces)] text-[clamp(1.6rem,3vw,2.5rem)] font-light italic leading-[1.14] tracking-[-0.01em] text-white lg:whitespace-nowrap">
              <span className="block">
                Un enseignant <span className="funza-gold-text font-normal">augmenté</span>,
              </span>
              <span className="block">
                un élève <span className="funza-gold-text font-normal">accompagné</span>,
              </span>
              <span className="block">
                une école <span className="funza-gold-text font-normal">intelligente</span>.
              </span>
            </h1>
            <div aria-hidden className="mt-7 h-px w-full bg-gradient-to-r from-[#f5c542]/50 via-white/10 to-transparent" />
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/ai/signup" className="funza-gold-button rounded-full px-6 py-3 text-sm font-bold text-[#0b1f4d]">
                Créer mon compte
              </Link>
              <Link
                href="/ai/teacher"
                className="rounded-full border border-white/25 bg-white/5 px-6 py-3 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:border-[#f5c542]/60 hover:bg-white/10"
              >
                Entrer comme enseignant
              </Link>
            </div>
            <div className="mt-9 flex items-center justify-between gap-4">
              <p className="flex items-center gap-3 text-[0.65rem] font-semibold uppercase tracking-[0.32em] text-white/50">
                <span aria-hidden className="funza-scroll-cue" />
                Défiler
              </p>
              {lite !== null && (
                <button
                  type="button"
                  onClick={toggleLite}
                  aria-pressed={lite}
                  className="rounded-full border border-white/15 px-3 py-1.5 text-[0.7rem] font-semibold text-white/60 transition-colors hover:border-[#f5c542]/60 hover:text-white"
                >
                  {lite ? "Activer la 3D" : "Mode léger"}
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="mx-auto flex min-h-[80vh] w-full max-w-6xl flex-col justify-end px-5 py-20 sm:px-6">
          <p className="text-sm font-semibold text-[#f5c542]">La leçon</p>
          <h2 className="mt-3 max-w-xl font-[family-name:var(--font-fraunces)] text-4xl sm:text-5xl">Comprendre avant de décider.</h2>
        </section>

        <section className="mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-center px-5 py-20 sm:px-6">
          <p className="text-sm font-semibold text-[#f5c542]">FUNZA AI</p>
          <h2 className="mt-3 max-w-xl font-[family-name:var(--font-fraunces)] text-4xl sm:text-5xl">Les modules.</h2>
          <div className="funza-tilt-stage mt-10 grid gap-4 md:grid-cols-2">
            {MODULES.map((item) => (
              <TiltCard key={item.href} href={item.href} title={item.title} text={item.text} />
            ))}
          </div>
        </section>

        <section className="mx-auto flex min-h-[80vh] w-full max-w-6xl flex-col items-start justify-center px-5 pb-16 sm:px-6">
          <p className="text-sm font-semibold text-[#f5c542]">MMC SARL · Haut-Katanga</p>
          <h2 className="mt-3 max-w-xl font-[family-name:var(--font-fraunces)] text-4xl sm:text-5xl">L&apos;humain garde la décision.</h2>
          <ul className="mt-8 flex flex-wrap gap-2">
            {ROLES.map((role) => (
              <li key={role} className="rounded-full border border-white/20 bg-white/8 px-4 py-2 text-sm text-white/80 backdrop-blur-md">
                {role}
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/ai/signup" className="rounded-2xl bg-white px-5 py-3 text-sm font-bold text-navy">
              Créer mon compte
            </Link>
            <Link href="/ai" className="rounded-2xl border border-white/30 bg-white/5 px-5 py-3 text-sm font-bold text-white backdrop-blur-md">
              Ouvrir FUNZA Tuteur
            </Link>
          </div>
          <nav className="mt-12 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/45" aria-label="Accès internes">
            <Link href="/mmc" className="hover:text-white/80">
              Super Admin
            </Link>
            <Link href="/ministere" className="hover:text-white/80">
              Ministère
            </Link>
          </nav>
        </section>
      </main>
    </div>
  );
}
