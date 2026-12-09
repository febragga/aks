import type { StructuralMaterial } from "../model.ts";
import type { MaterialPropertySource } from "./types.ts";

export const materialCatalogVersion = 1;
const sci = "https://steelconstruction.info/topics/design/steel-material-properties";
const aisc = "https://www.aisc.org/globalassets/aisc/research-library/high-strength-steel-report_aisc_adhoctg.pdf#page=19";
const jrc = "https://eurocodes.jrc.ec.europa.eu/sites/default/files/2021-12/handbook3.pdf";
const epd = "https://steelconstruction.info/upload/Wiki-Files/6/64/Bauforumstahl_EPD_2018.pdf#page=3";
const source = (url: string, value: number, unit: string, basis: MaterialPropertySource["basis"], standard: string,
  edition: string, conditions?: string): MaterialPropertySource =>
  ({ method: "catalog", source: url, standard, edition, basis, conditions, original: { value, unit } });
const catalog = (id: string, standard: string, edition: string, source: string) =>
  ({ id: `aks-materials/${materialCatalogVersion}/${id}`, standard, edition, source,
    license: "Factual values from cited public publications. Source publications retain their respective rights." });
const density = source(epd, 7850, "kg/m³", "nominal", "Structural steel EPD", "2018");
const poisson = source(sci, 0.3, "1", "nominal", "EN 1993-1-1", "2005+A1:2014");

export const materialCatalog: readonly StructuralMaterial[] = [
  {
    id: "catalog/a36", label: "ASTM A36", category: "steel", structuralClass: "A36",
    provenance: { origin: "catalog" }, constitutiveModel: "linear-isotropic",
    elastic: { ePa: 200e9, poisson: 0.3 }, strength: { yieldPa: 250e6 }, densityKgM3: 7850,
    catalog: catalog("a36", "ASTM A36 · AISC references", "2010–2019 references", aisc),
    propertySources: {
      ePa: source("https://www.aisc.org/globalassets/continuing-education/ssrc-proceedings/2013/numerical-and-experimental-investigation-on-the-post-buckling-behavior.pdf#page=8",
        200, "GPa", "nominal", "AISC 360", "2010"),
      poisson, densityKgM3: density,
      yieldPa: source(aisc, 250, "MPa", "nominal", "ASTM A36, AISC research report", "2019",
        "Reference grade only. Verify product form and thickness before design."),
    },
  },
  {
    id: "catalog/steel-en", label: "EN 1993 · Steel", category: "steel",
    provenance: { origin: "catalog" }, constitutiveModel: "linear-isotropic",
    elastic: { ePa: 210e9, poisson: 0.3 }, densityKgM3: 7850, thermalExpansionPerK: 12e-6,
    catalog: catalog("steel-en", "EN 1993-1-1", "2005+A1:2014", sci),
    propertySources: {
      ePa: source(sci, 210, "GPa", "nominal", "EN 1993-1-1", "2005+A1:2014"), poisson, densityKgM3: density,
      thermalExpansionPerK: source(sci, 12, "µm/(m·K)", "nominal", "EN 1993-1-1", "2005+A1:2014"),
    },
  },
  {
    id: "catalog/c30", label: "C30/37 · EN 1992", category: "concrete", structuralClass: "C30/37",
    provenance: { origin: "catalog" }, constitutiveModel: "linear-isotropic",
    elastic: { ePa: 33e9, poisson: 0.2 }, strength: { compressionPa: 30e6 }, unitWeightNPerM3: 24e3,
    catalog: catalog("c30", "EN 1992-1-1 · JRC Handbook 3", "2004", jrc),
    propertySources: {
      ePa: source(jrc + "#page=77", 33, "GPa", "mean", "EN 1992-1-1", "2004", "Uncracked secant reference modulus."),
      poisson: source(jrc + "#page=147", 0.2, "1", "nominal", "EN 1992-1-1", "2004", "Uncracked model."),
      compressionPa: source(jrc + "#page=147", 30, "MPa", "characteristic", "EN 1992-1-1", "2004", "Cylinder strength."),
      unitWeightNPerM3: source(jrc + "#page=77", 24, "kN/m³", "nominal", "JRC Handbook 3", "2005",
        "Normal-weight concrete before reinforcement allowance."),
    },
  },
];
