import { copyFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const rootDir = path.resolve(appDir, "..");

/**
 * OFFICIAL AKG GEOMETRY — Seção Triádica (Triadic Section, V0.15.0)
 * Preserved verbatim from akg-symbol.svg (viewBox 0 0 64 64).
 * DO NOT MODIFY THESE COORDINATES.
 */
const AKG_POLYGONS = {
  leftWing: "30.2,10.1 6,52 20.2,52 30.2,34.7",
  rightWing: "33.8,10.1 33.8,34.7 43.8,52 58,52",
  delta: "32,39.2 24.6,52 39.4,52",
};

/**
 * PARAMETRIC AKS GEOMETRY — Derived strictly from AKG's external negative space.
 * Outer slope of AKG left face: (6, 52) -> (30.2, 10.1)
 *   dx = 24.2, dy = 41.9, theta = 59.9907 deg
 * Official AKG vertical joint width: g = 33.8 - 30.2 = 3.60 u
 * Parallel outward offset by perpendicular distance g = 3.60 u:
 *   dxShift = g / sin(theta) = 4.1573 u -> xLTop = 30.2 - 4.16 = 26.04, xRTop = 33.8 + 4.16 = 37.96
 *   dyShift = g / cos(theta) = 7.1980 u -> yLBot = 52.0 - 7.20 = 44.80
 * Bounding box of AKG: W = 52.0 u (x: 6..58), H = 41.9 u (y: 10.1..52.0)
 * Square completion: deltaH = W - H = 10.1 u; minus horizontal joint g = 3.6 u -> beamH = 6.50 u
 */
const COLORS = {
  inkLight: "#242627",
  inkDark: "#F1F1EE",
  akgLight: "#24668B",
  akgDark: "#B5DAF2",
  aksLight: "#9E3B3E",
  aksDark: "#E5B2B3",
};

// Proposal A — Dual Complement (raw AKG coordinate frame: y in [10.1, 44.8], centered vertically in 64x64 with +4.55 shift for standalone)
const PROP_A_RAW = {
  leftTri: "6,10.1 26.04,10.1 6,44.8",
  rightTri: "37.96,10.1 58,10.1 58,44.8",
};
// Optically centered standalone Proposal A (height = 34.7 u -> top = 14.65, bottom = 49.35)
const PROP_A_CENTERED = {
  leftTri: "6,14.65 26.04,14.65 6,49.35",
  rightTri: "37.96,14.65 58,14.65 58,49.35",
};

// Proposal B1 — Triadic Structural Complement (Exact 52 x 52 Square when combined with AKG translated by +6y)
// Combined square frame: x in [6, 58], y in [6, 58]
//   Beam:      x in [6, 58], y in [6, 12.5]  (h = 6.50 u)
//   Joint:     y in [12.5, 16.1]             (g = 3.60 u)
//   Triangles: y in [16.1, 50.8]             (h = 34.70 u)
//   AKG:       raw AKG polygons translated by (0, +6.0) -> y in [16.1, 58.0]
const PROP_B1_COMBINED = {
  beam: { x: 6, y: 6, width: 52, height: 6.5 },
  leftTri: "6,16.1 26.04,16.1 6,50.8",
  rightTri: "37.96,16.1 58,16.1 58,50.8",
};

// Standalone Proposal B1 — pure vertical centering (+3.6 u) inside 64x64 so margins are top=9.6, bottom=9.6, left=6, right=6
const PROP_B1_STANDALONE = {
  beam: { x: 6, y: 9.6, width: 52, height: 6.5 },
  leftTri: "6,19.7 26.04,19.7 6,54.4",
  rightTri: "37.96,19.7 58,19.7 58,54.4",
};

// Optical variations of Proposal B (Section 8)
const PROP_B2_OPTICAL_BEAM = {
  // Beam thickened optically from 6.5 u to 7.6 u (+1.1 u; combined envelope 52 x 53.1)
  beam: { x: 6, y: 8.5, width: 52, height: 7.6 },
  leftTri: "6,19.7 26.04,19.7 6,54.4",
  rightTri: "37.96,19.7 58,19.7 58,54.4",
};
const PROP_B3_SLENDER_BEAM = {
  // Slender beam 5.4 u (combined envelope 52 x 50.9, refined rectangular)
  beam: { x: 6, y: 10.7, width: 52, height: 5.4 },
  leftTri: "6,19.7 26.04,19.7 6,54.4",
  rightTri: "37.96,19.7 58,19.7 58,54.4",
};
const PROP_B4_INSET_BEAM = {
  // Inset portal beam (x: 10..54, width 44 u, h = 6.5 u) — breaks corner continuity, retained for comparison
  beam: { x: 10, y: 9.6, width: 44, height: 6.5 },
  leftTri: "6,19.7 26.04,19.7 6,54.4",
  rightTri: "37.96,19.7 58,19.7 58,54.4",
};

// Optical small-size version (<= 16 px, viewBox 0 0 16 16) — widened 1.2 px horizontal joint & crisp 2 px beam
const PROP_B1_OPTICAL_16 = {
  beam: { x: 1.2, y: 2.0, width: 13.6, height: 2.0 },
  leftTri: "1.2,5.2 6.3,5.2 1.2,14.0",
  rightTri: "9.7,5.2 14.8,5.2 14.8,14.0",
};

function renderProposalA({ fill, adaptive = false, title = "AKS — Proposal A (Dual Complement)" }) {
  if (adaptive) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="${title}">
  <title>${title}</title>
  <style>
    .aks-tri { fill: ${COLORS.aksLight}; }
    @media (prefers-color-scheme: dark) {
      .aks-tri { fill: ${COLORS.aksDark}; }
    }
  </style>
  <polygon class="aks-tri" points="${PROP_A_CENTERED.leftTri}"/>
  <polygon class="aks-tri" points="${PROP_A_CENTERED.rightTri}"/>
</svg>
`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="${title}">
  <title>${title}</title>
  <polygon points="${PROP_A_CENTERED.leftTri}" fill="${fill}"/>
  <polygon points="${PROP_A_CENTERED.rightTri}" fill="${fill}"/>
</svg>
`;
}

function renderProposalB(
  geom,
  {
    triFill,
    beamFill,
    adaptive = false,
    title = "AKS — Triadic Structural Complement",
    viewBox = "0 0 64 64",
    size = 64,
  }
) {
  const b = geom.beam;
  if (adaptive) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${size}" height="${size}" role="img" aria-label="${title}">
  <title>${title}</title>
  <style>
    .aks-support { fill: ${COLORS.inkLight}; }
    .aks-beam { fill: ${COLORS.aksLight}; }
    @media (prefers-color-scheme: dark) {
      .aks-support { fill: ${COLORS.inkDark}; }
      .aks-beam { fill: ${COLORS.aksDark}; }
    }
  </style>
  <rect class="aks-beam" x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}"/>
  <polygon class="aks-support" points="${geom.leftTri}"/>
  <polygon class="aks-support" points="${geom.rightTri}"/>
</svg>
`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${size}" height="${size}" role="img" aria-label="${title}">
  <title>${title}</title>
  <rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" fill="${beamFill}"/>
  <polygon points="${geom.leftTri}" fill="${triFill}"/>
  <polygon points="${geom.rightTri}" fill="${triFill}"/>
</svg>
`;
}

