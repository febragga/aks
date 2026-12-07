import { useMemo } from "react";
import type { ViewerSceneGraph } from "../../../lib/geogen/domain/model";
import { hiddenByFilters, hiddenByGroups, visibleIds } from "../../../lib/geogen/domain/visibility";
import type { ResolvedOrganizationView } from "../../../lib/geogen/organization/model";
import { resolveOrganizationView } from "../../../lib/geogen/organization/operations";
import type { VisibilitySnapshot } from "./local-preferences";
import { useOrganizationStore } from "./organization-store";
import { useViewerStore } from "./viewer-store";

export function resolveVisibility(
  graph: ViewerSceneGraph,
  scope: VisibilitySnapshot & { selectedIds: readonly string[]; bimAllowed?: ReadonlySet<string> | null },
  organization?: ResolvedOrganizationView | null
) {
  const denied = new Set([
    ...scope.hiddenIds,
    ...hiddenByGroups(graph, scope.hiddenGroupKeys ?? [], organization),
    ...hiddenByFilters(graph, scope.filters, scope.selectedIds, undefined, organization),
    ...(organization?.source === "user" ? organization.hiddenByUserLayers : []),
  ]);
  if (scope.bimAllowed) {
    for (const id of graph.componentOrder) {
      if (!scope.bimAllowed.has(id)) denied.add(id);
    }
  }
  return { denied, ghosts: new Set<string>() };
}

export function useEffectiveVisibility() {
  const graph = useViewerStore((state) => state.sceneGraph);
  const hiddenIds = useViewerStore((state) => state.hiddenIds);
  const hiddenGroupKeys = useViewerStore((state) => state.hiddenGroupKeys);
  const isolatedIds = useViewerStore((state) => state.isolatedIds);
  const filters = useViewerStore((state) => state.filters);
  const selectedIds = useViewerStore((state) => state.selectedIds);
  const bimAllowed = useViewerStore((state) => state.bimAllowed);
  const orgDoc = useOrganizationStore((state) => state.doc);

  const userOrg = useMemo(() => {
    if (!graph) return null;
    const resolved = resolveOrganizationView(graph, { ...orgDoc, activeSource: "user" });
    return { ...resolved, source: graph.mode === "ifc" ? ("cad" as const) : orgDoc.activeSource };
  }, [graph, orgDoc]);

  return useMemo(() => {
    if (!graph) return { hidden: hiddenIds, visible: [] as string[] };
    const { denied } = resolveVisibility(
      graph,
      { hiddenIds, hiddenGroupKeys, isolatedIds, filters, selectedIds, bimAllowed },
      userOrg
    );
    const hidden = Array.from(denied);
    return { hidden, visible: visibleIds(graph.componentOrder, hidden, isolatedIds) };
  }, [graph, hiddenIds, hiddenGroupKeys, isolatedIds, filters, selectedIds, bimAllowed, userOrg]);
}
