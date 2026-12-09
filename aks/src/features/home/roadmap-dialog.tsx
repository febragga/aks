"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, ExternalLink, GitBranch, X } from "lucide-react";
import {
  milestonesByPhase,
  ROADMAP_META,
  ROADMAP_MILESTONES,
  ROADMAP_PHASES,
  ROADMAP_STATUS_LABELS,
  type RoadmapLocale,
  type RoadmapPhaseId,
} from "../../lib/aks/roadmap";
import { product } from "../../lib/akg/product";
import { BrandMarkIcon } from "../viewer/components/icons";

const UI_COPY: Readonly<
  Record<
    RoadmapLocale,
    {
      title: string;
      subtitle: string;
      close: string;
      currentVersion: string;
      nextMilestone: string;
      allPhases: string;
      phaseFilterAria: string;
      deliverables: string;
      dependencies: string;
      noDependencies: string;
      limitations: string;
      documentation: string;
      footerNote: string;
      viewSource: string;
      milestonesCount: (count: number) => string;
    }
  >
> = {
  "pt-BR": {
    title: "Roadmap técnico do AKS",
    subtitle: "Architecture, Knowledge & Structures · Evolução por macrofases",
    close: "Fechar roadmap",
    currentVersion: "Versão atual",
    nextMilestone: "Próxima etapa",
    allPhases: "Todas as macrofases",
    phaseFilterAria: "Filtrar roadmap por macrofase",
    deliverables: "Entregáveis",
    dependencies: "Dependências",
    noDependencies: "Base inicial",
    limitations: "Limitações conhecidas",
    documentation: "Relatórios e documentação",
    footerNote:
      "A validação matemática acompanha cada etapa computacional. Sem datas fictícias nem percentuais arbitrários.",
    viewSource: "Abrir ROADMAP.md",
    milestonesCount: (count) => `${count} etapas`,
  },
  en: {
    title: "AKS Technical Roadmap",
    subtitle: "Architecture, Knowledge & Structures · Phased engineering plan",
    close: "Close roadmap",
    currentVersion: "Current version",
    nextMilestone: "Next milestone",
    allPhases: "All macrophases",
    phaseFilterAria: "Filter roadmap by macrophase",
    deliverables: "Deliverables",
    dependencies: "Dependencies",
    noDependencies: "Initial baseline",
    limitations: "Known limitations",
    documentation: "Technical reports & docs",
    footerNote:
      "Mathematical verification accompanies every computational milestone. No fictional release dates or arbitrary percentages.",
    viewSource: "Open ROADMAP.md",
    milestonesCount: (count) => `${count} milestones`,
  },
  fr: {
    title: "Feuille de route technique AKS",
    subtitle: "Architecture, Knowledge & Structures · Plan d’ingénierie par phases",
    close: "Fermer la feuille de route",
    currentVersion: "Version actuelle",
    nextMilestone: "Prochaine étape",
    allPhases: "Toutes les macrophases",
    phaseFilterAria: "Filtrer la feuille de route par macrophase",
    deliverables: "Livrables",
    dependencies: "Dépendances",
    noDependencies: "Base initiale",
    limitations: "Limites connues",
    documentation: "Rapports techniques et documentation",
    footerNote:
      "La validation mathématique accompagne chaque étape de calcul. Aucune date fictive ni pourcentage arbitraire.",
    viewSource: "Ouvrir ROADMAP.md",
    milestonesCount: (count) => `${count} étapes`,
  },
};

const milestoneById = new Map(ROADMAP_MILESTONES.map((item) => [item.id, item]));