function renderCombinedRectangular() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="AKG + AKS — Combined Rectangular Envelope (52 x 41.9)">
  <title>AKG + AKS — Combined Rectangular Envelope (Proposal A)</title>
  <style>
    .akg-wing { fill: ${COLORS.inkLight}; }
    .akg-delta { fill: ${COLORS.akgLight}; }
    .aks-tri { fill: ${COLORS.aksLight}; }
    @media (prefers-color-scheme: dark) {
      .akg-wing { fill: ${COLORS.inkDark}; }
      .akg-delta { fill: ${COLORS.akgDark}; }
      .aks-tri { fill: ${COLORS.aksDark}; }
    }
  </style>
  <!-- AKS Proposal A (Dual Complement, raw shared coordinate frame) -->
  <g id="aks-proposal-a">
    <polygon class="aks-tri" points="${PROP_A_RAW.leftTri}"/>
    <polygon class="aks-tri" points="${PROP_A_RAW.rightTri}"/>
  </g>
  <!-- AKG Official Triadic Section (unmodified coordinates) -->
  <g id="akg-original">
    <polygon class="akg-wing" points="${AKG_POLYGONS.leftWing}"/>
    <polygon class="akg-wing" points="${AKG_POLYGONS.rightWing}"/>
    <polygon class="akg-delta" points="${AKG_POLYGONS.delta}"/>
  </g>
