# パーツを組み立てたキャラ（assemble_parts.py で作ったもの）に、ゲームの骨をつける
# 使い方：python3 rig_kit.py 入力.glb 関節.json 出力.glb [顔.json]
#
# rig_tripo.py（1かたまりのモデル用）とちがい、パーツ（材質）ごとに「ついていってよい骨」が決まっている
#   例：くつは足（とすね）だけ、短パンは腰と太ももだけ、頭は首と頭だけ
# → 腕が胴にくっついて伸びる、などが起きない。関節の位置も組み立てのときに分かっている（関節.json）
import sys, json
import numpy as np
import glb

SRC, JSON_J, DST = sys.argv[1], sys.argv[2], sys.argv[3]
FACE_JSON = sys.argv[4] if len(sys.argv) > 4 else None

DEF = [('hips', None), ('spine', 'hips'), ('chest', 'spine'), ('neck', 'chest'), ('head', 'neck'),
       ('rUA', 'chest'), ('rLA', 'rUA'), ('rH', 'rLA'), ('lUA', 'chest'), ('lLA', 'lUA'), ('lH', 'lLA'),
       ('rUL', 'hips'), ('rLL', 'rUL'), ('rF', 'rLL'), ('lUL', 'hips'), ('lLL', 'lUL'), ('lF', 'lLL')]
NAMES = [d[0] for d in DEF]
PARENT = dict(DEF)
LIMB = {'rUA': 'rLA', 'rLA': 'rH', 'lUA': 'lLA', 'lLA': 'lH', 'rUL': 'rLL', 'rLL': 'rF', 'lUL': 'lLL', 'lLL': 'lF'}
# 材質（パーツ）ごとの、ついていってよい骨
GROUP = {
    'yu_head': ['neck', 'head'], 'yu_face': ['head'],
    'yu_torso': ['hips', 'spine', 'chest', 'neck', 'rUA', 'lUA'],
    'yu_inner': ['hips', 'spine', 'chest', 'neck', 'rUA', 'lUA'],   # 胴の、服の中にかくれる所（1色）
    'yu_shirt': ['hips', 'spine', 'chest', 'neck'],
    'yu_jacket': ['hips', 'spine', 'chest', 'neck', 'rUA', 'lUA'],   # そでは外して、腕パーツのそで（ひじまでまくった形）を使う
    'yu_uparm': ['rUA', 'rLA', 'lUA', 'lLA'],
    'yu_arm_l': ['lUA', 'lLA', 'lH'], 'yu_arm_r': ['rUA', 'rLA', 'rH'],
    'yu_sleeve_l': ['lUA', 'lLA'], 'yu_sleeve_r': ['rUA', 'rLA'],   # 腕の付け根（肌をそでの色にした所）
    'yu_leg': ['rUL', 'rLL', 'rF', 'lUL', 'lLL', 'lF'],
    'yu_shoe': ['rLL', 'rF', 'lLL', 'lF'],
    'yu_shorts': ['hips', 'spine', 'rUL', 'lUL'],
}
# そでと体がすぐ近くにある服：面の向きで、そで（腕の骨のまわり）か体の横かを見分ける
# （体の横の面は外＝腕の方を向いている。腕の骨から見ると「背中を向けた面」なので、腕にはつかない）
FACING = {'yu_jacket'}

J, B = glb.read(SRC)
PRIMS = J['meshes'][0]['primitives']
MATN = [J['materials'][pr['material']]['name'] for pr in PRIMS]
Ps, Ns, Is, TPs, OFF = [], [], [], [], [0]
for k, pr in enumerate(PRIMS):
    Ps.append(glb.acc(J, B, pr['attributes']['POSITION']).astype(np.float64))
    Ns.append(glb.acc(J, B, pr['attributes']['NORMAL']).astype(np.float64))
    ik = glb.acc(J, B, pr['indices']).astype(np.int64).reshape(-1, 3) + OFF[-1]
    Is.append(ik); TPs.append(np.full(len(ik), k)); OFF.append(OFF[-1] + len(Ps[-1]))
P, N, IDX, TP = np.concatenate(Ps), np.concatenate(Ns), np.concatenate(Is), np.concatenate(TPs)
VP = np.concatenate([np.full(OFF[k + 1] - OFF[k], k) for k in range(len(PRIMS))])   # 頂点 → パーツ
P[:, 0] *= -1; P[:, 2] *= -1; N[:, 0] *= -1; N[:, 2] *= -1     # 180度まわして正面を -z に（ゲームの向き）
HEIGHT = float(P[:, 1].max())

