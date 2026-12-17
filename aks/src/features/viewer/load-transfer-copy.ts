import type { SupportedLocale as Locale } from "../../lib/akg/i18n/config";

export interface LoadTransferCopy {
  readonly button: string;
  readonly title: string;
  readonly subtitle: string;
  readonly regenerate: string;
  readonly readinessReady: string;
  readonly readinessPending: string;
  readonly readinessNotApplicable: string;
  readonly solverNotice: string;
  readonly summaryLoads: string;
  readonly summaryDerived: string;
  readonly summaryUnassigned: string;
  readonly summaryFem: string;
  readonly tabs: {
    readonly inspect: string;
    readonly author: string;
    readonly layers: string;
  };
  readonly layersTitle: string;
  readonly layers: {
    readonly originalSurfaceLoads: string;
    readonly loadedRegions: string;
    readonly tributaryAreas: string;
    readonly spanningDirections: string;
    readonly supportingMembers: string;
    readonly generatedMemberLoads: string;
    readonly unassignedRegions: string;
    readonly transferDiagnostics: string;
  };
  readonly caseFilter: string;
  readonly allCases: string;
  readonly authorTitle: string;
  readonly surface: string;
  readonly loadCase: string;
  readonly loadKind: string;
  readonly kinds: {
    readonly uniform: string;
    readonly regional: string;
    readonly line: string;
    readonly point: string;
    readonly selfWeight: string;
  };
  readonly label: string;
  readonly intensityKnM2: string;
  readonly intensityKnM: string;
  readonly forceKn: string;
  readonly areaBasis: string;
  readonly areaBases: {
    readonly "actual-surface": string;
    readonly "projected-horizontal": string;
  };
  readonly strategy: string;
  readonly strategies: {
    readonly recommended: string;
    readonly "one-way": string;
    readonly "two-way-tributary": string;
    readonly direct: string;
    readonly "fem-surface": string;
  };
  readonly spanDirection: string;
  readonly spanX: string;
  readonly spanY: string;
  readonly activeRepresentation: string;
  readonly representations: {
    readonly "member-equivalent": string;
    readonly "fem-surface": string;
  };
  readonly regionBounds: string;
  readonly lineCoords: string;
  readonly pointCoords: string;
  readonly supportingMembersField: string;
  readonly allConfirmedSupports: string;
  readonly createAction: string;
  readonly noSurfaces: string;
  readonly noCases: string;
  readonly noResults: string;
  readonly statuses: {
    readonly verified: string;
    readonly "partially-transferred": string;
    readonly unassigned: string;
    readonly unsupported: string;
    readonly "numerically-inconclusive": string;
    readonly "failed-conservation": string;
  };
  readonly inspectorSurfaceTitle: string;
  readonly inspectorMemberTitle: string;
  readonly readOnlyBadge: string;
  readonly grossNetArea: string;
  readonly loadedArea: string;
  readonly openings: string;
  readonly sourceForce: string;
  readonly transferredForce: string;
  readonly residualForce: string;
  readonly conservation: string;
  readonly receivers: string;
  readonly assumptions: string;
  readonly limitations: string;
  readonly warnings: string;
  readonly noReceivedLoads: string;
  readonly totalByCase: string;
  readonly deleteSource: string;
  readonly focusEntity: string;
}