</svg>
`;
}

function renderCombinedSquare({ chromatic = false, mono = false } = {}) {
  const b = PROP_B1_COMBINED.beam;
  if (mono) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="AKG + AKS — Combined Square Monochrome (52 x 52)">
  <title>AKG + AKS — Combined Square Monochrome (52 x 52)</title>
  <g id="aks-triadic-complement" fill="currentColor">
    <rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}"/>
    <polygon points="${PROP_B1_COMBINED.leftTri}"/>
    <polygon points="${PROP_B1_COMBINED.rightTri}"/>
  </g>
  <!-- AKG original polygons preserved verbatim under pure vertical centering translation (0, +6) -->
  <g id="akg-original" transform="translate(0 6)" fill="currentColor">
    <polygon points="${AKG_POLYGONS.leftWing}"/>
    <polygon points="${AKG_POLYGONS.rightWing}"/>
    <polygon points="${AKG_POLYGONS.delta}"/>
  </g>
</svg>
`;
  }
  if (chromatic) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="AKG + AKS — Chromatic Complement (Blue + Red Square)">
  <title>AKG (Blue) + AKS (Red) — Combined 52 x 52 Square</title>
  <style>
    .akg { fill: ${COLORS.akgLight}; }
    .aks { fill: ${COLORS.aksLight}; }
    @media (prefers-color-scheme: dark) {
      .akg { fill: ${COLORS.akgDark}; }
      .aks { fill: ${COLORS.aksDark}; }
    }
  </style>
  <g id="aks-triadic-complement" class="aks">
    <rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}"/>
    <polygon points="${PROP_B1_COMBINED.leftTri}"/>
    <polygon points="${PROP_B1_COMBINED.rightTri}"/>
  </g>
  <g id="akg-original" class="akg" transform="translate(0 6)">
    <polygon points="${AKG_POLYGONS.leftWing}"/>
    <polygon points="${AKG_POLYGONS.rightWing}"/>
    <polygon points="${AKG_POLYGONS.delta}"/>
  </g>
</svg>
`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="AKG + AKS — Combined Square Envelope (52 x 52)">
  <title>AKG + AKS — Combined 52 x 52 Square (Triadic Structural Complement)</title>
  <style>
    .ink { fill: ${COLORS.inkLight}; }
    .akg-accent { fill: ${COLORS.akgLight}; }
    .aks-accent { fill: ${COLORS.aksLight}; }
    @media (prefers-color-scheme: dark) {
      .ink { fill: ${COLORS.inkDark}; }
      .akg-accent { fill: ${COLORS.akgDark}; }
      .aks-accent { fill: ${COLORS.aksDark}; }
    }
  </style>
  <g id="aks-triadic-complement">
    <rect class="aks-accent" x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}"/>
    <polygon class="ink" points="${PROP_B1_COMBINED.leftTri}"/>
    <polygon class="ink" points="${PROP_B1_COMBINED.rightTri}"/>
  </g>
  <!-- AKG original polygons preserved verbatim under pure translation (0, +6) -->
  <g id="akg-original" transform="translate(0 6)">
    <polygon class="ink" points="${AKG_POLYGONS.leftWing}"/>
    <polygon class="ink" points="${AKG_POLYGONS.rightWing}"/>
    <polygon class="akg-accent" points="${AKG_POLYGONS.delta}"/>
  </g>
</svg>
`;
}

