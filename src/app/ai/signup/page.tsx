"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";

import { CameraCapture } from "@/components/ai/camera-capture";
import { ACCOUNT_SCHOOLS, compressAvatar, fetchAccount, saveAccount } from "@/lib/ai/account";
import type { AiRole } from "@/lib/ai/types";

const ROLES: Array<{ id: AiRole; label: string }> = [
  { id: "student", label: "Élève" },
  { id: "teacher", label: "Enseignant" },
  { id: "parent", label: "Parent" },
  { id: "director", label: "Direction" },
];

const GRADES = ["5e Primaire", "6e Primaire", "1e Secondaire", "2e Secondaire", "3e Secondaire", "4e Secondaire", "5e Secondaire", "6e Secondaire"];

export default function SignupPage() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<AiRole>("student");
  const [schools, setSchools] = useState(ACCOUNT_SCHOOLS.map((school) => ({ ...school })));
  const [schoolId, setSchoolId] = useState(ACCOUNT_SCHOOLS[1].id);
  const [grade, setGrade] = useState("5e Secondaire");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  useEffect(() => {
    fetchAccount().then((account) => {
      if (!account) return;
      router.replace(account.status === "active" ? "/ai" : "/ai/attente");
    });
  }, [router]);

  useEffect(() => {
    fetch("/api/account/schools")
      .then((response) => response.json())
      .then((data: { schools?: Array<{ id: string; name: string; city: string }> }) => {
        if (!data.schools?.length) return;
        setSchools(data.schools);
        setSchoolId((current) => (data.schools?.some((school) => school.id === current) ? current : data.schools![0].id));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  async function onPickPhoto(file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      const next = await compressAvatar(file);
      setPhoto(next);
      setPreview((current) => {
        if (current) URL.revokeObjectURL(current);
        return URL.createObjectURL(next);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photo illisible.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const name = fullName.trim();
    if (name.length < 2) {
      setError("Indique ton nom pour créer le compte.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const account = await saveAccount({
        fullName: name,
        role,
        schoolId,
        grade,
        photo,
      });
      router.push(account.status === "active" ? "/ai" : "/ai/attente");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Création du compte impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="funza-auth flex min-h-screen items-center justify-center px-4 py-8">
      <form onSubmit={onSubmit} className="funza-auth-card w-full max-w-md rounded-[28px] bg-white p-8">
        <img src="/ai/logo.png" alt="FUNZA AI" className="funza-logo-float mx-auto h-16 w-auto object-contain" />
        <h1 className="mt-4 text-3xl font-bold text-[#16325c]">Créer mon compte</h1>
        <p className="mt-2 text-sm text-[#6d82a6]">
          Pas de code SMS. MMC SARL valide ensuite l’accès depuis le tableau de bord.
        </p>

        <div className="mt-6 flex items-center gap-4">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="relative h-20 w-20 overflow-hidden rounded-full bg-[#f4f7fd] ring-1 ring-[#e1e8f5]"
            aria-label="Ajouter une photo"
          >
            {preview ? (
              <img src={preview} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="text-xs font-semibold text-[#6d82a6]">Photo</span>
            )}
          </button>
          <div>
            <p className="text-sm font-semibold text-[#16325c]">Photo de profil</p>
            <p className="mt-1 text-xs text-[#6d82a6]">Facultatif. Tu peux l’ajouter si tu veux.</p>
            <div className="mt-2 flex gap-3">
              <button type="button" onClick={() => fileRef.current?.click()} className="text-xs font-semibold text-[#1d6bff]">
                {preview ? "Changer la photo" : "Ajouter une photo"}
              </button>
              <button type="button" onClick={() => setCameraOpen(true)} className="text-xs font-semibold text-[#1d6bff]">
                Prendre une photo
              </button>
              {preview ? (
                <button
                  type="button"
                  onClick={() => {
                    setPhoto(null);
                    setPreview((current) => {
                      if (current) URL.revokeObjectURL(current);
                      return "";
                    });
                  }}
                  className="text-xs font-semibold text-[#6d82a6]"
                >
                  Retirer
                </button>
              ) : null}
            </div>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            className="hidden"
            onChange={(event) => void onPickPhoto(event.target.files?.[0])}
          />
        </div>

        <label className="mt-6 block text-xs font-bold uppercase tracking-wide text-[#6d82a6]">Nom complet</label>
        <input
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          placeholder="Ex. Grâce Mutombo"
          className="mt-2 w-full rounded-2xl bg-[#f4f7fd] px-4 py-3 text-sm outline-none"
        />

        <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-[#6d82a6]">Rôle</label>
        <select value={role} onChange={(event) => setRole(event.target.value as AiRole)} className="mt-2 w-full rounded-2xl bg-[#f4f7fd] px-4 py-3 text-sm outline-none">
          {ROLES.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>

        <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-[#6d82a6]">École</label>
        <select value={schoolId} onChange={(event) => setSchoolId(event.target.value)} className="mt-2 w-full rounded-2xl bg-[#f4f7fd] px-4 py-3 text-sm outline-none">
          {schools.map((school) => (
            <option key={school.id} value={school.id}>
              {school.name} · {school.city}
            </option>
          ))}
        </select>

        <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-[#6d82a6]">{role === "teacher" ? "Classe enseignée" : "Classe"}</label>
        <select value={grade} onChange={(event) => setGrade(event.target.value)} className="mt-2 w-full rounded-2xl bg-[#f4f7fd] px-4 py-3 text-sm outline-none">
          {GRADES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        {error ? <p className="mt-3 text-sm font-semibold text-red-600">{error}</p> : null}

        <button type="submit" disabled={busy} className="funza-btn funza-btn-primary mt-6 w-full rounded-2xl py-3 text-sm font-bold text-white disabled:opacity-60">
          {busy ? "Envoi..." : "Demander l’accès MMC"}
        </button>
        <Link href="/ai/login" className="mt-4 block text-center text-sm font-semibold text-[#1d6bff]">
          J’ai déjà un compte · Se connecter
        </Link>
        <Link href="/#funza" className="mt-2 block text-center text-sm text-[#6d82a6]">
          Retour à Okapi
        </Link>
      </form>
      <CameraCapture
        open={cameraOpen}
        facing="user"
        title="Prendre ma photo de profil"
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => void onPickPhoto(file)}
      />
    </div>
  );
}