export function RoadmapDialog({
  open,
  locale,
  onClose,
}: {
  open: boolean;
  locale: RoadmapLocale;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [phaseFilter, setPhaseFilter] = useState<RoadmapPhaseId | "all">("all");
  const copy = UI_COPY[locale];
  const groups = useMemo(() => milestonesByPhase(), []);
  const visibleGroups = useMemo(
    () => (phaseFilter === "all" ? groups : groups.filter(({ phase }) => phase.id === phaseFilter)),
    [groups, phaseFilter],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Progressive fallback for browsers lacking native `<dialog closedby="any">` (e.g. Safari).
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof HTMLDialogElement === "undefined" || "closedBy" in HTMLDialogElement.prototype) return;
    let pressedOutside = false;
    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    const onDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event);
    };
    const onUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event) && dialog.open) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="gg-dialog aks-roadmap-dialog"
      aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = "";
        onClose();
      }}
    >
      <div className="gg-dialog__surface aks-roadmap-surface">
        <header className="aks-roadmap-header">
          <div className="aks-roadmap-header__top">
            <div className="aks-roadmap-brand">
              <BrandMarkIcon className="aks-roadmap-brand__mark" aria-hidden="true" />
              <div>
                <h2 id={titleId} className="aks-roadmap-title">
                  {copy.title}
                </h2>
                <p className="aks-roadmap-subtitle gg-mono">{copy.subtitle}</p>
              </div>
            </div>
            <button
              type="button"
              className="gg-btn gg-btn--ghost aks-roadmap-close"
              onClick={() => dialogRef.current?.close()}
              aria-label={copy.close}
              autoFocus
            >
              <X size={16} strokeWidth={1.8} aria-hidden="true" />
              <span>{copy.close}</span>
            </button>
          </div>

          <div className="aks-roadmap-status-bar">
            <div className="aks-roadmap-kpi">
              <span className="aks-roadmap-kpi__label gg-mono">{copy.currentVersion}</span>
              <strong className="aks-roadmap-kpi__value">
                <span className="gg-mono">{ROADMAP_META.currentVersion}</span> · {ROADMAP_META.currentName}
              </strong>
            </div>
            <div className="aks-roadmap-kpi aks-roadmap-kpi--next">
              <span className="aks-roadmap-kpi__label gg-mono">{copy.nextMilestone}</span>
              <strong className="aks-roadmap-kpi__value">
                <span className="gg-mono">{ROADMAP_META.nextVersion}</span> · {ROADMAP_META.nextName}
              </strong>
            </div>
          </div>

          <div className="aks-roadmap-filters" role="group" aria-label={copy.phaseFilterAria}>
            <button
              type="button"
              className="aks-roadmap-filter"
              aria-pressed={phaseFilter === "all"}
              onClick={() => setPhaseFilter("all")}
            >
              {copy.allPhases}
            </button>
            {ROADMAP_PHASES.map((phase) => (
              <button
                key={phase.id}
                type="button"
                className="aks-roadmap-filter"
                aria-pressed={phaseFilter === phase.id}
                onClick={() => setPhaseFilter(phase.id)}
              >
                <span className="gg-mono">0{phase.order}</span> {phase.name[locale]}
              </button>
            ))}
          </div>
        </header>

        <div className="gg-dialog__body aks-roadmap-body">
          {visibleGroups.map(({ phase, milestones }) => (
            <section key={phase.id} className="aks-roadmap-phase" aria-labelledby={`roadmap-phase-${phase.id}`}>
              <div className="aks-roadmap-phase__head">
                <span className="aks-roadmap-phase__num gg-mono">0{phase.order}</span>
                <div className="aks-roadmap-phase__titles">
                  <h3 id={`roadmap-phase-${phase.id}`}>{phase.name[locale]}</h3>
                  <p>{phase.summary[locale]}</p>
                </div>
                <span className="aks-roadmap-phase__count gg-mono">
                  {copy.milestonesCount(milestones.length)}
                </span>
              </div>

              <ol className="aks-roadmap-timeline">
                {milestones.map((milestone) => {
                  const isCurrent = milestone.id === ROADMAP_META.currentMilestoneId;
                  const isNext = milestone.id === ROADMAP_META.nextMilestoneId;
                  return (
                    <li
                      key={milestone.id}
                      className="aks-roadmap-node"
                      data-status={milestone.status}
                      data-current={isCurrent || undefined}
                      data-next={isNext || undefined}
                    >
                      <span className="aks-roadmap-marker" aria-hidden="true" />
                      <details
                        className="aks-roadmap-card"
                        open={isCurrent || isNext}
                        data-milestone={milestone.id}
                      >
                        <summary className="aks-roadmap-card__summary">
                          <span className="aks-roadmap-card__version gg-mono">{milestone.version}</span>
                          <span className="aks-roadmap-card__name">{milestone.name}</span>
                          <span className="aks-roadmap-badge gg-mono" data-status={milestone.status}>
                            {ROADMAP_STATUS_LABELS[milestone.status][locale]}
                          </span>
                          <ChevronDown className="aks-roadmap-card__chevron" size={15} aria-hidden="true" />
                        </summary>

                        <div className="aks-roadmap-card__body">
                          <p className="aks-roadmap-card__desc">{milestone.description[locale]}</p>

                          <div className="aks-roadmap-card__section">
                            <h4 className="gg-mono">{copy.deliverables}</h4>
                            <ul>
                              {milestone.deliverables.map((item, idx) => (
                                <li key={idx}>{item[locale]}</li>
                              ))}
                            </ul>
                          </div>

                          <div className="aks-roadmap-card__meta">
                            <div>
                              <h4 className="gg-mono">{copy.dependencies}</h4>
                              {milestone.dependencies.length > 0 ? (
                                <div className="aks-roadmap-chips">
                                  {milestone.dependencies.map((depId) => {
                                    const dep = milestoneById.get(depId);
                                    return (
                                      <span key={depId} className="aks-roadmap-chip gg-mono">
                                        {dep ? dep.version : depId}
                                      </span>
                                    );
                                  })}
                                </div>
                              ) : (
                                <span className="aks-roadmap-muted">{copy.noDependencies}</span>
                              )}
                            </div>

                            {milestone.limitations.length > 0 && (
                              <div>
                                <h4 className="gg-mono">{copy.limitations}</h4>
                                <ul className="aks-roadmap-limits">
                                  {milestone.limitations.map((lim, idx) => (
                                    <li key={idx}>{lim[locale]}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>

                          {milestone.docs.length > 0 && (
                            <div className="aks-roadmap-card__docs">
                              <h4 className="gg-mono">{copy.documentation}</h4>
                              <div className="aks-roadmap-doc-links">
                                {milestone.docs.map((doc) => (
                                  <a
                                    key={doc.repoPath}
                                    href={doc.href}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="aks-roadmap-doc-link"
                                  >
                                    <span>{doc.label[locale]}</span>
                                    <ExternalLink size={12} aria-hidden="true" />
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>

        <footer className="aks-roadmap-footer">
          <p className="aks-roadmap-footer__note">{copy.footerNote}</p>
          <div className="aks-roadmap-footer__actions">
            <a
              href={`${product.repositoryUrl}/blob/main/ROADMAP.md`}
              target="_blank"
              rel="noreferrer"
              className="gg-btn gg-btn--ghost"
            >
              <GitBranch size={14} aria-hidden="true" />
              <span>{copy.viewSource}</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
            <button
              type="button"
              className="gg-btn gg-btn--secondary"
              onClick={() => dialogRef.current?.close()}
            >
              {copy.close}
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  );
}
