import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  milestonesByPhase,
  ROADMAP_META,
  ROADMAP_MILESTONES,
  ROADMAP_PHASES,
  ROADMAP_STATUS_LABELS,
} from "../src/lib/aks/roadmap.ts";

const repoRoot = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));

test("Roadmap structured data stays 1:1 synchronized with ROADMAP.md", () => {
  const markdown = readFileSync(path.join(repoRoot, "ROADMAP.md"), "utf8");
  const expectedMilestones = [
    ["V0.1.0", "Foundation & Structural Workspace"],
    ["V0.2.0", "Unified Structural Analytical Core"],
    ["V0.3.0", "Structural Modeler"],
    ["V0.3.1", "Section Engine"],
    ["V0.3.2", "Custom Sections"],
    ["V0.3.3", "Material Engine"],
    ["V0.3.4", "Loads & Supports"],
    ["V0.3.5", "Dual View System"],
    ["V0.4.0", "Structural Validation Engine"],
    ["V0.4.1", "Connectivity & Stability Engine"],
    ["V0.4.2", "Analytical Surface Core"],
    ["V0.4.3", "Load Transfer Engine"],
    ["V0.4.4", "Discretization & Mesh Engine"],
    ["V0.4.5", "Solver Interface & Readiness"],
    ["V0.5.0", "Linear Static Solver: 3D Frame"],
    ["V0.5.1", "Solver Benchmarking & Numerical Stability"],
    ["V0.5.2", "Multiple Load Cases & Combinations"],
    ["V0.5.3", "Solver Performance & Sparse Matrices"],
    ["V0.5.4", "Experimental Plate Solver"],
    ["V0.5.5", "Experimental Coupled Frame & Plate Solver"],
    ["V0.6.0", "Structural Results Core"],
    ["V0.6.1", "Axial, Shear & Moment Diagrams"],
    ["V0.6.2", "Deformed Shape & Displacements"],
    ["V0.6.3", "Surface Results & Contour Maps"],
    ["V0.6.4", "Load Combination Envelopes"],
    ["V0.6.5", "Structural Analysis Reports"],
    ["V0.7.0", "Advanced Surface & FEM Engine"],
    ["V0.7.1", "MEP Federation"],
    ["V0.7.2", "Structural Openings"],
    ["V0.7.3", "Opening Analysis & Verification"],
    ["V0.7.4", "Intelligent MEP Resolution"],
    ["V0.7.5", "Ribbed & Orthotropic Slabs"],
    ["V0.7.6", "Flat Slabs & Variable Thickness"],
    ["V0.7.7", "Foundation Surfaces & Elastic Supports"],
    ["V0.7.8", "Curved Shells"],
    ["V0.8.0", "IFC & BCF Interoperability"],
    ["V0.9.0", "Validation & Benchmarking"],
    ["V1.0.0", "First Stable Release"],
    ["Long-Term", "Structural Design Engine"],
  ];

  assert.equal(ROADMAP_MILESTONES.length, expectedMilestones.length);
  assert.equal(ROADMAP_PHASES.length, 6);
  const app = JSON.parse(readFileSync(path.join(repoRoot, "aks/package.json"), "utf8"));
  assert.equal(ROADMAP_META.currentVersion, "V" + app.version);
  assert.equal(ROADMAP_META.nextVersion, "V0.4.4");
  assert.equal(ROADMAP_MILESTONES.find(({ id }) => id === "v0.3.5").status, "implemented");
  assert.equal(ROADMAP_MILESTONES.find(({ id }) => id === "v0.4.0").status, "implemented");
  assert.equal(ROADMAP_MILESTONES.find(({ id }) => id === "v0.4.1").status, "implemented");
  assert.equal(ROADMAP_MILESTONES.find(({ id }) => id === "v0.4.2").status, "implemented");
  assert.equal(ROADMAP_MILESTONES.find(({ id }) => id === "v0.4.3").status, "implemented");
  assert.equal(ROADMAP_MILESTONES.find(({ id }) => id === ROADMAP_META.currentMilestoneId).status, "implemented");
  for (const futureId of ["v0.4.4", "v0.4.5", "v0.5.0", "v0.7.1", "v0.7.2", "v0.7.3", "v0.7.4", "v1.0.0", "v1.x-design"]) {
    assert.equal(ROADMAP_MILESTONES.find(({ id }) => id === futureId).status, "planned");
  }
  assert.match(markdown, /^- \*\*Etapa atual:\*\* `V0\.4\.3`/m);

  let lastMarkdownPos = -1;
  for (let i = 0; i < expectedMilestones.length; i++) {
    const [version, name] = expectedMilestones[i];
    const item = ROADMAP_MILESTONES[i];
    assert.equal(item.version, version);
    assert.equal(item.name, name);
    const heading = `### ${version} — ${name}`;
    const pos = markdown.indexOf(heading);
    assert.ok(pos > lastMarkdownPos, `Missing or out-of-order heading in ROADMAP.md: ${heading}`);
    lastMarkdownPos = pos;
  }

  for (const phase of ROADMAP_PHASES) {
    assert.ok(markdown.includes(`## ${phase.order}. ${phase.name.en}`), `Missing phase heading: ${phase.name.en}`);
  }
});

test("Roadmap dependencies form a valid DAG, locales are complete, and no fake dates/percentages exist", () => {
  const seen = new Set();
  const locales = ["pt-BR", "en", "fr"];
  for (const milestone of ROADMAP_MILESTONES) {
    assert.ok(!seen.has(milestone.id), `Duplicate milestone id: ${milestone.id}`);
    for (const dep of milestone.dependencies) {
      assert.ok(seen.has(dep), `Milestone ${milestone.id} depends on unknown or later milestone ${dep}`);
    }
    seen.add(milestone.id);
    for (const loc of locales) {
      assert.ok(milestone.description[loc].trim().length > 0);
      assert.ok(!/\b202[6-9]\b|\bQ[1-4]\b|\d+%/.test(milestone.description[loc]), `Fake date/percentage in ${milestone.id}`);
      assert.ok(milestone.deliverables.length > 0);
      for (const del of milestone.deliverables) {
        assert.ok(del[loc].trim().length > 0);
      }
      for (const lim of milestone.limitations) {
        assert.ok(lim[loc].trim().length > 0);
      }
    }
    for (const ref of milestone.docs) {
      assert.ok(ref.href.startsWith("https://github.com/febragga/aks/blob/main/"));
      assert.ok(existsSync(path.join(repoRoot, ref.repoPath)), `Broken roadmap doc reference: ${ref.repoPath}`);
    }
  }
  for (const status of Object.values(ROADMAP_STATUS_LABELS)) {
    for (const loc of locales) assert.ok(status[loc].trim().length > 0);
  }
  const grouped = milestonesByPhase();
  assert.equal(grouped.reduce((sum, g) => sum + g.milestones.length, 0), ROADMAP_MILESTONES.length);
});
