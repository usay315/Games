# .glb を読み書きする小さな道具（numpy）
import json, struct
import numpy as np

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

def read(path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    J = json.loads(b[20:20 + n])
    o = 20 + n
    bn = struct.unpack('<I', b[o:o + 4])[0]
    return J, bytearray(b[o + 8:o + 8 + bn])

def acc(J, BIN, i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]
    dt = CT[a['componentType']]; nc = NC[a['type']]
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    isz = np.dtype(dt).itemsize * nc
    stride = v.get('byteStride', isz)
    raw = np.frombuffer(bytes(BIN[off:off + stride * (a['count'] - 1) + isz]), dtype=np.uint8)
    if stride != isz:   # 交互にならんだデータ（byteStride）
        raw = np.lib.stride_tricks.as_strided(raw, shape=(a['count'], isz), strides=(stride, 1)).copy()
    arr = np.frombuffer(raw.tobytes(), dtype=dt)
    return arr.reshape(a['count'], nc) if nc > 1 else arr

def add(J, BIN, arr, typ, target=None):
    arr = np.ascontiguousarray(arr)
    ct = {np.dtype(v): k for k, v in CT.items()}[arr.dtype]
    while len(BIN) % 4: BIN.append(0)
    off = len(BIN); BIN.extend(arr.tobytes())
    bv = {'buffer': 0, 'byteOffset': off, 'byteLength': arr.nbytes}
    if target: bv['target'] = target
    J['bufferViews'].append(bv)
    a = {'bufferView': len(J['bufferViews']) - 1, 'componentType': ct, 'count': arr.shape[0], 'type': {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4'}[arr.shape[1] if arr.ndim > 1 else 1]}
    if typ == 'POSITION': a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    J['accessors'].append(a)
    return len(J['accessors']) - 1

def write(path, J, BIN):
    while len(BIN) % 4: BIN.append(0)
    J['buffers'] = [{'byteLength': len(BIN)}]
    js = json.dumps(J, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(BIN))
    out += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(BIN), 0x004E4942) + bytes(BIN)
    open(path, 'wb').write(out)
