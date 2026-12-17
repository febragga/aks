export type RoadmapLocale = "pt-BR" | "en" | "fr";

export type LocalizedText = Readonly<Record<RoadmapLocale, string>>;

export type RoadmapPhaseId =
  | "foundation"
  | "structural-authoring"
  | "validation-readiness"
  | "structural-analysis"
  | "multidisciplinary-coordination"
  | "interoperability-release";

export type RoadmapStatus = "implemented" | "in-progress" | "pending-review" | "planned";

export interface RoadmapDocRef {
  readonly label: LocalizedText;
  readonly repoPath: string;
  readonly href: string;
}

export interface RoadmapPhase {
  readonly id: RoadmapPhaseId;
  readonly order: number;
  readonly name: LocalizedText;
  readonly summary: LocalizedText;
}

export interface RoadmapMilestone {
  readonly id: string;
  readonly version: string;
  readonly name: string;
  readonly phase: RoadmapPhaseId;
  readonly status: RoadmapStatus;
  readonly description: LocalizedText;
  readonly deliverables: readonly LocalizedText[];
  readonly dependencies: readonly string[];
  readonly limitations: readonly LocalizedText[];
  readonly docs: readonly RoadmapDocRef[];
}

const REPO_BLOB = "https://github.com/febragga/aks/blob/main/";
const docRef = (repoPath: string, pt: string, en: string, fr: string): RoadmapDocRef => ({
  repoPath,
  href: REPO_BLOB + repoPath,
  label: { "pt-BR": pt, en, fr },
});
const t = (pt: string, en: string, fr: string): LocalizedText => ({ "pt-BR": pt, en, fr });

export const ROADMAP_META = {
  currentMilestoneId: "v0.4.3",
  currentVersion: "V0.4.3",
  currentName: "Load Transfer Engine",
  nextMilestoneId: "v0.4.4",
  nextVersion: "V0.4.4",
  nextName: "Discretization & Mesh Engine",
} as const;

export const ROADMAP_STATUS_LABELS: Readonly<Record<RoadmapStatus, LocalizedText>> = {
  implemented: t("Implementada", "Implemented", "Implémentée"),
  "in-progress": t("Em especificação / andamento", "In progress", "En cours"),
  "pending-review": t("Implementada · revisão pendente", "Implemented · review pending", "Implémentée · revue en attente"),
  planned: t("Planejada", "Planned", "Planifiée"),
};

export const ROADMAP_PHASES: readonly RoadmapPhase[] = [
  {
    id: "foundation",
    order: 1,
    name: t("Foundation", "Foundation", "Fondation"),
    summary: t(
      "Infraestrutura independente OpenBIM IFC, identidade complementar e núcleo estrutural unificado em SI.",
      "Independent OpenBIM IFC infrastructure, complementary brand identity, and unified SI structural core.",
      "Infrastructure OpenBIM IFC indépendante, identité complémentaire et noyau structurel unifié en SI.",
    ),
  },
  {
    id: "structural-authoring",
    order: 2,
    name: t("Structural Authoring", "Structural Authoring", "Modélisation structurelle"),
    summary: t(
      "Modelagem interativa 3D, biblioteca de seções paramétricas e DXF, materiais constitutivos, carregamentos, apoios e vistas integradas.",
      "Interactive 3D authoring, parametric and DXF section engines, constitutive materials, loads, supports, and unified dual views.",
      "Modélisation 3D interactive, moteurs de sections paramétriques et DXF, matériaux constitutifs, charges, appuis et double vue.",
    ),
  },
  {
    id: "validation-readiness",
    order: 3,
    name: t(
      "Structural Validation & Analysis Readiness",
      "Structural Validation & Analysis Readiness",
      "Validation structurelle et préparation à l’analyse",
    ),
    summary: t(
      "Validação determinística, conectividade e estabilidade, núcleo analítico de superfícies, transferência de cargas, discretização FEM e compilação para solver.",
      "Deterministic validation, connectivity and stability, analytical surface core, load transfer, FEM discretization, and solver compilation.",
      "Validation déterministe, connectivité et stabilité, noyau analytique de surfaces, transfert de charges, maillage MEF et compilation solveur.",
    ),
  },
  {
    id: "structural-analysis",
    order: 4,
    name: t("Structural Analysis", "Structural Analysis", "Analyse structurelle"),
    summary: t(
      "Solvers lineares estáticos 3D e de placa, benchmarks numéricos, pós-processamento completo de esforços/deformadas, envoltórias e motor FEM avançado.",
      "3D frame and experimental plate linear static solvers, numerical benchmarks, results post-processing, envelopes, and advanced FEM engine.",
      "Solveurs statiques linéaires 3D et plaques expérimentaux, benchmarks numériques, post-traitement des résultats, enveloppes et moteur MEF avancé.",
    ),
  },
  {
    id: "multidisciplinary-coordination",
    order: 5,
    name: t("Multidisciplinary Coordination", "Multidisciplinary Coordination", "Coordination multidisciplinaire"),
    summary: t(
      "Federação IFC com instalações MEP, detecção de interferências, aberturas estruturais paramétricas, verificação estrutural e resolução assistida.",
      "Multidisciplinary IFC/MEP federation, clash coordination, parametric structural openings, verification, and assisted resolution.",
      "Fédération IFC/MEP multidisciplinaire, détection de conflits, réservations structurelles paramétriques, vérification et résolution assistée.",
    ),
  },
  {
    id: "interoperability-release",
    order: 6,
    name: t(
      "Advanced Surfaces, Interoperability & Release",
      "Advanced Surfaces, Interoperability & Release",
      "Surfaces avancées, interopérabilité et version stable",
    ),
    summary: t(
      "Lajes especiais e cascas, intercâmbio IFC/BCF, homologação independente, V1.0.0 e motor de dimensionamento normativo de longo prazo.",
      "Specialized slabs and shells, IFC/BCF exchange, independent validation, V1.0.0 stable release, and long-term code-based structural design engine.",
      "Dalles spéciales et coques, échanges IFC/BCF, validation indépendante, version stable V1.0.0 et moteur de dimensionnement réglementaire à long terme.",
    ),
  },
];