function renderConstructionGrid() {
  const b = PROP_B1_COMBINED.beam;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 96" width="480" height="384" role="img" aria-label="AKG + AKS — Parametric Construction Grid">
  <title>AKG + AKS — Parametric Construction Grid</title>
  <rect width="120" height="96" fill="#F6F5F1"/>
  <g transform="translate(28 16)">
    <!-- 4-unit architectural grid inside 64x64 frame -->
    <g stroke="#D9D8D3" stroke-width="0.25">
      <rect x="0" y="0" width="64" height="64" fill="#FDFDFB" stroke="#AAA9A1" stroke-width="0.4"/>
      <line x1="6" y1="0" x2="6" y2="64"/>
      <line x1="58" y1="0" x2="58" y2="64"/>
      <line x1="32" y1="0" x2="32" y2="64" stroke-dasharray="1.2 1.2"/>
      <line x1="0" y1="6" x2="64" y2="6"/>
      <line x1="0" y1="12.5" x2="64" y2="12.5"/>
      <line x1="0" y1="16.1" x2="64" y2="16.1"/>
      <line x1="0" y1="58" x2="64" y2="58"/>
    </g>
    <!-- 52 x 52 Square Reference Envelope R -->
    <rect x="6" y="6" width="52" height="52" fill="none" stroke="#9E3B3E" stroke-width="0.45" stroke-dasharray="1.5 1"/>
    <!-- AKG Original Rectangular Envelope (52 x 41.9) -->
    <rect x="6" y="16.1" width="52" height="41.9" fill="none" stroke="#24668B" stroke-width="0.4" stroke-dasharray="1.2 1"/>
    <!-- Parallel diagonal construction lines (59.99 deg) -->
    <line x1="6" y1="58" x2="32" y2="12.98" stroke="#24668B" stroke-width="0.3" stroke-dasharray="1 1"/>
    <line x1="58" y1="58" x2="32" y2="12.98" stroke="#24668B" stroke-width="0.3" stroke-dasharray="1 1"/>
    <!-- AKS Proposal B1 -->
    <rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" fill="#9E3B3E" fill-opacity="0.88"/>
    <polygon points="${PROP_B1_COMBINED.leftTri}" fill="#9E3B3E" fill-opacity="0.24" stroke="#9E3B3E" stroke-width="0.4"/>
    <polygon points="${PROP_B1_COMBINED.rightTri}" fill="#9E3B3E" fill-opacity="0.24" stroke="#9E3B3E" stroke-width="0.4"/>
    <!-- AKG Original (preserved verbatim under translate(0, 6)) -->
    <g transform="translate(0 6)">
      <polygon points="${AKG_POLYGONS.leftWing}" fill="#242627" fill-opacity="0.85"/>
      <polygon points="${AKG_POLYGONS.rightWing}" fill="#242627" fill-opacity="0.85"/>
      <polygon points="${AKG_POLYGONS.delta}" fill="#24668B"/>
    </g>
    <!-- Dimension callouts -->
    <g font-family="ui-monospace, Consolas, monospace" font-size="2.6" fill="#454A4C">
      <line x1="6" y1="61.5" x2="58" y2="61.5" stroke="#454A4C" stroke-width="0.35"/>
      <text x="32" y="63.6" text-anchor="middle">W = 52.00 u</text>
      <line x1="-3.5" y1="6" x2="-3.5" y2="58" stroke="#454A4C" stroke-width="0.35"/>
      <text x="-5.2" y="32" text-anchor="middle" transform="rotate(-90 -5.2 32)">H = 52.00 u (1:1)</text>
      <text x="66.5" y="10.2" fill="#9E3B3E">h_beam = 6.50 u</text>
      <text x="66.5" y="15.1" fill="#616668">g = 3.60 u</text>
      <text x="66.5" y="38.0" fill="#24668B">H_AKG = 41.90 u</text>
      <text x="66.5" y="42.2" fill="#616668">theta = 59.99 deg</text>
    </g>
  </g>
</svg>
`;
}

function renderSideBySide() {
  const b = PROP_B1_STANDALONE.beam;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 72" width="280" height="72" role="img" aria-label="AKG & AKS — Ecosystem Side by Side">
  <title>AKG &amp; AKS — Ecosystem Side by Side</title>
  <style>
    .ink { fill: #242627; }
    .muted { fill: #616668; }
    .akg { fill: #24668B; }
    .aks { fill: #9E3B3E; }
    .div { stroke: #D9D8D3; }
    @media (prefers-color-scheme: dark) {
      .ink { fill: #F1F1EE; }
      .muted { fill: #949897; }
      .akg { fill: #B5DAF2; }
      .aks { fill: #E5B2B3; }
      .div { stroke: #343637; }
    }
  </style>
  <!-- AKG -->
  <g transform="translate(8 4) scale(0.9)">
    <polygon class="ink" points="${AKG_POLYGONS.leftWing}"/>
    <polygon class="ink" points="${AKG_POLYGONS.rightWing}"/>
    <polygon class="akg" points="${AKG_POLYGONS.delta}"/>
  </g>
  <text x="72" y="39" class="ink" font-family="Geist, system-ui, sans-serif" font-size="22" font-weight="650" letter-spacing="-0.6">AKG</text>
  <text x="72" y="53" class="muted" font-family="Geist Mono, ui-monospace, monospace" font-size="7.5">GEOMETRY</text>
  <line x1="138" y1="14" x2="138" y2="58" class="div" stroke-width="1"/>
  <!-- AKS -->
  <g transform="translate(152 4) scale(0.9)">
    <rect class="aks" x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}"/>
    <polygon class="ink" points="${PROP_B1_STANDALONE.leftTri}"/>
    <polygon class="ink" points="${PROP_B1_STANDALONE.rightTri}"/>
  </g>
  <text x="216" y="39" class="ink" font-family="Geist, system-ui, sans-serif" font-size="22" font-weight="650" letter-spacing="-0.6">AKS</text>
  <text x="216" y="53" class="muted" font-family="Geist Mono, ui-monospace, monospace" font-size="7.5">STRUCTURES</text>
</svg>
`;
}