JW = {n: np.array(v, float) for n, v in json.load(open(JSON_J)).items()}
JW['spine'] = JW['hips'] + (JW['neck'] - JW['hips']) * 0.22
JW['chest'] = JW['hips'] + (JW['neck'] - JW['hips']) * 0.57

# ---------- 重み ----------
S = HEIGHT / 1.9
END = {'head': [0, 0.42, 0], 'rF': [0, -0.06, -0.16], 'lF': [0, -0.06, -0.16]}
CHILD = {'hips': 'spine', 'spine': 'chest', 'chest': 'neck', 'neck': 'head', **LIMB}
def seg(n):
    a = JW[n]
    if n in CHILD: return a, JW[CHILD[n]]
    if n in ('rH', 'lH'):
        d = JW[n] - JW[PARENT[n]]; return a, a + d / np.linalg.norm(d) * 0.14 * S
    return a, a + np.array(END[n]) * S
_, UID = np.unique(np.round(P, 5), axis=0, return_inverse=True)
UID = UID.ravel(); NU = UID.max() + 1
PU = np.zeros((NU, 3)); PU[UID] = P
VPU = np.zeros(NU, int); VPU[UID] = VP
NN = np.zeros((NU, 3)); np.add.at(NN, UID, N); NN /= np.linalg.norm(NN, axis=1, keepdims=True) + 1e-9
FAC = np.isin(VPU, [k for k, m in enumerate(MATN) if m in FACING])
RAD = {'hips': 0.08, 'spine': 0.1, 'chest': 0.1, 'neck': 0.03, 'head': 0.1}
def segdist(n, a, b):
    ab = b - a; t = np.clip(((PU - a) @ ab) / (ab @ ab), 0, 1)
    v = PU - (a + t[:, None] * ab); d = np.linalg.norm(v, axis=1)
    out = np.maximum(d - RAD.get(n, 0.0) * S, 0) + 0.004
    if n not in RAD:
        al = (NN * v).sum(1) / (d + 1e-9)
        out = np.where(FAC, out / np.clip((al + 0.25) / 0.9, 0.04, 1.0), out)
    return out
D = np.stack([segdist(n, *seg(n)) for n in NAMES], 1)
for k, m in enumerate(MATN):   # パーツごとに、使わない骨は「とても遠い」ことにする
    allow = GROUP.get(m, NAMES)
    for i, n in enumerate(NAMES):
        if n not in allow: D[VPU == k, i] = 9
for i, n in enumerate(NAMES):  # 右と左を混ぜない
    if n[0] == 'r': D[PU[:, 0] < -0.03, i] = 9
    if n[0] == 'l': D[PU[:, 0] > 0.03, i] = 9
W = 1 / (D + 0.012) ** 6
W /= W.sum(1, keepdims=True)
tu = UID[IDX]
e = np.concatenate([tu[:, [0, 1]], tu[:, [1, 2]], tu[:, [2, 0]]])
e = np.unique(np.sort(e, 1), axis=0); e = e[e[:, 0] != e[:, 1]]
e = e[VPU[e[:, 0]] == VPU[e[:, 1]]]   # なめらかにするのは同じパーツの中だけ
deg = np.bincount(e.ravel(), minlength=NU).astype(float)
for _ in range(6):
    acc = np.zeros_like(W)
    np.add.at(acc, e[:, 0], W[e[:, 1]]); np.add.at(acc, e[:, 1], W[e[:, 0]])
    avg = np.where(deg[:, None] >= 1, acc / np.maximum(deg, 1)[:, None], W)
    W = 0.5 * W + 0.5 * avg
W = W[UID]
top = np.argsort(-W, 1)[:, :4]
TW = np.take_along_axis(W, top, 1)
TW[TW < 0.01] = 0
TW /= TW.sum(1, keepdims=True)

