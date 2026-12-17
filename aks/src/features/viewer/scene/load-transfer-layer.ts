import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";
import { magnitude } from "../../../lib/aks/structural/geometry.ts";
import type { LoadTransferReport } from "../../../lib/aks/structural/load-transfer/contracts.ts";
import type { PlanarStructuralSurface, Point2, Vector } from "../../../lib/aks/structural/model.ts";
import { surfaceToWorld } from "../../../lib/aks/structural/surfaces/geometry.ts";
import { layerIndex } from "../state/dual-view.ts";
import type { LoadTransferLayerVisibility } from "../state/load-transfer-display.ts";
import { viewPosition } from "./structural-scene.ts";

const TRIBUTARY_PALETTE_LIGHT = ["#9E3B3E", "#2C6E91", "#3B7A57", "#B06D22", "#6A4C93", "#2A7B76"] as const;
const TRIBUTARY_PALETTE_DARK = ["#E5B2B3", "#7CC4EB", "#7ED0A3", "#E8B06B", "#B89EE0", "#6ECDC6"] as const;

function pushArrow(
  positions: number[],
  tip: Vector3,
  dirUnit: Vector3,
  length: number,
) {
  const tail = tip.clone().addScaledVector(dirUnit, -length);
  positions.push(tail.x, tail.y, tail.z, tip.x, tip.y, tip.z);
  const headLen = Math.min(length * 0.28, 0.22);
  const ref = Math.abs(dirUnit.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  const sideA = new Vector3().crossVectors(dirUnit, ref).normalize();
  const sideB = new Vector3().crossVectors(dirUnit, sideA).normalize();
  for (const s of [sideA, sideB]) {
    const fin1 = tip.clone().addScaledVector(dirUnit, -headLen).addScaledVector(s, headLen * 0.45);
    const fin2 = tip.clone().addScaledVector(dirUnit, -headLen).addScaledVector(s, -headLen * 0.45);
    positions.push(tip.x, tip.y, tip.z, fin1.x, fin1.y, fin1.z);
    positions.push(tip.x, tip.y, tip.z, fin2.x, fin2.y, fin2.z);
  }
}

export interface LoadTransferLayerHandle {
  readonly group: Group;
  readonly dispose: () => void;
}

/**
 * Builds Three.js 3D overlays for all 8 independent LTR-15 Load Transfer visualization layers.
 * Derived member loads are rendered with a distinct Mineral-Red/amber palette so they are
 * never confused with authored loads.
 */
export function buildLoadTransferLayer(
  report: LoadTransferReport,
  surfaces: readonly PlanarStructuralSurface[],
  origin: Vector,
  layers: LoadTransferLayerVisibility,
  caseFilter: string | "all",
  dark: boolean,
): LoadTransferLayerHandle {
  const group = new Group();
  group.name = "structural-load-transfer";
  const disposables: { geometry: BufferGeometry; material: MeshBasicMaterial | LineBasicMaterial }[] = [];
  const surfaceById = new Map(surfaces.map((s) => [s.id, s]));
  const palette = dark ? TRIBUTARY_PALETTE_DARK : TRIBUTARY_PALETTE_LIGHT;

  const toView = (world: Vector): Vector3 => {
    const p = viewPosition(world, origin);
    return new Vector3(p[0], p[1], p[2]);
  };
  const toViewDir = (worldDir: Vector): Vector3 => {
    const p = viewPosition(worldDir, [0, 0, 0]);
    const v = new Vector3(p[0], p[1], p[2]);
    return v.lengthSq() > 0 ? v.normalize() : new Vector3(0, -1, 0);
  };
  const surfacePtView = (surface: PlanarStructuralSurface, pt: Point2, liftM = 0.008): Vector3 =>
    toView(surfaceToWorld(surface.frame, pt, liftM));

  const visibleResults = report.results.filter(
    (r) => r.active && (caseFilter === "all" || r.caseId === caseFilter),
  );

  const memberColorMap = new Map<string, string>();
  const colorForMember = (memberId: string): string => {
    const existing = memberColorMap.get(memberId);
    if (existing) return existing;
    const next = palette[memberColorMap.size % palette.length];
    memberColorMap.set(memberId, next);
    return next;
  };

  // Compute global max intensities for clean proportional arrow scaling (no clutter)
  let maxLineNPerM = 0;
  let maxPointN = 0;
  for (const res of visibleResults) {
    for (const eq of res.equivalentMemberLoads) {
      if (eq.startForceNPerM) maxLineNPerM = Math.max(maxLineNPerM, magnitude(eq.startForceNPerM));
      if (eq.endForceNPerM) maxLineNPerM = Math.max(maxLineNPerM, magnitude(eq.endForceNPerM));
      if (eq.pointForceN) maxPointN = Math.max(maxPointN, magnitude(eq.pointForceN));
    }
  }

  const derivedLoadPositions: number[] = [];
  const derivedEnvelopePositions: number[] = [];
  const sourceArrowPositions: number[] = [];
  const spanArrowPositions: number[] = [];
  const supportHighlightPositions: number[] = [];
  const diagMarkerPositions: number[] = [];

  for (const res of visibleResults) {
    const surface = surfaceById.get(res.surfaceId);
    if (!surface) continue;

    // 1. Tributary areas & Unassigned regions (Layers 3 & 7)
    for (const reg of res.tributaryRegions) {
      const isUnassigned = reg.kind === "unassigned";
      if (isUnassigned && !layers.unassignedRegions) continue;
      if (!isUnassigned && !layers.tributaryAreas) continue;
      if (!reg.trianglesLocal.length) continue;

      const verts: number[] = [];
      for (const t of reg.trianglesLocal) {
        const a = surfacePtView(surface, t.a, isUnassigned ? 0.012 : 0.007);
        const b = surfacePtView(surface, t.b, isUnassigned ? 0.012 : 0.007);
        const c = surfacePtView(surface, t.c, isUnassigned ? 0.012 : 0.007);
        verts.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      }
      const geom = new BufferGeometry();
      geom.setAttribute("position", new Float32BufferAttribute(verts, 3));
      const color = isUnassigned
        ? (dark ? "#e89852" : "#b85c14")
        : colorForMember(reg.receiverMemberId ?? "unassigned");
      const mat = new MeshBasicMaterial({
        color,
        side: DoubleSide,
        transparent: true,
        opacity: isUnassigned ? 0.34 : 0.24,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new Mesh(geom, mat);
      mesh.layers.set(layerIndex.loads);
      mesh.renderOrder = 3;
      group.add(mesh);
      disposables.push({ geometry: geom, material: mat });

      if (reg.polygonLocal.length >= 3) {
        const loopGeom = new BufferGeometry().setFromPoints(
          reg.polygonLocal.map((pt) => surfacePtView(surface, pt, 0.014)),
        );
        const loopMat = new LineBasicMaterial({ color });
        const loop = new LineLoop(loopGeom, loopMat);
        loop.layers.set(layerIndex.loads);
        group.add(loop);
        disposables.push({ geometry: loopGeom, material: loopMat });
      }
    }

    // 2. Loaded regions outline (Layer 2)
    if (layers.loadedRegions && res.loadedRegionLocal && res.loadedRegionLocal.length >= 3) {
      const geom = new BufferGeometry().setFromPoints(
        res.loadedRegionLocal.map((pt) => surfacePtView(surface, pt, 0.018)),
      );
      const mat = new LineBasicMaterial({ color: dark ? "#f2c97d" : "#8f4d14" });
      const loop = new LineLoop(geom, mat);
      loop.layers.set(layerIndex.loads);
      group.add(loop);
      disposables.push({ geometry: geom, material: mat });
    }

    // 3. Original surface loads arrows (Layer 1)
    if (layers.originalSurfaceLoads) {
      if (res.pointLocal && magnitude(res.sourceResultant.forceN) > 0) {
        pushArrow(
          sourceArrowPositions,
          surfacePtView(surface, res.pointLocal, 0.02),
          toViewDir(res.sourceResultant.forceN),
          0.95,
        );
      } else if (res.clippedLineSegmentsLocal?.length && magnitude(res.sourceResultant.forceN) > 0) {
        const dir = toViewDir(res.sourceResultant.forceN);
        for (const [a, b] of res.clippedLineSegmentsLocal) {
          for (let k = 0; k <= 4; k++) {
            const t = k / 4;
            const pt: Point2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
            pushArrow(sourceArrowPositions, surfacePtView(surface, pt, 0.02), dir, 0.65);
          }
        }
      } else if (res.loadedTrianglesLocal.length && magnitude(res.sourceResultant.forceN) > 0) {
        const dir = toViewDir(res.sourceResultant.forceN);
        const step = Math.max(1, Math.floor(res.loadedTrianglesLocal.length / 12));
        for (let i = 0; i < res.loadedTrianglesLocal.length; i += step) {
          const tri = res.loadedTrianglesLocal[i];
          const cent: Point2 = [(tri.a[0] + tri.b[0] + tri.c[0]) / 3, (tri.a[1] + tri.b[1] + tri.c[1]) / 3];
          pushArrow(sourceArrowPositions, surfacePtView(surface, cent, 0.02), dir, 0.55);
        }
      }
    }

    // 4. Spanning directions (Layer 4)
    if (layers.spanningDirections && res.spanDirectionLocal && res.loadedCentroidLocal) {
      const c = res.loadedCentroidLocal;
      const d = res.spanDirectionLocal;
      const half = Math.max(0.5, Math.min(1.5, Math.sqrt(Math.max(res.loadedAreaM2, 1)) * 0.25));
      const pA = surfacePtView(surface, [c[0] - d[0] * half, c[1] - d[1] * half], 0.03);
      const pB = surfacePtView(surface, [c[0] + d[0] * half, c[1] + d[1] * half], 0.03);
      const dirAB = pB.clone().sub(pA).normalize();
      pushArrow(spanArrowPositions, pB, dirAB, pA.distanceTo(pB));
      pushArrow(spanArrowPositions, pA, dirAB.clone().negate(), pA.distanceTo(pB) * 0.35);
    }

    // 5. Supporting members highlight (Layer 5)
    if (layers.supportingMembers) {
      for (const sup of res.eligibleSupports) {
        const a = surfacePtView(surface, sup.startLocal, 0.025);
        const b = surfacePtView(surface, sup.endLocal, 0.025);
        supportHighlightPositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }

    // 6. Generated equivalent member loads — visually distinct triangular/trapezoidal/uniform arrows (Layer 6)
    if (layers.generatedMemberLoads) {
      for (const eq of res.equivalentMemberLoads) {
        if (eq.distributionKind === "point" && eq.pointForceN) {
          const mag = magnitude(eq.pointForceN);
          const len = maxPointN > 0 ? 0.55 + 0.65 * (mag / maxPointN) : 0.8;
          pushArrow(derivedLoadPositions, toView(eq.startPointGlobal), toViewDir(eq.pointForceN), len);
          continue;
        }
        if (!eq.startForceNPerM || !eq.endForceNPerM) continue;
        const a = toView(eq.startPointGlobal);
        const b = toView(eq.endPointGlobal);
        const samples = Math.max(3, Math.min(9, Math.ceil(eq.lengthM * 1.5)));
        let prevTop: Vector3 | undefined;
        for (let i = 0; i <= samples; i++) {
          const t = i / samples;
          const basePt = a.clone().lerp(b, t);
          const fVec: Vector = [
            eq.startForceNPerM[0] + (eq.endForceNPerM[0] - eq.startForceNPerM[0]) * t,
            eq.startForceNPerM[1] + (eq.endForceNPerM[1] - eq.startForceNPerM[1]) * t,
            eq.startForceNPerM[2] + (eq.endForceNPerM[2] - eq.startForceNPerM[2]) * t,
          ];
          const mag = magnitude(fVec);
          const arrowLen = maxLineNPerM > 0 ? 0.9 * (mag / maxLineNPerM) : 0;
          const dir = toViewDir(fVec);
          const topPt = arrowLen > 0.03 ? basePt.clone().addScaledVector(dir, -arrowLen) : basePt.clone();
          if (arrowLen > 0.05) {
            pushArrow(derivedLoadPositions, basePt, dir, arrowLen);
          }
          if (prevTop) {
            derivedEnvelopePositions.push(prevTop.x, prevTop.y, prevTop.z, topPt.x, topPt.y, topPt.z);
          }
          prevTop = topPt;
        }
      }
    }

    // 8. Transfer diagnostics markers (Layer 8)
    if (layers.transferDiagnostics && res.conservation.status !== "verified" && res.loadedCentroidLocal) {
      const c = surfacePtView(surface, res.loadedCentroidLocal, 0.05);
      const r = 0.25;
      diagMarkerPositions.push(c.x - r, c.y, c.z - r, c.x + r, c.y, c.z + r);
      diagMarkerPositions.push(c.x - r, c.y, c.z + r, c.x + r, c.y, c.z - r);
    }
  }

  const addLines = (coords: number[], color: string) => {
    if (!coords.length) return;
    const geom = new BufferGeometry();
    geom.setAttribute("position", new Float32BufferAttribute(coords, 3));
    const mat = new LineBasicMaterial({ color });
    const lines = new LineSegments(geom, mat);
    lines.layers.set(layerIndex.loads);
    lines.renderOrder = 5;
    group.add(lines);
    disposables.push({ geometry: geom, material: mat });
  };

  addLines(sourceArrowPositions, dark ? "#7ec2eb" : "#24668B");
  addLines(spanArrowPositions, dark ? "#E5B2B3" : "#9E3B3E");
  addLines(supportHighlightPositions, dark ? "#7ED0A3" : "#2D7A4F");
  addLines(derivedLoadPositions, dark ? "#F08C8F" : "#9E3B3E");
  addLines(derivedEnvelopePositions, dark ? "#F7C27D" : "#B54A28");
  addLines(diagMarkerPositions, dark ? "#FF8A65" : "#C62828");

  return {
    group,
    dispose() {
      for (const d of disposables) {
        d.geometry.dispose();
        d.material.dispose();
      }
      group.clear();
    },
  };
}
