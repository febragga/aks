"use client";

import { useState } from "react";
import { useI18n } from "../../../lib/akg/i18n/provider";
import type { Point2, StructuralSection } from "../../../lib/aks/structural/model";
import { evaluateSection, sectionPropertyPowers, type SectionEvaluation, type SectionProperty } from "../../../lib/aks/structural/sections/engine";
import { getSectionCopy, methodLabels } from "../section-copy";

export type SectionUnit = "mm" | "cm" | "m";
export const sectionLengthScale = { mm: 1000, cm: 100, m: 1 };
const symbols: Record<SectionProperty, string> = {
  area: "A", yc: "yᶜ", zc: "zᶜ", iy: "Iᵧ", iz: "I𝓏", iyz: "Iᵧ𝓏", iyOrigin: "Iᵧ,O", izOrigin: "I𝓏,O", iyzOrigin: "Iᵧ𝓏,O",
  major: "Iₘₐₓ", minor: "Iₘᵢₙ", principalAngle: "θ", wyPlus: "Wᵧ+", wyMinus: "Wᵧ−", wzPlus: "W𝓏+", wzMinus: "W𝓏−",
  radiusY: "iᵧ", radiusZ: "i𝓏", polar: "Iₚ", torsion: "J", warping: "C𝑤", shearY: "Aᵧ", shearZ: "A𝓏",
  shearCenterY: "yₛ", shearCenterZ: "zₛ", plasticY: "Zᵧ", plasticZ: "Z𝓏",
};

export function SectionPreview({ section, unit, rotation = 0, reflected = false, evaluated }: {
  section: StructuralSection; unit: SectionUnit; rotation?: number; reflected?: boolean; evaluated?: SectionEvaluation;
}) {
  const { locale } = useI18n();
  const { copy: c } = getSectionCopy(locale);
  const [visible, setVisible] = useState({ dimensions: true, centroid: true, axes: true, principal: true, insertion: false });
  const result = evaluated ?? evaluateSection(section);
  const format = new Intl.NumberFormat(locale, { maximumSignificantDigits: 5 });
  if (result.status !== "valid" && result.status !== "partial") return null;
  const { outer, holes } = result.contours;
  const origin = section.insertionM ?? result.insertion;
  const profileAngle = section.placement?.rotationRad ?? 0;
  const cos = Math.cos(profileAngle), sin = Math.sin(profileAngle);
  const cRotation = Math.cos(rotation), sRotation = Math.sin(rotation);
  const rotated = ([y, z]: Point2): Point2 => {
    const u = y - origin[0], v = z - origin[1];
    const placedY = (u*cos - v*sin + (section.placement?.originM[0] ?? 0)) * (reflected ? -1 : 1);
    const placedZ = u*sin + v*cos + (section.placement?.originM[1] ?? 0);
    return [placedY*cRotation - placedZ*sRotation, placedY*sRotation + placedZ*cRotation];
  };
  const points = outer.map(rotated);
  const minY = Math.min(...points.map(([y]) => y)), maxY = Math.max(...points.map(([y]) => y));
  const minZ = Math.min(...points.map(([, z]) => z)), maxZ = Math.max(...points.map(([, z]) => z));
  const width = maxY - minY, height = maxZ - minZ;
  const scale = Math.min(184 / width, 132 / height);
  const project = ([y, z]: Point2): Point2 => [124 + (y - (minY + maxY) / 2) * scale, 86 - (z - (minZ + maxZ) / 2) * scale];
  const path = [outer, ...holes].map((loop) => loop.map((point, i) => (i ? "L" : "M") + project(rotated(point)).join(" ")).join(" ") + "Z").join(" ");
  const [cx, cy] = project(rotated(result.centroid));
  const [ox, oy] = project(rotated(section.geometry?.referenceOriginM ?? [0, 0]));
  const [ix, iy] = project([0, 0]);
  const [left, bottom] = project([minY, minZ]);
  const [right, top] = project([maxY, maxZ]);
  const lengthLabel = (value: number) => format.format(value * sectionLengthScale[unit]) + " " + unit;
  const intrinsic = (result.principal?.angleRad ?? 0) + profileAngle;
  const theta = (reflected ? Math.PI - intrinsic : intrinsic) + rotation;
  const axis = (x: number, y: number, theta: number, span: number, name: string) => {
    const u = Math.cos(theta) * span, v = -Math.sin(theta) * span;
    const clamp = (value: number, lower: number, upper: number) => Math.min(upper, Math.max(lower, value));
    return <g>
      <line x1={x-u} y1={y-v} x2={x+u} y2={y+v} />
      <text x={clamp(x+u+3, 8, 241)} y={clamp(y+v-3, 12, 195)}>{name}</text>
    </g>;
  };
  return <div className="aks-section-drawing">
    <svg viewBox="0 0 278 205" role="img" aria-label={c.preview} data-aks-section-preview>
      <path d={path} fillRule="evenodd" className="aks-section-shape" />
      {visible.dimensions && <g className="aks-section-dimension">
        <path d={`M${left} ${bottom+3}V${bottom+19}M${right} ${bottom+3}V${bottom+19}M${left} ${bottom+15}H${right} M${right+3} ${top}H${right+19}M${right+3} ${bottom}H${right+19}M${right+15} ${top}V${bottom}`} />
        <text x={(left+right)/2} y={bottom+29} textAnchor="middle">{lengthLabel(width)}</text>
        <text transform={`translate(${right+27} ${(top+bottom)/2}) rotate(-90)`} textAnchor="middle">{lengthLabel(height)}</text>
      </g>}
      {visible.axes && <g className="aks-section-axis">
        {axis(124, iy, 0, 104, "y")}{axis(ix, 86, Math.PI / 2, 75, "z")}
      </g>}
      {visible.principal && result.principal && <g className="aks-section-axis aks-section-axis--principal">
        {axis(cx, cy, theta, 55, "1")}{axis(cx, cy, theta + Math.PI / 2, 55, "2")}
      </g>}
      {visible.centroid && <circle cx={cx} cy={cy} r="3" className="aks-section-centroid" />}
      {visible.insertion && <g className="aks-section-axis">
        <rect x={ix-4} y={iy-4} width="8" height="8" fill="none" />
        <circle cx={ox} cy={oy} r="5" fill="none" />
      </g>}
    </svg>
    <details className="aks-section-drawing-options">
      <summary>{c.previewOptions}</summary>
      <div>{Object.entries(visible).map(([raw, checked]) => {
        const key = raw as keyof typeof visible;
        return <label key={key}><input type="checkbox" checked={checked} onChange={(event) => setVisible({ ...visible, [key]: event.target.checked })} />{c[key]}</label>;
      })}</div>
    </details>
    {result.approximatedContour && <p className="aks-section-note">{c.chord}</p>}
  </div>;
}

