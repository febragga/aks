import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const rootDir = path.resolve(appDir, "..");

// Official AKG Symbol — Seção Triádica (verbatim, unmodified)
const AKG = {
  left: "30.2,10.1 6,52 20.2,52 30.2,34.7",
  right: "33.8,10.1 33.8,34.7 43.8,52 58,52",
  delta: "32,39.2 24.6,52 39.4,52",
};

function akgSvg({ wing, delta, size = 64, opticalSmall = false }) {
  if (opticalSmall) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="${size}" height="${size}">
      <polygon points="7.4,2.2 1.2,13.5 5.1,13.5 7.4,9.1" fill="${wing}"/>
      <polygon points="8.6,2.2 8.6,9.1 10.9,13.5 14.8,13.5" fill="${wing}"/>
      <polygon points="8,10.2 6.1,13.5 9.9,13.5" fill="${delta}"/>
    </svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">
    <polygon points="${AKG.left}" fill="${wing}"/>
    <polygon points="${AKG.right}" fill="${wing}"/>
    <polygon points="${AKG.delta}" fill="${delta}"/>
  </svg>`;
}

function aksPropASvg({ fill, size = 64 }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">
    <polygon points="6,14.65 26.04,14.65 6,49.35" fill="${fill}"/>
    <polygon points="37.96,14.65 58,14.65 58,49.35" fill="${fill}"/>
  </svg>`;
}

function aksPropBSvg({ support, beam, size = 64, beamH = 6.5, beamX = 6, beamW = 52, opticalSmall = false }) {
  if (opticalSmall) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="${size}" height="${size}">
      <rect x="1.2" y="2.0" width="13.6" height="2.0" fill="${beam}"/>
      <polygon points="1.2,5.2 6.3,5.2 1.2,14.0" fill="${support}"/>
      <polygon points="9.7,5.2 14.8,5.2 14.8,14.0" fill="${support}"/>
    </svg>`;
  }
  const beamY = +(19.7 - 3.6 - beamH).toFixed(2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">
    <rect x="${beamX}" y="${beamY}" width="${beamW}" height="${beamH}" fill="${beam}"/>
    <polygon points="6,19.7 26.04,19.7 6,54.4" fill="${support}"/>
    <polygon points="37.96,19.7 58,19.7 58,54.4" fill="${support}"/>
  </svg>`;
}

function combinedRectSvg({ wing, akgAccent, aksFill, size = 96 }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">
    <polygon points="6,10.1 26.04,10.1 6,44.8" fill="${aksFill}"/>
    <polygon points="37.96,10.1 58,10.1 58,44.8" fill="${aksFill}"/>
    <polygon points="${AKG.left}" fill="${wing}"/>
    <polygon points="${AKG.right}" fill="${wing}"/>
    <polygon points="${AKG.delta}" fill="${akgAccent}"/>
  </svg>`;
}

function combinedSquareSvg({ ink, akgAccent, aksAccent, chromatic = false, size = 96 }) {
  const akgWing = chromatic ? akgAccent : ink;
  const aksTri = chromatic ? aksAccent : ink;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">
    <rect x="6" y="6" width="52" height="6.5" fill="${aksAccent}"/>
    <polygon points="6,16.1 26.04,16.1 6,50.8" fill="${aksTri}"/>
    <polygon points="37.96,16.1 58,16.1 58,50.8" fill="${aksTri}"/>
    <g transform="translate(0 6)">
      <polygon points="${AKG.left}" fill="${akgWing}"/>
      <polygon points="${AKG.right}" fill="${akgWing}"/>
      <polygon points="${AKG.delta}" fill="${akgAccent}"/>
    </g>
  </svg>`;
}

