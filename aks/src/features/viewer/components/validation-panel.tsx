"use client";

import { useMemo, useState } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, RefreshCw, ShieldCheck, Wrench } from "lucide-react";
import { useI18n } from "../../../lib/akg/i18n/provider";
import type { StructuralModel } from "../../../lib/aks/structural/model";
import {
  filterValidationIssues,
  type StructuralEntityKind,
  type ValidationCategory,
  type ValidationExecutionState,
  type ValidationFix,
  type ValidationIssue,
  type ValidationOrigin,
  type ValidationProfileId,
  type ValidationReport,
  type ValidationSeverity,
} from "../../../lib/aks/structural/validation";
import { validationCopy } from "../validation-copy";
import { surfaceCopy } from "../surface-copy";
import { ViewerPopover } from "./viewer-popover";

const PROFILES: readonly ValidationProfileId[] = ["standard-3d-frame", "axial-truss", "geometry-only", "full-audit"];
const SEVERITIES: readonly ValidationSeverity[] = ["error", "warning", "info"];
const CATEGORIES: readonly ValidationCategory[] = [
  "integrity",
  "geometry",
  "connectivity",
  "kinematics",
  "constraints",
  "mechanism-screening",
  "section",
  "material",
  "boundary",
  "load",
  "ifc-consistency",
];

export interface ValidationPanelProps {
  model: StructuralModel;
  report: ValidationReport | null;
  upToDate: boolean;
  profile: ValidationProfileId;
  highlightEnabled: boolean;
  onProfileChange: (profile: ValidationProfileId) => void;
  onValidate: () => void;
  onToggleHighlight: (enabled: boolean) => void;
  onSelectIssue: (issue: ValidationIssue, fit?: boolean) => void;
  onApplyFix: (fix: ValidationFix) => { readonly ok: boolean; readonly error?: string };
}

export function ValidationPopoverButton(props: ValidationPanelProps) {
  const { locale } = useI18n();
  const c = validationCopy(locale);
  const { report, upToDate } = props;
  const badge = report ? report.counts.errors + report.counts.warnings : undefined;
  const active = Boolean(report && report.counts.errors > 0);

  return (
    <ViewerPopover
      label={c.button}
      title={c.title}
      icon={<ShieldCheck size={16} aria-hidden="true" />}
      popupClassName="aks-validation-popover"
      active={active}
      badge={badge || undefined}
      onOpenChange={(open) => {
        if (open && (!report || !upToDate)) props.onValidate();
      }}
    >
      <ValidationWorkspacePanel {...props} />
    </ViewerPopover>
  );
}

