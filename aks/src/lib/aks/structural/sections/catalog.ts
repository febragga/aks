import type { StructuralSection } from "../model.ts";

// Dimensional subset adapted from StructuralCodes.
// Copyright 2023 fib - Fédération Internationale du Béton. Apache-2.0.
// The AKS adaptation selects rows, converts mm to SI, and attaches provenance.
const ipeRows = [
  ["IPE 100", 100, 55, 4.1, 5.7, 7],
  ["IPE 200", 200, 100, 5.6, 8.5, 12],
  ["IPE 300", 300, 150, 7.1, 10.7, 15],
] as const;

export const sectionCatalog: readonly StructuralSection[] = ipeRows.map(([label, h, b, tw, tf, r]) => {
  const id = "fib-euronorm-19-57/" + label.replace(" ", "").toLowerCase();
  return {
    id, label, category: "catalog", profileType: "i", revision: 1,
    provenance: { origin: "catalog", confidence: "verified-data", method: "nominal-dimensions" },
    definition: { family: "i", dimensionsM: { h: h / 1000, b: b / 1000, tw: tw / 1000, tf: tf / 1000, r: r / 1000 } },
    catalog: { id, source: "fib StructuralCodes", edition: "Euronorm 19-57 · StructuralCodes snapshot 2026-12-08",
      url: "https://github.com/fib-international/structuralcodes/blob/main/structuralcodes/geometry/profiles/_ipe.py",
      region: "EU", originalUnits: "mm", license: "Apache-2.0" },
  };
});