# ---------- 顔の面の向き（法線）をなめらかに（軽くした顔の小さなでこぼこに影が出ないように） ----------
if 'yu_face' in MATN:
    eh = np.concatenate([tu[:, [0, 1]], tu[:, [1, 2]], tu[:, [2, 0]]])
    eh = np.unique(np.sort(eh, 1), axis=0); eh = eh[eh[:, 0] != eh[:, 1]]
    fw = (VPU == MATN.index('yu_face')).astype(float)
    for _ in range(3):   # 顔のふちは少しずつ（まわりの頭となじむように）
        a2 = np.zeros(NU); np.add.at(a2, eh[:, 0], fw[eh[:, 1]]); np.add.at(a2, eh[:, 1], fw[eh[:, 0]])
        dg2 = np.bincount(eh.ravel(), minlength=NU).astype(float)
        fw = np.where(VPU == MATN.index('yu_face'), 1.0, np.where(dg2 > 0, a2 / np.maximum(dg2, 1), 0) * 0.8)
    NS = NN.copy()
    for _ in range(20):
        acc = np.zeros_like(NS); np.add.at(acc, eh[:, 0], NS[eh[:, 1]]); np.add.at(acc, eh[:, 1], NS[eh[:, 0]])
        NS = 0.5 * NS + 0.5 * acc / (np.linalg.norm(acc, axis=1, keepdims=True) + 1e-9)
        NS /= np.linalg.norm(NS, axis=1, keepdims=True) + 1e-9
    NF = NN * (1 - fw[:, None]) + NS * fw[:, None]
    NF /= np.linalg.norm(NF, axis=1, keepdims=True) + 1e-9
    sel = fw[UID] > 0
    N[sel] = NF[UID][sel]

# ---------- 骨の情報（rig_tripo.py と同じ） ----------
def qfrom(u, v):
    u = u / np.linalg.norm(u); v = v / np.linalg.norm(v)
    c = np.cross(u, v); w = 1 + u @ v
    q = np.array([c[0], c[1], c[2], w]); return q / np.linalg.norm(q)
def qmul(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return np.array([aw*bx + ax*bw + ay*bz - az*by, aw*by - ax*bz + ay*bw + az*bx, aw*bz + ax*by - ay*bx + az*bw, aw*bw - ax*bx - ay*by - az*bz])
def qinv(q): return np.array([-q[0], -q[1], -q[2], q[3]])
def qrot(q, v): return qmul(qmul(q, [v[0], v[1], v[2], 0]), qinv(q))[:3]
rest, bind, world_q = {}, {}, {}
for n in NAMES:
    par = PARENT[n]
    if par is None: rest[n] = JW[n].tolist()
    elif par in LIMB and LIMB[par] == n: rest[n] = [0.0, -float(np.linalg.norm(JW[n] - JW[par])), 0.0]
    else: rest[n] = (JW[n] - JW[par]).tolist()
for n in NAMES:
    par = PARENT[n]
    pq = world_q[par] if par else np.array([0, 0, 0, 1.0])
    if n in LIMB:
        q = qfrom(np.array([0, -1.0, 0]), qrot(qinv(pq), JW[LIMB[n]] - JW[n]))
        bind[n] = q.tolist(); world_q[n] = qmul(pq, q)
    else: world_q[n] = pq

# ---------- 書き出し ----------
for k, prim in enumerate(PRIMS):
    r = slice(OFF[k], OFF[k + 1])
    prim['indices'] = glb.add(J, B, (IDX[TP == k] - OFF[k]).astype(np.uint32).reshape(-1), 'INDEX', 34963)
    prim['attributes']['POSITION'] = glb.add(J, B, P[r].astype(np.float32), 'POSITION', 34962)
    prim['attributes']['NORMAL'] = glb.add(J, B, N[r].astype(np.float32), 'NORMAL', 34962)
    prim['attributes']['_SKIN_IDX'] = glb.add(J, B, top[r].astype(np.uint16), '_SKIN_IDX', 34962)
    prim['attributes']['_SKIN_W'] = glb.add(J, B, TW[r].astype(np.float32), '_SKIN_W', 34962)
    prim['attributes'].pop('TANGENT', None)
extra = {}
if 'yu_face' in MATN:   # 似顔絵（portraits.js）のカメラ用：首の骨から顔の中心までの高さ
    fy = P[VP == MATN.index('yu_face'), 1]
    extra['faceDY'] = round(float((fy.min() + fy.max()) / 2 - JW['head'][1]), 3)
J['meshes'][0]['extras'] = {'rig': {'names': NAMES, 'rest': rest, 'bind': bind, 'joints': {n: JW[n].tolist() for n in NAMES}, 'height': HEIGHT, **extra,
                                    **({'face': json.load(open(FACE_JSON))} if FACE_JSON else {})}}
for nd in J['nodes']:
    for k2 in ('matrix', 'rotation', 'scale', 'translation'): nd.pop(k2, None)
glb.write(DST, J, B)
print('OK', DST, 'verts', len(P), 'parts', MATN, 'height', round(HEIGHT, 3))
