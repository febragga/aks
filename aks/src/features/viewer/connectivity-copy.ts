import type { SupportedLocale } from "../../lib/akg/i18n/config";
import type {
  ComponentConnectivityStatus,
  ConnectivityOverlayMode,
  IntersectionClass,
  MechanismScreeningStatus,
} from "../../lib/aks/structural/connectivity";

type L = SupportedLocale;

export interface ConnectivityCopyBundle {
  readonly button: string;
  readonly title: string;
  readonly refresh: string;
  readonly overlayLabel: string;
  readonly overlayModes: Readonly<Record<ConnectivityOverlayMode, string>>;
  readonly tabs: {
    readonly components: string;
    readonly mergeSplit: string;
    readonly intersections: string;
    readonly linksOffsets: string;
    readonly loadPath: string;
    readonly screening: string;
  };
  readonly metrics: {
    readonly components: string;
    readonly isolatedNodes: string;
    readonly intersections: string;
    readonly mergeCandidates: string;
    readonly rigidLinks: string;
    readonly endOffsets: string;
    readonly mechanismWarnings: string;
  };
  readonly componentStatus: Readonly<Record<ComponentConnectivityStatus, string>>;
  readonly intersectionClass: Readonly<Record<IntersectionClass, string>>;
  readonly screeningStatus: Readonly<Record<MechanismScreeningStatus, string>>;
  readonly actions: {
    readonly select: string;
    readonly isolate: string;
    readonly clearIsolate: string;
    readonly fit: string;
    readonly previewMerge: string;
    readonly confirmMerge: string;
    readonly cancel: string;
    readonly previewSplit: string;
    readonly confirmSplit: string;
    readonly connect: string;
    readonly createLink: string;
    readonly deleteLink: string;
    readonly applyOffsets: string;
    readonly clearOffsets: string;
    readonly inspectPath: string;
  };
  readonly labels: {
    readonly emptyComponents: string;
    readonly emptyMergeCandidates: string;
    readonly emptyIntersections: string;
    readonly emptyLinks: string;
    readonly emptyScreening: string;
    readonly mergeSection: string;
    readonly splitSection: string;
    readonly member: string;
    readonly splitMode: string;
    readonly midpoint: string;
    readonly parameter: string;
    readonly equalSegments: string;
    readonly masterNode: string;
    readonly slaveNode: string;
    readonly linkKind: string;
    readonly rigidFull: string;
    readonly rigidTranslational: string;
    readonly diaphragmXY: string;
    readonly offsetsSection: string;
    readonly linksSection: string;
    readonly frame: string;
    readonly frameGlobal: string;
    readonly frameLocal: string;
    readonly startOffset: string;
    readonly endOffset: string;
    readonly deformableLength: string;
    readonly loadPathTitle: string;
    readonly loadPathDisclaimer: string;
    readonly sourceKind: string;
    readonly sourceEntity: string;
    readonly reachableNodes: string;
    readonly reachableMembers: string;
    readonly reachableSupports: string;
    readonly interrupted: string;
    readonly screeningDisclaimer: string;
    readonly supportRank: string;
    readonly numericalUnverified: string;
    readonly legendTitle: string;
    readonly legendItems: readonly { readonly symbol: string; readonly style: string; readonly label: string }[];
    readonly appliedUndo: string;
    readonly failedPrefix: string;
    readonly conflictsFound: string;
    readonly previewSummaryMerge: string;
    readonly previewSummarySplit: string;
  };
}

