import type { StructuralMaterial } from "../model.ts";
import type { MaterialPropertySource } from "./types.ts";

export const materialCatalogVersion = 2;
const sci = "https://steelconstruction.info/topics/design/steel-material-properties";
const aisc = "https://www.aisc.org/globalassets/aisc/research-library/high-strength-steel-report_aisc_adhoctg.pdf#page=19";
const jrc = "https://eurocodes.jrc.ec.europa.eu/sites/default/files/2021-12/handbook3.pdf";
const epd = "https://steelconstruction.info/upload/Wiki-Files/6/64/Bauforumstahl_EPD_2018.pdf#page=3";
const aisc360 = "https://www.aisc.org/globalassets/aisc/publications/standards/a360-16-spec-and-commentary_march-2021.pdf#page=30";
const concreteBr = "https://ikigai.eco.br/download/nbr-6118.pdf";
const steelBr = "https://ojs.revistacontribuciones.com/ojs/index.php/clcs/article/download/14674/8622/42371#page=15";
const gradesBr = "https://cbca-acobrasil.org.br/site/acos-estruturais";
const aluminum = "https://asm.matweb.com/search/SpecificMaterial.asp?bassnum=MA6061T6";
const source = (url: string, value: number, unit: string, basis: MaterialPropertySource["basis"], standard: string,
  edition: string, conditions?: string): MaterialPropertySource =>
  ({ method: "catalog", source: url, standard, edition, basis, conditions, original: { value, unit } });
const catalog = (id: string, standard: string, edition: string, source: string) =>
  ({ id: `aks-materials/${materialCatalogVersion}/${id}`, standard, edition, source,
    license: "Factual values from cited public publications. Source publications retain their respective rights." });
const density = source(epd, 7850, "kg/m³", "nominal", "Structural steel EPD", "2018");
const poisson = source(sci, 0.3, "1", "nominal", "EN 1993-1-1", "2005+A1:2014");

function brazilianConcrete(fck: number): StructuralMaterial {
  const id = "br-c" + fck;
  const standard = "ABNT NBR 6118", edition = "2023";
  const eciMPa = 5600 * Math.sqrt(fck);
  const ecsMPa = Math.min(1, 0.8 + 0.2 * fck / 80) * eciMPa;
  const properties = (page: number, value: number, unit: string, basis: MaterialPropertySource["basis"], conditions?: string) =>
    source(concreteBr + "#page=" + page, value, unit, basis, standard, edition, conditions);
  return {
    id: "catalog/" + id, label: "C" + fck + " · ABNT NBR 6118:2023", structuralClass: "C" + fck, category: "concrete",
    provenance: { origin: "catalog" }, constitutiveModel: "linear-isotropic",
    elastic: { ePa: eciMPa * 1e6, poisson: .2 }, densityKgM3: 2500, thermalExpansionPerK: 1e-5,
    strength: { compressionPa: fck * 1e6 }, catalog: catalog(id, standard, edition, concreteBr + "#page=42"),
    extendedParameters: { secantModulusPa: ecsMPa * 1e6 },
    propertySources: {
      ePa: properties(42, eciMPa, "MPa", "nominal", "Eci · granito/gnaisse · αE = 1 · 28 d"),
      poisson: properties(43, .2, "1", "nominal", "Concrete in the linear range."),
      densityKgM3: properties(41, 2500, "kg/m³", "nominal", "Normal-weight reinforced concrete."),
      thermalExpansionPerK: properties(41, 1e-5, "1/°C", "nominal"),
      compressionPa: properties(41, fck, "MPa", "characteristic", "fck · 28 d"),
    },
    notes: "Eci · αE = 1. Ecs = " + ecsMPa.toFixed(0) + " MPa.",
  };
}

function rebar(grade: 50 | 60, url: string): StructuralMaterial {
  const id = "ca-" + grade;
  return {
    id: "catalog/" + id, label: "CA-" + grade + " · ABNT NBR 7480:2024", category: "reinforcement", structuralClass: "CA-" + grade,
    constitutiveModel: "linear-isotropic", provenance: { origin: "catalog" }, elastic: { ePa: 210e9 },
    strength: { yieldPa: grade * 10e6 }, catalog: catalog(id, "ABNT NBR 7480", "2024", url),
    propertySources: {
      ePa: source(concreteBr + "#page=46", 210, "GPa", "nominal", "ABNT NBR 6118 §8.3.5", "2023"),
      yieldPa: source(url, grade * 10, "MPa", "characteristic", "ABNT NBR 7480", "2024"),
    },
  };
}

