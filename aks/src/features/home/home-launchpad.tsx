"use client";

import { useCallback, useEffect, useState, type MouseEvent } from "react";
import Link from "next/link";
import { ArrowRight, FolderOpen, Layers, Map as MapIcon, Plus, ShieldCheck } from "lucide-react";
import { LanguageSwitcher } from "../viewer/components/language-switcher";
import { ThemeToggle } from "../viewer/components/theme-toggle";
import { AkgSymbol, BrandMarkIcon } from "../viewer/components/icons";
import { RoadmapDialog } from "./roadmap-dialog";
import { product } from "../../lib/akg/product";
import { useI18n } from "../../lib/akg/i18n/provider";
import { GEOGEN_VERSION_LABEL } from "../../lib/geogen/version";
import { structuralCopy } from "../viewer/structural-copy";
import { exampleIds } from "../../lib/aks/structural/examples";

const HOME_COPY = {
  "pt-BR": {
    eyebrow: "Architecture, Knowledge & Structures · V" + product.version,
    headline: "Modelagem estrutural e inspeção OpenBIM.",
    lead: "Modele nós, barras, superfícies planares com aberturas, seções paramétricas ou DXF, materiais, apoios e carregamentos, ou abra um IFC para validar integridade, conectividade e inspecionar os modelos Físico e Analítico simultaneamente. Tudo roda localmente no navegador.",
    ctaOpen: "Abrir Modelo IFC",
    ctaDualDemo: "Pórtico em Vista Dividida",
    navWorkspace: "Abrir Workspace",
    navArchitecture: "Arquitetura",
    navRoadmap: "Roadmap",
    openRoadmapCta: "Abrir Roadmap completo",
    pipelineMiddle: "Validation · 2D",
    pipelineEnd: "Físico · Analítico · Split",
    representationsTitle: "Representações estruturais",
    representations: [
      {
        code: "IFC · PHYSICAL",
        title: "Modelo Físico (Physical Model)",
        body: "Visualização 3D fiel de elementos IFC, prismas derivados e superfícies estruturais com espessura, cortes independentes por painel, medições OSNAP, cubo de orientação e consultas semânticas.",
      },
      {
        code: "AKS · ANALYTICAL & 2D",
        title: "Autoria 1D/2D, Conectividade & Validação",
        body: "Modelagem com CPlane, OSNAP, barras, lajes/paredes planares com aberturas, conexões 0D–1D–2D, validação determinística (67 regras), triagem de mecanismos e inspeção em Overlay ou Split View.",
      },
      {
        code: "V0.4.3 – V0.6.0 · ROADMAP",
        title: "Transferência de Cargas, Malha FEM & Solver",
        body: "Transferência de cargas superficiais (V0.4.3), discretização/malha (V0.4.4), interface de solver (V0.4.5), cálculo linear 3D (V0.5.0) e resultados (V0.6.0) seguem no roadmap (solverReady: false).",
      },
    ],
    capabilitiesTitle: "V0.4.2 · Analytical Surface Core",
    capabilities: [
      "Projetos nativos em JSON (*.aks.json, schema v1 estendido) e importação local IFC2x3, IFC4 e IFC4.3 experimental.",
      "Modelador 3D transacional com Section Engine (13 famílias, IPE, DXF), Material Engine, Loads & Supports e Dual View System (Physical, Analytical, Overlay, Split).",
      "Structural Validation Engine (67 regras determinísticas, correções transacionais com prévia/Undo e Readiness Gate com solverReady: false).",
      "Connectivity & Stability Engine (grafo topológico, componentes conexos, merge/split com conservação de cargas, interseções 3D, rigid links, end offsets e triagem de mecanismos).",
      "Analytical Surface Core: superfícies planares nativas (lajes/placas/paredes), seções homogêneas, aberturas passantes, vínculos 0D–1D–2D e propostas de superfície a partir de IFC.",
    ],
    ecosystemTitle: "Ecossistema AK — Identidade em Espaço Negativo Complementar",
    ecosystemBody:
      "O símbolo do AKS (Triadic Structural Complement) nasce diretamente do espaço negativo externo da Seção Triádica oficial do AKG, formando um quadrado exato 1:1 quando combinados.",
    footerStatus: "OpenBIM IFC local-first · V0.4.2 Analytical Surface Core",
  },
  en: {
    eyebrow: "Architecture, Knowledge & Structures · V" + product.version,
    headline: "Structural modeling and OpenBIM inspection.",
    lead: "Author nodes, members, planar surfaces with openings, parametric or DXF sections, materials, supports, and loads, or open an IFC file to validate integrity, connectivity, and inspect Physical and Analytical models simultaneously. Everything runs locally in your browser.",
    ctaOpen: "Open IFC Model",
    ctaDualDemo: "Loaded Frame in Split View",
    navWorkspace: "Open Workspace",
    navArchitecture: "Architecture",
    navRoadmap: "Roadmap",
    openRoadmapCta: "Open full Roadmap",
    pipelineMiddle: "Validation · 2D",
    pipelineEnd: "Physical · Analytical · Split",
    representationsTitle: "Structural representations",
    representations: [
      {
        code: "IFC · PHYSICAL",
        title: "Physical Model",
        body: "Faithful 3D inspection of IFC elements, derived prismatic sections, and extruded analytical surfaces with per-pane clipping, OSNAP measurement, orientation cube, and semantic queries.",
      },
      {
        code: "AKS · ANALYTICAL & 2D",
        title: "1D/2D Authoring, Connectivity & Validation",
        body: "Interactive authoring with CPlanes, OSNAP, members, planar slabs/walls with openings, 0D–1D–2D connections, deterministic validation (67 rules), mechanism screening, and Overlay/Split View.",
      },
      {
        code: "V0.4.3 – V0.6.0 · ROADMAP",
        title: "Load Transfer, FEM Mesh & Solver",
        body: "Surface load transfer (V0.4.3), discretization/meshing (V0.4.4), solver interface (V0.4.5), 3D linear static solver (V0.5.0), and structural results (V0.6.0) remain on the roadmap (solverReady: false).",
      },
    ],
    capabilitiesTitle: "V0.4.2 · Analytical Surface Core",
    capabilities: [
      "Native AKS JSON projects (*.aks.json, extended schema v1) and local IFC2x3, IFC4, and experimental IFC4.3 import.",
      "Transactional 3D modeler with Section Engine (13 families, IPE, DXF), Material Engine, Loads & Supports, and Dual View System (Physical, Analytical, Overlay, Split).",
      "Structural Validation Engine (67 deterministic rules, previewed Undo/Redo transactional fixes, and formal Readiness Gate with solverReady: false).",
      "Connectivity & Stability Engine (topological graph, connected components, load-conserving merge/split, 3D intersections, rigid links, end offsets, and mechanism screening).",
      "Analytical Surface Core: native planar surfaces (slabs/plates/walls), homogeneous sections, through openings, 0D–1D–2D connections, and IFC surface proposals.",
    ],
    ecosystemTitle: "AK Ecosystem — Complementary Negative Space Identity",
    ecosystemBody:
      "The AKS mark (Triadic Structural Complement) is derived parametrically from the external negative space of AKG's official Triadic Section, interlocking into an exact 1:1 square.",
    footerStatus: "Local-first OpenBIM IFC · V0.4.2 Analytical Surface Core",
  },
  fr: {
    eyebrow: "Architecture, Knowledge & Structures · V" + product.version,
    headline: "Modélisation structurelle et inspection OpenBIM.",
    lead: "Créez des nœuds, barres, surfaces planes avec ouvertures, sections paramétriques ou DXF, matériaux, appuis et charges, ou ouvrez un IFC pour valider intégrité et connectivité tout en inspectant les modèles Physique et Analytique. Tout s’exécute localement.",
    ctaOpen: "Ouvrir un modèle IFC",
    ctaDualDemo: "Portique chargé en Vue divisée",
    navWorkspace: "Ouvrir l'espace",
    navArchitecture: "Architecture",
    navRoadmap: "Feuille de route",
    openRoadmapCta: "Ouvrir la feuille de route",
    pipelineMiddle: "Validation · 2D",
    pipelineEnd: "Physique · Analytique · Divisée",
    representationsTitle: "Représentations structurelles",
    representations: [
      {
        code: "IFC · PHYSICAL",
        title: "Modèle Physique (Physical Model)",
        body: "Visualisation 3D fidèle des éléments IFC, prismes dérivés et surfaces structurelles avec épaisseur, coupes indépendantes par panneau, mesures OSNAP, cube d'orientation et requêtes sémantiques.",
      },
      {
        code: "AKS · ANALYTICAL & 2D",
        title: "Modélisation 1D/2D, Connectivité & Validation",
        body: "Modélisation avec CPlane, OSNAP, barres, dalles/voiles plans avec ouvertures, liaisons 0D–1D–2D, validation déterministe (67 règles), tri des mécanismes et Superposition/Vue divisée.",
      },
      {
        code: "V0.4.3 – V0.6.0 · ROADMAP",
        title: "Transfert de Charges, Maillage MEF & Solveur",
        body: "Transfert de charges surfaciques (V0.4.3), maillage (V0.4.4), interface solveur (V0.4.5), solveur linéaire 3D (V0.5.0) et résultats (V0.6.0) restent planifiés (solverReady: false).",
      },
    ],
    capabilitiesTitle: "V0.4.2 · Analytical Surface Core",
    capabilities: [
      "Projets natifs AKS JSON (*.aks.json, schéma v1 étendu) et import local IFC2x3, IFC4 et IFC4.3 expérimental.",
      "Modeleur 3D transactionnel avec Section Engine (13 familles, IPE, DXF), Material Engine, Loads & Supports et Dual View System (Physique, Analytique, Superposition, Divisée).",
      "Structural Validation Engine (67 règles déterministes, corrections transactionnelles avec aperçu/Annuler et Readiness Gate avec solverReady: false).",
      "Connectivity & Stability Engine (graphe topologique, composantes connexes, fusion/division conservant les charges, intersections 3D, liens rigides, décalages et tri des mécanismes).",
      "Analytical Surface Core : surfaces planes natives (dalles/plaques/voiles), sections homogènes, ouvertures traversantes, connexions 0D–1D–2D et propositions IFC.",
    ],
    ecosystemTitle: "Écosystème AK — Identité en Espace Négatif Complémentaire",
    ecosystemBody:
      "Le symbole AKS (Triadic Structural Complement) est dérivé paramétriquement de l'espace négatif externe de la Section Triadique officielle d'AKG, formant un carré exact 1:1 une fois assemblés.",
    footerStatus: "OpenBIM IFC local-first · V0.4.2 Analytical Surface Core",
  },
} as const;