function constructionGridSvg(size = 240) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 112 86" width="${Math.round(size * 1.3)}" height="${size}">
    <g transform="translate(22 10)">
      <rect x="0" y="0" width="64" height="64" fill="#FDFDFB" stroke="#AAA9A1" stroke-width="0.45"/>
      <g stroke="#E3E2DC" stroke-width="0.25">
        <line x1="6" y1="0" x2="6" y2="64"/><line x1="58" y1="0" x2="58" y2="64"/>
        <line x1="32" y1="0" x2="32" y2="64" stroke-dasharray="1.2 1.2"/>
        <line x1="0" y1="6" x2="64" y2="6"/><line x1="0" y1="12.5" x2="64" y2="12.5"/>
        <line x1="0" y1="16.1" x2="64" y2="16.1"/><line x1="0" y1="58" x2="64" y2="58"/>
      </g>
      <rect x="6" y="6" width="52" height="52" fill="none" stroke="#9E3B3E" stroke-width="0.5" stroke-dasharray="1.6 1"/>
      <rect x="6" y="16.1" width="52" height="41.9" fill="none" stroke="#24668B" stroke-width="0.4" stroke-dasharray="1.2 1"/>
      <line x1="6" y1="58" x2="32" y2="12.98" stroke="#24668B" stroke-width="0.3" stroke-dasharray="1 1"/>
      <line x1="58" y1="58" x2="32" y2="12.98" stroke="#24668B" stroke-width="0.3" stroke-dasharray="1 1"/>
      <rect x="6" y="6" width="52" height="6.5" fill="#9E3B3E" fill-opacity="0.9"/>
      <polygon points="6,16.1 26.04,16.1 6,50.8" fill="#9E3B3E" fill-opacity="0.22" stroke="#9E3B3E" stroke-width="0.4"/>
      <polygon points="37.96,16.1 58,16.1 58,50.8" fill="#9E3B3E" fill-opacity="0.22" stroke="#9E3B3E" stroke-width="0.4"/>
      <g transform="translate(0 6)">
        <polygon points="${AKG.left}" fill="#242627" fill-opacity="0.88"/>
        <polygon points="${AKG.right}" fill="#242627" fill-opacity="0.88"/>
        <polygon points="${AKG.delta}" fill="#24668B"/>
      </g>
      <g font-family="ui-monospace, Consolas, monospace" font-size="2.7" fill="#454A4C">
        <text x="32" y="69.5" text-anchor="middle">W = 52.00 u (x: 6..58)</text>
        <text x="-4" y="32" text-anchor="middle" transform="rotate(-90 -4 32)">H = 52.00 u (1:1)</text>
        <text x="66.2" y="10.2" fill="#9E3B3E">h_b = 6.50 u</text>
        <text x="66.2" y="15.2" fill="#616668">g = 3.60 u</text>
        <text x="66.2" y="37.5" fill="#24668B">H_AKG = 41.90 u</text>
        <text x="66.2" y="42.2" fill="#616668">59.99 deg</text>
      </g>
    </g>
  </svg>`;
}

export function buildPresentationBoardHtml() {
  const scales = [16, 24, 32, 48, 64, 128, 256];
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8"/>
<title>AKG &amp; AKS — Complementary Negative Space Identity Board</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1680px; background: #F6F5F1; color: #242627;
    font-family: "Geist", system-ui, -apple-system, "Segoe UI", sans-serif;
    padding: 40px 48px 48px; display: grid; gap: 24px;
  }
  .mono { font-family: "Geist Mono", ui-monospace, Consolas, monospace; font-variant-numeric: tabular-nums; }
  header {
    display: flex; justify-content: space-between; align-items: flex-end;
    border-bottom: 1px solid #D9D8D3; padding-bottom: 16px;
  }
  header h1 { font-size: 26px; font-weight: 650; letter-spacing: -0.03em; }
  header p { font-size: 13px; color: #454A4C; margin-top: 4px; }
  header .meta { text-align: right; font-size: 11px; color: #616668; letter-spacing: 0.06em; text-transform: uppercase; }
  .section {
    background: #FDFDFB; border: 1px solid #D9D8D3; border-radius: 6px;
    padding: 20px 24px; display: grid; gap: 16px;
  }
  .section--dark { background: #0C0D0E; border-color: #343637; color: #F1F1EE; }
  .section-title {
    font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #616668;
    border-bottom: 1px solid #E9E8E4; padding-bottom: 8px; display: flex; justify-content: space-between;
  }
  .section--dark .section-title { color: #949897; border-bottom-color: #2A2D2F; }
  .row-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; }
  .row-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
  .row-2 { display: grid; grid-template-columns: 1.15fr 1fr; gap: 18px; }
  .card {
    border: 1px solid #E9E8E4; border-radius: 4px; background: #F6F5F1;
    padding: 16px; display: grid; gap: 10px; justify-items: center; text-align: center;
  }
  .card--white { background: #FDFDFB; }
  .card--dark { background: #131517; border-color: #343637; color: #F1F1EE; }
  .card h3 { font-size: 13px; font-weight: 600; }
  .card p { font-size: 11px; color: #616668; line-height: 1.4; }
  .card--dark p { color: #949897; }
  .badge {
    font-size: 10px; padding: 2px 7px; border-radius: 3px; text-transform: uppercase; letter-spacing: 0.06em;
    background: rgba(158, 59, 62, 0.11); color: #9E3B3E; border: 1px solid rgba(158, 59, 62, 0.32);
  }
  .badge--blue { background: rgba(36, 102, 139, 0.1); color: #24668B; border-color: rgba(36, 102, 139, 0.35); }
  .scales-row { display: flex; align-items: flex-end; gap: 22px; flex-wrap: wrap; }
  .scale-box { display: grid; justify-items: center; gap: 6px; }
  .scale-box span { font-size: 10.5px; color: #616668; }
  .section--dark .scale-box span { color: #949897; }
  .swatches { display: grid; grid-template-columns: repeat(6, 1fr); gap: 12px; }
  .swatch { border: 1px solid #D9D8D3; border-radius: 4px; overflow: hidden; background: #FDFDFB; }
  .swatch__chip { height: 46px; }
  .swatch__info { padding: 8px 10px; font-size: 10.5px; display: grid; gap: 2px; }
  .swatch__info strong { font-size: 11px; }
  .swatch__info span { color: #616668; }
  .specs-table { width: 100%; border-collapse: collapse; font-size: 12px; }
  .specs-table th, .specs-table td { text-align: left; padding: 6px 10px; border-bottom: 1px solid #E9E8E4; }
  .specs-table th { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.06em; color: #616668; }
  .navbar-sim {
    display: flex; align-items: center; justify-content: space-between;
    padding: 8px 14px; border-radius: 4px; border: 1px solid #D9D8D3; background: #FDFDFB;
  }
  .navbar-sim--dark { background: #131517; border-color: #343637; color: #F1F1EE; }
  .navbar-brand { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 650; letter-spacing: -0.02em; }
  .navbar-pill { font-size: 10px; padding: 2px 6px; border: 1px solid #D9D8D3; border-radius: 3px; color: #454A4C; }
  .navbar-sim--dark .navbar-pill { border-color: #343637; color: #B4B8B7; }
  .icon-row { display: flex; gap: 16px; align-items: center; justify-content: center; }
  .app-tile {
    width: 64px; height: 64px; border-radius: 14px; background: #0C0D0E; border: 1px solid #343637;
    display: grid; place-items: center;
  }
  .app-tile--light { background: #FDFDFB; border-color: #D9D8D3; }
  footer {
    display: flex; justify-content: space-between; font-size: 11px; color: #616668;
    border-top: 1px solid #D9D8D3; padding-top: 12px;
  }
</style>
</head>
<body>
  <header>
    <div>
      <h1>AKG &amp; AKS — Complementary Negative Space Identity</h1>
      <p>Derivação paramétrica do símbolo AKS a partir do espaço negativo externo da Seção Triádica oficial do AKG (intocada)</p>
    </div>
    <div class="meta mono">
      <div>AKS V0.1.0 · Prancha de Identidade</div>
      <div>Geist · Mineral Red (#9E3B3E / #E5B2B3) · Steel Blue (#24668B / #B5DAF2)</div>
    </div>
  </header>

  <!-- 1. Derivation & Mathematical Construction -->
  <div class="section">
    <div class="section-title mono">
      <span>01 · Processo de Derivação Geométrica &amp; Grid de Construção (S = R − G)</span>
      <span>θ = 59.99° · W = 52.00 u · H_AKG = 41.90 u · g = 3.60 u · h_beam = 6.50 u</span>
    </div>
    <div class="row-2">
      <div class="row-4" style="grid-template-columns: repeat(2, 1fr);">
        <div class="card card--white">
          <span class="badge badge--blue mono">G · AKG Oficial</span>
          ${akgSvg({ wing: "#242627", delta: "#24668B", size: 96 })}
          <h3>Seção Triádica (Original)</h3>
          <p class="mono">52.00 × 41.90 u · 59.99° · g = 3.60 u<br/>Preservado integralmente</p>
        </div>
        <div class="card card--white">
          <span class="badge mono">Proposta A · Dual Complement</span>
          ${aksPropASvg({ fill: "#9E3B3E", size: 96 })}
          <h3>Dual Complement</h3>
          <p class="mono">2 triângulos invertidos · 695.4 u²<br/>Retângulo 52.00 × 41.90 u</p>
        </div>
        <div class="card card--white">
          <span class="badge mono">Proposta B1 · Recomendada</span>
          ${aksPropBSvg({ support: "#242627", beam: "#9E3B3E", size: 96 })}
          <h3>Triadic Structural Complement</h3>
          <p class="mono">2 apoios + 1 viga (6.50 u) · 1033.4 u²<br/>Quadrado exato 52.00 × 52.00 u</p>
        </div>
        <div class="card card--white">
          <span class="badge mono">AKG + AKS · Quadrado 1:1</span>
          <div style="display:flex;gap:12px;">
            ${combinedSquareSvg({ ink: "#242627", akgAccent: "#24668B", aksAccent: "#9E3B3E", size: 84 })}
            ${combinedSquareSvg({ ink: "#242627", akgAccent: "#24668B", aksAccent: "#9E3B3E", chromatic: true, size: 84 })}
          </div>
          <h3>Intertravamento 52 × 52 u</h3>
          <p class="mono">Institucional (esq.) &amp; Cromático (dir.)<br/>Junta contínua g = 3.60 u</p>
        </div>
      </div>
      <div class="card card--white" style="align-content:center;">
        ${constructionGridSvg(260)}
        <table class="specs-table mono">
          <thead><tr><th>Parâmetro</th><th>AKG (Original)</th><th>AKS B1 (Derivado)</th><th>Combinado</th></tr></thead>
          <tbody>
            <tr><td>Envelope W × H</td><td>52.00 × 41.90 u</td><td>52.00 × 44.80 u</td><td>52.00 × 52.00 u (1:1)</td></tr>
            <tr><td>Inclinação diagonal</td><td>59.9907°</td><td>59.9926° (Δ 0.002°)</td><td>Paralelismo exato</td></tr>
            <tr><td>Junta negativa (g)</td><td>3.60 u (vert) / 3.81 u</td><td>3.60 u (horiz &amp; diag)</td><td>Uniforme 3.60 u</td></tr>
            <tr><td>Massa visual (área)</td><td>935.7 u² (3 peças)</td><td>1033.4 u² (3 peças)</td><td>1.104× equilíbrio</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <!-- 2. Optical Variations of Proposal B + Combined Rectangular vs Square -->
  <div class="section">
    <div class="section-title mono">
      <span>02 · Variações Ópticas da Proposta B &amp; Comparação Retangular × Quadrado</span>
      <span>Sem curvas, sombras, gradientes ou elementos decorativos</span>
    </div>
    <div class="row-4">
      <div class="card">
        <span class="badge mono">B1 · Quadrado Exato (Adotada)</span>
        ${aksPropBSvg({ support: "#242627", beam: "#9E3B3E", size: 88, beamH: 6.5 })}
        <h3>h_beam = 6.50 u · W = 52 u</h3>
        <p class="mono">ΔH − g = 10.1 − 3.6 = 6.5 u<br/>Complemento 1:1 sem ajuste óptico</p>
      </div>
      <div class="card">
        <span class="badge mono">B2 · Viga Óptica (+1.1 u)</span>
        ${aksPropBSvg({ support: "#242627", beam: "#9E3B3E", size: 88, beamH: 7.6 })}
        <h3>h_beam = 7.60 u · W = 52 u</h3>
        <p class="mono">Combinado 52 × 53.1 u (0.979)<br/>Desvia +1.1 u do quadrado exato</p>
      </div>
      <div class="card">
        <span class="badge mono">B3 · Viga Esbelta (−1.1 u)</span>
        ${aksPropBSvg({ support: "#242627", beam: "#9E3B3E", size: 88, beamH: 5.4 })}
        <h3>h_beam = 5.40 u · W = 52 u</h3>
        <p class="mono">Combinado 52 × 50.9 u (1.022)<br/>Menor legibilidade abaixo de 24 px</p>
      </div>
      <div class="card">
        <span class="badge mono">B4 · Viga Recuada (Descartada)</span>
        ${aksPropBSvg({ support: "#242627", beam: "#9E3B3E", size: 88, beamH: 6.5, beamX: 10, beamW: 44 })}
        <h3>h_beam = 6.50 u · W = 44 u</h3>
        <p class="mono">Rompe continuidade dos cantos<br/>superiores do quadrado 52 × 52 u</p>
      </div>
    </div>
  </div>

  <!-- 3. Light, Dark, Monochrome & Side-by-Side -->
  <div class="row-2">
    <div class="section">
      <div class="section-title mono"><span>03 · Aplicações Cromáticas, Monocromáticas &amp; Lado a Lado</span><span>Fundo Claro &amp; Escuro</span></div>
      <div class="row-4" style="grid-template-columns: repeat(3, 1fr);">
        <div class="card card--white">
          ${combinedRectSvg({ wing: "#242627", akgAccent: "#24668B", aksFill: "#9E3B3E", size: 72 })}
          <p class="mono">Combinado Retangular (A)</p>
        </div>
        <div class="card card--white">
          ${combinedSquareSvg({ ink: "#242627", akgAccent: "#242627", aksAccent: "#242627", size: 72 })}
          <p class="mono">Mono Preto (Combinado)</p>
        </div>
        <div class="card card--dark">
          ${combinedSquareSvg({ ink: "#F1F1EE", akgAccent: "#F1F1EE", aksAccent: "#F1F1EE", size: 72 })}
          <p class="mono">Mono Branco (Combinado)</p>
        </div>
        <div class="card card--white">
          ${aksPropBSvg({ support: "#242627", beam: "#242627", size: 68 })}
          <p class="mono">AKS Mono Preto</p>
        </div>
        <div class="card card--dark">
          ${aksPropBSvg({ support: "#F1F1EE", beam: "#F1F1EE", size: 68 })}
          <p class="mono">AKS Mono Branco</p>
        </div>
        <div class="card card--dark">
          ${aksPropBSvg({ support: "#F1F1EE", beam: "#E5B2B3", size: 68 })}
          <p class="mono">AKS Cor Escuro</p>
        </div>
      </div>
      <!-- Side by Side Lockup -->
      <div style="display:flex;align-items:center;justify-content:center;gap:28px;padding:12px;border:1px solid #E9E8E4;border-radius:4px;background:#F6F5F1;">
        <div style="display:flex;align-items:center;gap:10px;">
          ${akgSvg({ wing: "#242627", delta: "#24668B", size: 32 })}
          <div><strong style="font-size:18px;letter-spacing:-0.025em;">AKG</strong><div class="mono" style="font-size:10px;color:#616668;">Architecture, Knowledge &amp; Geometry</div></div>
        </div>
        <div style="width:1px;height:30px;background:#D9D8D3;"></div>
        <div style="display:flex;align-items:center;gap:10px;">
          ${aksPropBSvg({ support: "#242627", beam: "#9E3B3E", size: 32 })}
          <div><strong style="font-size:18px;letter-spacing:-0.025em;">AKS</strong><div class="mono" style="font-size:10px;color:#616668;">Architecture, Knowledge &amp; Structures</div></div>
        </div>
      </div>
    </div>

    <div class="section">
      <div class="section-title mono"><span>04 · Paleta Cromática &amp; Aplicações em Interface</span><span>Derivado do Cubo X (#B54B4D / #CE9999)</span></div>
      <div class="swatches mono">
        <div class="swatch"><div class="swatch__chip" style="background:#24668B;"></div><div class="swatch__info"><strong>AKG Light</strong><span>#24668B · 6.16:1</span></div></div>
        <div class="swatch"><div class="swatch__chip" style="background:#B5DAF2;"></div><div class="swatch__info"><strong>AKG Dark</strong><span>#B5DAF2 · 12.0:1</span></div></div>
        <div class="swatch"><div class="swatch__chip" style="background:#B54B4D;"></div><div class="swatch__info"><strong>Cube X Orig.</strong><span>#B54B4D · Base</span></div></div>
        <div class="swatch"><div class="swatch__chip" style="background:#9E3B3E;"></div><div class="swatch__info"><strong>AKS Light</strong><span>#9E3B3E · 6.55:1</span></div></div>
        <div class="swatch"><div class="swatch__chip" style="background:#E5B2B3;"></div><div class="swatch__info"><strong>AKS Dark</strong><span>#E5B2B3 · 9.54:1</span></div></div>
        <div class="swatch"><div class="swatch__chip" style="background:#C81E1E;"></div><div class="swatch__info"><strong>Error Sem.</strong><span>#C81E1E · Distinto</span></div></div>
      </div>
      <!-- Desktop & Mobile Navbars + App Icons -->
      <div style="display:grid;gap:10px;">
        <div class="navbar-sim">
          <div class="navbar-brand">${aksPropBSvg({ support: "#242627", beam: "#9E3B3E", size: 18 })}<span>AKS</span><span class="mono" style="font-size:11px;color:#616668;font-weight:400;">| StructuralFrame_IFC4.ifc</span></div>
          <div style="display:flex;gap:6px;" class="mono"><span class="navbar-pill">IFC4</span><span class="navbar-pill">Physical</span><span class="navbar-pill">PT</span><span class="navbar-pill">Claro</span></div>
        </div>
        <div class="navbar-sim navbar-sim--dark">
          <div class="navbar-brand">${aksPropBSvg({ support: "#F1F1EE", beam: "#E5B2B3", size: 18 })}<span>AKS</span><span class="mono" style="font-size:11px;color:#949897;font-weight:400;">| Mobile Navbar</span></div>
          <div style="display:flex;gap:6px;" class="mono"><span class="navbar-pill">IFC</span><span class="navbar-pill">Escuro</span></div>
        </div>
        <div class="icon-row">
          <div class="scale-box"><div class="app-tile app-tile--light" style="width:36px;height:36px;border-radius:6px;">${aksPropBSvg({ support: "#242627", beam: "#9E3B3E", size: 16, opticalSmall: true })}</div><span class="mono">Favicon 16px</span></div>
          <div class="scale-box"><div class="app-tile app-tile--light" style="width:44px;height:44px;border-radius:8px;">${aksPropBSvg({ support: "#242627", beam: "#9E3B3E", size: 28 })}</div><span class="mono">Light Tile</span></div>
          <div class="scale-box"><div class="app-tile">${aksPropBSvg({ support: "#F1F1EE", beam: "#E5B2B3", size: 42 })}</div><span class="mono">PWA / Apple Icon</span></div>
          <div class="scale-box"><div class="app-tile" style="border-radius:50%;">${aksPropBSvg({ support: "#F1F1EE", beam: "#E5B2B3", size: 38 })}</div><span class="mono">Adaptive Safe</span></div>
        </div>
      </div>
    </div>
  </div>

  <!-- 4. Scale Legibility Tests (16, 24, 32, 48, 64, 128, 256 px) -->
  <div class="section">
    <div class="section-title mono"><span>05 · Teste de Legibilidade em Escalas (16 · 24 · 32 · 48 · 64 · 128 · 256 px) · Tema Claro</span><span>Proposta B1 (Optical 16px + Padrão)</span></div>
    <div class="scales-row">
      ${scales.map((s) => `<div class="scale-box">${aksPropBSvg({ support: "#242627", beam: "#9E3B3E", size: s, opticalSmall: s <= 16 })}<span class="mono">${s} px</span></div>`).join("")}
    </div>
  </div>

  <div class="section section--dark">
    <div class="section-title mono"><span>06 · Teste de Legibilidade em Escalas (16 · 24 · 32 · 48 · 64 · 128 · 256 px) · Tema Escuro</span><span>#0C0D0E · #F1F1EE + #E5B2B3</span></div>
    <div class="scales-row">
      ${scales.map((s) => `<div class="scale-box">${aksPropBSvg({ support: "#F1F1EE", beam: "#E5B2B3", size: s, opticalSmall: s <= 16 })}<span class="mono">${s} px</span></div>`).join("")}
    </div>
  </div>

  <footer class="mono">
    <span>AK Ecosystem — AKG (Architecture, Knowledge &amp; Geometry) · AKS (Architecture, Knowledge &amp; Structures)</span>
    <span>Wordmark definitiva reservada a Fernando Braga · Tipografia temporária: Geist</span>
  </footer>
</body>
</html>`;
}

