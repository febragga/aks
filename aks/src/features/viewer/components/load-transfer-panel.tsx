"use client";

import { useState } from "react";
import { ArrowDownToLine, Layers, Plus, RefreshCw, ShieldCheck, ShieldAlert } from "lucide-react";
import type { StructuralCommand } from "../../../lib/aks/structural/commands";
import { magnitude } from "../../../lib/aks/structural/geometry";
import type {
  LoadTransferReport,
  SurfaceLoadTransferResult,
} from "../../../lib/aks/structural/load-transfer/contracts";
import type {
  LoadActiveRepresentation,
  LoadTransferStrategyId,
  PlanarStructuralSurface,
  Point2,
  StructuralLoadAction,
  StructuralMember,
  StructuralModel,
  SurfaceAreaBasis,
} from "../../../lib/aks/structural/model";
import { evaluateSurfaceGeometry } from "../../../lib/aks/structural/surfaces/geometry";
import { useI18n } from "../../../lib/akg/i18n/provider";
import { loadTransferCopy } from "../load-transfer-copy";
import {
  useLoadTransferDisplay,
  type LoadTransferLayerKey,
} from "../state/load-transfer-display";
import { ViewerPopover } from "./viewer-popover";

type AuthorKind = "uniform" | "regional" | "line" | "point" | "selfWeight";

const fmtKn = (n: number) => `${(n / 1000).toFixed(2)} kN`;
const fmtArea = (a: number) => `${a.toFixed(2)} m²`;

const layerKeysOrdered: readonly LoadTransferLayerKey[] = [
  "originalSurfaceLoads",
  "loadedRegions",
  "tributaryAreas",
  "spanningDirections",
  "supportingMembers",
  "generatedMemberLoads",
  "unassignedRegions",
  "transferDiagnostics",
];

