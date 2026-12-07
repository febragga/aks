import type { Capability, CapabilityStatus, ModelCapabilities } from "../../../lib/akg/model";
import type { ViewerSceneGraph } from "../../../lib/geogen/domain/model";
import type { InspectionTool } from "./inspection-store";
import type { InputType, ToolMode } from "./interaction-store";

export type Workspace = "explore" | "structural" | "analytical" | "bim" | "inspect";
type Category = "physical" | "structural" | "analytical";
type Context = { graph: ViewerSceneGraph | null; capabilities: ModelCapabilities | null };
const inputs: readonly InputType[] = ["mouse", "touch", "pen", "keyboard", "interface"];
const pointerInputs: readonly InputType[] = ["mouse", "touch", "pen", "interface"];
const has = (status: CapabilityStatus | undefined) => status === "available" || status === "partial" || status === "derived";
const provided = (context: Context, key: Capability) => has(context.capabilities?.[key]);
const metric = (graph: ViewerSceneGraph | null) =>
  Boolean(graph && graph.sourceUnit && !["None", "Unset", "CustomUnits", "Desconhecida"].includes(graph.sourceUnit));

export function precisionAvailable(graph: ViewerSceneGraph, capabilities: ModelCapabilities) {
  return has(capabilities.measurement) || (metric(graph) && (has(capabilities.curves) || has(capabilities.points)));
}

const workspaces: Record<Workspace, { category: Category; required: readonly Capability[]; available: (ctx: Context) => boolean }> = {
  explore: { category: "physical", required: [], available: () => true },
  structural: { category: "structural", required: ["bimClassification"], available: (ctx) => provided(ctx, "bimClassification") },
  analytical: { category: "analytical", required: ["bimClassification"], available: (ctx) => provided(ctx, "bimClassification") },
  bim: { category: "structural", required: ["bimClassification"], available: (ctx) => provided(ctx, "bimClassification") },
  inspect: { category: "physical", required: [], available: ({ graph }) => Boolean(graph) },
};

export function describeWorkspace(id: Workspace, graph: ViewerSceneGraph | null, capabilities: ModelCapabilities | null) {
  const item = workspaces[id];
  const available = item.available({ graph, capabilities });
  return {
    id,
    category: item.category,
    requiredCapabilities: item.required,
    available,
    disabledReason: available ? null : "O modelo IFC não oferece os dados necessários.",
    command: { type: "set-workspace", id } as const,
  };
}

const tools: readonly {
  id: string;
  workspaceId: Workspace;
  category: Category;
  required: readonly Capability[];
  mode: ToolMode;
  command: InspectionTool | "open-panel";
  inputs: readonly InputType[];
}[] = [
  { id: "navigate", workspaceId: "explore", category: "physical", required: [], mode: "navigate", command: "navigate", inputs },
  { id: "select", workspaceId: "explore", category: "physical", required: ["geometry"], mode: "select", command: "selection", inputs },
  { id: "box-select", workspaceId: "explore", category: "physical", required: ["geometry"], mode: "box-select", command: "box", inputs },
  { id: "section", workspaceId: "inspect", category: "physical", required: ["sectioning"], mode: "section", command: "sections", inputs },
  { id: "measure", workspaceId: "inspect", category: "physical", required: ["measurement"], mode: "measure", command: "measure", inputs: pointerInputs },
  { id: "precision", workspaceId: "inspect", category: "physical", required: [], mode: "measure", command: "precision", inputs: pointerInputs },
  { id: "markup", workspaceId: "explore", category: "physical", required: [], mode: "markup", command: "markup", inputs: pointerInputs },
  { id: "capture", workspaceId: "inspect", category: "physical", required: ["geometry"], mode: "capture", command: "capture", inputs },
  { id: "structural-info", workspaceId: "structural", category: "structural", required: ["bimClassification"], mode: "select", command: "open-panel", inputs },
  { id: "analytical-inventory", workspaceId: "analytical", category: "analytical", required: ["bimClassification"], mode: "select", command: "open-panel", inputs },
  { id: "bim-properties", workspaceId: "bim", category: "structural", required: ["bimClassification"], mode: "select", command: "open-panel", inputs },
];

export function describeTools(graph: ViewerSceneGraph | null, capabilities: ModelCapabilities | null, active: InspectionTool) {
  return tools.map(({ required, ...item }) => {
    const workspace = describeWorkspace(item.workspaceId, graph, capabilities);
    const available =
      workspace.available &&
      required.every((key) => has(capabilities?.[key])) &&
      (item.id !== "precision" || Boolean(graph && capabilities && precisionAvailable(graph, capabilities)));
    return {
      ...item,
      requiredCapabilities: required,
      available,
      supportedModes: [item.mode],
      supportedInputs: item.inputs,
      disabledReason: available ? null : workspace.disabledReason ?? "O modelo IFC não oferece os dados necessários.",
      state: item.command === active ? ("active" as const) : ("idle" as const),
    };
  });
}
