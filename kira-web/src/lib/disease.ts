/**
 * Warna per kelas penyakit cabai (5 kelas model ML KIRA).
 * Label bisa datang dari model mentah ("chili_leaf_curl") atau sudah dibersihkan
 * ("Leaf Curl", "Sehat"), jadi pencocokan memakai pola yang sama dengan
 * `recommend()` di app/api/predict/route.ts.
 */

export type DiseaseKey =
  | "healthy"
  | "curl"
  | "spot"
  | "whitefly"
  | "yellowish"
  | "other";

type DiseaseStyle = {
  key: DiseaseKey;
  /** Nama tampil untuk legenda. */
  name: string;
  /** Warna terang untuk digambar di atas foto (kanvas / kotak overlay). */
  hex: string;
  /** Class Tailwind (statis, agar ikut ter-compile) yang mengikuti tema. */
  text: string;
  chip: string;
  dot: string;
};

export const DISEASES: Record<DiseaseKey, DiseaseStyle> = {
  healthy: {
    key: "healthy",
    name: "Sehat",
    hex: "#80ED99",
    text: "text-disease-healthy",
    chip: "border-disease-healthy/30 bg-disease-healthy/15 text-disease-healthy",
    dot: "bg-disease-healthy",
  },
  curl: {
    key: "curl",
    name: "Leaf curl",
    hex: "#F4B942",
    text: "text-disease-curl",
    chip: "border-disease-curl/30 bg-disease-curl/15 text-disease-curl",
    dot: "bg-disease-curl",
  },
  spot: {
    key: "spot",
    name: "Leaf spot",
    hex: "#EF6B57",
    text: "text-disease-spot",
    chip: "border-disease-spot/30 bg-disease-spot/15 text-disease-spot",
    dot: "bg-disease-spot",
  },
  whitefly: {
    key: "whitefly",
    name: "Whitefly",
    hex: "#A78BFA",
    text: "text-disease-whitefly",
    chip: "border-disease-whitefly/30 bg-disease-whitefly/15 text-disease-whitefly",
    dot: "bg-disease-whitefly",
  },
  yellowish: {
    key: "yellowish",
    name: "Yellowish",
    hex: "#FACC15",
    text: "text-disease-yellowish",
    chip: "border-disease-yellowish/30 bg-disease-yellowish/15 text-disease-yellowish",
    dot: "bg-disease-yellowish",
  },
  other: {
    key: "other",
    name: "Lainnya",
    hex: "#0AD1C8",
    text: "text-aqua",
    chip: "border-aqua/30 bg-aqua/15 text-aqua",
    dot: "bg-aqua",
  },
};

/** Urutan tampil di legenda (tanpa "other"). */
export const DISEASE_LEGEND: DiseaseKey[] = [
  "healthy",
  "curl",
  "spot",
  "whitefly",
  "yellowish",
];

export function diseaseKey(label?: string | null): DiseaseKey {
  const v = (label ?? "").toLowerCase();
  if (!v) return "other";
  if (/healthy|sehat/.test(v)) return "healthy";
  if (/whitefly|kutu/.test(v)) return "whitefly";
  if (/yellow|kuning/.test(v)) return "yellowish";
  if (/curl|keriting/.test(v)) return "curl";
  if (/spot|blight|bacterial|bercak/.test(v)) return "spot";
  return "other";
}

export function diseaseStyle(label?: string | null): DiseaseStyle {
  return DISEASES[diseaseKey(label)];
}
