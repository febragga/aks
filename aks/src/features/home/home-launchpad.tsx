"use client";

import Link from "next/link";
import { ArrowRight, FolderOpen, Layers, ShieldCheck } from "lucide-react";
import { LanguageSwitcher } from "../viewer/components/language-switcher";
import { ThemeToggle } from "../viewer/components/theme-toggle";
import { AkgSymbol, BrandMarkIcon } from "../viewer/components/icons";
import { product } from "../../lib/akg/product";
import { useI18n } from "../../lib/akg/i18n/provider";
import { GEOGEN_VERSION_LABEL } from "../../lib/geogen/version";

const HOME_COPY = {
  "pt-BR": {
    eyebrow: "Architecture, Knowledge & Structures · V0.1.0 Foundation",
    headline: "Inspeção estrutural e preparação analítica para OpenBIM IFC.",
    lead: "O AKS interpreta modelos IFC2x3, IFC4 e IFC4.3 (experimental) localmente no navegador, preservando propriedades, perfis, materiais, relações e inventário analítico — sem enviar arquivos a servidores externos e sem fabricar resultados estruturais.",
    ctaOpen: "Abrir Modelo IFC",
    ctaSample: "Explorar Pórtico IFC4 (Exemplo)",
    navWorkspace: "Abrir Workspace",
    navArchitecture: "Arquitetura",
    navRoadmap: "Roadmap",
    representationsTitle: "Três Representações Fundamentais",
    representations: [
      {
        code: "01 · ATIVO NA V0.1.0",
        title: "Modelo Físico (Physical Model)",
        body: "Visualização 3D fiel de pilares, vigas, lajes, paredes, fundações e elementos IFC com cortes, medições de precisão OSNAP, cubo de orientação e consultas semânticas.",
      },
      {
        code: "02 · INVENTÁRIO NA V0.1.0",
        title: "Modelo Analítico (Analytical Model)",
        body: "Inventaria entidades IfcStructural*, conexões, apoios, ações e casos de carga presentes no arquivo, diferenciando explicitamente modelos físicos puros de dados analíticos parciais. Derivação topológica prevista na V0.2.",
      },
      {
        code: "03 · ROADMAP V0.3+",
        title: "Modelo de Resultados (Results Model)",
        body: "Arquitetura reservada para reações, deslocamentos, deformadas e diagramas de esforços (N, V, M, T). Nenhum solver é executado e nenhum resultado fictício é exibido na V0.1.0.",
      },
    ],
    capabilitiesTitle: "Escopo da V0.1.0 — Foundation & Structural Workspace",
    capabilities: [
      "Importação exclusivamente IFC (IFC2x3, IFC4 e IFC4.3 experimental) via Web Worker + web-ifc WASM local.",
      "Structural Information Explorer baseado em LoadBearing, materiais, perfis declarados (IfcProfileDef), quantitativos e proveniência.",
      "Analytical Data Inventory para IfcStructuralAnalysisModel, membros, conexões, condições de contorno, ações, cargas e grupos.",
      "Geometry Diagnostics com verificação de unidades SI, GlobalIds, falhas de malha e núcleo BVH/proximidade preservado para validação futura.",
    ],
    ecosystemTitle: "Ecossistema AK — Identidade em Espaço Negativo Complementar",
    ecosystemBody:
      "O símbolo do AKS (Triadic Structural Complement) nasce diretamente do espaço negativo externo da Seção Triádica oficial do AKG, formando um quadrado exato 1:1 quando combinados.",
  },
  en: {
    eyebrow: "Architecture, Knowledge & Structures · V0.1.0 Foundation",
    headline: "Structural OpenBIM inspection and analytical preparation for IFC.",
    lead: "AKS inspects IFC2x3, IFC4, and experimental IFC4.3 models locally in the browser, preserving properties, sections, materials, relationships, and analytical inventory — with zero remote uploads and zero fabricated structural results.",
    ctaOpen: "Open IFC Model",
    ctaSample: "Explore IFC4 Structural Frame Sample",
    navWorkspace: "Open Workspace",
    navArchitecture: "Architecture",
    navRoadmap: "Roadmap",
    representationsTitle: "Three Fundamental Representations",
    representations: [
      {
        code: "01 · ACTIVE IN V0.1.0",
        title: "Physical Model",
        body: "Faithful 3D inspection of columns, beams, slabs, walls, footings, and IFC assemblies with section planes, precision OSNAP measurement, orientation cube, and semantic queries.",
      },
      {
        code: "02 · INVENTORY IN V0.1.0",
        title: "Analytical Model",
        body: "Inventories IfcStructural* members, connections, boundary conditions, actions, and load cases actually declared in the IFC file without auto-fabricating bars from physical meshes. Topological derivation begins in V0.2.",
      },
      {
        code: "03 · ROADMAP V0.3+",
        title: "Results Model",
        body: "Reserved contract for reactions, displacements, deformed shapes, and internal forces (N, V, M, T). No solver runs and no simulated results are shown in V0.1.0.",
      },
    ],
    capabilitiesTitle: "V0.1.0 Scope — Foundation & Structural Workspace",
    capabilities: [
      "IFC-only local ingestion (IFC2x3, IFC4, experimental IFC4.3) powered by Web Worker + web-ifc WASM.",
      "Structural Information Explorer grounded in declared LoadBearing flags, materials, IfcProfileDef cross-sections, quantities, and provenance.",
      "Analytical Data Inventory scanning IfcStructuralAnalysisModel, members, connections, boundary conditions, actions, loads, and result groups.",
      "Geometry Diagnostics verifying linear SI units, GlobalIds, mesh completeness, and preserving the BVH/proximity math core for future V0.2 checks.",
    ],
    ecosystemTitle: "AK Ecosystem — Complementary Negative Space Identity",
    ecosystemBody:
      "The AKS mark (Triadic Structural Complement) is derived parametrically from the external negative space of AKG's official Triadic Section, interlocking into an exact 1:1 square.",
  },
  fr: {
    eyebrow: "Architecture, Knowledge & Structures · V0.1.0 Fondation",
    headline: "Inspection structurelle OpenBIM et préparation analytique pour IFC.",
    lead: "AKS interprète les modèles IFC2x3, IFC4 et IFC4.3 (expérimental) localement dans le navigateur, en préservant propriétés, profilés, matériaux, relations et inventaire analytique — sans envoi distant ni résultats simulés.",
    ctaOpen: "Ouvrir un modèle IFC",
    ctaSample: "Explorer le portique IFC4 (Exemple)",
    navWorkspace: "Ouvrir l'espace",
    navArchitecture: "Architecture",
    navRoadmap: "Feuille de route",
    representationsTitle: "Trois Représentations Fondamentales",
    representations: [
      {
        code: "01 · ACTIF EN V0.1.0",
        title: "Modèle Physique (Physical Model)",
        body: "Visualisation 3D fidèle des poteaux, poutres, dalles, voiles et fondations IFC avec plans de coupe, mesures de précision OSNAP, cube d'orientation et requêtes sémantiques.",
      },
      {
        code: "02 · INVENTAIRE EN V0.1.0",
        title: "Modèle Analytique (Analytical Model)",
        body: "Recense les entités IfcStructural*, liaisons, appuis, actions et cas de charges déclarés dans l'IFC sans fabriquer de barres à partir des maillages physiques. Dérivation topologique prévue en V0.2.",
      },
      {
        code: "03 · FEUILLE DE ROUTE V0.3+",
        title: "Modèle de Résultats (Results Model)",
        body: "Contrat réservé aux réactions, déplacements, déformées et efforts internes (N, V, M, T). Aucun solveur n'est exécuté en V0.1.0.",
      },
    ],
    capabilitiesTitle: "Périmètre V0.1.0 — Fondation & Espace Structurel",
    capabilities: [
      "Importation exclusivement IFC (IFC2x3, IFC4, IFC4.3 expérimental) via Web Worker + web-ifc WASM local.",
      "Explorateur d'informations structurelles basé sur LoadBearing, matériaux, profilés (IfcProfileDef), quantités et provenance.",
      "Inventaire analytique couvrant IfcStructuralAnalysisModel, membres, connexions, conditions aux limites, actions, charges et groupes.",
      "Diagnostic géométrique vérifiant unités SI, GlobalIds, intégrité des maillages et noyau BVH/proximité conservé pour la V0.2.",
    ],
    ecosystemTitle: "Écosystème AK — Identité en Espace Négatif Complémentaire",
    ecosystemBody:
      "Le symbole AKS (Triadic Structural Complement) est dérivé paramétriquement de l'espace négatif externe de la Section Triadique officielle d'AKG, formant un carré exact 1:1 une fois assemblés.",
  },
} as const;

