import type { BufferAttribute, BufferGeometry, InstancedMesh, InterleavedBufferAttribute, Material, Object3D, Texture } from "three";
import { ImportRegistry, type ImportResult } from "../../akg/import.ts";
import {
  scopedIds,
  type GeometryLink,
  type GeometryRepresentation,
  type GeometryResource,
  type Matrix4,
  type MaterialResource,
  type ModelCapabilities,
  type ModelScope,
  type SemanticEntity,
  type SemanticRelationship,
  type TextureResource,
} from "../../akg/model.ts";
import type { ModelComplexity } from "../../akg/performance.ts";
import type { LoadedScenePackage } from "./scene-package.ts";
import type { IfcSceneInfo } from "./ifc/scene.ts";

export type ImportedScene = LoadedScenePackage &
  ImportResult & {
    readonly complexity: ModelComplexity;
    readonly ifc?: IfcSceneInfo;
  };

function attributes(geometry: BufferGeometry) {
  return [
    ...Object.values(geometry.attributes),
    ...Object.values(geometry.morphAttributes).flatMap((entries) => entries ?? []),
    ...(geometry.index ? [geometry.index] : []),
  ];
}

export function normalizeGltf(scene: LoadedScenePackage, scope: ModelScope) {
  const { sceneGraph } = scene;
  const entities: SemanticEntity[] = [];
  const relationships: SemanticRelationship[] = [];
  const links: GeometryLink[] = [];
  const scopedId = scopedIds(scope);
  const idFor = (id: string) => scopedId("entity", "component:" + id);
  const componentOwners = new Map<Object3D, string>();

  for (const componentId of sceneGraph.componentOrder) {
    const object = scene.objectByComponentId.get(componentId);
    if (object) componentOwners.set(object, idFor(componentId));
  }

  const geometry: GeometryRepresentation[] = [];
  const resources = new Map<BufferGeometry, GeometryResource>();
  const buffers = new Set<ArrayBufferLike>();
  const materials = new Map<Material, MaterialResource>();
  const textures = new Map<Texture, TextureResource>();
  let texturePixels = 0;

  function materialId(material: Material) {
    const existing = materials.get(material);
    if (existing) return existing.id;
    const textureIds = new Set<string>();
    for (const entry of Object.values(material)) {
      if (!entry?.isTexture) continue;
      const texture = entry as Texture;
      let descriptor = textures.get(texture);
      if (!descriptor) {
        const image = texture.image as { width?: number; height?: number } | undefined;
        descriptor = {
          id: scopedId("resource", "texture-" + textures.size),
          name: texture.name,
          width: image?.width,
          height: image?.height,
        };
        textures.set(texture, descriptor);
        texturePixels += (descriptor.width ?? 0) * (descriptor.height ?? 0);
      }
      textureIds.add(descriptor.id);
    }
    const id = scopedId("resource", "material-" + materials.size);
    materials.set(material, { id, name: material.name, textureIds: [...textureIds] });
    return id;
  }

  let objects = 0;
  let instances = 0;
  let vertices = 0;
  let triangles = 0;
  let curves = 0;
  let points = 0;
  let depth = 0;
  let estimatedDrawCalls = 0;
  const sceneRoot = scene.model.scene;

  function visit(object: Object3D, owner: string | undefined, parentGeometry: string | undefined, level: number) {
    const renderable = object as Object3D & {
      isMesh?: boolean;
      isLine?: boolean;
      isPoints?: boolean;
      geometry?: BufferGeometry;
      material?: Material | Material[];
    };
    owner = componentOwners.get(object) ?? owner;
    depth = Math.max(depth, level);
    if (renderable.geometry) {
      const buffer = renderable.geometry;
      objects++;
      const count = buffer.getAttribute("position")?.count ?? 0;
      const faces = renderable.isMesh ? Math.floor((buffer.index?.count ?? count) / 3) : 0;
      const occurrenceCount = (object as InstancedMesh).isInstancedMesh ? (object as InstancedMesh).count : 1;
      if ((object as InstancedMesh).isInstancedMesh) buffers.add((object as InstancedMesh).instanceMatrix.array.buffer);
      const existing = resources.get(buffer);
      if (existing) instances += occurrenceCount;
      else instances += Math.max(0, occurrenceCount - 1);
      if (renderable.isLine) curves++;
      if (renderable.isPoints) points++;
      vertices += count * occurrenceCount;
      triangles += faces * occurrenceCount;
      const material = renderable.material;
      const slots = Array.isArray(material) ? material : material ? [material] : [];
      const materialIds = slots.map(materialId);
      estimatedDrawCalls += Array.isArray(material) ? buffer.groups.length : Number(Boolean(material));
      let resource = existing;
      if (!resource) {
        resource = {
          id: scopedId("resource", String(resources.size)),
          kind: renderable.isLine ? "curve" : renderable.isPoints ? "points" : "mesh",
          vertices: count,
          triangles: faces,
        };
        resources.set(buffer, resource);
        for (const attribute of attributes(buffer)) {
          const array = (attribute as InterleavedBufferAttribute).isInterleavedBufferAttribute
            ? (attribute as InterleavedBufferAttribute).data.array
            : (attribute as BufferAttribute).array;
          buffers.add(array.buffer);
        }
      }
      const id = scopedId("geometry", String(geometry.length));
      geometry.push({
        id,
        resourceId: resource.id,
        materialIds,
        purpose: "render",
        initiallyVisible: object.visible,
        visualParentId: parentGeometry,
        transform: object.matrixWorld.toArray() as unknown as Matrix4,
        instanceCount: occurrenceCount,
      });
      if (owner) links.push({ entityId: owner, geometryId: id });
      parentGeometry = id;
    }
    for (const child of object.children) visit(child, owner, parentGeometry, level + 1);
  }

  visit(sceneRoot, undefined, undefined, 0);

  const complexity: ModelComplexity = {
    objects,
    entities: entities.length,
    geometries: resources.size,
    instances,
    vertices,
    triangles,
    curves,
    materials: materials.size,
    textures: textures.size,
    texturePixels,
    depth,
    estimatedDrawCalls,
    estimatedGeometryBytes: [...buffers].reduce((sum, buffer) => sum + buffer.byteLength, 0),
    estimatedTextureGpuBytes: Math.ceil((texturePixels * 4 * 4) / 3),
  };

  const capabilities: ModelCapabilities = {
    geometry: objects ? "available" : "unavailable",
    curves: curves ? "available" : "unavailable",
    points: points ? "available" : "unavailable",
    materials: materials.size ? "available" : "unavailable",
    textures: textures.size ? "available" : "unavailable",
    instances: instances ? "available" : "unavailable",
    hierarchy: depth > 1 ? "available" : "unavailable",
    layers: "unavailable",
    objectMetadata: "unavailable",
    semanticEntities: "unavailable",
    relationships: "unavailable",
    spatialHierarchy: "unavailable",
    bimClassification: "unavailable",
    propertySets: "unavailable",
    quantitySets: "unavailable",
    measurement: sceneGraph.totalMeshes ? "derived" : "unavailable",
    sectioning: sceneGraph.totalMeshes ? "derived" : "unavailable",
    assembly: "unavailable",
    revisionComparison: "unavailable",
    fabrication: "unavailable",
    cost: "unavailable",
    catalog: "unavailable",
    documentation: "unavailable",
  };

  return {
    entities,
    relationships,
    links,
    geometry,
    resources: [...resources.values()],
    materials: [...materials.values()],
    textures: [...textures.values()],
    complexity,
    capabilities,
  };
}

/**
 * AKS V0.1.0 accepts IFC exclusively (IFC2x3, IFC4, IFC4.3 experimental).
 */
export const modelImportRegistry = new ImportRegistry<ImportedScene>();
modelImportRegistry.register({
  formats: ["ifc"],
  async import(source, _format, context) {
    const { importIfc } = await import("./ifc/import.ts");
    return importIfc(source, context);
  },
});