export function ValidationWorkspacePanel({
  model,
  report,
  upToDate,
  profile,
  highlightEnabled,
  onProfileChange,
  onValidate,
  onToggleHighlight,
  onSelectIssue,
  onApplyFix,
}: ValidationPanelProps) {
  const { locale } = useI18n();
  const c = validationCopy(locale);

  const [severityFilter, setSeverityFilter] = useState<"" | ValidationSeverity>("");
  const [categoryFilter, setCategoryFilter] = useState<"" | ValidationCategory>("");
  const [ruleFilter, setRuleFilter] = useState("");
  const [entityKindFilter, setEntityKindFilter] = useState<"" | StructuralEntityKind>("");
  const [originFilter, setOriginFilter] = useState<"" | ValidationOrigin>("");
  const [fixableOnly, setFixableOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [previewFixId, setPreviewFixId] = useState<string | null>(null);
  const [fixFeedback, setFixFeedback] = useState<string | null>(null);

  const entityLabels = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of [
      ...model.nodes,
      ...model.members,
      ...model.surfaces,
      ...model.sections,
      ...model.materials,
      ...model.supports,
      ...model.releases,
      ...model.connections,
      ...model.loadCases,
      ...model.loads,
      ...model.combinations,
      ...(model.groups ?? []),
    ]) {
      map.set(item.id, item.label);
    }
    map.set(model.id, model.label);
    return map;
  }, [model]);

  const effectiveState: ValidationExecutionState = !report ? "not-validated" : !upToDate ? "outdated" : report.state;

  const availableRules = useMemo(
    () => (report ? [...new Set(report.issues.map((i) => i.ruleId))].sort() : []),
    [report],
  );
  const availableEntityKinds = useMemo(
    () => (report ? ([...new Set(report.issues.map((i) => i.entityKind))].sort() as StructuralEntityKind[]) : []),
    [report],
  );
  const availableOrigins = useMemo(
    () => (report ? ([...new Set(report.issues.map((i) => i.origin))].sort() as ValidationOrigin[]) : []),
    [report],
  );

  const filteredIssues = useMemo(() => {
    if (!report) return [];
    return filterValidationIssues(
      report.issues,
      {
        severities: severityFilter ? [severityFilter] : undefined,
        categories: categoryFilter ? [categoryFilter] : undefined,
        ruleId: ruleFilter || undefined,
        entityKind: entityKindFilter || undefined,
        origin: originFilter || undefined,
        fixableOnly,
        search,
      },
      entityLabels,
    );
  }, [report, severityFilter, categoryFilter, ruleFilter, entityKindFilter, originFilter, fixableOnly, search, entityLabels]);

  const activeIssue = useMemo(
    () => filteredIssues.find((i) => i.id === selectedIssueId) ?? filteredIssues[0] ?? null,
    [filteredIssues, selectedIssueId],
  );

  return (
    <section className="aks-validation-panel" data-aks-panel="validation" aria-label={c.title}>
      <header className="aks-validation-head">
        <div className="aks-validation-head__title">
          <strong>{c.title}</strong>
          <span className="aks-validation-state gg-mono" data-state={effectiveState}>
            {c.states[effectiveState]}
          </span>
        </div>
        <div className="aks-validation-head__controls">
          <label className="aks-validation-profile">
            <span className="visually-hidden">{c.profile}</span>
            <select
              aria-label={c.profile}
              value={profile}
              onChange={(e) => onProfileChange(e.target.value as ValidationProfileId)}
            >
              {PROFILES.map((id) => (
                <option key={id} value={id}>
                  {c.profiles[id]}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="gg-btn gg-btn--primary gg-btn--sm" onClick={onValidate}>
            <RefreshCw size={13} aria-hidden="true" />
            <span>{report ? c.revalidate : c.run}</span>
          </button>
        </div>
      </header>

      <div className="aks-validation-bar">
        <label className="aks-inline-check">
          <input
            type="checkbox"
            checked={highlightEnabled}
            onChange={(e) => onToggleHighlight(e.target.checked)}
          />
          {c.highlightToggle}
        </label>
      </div>

      {report && !upToDate && (
        <div className="aks-validation-outdated" role="status">
          <AlertTriangle size={14} aria-hidden="true" />
          <span>{c.readiness.outdatedWarning}</span>
        </div>
      )}

      {report && (
        <>
          <div className="aks-validation-counts gg-mono gg-tabular" aria-label={c.title}>
            <div data-kind="error">
              <span>{c.counts.errors}</span>
              <strong>{report.counts.errors}</strong>
            </div>
            <div data-kind="warning">
              <span>{c.counts.warnings}</span>
              <strong>{report.counts.warnings}</strong>
            </div>
            <div data-kind="info">
              <span>{c.counts.infos}</span>
              <strong>{report.counts.infos}</strong>
            </div>
            <div data-kind="passed">
              <span>{c.counts.passed}</span>
              <strong>{report.counts.passedRules}</strong>
            </div>
            <div data-kind="na">
              <span>{c.counts.notApplicable}</span>
              <strong>{report.counts.notApplicableRules}</strong>
            </div>
            <div data-kind="inconclusive">
              <span>{c.counts.inconclusive}</span>
              <strong>{report.counts.inconclusiveRules}</strong>
            </div>
          </div>

          <div className="aks-validation-readiness" data-valid={upToDate && report.readiness.modelValid}>
            <div className="aks-validation-readiness__head">
              <strong>{c.readiness.title}</strong>
              <span className="aks-validation-readiness__status">
                {c.readinessStatus[upToDate ? report.readiness.statusKey : "validation-incomplete"]}
              </span>
            </div>
            <div className="aks-validation-readiness__flags gg-mono">
              <span>
                {c.readiness.modelValid}:{" "}
                <strong>{upToDate && report.readiness.modelValid ? c.readiness.yes : c.readiness.no}</strong>
              </span>
              <span>
                {c.readiness.solverReady}: <strong>{c.readiness.no} (false)</strong>
              </span>
            </div>
            {report.readiness.surfaceModelReady !== "not-applicable" && <div className="aks-validation-gates">
              {([
                ["surfaceReady", report.readiness.surfaceModelReady],
                ["geometryValid", report.readiness.surfaceGeometryValid],
                ["propertiesValid", report.readiness.surfacePropertiesValid],
                ["connections", report.readiness.surfaceConnectionsChecked],
                ["boundaries", report.readiness.surfaceBoundaryConditionsChecked],
                ["loadTransfer", report.readiness.loadTransferReady],
              ] as const).map(([key, ready]) => <span key={key} className="aks-validation-gate" data-ok={upToDate && ready === true}>
                {surfaceCopy(locale)(key)} · {upToDate && ready === true ? c.readiness.yes : surfaceCopy(locale)("missing")}
              </span>)}
            </div>}
            <div className="aks-validation-gates">
              {(
                [
                  ["integrity", report.readiness.referentialIntegrity],
                  ["geometry", report.readiness.geometryValid],
                  ["properties", report.readiness.propertiesConsistent],
                  ["boundary", report.readiness.boundaryConditionsValid],
                  ["loads", report.readiness.loadsValid],
                ] as const
              ).map(([key, ok]) => (
                <span key={key} className="aks-validation-gate" data-ok={ok}>
                  {ok ? <CheckCircle2 size={11} aria-hidden="true" /> : <AlertCircle size={11} aria-hidden="true" />}
                  {c.readiness.gates[key]}
                </span>
              ))}
            </div>
            <small className="aks-validation-note">{c.readiness.solverUnavailableNote}</small>
          </div>

          <div className="aks-validation-filters">
            <input
              type="search"
              aria-label={c.filters.searchPlaceholder}
              placeholder={c.filters.searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="aks-validation-filters__row">
              <select
                aria-label={c.filters.severity}
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value as "" | ValidationSeverity)}
              >
                <option value="">
                  {c.filters.severity}: {c.filters.all}
                </option>
                {SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {c.severities[s]}
                  </option>
                ))}
              </select>
              <select
                aria-label={c.filters.category}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as "" | ValidationCategory)}
              >
                <option value="">
                  {c.filters.category}: {c.filters.all}
                </option>
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {c.categories[cat]}
                  </option>
                ))}
              </select>
              <select
                aria-label={c.filters.rule}
                value={ruleFilter}
                onChange={(e) => setRuleFilter(e.target.value)}
              >
                <option value="">
                  {c.filters.rule}: {c.filters.all}
                </option>
                {availableRules.map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
              <select
                aria-label={c.filters.entityKind}
                value={entityKindFilter}
                onChange={(e) => setEntityKindFilter(e.target.value as "" | StructuralEntityKind)}
              >
                <option value="">
                  {c.filters.entityKind}: {c.filters.all}
                </option>
                {availableEntityKinds.map((kind) => (
                  <option key={kind} value={kind}>
                    {c.entityKinds[kind]}
                  </option>
                ))}
              </select>
              <select
                aria-label={c.filters.origin}
                value={originFilter}
                onChange={(e) => setOriginFilter(e.target.value as "" | ValidationOrigin)}
              >
                <option value="">
                  {c.filters.origin}: {c.filters.all}
                </option>
                {availableOrigins.map((orig) => (
                  <option key={orig} value={orig}>
                    {c.origins[orig]}
                  </option>
                ))}
              </select>
            </div>
            <label className="aks-inline-check">
              <input
                type="checkbox"
                checked={fixableOnly}
                onChange={(e) => setFixableOnly(e.target.checked)}
              />
              {c.filters.fixableOnly}
            </label>
          </div>

          <div className="aks-validation-list-wrap">
            {filteredIssues.length === 0 ? (
              <p className="aks-project-meta">{c.inspector.noIssues}</p>
            ) : (
              <ul className="aks-validation-list" aria-label={c.title}>
                {filteredIssues.slice(0, 80).map((issue) => {
                  const selected = activeIssue?.id === issue.id;
                  return (
                    <li key={issue.id} data-severity={issue.severity} data-selected={selected || undefined}>
                      <button
                        type="button"
                        className="aks-validation-row"
                        aria-pressed={selected}
                        onClick={() => {
                          setSelectedIssueId(issue.id);
                          setPreviewFixId(null);
                          setFixFeedback(null);
                          onSelectIssue(issue, false);
                        }}
                      >
                        <span className="aks-validation-row__icon" aria-hidden="true">
                          {issue.severity === "error" ? (
                            <AlertCircle size={13} />
                          ) : issue.severity === "warning" ? (
                            <AlertTriangle size={13} />
                          ) : (
                            <Info size={13} />
                          )}
                        </span>
                        <span className="aks-validation-row__body">
                          <span className="aks-validation-row__meta gg-mono">
                            <strong>{issue.ruleId}</strong> · {c.categories[issue.category]}
                            {issue.fix && issue.fix.safety === "safe-deterministic" && (
                              <span className="aks-validation-fix-tag">
                                <Wrench size={10} aria-hidden="true" /> {c.inspector.fixSafeTag}
                              </span>
                            )}
                          </span>
                          <span className="aks-validation-row__msg">{c.formatMessage(issue)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="aks-validation-inspector" data-aks-panel="validation-inspector" aria-label={c.inspector.title}>
            {!activeIssue ? (
              <p className="aks-project-meta">{c.inspector.empty}</p>
            ) : (
              <>
                <div className="aks-validation-inspector__head">
                  <strong className="gg-mono">
                    {activeIssue.ruleId} · {c.severities[activeIssue.severity]}
                  </strong>
                  <div className="aks-validation-inspector__actions">
                    <button
                      type="button"
                      className="gg-btn gg-btn--secondary gg-btn--sm"
                      onClick={() => onSelectIssue(activeIssue, false)}
                    >
                      {c.inspector.select}
                    </button>
                    <button
                      type="button"
                      className="gg-btn gg-btn--secondary gg-btn--sm"
                      onClick={() => onSelectIssue(activeIssue, true)}
                    >
                      {c.inspector.fit}
                    </button>
                  </div>
                </div>
                <p className="aks-validation-inspector__msg">{c.formatMessage(activeIssue)}</p>
                <dl className="aks-validation-facts">
                  <dt>{c.inspector.entities}</dt>
                  <dd className="gg-mono">
                    {activeIssue.entityIds.map((id) => entityLabels.get(id) ?? id).join(", ")}
                  </dd>
                  <dt>{c.inspector.properties}</dt>
                  <dd className="gg-mono">{activeIssue.properties.join(", ")}</dd>
                  {activeIssue.evidence.foundValue !== undefined && (
                    <>
                      <dt>{c.inspector.found}</dt>
                      <dd className="gg-mono">
                        {String(activeIssue.evidence.foundValue)}
                        {activeIssue.evidence.unit ? ` ${activeIssue.evidence.unit}` : ""}
                      </dd>
                    </>
                  )}
                  {activeIssue.evidence.expectedValue !== undefined && (
                    <>
                      <dt>{c.inspector.expected}</dt>
                      <dd className="gg-mono">
                        {String(activeIssue.evidence.expectedValue)}
                        {activeIssue.evidence.unit ? ` ${activeIssue.evidence.unit}` : ""}
                      </dd>
                    </>
                  )}
                  <dt>{c.inspector.suggestion}</dt>
                  <dd>{c.formatSuggestion(activeIssue)}</dd>
                </dl>

                {activeIssue.fix && activeIssue.fix.safety === "safe-deterministic" ? (
                  <div className="aks-validation-fix-box">
                    {previewFixId !== activeIssue.fix.id ? (
                      <button
                        type="button"
                        className="gg-btn gg-btn--primary gg-btn--sm"
                        disabled={!upToDate}
                        onClick={() => {
                          setPreviewFixId(activeIssue.fix!.id);
                          setFixFeedback(null);
                        }}
                      >
                        <Wrench size={13} aria-hidden="true" />
                        <span>{c.inspector.fixPreview}</span>
                      </button>
                    ) : (
                      <div className="aks-validation-fix-preview">
                        <ul>
                          {activeIssue.fix.preview.changes.map((line, i) => (
                            <li key={i}>{line}</li>
                          ))}
                        </ul>
                        <small className="gg-mono">
                          {c.inspector.fixPreconditions}: {activeIssue.fix.preconditions.join(" · ")}
                        </small>
                        <div className="aks-validation-inspector__actions">
                          <button
                            type="button"
                            className="gg-btn gg-btn--primary gg-btn--sm"
                            onClick={() => {
                              const res = onApplyFix(activeIssue.fix!);
                              if (res.ok) {
                                setPreviewFixId(null);
                                setFixFeedback(c.inspector.fixApplied);
                              } else {
                                setFixFeedback(res.error ?? "fix-failed");
                              }
                            }}
                          >
                            {c.inspector.fixApply}
                          </button>
                          <button
                            type="button"
                            className="gg-btn gg-btn--ghost gg-btn--sm"
                            onClick={() => setPreviewFixId(null)}
                          >
                            {c.inspector.fixCancel}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <small className="aks-validation-note">
                    {activeIssue.fixSafety === "engineering-decision"
                      ? c.inspector.fixEngineeringDecision
                      : c.inspector.fixUnavailable}
                  </small>
                )}

                {fixFeedback && (
                  <p className="aks-validation-feedback" role="status">
                    {fixFeedback}
                  </p>
                )}
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
