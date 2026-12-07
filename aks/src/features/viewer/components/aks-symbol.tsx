import type { SVGProps } from "react";

export interface AksSymbolProps extends SVGProps<SVGSVGElement> {
  /**
   * "auto" adapts via currentColor + var(--gg-accent) (Light / Dark / Forced Colors).
   * "light" and "dark" use explicit calibrated mineral-red brand colors.
   * "mono" renders all three elements in currentColor.
   */
  variant?: "auto" | "light" | "dark" | "mono";
  /**
   * "b1" (default) — Triadic Structural Complement (recommended provisional V0.1.0 mark).
   * "a" — Dual Complement (two lateral inverted triangles only).
   */
  proposal?: "b1" | "a";
  /**
   * Uses optically widened joints for 16px or smaller icon applications.
   */
  opticalSmall?: boolean;
}

/**
 * Official Provisional AKS Symbol — Triadic Structural Complement (V0.1.0).
 * Derived parametrically from the external negative space of AKG's approved Seção Triádica
 * (59.99° outer slope, 3.60 u perpendicular joint, exact 52×52 u combined square with AKG).
 * Independent from institutional text/wordmark (wordmark reserved to Fernando Braga).
 */
export function AksSymbol({
  variant = "auto",
  proposal = "b1",
  opticalSmall = false,
  width = 18,
  height = 18,
  ...props
}: AksSymbolProps) {
  const supportFill =
    variant === "light"
      ? "#242627"
      : variant === "dark"
        ? "#F1F1EE"
        : "currentColor";
  const beamFill =
    variant === "light"
      ? "#9E3B3E"
      : variant === "dark"
        ? "#E5B2B3"
        : variant === "mono"
          ? "currentColor"
          : "var(--gg-accent, #9E3B3E)";

  if (proposal === "a") {
    const triFill = variant === "mono" ? "currentColor" : beamFill;
    return (
      <svg
        width={width}
        height={height}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        {...props}
      >
        <polygon points="6,14.65 26.04,14.65 6,49.35" fill={triFill} />
        <polygon points="37.96,14.65 58,14.65 58,49.35" fill={triFill} />
      </svg>
    );
  }

  if (opticalSmall) {
    return (
      <svg
        width={width}
        height={height}
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
        {...props}
      >
        <rect x="1.2" y="2.0" width="13.6" height="2.0" fill={beamFill} />
        <polygon points="1.2,5.2 6.3,5.2 1.2,14.0" fill={supportFill} />
        <polygon points="9.7,5.2 14.8,5.2 14.8,14.0" fill={supportFill} />
      </svg>
    );
  }

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      {...props}
    >
      <rect x="6" y="9.6" width="52" height="6.5" fill={beamFill} />
      <polygon points="6,19.7 26.04,19.7 6,54.4" fill={supportFill} />
      <polygon points="37.96,19.7 58,19.7 58,54.4" fill={supportFill} />
    </svg>
  );
}
