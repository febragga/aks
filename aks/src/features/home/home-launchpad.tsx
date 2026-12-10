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
    lead: "Modele nós, barras, seções paramétricas ou DXF, materiais, apoios e carregamentos, ou abra um arquivo IFC para inspecionar o Modelo Físico e o Modelo Analítico simultaneamente em Sobreposição ou Vista Dividida. Tudo roda localmente no navegador.",
    ctaOpen: "Abrir Modelo IFC",
    ctaDualDemo: "Pórtico em Vista Dividida",
    navWorkspace: "Abrir Workspace",
    navArchitecture: "Arquitetura",
    navRoadmap: "Roadmap",
    openRoadmapCta: "Abrir Roadmap completo",
    pipelineMiddle: "Dual View",
    pipelineEnd: "Físico · Analítico · Split",
    representationsTitle: "Representações estruturais",
    representations: [
      {
        code: "IFC · PHYSICAL",
        title: "Modelo Físico (Physical Model)",
        body: "Visualização 3D fiel de elementos IFC e prismas derivados por seção ou material, com cortes independentes por painel, medições OSNAP, cubo de orientação e consultas semânticas.",
      },
      {
        code: "AKS · DUAL VIEW",
        title: "Modelo Analítico, Sobreposição & Split View",
        body: "Autoria 3D com CPlane, OSNAP, seções, materiais, apoios 6 GDL, liberações e cargas — inspecionados lado a lado com câmeras vinculadas, seleção cruzada e Discrepancy Inspector.",
      },
      {
        code: "V0.4.0 – V0.6.0 · ROADMAP",
        title: "Validação, Solver Linear & Resultados",
        body: "Validação pré-cálculo (V0.4.0), integração do solver linear 3D (V0.5.0) e diagramas de esforços, reações e deformadas (V0.6.0) seguem no roadmap (solverReady: false).",
      },
    ],
    capabilitiesTitle: "V0.3.5 · Dual View System",
    capabilities: [
      "Projetos nativos em JSON (*.aks.json) e importação local IFC2x3, IFC4 e IFC4.3 experimental.",
      "Modelador 3D transacional (CPlane, OSNAP, Command Bar, Undo/Redo) com Section Engine (13 famílias, IPE e DXF ASCII local).",
      "Material Engine (elasticidade linear isotrópica e biblioteca normativa) e Loads & Supports (apoios 6 GDL, molas, liberações, cargas, peso próprio, casos e combinações).",
      "Dual View System (Físico, Analítico, Sobreposição e Vista Dividida) em contexto WebGL único com câmeras sincronizadas, seleção cruzada e Discrepancy Inspector.",
      "Buffers incrementais WebGL (FIX-M05 encerrado), cache LRU por caso de carga e escalonamento de rótulos em modelos densos.",
    ],
    ecosystemTitle: "Ecossistema AK — Identidade em Espaço Negativo Complementar",
    ecosystemBody:
      "O símbolo do AKS (Triadic Structural Complement) nasce diretamente do espaço negativo externo da Seção Triádica oficial do AKG, formando um quadrado exato 1:1 quando combinados.",
    footerStatus: "OpenBIM IFC local-first · V0.3.5 Dual View System",
  },
  en: {
    eyebrow: "Architecture, Knowledge & Structures · V" + product.version,
    headline: "Structural modeling and OpenBIM inspection.",
    lead: "Author nodes, members, parametric or DXF sections, materials, supports, and loads, or open an IFC file to inspect Physical and Analytical models simultaneously in Overlay or Split View. Everything runs locally in your browser.",
    ctaOpen: "Open IFC Model",
    ctaDualDemo: "Loaded Frame in Split View",
    navWorkspace: "Open Workspace",
    navArchitecture: "Architecture",
    navRoadmap: "Roadmap",
    openRoadmapCta: "Open full Roadmap",
    pipelineMiddle: "Dual View",
    pipelineEnd: "Physical · Analytical · Split",
    representationsTitle: "Structural representations",
    representations: [
      {
        code: "IFC · PHYSICAL",
        title: "Physical Model",
        body: "Faithful 3D inspection of IFC elements and derived prismatic sections colored by material or section, with per-pane clipping, OSNAP measurement, orientation cube, and semantic queries.",
      },
      {
        code: "AKS · DUAL VIEW",
        title: "Analytical Model, Overlay & Split View",
        body: "Interactive 3D authoring with CPlanes, OSNAP, sections, materials, 6-DOF supports, releases, and loads — inspected side by side with linked cameras, cross-selection, and Discrepancy Inspector.",
      },
      {
        code: "V0.4.0 – V0.6.0 · ROADMAP",
        title: "Validation, Linear Solver & Results",
        body: "Pre-solver validation (V0.4.0), 3D linear solver integration (V0.5.0), and reactions, displacements, deformed shapes, and internal force diagrams (V0.6.0) remain on the roadmap (solverReady: false).",
      },
    ],
    capabilitiesTitle: "V0.3.5 · Dual View System",
    capabilities: [
      "Native AKS JSON projects (*.aks.json) and local IFC2x3, IFC4, and experimental IFC4.3 import.",
      "Transactional 3D modeler (CPlane, OSNAP, Command Bar, Undo/Redo) with Section Engine (13 families, IPE catalog, and local ASCII DXF).",
      "Material Engine (linear isotropic elasticity and normative library) and Loads & Supports (6-DOF supports, springs, releases, loads, self-weight, cases, and combinations).",
      "Dual View System (Physical, Analytical, Overlay, and Split View) on a single WebGL context with synchronized cameras, cross-selection, and Discrepancy Inspector.",
      "Incremental WebGL prism buffers (FIX-M05 closed), per-case LRU load cache, and label decluttering for dense models.",
    ],
    ecosystemTitle: "AK Ecosystem — Complementary Negative Space Identity",
    ecosystemBody:
      "The AKS mark (Triadic Structural Complement) is derived parametrically from the external negative space of AKG's official Triadic Section, interlocking into an exact 1:1 square.",
    footerStatus: "Local-first OpenBIM IFC · V0.3.5 Dual View System",
  },
  fr: {
    eyebrow: "Architecture, Knowledge & Structures · V" + product.version,
    headline: "Modélisation structurelle et inspection OpenBIM.",
    lead: "Créez des nœuds, barres, sections paramétriques ou DXF, matériaux, appuis et charges, ou ouvrez un fichier IFC pour inspecter simultanément les modèles Physique et Analytique en Superposition ou Vue divisée. Tout s’exécute localement.",
    ctaOpen: "Ouvrir un modèle IFC",
    ctaDualDemo: "Portique chargé en Vue divisée",
    navWorkspace: "Ouvrir l'espace",
    navArchitecture: "Architecture",
    navRoadmap: "Feuille de route",
    openRoadmapCta: "Ouvrir la feuille de route",
    pipelineMiddle: "Double vue",
    pipelineEnd: "Physique · Analytique · Divisée",
    representationsTitle: "Représentations structurelles",
    representations: [
      {
        code: "IFC · PHYSICAL",
        title: "Modèle Physique (Physical Model)",
        body: "Visualisation 3D fidèle des éléments IFC et prismes dérivés par matériau ou section, avec coupes indépendantes par panneau, mesures OSNAP, cube d'orientation et requêtes sémantiques.",
      },
      {
        code: "AKS · DUAL VIEW",
        title: "Modèle Analytique, Superposition & Vue divisée",
        body: "Modélisation 3D avec CPlane, OSNAP, sections, matériaux, appuis 6 DDL, relâchements et charges — inspectés côte à côte avec caméras liées, sélection croisée et inspecteur d’écarts.",
      },
      {
        code: "V0.4.0 – V0.6.0 · ROADMAP",
        title: "Validation, Solveur Linéaire & Résultats",
        body: "Validation pré-calcul (V0.4.0), solveur linéaire 3D (V0.5.0) et réactions, déplacements, déformées et diagrammes d’efforts (V0.6.0) restent planifiés (solverReady: false).",
      },
    ],
    capabilitiesTitle: "V0.3.5 · Dual View System",
    capabilities: [
      "Projets natifs AKS JSON (*.aks.json) et import local IFC2x3, IFC4 et IFC4.3 expérimental.",
      "Modeleur 3D transactionnel (CPlane, OSNAP, barre de commandes, Annuler/Rétablir) avec Section Engine (13 familles, IPE et DXF ASCII local).",
      "Material Engine (élasticité linéaire isotrope et bibliothèque normative) et Loads & Supports (appuis 6 DDL, ressorts, relâchements, charges, poids propre, cas et combinaisons).",
      "Dual View System (Physique, Analytique, Superposition et Vue divisée) dans un contexte WebGL unique avec caméras synchronisées, sélection croisée et inspecteur d’écarts.",
      "Tampons WebGL incrémentaux (FIX-M05 clôturé), cache LRU par cas de charge et désencombrement des étiquettes pour les modèles denses.",
    ],
    ecosystemTitle: "Écosystème AK — Identité en Espace Négatif Complémentaire",
    ecosystemBody:
      "Le symbole AKS (Triadic Structural Complement) est dérivé paramétriquement de l'espace négatif externe de la Section Triadique officielle d'AKG, formant un carré exact 1:1 une fois assemblés.",
    footerStatus: "OpenBIM IFC local-first · V0.3.5 Dual View System",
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
