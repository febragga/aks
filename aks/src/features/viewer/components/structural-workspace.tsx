"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Crosshair, Download, Info, Layers, Search } from "lucide-react";
import { useI18n } from "../../../lib/akg/i18n/provider";
import { localizeIfcClass } from "../../../lib/akg/i18n/glossary";
import type { ImportedScene } from "../../../lib/geogen/importers/akg-gltf";
import { buildStructuralExplorer } from "../../../lib/aks/structural-explorer";
import { buildAnalyticalDataInventory } from "../../../lib/aks/analytical-inventory";
import { buildGeometryDiagnostics } from "../../../lib/aks/geometry-diagnostics";
import type { AnalyticalCategoryId, LoadBearingEvidence } from "../../../lib/aks/contracts";
import { useViewerStore } from "../state/viewer-store";
import { downloadFile } from "./download-file";

const COPY = {
  "pt-BR": {
    structuralTitle: "Informações Estruturais",
    structuralSubtitle: "Inspeção física IFC baseada apenas em evidências declaradas (sem inferência automática).",
    searchPlaceholder: "Filtrar por nome, GlobalId, perfil, material...",
    allClasses: "Todas as classes",
    allLoadBearing: "Qualquer estado estrutural",
    declaredStructural: "Estrutural declarado (LoadBearing = true)",
    declaredNonStructural: "Não estrutural (LoadBearing = false)",
    undeclared: "Não declarado no IFC",
    badgeDeclared: "LoadBearing",
    badgeNonStructural: "Não estrutural",
    badgeUndeclared: "Não declarado",
    statCandidates: "Candidatos",
    statDeclared: "Estruturais",
    statMaterials: "Com material",
    statProfiles: "Com perfil",
    statQuantities: "Com quantit.",
    statAnalytical: "Vínc. analítico",
    noElements: "Nenhum elemento corresponde aos filtros ativos.",
    profileLabel: "Perfil / Seção",
    materialLabel: "Material",
    storeyLabel: "Pavimento",
    quantitiesLabel: "Quantitativos",
    provenanceLabel: "Proveniência",
    exportCsv: "CSV",
    exportJson: "JSON",
    locate: "Enquadrar",
    analyticalTitle: "Inventário de Dados Analíticos",
    analyticalDisclaimer:
      "A presença de entidades IfcStructural* não valida equilíbrio, conectividade topológica ou prontidão para cálculo estrutural.",
    statusLabels: {
      "physical-only": "Modelo físico sem informações analíticas identificadas",
      "partial-analytical": "Modelo com dados analíticos parciais",
      "structured-analytical": "Modelo com entidades e relações analíticas identificadas",
      "unsupported-only": "Somente entidades analíticas não suportadas",
    },
    categories: {
      analysisModel: "Modelos de Análise (IfcStructuralAnalysisModel)",
      structuralMember: "Membros Estruturais (Curva / Superfície)",
      structuralConnection: "Conexões Estruturais (Ponto / Curva / Superfície)",
      memberConnectionRel: "Relações Membro–Conexão (IfcRelConnectsStructuralMember)",
      boundaryCondition: "Condições de Contorno / Apoios (IfcBoundaryCondition)",
      structuralAction: "Ações Estruturais (IfcStructuralAction)",
      structuralLoad: "Carregamentos (IfcStructuralLoad)",
      loadGroup: "Grupos de Carga (IfcStructuralLoadGroup)",
      loadCase: "Casos de Carga (IfcStructuralLoadCase)",
      resultGroup: "Grupos de Resultados (IfcStructuralResultGroup)",
    } as Record<AnalyticalCategoryId, string>,
    recognizedEntities: "Entidades reconhecidas",
    analyticalRels: "Relações analíticas",
    withoutGeom: "Sem geometria",
    missingCats: "Categorias ausentes",
    unsupportedTitle: "Entidades não suportadas",
    limitationsTitle: "Limitações da V0.1.0",
    limitationLabels: {
      "analytical-topological-derivation-deferred-v0.2":
        "Interpretação geométrica e derivação topológica do modelo analítico previstas para a V0.2.",
      "analytical-wireframe-overlay-not-generated-from-physical-meshes":
        "O AKS não fabrica barras ou nós analíticos automaticamente a partir de malhas físicas.",
      "presence-of-analytical-entities-does-not-validate-solver-readiness":
        "Nenhum solver estrutural é executado na V0.1.0; resultados e esforços não são simulados.",
      "ifc4x3-experimental-support": "Schema IFC4.3 carregado em modo experimental.",
    } as Record<string, string>,
    diagTitle: "Diagnóstico Geométrico",
    diagSchema: "Schema IFC",
    diagUnit: "Unidade linear",
    diagStep: "Linhas STEP",
    diagProducts: "Produtos / Renderizados",
    diagNoRep: "Sem representação",
    diagFailed: "Falhas de malha",
    diagTriangles: "Triângulos",
    diagBounds: "Envoltória (m)",
    diagGuids: "GlobalIds dup. / inv.",
    diagRels: "Relações incompletas",
    diagBvhNote: "Núcleo BVH e consultas de proximidade preservados para validação topológica futura (V0.2); proximidade geométrica não comprova conectividade estrutural.",
  },
  en: {
    structuralTitle: "Structural Information",
    structuralSubtitle: "Physical IFC inspection grounded strictly in declared evidence (no fabricated properties).",
    searchPlaceholder: "Filter by name, GlobalId, profile, material...",
    allClasses: "All classes",
    allLoadBearing: "Any load-bearing status",
    declaredStructural: "Declared structural (LoadBearing = true)",
    declaredNonStructural: "Non-structural (LoadBearing = false)",
    undeclared: "Undeclared in IFC",
    badgeDeclared: "LoadBearing",
    badgeNonStructural: "Non-structural",
    badgeUndeclared: "Undeclared",
    statCandidates: "Candidates",
    statDeclared: "Structural",
    statMaterials: "Material",
    statProfiles: "Profile",
    statQuantities: "Quantities",
    statAnalytical: "Analytical link",
    noElements: "No elements match the active filters.",
    profileLabel: "Profile / Section",
    materialLabel: "Material",
    storeyLabel: "Storey",
    quantitiesLabel: "Quantities",
    provenanceLabel: "Provenance",
    exportCsv: "CSV",
    exportJson: "JSON",
    locate: "Frame",
    analyticalTitle: "Analytical Data Inventory",
    analyticalDisclaimer:
      "The presence of IfcStructural* entities does not validate equilibrium, topological connectivity, or solver readiness.",
    statusLabels: {
      "physical-only": "Physical model with no analytical information identified",
      "partial-analytical": "Model with partial analytical data",
      "structured-analytical": "Model with identified analytical entities and relationships",
      "unsupported-only": "Unsupported analytical entities only",
    },
    categories: {
      analysisModel: "Analysis Models (IfcStructuralAnalysisModel)",
      structuralMember: "Structural Members (Curve / Surface)",
      structuralConnection: "Structural Connections (Point / Curve / Surface)",
      memberConnectionRel: "Member–Connection Links (IfcRelConnectsStructuralMember)",
      boundaryCondition: "Boundary Conditions / Supports (IfcBoundaryCondition)",
      structuralAction: "Structural Actions (IfcStructuralAction)",
      structuralLoad: "Structural Loads (IfcStructuralLoad)",
      loadGroup: "Load Groups (IfcStructuralLoadGroup)",
      loadCase: "Load Cases (IfcStructuralLoadCase)",
      resultGroup: "Result Groups (IfcStructuralResultGroup)",
    } as Record<AnalyticalCategoryId, string>,
    recognizedEntities: "Recognized entities",
    analyticalRels: "Analytical relations",
    withoutGeom: "Without geometry",
    missingCats: "Missing categories",
    unsupportedTitle: "Unsupported entities",
    limitationsTitle: "V0.1.0 Limitations",
    limitationLabels: {
      "analytical-topological-derivation-deferred-v0.2":
        "Geometric interpretation and analytical model topology derivation are planned for V0.2.",
      "analytical-wireframe-overlay-not-generated-from-physical-meshes":
        "AKS does not automatically synthesize analytical bars or nodes from physical meshes.",
      "presence-of-analytical-entities-does-not-validate-solver-readiness":
        "No structural solver runs in V0.1.0; reactions, forces, and displacements are never fabricated.",
      "ifc4x3-experimental-support": "IFC4.3 schema loaded with experimental support.",
    } as Record<string, string>,
    diagTitle: "Geometry Diagnostics",
    diagSchema: "IFC Schema",
    diagUnit: "Linear unit",
    diagStep: "STEP lines",
    diagProducts: "Products / Rendered",
    diagNoRep: "No representation",
    diagFailed: "Failed meshes",
    diagTriangles: "Triangles",
    diagBounds: "Bounds (m)",
    diagGuids: "Dup. / Invalid GlobalIds",
    diagRels: "Incomplete relations",
    diagBvhNote: "BVH and proximity math core preserved for future V0.2 validation; geometric proximity alone is never sufficient proof of structural connectivity.",
  },
  fr: {
    structuralTitle: "Informations Structurelles",
    structuralSubtitle: "Inspection IFC physique fondée uniquement sur les données déclarées (aucune propriété fabriquée).",
    searchPlaceholder: "Filtrer par nom, GlobalId, profilé, matériau...",
    allClasses: "Toutes les classes",
    allLoadBearing: "Tout statut porteur",
    declaredStructural: "Porteur déclaré (LoadBearing = true)",
    declaredNonStructural: "Non porteur (LoadBearing = false)",
    undeclared: "Non déclaré dans l'IFC",
    badgeDeclared: "Porteur",
    badgeNonStructural: "Non porteur",
    badgeUndeclared: "Non déclaré",
    statCandidates: "Candidats",
    statDeclared: "Porteurs",
    statMaterials: "Matériau",
    statProfiles: "Profilé",
    statQuantities: "Quantités",
    statAnalytical: "Lien analytique",
    noElements: "Aucun élément ne correspond aux filtres actifs.",
    profileLabel: "Profilé / Section",
    materialLabel: "Matériau",
    storeyLabel: "Niveau",
    quantitiesLabel: "Quantités",
    provenanceLabel: "Provenance",
    exportCsv: "CSV",
    exportJson: "JSON",
    locate: "Cadrer",
    analyticalTitle: "Inventaire des Données Analytiques",
    analyticalDisclaimer:
      "La présence d'entités IfcStructural* ne valide ni l'équilibre, ni la connectivité topologique, ni la disponibilité pour le calcul.",
    statusLabels: {
      "physical-only": "Modèle physique sans information analytique identifiée",
      "partial-analytical": "Modèle avec données analytiques partielles",
      "structured-analytical": "Modèle avec entités et relations analytiques identifiées",
      "unsupported-only": "Uniquement des entités analytiques non prises en charge",
    },
    categories: {
      analysisModel: "Modèles d'Analyse (IfcStructuralAnalysisModel)",
      structuralMember: "Barres / Surfaces Structurelles (IfcStructuralMember)",
      structuralConnection: "Nœuds / Liaisons (IfcStructuralConnection)",
      memberConnectionRel: "Liaisons Barre–Nœud (IfcRelConnectsStructuralMember)",
      boundaryCondition: "Conditions aux Limites / Appuis (IfcBoundaryCondition)",
      structuralAction: "Actions Structurelles (IfcStructuralAction)",
      structuralLoad: "Charges Structurelles (IfcStructuralLoad)",
      loadGroup: "Groupes de Charges (IfcStructuralLoadGroup)",
      loadCase: "Cas de Charges (IfcStructuralLoadCase)",
      resultGroup: "Groupes de Résultats (IfcStructuralResultGroup)",
    } as Record<AnalyticalCategoryId, string>,
    recognizedEntities: "Entités reconnues",
    analyticalRels: "Relations analytiques",
    withoutGeom: "Sans géométrie",
    missingCats: "Catégories absentes",
    unsupportedTitle: "Entités non prises en charge",
    limitationsTitle: "Limites V0.1.0",
    limitationLabels: {
      "analytical-topological-derivation-deferred-v0.2":
        "L'interprétation géométrique et la dérivation topologique analytique sont prévues en V0.2.",
      "analytical-wireframe-overlay-not-generated-from-physical-meshes":
        "AKS ne génère pas automatiquement de modèle analytique à partir des maillages physiques.",
      "presence-of-analytical-entities-does-not-validate-solver-readiness":
        "Aucun solveur structurel n'est exécuté en V0.1.0 ; aucun résultat n'est simulé.",
      "ifc4x3-experimental-support": "Schéma IFC4.3 chargé en mode expérimental.",
    } as Record<string, string>,
    diagTitle: "Diagnostic Géométrique",
    diagSchema: "Schéma IFC",
    diagUnit: "Unité linéaire",
    diagStep: "Lignes STEP",
    diagProducts: "Produits / Rendus",
    diagNoRep: "Sans représentation",
    diagFailed: "Maillages échoués",
    diagTriangles: "Triangles",
    diagBounds: "Enveloppe (m)",
    diagGuids: "GlobalIds dup. / inv.",
    diagRels: "Relations incomplètes",
    diagBvhNote: "Noyau BVH et requêtes de proximité conservés pour la validation V0.2 ; la proximité géométrique seule ne prouve pas la connectivité structurelle.",
  },
} as const;

