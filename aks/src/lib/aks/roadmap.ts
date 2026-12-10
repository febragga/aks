export type RoadmapLocale = "pt-BR" | "en" | "fr";

export type LocalizedText = Readonly<Record<RoadmapLocale, string>>;

export type RoadmapPhaseId =
  | "foundation"
  | "structural-authoring"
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
  currentMilestoneId: "v0.3.5",
  currentVersion: "V0.3.5",
  currentName: "Dual View System",
  nextMilestoneId: "v0.4.0",
  nextVersion: "V0.4.0",
  nextName: "Structural Validation Engine",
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
    id: "structural-analysis",
    order: 3,
    name: t("Structural Analysis", "Structural Analysis", "Analyse structurelle"),
    summary: t(
      "Validação pré-cálculo, integração de solver linear 3D, pós-processamento de resultados e análise de elementos de superfície.",
      "Pre-analysis validation, 3D linear solver integration, results post-processing, and surface/FEM discretization.",
      "Validation pré-calcul, intégration du solveur linéaire 3D, post-traitement des résultats et analyse de surfaces/MEF.",
    ),
  },
  {
    id: "multidisciplinary-coordination",
    order: 4,
    name: t("Multidisciplinary Coordination", "Multidisciplinary Coordination", "Coordination multidisciplinaire"),
    summary: t(
      "Federação IFC com instalações MEP, detecção de interferências, aberturas estruturais paramétricas, verificação estrutural e resolução assistida.",
      "Multidisciplinary IFC/MEP federation, clash coordination, parametric structural openings, verification, and assisted resolution.",
      "Fédération IFC/MEP multidisciplinaire, détection de conflits, réservations structurelles paramétriques, vérification et résolution assistée.",
    ),
  },
  {
    id: "interoperability-release",
    order: 5,
    name: t("Interoperability & Release", "Interoperability & Release", "Interopérabilité et version stable"),
    summary: t(
      "Intercâmbio analítico e de coordenação (IFC/BCF), validação ampliada contra benchmarks independentes e consolidação da V1.0.0.",
      "Analytical and coordination exchange (IFC/BCF), extended independent validation/benchmarking, and V1.0.0 release consolidation.",
      "Échanges analytiques et de coordination (IFC/BCF), validation indépendante étendue et consolidation de la V1.0.0.",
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
        "Revisão independente pós-correções aprovada com limitações (FIX-M01 a M04 e M06 a M09 verificados por oráculos independentes; FIX-M05 transferido para a V0.3.5).",
        "Independent post-fix review approved with limitations (FIX-M01 to M04 and M06 to M09 verified via independent oracles; FIX-M05 deferred to V0.3.5).",
        "Revue indépendante post-corrections approuvée avec limites (FIX-M01 à M04 et M06 à M09 vérifiés par oracles indépendants ; FIX-M05 reporté en V0.3.5).",
      ),
    ],
    dependencies: ["v0.3.1", "v0.3.2"],
    limitations: [
      t(
        "Apenas elasticidade linear isotrópica pronta para análise; FIX-M05 (buffers WebGL incrementais) transferido para a V0.3.5 e IFC4.3 segue experimental.",
        "Only linear isotropic elasticity is analysis-ready; FIX-M05 (incremental WebGL buffers) is deferred to V0.3.5 and IFC4.3 remains experimental.",
        "Seule l’élasticité linéaire isotrope est prête pour l’analyse ; FIX-M05 (tampons WebGL incrémentaux) est reporté en V0.3.5 et IFC4.3 reste expérimental.",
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
        "FIX-M05 encerrado (0 reconstruções de geometria em edição de cor), cache LRU por caso de carga (1,40 ms aquecido em 10k barras) e escalonamento de rótulos.",
        "FIX-M05 closed (0 geometry rebuilds on color edit), per-case LRU load cache (1.40 ms warm on 10k members), and label decluttering.",
        "FIX-M05 clôturé (0 reconstruction géométrique sur changement de couleur), cache LRU de charges (1,40 ms à chaud sur 10k barres) et gestion des étiquettes.",
      ),
      t(
        "Revisão independente Phase C aprovada com limitações (FIX-DV01/DV02/DV04/DV05, 184 testes, oráculos Python 50 dígitos, WEBGL_lose_context e Playwright + Axe).",
        "Independent Phase C review approved with limitations (FIX-DV01/DV02/DV04/DV05, 184 tests, 50-digit Python oracles, WEBGL_lose_context, and Playwright + Axe).",
        "Revue indépendante Phase C approuvée avec limites (FIX-DV01/DV02/DV04/DV05, 184 tests, oracles Python 50 chiffres, WEBGL_lose_context et Playwright + Axe).",
      ),
    ],
    dependencies: ["v0.3.3", "v0.3.4"],
    limitations: [
      t(
        "A visualização simultânea não implica equivalência automática entre geometria física e conectividade analítica; solverReady permanece falso.",
        "Simultaneous display does not imply automatic equivalence between physical geometry and analytical connectivity; solverReady remains false.",
        "L’affichage simultané n’implique pas d’équivalence automatique entre géométrie physique et connectivité analytique ; solverReady reste faux.",
      ),
      t(
        "Primeira carga fria de gravidade em 10k barras (66,30 ms p50) e FPS de Split sob ANGLE SwiftShader; validação em GPU dedicada e tablet físico segue pendente.",
        "First cold gravity pass on 10k members (66.30 ms p50) and Split FPS measured under ANGLE SwiftShader; dedicated GPU and physical tablet validation remain pending.",
        "Premier chargement à froid de gravité sur 10k barres (66,30 ms p50) et FPS Split mesurés sous ANGLE SwiftShader ; validation GPU dédiée et tablette physique en attente.",
      ),
    ],
    docs: [
      docRef("docs/DUAL_VIEW_SYSTEM.md", "Dual View System", "Dual View System", "Système double vue"),
      docRef("docs/v035/TECHNICAL_REPORT.md", "Relatório técnico V0.3.5", "V0.3.5 Technical Report", "Rapport technique V0.3.5"),
      docRef("docs/v035/V035_REVIEW.md", "Revisão independente V0.3.5", "V0.3.5 Independent Review", "Revue indépendante V0.3.5"),
      docRef("docs/v035/V035_RELEASE_ASSESSMENT.md", "Avaliação de release V0.3.5", "V0.3.5 Release Assessment", "Évaluation de version V0.3.5"),
    ],
  },
  {
    id: "v0.4.0",
    version: "V0.4.0",
    name: "Structural Validation Engine",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Motor de auditoria pré-cálculo para verificar conectividade, componentes isolados, barras duplicadas, completude de seções/materiais/apoios e riscos cinemáticos.",
      "Pre-analysis audit engine checking connectivity, isolated components, duplicate members, section/material/support completeness, and kinematic mechanisms.",
      "Moteur d’audit pré-calcul vérifiant connectivité, composantes isolées, barres dupliquées, complétude sections/matériaux/appuis et mécanismes cinématiques.",
    ),
    deliverables: [
      t(
        "Regras explícitas de prontidão por tipo de análise (estática linear 3D, axial, flexão, torção, peso próprio, análise térmica).",
        "Explicit readiness rules per analysis type (3D linear static, axial, bending, torsion, self-weight, thermal).",
        "Règles explicites de préparation par type d’analyse (statique linéaire 3D, axial, flexion, torsion, poids propre, thermique).",
      ),
      t(
        "Diagnósticos acionáveis com navegação direta ao elemento afetado e bloqueio transparente antes do solver.",
        "Actionable diagnostics with direct entity navigation and transparent pre-solver gating.",
        "Diagnostics exploitables avec navigation directe vers l’élément affecté et verrouillage transparent avant le solveur.",
      ),
    ],
    dependencies: ["v0.3.4", "v0.3.5"],
    limitations: [
      t(
        "Verificação pré-cálculo detecta inconsistências conhecidas, mas não substitui revisão de engenharia.",
        "Pre-analysis checks detect known modeling issues but do not replace engineering review.",
        "Les contrôles pré-calcul détectent les incohérences connues sans remplacer la revue d’ingénierie.",
      ),
    ],
    docs: [
      docRef("docs/STRUCTURAL_DIAGNOSTICS.md", "Diagnósticos estruturais", "Structural Diagnostics", "Diagnostics structurels"),
      docRef("docs/v040/V040_PRELIMINARY_ARCHITECTURE.md", "Arquitetura preliminar V0.4.0", "V0.4.0 Preliminary Architecture", "Architecture préliminaire V0.4.0"),
    ],
  },
  {
    id: "v0.5.0",
    version: "V0.5.0",
    name: "Structural Solver",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Contrato versionado SolverInput/SolverOutput e integração inicial de análise elástica linear 3D de estruturas reticuladas.",
      "Versioned SolverInput/SolverOutput contract and initial 3D linear-elastic frame/truss analysis integration.",
      "Contrat versionné SolverInput/SolverOutput et intégration initiale de l’analyse élastique linéaire 3D des structures réticulées.",
    ),
    deliverables: [
      t(
        "Avaliação de arquitetura (WASM local, API Python/PyNite ou híbrido) com benchmark reproduzível.",
        "Architecture evaluation (local WASM, Python/PyNite API, or hybrid) with reproducible benchmarks.",
        "Évaluation d’architecture (WASM local, API Python/PyNite ou hybride) avec benchmarks reproductibles.",
      ),
      t(
        "Execução determinística de análise elástica linear 3D para casos e combinações validados, com relatório de condicionamento.",
        "Deterministic 3D linear-elastic execution for validated cases and combinations, with conditioning diagnostics.",
        "Exécution déterministe d’analyse élastique linéaire 3D pour cas et combinaisons validés, avec diagnostics de conditionnement.",
      ),
    ],
    dependencies: ["v0.4.0"],
    limitations: [
      t(
        "Restrito à elasticidade linear de pequenos deslocamentos em barras na primeira integração.",
        "Restricted to small-displacement linear elasticity of frame members in the initial integration.",
        "Limité à l’élasticité linéaire en petits déplacements sur barres lors de la première intégration.",
      ),
    ],
    docs: [docRef("docs/AKS_SOLVER_ARCHITECTURE.md", "Arquitetura do Solver", "Solver Architecture", "Architecture du solveur")],
  },
  {
    id: "v0.6.0",
    version: "V0.6.0",
    name: "Structural Results",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Pós-processamento visual e numérico de reações de apoio, deslocamentos, deformada escalada e diagramas interativos de esforços internos.",
      "Visual and numerical post-processing for support reactions, nodal displacements, scaled deformed shapes, and interactive internal force diagrams.",
      "Post-traitement visuel et numérique des réactions d’appui, déplacements nodaux, déformées et diagrammes d’efforts internes.",
    ),
    deliverables: [
      t(
        "Diagramas de esforço normal (N), cortante (Vy, Vz), momento fletor (My, Mz) e torção (T) com inspeção pontual e envoltórias.",
        "Axial (N), shear (Vy, Vz), bending moment (My, Mz), and torsion (T) diagrams with point probing and envelopes.",
        "Diagrammes d’effort normal (N), tranchant (Vy, Vz), moment fléchissant (My, Mz) et torsion (T) avec sondage et enveloppes.",
      ),
      t(
        "Verificação de equilíbrio global (ΣF = 0, ΣM = 0) exibida junto aos resultados por caso e combinação.",
        "Global equilibrium check (ΣF = 0, ΣM = 0) reported alongside results per load case and combination.",
        "Vérification de l’équilibre global (ΣF = 0, ΣM = 0) affichée avec les résultats par cas et combinaison.",
      ),
    ],
    dependencies: ["v0.5.0"],
    limitations: [
      t(
        "Resultados dependem estritamente das hipóteses elásticas lineares e da validade das entradas do modelo.",
        "Results depend strictly on linear-elastic assumptions and model input validity.",
        "Les résultats dépendent strictement des hypothèses élastiques linéaires et de la validité des entrées.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.7.0",
    version: "V0.7.0",
    name: "Surface & FEM Analysis",
    phase: "structural-analysis",
    status: "planned",
    description: t(
      "Discretização por elementos finitos, modelagem e análise de placas, cascas, paredes estruturais e demais elementos de superfície.",
      "Finite element meshing, modeling, and analysis of plates, shells, shear walls, and general surface elements.",
      "Maillage par éléments finis, modélisation et analyse de plaques, coques, voiles porteurs et éléments de surface.",
    ),
    deliverables: [
      t(
        "Geração e controle de malha de elementos finitos 2D/3D em superfícies com preservação de contornos, apoios e carregamentos.",
        "2D/3D surface finite element meshing with preservation of boundaries, supports, and surface loads.",
        "Maillage éléments finis 2D/3D sur surfaces avec préservation des contours, appuis et charges surfaciques.",
      ),
      t(
        "Mapas de deslocamentos, momentos de placa, forças de membrana e preparação para modelos ortotrópicos.",
        "Displacement maps, plate moments, membrane forces, and groundwork for orthotropic material models.",
        "Cartes de déplacements, moments de plaque, efforts membranaires et préparation aux modèles orthotropes.",
      ),
    ],
    dependencies: ["v0.6.0"],
    limitations: [
      t(
        "Qualidade dos resultados sensível ao refinamento da malha; estudos de convergência são obrigatórios.",
        "Result accuracy depends on mesh refinement; convergence checks are mandatory.",
        "La précision dépend du raffinement du maillage ; des études de convergence sont indispensables.",
      ),
    ],
    docs: [],
  },
  {
    id: "v0.7.1",
    version: "V0.7.1",
    name: "MEP Federation & Clash Coordination",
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
    name: "Structural Openings Engine",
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
        "Luvas, shafts, agrupamento de passagens próximas e operações booleanas não destrutivas sobre a geometria derivada.",
        "Sleeves, shafts, grouping of nearby penetrations, and non-destructive boolean operations on derived geometry.",
        "Fourreaux, gaines, regroupement des passages proches et opérations booléennes non destructives sur la géométrie dérivée.",
      ),
      t(
        "Histórico transacional e associação semântica explícita entre elementos MEP solicitantes, aberturas e elementos estruturais.",
        "Transactional history and explicit semantic linking between requesting MEP elements, openings, and structural hosts.",
        "Historique transactionnel et association sémantique explicite entre éléments MEP demandeurs, réservations et éléments porteurs.",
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
    name: "Opening Analysis & Structural Verification",
    phase: "multidisciplinary-coordination",
    status: "planned",
    description: t(
      "Avaliação estrutural de aberturas em elementos reticulados e de superfície, comparando o comportamento antes e depois da passagem e formalizando aprovação técnica.",
      "Structural assessment of openings in frame and surface elements, comparing pre- and post-opening behavior with formal engineering sign-off.",
      "Évaluation structurelle des réservations dans les barres et surfaces, comparant le comportement avant/après avec validation par l’ingénieur responsable.",
    ),
    deliverables: [
      t(
        "Verificação estrutural e normativa aplicável, propriedades locais de seções reduzidas e verificação de interferência com armaduras e protensão.",
        "Applicable structural/code verification, local reduced cross-section properties, and reinforcement/prestressing interference checks.",
        "Vérification structurelle et réglementaire, propriétés locales des sections réduites et contrôle d’interférence avec armatures et précontrainte.",
      ),
      t(
        "Análise localizada por FEM quando aplicável e comparação quantitativa de resultados antes e depois das aberturas.",
        "Localized FEM analysis where applicable and quantitative before/after comparison of structural results.",
        "Analyse MEF localisée le cas échéant et comparaison quantitative des résultats avant et après réservations.",
      ),
      t(
        "Fluxo explícito de revisão, registro de decisão e aprovação por responsável técnico.",
        "Explicit review workflow, decision audit trail, and sign-off by the responsible structural engineer.",
        "Flux explicite de revue, traçabilité des décisions et approbation par l’ingénieur structure responsable.",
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
        "Otimização multiobjetivo para gerar propostas alternativas de aberturas e sugestões de desvio de instalações.",
        "Multi-objective optimization generating alternative opening placements and MEP rerouting suggestions.",
        "Optimisation multi-objectif générant des propositions alternatives de réservations et des suggestions de déviation MEP.",
      ),
      t(
        "Revisão assistida de soluções estruturais, indicação de necessidade de reforços e matriz comparativa de alternativas.",
        "Assisted review of structural solutions, reinforcement need indicators, and side-by-side alternative comparison.",
        "Revue assistée des solutions structurelles, indication des besoins de renforcement et comparaison d’alternatives.",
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
  {
    id: "v0.8.0",
    version: "V0.8.0",
    name: "Structural Interoperability",
    phase: "interoperability-release",
    status: "planned",
    description: t(
      "Intercâmbio completo de modelos analíticos, solicitações e aberturas IFC, BCF Issues, relatórios técnicos e rastreabilidade ponta a ponta.",
      "Comprehensive exchange for analytical models, IFC openings and requests, BCF Issues, coordination/engineering reports, and end-to-end traceability.",
      "Échanges complets des modèles analytiques, demandes et réservations IFC, BCF Issues, rapports de coordination et traçabilité de bout en bout.",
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
    dependencies: ["v0.6.0", "v0.7.4"],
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
        "Suíte pública de benchmarks numéricos (barras, pórticos, placas, aberturas e materiais) com tolerâncias e oráculos independentes.",
        "Public numerical benchmark suite (frames, plates, openings, materials) with tolerances and independent oracles.",
        "Suite publique de benchmarks numériques (barres, portiques, plaques, réservations, matériaux) avec tolérances et oracles indépendants.",
      ),
      t(
        "Relatórios de precisão, estabilidade numérica, desempenho em modelos grandes e homologação em dispositivos físicos.",
        "Accuracy, numerical stability, large-model performance, and physical device verification reports.",
        "Rapports de précision, stabilité numérique, performance sur grands modèles et validation sur appareils physiques.",
      ),
    ],
    dependencies: ["v0.7.0", "v0.8.0"],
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
    name: "Structural Analysis",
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
];

export function milestonesByPhase() {
  return ROADMAP_PHASES.map((phase) => ({
    phase,
    milestones: ROADMAP_MILESTONES.filter((m) => m.phase === phase.id),
  }));
}
