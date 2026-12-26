"use client";

import { useEffect, useRef, useState } from "react";

import { AccountAvatar } from "@/components/ai/account-avatar";
import { AiShell } from "@/components/ai/ai-shell";
import { CameraCapture } from "@/components/ai/camera-capture";
import { compressAvatar, uploadAvatar, useFunzaAccount } from "@/lib/ai/account";
import { fetchProgress, type FunzaProgressView } from "@/lib/ai/progress-client";

export default function ProfilePage() {
  const { account } = useFunzaAccount();
  const fileRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<FunzaProgressView | null>(null);
  const [photoOverride, setPhotoOverride] = useState<typeof account>(null);
  const photoAccount = photoOverride ?? account;
  const [error, setError] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);

  useEffect(() => {
    void fetchProgress().then(setProgress);
  }, []);

  async function onPickPhoto(file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      const photo = await compressAvatar(file);
      const next = await uploadAvatar(photo);
      setPhotoOverride(next);
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photo impossible à enregistrer.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <AiShell>
      <h1 className="text-2xl font-bold">Mon Profil</h1>
      <div className="mt-4 flex items-center gap-4">
        <AccountAvatar account={photoAccount} className="h-16 w-16 rounded-full object-cover" />
        <div>
          <p className="text-sm text-[#6d82a6]">
            {account ? `${account.fullName} · ${account.grade} · ${account.schoolName}` : "Chargement..."}
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            <button type="button" onClick={() => fileRef.current?.click()} className="text-sm font-semibold text-[#1d6bff]">
              {photoAccount?.hasPhoto ? "Changer ma photo" : "Ajouter une photo"}
            </button>
            <button type="button" onClick={() => setCameraOpen(true)} className="text-sm font-semibold text-[#1d6bff]">
              Prendre une photo
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            className="hidden"
            onChange={(event) => void onPickPhoto(event.target.files?.[0])}
          />
          {error ? <p className="mt-1 text-sm text-red-600">{error}</p> : null}
        </div>
      </div>
      <CameraCapture
        open={cameraOpen}
        facing="user"
        title="Prendre ma photo de profil"
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => void onPickPhoto(file)}
      />
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <article className="rounded-2xl bg-[#f4f7fd] px-4 py-3">
          <p className="text-xs text-[#7b8eae]">Progression</p>
          <p className="text-2xl font-black">{progress?.percent ?? 0}%</p>
        </article>
        <article className="rounded-2xl bg-[#f4f7fd] px-4 py-3">
          <p className="text-xs text-[#7b8eae]">Leçons vues</p>
          <p className="text-2xl font-black">{progress?.lessons ?? 0}</p>
        </article>
        <article className="rounded-2xl bg-[#f4f7fd] px-4 py-3">
          <p className="text-xs text-[#7b8eae]">Exercices réussis</p>
          <p className="text-2xl font-black">{progress?.exercises ?? 0}</p>
        </article>
        <article className="rounded-2xl bg-[#f4f7fd] px-4 py-3">
          <p className="text-xs text-[#7b8eae]">Meilleur examen blanc</p>
          <p className="text-2xl font-black">{progress?.examBest === null || progress?.examBest === undefined ? "—" : `${progress.examBest}%`}</p>
        </article>
      </div>
    </AiShell>
  );
}
