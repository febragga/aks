import { evaluateMaterial, sampleStressStrainCurve } from "../../../lib/aks/structural/materials/engine";
import type { evaluateMemberStiffness } from "../../../lib/aks/structural/materials/member";
import { materialPropertyUnits, type MaterialPropertyKey } from "../../../lib/aks/structural/materials/types";
import { convertMaterialValue } from "../../../lib/aks/structural/materials/units";
import type { StructuralMaterial } from "../../../lib/aks/structural/model";
import { materialCopy, materialLanguage, materialSymbols } from "../material-copy";
import { diagnosticCopy } from "../structural-copy";

export const materialKeys = Object.keys(materialSymbols) as MaterialPropertyKey[];
export const defaultMaterialUnits = Object.fromEntries(materialKeys.map((key) => {
  const unit = materialPropertyUnits[key];
  return [key, unit === "Pa" ? "MPa" : unit === "N/m³" ? "kN/m³" : unit === "1/K" ? "µm/(m·K)" : unit];
})) as Record<MaterialPropertyKey, string>;

export function formatMaterialProperty(key: MaterialPropertyKey, value: number | undefined, unit: string, locale: string) {
  const converted = value === undefined ? null : convertMaterialValue(key, value, materialPropertyUnits[key], unit);
  return converted === null ? "—" : new Intl.NumberFormat(locale, { maximumSignificantDigits: 7 }).format(converted);
}