const BUNDLES: Record<L, ConnectivityCopyBundle> = {
  "pt-BR": {
    button: "Conectividade",
    title: "Conectividade e Estabilidade (V0.4.1)",
    refresh: "Atualizar",
    overlayLabel: "Modo de visualização (não destrutivo)",
    overlayModes: {
      none: "Desativado (materiais originais)",
      "connected-components": "Componentes conectados",
      "disconnected-nodes": "Nós desconectados / isolados",
      "potential-intersections": "Interseções potenciais",
      "support-connectivity": "Conectividade até apoios",
      "release-visualization": "Liberações cinemáticas",
      "rigid-links": "Vínculos rígidos",
      "end-offsets": "Excentricidades (end offsets)",
      "potential-load-paths": "Caminhos potenciais de carga",
      "mechanism-screening": "Triagem de mecanismos",
    },
    tabs: {
      components: "Componentes",
      mergeSplit: "Unir / Dividir",
      intersections: "Interseções",
      linksOffsets: "Vínculos & Offsets",
      loadPath: "Caminho de carga",
      screening: "Triagem",
    },
    metrics: {
      components: "Comp.",
      isolatedNodes: "Nós isol.",
      intersections: "Inters.",
      mergeCandidates: "Unir",
      rigidLinks: "Rígidos",
      endOffsets: "Offsets",
      mechanismWarnings: "Mecan.",
    },
    componentStatus: {
      supported: "Apoiado",
      unsupported: "Sem apoio",
      "isolated-node": "Nó isolado",
      "isolated-member": "Barra isolada",
      "loaded-unsupported": "Carregado sem apoio",
      "independent-substructure": "Subestrutura indep.",
    },
    intersectionClass: {
      connected: "Conectada",
      "coincident-disconnected": "Coincidente desconectada",
      "potential-connection": "Conexão potencial 3D",
      "intentional-separation": "Separação em planos distintos",
      "geometric-overlap": "Sobreposição geométrica",
      ambiguous: "Próxima desconectada (ambígua)",
      "no-intersection": "Sem interseção",
    },
    screeningStatus: {
      "no-issue-detected": "Nenhum mecanismo detectado pela triagem",
      "potential-mechanism": "Possível mecanismo detectado",
      "unrestrained-component": "Componente sem restrição externa",
      "constraint-conflict": "Conflito de restrições cinemáticas",
      "insufficient-information": "Informação insuficiente",
      "unsupported-configuration": "Configuração não suportada pela triagem",
      "numerical-verification-required": "Verificação numérica necessária",
    },
    actions: {
      select: "Selecionar",
      isolate: "Isolar",
      clearIsolate: "Mostrar tudo",
      fit: "Enquadrar",
      previewMerge: "Pré-visualizar união",
      confirmMerge: "Confirmar união",
      cancel: "Cancelar",
      previewSplit: "Pré-visualizar divisão",
      confirmSplit: "Confirmar divisão",
      connect: "Conectar 3D",
      createLink: "Criar vínculo rígido",
      deleteLink: "Remover",
      applyOffsets: "Aplicar offsets",
      clearOffsets: "Limpar",
      inspectPath: "Inspecionar caminho",
    },
    labels: {
      emptyComponents: "Nenhum nó estrutural presente no modelo.",
      emptyMergeCandidates: "Nenhum grupo candidato de nós coincidentes dentro da tolerância SI.",
      emptyIntersections: "Nenhuma interseção desconectada ou sobreposição detectada em 3D.",
      emptyLinks: "Nenhum vínculo rígido definido neste modelo.",
      emptyScreening: "Nenhum alerta gerado pelos níveis 1–4 da triagem preliminar.",
      mergeSection: "União controlada de nós (agrupamento não transitivo)",
      splitSection: "Divisão analítica de barra (preserva cargas e propriedades)",
      member: "Barra",
      splitMode: "Modo de divisão",
      midpoint: "Ponto médio (t = 0.5)",
      parameter: "Parâmetro t (0..1)",
      equalSegments: "Segmentos iguais",
      masterNode: "Nó mestre (referência)",
      slaveNode: "Nó escravo (vinculado)",
      linkKind: "Tipo cinemático",
      rigidFull: "Rígido 6 GDL (u = u_m + θ_m × r)",
      rigidTranslational: "Translacional (tx, ty, tz)",
      diaphragmXY: "Diafragma XY (tx, ty, rz)",
      offsetsSection: "Excentricidades de extremidade (End Offsets)",
      linksSection: "Vínculos rígidos (Rigid Links)",
      frame: "Referencial",
      frameGlobal: "Global (X, Y, Z)",
      frameLocal: "Local da barra (x, y, z)",
      startOffset: "Offset início [dx, dy, dz] (m)",
      endOffset: "Offset fim [dx, dy, dz] (m)",
      deformableLength: "Comprimento deformável",
      loadPathTitle: "Caminho Potencial de Carga — Inspeção Topológica",
      loadPathDisclaimer:
        "Inspeção topológica (BFS): identifica apenas apoios potencialmente alcançáveis. Não representa distribuição física de forças, reações ou esforços internos.",
      sourceKind: "Origem",
      sourceEntity: "Entidade",
      reachableNodes: "Nós alcançáveis",
      reachableMembers: "Barras alcançáveis",
      reachableSupports: "Apoios alcançáveis",
      interrupted: "Interrupção topológica",
      screeningDisclaimer:
        "Triagem preliminar (níveis 1–4): não resolve deslocamentos nem prova estabilidade numérica global (numericalStabilityVerified = false, solverReady = false).",
      supportRank: "Posto de restrições 3D",
      numericalUnverified: "Estabilidade numérica não verificada · Solver V0.5.0 indisponível",
      legendTitle: "Convenção gráfica (símbolo + estilo + cor)",
      legendItems: [
        { symbol: "●", style: "sólido", label: "Nó conectado / apoio alcançável" },
        { symbol: "○", style: "tracejado", label: "Nó isolado / componente sem apoio" },
        { symbol: "✕", style: "pontilhado", label: "Interseção desconectada 3D" },
        { symbol: "═", style: "dupla", label: "Vínculo rígido / excentricidade" },
      ],
      appliedUndo: "Operação aplicada via Command Bus (Undo/Redo disponível).",
      failedPrefix: "Operação bloqueada",
      conflictsFound: "Conflitos detectados",
      previewSummaryMerge: "Nó sobrevivente",
      previewSummarySplit: "Segmentos resultantes",
    },
  },
  en: {
    button: "Connectivity",
    title: "Connectivity & Stability (V0.4.1)",
    refresh: "Refresh",
    overlayLabel: "Visualization mode (non-destructive)",
    overlayModes: {
      none: "Off (original materials)",
      "connected-components": "Connected Components",
      "disconnected-nodes": "Disconnected / Isolated Nodes",
      "potential-intersections": "Potential Intersections",
      "support-connectivity": "Support Connectivity",
      "release-visualization": "Release Visualization",
      "rigid-links": "Rigid Links",
      "end-offsets": "End Offsets",
      "potential-load-paths": "Potential Load Paths",
      "mechanism-screening": "Mechanism Screening",
    },
    tabs: {
      components: "Components",
      mergeSplit: "Merge / Split",
      intersections: "Intersections",
      linksOffsets: "Links & Offsets",
      loadPath: "Load Path",
      screening: "Screening",
    },
    metrics: {
      components: "Comp.",
      isolatedNodes: "Isolated",
      intersections: "Inters.",
      mergeCandidates: "Merge",
      rigidLinks: "Rigid",
      endOffsets: "Offsets",
      mechanismWarnings: "Mech.",
    },
    componentStatus: {
      supported: "Supported",
      unsupported: "Unsupported",
      "isolated-node": "Isolated node",
      "isolated-member": "Isolated member",
      "loaded-unsupported": "Loaded & unsupported",
      "independent-substructure": "Independent substructure",
    },
    intersectionClass: {
      connected: "Connected",
      "coincident-disconnected": "Coincident disconnected",
      "potential-connection": "Potential 3D connection",
      "intentional-separation": "Separate planes",
      "geometric-overlap": "Geometric overlap",
      ambiguous: "Near disconnected (ambiguous)",
      "no-intersection": "No intersection",
    },
    screeningStatus: {
      "no-issue-detected": "No issue detected by implemented screening",
      "potential-mechanism": "Potential mechanism detected",
      "unrestrained-component": "Unrestrained component",
      "constraint-conflict": "Constraint conflict",
      "insufficient-information": "Insufficient information",
      "unsupported-configuration": "Unsupported configuration",
      "numerical-verification-required": "Numerical verification required",
    },
    actions: {
      select: "Select",
      isolate: "Isolate",
      clearIsolate: "Show all",
      fit: "Fit",
      previewMerge: "Preview merge",
      confirmMerge: "Confirm merge",
      cancel: "Cancel",
      previewSplit: "Preview split",
      confirmSplit: "Confirm split",
      connect: "Connect 3D",
      createLink: "Create rigid link",
      deleteLink: "Remove",
      applyOffsets: "Apply offsets",
      clearOffsets: "Clear",
      inspectPath: "Inspect path",
    },
    labels: {
      emptyComponents: "No structural nodes in this model.",
      emptyMergeCandidates: "No coincident node merge candidates within SI tolerance.",
      emptyIntersections: "No disconnected 3D intersections or overlaps detected.",
      emptyLinks: "No rigid links defined in this model.",
      emptyScreening: "No alerts flagged by Levels 1–4 preliminary screening.",
      mergeSection: "Controlled node merging (non-transitive clique policy)",
      splitSection: "Analytical member splitting (preserves loads & properties)",
      member: "Member",
      splitMode: "Split mode",
      midpoint: "Midpoint (t = 0.5)",
      parameter: "Parameter t (0..1)",
      equalSegments: "Equal segments",
      masterNode: "Master node (reference)",
      slaveNode: "Slave node (constrained)",
      linkKind: "Kinematic type",
      rigidFull: "Full 6-DOF rigid (u = u_m + θ_m × r)",
      rigidTranslational: "Translational (tx, ty, tz)",
      diaphragmXY: "XY Diaphragm (tx, ty, rz)",
      offsetsSection: "Member End Offsets",
      linksSection: "Rigid Links",
      frame: "Reference frame",
      frameGlobal: "Global (X, Y, Z)",
      frameLocal: "Member local (x, y, z)",
      startOffset: "Start offset [dx, dy, dz] (m)",
      endOffset: "End offset [dx, dy, dz] (m)",
      deformableLength: "Deformable length",
      loadPathTitle: "Potential Load Path — Topological Inspection",
      loadPathDisclaimer:
        "Topological reachability (BFS) only. Does NOT compute physical force distribution, reaction percentages, or internal member forces.",
      sourceKind: "Source",
      sourceEntity: "Entity",
      reachableNodes: "Reachable nodes",
      reachableMembers: "Reachable members",
      reachableSupports: "Reachable supports",
      interrupted: "Topological interruption",
      screeningDisclaimer:
        "Preliminary screening (Levels 1–4): does NOT solve displacements or prove global numerical stability (numericalStabilityVerified = false, solverReady = false).",
      supportRank: "3D support constraint rank",
      numericalUnverified: "Numerical stability unverified · Solver V0.5.0 unavailable",
      legendTitle: "Visual convention (symbol + line style + color)",
      legendItems: [
        { symbol: "●", style: "solid", label: "Connected node / reachable support" },
        { symbol: "○", style: "dashed", label: "Isolated node / unsupported component" },
        { symbol: "✕", style: "dotted", label: "Disconnected 3D intersection" },
        { symbol: "═", style: "double", label: "Rigid link / end offset" },
      ],
      appliedUndo: "Operation applied via Command Bus (Undo/Redo available).",
      failedPrefix: "Operation blocked",
      conflictsFound: "Conflicts detected",
      previewSummaryMerge: "Surviving node",
      previewSummarySplit: "Resulting segments",
    },
  },
  fr: {
    button: "Connectivité",
    title: "Connectivité et Stabilité (V0.4.1)",
    refresh: "Actualiser",
    overlayLabel: "Mode de visualisation (non destructif)",
    overlayModes: {
      none: "Désactivé (matériaux d’origine)",
      "connected-components": "Composantes connexes",
      "disconnected-nodes": "Nœuds isolés / déconnectés",
      "potential-intersections": "Intersections potentielles",
      "support-connectivity": "Connectivité aux appuis",
      "release-visualization": "Visualisation des relâchements",
      "rigid-links": "Liens rigides",
      "end-offsets": "Décalages d’extrémité",
      "potential-load-paths": "Chemins potentiels de charge",
      "mechanism-screening": "Tri des mécanismes",
    },
    tabs: {
      components: "Composantes",
      mergeSplit: "Fusion / Division",
      intersections: "Intersections",
      linksOffsets: "Liens & Décalages",
      loadPath: "Chemin de charge",
      screening: "Tri cinématique",
    },
    metrics: {
      components: "Comp.",
      isolatedNodes: "Isolés",
      intersections: "Inters.",
      mergeCandidates: "Fusion",
      rigidLinks: "Rigides",
      endOffsets: "Décal.",
      mechanismWarnings: "Mécan.",
    },
    componentStatus: {
      supported: "Appuyée",
      unsupported: "Sans appui",
      "isolated-node": "Nœud isolé",
      "isolated-member": "Barre isolée",
      "loaded-unsupported": "Chargée sans appui",
      "independent-substructure": "Sous-structure indép.",
    },
    intersectionClass: {
      connected: "Connectée",
      "coincident-disconnected": "Coïncidente déconnectée",
      "potential-connection": "Connexion potentielle 3D",
      "intentional-separation": "Plans distincts",
      "geometric-overlap": "Chevauchement géométrique",
      ambiguous: "Proche déconnectée (ambiguë)",
      "no-intersection": "Aucune intersection",
    },
    screeningStatus: {
      "no-issue-detected": "Aucun mécanisme détecté par le tri",
      "potential-mechanism": "Mécanisme potentiel détecté",
      "unrestrained-component": "Composante non retenue",
      "constraint-conflict": "Conflit de contraintes",
      "insufficient-information": "Informations insuffisantes",
      "unsupported-configuration": "Configuration non prise en charge",
      "numerical-verification-required": "Vérification numérique requise",
    },
    actions: {
      select: "Sélectionner",
      isolate: "Isoler",
      clearIsolate: "Tout afficher",
      fit: "Cadrer",
      previewMerge: "Aperçu fusion",
      confirmMerge: "Confirmer fusion",
      cancel: "Annuler",
      previewSplit: "Aperçu division",
      confirmSplit: "Confirmer division",
      connect: "Connecter 3D",
      createLink: "Créer lien rigide",
      deleteLink: "Supprimer",
      applyOffsets: "Appliquer décalages",
      clearOffsets: "Effacer",
      inspectPath: "Inspecter chemin",
    },
    labels: {
      emptyComponents: "Aucun nœud structurel dans ce modèle.",
      emptyMergeCandidates: "Aucun groupe candidat de nœuds coïncidents dans la tolérance SI.",
      emptyIntersections: "Aucune intersection déconnectée détectée en 3D.",
      emptyLinks: "Aucun lien rigide défini dans ce modèle.",
      emptyScreening: "Aucune alerte émise par les niveaux 1–4 du tri préliminaire.",
      mergeSection: "Fusion contrôlée des nœuds (regroupement non transitif)",
      splitSection: "Division analytique de barre (préserve charges et propriétés)",
      member: "Barre",
      splitMode: "Mode de division",
      midpoint: "Milieu (t = 0.5)",
      parameter: "Paramètre t (0..1)",
      equalSegments: "Segments égaux",
      masterNode: "Nœud maître (référence)",
      slaveNode: "Nœud esclave (contraint)",
      linkKind: "Type cinématique",
      rigidFull: "Rigide 6 DDL (u = u_m + θ_m × r)",
      rigidTranslational: "Translationnel (tx, ty, tz)",
      diaphragmXY: "Diaphragme XY (tx, ty, rz)",
      offsetsSection: "Décalages d’extrémité (End Offsets)",
      linksSection: "Liens rigides (Rigid Links)",
      frame: "Repère",
      frameGlobal: "Global (X, Y, Z)",
      frameLocal: "Local de barre (x, y, z)",
      startOffset: "Décalage début [dx, dy, dz] (m)",
      endOffset: "Décalage fin [dx, dy, dz] (m)",
      deformableLength: "Longueur déformable",
      loadPathTitle: "Chemin Potentiel de Charge — Inspection Topologique",
      loadPathDisclaimer:
        "Inspection topologique (BFS) uniquement : n’indique ni répartition physique des efforts, ni réactions d’appui, ni sollicitations réelles.",
      sourceKind: "Origine",
      sourceEntity: "Entité",
      reachableNodes: "Nœuds atteignables",
      reachableMembers: "Barres atteignables",
      reachableSupports: "Appuis atteignables",
      interrupted: "Interruption topologique",
      screeningDisclaimer:
        "Tri préliminaire (niveaux 1–4) : ne calcule pas les déplacements et ne prouve pas la stabilité numérique globale (numericalStabilityVerified = false, solverReady = false).",
      supportRank: "Rang des contraintes 3D",
      numericalUnverified: "Stabilité numérique non vérifiée · Solveur V0.5.0 indisponible",
      legendTitle: "Convention graphique (symbole + style + couleur)",
      legendItems: [
        { symbol: "●", style: "plein", label: "Nœud connecté / appui atteignable" },
        { symbol: "○", style: "tireté", label: "Nœud isolé / composante sans appui" },
        { symbol: "✕", style: "pointillé", label: "Intersection déconnectée 3D" },
        { symbol: "═", style: "double", label: "Lien rigide / décalage" },
      ],
      appliedUndo: "Opération appliquée via Command Bus (Annuler/Rétablir disponible).",
      failedPrefix: "Opération bloquée",
      conflictsFound: "Conflits détectés",
      previewSummaryMerge: "Nœud survivant",
      previewSummarySplit: "Segments créés",
    },
  },
};

export function connectivityCopy(locale: L): ConnectivityCopyBundle {
  return BUNDLES[locale];
}
