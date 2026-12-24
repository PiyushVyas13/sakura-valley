import { buildFigure } from './figure.js';
import { pack } from './sculpt.js';
import { deflateSync } from 'node:zlib';
export const bake = () => {
  const F = buildFigure(), list = F.meshes.filter(m => m.isSkinnedMesh && m.geometry.attributes.color).map(m => m.geometry);
  return { data: deflateSync(Buffer.concat(pack(list)), { level: 9 }).toString('base64'), count: list.length, verts: list.reduce((s, g) => s + g.attributes.position.count, 0) };
};
