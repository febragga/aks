import type { IfcSceneInfo } from "../../../lib/geogen/importers/ifc/scene.ts";
import { interpretIfcMaterial } from "../../../lib/aks/structural/materials/ifc-material.ts";
import { ifcClass, ifcGeometry, stepId } from "../../../lib/aks/structural/ifc-geometry.ts";
import { interpretIfcProfile } from "../../../lib/aks/structural/sections/ifc-profile.ts";
import type { ReferenceGeometry } from "../../../lib/aks/structural/discrepancies.ts";

export function ifcDiscrepancyInput(ifc: IfcSceneInfo, sourceId: string, tolerance: number): ReferenceGeometry[] {
  const { index } = ifc;
  const lengthFactor = ifc.units.LENGTHUNIT?.siFactor ?? undefined;
  const records = new Map(index.byId);
  for (const resource of ifc.structuralResources ?? []) if (!records.has(resource.expressId)) records.set(resource.expressId, resource);
  const geometry = ifcGeometry(records, lengthFactor, tolerance);
  const legacy = /^IFC2X3/i.test(ifc.schema);
  const materialCache = new Map<number, ReturnType<typeof interpretIfcMaterial>["material"]>();
  const get = (id: number | undefined) => id === undefined ? undefined : records.get(id);

  return [...ifc.expressToComponent].flatMap(([expressId, id]) => {
    const element = get(expressId);
    if (!element || element.kind !== "product") return [];
    const reference = { sourceId, expressId, className: element.className, globalId: element.globalId ?? undefined };
    const assignment = index.materialAssignment(expressId).effective;
    const root = assignment.length === 1 ? assignment[0] : undefined;
    if (root && !materialCache.has(root.expressId)) materialCache.set(root.expressId, interpretIfcMaterial(index, root, sourceId, sourceId).material);
    const rep = geometry.reference(element, undefined);
    const axis = rep?.ids.length === 1 ? geometry.member(rep.ids[0], rep.frame) : undefined;
    const body = element.representations?.filter(({ identifier }) => /^body$/i.test(identifier));
    const extrusion = body?.length === 1 && body[0].itemIds.length === 1 ? get(body[0].itemIds[0]) : undefined;
    const direct = ifcClass(extrusion) === "IFCEXTRUDEDAREASOLID" ? get(stepId(extrusion?.attributes.SweptArea)) : undefined;
    const section = direct ? interpretIfcProfile(direct, get, lengthFactor, legacy) : undefined;
    return [{ id, reference, axis: axis && [axis.start.position, axis.end.position],
      section, materialDeclared: Boolean(assignment.length), material: root && materialCache.get(root.expressId) }];
  });
}