function renderAndroidAdaptive() {
  const b = PROP_B1_STANDALONE.beam;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" width="108" height="108" role="img" aria-label="AKS — Android Adaptive Icon Foreground">
  <title>AKS — Android Adaptive Icon (Triadic Structural Complement)</title>
  <rect width="108" height="108" fill="#0C0D0E"/>
  <g transform="translate(27 27) scale(0.84375)">
    <rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" fill="${COLORS.aksDark}"/>
    <polygon points="${PROP_B1_STANDALONE.leftTri}" fill="${COLORS.inkDark}"/>
    <polygon points="${PROP_B1_STANDALONE.rightTri}" fill="${COLORS.inkDark}"/>
  </g>
</svg>
`;
}

const dirs = [
  path.join(rootDir, "brand", "reference"),
  path.join(rootDir, "brand", "aks", "proposal-a"),
  path.join(rootDir, "brand", "aks", "proposal-b"),
  path.join(rootDir, "brand", "aks", "final"),
  path.join(rootDir, "brand", "ecosystem"),
  path.join(appDir, "public", "brand", "reference"),
  path.join(appDir, "public", "brand", "aks", "proposal-a"),
  path.join(appDir, "public", "brand", "aks", "proposal-b"),
  path.join(appDir, "public", "brand", "aks", "final"),
  path.join(appDir, "public", "brand", "ecosystem"),
];
await Promise.all(dirs.map((d) => mkdir(d, { recursive: true })));

// 1. Preserve official AKG SVG verbatim as reference
const akgSourceSvg = path.join(appDir, "public", "brand", "akg-symbol.svg");
await copyFile(akgSourceSvg, path.join(rootDir, "brand", "reference", "akg-original.svg"));
await copyFile(akgSourceSvg, path.join(appDir, "public", "brand", "reference", "akg-original.svg"));

// 2. Write all AKS and Ecosystem SVGs to both root brand/ and aks/public/brand/
const files = [
  // Proposal A
  ["aks/proposal-a/symbol-color.svg", renderProposalA({ adaptive: true })],
  ["aks/proposal-a/symbol-light.svg", renderProposalA({ fill: COLORS.aksLight })],
  ["aks/proposal-a/symbol-dark.svg", renderProposalA({ fill: COLORS.aksDark })],
  ["aks/proposal-a/symbol-mono-black.svg", renderProposalA({ fill: COLORS.inkLight })],
  ["aks/proposal-a/symbol-mono-white.svg", renderProposalA({ fill: COLORS.inkDark })],

  // Proposal B + optical variations
  ["aks/proposal-b/b1-exact-square.svg", renderProposalB(PROP_B1_STANDALONE, { adaptive: true, title: "AKS — Proposal B1 (Exact Square Complement)" })],
  ["aks/proposal-b/b2-optical-beam.svg", renderProposalB(PROP_B2_OPTICAL_BEAM, { adaptive: true, title: "AKS — Proposal B2 (Optical Beam 7.6u)" })],
  ["aks/proposal-b/b3-slender-beam.svg", renderProposalB(PROP_B3_SLENDER_BEAM, { adaptive: true, title: "AKS — Proposal B3 (Slender Beam 5.4u)" })],
  ["aks/proposal-b/b4-inset-beam.svg", renderProposalB(PROP_B4_INSET_BEAM, { adaptive: true, title: "AKS — Proposal B4 (Inset Portal Beam)" })],
  ["aks/proposal-b/symbol-light.svg", renderProposalB(PROP_B1_STANDALONE, { triFill: COLORS.inkLight, beamFill: COLORS.aksLight })],
  ["aks/proposal-b/symbol-dark.svg", renderProposalB(PROP_B1_STANDALONE, { triFill: COLORS.inkDark, beamFill: COLORS.aksDark })],
  ["aks/proposal-b/symbol-mono-black.svg", renderProposalB(PROP_B1_STANDALONE, { triFill: COLORS.inkLight, beamFill: COLORS.inkLight })],
  ["aks/proposal-b/symbol-mono-white.svg", renderProposalB(PROP_B1_STANDALONE, { triFill: COLORS.inkDark, beamFill: COLORS.inkDark })],
  ["aks/proposal-b/symbol-16px-optical.svg", renderProposalB(PROP_B1_OPTICAL_16, { adaptive: true, viewBox: "0 0 16 16", size: 16, title: "AKS — 16px Optical" })],

  // Final (Provisional V0.1.0 — Proposal B1 Triadic Structural Complement)
  ["aks/final/symbol-color.svg", renderProposalB(PROP_B1_STANDALONE, { adaptive: true })],
  ["aks/final/symbol-light.svg", renderProposalB(PROP_B1_STANDALONE, { triFill: COLORS.inkLight, beamFill: COLORS.aksLight })],
  ["aks/final/symbol-dark.svg", renderProposalB(PROP_B1_STANDALONE, { triFill: COLORS.inkDark, beamFill: COLORS.aksDark })],
  ["aks/final/symbol-mono.svg", renderProposalB(PROP_B1_STANDALONE, { triFill: "currentColor", beamFill: "currentColor" })],
  ["aks/final/favicon.svg", renderProposalB(PROP_B1_STANDALONE, { adaptive: true, title: "AKS" })],
  ["aks/final/android-adaptive.svg", renderAndroidAdaptive()],

  // Ecosystem
  ["ecosystem/combined-rectangular.svg", renderCombinedRectangular()],
  ["ecosystem/combined-square.svg", renderCombinedSquare()],
  ["ecosystem/combined-chromatic.svg", renderCombinedSquare({ chromatic: true })],
  ["ecosystem/combined-monochrome.svg", renderCombinedSquare({ mono: true })],
  ["ecosystem/construction-grid.svg", renderConstructionGrid()],
  ["ecosystem/side-by-side.svg", renderSideBySide()],
];

for (const [relPath, content] of files) {
  await writeFile(path.join(rootDir, "brand", relPath), content, "utf8");
  await writeFile(path.join(appDir, "public", "brand", relPath), content, "utf8");
}

// Update app/icon.svg to AKS adaptive favicon
await writeFile(path.join(appDir, "app", "icon.svg"), renderProposalB(PROP_B1_STANDALONE, { adaptive: true, title: "AKS" }), "utf8");
// Also place convenience top-level aks-symbol.svg in public/brand/
await writeFile(path.join(appDir, "public", "brand", "aks-symbol.svg"), renderProposalB(PROP_B1_STANDALONE, { adaptive: true }), "utf8");

console.log(`Generated ${files.length} AKS/Ecosystem SVG assets in brand/ and aks/public/brand/, plus aks/app/icon.svg.`);