export function SectionPropertyTable({ section, unit, compare, compact = false, evaluated }: {
  section: StructuralSection; unit: SectionUnit; compare?: StructuralSection; compact?: boolean; evaluated?: SectionEvaluation;
}) {
  const { locale } = useI18n();
  const { copy: c, language } = getSectionCopy(locale);
  const evaluation = evaluated ?? evaluateSection(section);
  const computed = "calculated" in evaluation ? evaluation.calculated : undefined;
  const comparison = compare && evaluateSection(compare);
  const compareValues = comparison && "calculated" in comparison ? comparison.calculated : undefined;
  const hasDeclared = Object.values(evaluation.declared).some(({ value }) => value !== null);
  const keys = compact ? ["area", "iy", "iz", "torsion"] as const : Object.keys(symbols) as SectionProperty[];
  const format = new Intl.NumberFormat(locale, { maximumSignificantDigits: 7 });
  const value = (key: SectionProperty, raw: number | null | undefined) => {
    if (raw == null) return c.unavailable;
    const power = sectionPropertyPowers[key];
    if (power === 0) return format.format(raw * 180 / Math.PI) + "°";
    const suffix = ["", "", "²", "³", "⁴", "⁵", "⁶"][power];
    return format.format(raw * sectionLengthScale[unit] ** power) + " " + unit + suffix;
  };
  return <div className="aks-section-properties">
    <table>
      <caption>{c.properties}</caption>
      <thead><tr><th scope="col">{c.properties}</th><th scope="col">{c.calculated}</th>
        {hasDeclared && <><th scope="col">{c.declared}</th>{!compact && <th scope="col">{c.difference}</th>}</>}
        {compare && <th scope="col">{compare.label}</th>}
      </tr></thead>
      <tbody>{keys.map((key) => {
        const calculated = computed?.[key], declared = evaluation.declared[key];
        const difference = calculated?.value != null && declared.value != null ? calculated.value - declared.value : null;
        return <tr key={key}><th scope="row">{symbols[key]}</th>
          <td>{key === "principalAngle" && "principal" in evaluation && !evaluation.principal ? c.isotropic : value(key, calculated?.value)}
            {!compact && calculated && methodLabels[calculated.method] && <small>{methodLabels[calculated.method][language]}</small>}
          </td>
          {hasDeclared && <><td>{value(key, declared.value)}{!compact && methodLabels[declared.method] && <small>{methodLabels[declared.method][language]}</small>}</td>
            {!compact && <td>{difference === null ? "—" : value(key, difference)}</td>}</>}
          {compare && <td>{value(key, compareValues?.[key].value ?? comparison?.declared[key].value)}</td>}
        </tr>;
      })}</tbody>
    </table>
    {!compact && <><p className="aks-section-note">{c.modulus}</p>
      {computed?.torsion.value == null && <p className="aks-section-note">{c.torsionUnavailable}</p>}</>}
  </div>;
}
