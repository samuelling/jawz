"""Prepare the scenery assets.

- caustics.jpg: a tileable caustic pattern computed by refracting a grid of rays
  through a periodic random water surface and counting where they land.
- sand / rock textures and three granite boulders from Poly Haven (CC0),
  reduced in Blender and saved as GLB.
Run: python3 tools/assets.py <polyhaven download dir> assets
"""
import sys, os
import numpy as np, cv2

SRC, OUT = sys.argv[1], sys.argv[2]


def caustics(n=512, rays=4096, seed=3):
    rng = np.random.default_rng(seed)
    u = (np.arange(rays) + 0.5) / rays
    X, Y = np.meshgrid(u, u, indexing='ij')
    gx = np.zeros_like(X); gy = np.zeros_like(X)
    for _ in range(70):
        kx, ky = rng.integers(-9, 10, 2)
        k = np.hypot(kx, ky)
        if k < 1.5: continue
        a = rng.normal() * k ** -1.7; ph = rng.uniform(0, 2 * np.pi)
        c = a * np.cos(2 * np.pi * (kx * X + ky * Y) + ph) * 2 * np.pi
        gx += c * kx; gy += c * ky
    d = 0.011 / gx.std()
    px = ((X + d * gx) % 1 * n).astype(np.int32) % n; py = ((Y + d * gy) % 1 * n).astype(np.int32) % n
    img = np.bincount((px * n + py).ravel(), minlength=n * n).reshape(n, n).astype(np.float32)
    img /= img.mean()
    img = cv2.GaussianBlur(np.tile(img, (3, 3)), (0, 0), 0.8)[n:2 * n, n:2 * n]
    print('caustics: max', img.max(), 'p99', np.percentile(img, 99))
    cv2.imwrite(f'{OUT}/caustics.jpg', np.clip(img / 4 * 255, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 88])


def textures():
    for name, q in (('coast_sand_01_diff', 82), ('coast_sand_01_nor', 85)):
        im = cv2.imread(f'{SRC}/tex/{name}.jpg')
        cv2.imwrite(f'{OUT}/{name.replace("coast_sand_01", "sand")}.jpg', im, [cv2.IMWRITE_JPEG_QUALITY, q])


def boulders(target=2600):
    import bpy
    for i, name in enumerate(('namaqualand_boulder_03', 'namaqualand_boulder_04', 'namaqualand_boulder_05')):
        d = f'{SRC}/{name}'
        for t in os.listdir(f'{d}/textures'):
            p = f'{d}/textures/{t}'; im = cv2.imread(p)
            if im.shape[0] > 512: cv2.imwrite(p, cv2.resize(im, (512, 512), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 84])
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=f'{d}/{name}.gltf')
        objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
        m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = min(1, target / tris)
        bpy.ops.object.modifier_apply(modifier='dec')
        v = np.array([x.co[:] for x in o.data.vertices])
        c = (v.max(0) + v.min(0)) / 2; r = np.abs(v - c).max()
        for x in o.data.vertices:                                   # centre on the footprint, unit half-size, sunk a little
            x.co = ((x.co[0] - c[0]) / r, (x.co[1] - c[1]) / r, (x.co[2] - v[:, 2].min()) / r - 0.12)
        for mat in o.data.materials:                                # keep colour and normal maps only
            nt = mat.node_tree; bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
            for inp in ('Roughness', 'Metallic'):
                for l in list(bsdf.inputs[inp].links): nt.links.remove(l)
            bsdf.inputs['Roughness'].default_value = 0.92; bsdf.inputs['Metallic'].default_value = 0
        bpy.ops.export_scene.gltf(filepath=f'{OUT}/boulder{i + 1}.glb', export_format='GLB', export_image_format='NONE', export_apply=True)
        for kind, short in (('diff', 'diff'), ('nor_gl', 'nor')):       # textures ship as plain files beside the mesh
            cv2.imwrite(f'{OUT}/boulder{i + 1}_{short}.jpg', cv2.imread(f'{d}/textures/{name}_{kind}_1k.jpg'), [cv2.IMWRITE_JPEG_QUALITY, 84])
        print(name, tris, '->', sum(len(p.vertices) - 2 for p in o.data.polygons), 'tris')


caustics(); textures(); boulders()
