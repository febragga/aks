import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { demos } from "./dxf-fixtures.mjs";
import { inspectDxf } from "../src/lib/aks/structural/sections/dxf-parser.ts";
import { buildCustomSectionFromDxf, reconstructDxfSection } from "../src/lib/aks/structural/sections/dxf-import.ts";
import { structuralExample } from "../src/lib/aks/structural/examples.ts";
import { runStructuralTransaction } from "../src/lib/aks/structural/commands.ts";
import { serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";

const output = new URL("../examples/custom-sections/",import.meta.url);
await mkdir(output,{recursive:true});
for (const [name, text] of Object.entries(demos)) await writeFile(new URL(name,output),text);
const project = structuralExample("spatial","Estrutura espacial · exemplo educacional");
const model = project.models[0];
const names = ["hollow-section.dxf","custom-profile.dxf","asymmetric.dxf"];
const commands = [];
for (const [i,name] of names.entries()) {
  const source = inspectDxf(new TextEncoder().encode(demos[name]),name);
  assert.ok(source.ok);
  const result = reconstructDxfSection(source.value,{unit:"mm",layers:source.value.layers});
  const section = buildCustomSectionFromDxf(result,"dxf-educational-"+i,name.replace(".dxf",""));
  assert.ok(section);
  commands.push({type:"create-section",section},
    {type:"assign-section",sectionId:section.id,memberIds:model.members.filter((_,j) => j % names.length === i).map(({id}) => id)});
}
const saved = runStructuralTransaction(project,model.id,commands);
assert.ok(saved.ok);
await writeFile(new URL("spatial-structure.aks.json",output),serializeStructuralProject(saved.project));