function encodeIco(images) {
  const count = images.length;
  const header = Buffer.alloc(6 + count * 16);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);

  let offset = header.length;
  for (let i = 0; i < count; i++) {
    const { size, png } = images[i];
    const dir = 6 + i * 16;
    header[dir] = size >= 256 ? 0 : size;
    header[dir + 1] = size >= 256 ? 0 : size;
    header[dir + 2] = 0;
    header[dir + 3] = 0;
    header.writeUInt16LE(1, dir + 4);
    header.writeUInt16LE(32, dir + 6);
    header.writeUInt32LE(png.length, dir + 8);
    header.writeUInt32LE(offset, dir + 12);
    offset += png.length;
  }

  return Buffer.concat([header, ...images.map((item) => item.png)]);
}

async function renderHtmlPng(page, width, height, html, { omitBackground = false, fullPage = false } = {}) {
  await page.setViewportSize({ width, height });
  await page.setContent(html, { waitUntil: "load" });
  return page.screenshot({ type: "png", omitBackground, fullPage });
}

await mkdir(path.join(appDir, "app"), { recursive: true });
await mkdir(path.join(appDir, "public", "icons"), { recursive: true });
await mkdir(path.join(appDir, "public", "brand"), { recursive: true });
await mkdir(path.join(rootDir, "docs", "brand"), { recursive: true });