export function LoadTransferPopoverButton({
  model,
  report,
  onCommand,
  onSelectEntity,
  onRefresh,
}: {
  model: StructuralModel;
  report: LoadTransferReport;
  onCommand: (command: StructuralCommand) => boolean;
  onSelectEntity: (id: string, fit?: boolean) => void;
  onRefresh: () => void;
}) {
  const { locale } = useI18n();
  const t = loadTransferCopy(locale);
  const display = useLoadTransferDisplay();
  const [tab, setTab] = useState<"inspect" | "author" | "layers">("inspect");

  const planarSurfaces = model.surfaces.filter((s): s is PlanarStructuralSurface => s.type === "planar");
  const [surfaceId, setSurfaceId] = useState<string>(planarSurfaces[0]?.id ?? "");
  const [caseId, setCaseId] = useState<string>(model.loadCases[0]?.id ?? "");
  const [kind, setKind] = useState<AuthorKind>("uniform");
  const [label, setLabel] = useState("Q1");
  const [intensityKn, setIntensityKn] = useState("-5");
  const [areaBasis, setAreaBasis] = useState<SurfaceAreaBasis>("actual-surface");
  const [strategy, setStrategy] = useState<LoadTransferStrategyId>("recommended");
  const [spanAxis, setSpanAxis] = useState<"x" | "y">("y");
  const [activeRep, setActiveRep] = useState<LoadActiveRepresentation>("member-equivalent");
  const [boundsText, setBoundsText] = useState("0, 0, 2, 3");
  const [pointText, setPointText] = useState("2, 2");
  const [selectedSupportIds, setSelectedSupportIds] = useState<string[]>([]);

  const activeSurface = planarSurfaces.find((s) => s.id === surfaceId) ?? planarSurfaces[0];
  const activeCaseId = model.loadCases.some((c) => c.id === caseId) ? caseId : (model.loadCases[0]?.id ?? "");
  const confirmedMemberConns = activeSurface
    ? activeSurface.connections.filter((c) => c.confirmation === "confirmed" && c.target.kind === "member")
    : [];

  const handleAuthorSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeSurface || !activeCaseId) return;
    const val = Number(intensityKn);
    if (!Number.isFinite(val)) return;
    const nums4 = boundsText.split(/[\s,;]+/).map(Number).filter(Number.isFinite);
    const nums2 = pointText.split(/[\s,;]+/).map(Number).filter(Number.isFinite);

    let action: StructuralLoadAction;
    if (kind === "selfWeight") {
      action = { type: "self-weight", accelerationMS2: [0, 0, -9.81], factor: 1 };
    } else if (kind === "uniform") {
      action = { type: "surface", pressurePa: [0, 0, val * 1000], areaBasis };
    } else if (kind === "regional") {
      if (nums4.length < 4) return;
      const [u0, v0, u1, v1] = nums4;
      const regionLocal: readonly Point2[] = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      action = { type: "surface", pressurePa: [0, 0, val * 1000], areaBasis, regionLocal };
    } else if (kind === "line") {
      if (nums4.length < 4) return;
      const [u0, v0, u1, v1] = nums4;
      action = { type: "surface-line", startLocal: [u0, v0], endLocal: [u1, v1], forceNPerM: [0, 0, val * 1000] };
    } else {
      if (nums2.length < 2) return;
      action = { type: "surface-point", pointLocal: [nums2[0], nums2[1]], forceN: [0, 0, val * 1000] };
    }

    const ok = onCommand({
      type: kind === "selfWeight" ? "create-self-weight" : "create-load",
      value: {
        label: label.trim() || "SL",
        caseId: activeCaseId,
        target: { kind: "surface", id: activeSurface.id },
        frame: "global",
        action,
        active: true,
        transfer: {
          strategy,
          ...(strategy === "one-way" ? { spanDirectionLocal: spanAxis === "x" ? [1, 0] : [0, 1] } : {}),
          ...(selectedSupportIds.length ? { supportMemberIds: selectedSupportIds } : {}),
          activeRepresentation: strategy === "fem-surface" ? "fem-surface" : activeRep,
        },
      },
    });
    if (ok) {
      display.setEnabled(true);
      setTab("inspect");
    }
  };

  const badgeTone = report.readiness.loadTransferReady === true
    ? "ok"
    : report.readiness.loadTransferReady === false
      ? "warn"
      : "neutral";

  const filteredResults = report.results.filter(
    (r) => display.caseFilter === "all" || r.caseId === display.caseFilter,
  );

  return (
    <ViewerPopover
      label={t.button}
      title={t.title}
      icon={<ArrowDownToLine size={14} aria-hidden="true" />}
      badge={report.stats.surfaceLoadCount > 0 ? report.stats.surfaceLoadCount : undefined}
      active={display.enabled && report.stats.surfaceLoadCount > 0}
      popupClassName="aks-ltr-popover"
      onOpenChange={(next) => {
        if (next && report.results.length > 0 && !display.enabled) display.setEnabled(true);
      }}
    >
      <section className="aks-ltr-panel" data-aks-panel="load-transfer" aria-label={t.title}>
        <header className="aks-ltr-header">
          <div>
            <h3>{t.title}</h3>
            <p>{t.subtitle}</p>
          </div>
          <button
            type="button"
            className="gg-btn gg-btn--ghost gg-btn--sm"
            onClick={onRefresh}
            aria-label={t.regenerate}
            title={t.regenerate}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>{t.regenerate}</span>
          </button>
        </header>

        <div className={`aks-ltr-readiness aks-ltr-readiness--${badgeTone}`}>
          {badgeTone === "ok" ? <ShieldCheck size={14} aria-hidden="true" /> : <ShieldAlert size={14} aria-hidden="true" />}
          <span>
            {report.readiness.loadTransferReady === true
              ? t.readinessReady
              : report.readiness.loadTransferReady === false
                ? t.readinessPending
                : t.readinessNotApplicable}
          </span>
        </div>
        <p className="aks-ltr-note gg-mono">{t.solverNotice}</p>

        <div className="aks-ltr-kpis gg-mono">
          <div><small>{t.summaryLoads}</small><strong>{report.stats.surfaceLoadCount}</strong></div>
          <div><small>{t.summaryDerived}</small><strong>{report.stats.generatedMemberLoadCount}</strong></div>
          <div><small>{t.summaryUnassigned}</small><strong>{report.stats.unassignedRegionCount}</strong></div>
          <div><small>{t.summaryFem}</small><strong>{report.stats.femDescriptorCount}</strong></div>
        </div>

        <div className="aks-ltr-tabs" role="tablist">
          {(["inspect", "author", "layers"] as const).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`aks-ltr-tab ${tab === key ? "is-active" : ""}`}
              onClick={() => setTab(key)}
            >
              {key === "author" && <Plus size={12} aria-hidden="true" />}
              {key === "layers" && <Layers size={12} aria-hidden="true" />}
              <span>{t.tabs[key]}</span>
            </button>
          ))}
        </div>

        {tab === "inspect" && (
          <div className="aks-ltr-body">
            <label className="aks-ltr-field">
              <span>{t.caseFilter}</span>
              <select
                value={display.caseFilter}
                onChange={(e) => display.setCaseFilter(e.target.value)}
              >
                <option value="all">{t.allCases}</option>
                {model.loadCases.map((lc) => (
                  <option key={lc.id} value={lc.id}>{lc.label}</option>
                ))}
              </select>
            </label>

            {filteredResults.length === 0 ? (
              <p className="aks-ltr-empty">{t.noResults}</p>
            ) : (
              <ul className="aks-ltr-list">
                {filteredResults.map((res) => (
                  <li key={`${res.surfaceId}:${res.loadId}`} className="aks-ltr-card">
                    <div className="aks-ltr-card__head">
                      <strong>{res.loadLabel} · {res.surfaceLabel}</strong>
                      <span className={`aks-ltr-status aks-ltr-status--${res.conservation.status} gg-mono`}>
                        {t.statuses[res.conservation.status]}
                      </span>
                    </div>
                    <div className="aks-ltr-card__meta gg-mono">
                      <span>{t.strategies[res.resolvedStrategy]}</span>
                      <span>{t.sourceForce}: {fmtKn(magnitude(res.sourceResultant.forceN))}</span>
                      <span>{t.transferredForce}: {fmtKn(magnitude(res.conservation.transferredForceN))}</span>
                      <span>{t.residualForce}: {fmtKn(magnitude(res.conservation.unassignedForceN))}</span>
                    </div>
                    {res.assumptions.length > 0 && (
                      <p className="aks-ltr-card__note">{res.assumptions[0]}</p>
                    )}
                    <div className="aks-ltr-card__actions">
                      <button
                        type="button"
                        className="gg-btn gg-btn--ghost gg-btn--sm"
                        onClick={() => onSelectEntity(res.surfaceId, true)}
                      >
                        {t.focusEntity}
                      </button>
                      <button
                        type="button"
                        className="gg-btn gg-btn--ghost gg-btn--sm"
                        onClick={() => onCommand({ type: "delete-load", id: res.loadId })}
                      >
                        {t.deleteSource}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {tab === "author" && (
          <div className="aks-ltr-body">
            {planarSurfaces.length === 0 ? (
              <p className="aks-ltr-empty">{t.noSurfaces}</p>
            ) : model.loadCases.length === 0 ? (
              <p className="aks-ltr-empty">{t.noCases}</p>
            ) : (
              <form className="aks-ltr-form" onSubmit={handleAuthorSubmit}>
                <label className="aks-ltr-field">
                  <span>{t.surface}</span>
                  <select value={activeSurface?.id ?? ""} onChange={(e) => { setSurfaceId(e.target.value); setSelectedSupportIds([]); }}>
                    {planarSurfaces.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </label>

                <label className="aks-ltr-field">
                  <span>{t.loadCase}</span>
                  <select value={activeCaseId} onChange={(e) => setCaseId(e.target.value)}>
                    {model.loadCases.map((lc) => (
                      <option key={lc.id} value={lc.id}>{lc.label}</option>
                    ))}
                  </select>
                </label>

                <label className="aks-ltr-field">
                  <span>{t.loadKind}</span>
                  <select value={kind} onChange={(e) => setKind(e.target.value as AuthorKind)}>
                    {(Object.keys(t.kinds) as AuthorKind[]).map((k) => (
                      <option key={k} value={k}>{t.kinds[k]}</option>
                    ))}
                  </select>
                </label>

                <label className="aks-ltr-field">
                  <span>{t.label}</span>
                  <input value={label} onChange={(e) => setLabel(e.target.value)} required maxLength={80} />
                </label>

                {kind !== "selfWeight" && (
                  <label className="aks-ltr-field">
                    <span>
                      {kind === "point" ? t.forceKn : kind === "line" ? t.intensityKnM : t.intensityKnM2}
                    </span>
                    <input type="number" step="any" value={intensityKn} onChange={(e) => setIntensityKn(e.target.value)} required />
                  </label>
                )}

                {(kind === "uniform" || kind === "regional") && (
                  <label className="aks-ltr-field">
                    <span>{t.areaBasis}</span>
                    <select value={areaBasis} onChange={(e) => setAreaBasis(e.target.value as SurfaceAreaBasis)}>
                      <option value="actual-surface">{t.areaBases["actual-surface"]}</option>
                      <option value="projected-horizontal">{t.areaBases["projected-horizontal"]}</option>
                    </select>
                  </label>
                )}

                {(kind === "regional" || kind === "line") && (
                  <label className="aks-ltr-field">
                    <span>{kind === "regional" ? t.regionBounds : t.lineCoords}</span>
                    <input value={boundsText} onChange={(e) => setBoundsText(e.target.value)} required />
                  </label>
                )}

                {kind === "point" && (
                  <label className="aks-ltr-field">
                    <span>{t.pointCoords}</span>
                    <input value={pointText} onChange={(e) => setPointText(e.target.value)} required />
                  </label>
                )}

                <label className="aks-ltr-field">
                  <span>{t.strategy}</span>
                  <select value={strategy} onChange={(e) => setStrategy(e.target.value as LoadTransferStrategyId)}>
                    {(Object.keys(t.strategies) as LoadTransferStrategyId[]).map((st) => (
                      <option key={st} value={st}>{t.strategies[st]}</option>
                    ))}
                  </select>
                </label>

                {strategy === "one-way" && (
                  <label className="aks-ltr-field">
                    <span>{t.spanDirection}</span>
                    <select value={spanAxis} onChange={(e) => setSpanAxis(e.target.value as "x" | "y")}>
                      <option value="x">{t.spanX}</option>
                      <option value="y">{t.spanY}</option>
                    </select>
                  </label>
                )}

                {strategy !== "fem-surface" && (
                  <label className="aks-ltr-field">
                    <span>{t.activeRepresentation}</span>
                    <select value={activeRep} onChange={(e) => setActiveRep(e.target.value as LoadActiveRepresentation)}>
                      <option value="member-equivalent">{t.representations["member-equivalent"]}</option>
                      <option value="fem-surface">{t.representations["fem-surface"]}</option>
                    </select>
                  </label>
                )}

                {confirmedMemberConns.length > 0 && (
                  <fieldset className="aks-ltr-fieldset">
                    <legend>{t.supportingMembersField}</legend>
                    <small>{t.allConfirmedSupports}</small>
                    {confirmedMemberConns.map((conn) => {
                      const mem = model.members.find((m) => m.id === conn.target.id);
                      const checked = selectedSupportIds.includes(conn.target.id);
                      return (
                        <label key={conn.id} className="aks-ltr-check">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setSelectedSupportIds((prev) =>
                                e.target.checked ? [...prev, conn.target.id] : prev.filter((id) => id !== conn.target.id),
                              );
                            }}
                          />
                          <span>{mem?.label ?? conn.target.id}</span>
                        </label>
                      );
                    })}
                  </fieldset>
                )}

                <button type="submit" className="gg-btn gg-btn--primary gg-btn--sm">
                  {t.createAction}
                </button>
              </form>
            )}
          </div>
        )}

        {tab === "layers" && (
          <div className="aks-ltr-body">
            <label className="aks-ltr-check aks-ltr-check--master">
              <input
                type="checkbox"
                checked={display.enabled}
                onChange={(e) => display.setEnabled(e.target.checked)}
              />
              <strong>{t.layersTitle}</strong>
            </label>
            <div className="aks-ltr-layers">
              {layerKeysOrdered.map((key) => (
                <label key={key} className="aks-ltr-check">
                  <input
                    type="checkbox"
                    checked={display.layers[key]}
                    onChange={() => display.toggleLayer(key)}
                  />
                  <span>{t.layers[key]}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </section>
    </ViewerPopover>
  );
}

/**
 * Surface Inspector extension (LTR-15): shows area, openings, applied loads,
 * transfer strategy, receiving members, transferred/residual forces, conservation, and diagnostics.
 */
export function SurfaceLoadTransferInspector({
  surface,
  model,
  report,
  tolerance,
  onSelectEntity,
}: {
  surface: PlanarStructuralSurface;
  model: StructuralModel;
  report: LoadTransferReport;
  tolerance: number;
  onSelectEntity: (id: string) => void;
}) {
  const { locale } = useI18n();
  const t = loadTransferCopy(locale);
  const geom = evaluateSurfaceGeometry(surface, tolerance);
  const results: readonly SurfaceLoadTransferResult[] = report.results.filter((r) => r.surfaceId === surface.id);
  const confirmedOpenings = surface.openings.filter((o) => o.kind === "through" && o.confirmation === "confirmed").length;
  const membersById = new Map(model.members.map((m) => [m.id, m]));

  return (
    <details className="aks-disclosure aks-ltr-inspector" open={results.length > 0}>
      <summary>{t.inspectorSurfaceTitle} ({results.length})</summary>
      <dl className="aks-project-facts">
        <dt>{t.grossNetArea}</dt>
        <dd className="gg-mono">
          {geom.properties ? `${fmtArea(geom.properties.grossAreaM2)} / ${fmtArea(geom.properties.netAreaM2)}` : "—"}
        </dd>
        <dt>{t.openings}</dt>
        <dd className="gg-mono">{confirmedOpenings}</dd>
      </dl>
      {results.length === 0 ? (
        <p className="aks-ltr-empty">{t.noResults}</p>
      ) : (
        <ul className="aks-ltr-list">
          {results.map((res) => (
            <li key={res.loadId} className="aks-ltr-card">
              <div className="aks-ltr-card__head">
                <strong>{res.loadLabel}</strong>
                <span className={`aks-ltr-status aks-ltr-status--${res.conservation.status} gg-mono`}>
                  {t.statuses[res.conservation.status]}
                </span>
              </div>
              <dl className="aks-project-facts">
                <dt>{t.loadedArea}</dt><dd className="gg-mono">{fmtArea(res.loadedAreaM2)}</dd>
                <dt>{t.strategy}</dt><dd>{t.strategies[res.resolvedStrategy]}</dd>
                <dt>{t.sourceForce}</dt><dd className="gg-mono">{fmtKn(magnitude(res.sourceResultant.forceN))}</dd>
                <dt>{t.transferredForce}</dt><dd className="gg-mono">{fmtKn(magnitude(res.conservation.transferredForceN))}</dd>
                <dt>{t.residualForce}</dt><dd className="gg-mono">{fmtKn(magnitude(res.conservation.unassignedForceN))}</dd>
                <dt>{t.receivers}</dt>
                <dd>
                  {res.provenance.receiverMemberIds.length === 0 ? "—" : res.provenance.receiverMemberIds.map((mId) => (
                    <button key={mId} type="button" className="aks-link-chip" onClick={() => onSelectEntity(mId)}>
                      {membersById.get(mId)?.label ?? mId}
                    </button>
                  ))}
                </dd>
              </dl>
              {res.diagnostics.filter((d) => d.severity !== "info").length > 0 && (
                <ul className="aks-ltr-diags">
                  {res.diagnostics.filter((d) => d.severity !== "info").map((d, i) => (
                    <li key={i}><small>{d.code}: {d.message}</small></li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

/**
 * Member Inspector extension (LTR-15): displays read-only derived loads received from
 * analytical surfaces, source references, load cases, and total loading by case.
 */
export function MemberDerivedLoadsInspector({
  member,
  model,
  report,
  onSelectEntity,
}: {
  member: StructuralMember;
  model: StructuralModel;
  report: LoadTransferReport;
  onSelectEntity: (id: string) => void;
}) {
  const { locale } = useI18n();
  const t = loadTransferCopy(locale);
  const summary = report.memberSummaries.get(member.id);
  const surfacesById = new Map(model.surfaces.map((s) => [s.id, s]));
  const casesById = new Map(model.loadCases.map((c) => [c.id, c]));

  return (
    <details className="aks-disclosure aks-ltr-inspector" open={Boolean(summary?.derivedLoads.length)}>
      <summary>
        {t.inspectorMemberTitle} ({summary?.derivedLoads.length ?? 0})
      </summary>
      {!summary || summary.derivedLoads.length === 0 ? (
        <p className="aks-ltr-empty">{t.noReceivedLoads}</p>
      ) : (
        <>
          <p className="aks-ltr-readonly gg-mono">{t.readOnlyBadge}</p>
          <ul className="aks-ltr-list">
            {summary.derivedLoads.map((eq) => (
              <li key={eq.id} className="aks-ltr-card">
                <div className="aks-ltr-card__head">
                  <strong>{eq.distributionKind} · {eq.transferMethod}</strong>
                  <span className="gg-mono">{fmtKn(magnitude(eq.resultant.forceN))}</span>
                </div>
                <div className="aks-ltr-card__meta gg-mono">
                  <span>{casesById.get(eq.caseId ?? "")?.label ?? eq.caseId ?? "—"}</span>
                  <span>[{(eq.startPosition * 100).toFixed(0)}% → {(eq.endPosition * 100).toFixed(0)}%]</span>
                  <button
                    type="button"
                    className="aks-link-chip"
                    onClick={() => onSelectEntity(eq.sourceSurfaceId)}
                  >
                    {surfacesById.get(eq.sourceSurfaceId)?.label ?? eq.sourceSurfaceId}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <dl className="aks-project-facts">
            <dt>{t.totalByCase}</dt>
            <dd className="gg-mono">
              {Object.entries(summary.totalForceByCaseN).map(([cId, f]) => (
                <div key={cId}>
                  {casesById.get(cId)?.label ?? cId}: {fmtKn(magnitude(f))}
                </div>
              ))}
            </dd>
          </dl>
        </>
      )}
    </details>
  );
}
