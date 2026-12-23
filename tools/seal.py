"""Repacks the sculpted seal of version 0.6 into the compact mesh format:  python3 tools/seal.py  writes assets/seal.mesh.txt"""
import base64, gzip, json, struct, os, numpy as np
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
b = open(f'{R}/v06/assets/seal.glb', 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); bo = 20 + jl + 8
def acc(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; o = bo + v.get('byteOffset', 0) + a.get('byteOffset', 0); n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    t = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1', 5120: 'i1', 5122: '<i2'}[a['componentType']]; k = np.dtype(t).itemsize; st = v.get('byteStride', 0) or n * k
    raw = np.frombuffer(b, np.uint8, count=st * (a['count'] - 1) + n * k, offset=o); x = raw[np.arange(a['count'])[:, None] * st + np.arange(n * k)[None]].copy().view(t).reshape(a['count'], n)
    return x.astype(float) / ({'u1': 255, '<u2': 65535, 'i1': 127, '<i2': 32767}[t] if a.get('normalized') else 1)
p = j['meshes'][0]['primitives'][0]; at = p['attributes']; P, N, C, F = acc(at['POSITION']), acc(at['NORMAL']), acc(at['COLOR_0']), acc(p['indices']).astype(np.int64).ravel()
_, first = np.unique(F, return_index=True); perm = F[np.sort(first)]; seen = np.full(len(P), -1); seen[perm] = np.arange(len(perm)); P, N, C, F = P[perm], N[perm], C[perm], seen[F]
def oct8(n):
    n = n / np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); xy = n[:, :2].copy(); neg = n[:, 2] < 0; xy[neg] = (1 - np.abs(n[neg][:, 1::-1])) * np.where(n[neg][:, :2] >= 0, 1, -1); return np.clip(np.round(xy * 127), -127, 127).astype(np.int8)
planes = lambda a: np.frombuffer(a.tobytes(), np.uint8).reshape(-1, a.itemsize).T.tobytes()
lo, hi = P.min(0), P.max(0); q = np.round((P - lo) / (hi - lo) * 65535).astype(np.uint16); d = np.diff(np.concatenate([[0], F])); zz = ((d << 1) ^ (d >> 63)).astype(np.uint32)
head = json.dumps(dict(n=len(P), m=len(F), lo=lo.tolist(), hi=hi.tolist())).encode(); head += b' ' * (-len(head) % 4)
blob = np.uint32(len(head)).tobytes() + head + planes(q.T.reshape(-1)) + oct8(N).T.tobytes() + np.clip(np.round(C * 255), 0, 255).astype(np.uint8).T.tobytes() + planes(zz)
t = base64.b64encode(gzip.compress(blob, 9)).decode(); open(f'{R}/assets/seal.mesh.txt', 'w').write(t); print(len(P), 'verts', len(F) // 3, 'tris', len(t), 'bytes')