export const ROADMAP_MILESTONES: readonly RoadmapMilestone[] = [
  {
    id: "v0.1.0",
    version: "V0.1.0",
    name: "Foundation & Structural Workspace",
    phase: "foundation",
    status: "implemented",
    description: t(
      "Extração seletiva independente do AKG, foco exclusivo em OpenBIM IFC, identidade complementar Vermelho Mineral e inspeção estrutural local.",
      "Selective independent extraction from AKG, IFC-only intake, complementary Mineral Red identity, and local structural inspection.",
      "Extraction sélective indépendante d’AKG, import exclusif IFC, identité Rouge Minéral complémentaire et inspection structurelle locale.",
    ),
    deliverables: [
      t(
        "Importação exclusivamente IFC (IFC2x3, IFC4 e IFC4.3 experimental) com Web Worker/WASM local.",
        "IFC-only import (IFC2x3, IFC4, and experimental IFC4.3) via local Web Worker/WASM.",
        "Import exclusif IFC (IFC2x3, IFC4 et IFC4.3 expérimental) via Web Worker/WASM local.",
      ),
      t(
        "Structural Information Explorer, Analytical Data Inventory e Geometry Diagnostics sem fabricação de dados.",
        "Structural Information Explorer, Analytical Data Inventory, and Geometry Diagnostics without fabricated data.",
        "Explorateur d’informations structurelles, inventaire analytique et diagnostics géométriques sans données fabriquées.",
      ),
      t(
        "Identidade visual Triadic Structural Complement (#9E3B3E claro / #E5B2B3 escuro) e i18n PT-BR, EN e FR.",
        "Triadic Structural Complement visual identity (#9E3B3E light / #E5B2B3 dark) and PT-BR, EN, and FR localization.",
        "Identité visuelle Triadic Structural Complement (#9E3B3E clair / #E5B2B3 sombre) et traduction PT-BR, EN et FR.",
      ),
    ],
    dependencies: [],
    limitations: [
      t(
        "Sem execução de solver estrutural ou geração automática de modelo analítico a partir de malhas físicas.",
        "No structural solver execution or automatic analytical generation from physical meshes.",
        "Aucune exécution de solveur structurel ni génération analytique automatique depuis les maillages physiques.",
      ),
    ],
    docs: [
      docRef("ARCHITECTURE.md", "Arquitetura", "Architecture", "Architecture"),
      docRef("docs/STRUCTURAL_V010_AUDIT.md", "Auditoria V0.1.0", "V0.1.0 Audit", "Audit V0.1.0"),
    ],
  },
  {
    id: "v0.2.0",
    version: "V0.2.0",
    name: "Unified Structural Analytical Core",
    phase: "foundation",
    status: "implemented",
    description: t(
      "Contrato independente StructuralProject em SI e Z-up, adaptador conservador de entidades analíticas IFC, topologia explícita e formato *.aks.json.",
      "Independent StructuralProject contract in SI Z-up, conservative IFC analytical adapter, explicit topology, and versioned *.aks.json format.",
      "Contrat indépendant StructuralProject en SI Z-up, adaptateur analytique IFC conservateur, topologie explicite et format *.aks.json.",
    ),
    deliverables: [
      t(
        "Modelo interno desacoplado com nós, barras, referenciais locais dextrógiros, componentes conexos e proveniência.",
        "Decoupled internal model with nodes, members, right-handed local frames, connected components, and provenance.",
        "Modèle interne découplé avec nœuds, barres, repères locaux directs, composantes connexes et provenance.",
      ),
      t(
        "Alternância entre Nós e barras e Modelo físico preservando câmera, seleção sincronizada e persistência JSON.",
        "Nodes & lines and Physical model views sharing camera, synchronized selection, and native JSON persistence.",
        "Vues Nœuds et barres et Modèle physique partageant la caméra, sélection synchronisée et persistance JSON.",
      ),
    ],
    dependencies: ["v0.1.0"],
    limitations: [
      t(
        "Autoria inicial baseada em formulários compactos; sem comandos transacionais interativos na viewport.",
        "Initial authoring relied on compact forms without interactive viewport transactions.",
        "Création initiale par formulaires compacts, sans commandes transactionnelles interactives dans la vue.",
      ),
    ],
    docs: [
      docRef("docs/STRUCTURAL_CORE.md", "Núcleo estrutural", "Structural Core", "Noyau structurel"),
      docRef("docs/v02/TECHNICAL_REPORT.md", "Relatório técnico V0.2.0", "V0.2.0 Technical Report", "Rapport technique V0.2.0"),
    ],
  },
  {
    id: "v0.3.0",
    version: "V0.3.0",
    name: "Structural Modeler",
    phase: "structural-authoring",
    status: "implemented",
    description: t(
      "Ambiente interativo de autoria 3D com comandos transacionais, Undo/Redo, planos de construção (CPlane), OSNAP estrutural e transformações.",
      "Interactive 3D structural authoring with transactional commands, Undo/Redo, Construction Planes (CPlane), Structural OSNAP, and transforms.",
      "Environnement interactif de modélisation 3D avec commandes transactionnelles, Annuler/Rétablir, plans de construction (CPlane), OSNAP et transformations.",
    ),
    deliverables: [
      t(
        "Command Bus centralizado, StructuralChangeSet reversível, índice espacial incremental e Command Bar multilíngue.",
        "Centralized Command Bus, reversible StructuralChangeSet, incremental spatial index, and multilingual Command Bar.",
        "Bus de commandes centralisé, StructuralChangeSet réversible, index spatial incrémental et barre de commandes multilingue.",
      ),
      t(
        "CPlane, grid dinâmico, OSNAP 3D com rejeição de cruzamento aparente, Move/Copy/Rotate/Mirror/Array, Split e Merge.",
        "CPlane, dynamic grid, 3D OSNAP rejecting apparent crossings, Move/Copy/Rotate/Mirror/Array, Split, and Merge.",
        "CPlane, grille dynamique, OSNAP 3D rejetant les croisements apparents, Déplacer/Copier/Pivoter/Miroir/Réseau, Diviser et Fusionner.",
      ),
    ],
    dependencies: ["v0.2.0"],
    limitations: [
      t(
        "Homologação em tablet físico pendente; verificado em emulação touch.",
        "Physical tablet verification pending; validated via touch emulation.",
        "Validation sur tablette physique en attente ; vérifiée par émulation tactile.",
      ),
    ],
    docs: [
      docRef("docs/STRUCTURAL_MODELER.md", "Structural Modeler", "Structural Modeler", "Modeleur structurel"),
      docRef("docs/v03/TECHNICAL_REPORT.md", "Relatório técnico V0.3.0", "V0.3.0 Technical Report", "Rapport technique V0.3.0"),
    ],
  },
  {
    id: "v0.3.1",
    version: "V0.3.1",
    name: "Section Engine",
    phase: "structural-authoring",
    status: "implemented",
    description: t(
      "Núcleo de seções transversais com 13 famílias paramétricas, integração poligonal compensada, catálogo IPE, atribuição e extrusão prismática instanciada.",
      "Cross-section engine with 13 parametric families, compensated polygonal integration, IPE catalog, assignment, and instanced prismatic extrusion.",
      "Moteur de sections avec 13 familles paramétriques, intégration polygonale compensée, catalogue IPE, attribution et extrusion prismatique instanciée.",
    ),
    deliverables: [
      t(
        "Cálculo em SI de área, centroide, Iy, Iz, Iyz, eixos principais, módulos elásticos, raios de giração e torção J onde verificada.",
        "SI calculation of area, centroid, Iy, Iz, Iyz, principal axes, elastic moduli, radii of gyration, and Saint-Venant J where verified.",
        "Calcul en SI de l’aire, du centroïde, Iy, Iz, Iyz, axes principaux, modules élastiques, rayons de giration et torsion J vérifiée.",
      ),
      t(
        "Biblioteca de projeto, biblioteca pessoal, editor vetorial 2D, rotação por membro e interpretação de IfcProfileDef.",
        "Project and personal libraries, 2D vector editor, per-member rotation, and IfcProfileDef interpretation.",
        "Bibliothèques de projet et personnelle, éditeur vectoriel 2D, rotation par barre et interprétation IfcProfileDef.",
      ),
    ],
    dependencies: ["v0.3.0"],
    limitations: [
      t(
        "Empenamento (Cw), áreas efetivas de cisalhamento, centro de cisalhamento e módulos plásticos permanecem indisponíveis.",
        "Warping (Cw), shear areas, shear center, and plastic moduli remain explicitly unavailable.",
        "Gauchissement (Cw), aires de cisaillement, centre de cisaillement et modules plastiques restent explicitement indisponibles.",
      ),
    ],
    docs: [
      docRef("docs/SECTION_ENGINE.md", "Section Engine", "Section Engine", "Moteur de sections"),
      docRef("docs/v031/TECHNICAL_REPORT.md", "Relatório técnico V0.3.1", "V0.3.1 Technical Report", "Rapport technique V0.3.1"),
    ],
  },
  {
    id: "v0.3.2",
    version: "V0.3.2",
    name: "Custom Sections",
    phase: "structural-authoring",
    status: "implemented",
    description: t(
      "Importação local de seções personalizadas via DXF ASCII em Web Worker, reconstrução topológica de contornos/vazios, reparo explícito de gaps e integração à Section Engine.",
      "Local ASCII DXF custom section import in a Web Worker, contour/void topology reconstruction, opt-in gap repair, and Section Engine integration.",
      "Import local de sections personnalisées DXF ASCII en Web Worker, reconstruction topologique contours/vides, réparation explicite et intégration au moteur de sections.",
    ),
    deliverables: [
      t(
        "Parser ASCII DXF próprio para LINE, LWPOLYLINE, POLYLINE 2D, ARC, CIRCLE e bulge, com normalização OCS/WCS e confirmação de unidades.",
        "Dedicated ASCII DXF parser for LINE, LWPOLYLINE, 2D POLYLINE, ARC, CIRCLE, and bulge with OCS/WCS normalization and unit confirmation.",
        "Parseur DXF ASCII dédié pour LINE, LWPOLYLINE, POLYLINE 2D, ARC, CIRCLE et bulge avec normalisation OCS/WCS et confirmation d’unités.",
      ),
      t(
        "Revisão independente Phase C aprovada com correções REV-01 a REV-07 (130 testes, 5/5 corpus IFC, Playwright + Axe).",
        "Independent Phase C review passed after REV-01 to REV-07 fixes (130 tests, 5/5 IFC corpus, Playwright + Axe).",
        "Revue indépendante Phase C validée après corrections REV-01 à REV-07 (130 tests, 5/5 corpus IFC, Playwright + Axe).",
      ),
    ],
    dependencies: ["v0.3.1"],
    limitations: [
      t(
        "Homologação com arquivos reais exportados diretamente do Rhino e AutoCAD segue pendente; J e propriedades avançadas ficam indisponíveis para DXF.",
        "Validation with real Rhino/AutoCAD exported DXF files remains pending; J and advanced properties stay unavailable for DXF.",
        "Validation avec des fichiers DXF réels exportés par Rhino/AutoCAD en attente ; J et propriétés avancées restent indisponibles pour DXF.",
      ),
    ],
    docs: [
      docRef("docs/CUSTOM_SECTION_ENGINE.md", "Custom Sections", "Custom Sections", "Sections personnalisées"),
      docRef("docs/v032/TECHNICAL_REPORT.md", "Relatório técnico V0.3.2", "V0.3.2 Technical Report", "Rapport technique V0.3.2"),
      docRef("docs/v032/V032_REVIEW.md", "Revisão independente V0.3.2", "V0.3.2 Independent Review", "Revue indépendante V0.3.2"),
    ],
  },
  {
    id: "v0.3.3",
    version: "V0.3.3",
    name: "Material Engine",
    phase: "structural-authoring",
    status: "implemented",
    description: t(
      "Domínio independente de materiais estruturais com propriedades elásticas isotrópicas (E, G, ν, K), massa/peso específico, dilatação térmica, resistências, proveniência individual e bibliotecas.",
      "Independent structural material domain with isotropic elastic properties (E, G, ν, K), mass/unit weight, thermal expansion, strengths, per-property provenance, and libraries.",
      "Domaine indépendant de matériaux structurels avec élasticité isotrope (E, G, ν, K), masse/poids volumique, dilatation thermique, résistances, provenance par propriété et bibliothèques.",
    ),
    deliverables: [
      t(
        "Motor elástico de 6 pares, catálogo normativo brasileiro/internacional, interpretação IFC2x3/IFC4 (IFC4.3 experimental), Material Library e Roadmap UI.",
        "Six-pair elastic engine, Brazilian/international catalog, IFC2x3/IFC4 interpretation (experimental IFC4.3), Material Library, and Roadmap UI.",
        "Moteur élastique 6 paires, catalogue brésilien/international, interprétation IFC2x3/IFC4 (IFC4.3 expérimental), bibliothèque et feuille de route.",
      ),
      t(
        "Revisão independente pós-correções aprovada com limitações (FIX-M01 a M04 e M06 a M09 verificados por oráculos independentes; FIX-M05 encerrado na V0.3.5).",
        "Independent post-fix review approved with limitations (FIX-M01 to M04 and M06 to M09 verified via independent oracles; FIX-M05 closed in V0.3.5).",
        "Revue indépendante post-corrections approuvée avec limites (FIX-M01 à M04 et M06 à M09 vérifiés par oracles indépendants ; FIX-M05 clôturé en V0.3.5).",
      ),
    ],
    dependencies: ["v0.3.1", "v0.3.2"],
    limitations: [
      t(
        "Apenas elasticidade linear isotrópica pronta para análise; FIX-M05 (buffers WebGL incrementais) encerrado na V0.3.5 e IFC4.3 segue experimental.",
        "Only linear isotropic elasticity is analysis-ready; FIX-M05 (incremental WebGL buffers) is closed in V0.3.5 and IFC4.3 remains experimental.",
        "Seule l’élasticité linéaire isotrope est prête pour l’analyse ; FIX-M05 est clôturé en V0.3.5 et IFC4.3 reste expérimental.",
      ),
    ],
    docs: [
      docRef("docs/v033/TECHNICAL_REPORT.md", "Relatório técnico V0.3.3", "V0.3.3 Technical Report", "Rapport technique V0.3.3"),
      docRef("docs/v033/V033_POST_FIX_INDEPENDENT_REVIEW.md", "Revisão independente V0.3.3", "V0.3.3 Independent Review", "Revue indépendante V0.3.3"),
    ],
  },
  {
    id: "v0.3.4",
    version: "V0.3.4",
    name: "Loads & Supports",
    phase: "structural-authoring",
    status: "implemented",
    description: t(
      "Definição e inspeção de apoios nodais, graus de liberdade, molas, liberações de extremidade, cargas pontuais/distribuídas/térmicas, peso próprio declarativo, casos e combinações.",
      "Authoring and inspection of nodal supports, degrees of freedom, springs, member end releases, point/distributed/thermal loads, declarative self-weight, cases, and combinations.",
      "Définition et inspection des appuis nodaux, degrés de liberté, ressorts, relaxations d’extrémité, charges ponctuelles/réparties/thermiques, poids propre déclaratif, cas et combinaisons.",
    ),
    deliverables: [
      t(
        "Apoios 6 GDL (fixo, livre, mola, orientados), liberações em barras, cargas mecânicas/projetadas/térmicas, peso próprio declarativo, casos e combinações com resultantes estáticas.",
        "6-DOF supports (fixed, free, spring, oriented), member releases, mechanical/projected/thermal loads, declarative self-weight, cases, and combinations with static resultants.",
        "Appuis 6 DDL (fixe, libre, ressort, orientés), relaxations de barres, charges mécaniques/projetées/thermiques, poids propre déclaratif, cas et combinaisons avec résultantes.",
      ),
      t(
        "Revisão independente Phase C aprovada com limitações (FIX-L01 a L04 verificados, 168 testes, oráculos matemáticos/metamórficos Python e validação Playwright + Axe).",
        "Independent Phase C review approved with limitations (FIX-L01 to L04 verified, 168 tests, independent Python math/metamorphic oracles, and Playwright + Axe checks).",
        "Revue indépendante Phase C approuvée avec limites (FIX-L01 à L04 vérifiés, 168 tests, oracles Python mathématiques/métamorphiques et validation Playwright + Axe).",
      ),
    ],
    dependencies: ["v0.3.3"],
    limitations: [
      t(
        "solverReady permanece falso (sem reações, esforços ou estabilidade); validação IFC de cargas baseada em fixtures sintéticas e tablet testado apenas em emulação.",
        "solverReady remains false (no reactions, internal forces, or stability); IFC load validation uses synthetic fixtures and tablets were tested in emulation only.",
        "solverReady reste faux (sans réactions, efforts ni stabilité) ; validation IFC des charges basée sur des jeux synthétiques et tablette testée uniquement par émulation.",
      ),
    ],
    docs: [
      docRef("docs/v034/TECHNICAL_REPORT.md", "Relatório técnico V0.3.4", "V0.3.4 Technical Report", "Rapport technique V0.3.4"),
      docRef("docs/v034/V034_REVIEW.md", "Revisão independente V0.3.4", "V0.3.4 Independent Review", "Revue indépendante V0.3.4"),
      docRef("docs/v034/V034_RELEASE_ASSESSMENT.md", "Avaliação de release V0.3.4", "V0.3.4 Release Assessment", "Évaluation de version V0.3.4"),
    ],
  },
  {
    id: "v0.3.5",
    version: "V0.3.5",
    name: "Dual View System",
    phase: "structural-authoring",
    status: "implemented",
    description: t(
      "Integração completa entre Modelo Físico e Modelo Analítico com estilos por seção/material, sobreposição coordenada, inspeção simultânea e atualização incremental de buffers WebGL.",
      "Full integration between Physical Model and Analytical Model with section/material coloring, coordinated overlay, synchronized inspection, and incremental WebGL buffer updates.",
      "Intégration complète entre Modèle Physique et Modèle Analytique avec styles par section/matériau, superposition coordonnée, inspection synchronisée et tampons WebGL incrémentaux.",
    ),
    deliverables: [
      t(
        "Visualização simultânea física + analítica (Physical, Analytical, Overlay, Split), câmeras vinculadas ou independentes, seleção cruzada e inspeção de discrepâncias.",
        "Simultaneous physical + analytical display (Physical, Analytical, Overlay, Split), linked or independent cameras, cross-selection, and discrepancy inspection.",
        "Affichage simultané physique + analytique (Physique, Analytique, Superposition, Divisé), caméras liées ou indépendantes, sélection croisée et inspection des écarts.",
      ),
      t(
        "FIX-M05 encerrado (0 reconstruções de geometria em edição de cor), cache LRU por caso de carga e escalonamento de rótulos.",
        "FIX-M05 closed (0 geometry rebuilds on color edit), per-case LRU load cache, and label decluttering.",
        "FIX-M05 clôturé (0 reconstruction géométrique sur changement de couleur), cache LRU de charges et gestion des étiquettes.",
      ),
    ],
    dependencies: ["v0.3.3", "v0.3.4"],
    limitations: [
      t(
        "A visualização simultânea não implica equivalência automática entre geometria física e conectividade analítica; solverReady permanece falso.",
        "Simultaneous display does not imply automatic equivalence between physical geometry and analytical connectivity; solverReady remains false.",
        "L’affichage simultané n’implique pas d’équivalence automatique entre géométrie physique et connectivité analytique ; solverReady reste faux.",
      ),
    ],
    docs: [
      docRef("docs/DUAL_VIEW_SYSTEM.md", "Dual View System", "Dual View System", "Système double vue"),
      docRef("docs/v035/TECHNICAL_REPORT.md", "Relatório técnico V0.3.5", "V0.3.5 Technical Report", "Rapport technique V0.3.5"),
      docRef("docs/v035/V035_REVIEW.md", "Revisão independente V0.3.5", "V0.3.5 Independent Review", "Revue indépendante V0.3.5"),
      docRef("docs/v035/V035_RELEASE_ASSESSMENT.md", "Avaliação de release V0.3.5", "V0.3.5 Release Assessment", "Évaluation de version V0.3.5"),
    ],
  },
  // =========================================================================
  // Phase 3: V0.4 — Structural Validation & Analysis Readiness
  // =========================================================================
  {
    id: "v0.4.0",
    version: "V0.4.0",
    name: "Structural Validation Engine",
    phase: "validation-readiness",
    status: "implemented",
    description: t(
      "Motor centralizado, determinístico e extensível de validação estrutural (49 regras modulares), tolerâncias SI, correções transacionais reversíveis, painel integrado de validação e gate formal de prontidão com preparação arquitetural para entidades 2D.",
      "Centralized, deterministic, extensible structural validation engine (49 modular rules), SI tolerances, reversible transactional fixes, integrated validation workspace, and formal readiness gate prepared for 2D entities.",
      "Moteur centralisé, déterministe et extensible de validation structurelle (49 règles modulaires), tolérances SI, corrections transactionnelles réversibles, panneau de validation et porte de préparation prête pour les entités 2D.",
    ),
    deliverables: [
      t(
        "49 regras determinísticas independentes da UI cobrindo integridade referencial, geometria (spatial hashing), seções/DXF, materiais, vínculos/liberações, cargas/combinações e consistência IFC físico–analítica.",
        "49 UI-independent deterministic rules covering referential integrity, geometry (spatial hashing), sections/DXF, materials, supports/releases, loads/combinations, and IFC physical–analytical consistency.",
        "49 règles déterministes indépendantes de l’UI couvrant l’intégrité référentielle, géométrie (hachage spatial), sections/DXF, matériaux, appuis/relaxations, charges/combinaisons et cohérence IFC.",
      ),
      t(
        "Painel de Validação Estrutural (PT-BR, EN, FR) sincronizado com Explorer, Inspector e Dual View, filtros avançados, destaque não destrutivo, correções transacionais com prévia/Undo/Redo e readiness gate (solverReady permanece false).",
        "Structural Validation panel (PT-BR, EN, FR) synced with Explorer, Inspector, and Dual View, advanced filters, non-destructive highlights, previewed Undo/Redo fixes, and readiness gate (solverReady remains false).",
        "Panneau de validation structurelle (PT-BR, EN, FR) synchronisé avec l’Explorateur, l’Inspecteur et la double vue, filtres, surbrillance non destructive, corrections avec aperçu/Annuler/Rétablir et readiness gate (solverReady reste faux).",
      ),
    ],
    dependencies: ["v0.3.4", "v0.3.5"],
    limitations: [
      t(
        "solverReady permanece falso; análise completa de mecanismos, conectividade topológica, entidades 2D nativas, transferência de cargas superficiais e malhas pertencem às etapas V0.4.1–V0.4.5.",
        "solverReady remains false; full mechanism screening, topological connectivity, native 2D surfaces, surface load transfer, and meshing belong to V0.4.1–V0.4.5.",
        "solverReady reste faux ; détection complète des mécanismes, connectivité topologique, surfaces 2D natives, transfert de charges et maillage relèvent de V0.4.1–V0.4.5.",
      ),
    ],
    docs: [
      docRef("docs/v040/V040_BASELINE_AUDIT.md", "Auditoria Baseline V0.4.0", "V0.4.0 Baseline Audit", "Audit de référence V0.4.0"),
      docRef("docs/v040/VALIDATION_ENGINE_ARCHITECTURE.md", "Arquitetura da Validation Engine", "Validation Engine Architecture", "Architecture du moteur de validation"),
      docRef("docs/v040/VALIDATION_RULE_CATALOG.md", "Catálogo de Regras", "Validation Rule Catalog", "Catalogue des règles"),
      docRef("docs/v040/V04_SUBROADMAP.md", "Sub-roadmap V0.4", "V0.4 Sub-roadmap", "Sous-feuille de route V0.4"),
      docRef("docs/v040/V040_TECHNICAL_REPORT.md", "Relatório Técnico V0.4.0", "V0.4.0 Technical Report", "Rapport technique V0.4.0"),
      docRef("docs/v040/V040_FINAL_HANDOFF_TO_V041.md", "Handoff para V0.4.1", "Handoff to V0.4.1", "Transfert vers V0.4.1"),
    ],
  },
  {
    id: "v0.4.1",
    version: "V0.4.1",
    name: "Connectivity & Stability Engine",
    phase: "validation-readiness",
    status: "implemented",
    description: t(
      "Grafo de conectividade estrutural (CON-01), componentes conexos (CON-02), união controlada de nós (CON-03), divisão de barras com conservação de cargas (CON-04), interseções 3D (CON-05), apoios/liberações (CON-06/07), rigid links (CON-08), end offsets (CON-09), triagem de mecanismos em 4 níveis (CON-10), inspetor de caminho potencial de carga (CON-11), Connectivity Workspace (CON-12) e benchmarks (CON-13).",
      "Structural connectivity graph (CON-01), connected components (CON-02), non-transitive node merging (CON-03), load-conserving member splitting (CON-04), 3D intersections (CON-05), support/release compatibility (CON-06/07), rigid links (CON-08), end offsets (CON-09), 4-level mechanism screening (CON-10), topological load path inspector (CON-11), Connectivity Workspace (CON-12), and benchmarks (CON-13).",
      "Graphe de connectivité (CON-01), composantes connexes (CON-02), fusion contrôlée des nœuds (CON-03), division de barres conservant les charges (CON-04), intersections 3D (CON-05), appuis/relâchements (CON-06/07), liens rigides (CON-08), décalages (CON-09), tri des mécanismes en 4 niveaux (CON-10), chemins potentiels (CON-11), panneau Connectivité (CON-12) et benchmarks (CON-13).",
    ),
    deliverables: [
      t(
        "CON-01 a CON-11 integrados à Validation Engine (59 regras totais), Readiness Gate expandido (numericalStabilityVerified = false, solverReady = false) e preparação para relações 0D–1D–2D.",
        "CON-01 through CON-11 integrated into Validation Engine (59 total rules), expanded Readiness Gate (numericalStabilityVerified = false, solverReady = false), and 0D–1D–2D preparation.",
        "CON-01 à CON-11 intégrés au moteur de validation (59 règles), Readiness Gate étendu (numericalStabilityVerified = false, solverReady = false) et préparation 0D–1D–2D.",
      ),
      t(
        "Connectivity Workspace (PT-BR, EN, FR) com modos de visualização não destrutivos, prévia/confirmação/Undo via Command Bus e benchmarks até 54.144 entidades.",
        "Connectivity Workspace (PT-BR, EN, FR) with non-destructive overlay modes, Command Bus preview/confirm/Undo workflows, and benchmarks up to 54,144 entities.",
        "Espace Connectivité (PT-BR, EN, FR) avec modes de visualisation non destructifs, aperçu/confirmation/Annuler via Command Bus et benchmarks jusqu’à 54 144 entités.",
      ),
    ],
    dependencies: ["v0.4.0"],
    limitations: [
      t(
        "Triagem cinemática preliminar não substitui a verificação de singularidade da matriz de rigidez pelo solver; numericalStabilityVerified e solverReady permanecem falsos.",
        "Preliminary kinematic screening does not replace stiffness-matrix singularity checks in the solver; numericalStabilityVerified and solverReady remain false.",
        "Le tri cinématique préliminaire ne remplace pas la vérification de singularité de la matrice de rigidité ; numericalStabilityVerified et solverReady restent faux.",
      ),
    ],
    docs: [
      docRef("docs/v041/V041_BASELINE_AUDIT.md", "Auditoria Baseline V0.4.1", "V0.4.1 Baseline Audit", "Audit de référence V0.4.1"),
      docRef("docs/v041/CONNECTIVITY_ENGINE_ARCHITECTURE.md", "Arquitetura de Conectividade", "Connectivity Engine Architecture", "Architecture de connectivité"),
      docRef("docs/v041/CONNECTIVITY_OPERATIONS_SPEC.md", "Operações Transacionais", "Connectivity Operations Spec", "Spécification des opérations"),
      docRef("docs/v041/RIGID_LINKS_AND_OFFSETS_SPEC.md", "Rigid Links & End Offsets", "Rigid Links & End Offsets Spec", "Liens rigides et décalages"),
      docRef("docs/v041/MECHANISM_SCREENING_SPEC.md", "Triagem de Mecanismos", "Mechanism Screening Spec", "Tri des mécanismes"),
      docRef("docs/v041/V041_TECHNICAL_REPORT.md", "Relatório Técnico V0.4.1", "V0.4.1 Technical Report", "Rapport technique V0.4.1"),
      docRef("docs/v041/V041_FINAL_HANDOFF_TO_V042.md", "Handoff para V0.4.2", "Handoff to V0.4.2", "Transfert vers V0.4.2"),
    ],
  },
  {
    id: "v0.4.2",
    version: "V0.4.2",
    name: "Analytical Surface Core",
    phase: "validation-readiness",
    status: "implemented",
    description: t(
      "Entidades analíticas nativas de superfície para lajes, placas e paredes: contornos poligonais, espessuras, planos de referência, aberturas analíticas, conexões 0D/1D/2D e adaptadores IFC de lajes.",
      "Native analytical surface entities for slabs, plates, and walls: polygonal boundaries, thicknesses, reference planes, analytical openings, 0D/1D/2D connections, and IFC slab adapters.",
      "Entités analytiques natives de surface pour dalles, plaques et voiles : contours polygonaux, épaisseurs, plans de référence, ouvertures analytiques, connexions 0D/1D/2D et adaptateurs IFC.",
    ),
    deliverables: [
      t(
        "Esquema nativo de superfícies, eixos locais, aberturas analíticas, modelagem manual de lajes, adaptadores IFC e validação 2D na Validation Engine.",
        "Native surface schema, local coordinate systems, analytical openings, manual slab modeling, IFC adapters, and 2D validation rules.",
        "Schéma natif de surfaces, repères locaux, ouvertures analytiques, modélisation manuelle de dalles, adaptateurs IFC et validation 2D.",
      ),
      t(
        "Representação físico–analítica sincronizada, persistência v1 estendida e benchmarks de propriedades e escalas sintéticas.",
        "Synchronized physical–analytical representation, extended v1 persistence, and property and synthetic scale benchmarks.",
        "Représentation physique–analytique synchronisée, persistance v1 étendue et bancs d’essai de propriétés et de charge synthétique.",
      ),
    ],
    dependencies: ["v0.4.1"],
    limitations: [
      t(
        "Sem cálculo de esforços de laje ou geração automática de malhas FEM nesta etapa.",
        "No slab internal force solver or automatic FEM meshing in this milestone.",
        "Aucun calcul d’efforts de dalle ni génération automatique de maillage MEF à cette étape.",
      ),
    ],
    docs: [docRef("docs/v042/V042_TECHNICAL_REPORT.md", "Relatório técnico", "Technical report", "Rapport technique"),
      docRef("docs/v042/SURFACE_MODELING_USER_GUIDE.md", "Guia de modelagem", "Modeling guide", "Guide de modélisation"),
      docRef("docs/v042/V042_FINAL_HANDOFF_TO_V043.md", "Handoff para V0.4.3", "Handoff to V0.4.3", "Transfert vers V0.4.3")],
  },
  {
    id: "v0.4.3",
    version: "V0.4.3",
    name: "Load Transfer Engine",
    phase: "validation-readiness",
    status: "implemented",
    description: t(
      "Motor determinístico, auditável e independente de solver para transferência de cargas de superfícies planares (uniformes, regionais, lineares variáveis, em linha, pontuais e peso próprio) para barras de apoio e descritores FEM com verificação vetorial de conservação de forças e momentos.",
      "Deterministic, auditable, solver-independent engine transferring planar surface loads (uniform, regional, linearly varying, line, point, and self-weight) to supporting members and mesh-independent FEM descriptors with vector force and moment conservation checks.",
      "Moteur déterministe, auditable et indépendant du solveur transférant les charges de surfaces planes (uniformes, régionales, linéairement variables, linéaires, ponctuelles et poids propre) vers les barres porteuses et descripteurs MEF avec vérification vectorielle de conservation.",
    ),
    deliverables: [
      t(
        "LTR-01–LTR-13: esquema canônico aditivo (schema v1), áreas tributárias 1D/2D 45°, projeção linear conservadora de momento em barras, descritores FEM independentes de malha, proveniência estável, prevenção de dupla contagem e validação Python 50 dígitos (erro relativo ≤ 3,6×10⁻¹⁶).",
        "LTR-01–LTR-13: additive canonical schema (v1), 1D and 2D 45° tributary partitions, moment-preserving member load projection, mesh-independent FEM descriptors, stable provenance, double-counting guards, and 50-digit Python validation (rel. error ≤ 3.6×10⁻¹⁶).",
        "LTR-01–LTR-13 : schéma canonique additif (v1), partitions tributaires 1D et 2D 45°, projection linéaire conservant le moment, descripteurs MEF sans maillage, provenance stable, garde anti-double comptage et validation Python 50 chiffres (erreur rel. ≤ 3,6×10⁻¹⁶).",
      ),
      t(
        "LTR-14–LTR-15: 8 novas regras na Validation Engine (LTR-001–LTR-008, total 75 regras), Readiness Gate com loadTransferReady (meshReady/solverReady permanecem falsos), painel Transferência em PT-BR/EN/FR, 8 camadas 3D independentes e inspetores de superfície e barras derivadas (somente leitura).",
        "LTR-14–LTR-15: 8 new Validation Engine rules (LTR-001–LTR-008, 75 total), Readiness Gate with loadTransferReady (meshReady/solverReady remain false), Load Transfer workspace in PT-BR/EN/FR, 8 independent 3D layers, and Surface + read-only Member derived inspectors.",
        "LTR-14–LTR-15 : 8 nouvelles règles de validation (LTR-001–LTR-008, 75 au total), Readiness Gate avec loadTransferReady (meshReady/solverReady restent faux), panneau Transfert en PT-BR/EN/FR, 8 couches 3D indépendantes et inspecteurs surface/barres dérivées.",
      ),
    ],
    dependencies: ["v0.4.2"],
    limitations: [
      t(
        "Distribuição tributária bidirecional 45° é aproximação geométrica restrita a painéis retangulares com 4 bordas apoiadas; lajes irregulares, variações não lineares e cargas internas livres permanecem em descritores FEM para a V0.4.4+; meshReady e solverReady permanecem falsos.",
        "Two-way 45° tributary distribution is a geometric approximation restricted to 4-edge-supported rectangular panels; irregular slabs, nonlinear variations, and floating interior loads route to FEM descriptors for V0.4.4+; meshReady and solverReady remain false.",
        "La distribution tributaire 45° est une approximation géométrique limitée aux panneaux rectangulaires appuyés sur 4 bords ; les dalles irrégulières, variations non linéaires et charges intérieures libres utilisent des descripteurs MEF pour la V0.4.4+ ; meshReady et solverReady restent faux.",
      ),
    ],
    docs: [
      docRef("docs/v043/LOAD_TRANSFER_ENGINE.md", "Arquitetura Load Transfer", "Load Transfer Architecture", "Architecture Load Transfer"),
      docRef("docs/v043/V043_NUMERICAL_VALIDATION.md", "Validação Numérica V0.4.3", "V0.4.3 Numerical Validation", "Validation numérique V0.4.3"),
      docRef("docs/v043/V043_BENCHMARKS.md", "Benchmarks V0.4.3", "V0.4.3 Benchmarks", "Benchmarks V0.4.3"),
      docRef("docs/v043/V043_TECHNICAL_REPORT.md", "Relatório Técnico V0.4.3", "V0.4.3 Technical Report", "Rapport technique V0.4.3"),
      docRef("docs/v043/V043_FINAL_HANDOFF_TO_V044.md", "Handoff para V0.4.4", "Handoff to V0.4.4", "Transfert vers V0.4.4"),
    ],
  },
  {
    id: "v0.4.4",
    version: "V0.4.4",
    name: "Discretization & Mesh Engine",
    phase: "validation-readiness",
    status: "planned",
    description: t(
      "Discretização de barras e malhas quadrilaterais, triangulares e poligonais com restrições de aberturas, nós compartilhados, métricas de qualidade, mapeamento de GDL/vínculos/cargas e regeneração incremental.",
      "Member discretization and quadrilateral, triangular, and polygonal meshes with opening constraints, shared nodes, quality metrics, DOF/BC/load mapping, and incremental regeneration.",
      "Discrétisation des barres et maillages quadrilatéraux, triangulaires et polygonaux avec contraintes d’ouvertures, nœuds partagés, métriques de qualité, mappage DDL/appuis/charges et régénération incrémentale.",
    ),
    deliverables: [
      t(
        "Esquema de malha, refinamento global/local, validação de qualidade de elementos, invalidação automática e visualização do modelo discretizado.",
        "Mesh schema, global/local refinement, element quality validation, automatic invalidation, and FEM discretization visualization.",
        "Schéma de maillage, raffinement global/local, validation de qualité, invalidation automatique et visualisation du modèle discrétisé.",
      ),
      t(
        "Mapeamento consistente de graus de liberdade, condições de contorno e cargas, com benchmarks de discretização.",
        "Consistent mapping of degrees of freedom, boundary conditions, and loads, with discretization benchmarks.",
        "Mappage cohérent des degrés de liberté, conditions aux limites et charges, avec benchmarks de discrétisation.",
      ),
    ],
    dependencies: ["v0.4.3"],
    limitations: [
      t(
        "Malha gerada prepara a entrada do solver sem executar ainda resolução de rigidez.",
        "Generated meshes prepare solver input without yet executing stiffness resolution.",
        "Les maillages générés préparent l’entrée du solveur sans exécuter la résolution de rigidité.",
      ),
    ],
    docs: [docRef("docs/v040/V04_SUBROADMAP.md", "Sub-roadmap V0.4", "V0.4 Sub-roadmap", "Sous-feuille de route V0.4")],
  },
  {
    id: "v0.4.5",
    version: "V0.4.5",
    name: "Solver Interface & Readiness",
    phase: "validation-readiness",
    status: "planned",
    description: t(
      "Contratos AnalysisRequest/AnalysisResult, compilador do modelo de análise, registro global de GDL, compilador de restrições e cargas, avaliação de backends, Worker de análise e handoff final para a V0.5.",
      "AnalysisRequest/AnalysisResult contracts, analysis model compiler, global DOF registry, constraint and load compilers, backend evaluation, analysis worker, and final V0.5 handoff.",
      "Contrats AnalysisRequest/AnalysisResult, compilateur de modèle d’analyse, registre global DDL, compilateurs de contraintes et charges, évaluation des backends, Worker d’analyse et transfert V0.5.",
    ),
    deliverables: [
      t(
        "Compilador determinístico de modelo, registro global de GDL, registro de formulações de elementos, fingerprinting e interface de adaptador de solver.",
        "Deterministic model compiler, global DOF registry, element formulation registry, model fingerprinting, and solver adapter interface.",
        "Compilateur déterministe, registre global DDL, registre de formulations d’éléments, empreinte de modèle et interface d’adaptateur de solveur.",
      ),
      t(
        "Infraestrutura de Worker de análise, avaliação comparativa de backends de solver, benchmarks de compilação e readiness formal.",
        "Analysis worker infrastructure, comparative solver backend evaluation, compiler benchmarks, and formal analysis readiness.",
        "Infrastructure Worker d’analyse, évaluation comparative des backends, benchmarks de compilation et préparation formelle.",
      ),
    ],
    dependencies: ["v0.4.4"],
    limitations: [
      t(
        "Define e valida o contrato completo de compilação; a resolução numérica inicia na V0.5.0.",
        "Defines and validates the complete compilation contract; numerical solving begins in V0.5.0.",
        "Définit et valide le contrat complet de compilation ; la résolution numérique commence en V0.5.0.",
      ),
    ],
    docs: [
      docRef("docs/v040/V04_SUBROADMAP.md", "Sub-roadmap V0.4", "V0.4 Sub-roadmap", "Sous-feuille de route V0.4"),
      docRef("docs/AKS_SOLVER_ARCHITECTURE.md", "Arquitetura do Solver", "Solver Architecture", "Architecture du solveur"),
    ],
  },
  // =========================================================================
  // Phase 4: Structural Analysis (V0.5.0 – V0.7.0)
  // =========================================================================
  {
    id: "v0.5.0",
    version: "V0.5.0",
    name: "Linear Static Solver: 3D Frame",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Integração do solver elástico linear estático para estruturas reticuladas 3D consumindo o modelo compilado da V0.4.5, com verificação de condicionamento e equilíbrio.",
      "Linear static solver integration for 3D frames and trusses consuming the V0.4.5 compiled model with conditioning and equilibrium checks.",
      "Intégration du solveur statique linéaire pour portiques et treillis 3D consommant le modèle compilé V0.4.5 avec contrôles d’équilibre.",
    ),
    deliverables: [
      t(
        "Montagem de rigidez de barras 3D, resolução linear estática determinística e relatório explícito de condicionamento e equilíbrio global.",
        "3D frame element stiffness assembly, deterministic linear static solving, and explicit conditioning and global equilibrium reports.",
        "Assemblage de rigidité 3D, résolution statique linéaire déterministe et rapports explicites de conditionnement et d’équilibre global.",
      ),
    ],
    dependencies: ["v0.4.5"],
    limitations: [
      t(
        "Restrito a elasticidade linear de pequenos deslocamentos em barras 3D.",
        "Restricted to small-displacement linear elasticity of 3D frame elements.",
        "Limité à l’élasticité linéaire en petits déplacements sur éléments barres 3D.",
      ),
    ],
    docs: [docRef("docs/AKS_SOLVER_ARCHITECTURE.md", "Arquitetura do Solver", "Solver Architecture", "Architecture du solveur")],
  },
  {
    id: "v0.5.1",
    version: "V0.5.1",
    name: "Solver Benchmarking & Numerical Stability",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Homologação numérica do solver 3D contra soluções analíticas fechadas e solvers de referência, diagnóstico de singularidades e estabilidade numérica.",
      "Numerical verification of the 3D solver against closed-form analytical solutions and reference solvers, singularity diagnostics, and stability analysis.",
      "Homologation numérique du solveur 3D face aux solutions analytiques fermées et solveurs de référence, diagnostics de singularité et stabilité.",
    ),
    deliverables: [
      t(
        "Suíte de benchmarks clássicos de pórticos e treliças 3D com oráculos independentes e critérios explícitos de erro relativo e condicionamento.",
        "Classical 3D frame and truss benchmark suite with independent oracles and explicit relative-error and conditioning criteria.",
        "Suite de benchmarks classiques 3D avec oracles indépendants et critères explicites d’erreur relative et de conditionnement.",
      ),
    ],
    dependencies: ["v0.5.0"],
    limitations: [
      t(
        "Cobertura restrita a formulações lineares estáticas implementadas na série V0.5.",
        "Coverage restricted to linear static formulations implemented in the V0.5 series.",
        "Couverture limitée aux formulations statiques linéaires implémentées dans la série V0.5.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.5.2",
    version: "V0.5.2",
    name: "Multiple Load Cases & Combinations",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Execução multi-caso com reaproveitamento de fatoração da matriz de rigidez e avaliação auditável de combinações lineares de carga.",
      "Multi-load-case execution reusing stiffness factorization and auditable evaluation of linear load combinations.",
      "Exécution multi-cas réutilisant la factorisation de rigidité et évaluation auditable des combinaisons linéaires de charges.",
    ),
    deliverables: [
      t(
        "Resolução simultânea de casos independentes, combinação linear de vetores de resposta e verificação de equilíbrio por caso e combinação.",
        "Simultaneous solving of independent cases, linear superposition of responses, and per-case/combination equilibrium checks.",
        "Résolution simultanée de cas indépendants, superposition linéaire des réponses et contrôle d’équilibre par cas et combinaison.",
      ),
    ],
    dependencies: ["v0.5.1"],
    limitations: [
      t(
        "Válido apenas sob hipótese de superposição linear elástica.",
        "Valid only under linear elastic superposition assumptions.",
        "Valable uniquement sous l’hypothèse de superposition linéaire élastique.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.5.3",
    version: "V0.5.3",
    name: "Solver Performance & Sparse Matrices",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Estruturas esparsas, reordenação de graus de liberdade, solução em Worker sem bloqueio e otimização de memória para modelos extensos.",
      "Sparse matrix assembly, DOF reordering, non-blocking Worker execution, and memory optimization for large models.",
      "Assemblage creux, réordonnancement des DDL, résolution en Worker sans blocage et optimisation mémoire pour grands modèles.",
    ),
    deliverables: [
      t(
        "Solver linear esparso com benchmarks reproduzíveis de tempo e consumo de memória em escalas crescentes de GDL.",
        "Sparse linear solver with reproducible timing and memory benchmarks across growing DOF scales.",
        "Solveur linéaire creux avec benchmarks reproductibles de temps et mémoire sur des tailles croissantes de DDL.",
      ),
    ],
    dependencies: ["v0.5.2"],
    limitations: [
      t(
        "Desempenho limitado à capacidade de memória do ambiente local/navegador.",
        "Performance bounded by local browser/worker memory constraints.",
        "Performances limitées par la mémoire disponible dans l’environnement local/navigateur.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.5.4",
    version: "V0.5.4",
    name: "Experimental Plate Solver",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Formulação experimental de elementos de placa para lajes discretizadas na V0.4.4, com estudos de convergência e limites de teoria explícitos.",
      "Experimental plate element solver for slabs discretized in V0.4.4 with convergence studies and explicit plate-theory bounds.",
      "Solveur expérimental d’éléments de plaque pour les dalles discrétisées en V0.4.4 avec études de convergence et limites explicites.",
    ),
    deliverables: [
      t(
        "Elementos finitos de placa calibrados em benchmarks clássicos de lajes apoiadas e engastadas com aviso explícito de estágio experimental.",
        "Plate finite elements calibrated against classical simply supported and clamped slab benchmarks with explicit experimental labeling.",
        "Éléments finis de plaque calibrés sur des benchmarks classiques de dalles avec marquage expérimental explicite.",
      ),
    ],
    dependencies: ["v0.5.3"],
    limitations: [
      t(
        "Estágio experimental: requer estudos de convergência de malha e não substitui verificação independente.",
        "Experimental stage: requires mesh convergence checks and does not replace independent verification.",
        "Stade expérimental : exige des études de convergence de maillage et ne remplace pas une vérification indépendante.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.5.5",
    version: "V0.5.5",
    name: "Experimental Coupled Frame & Plate Solver",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Acoplamento experimental entre pórticos 3D e placas compartilhando nós e graus de liberdade compatíveis com verificação de equilíbrio global.",
      "Experimental coupling of 3D frames and plate elements sharing compatible nodes and DOFs with global equilibrium verification.",
      "Couplage expérimental entre portiques 3D et éléments de plaque partageant nœuds et DDL compatibles avec contrôle d’équilibre global.",
    ),
    deliverables: [
      t(
        "Montagem acoplada barra–placa, compatibilidade de rigidez nodal/excentricidades declaradas e casos de verificação pórtico–laje.",
        "Coupled frame–plate assembly, nodal stiffness/declared-offset compatibility, and frame–slab verification cases.",
        "Assemblage couplé barre–plaque, compatibilité des raideurs nodales et cas de vérification portique–dalle.",
      ),
    ],
    dependencies: ["v0.5.4"],
    limitations: [
      t(
        "Sujeito às hipóteses lineares elásticas e à qualidade da malha acoplada.",
        "Subject to linear elastic assumptions and coupled mesh quality.",
        "Soumis aux hypothèses élastiques linéaires et à la qualité du maillage couplé.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.6.0",
    version: "V0.6.0",
    name: "Structural Results Core",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Núcleo imutável de armazenamento, indexação e consulta de resultados estruturais vinculados à revisão do modelo e ao caso/combinação.",
      "Immutable core for storing, indexing, and querying structural results linked to model revision and load case/combination.",
      "Noyau immuable de stockage, indexation et requête des résultats structurels liés à la révision du modèle et au cas/combinaison.",
    ),
    deliverables: [
      t(
        "Estruturas canônicas de deslocamentos, reações, esforços internos em barras e esforços em superfícies com validação de revisão.",
        "Canonical structures for displacements, reactions, member internal forces, and surface forces with revision validation.",
        "Structures canoniques de déplacements, réactions, efforts internes sur barres et surfaces avec validation de révision.",
      ),
    ],
    dependencies: ["v0.5.0"],
    limitations: [
      t(
        "Resultados são invalidados automaticamente quando o modelo é alterado após a análise.",
        "Results are automatically invalidated whenever the model changes after analysis.",
        "Les résultats sont automatiquement invalidés dès que le modèle est modifié après analyse.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.6.1",
    version: "V0.6.1",
    name: "Axial, Shear & Moment Diagrams",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Diagramas interativos de esforço normal (N), cortantes (Vy, Vz), momentos fletores (My, Mz) e torção (T) com sondagem precisa ao longo das barras.",
      "Interactive axial (N), shear (Vy, Vz), bending moment (My, Mz), and torsion (T) diagrams with exact probing along members.",
      "Diagrammes interactifs d’effort normal (N), tranchants (Vy, Vz), moments fléchissants (My, Mz) et torsion (T) avec sondage le long des barres.",
    ),
    deliverables: [
      t(
        "Renderização em viewport dos diagramas, convenção de sinais explícita, valores extremos e inspeção por estação.",
        "Viewport diagram rendering, explicit sign convention, extrema markers, and station-by-station probing.",
        "Rendu des diagrammes dans la vue, convention de signes explicite, valeurs extrêmes et inspection par station.",
      ),
    ],
    dependencies: ["v0.6.0"],
    limitations: [
      t(
        "Exibe apenas respostas das análises lineares executadas e válidas para a revisão atual.",
        "Displays only responses from linear analyses valid for the current model revision.",
        "Affiche uniquement les réponses des analyses linéaires valides pour la révision courante.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.6.2",
    version: "V0.6.2",
    name: "Deformed Shape & Displacements",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Deformada escalada interativa, deslocamentos nodais, rotações e reações de apoio com controle de fator de amplificação.",
      "Interactive scaled deformed shape, nodal displacements, rotations, and support reactions with amplification control.",
      "Déformée amplifiée interactive, déplacements nodaux, rotations et réactions d’appui avec contrôle d’échelle.",
    ),
    deliverables: [
      t(
        "Visualização da configuração deformada sobreposta à indeformada, vetores de reação e tabelas de deslocamento máximo.",
        "Deformed configuration overlaid on undeformed geometry, reaction vectors, and maximum displacement tables.",
        "Visualisation de la déformée superposée à la géométrie initiale, vecteurs de réaction et tableaux de déplacements maximaux.",
      ),
    ],
    dependencies: ["v0.6.0"],
    limitations: [
      t(
        "Fator de escala visual nunca altera coordenadas reais do modelo estrutural.",
        "Visual amplification factor never mutates actual structural coordinates.",
        "Le facteur d’amplification visuelle ne modifie jamais les coordonnées réelles du modèle.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.6.3",
    version: "V0.6.3",
    name: "Surface Results & Contour Maps",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Mapas de contorno e isofaixas de deslocamentos, momentos fletores de placa, cortantes e forças de membrana em elementos 2D.",
      "Contour maps and color bands for displacements, plate bending moments, shears, and membrane forces on 2D elements.",
      "Cartes de contours et iso-valeurs pour déplacements, moments de plaque, efforts tranchants et membranaires sur éléments 2D.",
    ),
    deliverables: [
      t(
        "Escalas de cor acessíveis, leitura pontual sobre nós/elementos de malha e cortes de integração sobre faixas de lajes.",
        "Accessible color ramps, point probing on mesh nodes/elements, and integration strip cuts over slabs.",
        "Palettes accessibles, sondage sur nœuds/éléments de maillage et coupes d’intégration sur bandes de dalles.",
      ),
    ],
    dependencies: ["v0.5.4", "v0.6.0"],
    limitations: [
      t(
        "Suavização nodal é opcional e explicitamente distinguida de valores brutos de integração.",
        "Nodal smoothing is optional and explicitly distinguished from raw Gauss-point values.",
        "Le lissage nodal est optionnel et explicitement distingué des valeurs brutes aux points de Gauss.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.6.4",
    version: "V0.6.4",
    name: "Load Combination Envelopes",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Cálculo e inspeção de envoltórias máximas e mínimas entre combinações de carga com rastreio da combinação governante.",
      "Computation and inspection of maximum and minimum envelopes across load combinations with governing-combination traceability.",
      "Calcul et inspection des enveloppes maximales et minimales entre combinaisons de charges avec traçabilité du cas déterminant.",
    ),
    deliverables: [
      t(
        "Envoltórias de deslocamentos, reações, esforços em barras e superfícies com identificação do caso determinante por ponto.",
        "Envelopes for displacements, reactions, member forces, and surfaces identifying the governing case at every point.",
        "Enveloppes de déplacements, réactions, efforts sur barres et surfaces identifiant la combinaison déterminante.",
      ),
    ],
    dependencies: ["v0.5.2", "v0.6.1", "v0.6.2"],
    limitations: [
      t(
        "Envoltórias combinam extremos independentes e não representam um único estado simultâneo de equilíbrio.",
        "Envelopes aggregate independent extrema and do not represent a single simultaneous equilibrium state.",
        "Les enveloppes agrègent des extrêmes indépendants et ne représentent pas un état d’équilibre simultané unique.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.6.5",
    version: "V0.6.5",
    name: "Structural Analysis Reports",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Geração de relatórios técnicos auditáveis contendo resumo do modelo, validações, equilíbrio global, reações, deslocamentos e esforços.",
      "Generation of auditable technical analysis reports containing model summaries, validations, global equilibrium, reactions, displacements, and forces.",
      "Génération de rapports techniques auditables contenant résumé du modèle, validations, équilibre global, réactions, déplacements et efforts.",
    ),
    deliverables: [
      t(
        "Exportação local estruturada com fingerprint do modelo, hipóteses declaradas, tabelas de resultados e registro explícito de limitações.",
        "Structured local export with model fingerprint, declared assumptions, result tables, and explicit limitations register.",
        "Export local structuré avec empreinte du modèle, hypothèses déclarées, tableaux de résultats et registre explicite des limites.",
      ),
    ],
    dependencies: ["v0.6.4"],
    limitations: [
      t(
        "Relatórios documentam resultados de análise e não constituem memorial de dimensionamento normativo.",
        "Reports document analysis outputs and do not constitute code-compliance design calculations.",
        "Les rapports documentent les résultats d’analyse et ne constituent pas une note de calcul réglementaire.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.7.0",
    version: "V0.7.0",
    name: "Advanced Surface & FEM Engine",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Consolidação do motor FEM de superfícies para placas, paredes estruturais, acoplamentos gerais e estudos automatizados de convergência de malha.",
      "Consolidation of the surface FEM engine for plates, shear walls, general couplings, and structured mesh convergence studies.",
      "Consolidation du moteur MEF de surfaces pour plaques, voiles porteurs, couplages généraux et études structurées de convergence.",
    ),
    deliverables: [
      t(
        "Formulações estabilizadas de placa/membrana, tratamento de paredes estruturais e métricas de convergência de malha.",
        "Stabilized plate/membrane formulations, shear-wall support, and mesh convergence metrics.",
        "Formulations stabilisées plaque/membrane, prise en charge des voiles porteurs et métriques de convergence.",
      ),
    ],
    dependencies: ["v0.5.5", "v0.6.3"],
    limitations: [
      t(
        "Precisão depende do refinamento adequado da malha e das hipóteses constitutivas declaradas.",
        "Accuracy depends on adequate mesh refinement and declared constitutive assumptions.",
        "La précision dépend du raffinement adéquat du maillage et des hypothèses constitutives déclarées.",
      ),
    ],
    docs: [],
  },
  // =========================================================================
  // Phase 5: Multidisciplinary Coordination (V0.7.1 – V0.7.4)
  // =========================================================================
  {
    id: "v0.7.1",
    version: "V0.7.1",
    name: "MEP Federation",
    phase: "multidisciplinary-coordination",
    status: "planned",
    description: t(
      "Federação multidisciplinar de modelos IFC de estrutura e instalações (MEP) com detecção geométrica precisa de interferências e gestão de revisões.",
      "Multidisciplinary federation of structural and MEP IFC models with precise geometric clash detection and revision management.",
      "Fédération multidisciplinaire des modèles IFC structure et MEP avec détection géométrique précise des conflits et gestion des révisions.",
    ),
    deliverables: [
      t(
        "Federação IFC multidisciplinar com coordenadas compartilhadas e validação de alinhamento entre disciplinas.",
        "Multidisciplinary IFC federation with shared coordinates and cross-discipline alignment validation.",
        "Fédération IFC multidisciplinaire avec coordonnées partagées et validation de l’alignement entre disciplines.",
      ),
      t(
        "Hard Clash, Soft Clash e Clearance Analysis reutilizando o núcleo geométrico BVH/distâncias preservado no AKS.",
        "Hard Clash, Soft Clash, and Clearance Analysis reusing the BVH/distance geometry kernel preserved in AKS.",
        "Hard Clash, Soft Clash et analyse de dégagement réutilisant le noyau géométrique BVH/distances préservé dans AKS.",
      ),
      t(
        "Reconhecimento de aberturas existentes (IfcOpeningElement / IfcRelVoidsElement), revisões e agrupamento de interferências.",
        "Recognition of existing openings (IfcOpeningElement / IfcRelVoidsElement), clash revisions, and interference grouping.",
        "Reconnaissance des réservations existantes (IfcOpeningElement / IfcRelVoidsElement), révisions et regroupement des conflits.",
      ),
    ],
    dependencies: ["v0.3.5", "v0.4.0"],
    limitations: [
      t(
        "Coordenação geométrica identifica interferências sem modificar automaticamente elementos estruturais ou MEP.",
        "Geometric coordination detects clashes without automatically modifying structural or MEP elements.",
        "La coordination géométrique identifie les conflits sans modifier automatiquement les éléments structurels ou MEP.",
      ),
    ],
    docs: [docRef("docs/CLASH_DETECTION_ENGINE.md", "Motor de Colisões", "Clash Detection Engine", "Moteur de détection de conflits")],
  },
  {
    id: "v0.7.2",
    version: "V0.7.2",
    name: "Structural Openings",
    phase: "multidisciplinary-coordination",
    status: "planned",
    description: t(
      "Motor paramétrico de proposição e gestão de aberturas estruturais não destrutivas em vigas, lajes e paredes com rastreabilidade semântica.",
      "Parametric engine for proposing and managing non-destructive structural openings in beams, slabs, and walls with semantic traceability.",
      "Moteur paramétrique de proposition et gestion de réservations structurelles non destructives dans poutres, dalles et voiles avec traçabilité sémantique.",
    ),
    deliverables: [
      t(
        "Propostas paramétricas de aberturas circulares e retangulares para passagens em vigas, lajes e paredes.",
        "Parametric proposals for circular and rectangular openings passing through beams, slabs, and walls.",
        "Propositions paramétriques de réservations circulaires et rectangulaires dans poutres, dalles et voiles.",
      ),
      t(
        "Luvas, shafts, agrupamento de passagens próximas, operações booleanas não destrutivas e histórico transacional.",
        "Sleeves, shafts, grouping of nearby penetrations, non-destructive booleans, and transactional history.",
        "Fourreaux, gaines, regroupement des passages proches, booléens non destructifs et historique transactionnel.",
      ),
    ],
    dependencies: ["v0.7.1"],
    limitations: [
      t(
        "Propor uma abertura não equivale à sua aprovação estrutural; a verificação mecânica ocorre na V0.7.3.",
        "Proposing an opening does not constitute structural approval; mechanical verification belongs to V0.7.3.",
        "Proposer une réservation ne vaut pas approbation structurelle ; la vérification mécanique relève de la V0.7.3.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.7.3",
    version: "V0.7.3",
    name: "Opening Analysis & Verification",
    phase: "multidisciplinary-coordination",
    status: "planned",
    description: t(
      "Avaliação estrutural de aberturas em elementos reticulados e de superfície, comparando o comportamento antes e depois da passagem com aprovação técnica.",
      "Structural assessment of openings in frame and surface elements, comparing pre- and post-opening behavior with formal engineering sign-off.",
      "Évaluation structurelle des réservations dans les barres et surfaces, comparant le comportement avant/après avec validation technique.",
    ),
    deliverables: [
      t(
        "Propriedades locais de seções reduzidas, análise localizada por FEM, comparação antes/depois e fluxo de aprovação por responsável técnico.",
        "Local reduced cross-section properties, localized FEM analysis, quantitative before/after comparison, and licensed-engineer sign-off workflow.",
        "Propriétés locales des sections réduites, analyse MEF localisée, comparaison avant/après et flux d’approbation par l’ingénieur responsable.",
      ),
    ],
    dependencies: ["v0.7.0", "v0.7.2"],
    limitations: [
      t(
        "Aprovação definitiva depende sempre da responsabilidade técnica do engenheiro habilitado e das normas vigentes.",
        "Final approval always remains under the legal responsibility of a licensed structural engineer.",
        "L’approbation définitive relève toujours de la responsabilité technique d’un ingénieur habilité.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.7.4",
    version: "V0.7.4",
    name: "Intelligent MEP Resolution",
    phase: "multidisciplinary-coordination",
    status: "planned",
    description: t(
      "Exploração assistida e multiobjetivo de alternativas entre aberturas estruturais, desvios de instalações e reforços com comparação transparente.",
      "Assisted multi-objective exploration of alternatives across structural openings, MEP rerouting, and strengthening with transparent comparison.",
      "Exploration assistée multi-objectif d’alternatives entre réservations structurelles, déviations MEP et renforts avec comparaison transparente.",
    ),
    deliverables: [
      t(
        "Otimização multiobjetivo para propostas alternativas de aberturas, desvios MEP, indicação de reforços e matriz comparativa.",
        "Multi-objective optimization for alternative opening placements, MEP rerouting, strengthening indicators, and side-by-side comparison.",
        "Optimisation multi-objectif pour alternatives de réservations, déviations MEP, indicateurs de renfort et matrice comparative.",
      ),
    ],
    dependencies: ["v0.7.3"],
    limitations: [
      t(
        "Sugestões são recomendações auditáveis sujeitas à verificação física/estrutural da V0.7.3 e decisão humana.",
        "Suggestions are auditable recommendations subject to V0.7.3 verification and human decision.",
        "Les suggestions sont des recommandations auditables soumises à la vérification V0.7.3 et à la décision humaine.",
      ),
    ],
    docs: [],
  },
  // =========================================================================
  // Phase 6: Advanced Surfaces, Interoperability & Release (V0.7.5 – Long-Term)
  // =========================================================================
  {
    id: "v0.7.5",
    version: "V0.7.5",
    name: "Ribbed & Orthotropic Slabs",
    phase: "interoperability-release",
    status: "planned",
    description: t(
      "Modelagem analítica e constitutiva de lajes nervuradas e rigidez ortotrópica integrada à Validation Engine e ao motor FEM.",
      "Analytical and constitutive modeling of ribbed slabs and orthotropic stiffness integrated with the Validation Engine and FEM core.",
      "Modélisation analytique et constitutive des dalles nervurées et raideurs orthotropes intégrées au moteur de validation et MEF.",
    ),
    deliverables: [
      t(
        "Definição paramétrica de nervuras/capas, tensores ortotrópicos de flexão e validação constitutiva dedicada.",
        "Parametric rib/topping definition, orthotropic bending tensors, and dedicated constitutive validation.",
        "Définition paramétrique nervures/table, tenseurs orthotropes de flexion et validation constitutive dédiée.",
      ),
    ],
    dependencies: ["v0.7.0"],
    limitations: [
      t(
        "Validade sujeita às hipóteses de homogeneização ou discretização explícita de nervuras.",
        "Validity depends on homogenization assumptions or explicit rib discretization.",
        "Validité soumise aux hypothèses d’homogénéisation ou de discrétisation explicite des nervures.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.7.6",
    version: "V0.7.6",
    name: "Flat Slabs & Variable Thickness",
    phase: "interoperability-release",
    status: "planned",
    description: t(
      "Lajes lisas, ábacos, capitéis e regiões de espessura variável com preparação analítica para verificações de punção.",
      "Flat slabs, drop panels, column capitals, and variable-thickness regions with analytical preparation for punching shear checks.",
      "Planchers-dalles, abaques, chapiteaux et zones d’épaisseur variable avec préparation analytique au poinçonnement.",
    ),
    deliverables: [
      t(
        "Regiões de espessura variável em superfícies, acoplamento pilar–laje e extração de esforços de contorno crítico.",
        "Variable-thickness surface regions, column–slab coupling, and critical-perimeter force extraction.",
        "Zones d’épaisseur variable sur surfaces, couplage poteau–dalle et extraction des efforts au périmètre critique.",
      ),
    ],
    dependencies: ["v0.7.5"],
    limitations: [
      t(
        "Verificação normativa de armadura de punção pertence ao motor de dimensionamento de longo prazo.",
        "Code-based punching reinforcement design belongs to the long-term Structural Design Engine.",
        "Le calcul réglementaire d’armatures de poinçonnement relève du moteur de dimensionnement à long terme.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.7.7",
    version: "V0.7.7",
    name: "Foundation Surfaces & Elastic Supports",
    phase: "interoperability-release",
    status: "planned",
    description: t(
      "Superfícies de fundação (radier e sapatas associadas) e apoios elásticos distribuídos sobre solo com parâmetros de rigidez explícitos.",
      "Foundation surfaces (mat/raft slabs) and distributed elastic soil supports with explicit subgrade stiffness parameters.",
      "Surfaces de fondation (radiers) et appuis élastiques répartis sur sol avec paramètres de raideur explicites.",
    ),
    deliverables: [
      t(
        "Molas distribuídas de superfície (Winkler), verificação de tensões de contato e alertas de descolamento.",
        "Distributed surface springs (Winkler), contact pressure reporting, and uplift warning diagnostics.",
        "Ressorts surfaciques répartis (Winkler), pressions de contact et diagnostics de soulèvement.",
      ),
    ],
    dependencies: ["v0.7.6"],
    limitations: [
      t(
        "Modelo elástico linear de solo não substitui estudos geotécnicos ou interação solo–estrutura não linear.",
        "Linear elastic subgrade model does not replace geotechnical engineering or nonlinear soil–structure interaction.",
        "Le modèle élastique linéaire de sol ne remplace pas les études géotechniques ni l’interaction non linéaire.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.7.8",
    version: "V0.7.8",
    name: "Curved Shells",
    phase: "interoperability-release",
    status: "planned",
    description: t(
      "Formulação e discretização de cascas curvas com acoplamento membrana–flexão, referenciais locais curvilíneos e verificação de convergência.",
      "Curved shell formulation and discretization with coupled membrane–bending behavior, local frames, and convergence benchmarks.",
      "Formulation et discrétisation de coques courbes avec couplage membrane–flexion, repères locaux et benchmarks de convergence.",
    ),
    deliverables: [
      t(
        "Elementos de casca curva, verificação em problemas clássicos (cilindro, cúpula, paraboloide) e mapas de tensões.",
        "Curved shell elements, verification on classical shell benchmarks (cylinder, dome, paraboloid), and stress maps.",
        "Éléments de coque courbe, vérification sur benchmarks classiques (cylindre, coupole, paraboloïde) et cartes de contraintes.",
      ),
    ],
    dependencies: ["v0.7.7"],
    limitations: [
      t(
        "Análise inicialmente linear elástica; flambagem geométrica de cascas não incluída.",
        "Initially linear elastic; geometric shell buckling is not included.",
        "Analyse initialement élastique linéaire ; le flambement géométrique des coques n’est pas inclus.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.8.0",
    version: "V0.8.0",
    name: "IFC & BCF Interoperability",
    phase: "interoperability-release",
    status: "planned",
    description: t(
      "Intercâmbio completo de modelos analíticos, solicitações e aberturas IFC, BCF Issues, relatórios técnicos e rastreabilidade ponta a ponta.",
      "Comprehensive exchange for analytical models, IFC openings and requests, BCF Issues, coordination/engineering reports, and end-to-end traceability.",
      "Échanges complets des modèles analytiques, demandes et réservations IFC, BCF Issues, rapports techniques et traçabilité de bout en bout.",
    ),
    deliverables: [
      t(
        "Exportação/intercâmbio analítico estruturado, solicitações e aberturas em IFC (IfcOpeningElement / VoidingFeature) e BCF Issues.",
        "Structured analytical exchange, IFC opening requests and voids (IfcOpeningElement / VoidingFeature), and BCF Issues.",
        "Échange analytique structuré, demandes et réservations IFC (IfcOpeningElement / VoidingFeature) et BCF Issues.",
      ),
      t(
        "Relatórios de coordenação e engenharia com rastreabilidade entre modelo, revisões, aprovações e resultados.",
        "Coordination and engineering reports preserving traceability across models, revisions, approvals, and results.",
        "Rapports de coordination et d’ingénierie assurant la traçabilité entre modèles, révisions, approbations et résultats.",
      ),
    ],
    dependencies: ["v0.6.5", "v0.7.4", "v0.7.8"],
    limitations: [
      t(
        "Interoperabilidade entre softwares externos depende dos esquemas e mapeamentos suportados por cada ferramenta destino.",
        "Exchange with external tools depends on the schemas and mappings supported by each receiving application.",
        "L’interopérabilité avec des logiciels tiers dépend des schémas et correspondances pris en charge par chaque outil cible.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.9.0",
    version: "V0.9.0",
    name: "Validation & Benchmarking",
    phase: "interoperability-release",
    status: "planned",
    description: t(
      "Homologação ampliada com soluções analíticas clássicas, bibliografia técnica, casos reproduzíveis e confronto independente contra solvers de referência.",
      "Extended verification against closed-form analytical solutions, technical literature, reproducible suites, and independent reference solvers.",
      "Validation étendue par rapport aux solutions analytiques fermées, à la littérature technique, aux cas reproductibles et à des solveurs indépendants.",
    ),
    deliverables: [
      t(
        "Suíte pública de benchmarks numéricos (barras, pórticos, placas, cascas, aberturas e materiais) com tolerâncias e oráculos independentes.",
        "Public numerical benchmark suite (frames, plates, shells, openings, materials) with tolerances and independent oracles.",
        "Suite publique de benchmarks numériques (portiques, plaques, coques, réservations, matériaux) avec tolérances et oracles indépendants.",
      ),
      t(
        "Relatórios de precisão, estabilidade numérica, desempenho em modelos grandes e homologação em dispositivos físicos.",
        "Accuracy, numerical stability, large-model performance, and physical device verification reports.",
        "Rapports de précision, stabilité numérique, performance sur grands modèles et validation sur appareils physiques.",
      ),
    ],
    dependencies: ["v0.8.0"],
    limitations: [
      t(
        "Cobertura restrita às hipóteses, normas e tipos de elementos explicitamente documentados na matriz de validação.",
        "Coverage is limited to assumptions, codes, and element types explicitly documented in the validation matrix.",
        "Couverture limitée aux hypothèses, normes et types d’éléments explicitement documentés dans la matrice de validation.",
      ),
    ],
    docs: [],
  },
  {
    id: "v1.0.0",
    version: "V1.0.0",
    name: "First Stable Release",
    phase: "interoperability-release",
    status: "planned",
    description: t(
      "Primeira versão estável do AKS, com escopo computacional validado, resultados reproduzíveis, interoperabilidade consolidada e limitações explicitamente documentadas.",
      "First stable AKS release with validated computational scope, reproducible results, consolidated interoperability, and explicitly documented limitations.",
      "Première version stable d’AKS avec périmètre de calcul validé, résultats reproductibles, interopérabilité consolidée et limites documentées.",
    ),
    deliverables: [
      t(
        "Fluxo integrado completo: OpenBIM IFC, autoria estrutural, seções, materiais, cargas, validação, solver, resultados, coordenação MEP e relatórios.",
        "Integrated end-to-end workflow: OpenBIM IFC, structural authoring, sections, materials, loads, validation, solver, results, MEP coordination, and reporting.",
        "Flux intégré complet : OpenBIM IFC, modélisation structurelle, sections, matériaux, charges, validation, solveur, résultats, coordination MEP et rapports.",
      ),
      t(
        "Documentação técnica completa, contrato de formato estável e matriz pública de escopo e limites de responsabilidade.",
        "Complete technical documentation, stable project format contract, and public scope/responsibility matrix.",
        "Documentation technique complète, contrat de format stable et matrice publique de périmètre et responsabilités.",
      ),
    ],
    dependencies: ["v0.9.0"],
    limitations: [
      t(
        "Nenhuma versão substitui o julgamento técnico ou a responsabilidade profissional do engenheiro estrutural.",
        "No software release replaces engineering judgment or the professional responsibility of a licensed structural engineer.",
        "Aucune version ne remplace le jugement technique ni la responsabilité professionnelle de l’ingénieur structure.",
      ),
    ],
    docs: [],
  },
  {
    id: "v1.x-design",
    version: "Long-Term",
    name: "Structural Design Engine",
    phase: "interoperability-release",
    status: "planned",
    description: t(
      "Motor de dimensionamento normativo de longo prazo para concreto armado, estruturas metálicas, armaduras de lajes, punção, verificações de serviço (SLS) e otimização.",
      "Long-term code-based structural design engine for reinforced concrete, steel structures, slab reinforcement, punching shear, serviceability checks (SLS), and optimization.",
      "Moteur de dimensionnement réglementaire à long terme pour béton armé, structures métalliques, ferraillage de dalles, poinçonnement, vérifications ELS et optimisation.",
    ),
    deliverables: [
      t(
        "Dimensionamento normativo auditável para concreto armado e aço estrutural, armaduras de lajes, verificação de punção e estados limites de serviço.",
        "Auditable code-based design for reinforced concrete and structural steel, slab reinforcement, punching shear, and serviceability limit states.",
        "Dimensionnement réglementaire auditable béton armé et acier, ferraillage de dalles, poinçonnement et états limites de service.",
      ),
      t(
        "Otimização estrutural assistida com memória de cálculo passo a passo e referência normativa explícita.",
        "Assisted structural optimization with step-by-step calculation logs and explicit code clause references.",
        "Optimisation structurelle assistée avec notes de calcul détaillées et références normatives explicites.",
      ),
    ],
    dependencies: ["v1.0.0"],
    limitations: [
      t(
        "Etapa futura pós-V1.0.0: nenhuma verificação normativa ou dimensionamento está implementado na V0.4.0.",
        "Post-V1.0.0 horizon: no code design or normative verification is implemented in V0.4.0.",
        "Horizon post-V1.0.0 : aucun dimensionnement ni vérification réglementaire n’est implémenté en V0.4.0.",
      ),
    ],
    docs: [],
  },
];

export function milestonesByPhase() {
  return ROADMAP_PHASES.map((phase) => ({
    phase,
    milestones: ROADMAP_MILESTONES.filter((m) => m.phase === phase.id),
  }));
}
