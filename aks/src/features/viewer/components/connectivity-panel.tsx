"use client";

import { useMemo, useState } from "react";
import { GitFork, Link2, RefreshCw, Scissors, ShieldAlert, Waypoints } from "lucide-react";
import { useI18n } from "../../../lib/akg/i18n/provider";
import type { StructuralCommand } from "../../../lib/aks/structural/commands";
import type { DegreeOfFreedom, RigidLinkKind, StructuralModel, StructuralProject, Vector } from "../../../lib/aks/structural/model";
import {
  inspectPotentialLoadPath,
  previewMemberSplit,
  previewNodeMerge,
  type ConnectivityOverlayMode,
  type ConnectivityReport,
  type IntersectionRecord,
  type MergePreview,
  type PotentialLoadPathReport,
  type SplitPreview,
} from "../../../lib/aks/structural/connectivity";
import { connectivityCopy } from "../connectivity-copy";
import { structuralCopy } from "../structural-copy";
import { ViewerPopover } from "./viewer-popover";

type ConnectivityTab = "components" | "merge-split" | "intersections" | "links-offsets" | "load-path" | "screening";

const OVERLAY_MODES: readonly ConnectivityOverlayMode[] = [
  "none",
  "connected-components",
  "disconnected-nodes",
  "potential-intersections",
  "support-connectivity",
  "release-visualization",
  "rigid-links",
  "end-offsets",
  "potential-load-paths",
  "mechanism-screening",
];

const DOFS_BY_LINK_KIND: Readonly<Record<RigidLinkKind, readonly DegreeOfFreedom[]>> = {
  "rigid-full": ["tx", "ty", "tz", "rx", "ry", "rz"],
  "rigid-translational": ["tx", "ty", "tz"],
  "diaphragm-xy": ["tx", "ty", "rz"],
  custom: ["tx", "ty", "tz", "rx", "ry", "rz"],
};

export interface ConnectivityPanelProps {
  project: StructuralProject;
  model: StructuralModel;
  report: ConnectivityReport;
  overlayMode: ConnectivityOverlayMode;
  onOverlayModeChange: (mode: ConnectivityOverlayMode) => void;
  onRefresh: () => void;
  onSelectEntities: (entityIds: readonly string[], fit?: boolean) => void;
  onIsolateEntities: (entityIds: readonly string[] | null) => void;
  onExecuteCommands: (commands: readonly StructuralCommand[], summaryKey: string) => { readonly ok: boolean; readonly error?: string };
}

export function ConnectivityPopoverButton(props: ConnectivityPanelProps) {
  const { locale } = useI18n();
  const c = connectivityCopy(locale);
  const { report } = props;
  const alerts =
    report.supportConnectivity.loadedUnsupportedComponentIds.length +
    report.intersections.filter((i) => i.classification === "potential-connection").length +
    report.mechanismScreening.findings.filter((f) => f.severity === "error" || f.severity === "warning").length;

  return (
    <ViewerPopover
      label={c.button}
      title={c.title}
      icon={<GitFork size={16} aria-hidden="true" />}
      popupClassName="aks-connectivity-popover"
      active={props.overlayMode !== "none" || alerts > 0}
      badge={alerts > 0 ? alerts : undefined}
      onOpenChange={(open) => {
        if (open) props.onRefresh();
      }}
    >
      <ConnectivityWorkspacePanel {...props} />
    </ViewerPopover>
  );
}