export function HomeLaunchpad() {
  const { locale } = useI18n();
  const c = HOME_COPY[locale];
  const structural = structuralCopy[locale];
  const [roadmapOpen, setRoadmapOpen] = useState(false);

  useEffect(() => {
    const syncFromHash = () => {
      setRoadmapOpen(window.location.hash.toLowerCase() === "#roadmap");
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  const openRoadmap = useCallback((event?: MouseEvent<HTMLElement>) => {
    event?.preventDefault();
    if (window.location.hash.toLowerCase() !== "#roadmap") {
      window.history.pushState(null, "", "#roadmap");
    }
    setRoadmapOpen(true);
  }, []);

  const closeRoadmap = useCallback(() => {
    setRoadmapOpen(false);
    if (window.location.hash.toLowerCase() === "#roadmap") {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  return (
    <div className="gg-home-shell">
      <header className="gg-home-header">
        <Link href="/" className="gg-brand" aria-label={product.fullName}>
          <BrandMarkIcon className="gg-brand__mark" aria-hidden="true" />
          <span className="gg-brand__name">AKS</span>
          <span className="gg-mono" style={{ fontSize: "0.75rem", color: "var(--gg-text-muted)", marginLeft: 4 }}>
            {GEOGEN_VERSION_LABEL}
          </span>
        </Link>

        <nav className="gg-home-nav" aria-label="Principal">
          <a href="#arquitetura">{c.navArchitecture}</a>
          <a href="#roadmap" onClick={openRoadmap} aria-haspopup="dialog" aria-expanded={roadmapOpen}>
            {c.navRoadmap}
          </a>
          <a href="/viewer/">{c.navWorkspace}</a>
        </nav>

        <div className="gg-home-header__utilities">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </header>

      <main className="gg-home-main">
        <section className="aks-hero">
          <div className="aks-hero__copy">
            <p className="aks-hero__eyebrow gg-mono">{c.eyebrow}</p>
            <h1>{c.headline}</h1>
            <p className="aks-hero__lead">{c.lead}</p>
            <div className="aks-hero__actions">
              <a href="/viewer/" className="gg-btn gg-btn--primary">
                <FolderOpen size={15} strokeWidth={1.8} aria-hidden="true" />
                <span>{c.ctaOpen}</span>
              </a>
              <a href="/viewer/?project=new" className="gg-btn gg-btn--secondary">
                <Plus size={15} strokeWidth={1.8} aria-hidden="true" />
                <span>{structural.create}</span>
              </a>
              <a href="/viewer/?load-example=space-frame&preset=split" className="gg-btn gg-btn--secondary">
                <span>{c.ctaDualDemo}</span>
                <ArrowRight size={14} strokeWidth={1.8} aria-hidden="true" />
              </a>
              <a href="/viewer/?sample=analytical" className="gg-btn gg-btn--secondary">
                <span>{structural.example}</span>
                <ArrowRight size={14} strokeWidth={1.8} aria-hidden="true" />
              </a>
            </div>
            <p className="aks-hero__meta gg-mono">
              IFC2x3 · IFC4 · IFC4.3 (experimental) · AKS JSON
            </p>
          </div>

          <figure className="aks-hero__schematic" aria-label="AKG + AKS Structural Ecosystem Diagram">
            <div className="aks-schematic-frame">
              <div className="aks-schematic-head gg-mono">
                <span>AKS · TRIADIC STRUCTURAL COMPLEMENT</span>
                <span>52 × 52 u (1:1)</span>
              </div>
              <div className="aks-schematic-visual">
                <svg
                  viewBox="0 0 220 90"
                  width="220"
                  height="90"
                  style={{ maxWidth: "100%", height: "auto" }}
                  role="img"
                  aria-label="AKG + AKS Complementary Square"
                >
                  {/* AKG */}
                  <g transform="translate(8 13) scale(0.95)">
                    <polygon points="30.2,10.1 6,52 20.2,52 30.2,34.7" fill="currentColor" opacity="0.88" />
                    <polygon points="33.8,10.1 33.8,34.7 43.8,52 58,52" fill="currentColor" opacity="0.88" />
                    <polygon points="32,39.2 24.6,52 39.4,52" fill="#24668B" />
                  </g>
                  <text x="74" y="48" fill="currentColor" opacity="0.45" fontFamily="monospace" fontSize="14">+</text>
                  {/* AKS */}
                  <g transform="translate(82 13) scale(0.95)">
                    <rect x="6" y="9.6" width="52" height="6.5" fill="var(--gg-accent)" />
                    <polygon points="6,19.7 26.04,19.7 6,54.4" fill="currentColor" opacity="0.88" />
                    <polygon points="37.96,19.7 58,19.7 58,54.4" fill="currentColor" opacity="0.88" />
                  </g>
                  <text x="148" y="48" fill="currentColor" opacity="0.45" fontFamily="monospace" fontSize="14">=</text>
                  {/* Combined Square */}
                  <g transform="translate(156 13) scale(0.95)">
                    <rect x="6" y="6" width="52" height="6.5" fill="var(--gg-accent)" />
                    <polygon points="6,16.1 26.04,16.1 6,50.8" fill="currentColor" opacity="0.88" />
                    <polygon points="37.96,16.1 58,16.1 58,50.8" fill="currentColor" opacity="0.88" />
                    <g transform="translate(0 6)">
                      <polygon points="30.2,10.1 6,52 20.2,52 30.2,34.7" fill="currentColor" opacity="0.88" />
                      <polygon points="33.8,10.1 33.8,34.7 43.8,52 58,52" fill="currentColor" opacity="0.88" />
                      <polygon points="32,39.2 24.6,52 39.4,52" fill="#24668B" />
                    </g>
                  </g>
                </svg>
              </div>
              <div className="aks-schematic-pipeline gg-mono">
                <span className="aks-pipe-active">IFC · AKS</span>
                <span>→</span>
                <span className="aks-pipe-active">{c.pipelineMiddle}</span>
                <span>→</span>
                <span>{c.pipelineEnd}</span>
              </div>
            </div>
          </figure>
        </section>

        <section id="arquitetura" className="aks-section">
          <div className="aks-section__head">
            <Layers size={15} aria-hidden="true" />
            <h2>{c.representationsTitle}</h2>
          </div>
          <div className="aks-rep-grid">
            {c.representations.map((rep) => (
              <article key={rep.code} className="aks-rep-item">
                <span className="gg-mono aks-rep-code">{rep.code}</span>
                <h3>{rep.title}</h3>
                <p>{rep.body}</p>
              </article>
            ))}
          </div>
          <div className="aks-hero__actions" aria-label={structural.example}>
            {exampleIds.map((example) => <a key={example} className="gg-btn gg-btn--secondary" href={`/viewer/?example=${example}`}>{structural.examples[example]}</a>)}
            <a className="gg-btn gg-btn--secondary" href="/viewer/?sample=physical">{structural.physicalExample}</a>
          </div>
        </section>

        <section id="capacidades" className="aks-section aks-section--split">
          <div>
            <div className="aks-section__head">
              <ShieldCheck size={15} aria-hidden="true" />
              <h2>{c.capabilitiesTitle}</h2>
            </div>
            <ul className="aks-cap-list">
              {c.capabilities.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
            <div className="aks-hero__actions" style={{ marginTop: 18 }}>
              <button type="button" className="gg-btn gg-btn--secondary" onClick={openRoadmap}>
                <MapIcon size={14} strokeWidth={1.8} aria-hidden="true" />
                <span>{c.openRoadmapCta}</span>
              </button>
            </div>
          </div>

          <div className="aks-ecosystem-box">
            <div className="aks-ecosystem-logos">
              <div className="aks-ecosystem-chip">
                <AkgSymbol width={22} height={22} />
                <div>
                  <strong>AKG</strong>
                  <span className="gg-mono">Geometry</span>
                </div>
              </div>
              <span className="aks-ecosystem-sep" aria-hidden="true" />
              <div className="aks-ecosystem-chip">
                <BrandMarkIcon width={22} height={22} />
                <div>
                  <strong>AKS</strong>
                  <span className="gg-mono">Structures</span>
                </div>
              </div>
            </div>
            <h3>{c.ecosystemTitle}</h3>
            <p>{c.ecosystemBody}</p>
          </div>
        </section>
      </main>

      <footer
        className="gg-home-footer gg-mono"
        style={{
          display: "flex",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          paddingBlock: 24,
          fontSize: "0.75rem",
          color: "var(--gg-text-muted)",
        }}
      >
        <span>
          {product.fullName} · {GEOGEN_VERSION_LABEL}
        </span>
        <span>{c.footerStatus}</span>
      </footer>

      <RoadmapDialog open={roadmapOpen} locale={locale} onClose={closeRoadmap} />
    </div>
  );
}
