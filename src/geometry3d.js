import * as T from "three";
import library from "../assets/blender/parts.json" with { type: "json" };

export const vector = (...args) => new T.Vector3(...args);

// Blender exports per-corner normals and UVs, including split seams.
function geometry([vertices, indices]) {
  const result = new T.BufferGeometry();
  const buffer = new T.InterleavedBuffer(new Float32Array(vertices.flat()), 8);
  result.setAttribute(
    "position",
    new T.InterleavedBufferAttribute(buffer, 3, 0),
  );
  result.setAttribute("normal", new T.InterleavedBufferAttribute(buffer, 3, 3));
  result.setAttribute("uv", new T.InterleavedBufferAttribute(buffer, 2, 6));
  result.setIndex(indices);
  return result;
}
export const parts = Object.fromEntries(
  Object.entries(library).map(([name, data]) => [name, geometry(data)]),
);
export const cube = parts.block;
export const sphere = parts.round;
export function mesh(parent, geometry, material, x, y, z, w = 1, h = 1, d = 1) {
  const m = new T.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  parent.add(m);
  return m;
}
export function texture(w, h, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext("2d"), w, h);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