export const materialCatalog: readonly StructuralMaterial[] = [
  {
    id: "catalog/a36", label: "ASTM A36", category: "steel", structuralClass: "A36",
    provenance: { origin: "catalog" }, constitutiveModel: "linear-isotropic",
    elastic: { ePa: 200e9, gPa: 77.2e9 }, strength: { yieldPa: 250e6 },
    catalog: catalog("a36", "ASTM A36 · AISC references", "2010–2019 references", aisc),
    propertySources: {
      ePa: source("https://www.aisc.org/globalassets/continuing-education/ssrc-proceedings/2013/numerical-and-experimental-investigation-on-the-post-buckling-behavior.pdf#page=8",
        200, "GPa", "nominal", "AISC 360", "2010"),
      gPa: source(aisc360, 77.2, "GPa", "nominal", "AISC 360", "2016"),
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
  ...[25, 30, 40].map(brazilianConcrete),
  {
    id: "catalog/a572-50", label: "ASTM A572 Gr.50 · ABNT NBR 8800:2024", category: "steel", structuralClass: "A572 Gr.50",
    provenance: { origin: "catalog" }, constitutiveModel: "linear-isotropic",
    elastic: { ePa: 200e9, poisson: .3 }, densityKgM3: 7850, thermalExpansionPerK: 12e-6,
    strength: { yieldPa: 345e6, ultimatePa: 450e6 }, catalog: catalog("a572-50", "ABNT NBR 8800", "2024", steelBr),
    propertySources: {
      ePa: source(steelBr, 200, "GPa", "nominal", "ABNT NBR 8800", "2024"),
      poisson: source(steelBr, .3, "1", "nominal", "ABNT NBR 8800", "2024"),
      densityKgM3: source(steelBr, 7850, "kg/m³", "nominal", "ABNT NBR 8800", "2024"),
      thermalExpansionPerK: source(steelBr, 12e-6, "1/°C", "nominal", "ABNT NBR 8800", "2024"),
      yieldPa: source(gradesBr, 345, "MPa", "nominal", "ASTM A572 Gr.50", "CBCA", "Check product form and thickness."),
      ultimatePa: source(gradesBr, 450, "MPa", "nominal", "ASTM A572 Gr.50", "CBCA", "Check product form and thickness."),
    },
  },
  rebar(50, "https://conexao.arcelormittal.com.br/catalogos/vergalhao-arcelormittal-50-s#page=2"),
  rebar(60, "https://mais.gerdau.com.br/produtos/vergalhao-ca-60-gerdau"),
  {
    id: "catalog/al6061", label: "EN AW-6061-T6 · ASM", category: "aluminum", structuralClass: "6061-T6",
    provenance: { origin: "catalog" }, constitutiveModel: "linear-isotropic",
    elastic: { ePa: 68.9e9, poisson: .33 }, densityKgM3: 2700, thermalExpansionPerK: 23.6e-6,
    catalog: catalog("al6061", "ASM / Aluminum Association", "6061-T6/T651", aluminum),
    propertySources: {
      ePa: source(aluminum, 68.9, "GPa", "nominal", "ASM / AA", "6061-T6/T651"),
      poisson: source(aluminum, .33, "1", "nominal", "ASM / AA", "6061-T6/T651"),
      densityKgM3: source(aluminum, 2.7, "g/cm³", "nominal", "ASM / AA", "6061-T6/T651"),
      thermalExpansionPerK: source(aluminum, 23.6, "µm/(m·K)", "mean", "ASM / AA", "6061-T6/T651", "20–100 °C"),
    },
  },
  {
    id: "catalog/timber-c20", label: "Conífera C20 · ABNT NBR 7190-1:2022", category: "timber", structuralClass: "C20",
    provenance: { origin: "catalog" }, constitutiveModel: "linear-orthotropic",
    catalog: catalog("timber-c20", "ABNT NBR 7190-1", "2022",
      "https://periodicoscientificos.itp.ifsp.edu.br/index.php/rbic/pt_BR/article/download/831/417/3244#page=15"),
  },
  {
    id: "catalog/masonry", label: "Alvenaria · ABNT NBR 16868-1:2020", category: "masonry",
    provenance: { origin: "catalog" }, constitutiveModel: "unspecified",
    catalog: catalog("masonry", "ABNT NBR 16868-1", "2020",
      "https://ccb.org.br/site/wp-content/uploads/2024/01/LABORATRIO_MATERIAIS_CONSTRUO_CIVIL-1.pdf#page=6"),
  },
];
