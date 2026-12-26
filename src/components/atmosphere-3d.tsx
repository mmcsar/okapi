import { StarField } from "@/components/star-field";

/** Fond Okapi — ciel, savane et lumières. Aucun clic ici. */
export function Atmosphere3d() {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/home/scene-1600.webp"
        srcSet="/home/scene-960.webp 960w, /home/scene-1600.webp 1600w"
        sizes="100vw"
        alt=""
        aria-hidden="true"
        className="okapi-cinema-poster"
      />
      <div className="okapi-sky-wash" aria-hidden="true" />
      <div className="okapi-3d" aria-hidden="true">
        <span className="okapi-3d-ray" />
        <span className="okapi-3d-mist" />
        <span className="okapi-3d-orb okapi-3d-orb--a" />
        <span className="okapi-3d-orb okapi-3d-orb--b" />
        <span className="okapi-3d-orb okapi-3d-orb--c" />
        <span className="okapi-3d-orb okapi-3d-orb--gold" />
        <span className="okapi-3d-plane" />
      </div>
      <div className="okapi-cinema-vignette" aria-hidden="true" />
      <div className="okapi-cinema-grain" aria-hidden="true" />
      <StarField />
    </>
  );
}