export function MaterialProperties({ material, comparison, units, locale }: {
  material: StructuralMaterial; comparison?: StructuralMaterial; units: Readonly<Record<MaterialPropertyKey, string>>; locale: string;
}) {
  const c = materialCopy(locale);
  const result = evaluateMaterial(material);
  const other = comparison && evaluateMaterial(comparison);
  const number = new Intl.NumberFormat(locale, { maximumSignificantDigits: 6 });
  const stressUnit = units.ePa;
  const references = [{ label: "fy", stress: result.declared.yieldPa }, { label: "fc", stress: -(result.declared.compressionPa ?? 0) }]
    .filter(({ stress }) => stress !== undefined && Number.isFinite(stress) && stress !== 0);
  const referenceStress = Math.max(0, ...references.map(({ stress }) => Math.abs(stress!)));
  const strain = Math.min(0.002, result.analysis.ePa && referenceStress
    ? 1.25 * (referenceStress / result.analysis.ePa) || 0.002 : 0.002);
  const points = sampleStressStrainCurve(result, strain);
  const plotStress = points && convertMaterialValue("ePa", points[2].stressPa, "Pa", stressUnit);
  const markers = points ? references.flatMap(({ label, stress }) => {
    const ratio = stress! / points[2].stressPa;
    return Math.abs(ratio) <= 1 ? [{ label, y: 73 - 46 * ratio }] : [];
  }) : [];
  const status = [
    [c("elastic"), result.readiness.linearIsotropicElastic], [c("selfWeight"), result.readiness.selfWeight],
    [c("thermal"), result.readiness.thermal], [c("strength"), result.readiness.strengthDeclared],
  ] as const;
  return <>
    <ul className="aks-material-status" aria-label={c("analysis")}>{status.map(([label, available]) =>
      <li key={label}>{label} · {available ? c("available") : c("unavailable")}</li>)}</ul>
    {result.issues.length > 0 && <ul className="aks-material-status" aria-live="polite">{result.issues.map((issue, index) =>
      <li key={index} data-severity={issue.severity}>{issue.property && materialSymbols[issue.property] + " · "}
        {diagnosticCopy[issue.code][materialLanguage(locale)]}
        {issue.relativeDifference !== undefined && " · " + number.format(issue.relativeDifference * 100) + "%"}</li>)}</ul>}
    <div className="aks-material-results"><table className="aks-material-table">
      <thead><tr><th scope="col">{c("property")}</th><th scope="col">{c("declared")}</th><th scope="col">{c("analysis")}</th>
        {other && <th scope="col">{comparison.label}</th>}<th scope="col">{c("source")}</th></tr></thead>
      <tbody>{materialKeys.map((key) => {
        const source = material.propertySources?.[key];
        const declared = result.declared[key], computed = result.analysis[key];
        if (declared === undefined && computed === undefined && other?.declared[key] === undefined && other?.analysis[key] === undefined) return null;
        const show = (value: number | undefined) => formatMaterialProperty(key, value, units[key], locale);
        const baseline = computed ?? declared;
        const alternative = other?.analysis[key] ?? other?.declared[key];
        const delta = alternative !== undefined && baseline !== undefined ? alternative - baseline : undefined;
        return <tr key={key}><th scope="row">{materialSymbols[key]} {units[key] !== "1" && <small>{units[key]}</small>}</th>
          <td>{show(declared)}</td><td>{show(computed)} {computed !== undefined && declared !== computed && <small>{c("derived")}</small>}</td>
          {other && <td>{show(alternative)}{delta !== undefined && Number.isFinite(delta) && <small>Δ {show(delta)}</small>}</td>}
          <td>{source ? <details><summary>{source.method === "catalog" ? c("standard") : source.method === "ifc" ? "IFC" : c("declared")}</summary>
            {source.original && <p>{c("original")} · {number.format(source.original.value)} {source.original.unit}</p>}
            {source.basis && <p>{c(source.basis === "unspecified" ? "unspecifiedBasis" : source.basis)}</p>}
            {source.standard && <p>{source.standard} {source.edition}</p>}
            {source.source && <p>{/^https?:\/\//i.test(source.source)
              ? <a href={source.source} target="_blank" rel="noreferrer">{c("source")}</a> : source.source}</p>}
            {source.conditions && <p>{source.conditions}</p>}
          </details> : declared === undefined ? "—" : c("declared")}</td></tr>;
      })}{result.lambdaPa !== null && <tr><th scope="row">λ <small>{stressUnit}</small></th>
        <td>—</td><td>{formatMaterialProperty("ePa", result.lambdaPa, stressUnit, locale)} <small>{c("derived")}</small></td>
        {other && <td>{formatMaterialProperty("ePa", other.lambdaPa ?? undefined, stressUnit, locale)}</td>}<td>—</td>
      </tr>}</tbody>
    </table>
    <figure className="aks-material-chart">
      {plotStress ? <svg viewBox="0 0 320 148" role="img" aria-label={c("chart") + " · " + c("chartNote")}>
        <path d="M22 73H301 M155 10V134" fill="none" stroke="currentColor" />
        <path d="M43 119L267 27" fill="none" stroke="var(--gg-accent)" strokeWidth="2.5" />
        {markers.map(({ label, y }) => <g key={label}><path d={`M43 ${y}H267`} fill="none" stroke="currentColor" strokeDasharray="3 4" />
          <text x="273" y={y + 4}>{label}</text></g>)}
        <text x="166" y="16">σ ({stressUnit})</text><text x="253" y="89">ε (‰)</text>
        <text x="166" y="26">{number.format(plotStress)}</text><text x="33" y="89">−{number.format(strain * 1000)}</text>
        <text x="268" y="68">{number.format(strain * 1000)}</text><text x="163" y="88">0</text>
      </svg> : <p>{c("chart")} · {c("unavailable")}</p>}
      {plotStress ? <figcaption>{c("chartNote")} {markers.length > 0 && c("plotReferences")}</figcaption> : null}
    </figure></div>
    {(Object.keys(material.declared ?? {}).length > 0 || material.composition || material.ifcAttributes) &&
      <details className="aks-material-evidence"><summary>{c("raw")}</summary>
        {material.composition && <p>{material.composition.root.className} #{material.composition.root.expressId} · {c("unsupported")}</p>}
        <dl>{Object.entries(material.declared ?? {}).map(([label, item]) =>
          <div key={label}><dt>{label}</dt><dd>{number.format(item.value)} {item.unit || c("noUnit")}</dd></div>)}</dl>
        {material.ifcAttributes && <pre>{JSON.stringify(material.ifcAttributes, null, 2)}</pre>}
        {material.composition?.records && <pre>{JSON.stringify(material.composition.records, null, 2)}</pre>}
      </details>}
  </>;
}

const quantities = { eaN: ["EA", "N"], eiyNm2: ["EIy", "N·m²"], eizNm2: ["EIz", "N·m²"], eiyzNm2: ["EIyz", "N·m²"],
  gjNm2: ["GJ", "N·m²"], gayN: ["GAy", "N"], gazN: ["GAz", "N"], massKgPerM: ["m′", "kg/m"], weightNPerM: ["w′", "N/m"],
  massKg: ["m", "kg"], weightN: ["W", "N"] } as const;

export function MemberMechanicalSummary({ values, locale }: { values: ReturnType<typeof evaluateMemberStiffness>; locale: string }) {
  const c = materialCopy(locale);
  const number = new Intl.NumberFormat(locale, { maximumSignificantDigits: 6 });
  return <details className="aks-member-mechanics" open><summary>{c("stiffness")}</summary>
    <dl>{(Object.keys(quantities) as (keyof typeof quantities)[]).map((key) => {
      const value = values[key];
      const [label, unit] = quantities[key];
      return <div key={key}><dt>{label}</dt><dd>{value === null ? c("unavailable") : number.format(value) + " " + unit}</dd></div>;
    })}</dl>
    {values.numericalIssue && <p>{diagnosticCopy["material-numerical-range"][materialLanguage(locale)]}</p>}
  </details>;
}