export function HomeLaunchpad() {
  const { locale } = useI18n();
  const c = HOME_COPY[locale];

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
          <a href="#roadmap">{c.navRoadmap}</a>
          <Link href="/viewer">{c.navWorkspace}</Link>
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
              <Link href="/viewer" className="gg-btn gg-btn--primary">
                <FolderOpen size={15} strokeWidth={1.8} aria-hidden="true" />
                <span>{c.ctaOpen}</span>
              </Link>
              <Link href="/viewer?sample=frame" className="gg-btn gg-btn--secondary">
                <span>{c.ctaSample}</span>
                <ArrowRight size={14} strokeWidth={1.8} aria-hidden="true" />
              </Link>
            </div>
            <p className="aks-hero__meta gg-mono">
              IFC2x3 · IFC4 · IFC4.3 (experimental) · Local WebAssembly · Zero remote upload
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
                <span className="aks-pipe-active">IFC Source</span>
                <span>→</span>
                <span className="aks-pipe-active">Physical</span>
                <span>→</span>
                <span className="aks-pipe-active">Analytical Inv.</span>
                <span>→</span>
                <span>Validation</span>
                <span>→</span>
                <span>Solver (V0.3+)</span>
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
        </section>

        <section id="roadmap" className="aks-section aks-section--split">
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
        <span>Local-first OpenBIM IFC · No solver execution in V0.1.0</span>
      </footer>
    </div>
  );
}
