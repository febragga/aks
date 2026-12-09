import { mkdir, writeFile } from "node:fs/promises";
import { loadExample, loadExampleIds } from "../src/lib/aks/structural/loads/examples.ts";
import { serializeStructuralProject } from "../src/lib/aks/structural/serialization.ts";

const directory = new URL("../test-results/v034/examples/", import.meta.url);
await mkdir(directory, { recursive: true });
await Promise.all(loadExampleIds.map((id) => writeFile(new URL(id + ".aks.json", directory),
  serializeStructuralProject(loadExample(id, id)))));
console.log(loadExampleIds.length + " native projects exported to " + directory.pathname);
