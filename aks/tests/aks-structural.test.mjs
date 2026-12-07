import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import * as WebIfc from "web-ifc";
import { defaultImportLimits, ImportError } from "../src/lib/akg/import.ts";
import { modelImportRegistry } from "../src/lib/geogen/importers/akg-gltf.ts";
import { extractIfc } from "../src/lib/geogen/importers/ifc/extract.ts";
import { indexIfc } from "../src/lib/geogen/importers/ifc/index.ts";
import { buildIfcScene } from "../src/lib/geogen/importers/ifc/scene.ts";
import { buildStructuralExplorer } from "../src/lib/aks/structural-explorer.ts";
import { buildAnalyticalDataInventory } from "../src/lib/aks/analytical-inventory.ts";
import { buildGeometryDiagnostics } from "../src/lib/aks/geometry-diagnostics.ts";
import { RESULTS_MODEL_PLACEHOLDER } from "../src/lib/aks/contracts.ts";
import { modelFilePattern } from "../src/features/viewer/state/local-model-file.ts";

const appDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const rootDir = path.resolve(appDir, "..");

async function openWebIfc() {
  const api = new WebIfc.IfcAPI();
  api.SetWasmPath(path.join(appDir, "node_modules", "web-ifc") + path.sep, true);
  await api.Init();
  return api;
}

test("AKS accepts IFC exclusively and rejects GLB, glTF, 3DM, and SKP", async () => {
  assert.equal(modelFilePattern.test("structure.ifc"), true);
  assert.equal(modelFilePattern.test("STRUCTURE.IFC"), true);
  assert.equal(modelFilePattern.test("model.glb"), false);
  assert.equal(modelFilePattern.test("model.gltf"), false);
  assert.equal(modelFilePattern.test("model.3dm"), false);
  assert.equal(modelFilePattern.test("model.skp"), false);

  // Verify registry rejects GLB magic bytes with UNSUPPORTED_FORMAT
  const glbHeader = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0]).buffer;
  await assert.rejects(
    () => modelImportRegistry.open({ name: "sample.glb", bytes: glbHeader }),
    (err) => err instanceof ImportError && err.code === "UNSUPPORTED_FORMAT"
  );

  // Verify registry rejects 3DM header with UNSUPPORTED_FORMAT
  const rhinoBytes = new TextEncoder().encode("3D Geometry File Format 80").buffer;
  await assert.rejects(
    () => modelImportRegistry.open({ name: "sample.3dm", bytes: rhinoBytes }),
    (err) => err instanceof ImportError && err.code === "UNSUPPORTED_FORMAT"
  );
});

test("AKG original SVG is preserved verbatim and AKS Triadic Structural Complement forms exact 52x52 square", async () => {
  const akgRef = await readFile(path.join(rootDir, "brand", "reference", "akg-original.svg"), "utf8");
  assert.match(akgRef, /30\.2,10\.1 6,52 20\.2,52 30\.2,34\.7/);
  assert.match(akgRef, /33\.8,10\.1 33\.8,34\.7 43\.8,52 58,52/);
  assert.match(akgRef, /32,39\.2 24\.6,52 39\.4,52/);

  const combinedSq = await readFile(path.join(rootDir, "brand", "ecosystem", "combined-square.svg"), "utf8");
  assert.match(combinedSq, /30\.2,10\.1 6,52 20\.2,52 30\.2,34\.7/);
  assert.match(combinedSq, /x="6" y="6" width="52" height="6\.5"/);
  assert.match(combinedSq, /6,16\.1 26\.04,16\.1 6,50\.8/);
  assert.match(combinedSq, /37\.96,16\.1 58,16\.1 58,50\.8/);
});

test("Structural Information Explorer, Analytical Data Inventory, and Geometry Diagnostics on synthetic IFC4 frame", async () => {
  const bytes = (await readFile(path.join(appDir, "public", "samples", "aks-structural-frame.ifc"))).buffer;
  const api = await openWebIfc();
  const { document } = extractIfc(api, WebIfc, bytes, defaultImportLimits);
  const scene = await buildIfcScene(document, "aks-structural-frame.ifc", null);
  try {
    const explorer = buildStructuralExplorer({
      index: scene.ifc.index,
      expressToComponent: scene.ifc.expressToComponent,
    });
    assert.equal(explorer.totalCandidates, 13); // 4 columns + 4 beams + 4 footings + 1 slab
    assert.equal(explorer.declaredStructural, 9); // 4 columns + 4 beams + 1 slab explicitly declare LoadBearing=true
    assert.equal(explorer.undeclaredLoadBearing, 4); // 4 footings intentionally have undeclared LoadBearing
    assert.equal(explorer.withMaterial, 13);
    assert.equal(explorer.withProfile, 8); // 4 RC columns (COL-400x400) + 4 steel beams (IPE-300)
    assert.equal(explorer.withQuantities, 6); // 4 columns + 2 primary beams

    const beam = explorer.elements.find((e) => e.name === "B1-X");
    assert.ok(beam);
    assert.equal(beam.loadBearing, "declared-structural");
    assert.ok(beam.materials.includes("Structural Steel S355"));
    assert.ok(beam.profiles.some((p) => p.name === "IPE-300" && p.dimensions.OverallDepth === 0.3));

    const inventory = buildAnalyticalDataInventory({
      scope: scene.data.scope,
      schema: scene.ifc.schema,
      index: scene.ifc.index,
    });
    assert.equal(inventory.status, "structured-analytical");
    assert.equal(inventory.solverReady, false); // Never solver-ready in V0.1.0
    assert.ok(inventory.totalAnalyticalEntities >= 10);
    assert.ok(inventory.totalAnalyticalRelationships >= 3);
    assert.ok(inventory.missingCategories.includes("resultGroup"));
    assert.equal(RESULTS_MODEL_PLACEHOLDER.status, "unimplemented-v0.1");

    const diag = buildGeometryDiagnostics(scene);
    assert.ok(diag);
    assert.equal(diag.schema, "IFC4");
    assert.equal(diag.lengthUnitConfirmed, true);
    assert.equal(diag.renderedProducts, 13);
    assert.equal(diag.failedProducts, 0);
  } finally {
    scene.dispose();
  }
});

test("Analytical Data Inventory classifies physical-only IFC accurately", () => {
  const index = indexIfc({
    entities: [
      {
        expressId: 1,
        className: "IfcColumn",
        globalId: "1ColOnly00000000000001",
        name: "C1",
        attributes: {},
        kind: "product",
        representation: 10,
        placement: 5,
      },
    ],
    edges: [],
    sets: [],
  });
  const inv = buildAnalyticalDataInventory({
    scope: { projectId: "p", modelId: "m", revisionId: null },
    schema: "IFC4",
    index,
  });
  assert.equal(inv.status, "physical-only");
  assert.equal(inv.solverReady, false);
  assert.equal(inv.totalAnalyticalEntities, 0);
});