function csvCell(value: string | number | null | undefined) {
  const s = value == null ? "" : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function StructuralInformationPanel({
  model,
  onFrameIds,
}: {
  model: ImportedScene;
  onFrameIds: (ids: string[]) => void;
}) {
  const { locale, format } = useI18n();
  const c = COPY[locale];
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [loadFilter, setLoadFilter] = useState<"" | LoadBearingEvidence>("");
  const select = useViewerStore((s) => s.select);
  const selectedIds = useViewerStore((s) => s.selectedIds);

  const summary = useMemo(() => {
    if (!model.ifc) return null;
    const geomIds = new Set<number>();
    for (const [compId, expr] of model.ifc.componentToExpress) {
      if (model.objectByComponentId.has(compId)) geomIds.add(expr);
    }
    return buildStructuralExplorer({
      index: model.ifc.index,
      expressToComponent: model.ifc.expressToComponent,
      geometryExpressIds: geomIds,
    });
  }, [model]);

  const filtered = useMemo(() => {
    if (!summary) return [];
    const q = query.trim().toLowerCase();
    return summary.elements.filter((el) => {
      if (classFilter && el.className !== classFilter) return false;
      if (loadFilter && el.loadBearing !== loadFilter) return false;
      if (!q) return true;
      const haystack = [
        el.name,
        el.className,
        el.globalId ?? "",
        el.typeName ?? "",
        el.storeyName ?? "",
        ...el.materials,
        ...el.profiles.map((p) => p.name),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [summary, query, classFilter, loadFilter]);

  if (!summary) return null;

  function exportCsv() {
    const header = [
      "ExpressId",
      "GlobalId",
      "IfcClass",
      "Name",
      "Type",
      "LoadBearing",
      "Provenance",
      "Storey",
      "Materials",
      "Profiles",
      "HasGeometry",
      "LinkedAnalyticalCount",
    ];
    const rows = filtered.map((el) =>
      [
        el.expressId,
        el.globalId ?? "",
        el.className,
        el.name,
        el.typeName ?? "",
        el.loadBearing,
        el.loadBearingProvenance ?? "",
        el.storeyName ?? "",
        el.materials.join("; "),
        el.profiles.map((p) => p.name).join("; "),
        el.hasGeometry ? "true" : "false",
        el.linkedAnalyticalIds.length,
      ]
        .map(csvCell)
        .join(",")
    );
    downloadFile(
      new Blob([[header.join(","), ...rows].join("\n")], { type: "text/csv;charset=utf-8" }),
      `${model.sceneGraph.fileName.replace(/\.[^.]+$/, "")}-structural-info.csv`
    );
  }

  function exportJson() {
    downloadFile(
      new Blob([JSON.stringify(summary, null, 2)], { type: "application/json" }),
      `${model.sceneGraph.fileName.replace(/\.[^.]+$/, "")}-structural-info.json`
    );
  }

  return (
    <div className="aks-workspace-pane" data-aks-panel="structural">
      <div className="aks-pane-head">
        <div>
          <h2 className="aks-pane-title">{c.structuralTitle}</h2>
          <p className="aks-pane-sub">{c.structuralSubtitle}</p>
        </div>
        <div className="aks-pane-actions">
          <button type="button" className="gg-btn gg-btn--ghost gg-btn--xs" onClick={exportCsv}>
            <Download size={12} aria-hidden="true" /> {c.exportCsv}
          </button>
          <button type="button" className="gg-btn gg-btn--ghost gg-btn--xs" onClick={exportJson}>
            <Download size={12} aria-hidden="true" /> {c.exportJson}
          </button>
        </div>
      </div>

      <div className="aks-kpi-strip gg-mono">
        <div className="aks-kpi">
          <span>{c.statCandidates}</span>
          <strong>{format.integer(summary.totalCandidates)}</strong>
        </div>
        <div className="aks-kpi aks-kpi--accent">
          <span>{c.statDeclared}</span>
          <strong>{format.integer(summary.declaredStructural)}</strong>
        </div>
        <div className="aks-kpi">
          <span>{c.statMaterials}</span>
          <strong>{format.integer(summary.withMaterial)}</strong>
        </div>
        <div className="aks-kpi">
          <span>{c.statProfiles}</span>
          <strong>{format.integer(summary.withProfile)}</strong>
        </div>
        <div className="aks-kpi">
          <span>{c.statQuantities}</span>
          <strong>{format.integer(summary.withQuantities)}</strong>
        </div>
        <div className="aks-kpi">
          <span>{c.statAnalytical}</span>
          <strong>{format.integer(summary.withAnalyticalLink)}</strong>
        </div>
      </div>

      <div className="aks-filter-bar">
        <label className="aks-search-box">
          <Search size={13} aria-hidden="true" />
          <input
            type="search"
            value={query}
            placeholder={c.searchPlaceholder}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
        </label>
        <div className="aks-filter-row">
          <select value={classFilter} onChange={(e) => setClassFilter(e.currentTarget.value)}>
            <option value="">{c.allClasses}</option>
            {Object.entries(summary.countsByClass)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([cls, count]) => (
                <option key={cls} value={cls}>
                  {localizeIfcClass(cls, locale)} ({count})
                </option>
              ))}
          </select>
          <select value={loadFilter} onChange={(e) => setLoadFilter(e.currentTarget.value as "" | LoadBearingEvidence)}>
            <option value="">{c.allLoadBearing}</option>
            <option value="declared-structural">{c.declaredStructural}</option>
            <option value="declared-non-structural">{c.declaredNonStructural}</option>
            <option value="undeclared">{c.undeclared}</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="gg-panel-note">{c.noElements}</p>
      ) : (
        <ul className="aks-entity-list">
          {filtered.slice(0, 200).map((el) => {
            const isSelected = Boolean(el.componentId && selectedIds.includes(el.componentId));
            return (
              <li
                key={el.expressId}
                className={`aks-entity-row ${isSelected ? "aks-entity-row--selected" : ""}`}
              >
                <div className="aks-entity-row__head">
                  <button
                    type="button"
                    className="aks-entity-row__title"
                    onClick={() => {
                      if (el.componentId) {
                        select(el.componentId, "replace");
                      } else {
                        useViewerStore.setState({ bimInspectedExpress: el.expressId });
                      }
                    }}
                  >
                    <strong>{el.name}</strong>
                    <span className="gg-mono aks-entity-row__class">
                      {localizeIfcClass(el.className, locale)} · #{el.expressId}
                    </span>
                  </button>
                  <div className="aks-entity-row__badges">
                    <span
                      className={`aks-tag gg-mono ${
                        el.loadBearing === "declared-structural"
                          ? "aks-tag--accent"
                          : el.loadBearing === "declared-non-structural"
                            ? "aks-tag--muted"
                            : "aks-tag--warn"
                      }`}
                    >
                      {el.loadBearing === "declared-structural"
                        ? c.badgeDeclared
                        : el.loadBearing === "declared-non-structural"
                          ? c.badgeNonStructural
                          : c.badgeUndeclared}
                    </span>
                    {el.componentId && el.hasGeometry && (
                      <button
                        type="button"
                        className="gg-btn gg-btn--ghost gg-btn--icon-sm"
                        title={c.locate}
                        aria-label={`${c.locate} ${el.name}`}
                        onClick={() => {
                          select(el.componentId!, "replace");
                          onFrameIds([el.componentId!]);
                        }}
                      >
                        <Crosshair size={12} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
                <dl className="aks-entity-meta gg-mono">
                  {el.storeyName && (
                    <>
                      <dt>{c.storeyLabel}</dt>
                      <dd>{el.storeyName}</dd>
                    </>
                  )}
                  {el.materials.length > 0 && (
                    <>
                      <dt>{c.materialLabel}</dt>
                      <dd>{el.materials.join(" · ")}</dd>
                    </>
                  )}
                  {el.profiles.length > 0 && (
                    <>
                      <dt>{c.profileLabel}</dt>
                      <dd>
                        {el.profiles
                          .map((p) => {
                            const dims = Object.entries(p.dimensions)
                              .slice(0, 4)
                              .map(([k, v]) => `${k}=${v}`)
                              .join(", ");
                            return dims ? `${p.name} (${dims})` : p.name;
                          })
                          .join(" · ")}
                      </dd>
                    </>
                  )}
                  {el.quantities.length > 0 && (
                    <>
                      <dt>{c.quantitiesLabel}</dt>
                      <dd>
                        {el.quantities
                          .slice(0, 3)
                          .map((q) => `${q.name}: ${q.value}${q.unit ? " " + q.unit : ""}`)
                          .join(" · ")}
                      </dd>
                    </>
                  )}
                  {el.loadBearingProvenance && (
                    <>
                      <dt>{c.provenanceLabel}</dt>
                      <dd>{el.loadBearingProvenance}</dd>
                    </>
                  )}
                </dl>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function AnalyticalInventoryPanel({ model }: { model: ImportedScene }) {
  const { locale, format } = useI18n();
  const c = COPY[locale];

  const inventory = useMemo(() => {
    if (!model.ifc) return null;
    const geomIds = new Set<number>();
    for (const [compId, expr] of model.ifc.componentToExpress) {
      if (model.objectByComponentId.has(compId)) geomIds.add(expr);
    }
    return buildAnalyticalDataInventory({
      scope: model.data.scope,
      schema: model.ifc.schema,
      index: model.ifc.index,
      geometryExpressIds: geomIds,
    });
  }, [model]);

  if (!inventory) return null;

  function exportJson() {
    downloadFile(
      new Blob([JSON.stringify(inventory, null, 2)], { type: "application/json" }),
      `${model.sceneGraph.fileName.replace(/\.[^.]+$/, "")}-analytical-inventory.json`
    );
  }

  const statusTone =
    inventory.status === "structured-analytical"
      ? "aks-status--ok"
      : inventory.status === "partial-analytical"
        ? "aks-status--warn"
        : "aks-status--neutral";

  return (
    <div className="aks-workspace-pane" data-aks-panel="analytical">
      <div className="aks-pane-head">
        <div>
          <h2 className="aks-pane-title">{c.analyticalTitle}</h2>
          <p className="aks-pane-sub gg-mono">{inventory.schema}</p>
        </div>
        <button type="button" className="gg-btn gg-btn--ghost gg-btn--xs" onClick={exportJson}>
          <Download size={12} aria-hidden="true" /> {c.exportJson}
        </button>
      </div>

      <div className={`aks-status-banner ${statusTone}`} role="status">
        {inventory.status === "structured-analytical" ? (
          <CheckCircle2 size={15} aria-hidden="true" />
        ) : inventory.status === "partial-analytical" ? (
          <AlertTriangle size={15} aria-hidden="true" />
        ) : (
          <Info size={15} aria-hidden="true" />
        )}
        <div>
          <strong>{c.statusLabels[inventory.status]}</strong>
          <p>{c.analyticalDisclaimer}</p>
        </div>
      </div>

      <div className="aks-kpi-strip gg-mono">
        <div className="aks-kpi aks-kpi--accent">
          <span>{c.recognizedEntities}</span>
          <strong>{format.integer(inventory.totalAnalyticalEntities)}</strong>
        </div>
        <div className="aks-kpi">
          <span>{c.analyticalRels}</span>
          <strong>{format.integer(inventory.totalAnalyticalRelationships)}</strong>
        </div>
        <div className="aks-kpi">
          <span>{c.withoutGeom}</span>
          <strong>{format.integer(inventory.entitiesWithoutGeometry)}</strong>
        </div>
        <div className="aks-kpi">
          <span>{c.missingCats}</span>
          <strong>{format.integer(inventory.missingCategories.length)}</strong>
        </div>
      </div>

      <table className="aks-table gg-mono">
        <thead>
          <tr>
            <th>IFC Analytical Schema</th>
            <th style={{ textAlign: "right" }}>N</th>
            <th style={{ textAlign: "right" }}>{c.withoutGeom}</th>
          </tr>
        </thead>
        <tbody>
          {inventory.categories.map((cat) => (
            <tr key={cat.id} className={cat.count === 0 ? "aks-row-empty" : undefined}>
              <td>{c.categories[cat.id]}</td>
              <td style={{ textAlign: "right" }}>{format.integer(cat.count)}</td>
              <td style={{ textAlign: "right" }}>{format.integer(cat.withoutGeometry)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {inventory.entities.length > 0 && (
        <details className="aks-disclosure" open>
          <summary>
            {c.recognizedEntities} ({format.integer(inventory.entities.length)})
          </summary>
          <ul className="aks-entity-list">
            {inventory.entities.slice(0, 120).map((ent) => (
              <li key={ent.expressId} className="aks-entity-row">
                <div className="aks-entity-row__head">
                  <button
                    type="button"
                    className="aks-entity-row__title"
                    onClick={() => useViewerStore.setState({ bimInspectedExpress: ent.expressId })}
                  >
                    <strong>{ent.name}</strong>
                    <span className="gg-mono aks-entity-row__class">
                      {ent.className} · #{ent.expressId}
                    </span>
                  </button>
                  <span className="aks-tag gg-mono">
                    {ent.hasGeometry ? "Geom" : c.withoutGeom}
                  </span>
                </div>
                {ent.preservedFields.length > 0 && (
                  <dl className="aks-entity-meta gg-mono">
                    {ent.preservedFields.slice(0, 4).map((f) => (
                      <div key={f.key} style={{ display: "contents" }}>
                        <dt>{f.key}</dt>
                        <dd>{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}

      {inventory.unsupportedEntities.length > 0 && (
        <details className="aks-disclosure">
          <summary>
            {c.unsupportedTitle} ({inventory.unsupportedEntities.length})
          </summary>
          <ul className="aks-entity-list gg-mono">
            {inventory.unsupportedEntities.slice(0, 50).map((u) => (
              <li key={u.expressId} className="aks-entity-row">
                {u.className} #{u.expressId} — {u.name}
              </li>
            ))}
          </ul>
        </details>
      )}

      <details className="aks-disclosure" open>
        <summary>{c.limitationsTitle}</summary>
        <ul className="aks-limitations">
          {inventory.importerLimitations.map((code) => (
            <li key={code}>{c.limitationLabels[code] ?? code}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}

export function GeometryDiagnosticsPanel({ model }: { model: ImportedScene }) {
  const { locale, format } = useI18n();
  const c = COPY[locale];
  const diag = useMemo(() => buildGeometryDiagnostics(model), [model]);
  if (!diag) return null;

  return (
    <div className="aks-workspace-pane" data-aks-panel="diagnostics">
      <div className="aks-pane-head">
        <div>
          <h2 className="aks-pane-title">
            <Layers size={14} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: 6 }} />
            {c.diagTitle}
          </h2>
          <p className="aks-pane-sub gg-mono">
            {diag.schema}
            {diag.experimentalSchema ? " · Experimental" : ""}
          </p>
        </div>
      </div>

      <dl className="aks-diag-grid gg-mono">
        <dt>{c.diagSchema}</dt>
        <dd>{diag.schema}</dd>
        <dt>{c.diagUnit}</dt>
        <dd>{diag.lengthUnit ?? "—"} ({diag.lengthUnitConfirmed ? "SI OK" : "?"})</dd>
        <dt>{c.diagStep}</dt>
        <dd>{format.integer(diag.sourceEntities)}</dd>
        <dt>{c.diagProducts}</dt>
        <dd>
          {format.integer(diag.totalProducts)} / {format.integer(diag.renderedProducts)}
        </dd>
        <dt>{c.diagNoRep}</dt>
        <dd>{format.integer(diag.productsWithoutRepresentation)}</dd>
        <dt>{c.diagFailed}</dt>
        <dd>{format.integer(diag.failedProducts)}</dd>
        <dt>{c.diagTriangles}</dt>
        <dd>{format.integer(diag.totalTriangles)}</dd>
        <dt>{c.diagBounds}</dt>
        <dd>
          {diag.sceneBoundsMeters.map((v) => format.decimal(v, 2)).join(" × ")} m
        </dd>
        <dt>{c.diagGuids}</dt>
        <dd>
          {format.integer(diag.duplicateGlobalIds)} / {format.integer(diag.invalidGlobalIds)}
        </dd>
        <dt>{c.diagRels}</dt>
        <dd>{format.integer(diag.incompleteRelationships)}</dd>
      </dl>

      {diag.warnings.length > 0 && (
        <ul className="aks-limitations">
          {diag.warnings.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      )}
      <p className="aks-pane-sub">{c.diagBvhNote}</p>
    </div>
  );
}