// Always write the self-contained interactive HTML board
const boardHtml = buildPresentationBoardHtml();
await writeFile(path.join(rootDir, "docs", "brand", "ak-ecosystem-identity-board.html"), boardHtml, "utf8");

if (process.argv.includes("--html-only")) {
  console.log("Generated docs/brand/ak-ecosystem-identity-board.html");
  process.exit(0);
}

const { chromium } = await import("playwright");
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome",
  args: ["--use-gl=angle", "--use-angle=swiftshader"],
});

try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });

  const iconHtml = (size, bg, support, beam, padRatio = 0.14, opticalSmall = false) => {
    const inner = Math.round(size * (1 - padRatio * 2));
    return `<!doctype html><html><body style="margin:0;width:${size}px;height:${size}px;display:grid;place-items:center;background:${bg};">
      ${aksPropBSvg({ support, beam, opticalSmall, size: inner })}
    </body></html>`;
  };

  // Multi-size AKS favicon (16, 32, 48 px)
  const png16 = await renderHtmlPng(page, 16, 16, iconHtml(16, "transparent", "#242627", "#9E3B3E", 0, true), { omitBackground: true });
  const png32 = await renderHtmlPng(page, 32, 32, iconHtml(32, "transparent", "#242627", "#9E3B3E", 0.04, false), { omitBackground: true });
  const png48 = await renderHtmlPng(page, 48, 48, iconHtml(48, "transparent", "#242627", "#9E3B3E", 0.04, false), { omitBackground: true });
  const ico = encodeIco([
    { size: 16, png: png16 },
    { size: 32, png: png32 },
    { size: 48, png: png48 },
  ]);

  // Apple touch icon (180x180) and PWA icons (192x192, 512x512) on studio dark #0C0D0E
  const apple180 = await renderHtmlPng(page, 180, 180, iconHtml(180, "#0C0D0E", "#F1F1EE", "#E5B2B3", 0.16, false));
  const png192 = await renderHtmlPng(page, 192, 192, iconHtml(192, "#0C0D0E", "#F1F1EE", "#E5B2B3", 0.16, false));
  const png512 = await renderHtmlPng(page, 512, 512, iconHtml(512, "#0C0D0E", "#F1F1EE", "#E5B2B3", 0.16, false));

  // Official AKS Open Graph card (1200x630)
  const ogHtml = `<!doctype html><html><head><style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 1200px; height: 630px; background: #0C0D0E; color: #F1F1EE;
      font-family: "Geist", system-ui, -apple-system, "Segoe UI", sans-serif;
      display: grid; grid-template-columns: 440px 1fr; position: relative; overflow: hidden;
    }
    .grid {
      position: absolute; inset: 0;
      background-image: linear-gradient(to right, rgba(241,241,238,0.045) 1px, transparent 1px),
                        linear-gradient(to bottom, rgba(241,241,238,0.045) 1px, transparent 1px);
      background-size: 60px 60px; pointer-events: none;
    }
    .frame { position: absolute; inset: 28px; border: 1px solid rgba(241,241,238,0.14); pointer-events: none; }
    .left {
      position: relative; z-index: 1; display: grid; place-items: center;
      border-right: 1px solid rgba(241,241,238,0.12); margin: 28px 0 28px 28px;
    }
    .right {
      position: relative; z-index: 1; display: flex; flex-direction: column; justify-content: center;
      padding: 64px 72px 64px 60px; gap: 20px;
    }
    .eyebrow {
      font-family: "Geist Mono", ui-monospace, Consolas, monospace;
      font-size: 14px; letter-spacing: 0.11em; text-transform: uppercase; color: #E5B2B3;
    }
    h1 { font-size: 96px; font-weight: 650; letter-spacing: -0.055em; line-height: 0.94; color: #F1F1EE; }
    .pos { font-size: 26px; font-weight: 500; color: #E2E4E3; letter-spacing: -0.02em; }
    .motto {
      margin-top: 18px; padding-top: 18px; border-top: 1px solid rgba(241,241,238,0.14);
      font-family: "Geist Mono", ui-monospace, Consolas, monospace;
      font-size: 15px; color: #949897; display: flex; justify-content: space-between;
    }
    .formats { color: #E5B2B3; }
  </style></head><body>
    <div class="grid"></div>
    <div class="frame"></div>
    <div class="left">${aksPropBSvg({ support: "#F1F1EE", beam: "#E5B2B3", size: 224 })}</div>
    <div class="right">
      <p class="eyebrow">Architecture, Knowledge &amp; Structures</p>
      <h1>AKS</h1>
      <p class="pos">Structural inspection &amp; analytical preparation for OpenBIM IFC.</p>
      <div class="motto">
        <span>AK Ecosystem · V0.1.0 Foundation</span>
        <span class="formats">IFC2x3 · IFC4 · IFC4.3</span>
      </div>
    </div>
  </body></html>`;
  const ogPng = await renderHtmlPng(page, 1200, 630, ogHtml);

  // Full Presentation Board PNG
  const boardPng = await renderHtmlPng(page, 1680, 1400, boardHtml, { fullPage: true });

  await writeFile(path.join(appDir, "app", "favicon.ico"), ico);
  await writeFile(path.join(appDir, "app", "apple-icon.png"), apple180);
  await writeFile(path.join(appDir, "public", "icons", "icon-192.png"), png192);
  await writeFile(path.join(appDir, "public", "icons", "icon-512.png"), png512);
  await writeFile(path.join(appDir, "public", "brand", "aks-og.png"), ogPng);
  await writeFile(path.join(rootDir, "docs", "brand", "ak-ecosystem-identity-board.png"), boardPng);

  console.log("Generated official AKS raster icons, aks-og.png, and ak-ecosystem-identity-board.png");
} finally {
  await browser.close();
}
