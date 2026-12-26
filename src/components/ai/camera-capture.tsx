"use client";

import { useEffect, useRef, useState } from "react";

type CameraCaptureProps = {
  open: boolean;
  facing?: "user" | "environment";
  title: string;
  captureLabel?: string;
  onClose: () => void;
  onCapture: (file: File) => void;
};

export function CameraCapture({
  open,
  facing = "environment",
  title,
  captureLabel = "Prendre la photo",
  onClose,
  onCapture,
}: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    async function start() {
      await Promise.resolve();
      if (cancelled) return;
      setError("");
      setReady(false);
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("La caméra n'est pas disponible ici. Tu peux choisir une photo.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setReady(true);
      } catch {
        setError("Autorise la caméra pour prendre une photo, ou choisis une image.");
      }
    }

    void start();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [open, facing]);

  async function capture() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    if (!blob) return;
    onCapture(new File([blob], "photo-funza.jpg", { type: "image/jpeg" }));
    onClose();
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#071a4d]/70 p-4 sm:items-center">
      <div className="w-full max-w-lg overflow-hidden rounded-[28px] bg-white shadow-[0_16px_40px_rgba(16,42,90,0.18)]">
        <div className="flex items-center justify-between px-4 py-3">
          <p className="text-sm font-bold text-[#16325c]">{title}</p>
          <button type="button" onClick={onClose} className="text-xs font-semibold text-[#1d6bff]">
            Fermer
          </button>
        </div>
        <div className="bg-black">
          <video ref={videoRef} playsInline muted autoPlay className="mx-auto max-h-[60vh] w-full object-contain" />
        </div>
        {error ? <p className="px-4 pt-3 text-sm text-red-600">{error}</p> : null}
        <div className="flex flex-wrap gap-2 p-4">
          <button
            type="button"
            onClick={() => void capture()}
            disabled={!ready}
            className="rounded-full bg-[#1d6bff] px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
          >
            {captureLabel}
          </button>
          <button
            type="button"
            onClick={() => fallbackRef.current?.click()}
            className="rounded-full bg-[#eef3fb] px-4 py-2 text-sm font-semibold text-[#1d6bff]"
          >
            Choisir une image
          </button>
        </div>
        <input
          ref={fallbackRef}
          type="file"
          accept="image/*"
          capture={facing === "user" ? "user" : "environment"}
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              onCapture(file);
              onClose();
            }
            event.target.value = "";
          }}
        />
      </div>
    </div>
  );
}
