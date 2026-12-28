import * as THREE from 'three';
import { grade, patchMaterial, seeThrough } from './look.js';
import { cloudShade } from './clouds.js';

// The nature kit — rounded boulders, red and tan mushrooms, stumps, fallen logs, wildflower clumps and the
// coconut palms of the southern beaches — read from public/data/nature.json. Since 2026-12-19 they live in
// the .blend (collection 03b_Nature_Kit, made by s4b_nature.py; move or delete them there by hand) and
// export_web.py writes each kit mesh once plus every piece's transform and colours. The walk map already
// knows them (rocks, stumps, logs and palms block; mushrooms and flowers are walked through) and the grass
// already keeps out from under them, so nothing here touches walking. One InstancedMesh per kit mesh and
// material slot: about ten draw calls.

// per kit mesh: material settings, and whether it casts a shadow (ankle-high things do not)
const STYLE = [
  [/Rock/, { flatShading: true, roughness: 0.95 }, true],
  [/Mushroom/, { roughness: 0.7 }, false],
  [/Wildflower/, { roughness: 0.75 }, false],
  [/Palm/, { side: THREE.DoubleSide }, true],
  [/./, {}, true],
];

export async function loadNature(url) {
  const data = await fetch(url).then((r) => (r.ok ? r.json() : null));
  const group = new THREE.Group();
  group.name = 'Nature_Kit';
  const counts = {};
  if (!data) return { group, counts };
  const colors = data.colors.map((h) => grade(new THREE.Color(h)));
  const white = new THREE.Color(1, 1, 1);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();

  for (const [name, kit] of Object.entries(data.kits)) {
    const rows = data.inst[name] ?? [];
    if (!rows.length) continue;
    const [, opts, shadow] = STYLE.find(([re]) => re.test(name));
    kit.parts.forEach((part, k) => {
      if (!part.pos.length) return;
      // Blender (x, y, z up) -> three.js (x, z, -y); separate triangles, so normals come out faceted
      const src = part.pos, n = src.length / 3;
      const pos = new Float32Array(src.length);
      for (let i = 0; i < n; i++) pos.set([src[i * 3], src[i * 3 + 2], -src[i * 3 + 1]], i * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      if (part.col) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(part.col), 3));
      geo.computeVertexNormals();
      const flowerHead = /Wildflower/.test(name) && !part.col;
      const material = patchMaterial(
        new THREE.MeshStandardMaterial({
          color: '#ffffff',
          roughness: 0.9,
          metalness: 0,
          vertexColors: !!part.col,
          ...opts,
          ...(flowerHead ? { emissive: '#ffffff', emissiveIntensity: 0.05 } : {}),
        }),
        seeThrough,
        cloudShade,
      );
      const mesh = new THREE.InstancedMesh(geo, material, rows.length);
      rows.forEach((r, i) => {
        p.set(r[0], r[2], -r[1]);
        q.set(r[4], r[6], -r[5], r[3]); // Blender quaternion (w, x, y, z) in three.js axes
        s.set(r[7], r[9], r[8]);
        mesh.setMatrixAt(i, m4.compose(p, q, s));
        const c = r[10 + k];
        mesh.setColorAt(i, c >= 0 ? colors[c] : white);
      });
      mesh.name = kit.parts.length > 1 ? `${name}_${k}` : name;
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    });
    counts[name] = rows.length;
  }
  return { group, counts };
}