export function ConnectivityWorkspacePanel({
  project,
  model,
  report,
  overlayMode,
  onOverlayModeChange,
  onRefresh,
  onSelectEntities,
  onIsolateEntities,
  onExecuteCommands,
}: ConnectivityPanelProps) {
  const { locale } = useI18n();
  const c = connectivityCopy(locale);

  const [tab, setTab] = useState<ConnectivityTab>("components");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isolatedCompId, setIsolatedCompId] = useState<string | null>(null);

  // Merge preview state
  const [mergePreview, setMergePreview] = useState<MergePreview | null>(null);

  // Split state
  const [splitMemberId, setSplitMemberId] = useState<string>(() => model.members[0]?.id ?? "");
  const [splitKind, setSplitKind] = useState<"midpoint" | "parameter" | "equal-segments">("midpoint");
  const [splitParam, setSplitParam] = useState("0.5");
  const [splitSegments, setSplitSegments] = useState("2");
  const [splitPreview, setSplitPreview] = useState<SplitPreview | null>(null);

  // Rigid link form state
  const [masterNodeId, setMasterNodeId] = useState<string>(() => model.nodes[0]?.id ?? "");
  const [slaveNodeId, setSlaveNodeId] = useState<string>(() => model.nodes[1]?.id ?? "");
  const [linkKind, setLinkKind] = useState<RigidLinkKind>("rigid-full");

  // End offsets form state
  const [offsetMemberId, setOffsetMemberId] = useState<string>(() => model.members[0]?.id ?? "");
  const [offsetFrame, setOffsetFrame] = useState<"global" | "local">("global");
  const [startOffStr, setStartOffStr] = useState("0, 0, 0");
  const [endOffStr, setEndOffStr] = useState("0, 0, 0");

  // Load path inspector state
  const [lpKind, setLpKind] = useState<PotentialLoadPathReport["sourceKind"]>("node");
  const [lpEntityId, setLpEntityId] = useState<string>(() => model.nodes[0]?.id ?? "");

  const labelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of [...model.nodes, ...model.members, ...model.supports, ...model.loads, ...model.loadCases, ...(model.rigidLinks ?? [])]) {
      map.set(e.id, e.label);
    }
    return map;
  }, [model]);

  const effectiveSplitMemberId = model.members.some((m) => m.id === splitMemberId) ? splitMemberId : model.members[0]?.id ?? "";
  const effectiveOffsetMemberId = model.members.some((m) => m.id === offsetMemberId) ? offsetMemberId : model.members[0]?.id ?? "";
  const effectiveMasterId = model.nodes.some((n) => n.id === masterNodeId) ? masterNodeId : model.nodes[0]?.id ?? "";
  const effectiveSlaveId = model.nodes.some((n) => n.id === slaveNodeId) ? slaveNodeId : model.nodes[1]?.id ?? model.nodes[0]?.id ?? "";

  const lpCandidates = useMemo(() => {
    if (lpKind === "node") return model.nodes.map((n) => ({ id: n.id, label: n.label }));
    if (lpKind === "member") return model.members.map((m) => ({ id: m.id, label: m.label }));
    if (lpKind === "surface") return model.surfaces.filter((item) => item.type === "planar" && item.confirmation === "confirmed");
    if (lpKind === "component") return report.components.map((cp) => ({ id: cp.id, label: `#${cp.index} (${cp.nodeIds.length}N/${cp.memberIds.length}M)` }));
    if (lpKind === "support") return model.supports.map((s) => ({ id: s.id, label: s.label }));
    if (lpKind === "load") return model.loads.map((l) => ({ id: l.id, label: l.label }));
    return model.loadCases.map((lc) => ({ id: lc.id, label: lc.label }));
  }, [lpKind, model, report.components]);

  const effectiveLpId = lpCandidates.some((x) => x.id === lpEntityId) ? lpEntityId : lpCandidates[0]?.id ?? "";

  const loadPathReport = useMemo(() => {
    if (!effectiveLpId) return null;
    return inspectPotentialLoadPath(model, report.graph, report.components, report.rigidLinkEvaluations, {
      kind: lpKind,
      id: effectiveLpId,
    });
  }, [model, report, lpKind, effectiveLpId]);

  const isolatedNodeCount = report.components.filter((cp) => cp.status === "isolated-node").length;
  const mechanismWarningCount = report.mechanismScreening.findings.filter((f) => f.severity === "error" || f.severity === "warning").length;

  const parseVec3 = (text: string): Vector | null => {
    const parts = text.split(/[,\s;]+/).filter(Boolean).map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
    return [parts[0], parts[1], parts[2]];
  };

  const runCommands = (commands: readonly StructuralCommand[], summaryKey: string) => {
    const res = onExecuteCommands(commands, summaryKey);
    if (res.ok) {
      setFeedback(c.labels.appliedUndo);
      setMergePreview(null);
      setSplitPreview(null);
    } else {
      setFeedback(`${c.labels.failedPrefix}: ${res.error ?? "error"}`);
    }
  };

  const handleConnectIntersection = (ix: IntersectionRecord) => {
    runCommands(
      [{ type: "connect-intersection", memberIds: [ix.memberAId, ix.memberBId], point: ix.midpoint }],
      "cmd.connectIntersection",
    );
  };

  const selectedOffsetEval = report.endOffsetEvaluations.find((e) => e.memberId === effectiveOffsetMemberId);

  return (
    <section className="aks-connectivity-panel" data-aks-panel="connectivity" aria-label={c.title}>
      <header className="aks-connectivity-head">
        <strong className="aks-connectivity-title">{c.title}</strong>
        <button type="button" className="gg-btn gg-btn--ghost gg-btn--sm" onClick={onRefresh}>
          <RefreshCw size={13} aria-hidden="true" />
          <span>{c.refresh}</span>
        </button>
      </header>

      <div className="aks-connectivity-counts" role="group" aria-label={c.title}>
        <div><span>{c.metrics.components}</span><strong className="gg-mono">{report.components.length}</strong></div>
        <div data-alert={isolatedNodeCount > 0 || undefined}><span>{c.metrics.isolatedNodes}</span><strong className="gg-mono">{isolatedNodeCount}</strong></div>
        <div data-alert={report.intersections.length > 0 || undefined}><span>{c.metrics.intersections}</span><strong className="gg-mono">{report.intersections.length}</strong></div>
        <div data-alert={report.mergeCandidates.length > 0 || undefined}><span>{c.metrics.mergeCandidates}</span><strong className="gg-mono">{report.mergeCandidates.length}</strong></div>
        <div><span>{c.metrics.rigidLinks}</span><strong className="gg-mono">{(model.rigidLinks ?? []).length}</strong></div>
        <div><span>{c.metrics.endOffsets}</span><strong className="gg-mono">{report.endOffsetEvaluations.length}</strong></div>
        <div data-alert={mechanismWarningCount > 0 || undefined}><span>{c.metrics.mechanismWarnings}</span><strong className="gg-mono">{mechanismWarningCount}</strong></div>
      </div>

      <label className="aks-connectivity-overlay-field">
        <span>{c.overlayLabel}</span>
        <select
          aria-label={c.overlayLabel}
          value={overlayMode}
          onChange={(e) => onOverlayModeChange(e.target.value as ConnectivityOverlayMode)}
        >
          {OVERLAY_MODES.map((m) => (
            <option key={m} value={m}>{c.overlayModes[m]}</option>
          ))}
        </select>
      </label>

      {overlayMode !== "none" && (
        <ul className="aks-connectivity-legend" aria-label={c.labels.legendTitle}>
          {c.labels.legendItems.map((item) => (
            <li key={item.label}>
              <span className="gg-mono" aria-hidden="true">{item.symbol}</span>
              <span>{item.label} ({item.style})</span>
            </li>
          ))}
        </ul>
      )}

      <div className="aks-connectivity-tabs" role="tablist" aria-label={c.title}>
        {(
          [
            ["components", c.tabs.components],
            ["merge-split", c.tabs.mergeSplit],
            ["intersections", c.tabs.intersections],
            ["links-offsets", c.tabs.linksOffsets],
            ["load-path", c.tabs.loadPath],
            ["screening", c.tabs.screening],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className="aks-connectivity-tab"
            onClick={() => {
              setTab(id);
              setFeedback(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <p className="aks-connectivity-feedback" role="status">{feedback}</p>
      )}

      {tab === "components" && (
        <div className="aks-connectivity-body" role="tabpanel">
          {isolatedCompId && (
            <button
              type="button"
              className="gg-btn gg-btn--secondary gg-btn--sm"
              onClick={() => {
                setIsolatedCompId(null);
                onIsolateEntities(null);
              }}
            >
              {c.actions.clearIsolate}
            </button>
          )}
          {report.components.length === 0 ? (
            <p className="aks-project-meta">{c.labels.emptyComponents}</p>
          ) : (
            <ul className="aks-connectivity-list">
              {report.components.map((comp) => (
                <li key={comp.id} className="aks-connectivity-card" data-status={comp.status}>
                  <div className="aks-connectivity-card__head">
                    <strong className="gg-mono">#{comp.index}</strong>
                    <span className="aks-connectivity-badge" data-status={comp.status}>
                      {c.componentStatus[comp.status]}
                    </span>
                  </div>
                  <p className="aks-connectivity-card__meta gg-mono">
                    {comp.nodeIds.length}N · {comp.memberIds.length}M · {comp.supportIds.length}S · {comp.loadIds.length}L
                    {comp.surfaceIds.length > 0 && ` · ${comp.surfaceIds.length} ${structuralCopy[locale].categories.surfaces}`}
                  </p>
                  <div className="aks-connectivity-card__actions">
                    <button
                      type="button"
                      className="gg-btn gg-btn--ghost gg-btn--sm"
                      onClick={() => onSelectEntities([...comp.nodeIds, ...comp.memberIds, ...comp.surfaceIds], false)}
                    >
                      {c.actions.select}
                    </button>
                    <button
                      type="button"
                      className="gg-btn gg-btn--ghost gg-btn--sm"
                      onClick={() => {
                        setIsolatedCompId(comp.id);
                        onIsolateEntities([...comp.nodeIds, ...comp.memberIds, ...comp.surfaceIds]);
                      }}
                    >
                      {c.actions.isolate}
                    </button>
                    <button
                      type="button"
                      className="gg-btn gg-btn--secondary gg-btn--sm"
                      onClick={() => onSelectEntities([...comp.nodeIds, ...comp.memberIds, ...comp.surfaceIds], true)}
                    >
                      {c.actions.fit}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === "merge-split" && (
        <div className="aks-connectivity-body" role="tabpanel">
          <div className="aks-connectivity-sub">
            <strong>{c.labels.mergeSection}</strong>
            {report.mergeCandidates.length === 0 ? (
              <p className="aks-project-meta">{c.labels.emptyMergeCandidates}</p>
            ) : (
              <ul className="aks-connectivity-list">
                {report.mergeCandidates.map((grp) => (
                  <li key={grp.id} className="aks-connectivity-card">
                    <div className="aks-connectivity-card__head">
                      <span className="gg-mono">{grp.nodeIds.map((id) => labelById.get(id) ?? id).join(", ")}</span>
                      <span className="gg-mono">{(grp.maxPairwiseDistanceM * 1000).toFixed(3)} mm</span>
                    </div>
                    <div className="aks-connectivity-card__actions">
                      <button
                        type="button"
                        className="gg-btn gg-btn--ghost gg-btn--sm"
                        onClick={() => onSelectEntities(grp.nodeIds, true)}
                      >
                        {c.actions.fit}
                      </button>
                      <button
                        type="button"
                        className="gg-btn gg-btn--primary gg-btn--sm"
                        onClick={() =>
                          setMergePreview(
                            previewNodeMerge(project, model.id, grp.nodeIds, { kind: "target", nodeId: grp.recommendedSurvivorId }),
                          )
                        }
                      >
                        {c.actions.previewMerge}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {mergePreview && (
              <div className="aks-validation-fix-preview" data-aks-preview="merge">
                <p className="gg-mono">
                  {c.labels.previewSummaryMerge}: {labelById.get(mergePreview.survivorNodeId) ?? mergePreview.survivorNodeId} ({mergePreview.nodeIds.length} → 1)
                </p>
                {mergePreview.conflicts.length > 0 && (
                  <ul>
                    {mergePreview.conflicts.map((cf, i) => (
                      <li key={i}>{cf.detail}</li>
                    ))}
                  </ul>
                )}
                <div className="aks-connectivity-card__actions">
                  <button
                    type="button"
                    className="gg-btn gg-btn--primary gg-btn--sm"
                    disabled={!mergePreview.valid}
                    onClick={() => runCommands(mergePreview.commands, "cmd.mergeNodes")}
                  >
                    {c.actions.confirmMerge}
                  </button>
                  <button type="button" className="gg-btn gg-btn--ghost gg-btn--sm" onClick={() => setMergePreview(null)}>
                    {c.actions.cancel}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="aks-connectivity-sub">
            <strong><Scissors size={13} aria-hidden="true" /> {c.labels.splitSection}</strong>
            <div className="aks-connectivity-form">
              <label>
                <span>{c.labels.member}</span>
                <select value={effectiveSplitMemberId} onChange={(e) => { setSplitMemberId(e.target.value); setSplitPreview(null); }}>
                  {model.members.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>{c.labels.splitMode}</span>
                <select value={splitKind} onChange={(e) => { setSplitKind(e.target.value as typeof splitKind); setSplitPreview(null); }}>
                  <option value="midpoint">{c.labels.midpoint}</option>
                  <option value="parameter">{c.labels.parameter}</option>
                  <option value="equal-segments">{c.labels.equalSegments}</option>
                </select>
              </label>
              {splitKind === "parameter" && (
                <input type="number" step="0.05" min="0.05" max="0.95" value={splitParam} onChange={(e) => setSplitParam(e.target.value)} aria-label={c.labels.parameter} />
              )}
              {splitKind === "equal-segments" && (
                <input type="number" step="1" min="2" max="20" value={splitSegments} onChange={(e) => setSplitSegments(e.target.value)} aria-label={c.labels.equalSegments} />
              )}
              <button
                type="button"
                className="gg-btn gg-btn--secondary gg-btn--sm"
                disabled={!effectiveSplitMemberId}
                onClick={() => {
                  const mode =
                    splitKind === "midpoint"
                      ? ({ kind: "midpoint" } as const)
                      : splitKind === "parameter"
                        ? ({ kind: "parameter", t: Number(splitParam) } as const)
                        : ({ kind: "equal-segments", segments: Number(splitSegments) } as const);
                  setSplitPreview(previewMemberSplit(project, model.id, effectiveSplitMemberId, mode));
                }}
              >
                {c.actions.previewSplit}
              </button>
            </div>

            {splitPreview && (
              <div className="aks-validation-fix-preview" data-aks-preview="split">
                <p className="gg-mono">
                  {c.labels.previewSummarySplit}: {splitPreview.resultingSegmentCount} · Loads: {splitPreview.remappedLoadsCount} · Releases: {splitPreview.preservedReleasesCount}
                </p>
                {splitPreview.blockedReason && <p>{splitPreview.blockedReason}</p>}
                <div className="aks-connectivity-card__actions">
                  <button
                    type="button"
                    className="gg-btn gg-btn--primary gg-btn--sm"
                    disabled={!splitPreview.valid}
                    onClick={() => runCommands(splitPreview.commands, "cmd.splitMember")}
                  >
                    {c.actions.confirmSplit}
                  </button>
                  <button type="button" className="gg-btn gg-btn--ghost gg-btn--sm" onClick={() => setSplitPreview(null)}>
                    {c.actions.cancel}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "intersections" && (
        <div className="aks-connectivity-body" role="tabpanel">
          {report.intersections.length === 0 ? (
            <p className="aks-project-meta">{c.labels.emptyIntersections}</p>
          ) : (
            <ul className="aks-connectivity-list">
              {report.intersections.slice(0, 60).map((ix) => (
                <li key={ix.id} className="aks-connectivity-card">
                  <div className="aks-connectivity-card__head">
                    <strong className="gg-mono">
                      {labelById.get(ix.memberAId) ?? ix.memberAId} × {labelById.get(ix.memberBId) ?? ix.memberBId}
                    </strong>
                    <span className="aks-connectivity-badge">{c.intersectionClass[ix.classification]}</span>
                  </div>
                  <p className="aks-connectivity-card__meta gg-mono">
                    {ix.geometryKind} · d3D={(ix.distance3DM * 1000).toFixed(2)} mm · ΔZ={(ix.elevationDeltaZM * 1000).toFixed(1)} mm
                  </p>
                  <div className="aks-connectivity-card__actions">
                    <button
                      type="button"
                      className="gg-btn gg-btn--ghost gg-btn--sm"
                      onClick={() => onSelectEntities([ix.memberAId, ix.memberBId], true)}
                    >
                      {c.actions.fit}
                    </button>
                    {ix.canConnectAtomically && (
                      <button
                        type="button"
                        className="gg-btn gg-btn--primary gg-btn--sm"
                        onClick={() => handleConnectIntersection(ix)}
                      >
                        {c.actions.connect}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === "links-offsets" && (
        <div className="aks-connectivity-body" role="tabpanel">
          <div className="aks-connectivity-sub">
            <strong><Link2 size={13} aria-hidden="true" /> {c.labels.linksSection}</strong>
            <div className="aks-connectivity-form">
              <label>
                <span>{c.labels.masterNode}</span>
                <select value={effectiveMasterId} onChange={(e) => setMasterNodeId(e.target.value)}>
                  {model.nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
                </select>
              </label>
              <label>
                <span>{c.labels.slaveNode}</span>
                <select value={effectiveSlaveId} onChange={(e) => setSlaveNodeId(e.target.value)}>
                  {model.nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
                </select>
              </label>
              <label>
                <span>{c.labels.linkKind}</span>
                <select value={linkKind} onChange={(e) => setLinkKind(e.target.value as RigidLinkKind)}>
                  <option value="rigid-full">{c.labels.rigidFull}</option>
                  <option value="rigid-translational">{c.labels.rigidTranslational}</option>
                  <option value="diaphragm-xy">{c.labels.diaphragmXY}</option>
                </select>
              </label>
              <button
                type="button"
                className="gg-btn gg-btn--primary gg-btn--sm"
                disabled={!effectiveMasterId || !effectiveSlaveId || effectiveMasterId === effectiveSlaveId}
                onClick={() =>
                  runCommands(
                    [
                      {
                        type: "create-rigid-link",
                        id: `rl-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                        label: `RL${String((model.rigidLinks?.length ?? 0) + 1).padStart(2, "0")}`,
                        masterNodeId: effectiveMasterId,
                        slaveNodeId: effectiveSlaveId,
                        kind: linkKind,
                        dofs: DOFS_BY_LINK_KIND[linkKind],
                        frame: "global",
                      },
                    ],
                    "cmd.createRigidLink",
                  )
                }
              >
                {c.actions.createLink}
              </button>
            </div>
            {(model.rigidLinks ?? []).length === 0 ? (
              <p className="aks-project-meta">{c.labels.emptyLinks}</p>
            ) : (
              <ul className="aks-connectivity-list">
                {(model.rigidLinks ?? []).map((rl) => {
                  const ev = report.rigidLinkEvaluations.find((e) => e.linkId === rl.id);
                  return (
                    <li key={rl.id} className="aks-connectivity-card">
                      <div className="aks-connectivity-card__head">
                        <strong className="gg-mono">
                          {rl.label}: {labelById.get(rl.masterNodeId) ?? rl.masterNodeId} → {labelById.get(rl.slaveNodeId) ?? rl.slaveNodeId}
                        </strong>
                        <span className="aks-connectivity-badge">{ev?.status ?? "valid"}</span>
                      </div>
                      <div className="aks-connectivity-card__actions">
                        <button type="button" className="gg-btn gg-btn--ghost gg-btn--sm" onClick={() => onSelectEntities([rl.masterNodeId, rl.slaveNodeId], true)}>
                          {c.actions.fit}
                        </button>
                        <button
                          type="button"
                          className="gg-btn gg-btn--ghost gg-btn--sm"
                          onClick={() => runCommands([{ type: "delete-rigid-link", id: rl.id }], "cmd.deleteRigidLink")}
                        >
                          {c.actions.deleteLink}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="aks-connectivity-sub">
            <strong>{c.labels.offsetsSection}</strong>
            <div className="aks-connectivity-form">
              <label>
                <span>{c.labels.member}</span>
                <select value={effectiveOffsetMemberId} onChange={(e) => setOffsetMemberId(e.target.value)}>
                  {model.members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </label>
              <label>
                <span>{c.labels.frame}</span>
                <select value={offsetFrame} onChange={(e) => setOffsetFrame(e.target.value as "global" | "local")}>
                  <option value="global">{c.labels.frameGlobal}</option>
                  <option value="local">{c.labels.frameLocal}</option>
                </select>
              </label>
              <label>
                <span>{c.labels.startOffset}</span>
                <input type="text" value={startOffStr} onChange={(e) => setStartOffStr(e.target.value)} />
              </label>
              <label>
                <span>{c.labels.endOffset}</span>
                <input type="text" value={endOffStr} onChange={(e) => setEndOffStr(e.target.value)} />
              </label>
              {selectedOffsetEval && (
                <p className="aks-connectivity-card__meta gg-mono">
                  {c.labels.deformableLength}: {selectedOffsetEval.deformableLengthM.toFixed(3)} m / {selectedOffsetEval.nodeToNodeLengthM.toFixed(3)} m ({selectedOffsetEval.status})
                </p>
              )}
              <div className="aks-connectivity-card__actions">
                <button
                  type="button"
                  className="gg-btn gg-btn--primary gg-btn--sm"
                  disabled={!effectiveOffsetMemberId}
                  onClick={() => {
                    const s = parseVec3(startOffStr);
                    const e = parseVec3(endOffStr);
                    if (!s || !e) {
                      setFeedback(`${c.labels.failedPrefix}: invalid-offset-vector`);
                      return;
                    }
                    runCommands(
                      [{ type: "set-member-end-offsets", memberId: effectiveOffsetMemberId, endOffsetsM: { start: s, end: e }, endOffsetsFrame: offsetFrame }],
                      "cmd.setEndOffsets",
                    );
                  }}
                >
                  {c.actions.applyOffsets}
                </button>
                <button
                  type="button"
                  className="gg-btn gg-btn--ghost gg-btn--sm"
                  disabled={!effectiveOffsetMemberId}
                  onClick={() =>
                    runCommands([{ type: "set-member-end-offsets", memberId: effectiveOffsetMemberId, endOffsetsM: undefined }], "cmd.setEndOffsets")
                  }
                >
                  {c.actions.clearOffsets}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "load-path" && (
        <div className="aks-connectivity-body" role="tabpanel">
          <div className="aks-connectivity-sub">
            <strong><Waypoints size={13} aria-hidden="true" /> {c.labels.loadPathTitle}</strong>
            <p className="aks-validation-note">{c.labels.loadPathDisclaimer}</p>
            <div className="aks-connectivity-form">
              <label>
                <span>{c.labels.sourceKind}</span>
                <select value={lpKind} onChange={(e) => setLpKind(e.target.value as PotentialLoadPathReport["sourceKind"])}>
                  <option value="node">Node</option>
                  <option value="member">Member</option>
                  <option value="surface">{structuralCopy[locale].categories.surfaces}</option>
                  <option value="component">Component</option>
                  <option value="support">Support</option>
                  <option value="load">Load</option>
                  <option value="load-case">Load Case</option>
                </select>
              </label>
              <label>
                <span>{c.labels.sourceEntity}</span>
                <select value={effectiveLpId} onChange={(e) => setLpEntityId(e.target.value)}>
                  {lpCandidates.map((item) => (
                    <option key={item.id} value={item.id}>{item.label}</option>
                  ))}
                </select>
              </label>
            </div>
            {loadPathReport && (
              <div className="aks-connectivity-card" data-status={loadPathReport.status}>
                <dl className="aks-validation-facts">
                  <dt>{c.labels.reachableNodes}</dt>
                  <dd className="gg-mono">{loadPathReport.reachableNodeIds.length}</dd>
                  <dt>{c.labels.reachableMembers}</dt>
                  <dd className="gg-mono">{loadPathReport.reachableMemberIds.length}</dd>
                  {!!loadPathReport.reachableSurfaceIds.length && <>
                    <dt>{structuralCopy[locale].categories.surfaces}</dt>
                    <dd className="gg-mono">{loadPathReport.reachableSurfaceIds.length}</dd>
                  </>}
                  <dt>{c.labels.reachableSupports}</dt>
                  <dd className="gg-mono">{loadPathReport.reachableSupportIds.length}</dd>
                  {loadPathReport.interrupted && (
                    <>
                      <dt>{c.labels.interrupted}</dt>
                      <dd className="gg-mono">{loadPathReport.interruptionReason}</dd>
                    </>
                  )}
                </dl>
                <div className="aks-connectivity-card__actions">
                  <button
                    type="button"
                    className="gg-btn gg-btn--secondary gg-btn--sm"
                    onClick={() => onSelectEntities([...loadPathReport.reachableNodeIds, ...loadPathReport.reachableMemberIds, ...loadPathReport.reachableSurfaceIds], true)}
                  >
                    {c.actions.fit}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "screening" && (
        <div className="aks-connectivity-body" role="tabpanel">
          <div className="aks-connectivity-card">
            <div className="aks-connectivity-card__head">
              <strong><ShieldAlert size={13} aria-hidden="true" /> {c.screeningStatus[report.mechanismScreening.overallStatus]}</strong>
            </div>
            <p className="aks-validation-note">{c.labels.screeningDisclaimer}</p>
            <p className="aks-validation-note gg-mono">{c.labels.numericalUnverified}</p>
          </div>
          {report.mechanismScreening.constraintRankSummary.length > 0 && (
            <ul className="aks-connectivity-list">
              {report.mechanismScreening.constraintRankSummary.map((row, idx) => (
                <li key={row.componentId} className="aks-connectivity-card">
                  <span className="gg-mono">
                    #{idx + 1} · {c.labels.supportRank}: <strong>{row.supportConstraintRank}/{row.rigidBodyDofs}</strong>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {report.mechanismScreening.findings.length === 0 ? (
            <p className="aks-project-meta">{c.labels.emptyScreening}</p>
          ) : (
            <ul className="aks-connectivity-list">
              {report.mechanismScreening.findings.map((f) => (
                <li key={f.id} className="aks-connectivity-card">
                  <div className="aks-connectivity-card__head">
                    <strong className="gg-mono">L{f.level} · {f.code}</strong>
                    <span className="aks-connectivity-badge">{f.severity}</span>
                  </div>
                  <p className="aks-connectivity-card__meta">{f.detail}</p>
                  <small className="aks-validation-note">{f.limitation}</small>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
