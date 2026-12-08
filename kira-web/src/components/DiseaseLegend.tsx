import { DISEASES, DISEASE_LEGEND } from "@/lib/disease";

/** Legenda warna kotak deteksi per kelas penyakit. */
export default function DiseaseLegend({ className = "" }: { className?: string }) {
  return (
    <ul
      aria-label="Legenda warna kelas penyakit"
      className={`flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-mist/65 ${className}`}
    >
      {DISEASE_LEGEND.map((k) => (
        <li key={k} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`size-2.5 rounded-full ${DISEASES[k].dot}`}
          />
          {DISEASES[k].name}
        </li>
      ))}
    </ul>
  );
}