const COPY: Record<Locale, LoadTransferCopy> = {
  "pt-BR": {
    button: "Transferência",
    title: "Load Transfer Engine",
    subtitle: "Distribuição auditável de cargas 2D → 1D e descritores FEM",
    regenerate: "Recalcular",
    readinessReady: "Transferência verificada",
    readinessPending: "Transferência pendente / incompleta",
    readinessNotApplicable: "Sem superfícies analíticas",
    solverNotice: "solverReady: false — distribuição geométrica/estática aproximada; sem cálculo de esforços.",
    summaryLoads: "Cargas 2D",
    summaryDerived: "Cargas derivadas",
    summaryUnassigned: "Não atribuídas",
    summaryFem: "Descritores FEM",
    tabs: { inspect: "Resultados", author: "Aplicar carga", layers: "Camadas 3D" },
    layersTitle: "Camadas de visualização da transferência",
    layers: {
      originalSurfaceLoads: "Cargas superficiais de origem",
      loadedRegions: "Regiões carregadas",
      tributaryAreas: "Áreas tributárias",
      spanningDirections: "Direções de vão (unidirecional)",
      supportingMembers: "Barras de apoio elegíveis",
      generatedMemberLoads: "Cargas equivalentes em barras",
      unassignedRegions: "Regiões não atribuídas",
      transferDiagnostics: "Diagnósticos de transferência",
    },
    caseFilter: "Caso de carga",
    allCases: "Todos os casos",
    authorTitle: "Nova carga em superfície analítica",
    surface: "Superfície",
    loadCase: "Caso de carga",
    loadKind: "Tipo de ação",
    kinds: {
      uniform: "Superficial uniforme (kN/m²)",
      regional: "Regional retangular (kN/m²)",
      line: "Linear sobre superfície (kN/m)",
      point: "Concentrada sobre superfície (kN)",
      selfWeight: "Peso próprio da superfície",
    },
    label: "Identificação",
    intensityKnM2: "Intensidade Z (kN/m²)",
    intensityKnM: "Intensidade Z (kN/m)",
    forceKn: "Força Z (kN)",
    areaBasis: "Base de área",
    areaBases: {
      "actual-surface": "Área real da superfície",
      "projected-horizontal": "Área projetada horizontal",
    },
    strategy: "Estratégia de transferência",
    strategies: {
      recommended: "Recomendada (hipóteses explícitas)",
      "one-way": "Unidirecional (equilíbrio estático)",
      "two-way-tributary": "Bidirecional aproximada (45°)",
      direct: "Transferência direta em apoio",
      "fem-surface": "Carga superficial FEM (sem barra)",
    },
    spanDirection: "Direção do vão (unidirecional)",
    spanX: "Eixo local X",
    spanY: "Eixo local Y",
    activeRepresentation: "Representação ativa (exclusiva)",
    representations: {
      "member-equivalent": "Cargas equivalentes em barras",
      "fem-surface": "Descritor superficial FEM",
    },
    regionBounds: "Região local [u0, v0, u1, v1] (m)",
    lineCoords: "Segmento local [u0, v0, u1, v1] (m)",
    pointCoords: "Ponto local [u, v] (m)",
    supportingMembersField: "Barras de apoio elegíveis",
    allConfirmedSupports: "Usar todas as conexões confirmadas",
    createAction: "Aplicar carga",
    noSurfaces: "Crie ou confirme uma superfície analítica planar para aplicar cargas superficiais.",
    noCases: "Crie ao menos um caso de carga em Cargas e apoios.",
    noResults: "Nenhuma carga superficial ativa neste modelo.",
    statuses: {
      verified: "Conservação verificada",
      "partially-transferred": "Parcialmente transferida",
      unassigned: "Não atribuída",
      unsupported: "Não suportada",
      "numerically-inconclusive": "Inconclusiva",
      "failed-conservation": "Falha de conservação",
    },
    inspectorSurfaceTitle: "Transferência de cargas da superfície",
    inspectorMemberTitle: "Cargas recebidas de superfícies (derivadas)",
    readOnlyBadge: "Somente leitura",
    grossNetArea: "Área bruta / líquida",
    loadedArea: "Área carregada efetiva",
    openings: "Aberturas confirmadas",
    sourceForce: "Força de origem",
    transferredForce: "Força transferida",
    residualForce: "Força residual",
    conservation: "Conservação",
    receivers: "Barras receptoras",
    assumptions: "Hipóteses",
    limitations: "Limitações",
    warnings: "Diagnósticos",
    noReceivedLoads: "Nenhuma carga derivada de superfície recebida por esta barra.",
    totalByCase: "Total derivado por caso",
    deleteSource: "Excluir origem",
    focusEntity: "Focar",
  },
  en: {
    button: "Load Transfer",
    title: "Load Transfer Engine",
    subtitle: "Auditable 2D → 1D load distribution & FEM descriptors",
    regenerate: "Recalculate",
    readinessReady: "Transfer verified",
    readinessPending: "Transfer pending / incomplete",
    readinessNotApplicable: "No analytical surfaces",
    solverNotice: "solverReady: false — geometric/static approximation; no structural solver executed.",
    summaryLoads: "2D Loads",
    summaryDerived: "Derived Loads",
    summaryUnassigned: "Unassigned",
    summaryFem: "FEM Descriptors",
    tabs: { inspect: "Results", author: "Apply Load", layers: "3D Layers" },
    layersTitle: "Load transfer visualization layers",
    layers: {
      originalSurfaceLoads: "Original surface loads",
      loadedRegions: "Loaded regions",
      tributaryAreas: "Tributary areas",
      spanningDirections: "Spanning directions (one-way)",
      supportingMembers: "Eligible supporting members",
      generatedMemberLoads: "Generated member loads",
      unassignedRegions: "Unassigned regions",
      transferDiagnostics: "Transfer diagnostics",
    },
    caseFilter: "Load case",
    allCases: "All load cases",
    authorTitle: "New analytical surface load",
    surface: "Surface",
    loadCase: "Load case",
    loadKind: "Action type",
    kinds: {
      uniform: "Uniform surface pressure (kN/m²)",
      regional: "Rectangular regional load (kN/m²)",
      line: "Surface line load (kN/m)",
      point: "Concentrated surface load (kN)",
      selfWeight: "Surface self-weight",
    },
    label: "Label",
    intensityKnM2: "Z intensity (kN/m²)",
    intensityKnM: "Z intensity (kN/m)",
    forceKn: "Z force (kN)",
    areaBasis: "Area basis",
    areaBases: {
      "actual-surface": "Actual surface area",
      "projected-horizontal": "Horizontally projected area",
    },
    strategy: "Transfer strategy",
    strategies: {
      recommended: "Recommended (explicit assumptions)",
      "one-way": "One-way (static equilibrium)",
      "two-way-tributary": "Approximate two-way (45°)",
      direct: "Direct transfer to support",
      "fem-surface": "FEM surface load (no member transfer)",
    },
    spanDirection: "One-way spanning direction",
    spanX: "Local X axis",
    spanY: "Local Y axis",
    activeRepresentation: "Active representation (exclusive)",
    representations: {
      "member-equivalent": "Equivalent member loads",
      "fem-surface": "FEM surface descriptor",
    },
    regionBounds: "Local region [u0, v0, u1, v1] (m)",
    lineCoords: "Local segment [u0, v0, u1, v1] (m)",
    pointCoords: "Local point [u, v] (m)",
    supportingMembersField: "Eligible supporting members",
    allConfirmedSupports: "Use all confirmed connections",
    createAction: "Apply load",
    noSurfaces: "Create or confirm a planar analytical surface to author surface loads.",
    noCases: "Create at least one load case under Loads & Supports.",
    noResults: "No active surface loads in this model.",
    statuses: {
      verified: "Conservation verified",
      "partially-transferred": "Partially transferred",
      unassigned: "Unassigned",
      unsupported: "Unsupported",
      "numerically-inconclusive": "Inconclusive",
      "failed-conservation": "Conservation failed",
    },
    inspectorSurfaceTitle: "Surface Load Transfer",
    inspectorMemberTitle: "Derived Loads Received from Surfaces",
    readOnlyBadge: "Read-only",
    grossNetArea: "Gross / net area",
    loadedArea: "Effective loaded area",
    openings: "Confirmed openings",
    sourceForce: "Source force",
    transferredForce: "Transferred force",
    residualForce: "Residual force",
    conservation: "Conservation",
    receivers: "Receiving members",
    assumptions: "Assumptions",
    limitations: "Limitations",
    warnings: "Diagnostics",
    noReceivedLoads: "No derived surface loads received by this member.",
    totalByCase: "Derived total by case",
    deleteSource: "Delete source",
    focusEntity: "Focus",
  },
  fr: {
    button: "Transfert",
    title: "Load Transfer Engine",
    subtitle: "Distribution vérifiable 2D → 1D et descripteurs MEF",
    regenerate: "Recalculer",
    readinessReady: "Transfert vérifié",
    readinessPending: "Transfert en attente / incomplet",
    readinessNotApplicable: "Aucune surface analytique",
    solverNotice: "solverReady: false — approximation géométrique/statique ; aucun solveur exécuté.",
    summaryLoads: "Charges 2D",
    summaryDerived: "Charges dérivées",
    summaryUnassigned: "Non affectées",
    summaryFem: "Descripteurs MEF",
    tabs: { inspect: "Résultats", author: "Appliquer", layers: "Calques 3D" },
    layersTitle: "Calques de visualisation du transfert",
    layers: {
      originalSurfaceLoads: "Charges surfaciques d’origine",
      loadedRegions: "Régions chargées",
      tributaryAreas: "Aires tributaires",
      spanningDirections: "Directions de portée (unidirectionnel)",
      supportingMembers: "Barres porteuses éligibles",
      generatedMemberLoads: "Charges équivalentes sur barres",
      unassignedRegions: "Régions non affectées",
      transferDiagnostics: "Diagnostics de transfert",
    },
    caseFilter: "Cas de charge",
    allCases: "Tous les cas",
    authorTitle: "Nouvelle charge sur surface analytique",
    surface: "Surface",
    loadCase: "Cas de charge",
    loadKind: "Type d’action",
    kinds: {
      uniform: "Surfacique uniforme (kN/m²)",
      regional: "Régionale rectangulaire (kN/m²)",
      line: "Linéaire sur surface (kN/m)",
      point: "Concentrée sur surface (kN)",
      selfWeight: "Poids propre de la surface",
    },
    label: "Libellé",
    intensityKnM2: "Intensité Z (kN/m²)",
    intensityKnM: "Intensité Z (kN/m)",
    forceKn: "Force Z (kN)",
    areaBasis: "Base d’aire",
    areaBases: {
      "actual-surface": "Aire réelle de la surface",
      "projected-horizontal": "Aire projetée horizontale",
    },
    strategy: "Stratégie de transfert",
    strategies: {
      recommended: "Recommandée (hypothèses explicites)",
      "one-way": "Unidirectionnelle (équilibre statique)",
      "two-way-tributary": "Bidirectionnelle approchée (45°)",
      direct: "Transfert direct sur appui",
      "fem-surface": "Charge surfacique MEF (sans barre)",
    },
    spanDirection: "Direction de portée",
    spanX: "Axe local X",
    spanY: "Axe local Y",
    activeRepresentation: "Représentation active (exclusive)",
    representations: {
      "member-equivalent": "Charges équivalentes sur barres",
      "fem-surface": "Descripteur surfacique MEF",
    },
    regionBounds: "Région locale [u0, v0, u1, v1] (m)",
    lineCoords: "Segment local [u0, v0, u1, v1] (m)",
    pointCoords: "Point local [u, v] (m)",
    supportingMembersField: "Barres porteuses éligibles",
    allConfirmedSupports: "Utiliser toutes les liaisons confirmées",
    createAction: "Appliquer la charge",
    noSurfaces: "Créez ou confirmez une surface plane pour appliquer des charges.",
    noCases: "Créez au moins un cas de charge dans Charges et appuis.",
    noResults: "Aucune charge surfacique active dans ce modèle.",
    statuses: {
      verified: "Conservation vérifiée",
      "partially-transferred": "Partiellement transférée",
      unassigned: "Non affectée",
      unsupported: "Non supportée",
      "numerically-inconclusive": "Inconcluante",
      "failed-conservation": "Échec de conservation",
    },
    inspectorSurfaceTitle: "Transfert de charges de la surface",
    inspectorMemberTitle: "Charges reçues des surfaces (dérivées)",
    readOnlyBadge: "Lecture seule",
    grossNetArea: "Aire brute / nette",
    loadedArea: "Aire chargée effective",
    openings: "Ouvertures confirmées",
    sourceForce: "Force source",
    transferredForce: "Force transférée",
    residualForce: "Force résiduelle",
    conservation: "Conservation",
    receivers: "Barres réceptrices",
    assumptions: "Hypothèses",
    limitations: "Limites",
    warnings: "Diagnostics",
    noReceivedLoads: "Aucune charge dérivée de surface reçue par cette barre.",
    totalByCase: "Total dérivé par cas",
    deleteSource: "Supprimer l’origine",
    focusEntity: "Cadrer",
  },
};

export function loadTransferCopy(locale: Locale): LoadTransferCopy {
  return COPY[locale] ?? COPY["pt-BR"];
}
