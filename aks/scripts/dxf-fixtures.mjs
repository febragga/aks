export function record(type, groups = [], layer = "PROFILE") {
  return [[0, type], [8, layer], ...groups];
}
function coords(base, [x, y, z = 0]) { return [[base, x], [base + 10, y], [base + 20, z]]; }
export function line(a, b, layer, groups = []) { return record("LINE", [...coords(10, a), ...coords(11, b), ...groups], layer); }
export function polyline(points, layer, groups = [], bulges = [], closed = true) {
  return record("LWPOLYLINE", [[90, points.length], [70, closed ? 1 : 0], ...groups,
    ...points.flatMap(([x, y], i) => [[10, x], [20, y], ...(bulges[i] ? [[42, bulges[i]]] : [])])], layer);
}
export function legacyPolyline(points, layer, groups = []) {
  return [...record("POLYLINE", [[10, 0], [20, 0], [30, 0], [70, 1], ...groups], layer),
    ...points.flatMap((p) => record("VERTEX", coords(10, p), layer)), ...record("SEQEND", [], layer)];
}
export function circle(center, radius, layer, groups = []) { return record("CIRCLE", [...coords(10, center), [40, radius], ...groups], layer); }
export function arc(center, radius, start, end, layer, groups = []) {
  return record("ARC", [...coords(10, center), [40, radius], [50, start], [51, end], ...groups], layer);
}
export function rectangle(w, h, x = 0, z = 0) { return [[x, z], [x+w, z], [x+w, z+h], [x, z+h]]; }
export function outline(vertices, layer) { return vertices.map((a, i) => line(a, vertices[(i+1)%vertices.length], layer)); }
export function drawing(entities, unit = 4, version = "AC1021", extra = []) {
  const pairs = [[0, "SECTION"], [2, "HEADER"], [9, "$ACADVER"], [1, version],
    ...(unit === null ? [] : [[9, "$INSUNITS"], [70, unit]]), [0, "ENDSEC"], ...extra,
    [0, "SECTION"], [2, "ENTITIES"], ...entities.flat(), [0, "ENDSEC"], [0, "EOF"]];
  return pairs.map(([code, value]) => code + "\n" + value).join("\n") + "\n";
}

const outer = rectangle(100, 200, -50, -100);
export const demos = {
  "rectangle.dxf": drawing(outline(rectangle(200, 400))),
  "hollow-section.dxf": drawing([polyline(outer), polyline(rectangle(90, 190, -45, -95), "VOID")]),
  "custom-profile.dxf": drawing([polyline([[0,0],[140,0],[140,14],[18,14],[18,135],[82,135],[82,155],[0,155]])]),
  "asymmetric.dxf": drawing([polyline([[0,0],[100,0],[100,20],[20,20],[20,100],[0,100]])]),
  "self-intersection.dxf": drawing([polyline([[0,0],[200,400],[0,400],[200,0]])]),
  "repair-gap.dxf": drawing([line([0,0],[200,0]), line([200,0],[200,400]), line([200,400],[0,400]), line([0,400],[0,.3])]),
  "circular-tube.dxf": drawing([circle([0,0], 100), circle([0,0], 80, "VOID")]),
};
