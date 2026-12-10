import { mkdir, readFile, writeFile } from "node:fs/promises";
import { structuralExample } from "../src/lib/aks/structural/examples.ts";
import { loadExample } from "../src/lib/aks/structural/loads/examples.ts";
import { deserializeStructuralProject, serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";

const destination = new URL("../examples/dual-view/", import.meta.url);
await mkdir(destination, { recursive: true });
async function write(name, project) {
  const text = serializeStructuralProject(project);
  deserializeStructuralProject(text);
  await writeFile(new URL(name + ".aks.json", destination), text + "\n");
}

const spatial = loadExample("space-frame", "Synthetic spatial frame");
await write("spatial-frame", spatial);
const frame = spatial.models[0];
const axis = Math.SQRT1_2;
const offset = { ...frame, label: "Clear span and eccentric offset", members: frame.members.map((member, index) => index === 0
  ? { ...member, endOffsetsM: { start: [0, 0, .25], end: [0, 0, -.5] } }
  : index === 1 ? { ...member, endOffsetsM: { start: [0, .2, 0] } } : member),
supports: frame.supports.map((support, index) => index === 0 ? { ...support,
  frame: { origin: [0, 0, 0], x: [axis, 0, axis], y: [0, 1, 0], z: [-axis, 0, axis], basis: "declared" } } : support) };
await write("offset-structure", { ...spatial, name: offset.label, models: [offset] });

const asymmetric = structuralExample("disconnected", "Reflected asymmetric section", true, true);
const model = asymmetric.models[0];
await write("reflected-asymmetric", { ...asymmetric, models: [{ ...model, members: model.members.map((member, index) => ({
  ...member, sectionRotationRad: Math.PI / 4, sectionReflected: index === 0,
})) }] });

const dense = loadExample("combined", "Overlapping distributed load labels");
const denseModel = dense.models[0];
const distributed = denseModel.loads.find((entry) => entry.action.type === "line");
await write("dense-load-case", { ...dense, models: [{ ...denseModel, loads: [
  ...denseModel.loads, ...Array.from({ length: 100 }, (_, index) => ({ ...distributed, id: `Q-${index + 1}`, label: `Q ${index + 1}`,
    action: { ...distributed.action, forceNPerM: [0, 0, -1000 - 35 * index] } })),
] }] });

const original = await readFile(new URL("../public/samples/aks-analytical-frame.ifc", import.meta.url), "utf8");
const disagreement = original.replace("(#84,#88,#92,#96),#39", "(#88,#92,#96),#39")
  .replace("(#65,#66,#67,#68,#106),#30", "(#65,#66,#67,#68,#84,#106),#30")
  .replace("#76=IFCPRODUCTDEFINITIONSHAPE($,$,(#75));", "#76=IFCPRODUCTDEFINITIONSHAPE($,$,(#75,#239));")
  .replace(/ENDSEC;\s*END-ISO-10303-21;/, [
    "#235=IFCRELASSOCIATESMATERIAL('1AnMt20000000000000002',#5,$,$,(#226),#31);",
    "#236=IFCCARTESIANPOINT((0.,0.2,0.));",
    "#237=IFCCARTESIANPOINT((6.,0.2,0.));",
    "#238=IFCPOLYLINE((#236,#237));",
    "#239=IFCSHAPEREPRESENTATION(#17,'Axis','Curve3D',(#238));",
    "ENDSEC;", "END-ISO-10303-21;",
  ].join("\n"));
await writeFile(new URL("material-axis-mismatch.ifc", destination), disagreement);
