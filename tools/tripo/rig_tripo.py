# Tripo で作ったモデル（骨なし・1つのかたまり）を、ゲームの骨で動かせるようにする
# 使い方：python3 rig_tripo.py 入力.glb 出力.glb [高さ(m)=1.9]
#
# 1. 大きさをそろえ、正面を -z に向ける（ゲームと同じ向き。キャラの右手側が +x）
# 2. 関節の位置を決める（下の JOINTS。体の断面から中心を求めて少しずつ補正）
# 3. 各頂点がどの骨にどれだけついていくか（重み）を、骨までの近さで決め、メッシュの上でなめらかにする
# 4. 重みを _SKIN_IDX / _SKIN_W、骨の情報（休みの姿勢の位置・Aポーズの向き）を extras に入れて書き出す
import sys, json
import numpy as np
import glb

SRC, DST = sys.argv[1], sys.argv[2]
HEIGHT = float(sys.argv[3]) if len(sys.argv) > 3 else 1.9
FACE_JSON = sys.argv[4] if len(sys.argv) > 4 else None   # 顔の絵の目の場所（find_eyes.py で作る）

# avatar.js の DEF と同じ順番・親子
DEF = [('hips', None), ('spine', 'hips'), ('chest', 'spine'), ('neck', 'chest'), ('head', 'neck'),
       ('rUA', 'chest'), ('rLA', 'rUA'), ('rH', 'rLA'), ('lUA', 'chest'), ('lLA', 'lUA'), ('lH', 'lLA'),
       ('rUL', 'hips'), ('rLL', 'rUL'), ('rF', 'rLL'), ('lUL', 'hips'), ('lLL', 'lUL'), ('lF', 'lLL')]
NAMES = [d[0] for d in DEF]
PARENT = dict(DEF)
LIMB = {'rUA': 'rLA', 'rLA': 'rH', 'lUA': 'lLA', 'lLA': 'lH', 'rUL': 'rLL', 'rLL': 'rF', 'lUL': 'lLL', 'lLL': 'lF'}

J, B = glb.read(SRC)
# 絵ごとに分かれた部分（例：体と顔）をまとめて1つとして計算し、最後に分けて書きもどす
PRIMS = J['meshes'][0]['primitives']
Ps, Ns, Is, TPs, OFF = [], [], [], [], [0]
for k, pr in enumerate(PRIMS):
    Ps.append(glb.acc(J, B, pr['attributes']['POSITION']).astype(np.float64))
    Ns.append(glb.acc(J, B, pr['attributes']['NORMAL']).astype(np.float64))
    ik = glb.acc(J, B, pr['indices']).astype(np.int64).reshape(-1, 3) + OFF[-1]
    Is.append(ik); TPs.append(np.full(len(ik), k)); OFF.append(OFF[-1] + len(Ps[-1]))
P, N, IDX, TP = np.concatenate(Ps), np.concatenate(Ns), np.concatenate(Is), np.concatenate(TPs)
s = HEIGHT / (P[:, 1].max() - P[:, 1].min())
P = (P - [0, P[:, 1].min(), 0]) * s
P[:, 0] *= -1; P[:, 2] *= -1; N[:, 0] *= -1; N[:, 2] *= -1     # 180度まわして正面を -z に

# ---------- 関節（キャラの右側。左は x を反転）。高さ 1.9 m のときの目安 ----------
G = {   # [x, y]（z はあとで体の断面の中心から決める）
    'hips': [0, 0.70], 'spine': None, 'chest': None, 'neck': [0, 1.355], 'head': [0, 1.47],
    'rUA': [0.155, 1.30], 'rLA': [0.265, 1.05], 'rH': [0.345, 0.82],
    'rUL': [0.095, 0.63], 'rLL': [0.18, 0.38], 'rF': [0.255, 0.115],
}
G = {k: (np.array(v, float) * HEIGHT / 1.9 if v is not None else None) for k, v in G.items()}
G['spine'] = G['hips'] + (G['neck'] - G['hips']) * 0.22
G['chest'] = G['hips'] + (G['neck'] - G['hips']) * 0.57
for k in list(G):
    if k[0] == 'r': G['l' + k[1:]] = G[k] * [-1, 1]

def zc(x, y, r=0.05):
    m = (np.abs(P[:, 0] - x) < r) & (np.abs(P[:, 1] - y) < r * 0.6)
    if m.sum() < 5: return 0.0
    return float((P[m, 2].min() + P[m, 2].max()) / 2)
JW = {n: np.array([G[n][0], G[n][1], zc(G[n][0], G[n][1], 0.04 if n[1:] in ('H', 'F', 'LA', 'LL') else 0.06)]) for n in NAMES}
for n in ('hips', 'spine', 'chest', 'neck', 'head'): JW[n][0] = 0.0

# ---------- 重み ----------
END = {'head': [0, 0.42, 0], 'rH': None, 'lH': None, 'rF': [0, -0.06, -0.16], 'lF': [0, -0.06, -0.16]}
CHILD = {'hips': 'spine', 'spine': 'chest', 'chest': 'neck', 'neck': 'head', **LIMB}
def seg(n):
    a = JW[n]
    if n in CHILD: return a, JW[CHILD[n]]
    if n in ('rH', 'lH'):   # 手：前腕の向きにそのまま伸ばす
        d = JW[n] - JW[PARENT[n]]; return a, a + d / np.linalg.norm(d) * 0.14 * HEIGHT / 1.9
    return a, a + np.array(END[n]) * HEIGHT / 1.9
# 絵の継ぎ目で分かれている頂点（同じ位置）を1つの点として扱う
_, UID = np.unique(np.round(P, 5), axis=0, return_inverse=True)
UID = UID.ravel()
NU = UID.max() + 1
NN = np.zeros((NU, 3)); np.add.at(NN, UID, N)
NN /= np.linalg.norm(NN, axis=1, keepdims=True) + 1e-9
PU = np.zeros((NU, 3)); PU[UID] = P
# 顔の面の向き（法線）をなめらかにする：軽くしたメッシュの小さなしわに光が当たって、ほっぺなどに
# 線のような影が出るのを防ぐ（アニメ調のキャラでよく使うやり方）
FW = lambda lo, hi, x: np.clip((x - lo) / (hi - lo), 0, 1)
fz = FW(1.40, 1.46, PU[:, 1] / (HEIGHT / 1.9)) * (1 - FW(1.74, 1.80, PU[:, 1] / (HEIGHT / 1.9)))
fwgt = fz * (1 - FW(0.09, 0.12, np.abs(PU[:, 0]) / (HEIGHT / 1.9))) * FW(0.2, 0.5, -NN[:, 2])   # 前を向いた面（正面は -z）
eu = UID[np.concatenate([IDX[:, [0, 1]], IDX[:, [1, 2]], IDX[:, [2, 0]]])]
eu = np.unique(np.sort(eu, 1), axis=0); eu = eu[eu[:, 0] != eu[:, 1]]
NS = NN.copy()
for _ in range(25):
    acc = np.zeros_like(NS); np.add.at(acc, eu[:, 0], NS[eu[:, 1]]); np.add.at(acc, eu[:, 1], NS[eu[:, 0]])
    NS = 0.5 * NS + 0.5 * acc / (np.linalg.norm(acc, axis=1, keepdims=True) + 1e-9)
    NS /= np.linalg.norm(NS, axis=1, keepdims=True) + 1e-9
NF = NN * (1 - fwgt[:, None]) + NS * fwgt[:, None]
NF /= np.linalg.norm(NF, axis=1, keepdims=True) + 1e-9
N = NF[UID]
print('face-smoothed points', int((fwgt > 0.5).sum()))
RAD = {'hips': 0.08, 'spine': 0.1, 'chest': 0.1, 'neck': 0.03, 'head': 0.1}
def segdist(n, a, b):
    ab = b - a; t = np.clip(((PU - a) @ ab) / (ab @ ab), 0, 1)
    v = PU - (a + t[:, None] * ab); d = np.linalg.norm(v, axis=1)
    # 面がその骨の方を向いていない（骨に背を向けている）なら、その骨にはつかない
    # 例：腕のすぐ横にあるジャケットの脇は、腕ではなく体の外を向いている
    al = (NN * v).sum(1) / (d + 1e-9)
    # （胴・頭の骨には使わない。えりの内側など、内向きの面があるため）
    f = np.ones_like(d) if n in RAD else np.clip((al + 0.25) / 0.9, 0.04, 1.0)
    # 体から遠いところ（手など）は、くっつきの心配がないので向きは見ない
    far = np.clip((np.abs(PU[:, 0]) - 0.24 * HEIGHT / 1.9) / (0.05 * HEIGHT / 1.9), 0, 1)
    f = np.maximum(f, far)
    return (np.maximum(d - RAD.get(n, 0.0), 0) + 0.004) / f
D = np.stack([segdist(n, *seg(n)) for n in NAMES], 1)       # 点 × 骨
# 右と左を混ぜない（脚・腕）。胴の真ん中付近だけはどちらでもよい
for i, n in enumerate(NAMES):
    if n[0] == 'r': D[PU[:, 0] < -0.03, i] = 9
    if n[0] == 'l': D[PU[:, 0] > 0.03, i] = 9
# 胴の外（腕・手のあたり）に胴の骨は使わない
for n in RAD: D[(np.abs(PU[:, 0]) > 0.29 * HEIGHT / 1.9) & (PU[:, 1] > 0.3 * HEIGHT / 1.9), NAMES.index(n)] = 9
# 首から下に頭は使わない
hi = NAMES.index('head')
D[PU[:, 1] < JW['head'][1] - 0.05, hi] = 9
# 頭の上の方（髪・顔）は頭だけ
up = PU[:, 1] > JW['head'][1] + 0.08 * HEIGHT / 1.9
D[up, :] = 9; D[up, hi] = 0
# えりより上（腕はここまで来ない）は首と頭だけ
nk = NAMES.index('neck')
col = (PU[:, 1] > JW['rUA'][1] + 0.12 * HEIGHT / 1.9) & ~up
keep = D[col][:, [nk, hi]].copy()
D[col, :] = 9; D[np.ix_(col, [nk, hi])] = keep
W = 1 / (D + 0.012) ** 6
W /= W.sum(1, keepdims=True)
# 体のまとまり（胴と頭／右腕／左腕／右脚／左脚）。ちがうまとまりにまたがる面は、くっついてしまっているところ
# （ひじとジャケットの脇、手と短パンなど）。そのままだと動いたときに細長くのびるので切りはなす。関節のまわりは切らない
GROUPS = [['hips', 'spine', 'chest', 'neck', 'head'], ['rUA', 'rLA', 'rH'], ['lUA', 'lLA', 'lH'], ['rUL', 'rLL', 'rF'], ['lUL', 'lLL', 'lF']]
def gm(Wx): return np.stack([Wx[:, [NAMES.index(n) for n in g]].sum(1) for g in GROUPS], 1)
def cut_mask(Gm, tu, thr):
    a, b, c = Gm[tu[:, 0]], Gm[tu[:, 1]], Gm[tu[:, 2]]
    diff = np.maximum.reduce([np.abs(a - b).sum(1), np.abs(b - c).sum(1), np.abs(c - a).sum(1)])
    cen = PU[tu].mean(1)
    prot = np.zeros(len(tu), bool)
    for n, rad in (('rUA', 0.10), ('lUA', 0.10), ('rUL', 0.13), ('lUL', 0.13)):
        prot |= np.linalg.norm(cen - JW[n], axis=1) < rad * HEIGHT / 1.9
    return (diff > thr) & ~prot
tu = UID[IDX]
cut = cut_mask(gm(W), tu, 1.2)
IDX = IDX[~cut]; tu = tu[~cut]; TP = TP[~cut]
# メッシュの上でなめらかに（となりの頂点と平均）
e = np.concatenate([tu[:, [0, 1]], tu[:, [1, 2]], tu[:, [2, 0]]])
e = np.unique(np.sort(e, 1), axis=0); e = e[e[:, 0] != e[:, 1]]
deg = np.bincount(e.ravel(), minlength=NU).astype(float) + 1e-9
for _ in range(6):
    acc = np.zeros_like(W)
    np.add.at(acc, e[:, 0], W[e[:, 1]]); np.add.at(acc, e[:, 1], W[e[:, 0]])
    avg = np.where(deg[:, None] >= 1, acc / deg[:, None], W)   # となりがない点はそのまま
    W = 0.5 * W + 0.5 * avg
cut2 = cut_mask(gm(W), tu, 0.9)   # なめらかにしたあとも、まだまたがっている面
IDX = IDX[~cut2]; tu = tu[~cut2]; TP = TP[~cut2]
print('cut triangles', int(cut.sum()), '+', int(cut2.sum()))
W = W[UID]   # 継ぎ目の頂点は同じ重み
top = np.argsort(-W, 1)[:, :4]
TW = np.take_along_axis(W, top, 1)
TW[TW < 0.01] = 0
TW /= TW.sum(1, keepdims=True)

# ---------- 骨の情報 ----------
def qfrom(u, v):   # u を v に向ける回転（x,y,z,w）
    u = u / np.linalg.norm(u); v = v / np.linalg.norm(v)
    c = np.cross(u, v); w = 1 + u @ v
    q = np.array([c[0], c[1], c[2], w]); return q / np.linalg.norm(q)
def qmul(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return np.array([aw*bx + ax*bw + ay*bz - az*by, aw*by - ax*bz + ay*bw + az*bx, aw*bz + ax*by - ay*bx + az*bw, aw*bw - ax*bx - ay*by - az*bz])
def qinv(q): return np.array([-q[0], -q[1], -q[2], q[3]])
def qrot(q, v):
    p = qmul(qmul(q, [v[0], v[1], v[2], 0]), qinv(q)); return p[:3]
rest, bind, world_q = {}, {}, {n: np.array([0, 0, 0, 1.0]) for n in NAMES}
for n in NAMES:
    par = PARENT[n]
    if par is None: rest[n] = JW[n].tolist(); continue
    if par in LIMB and LIMB[par] == n:     # 手足：ゲームの休みの姿勢は「まっすぐ下」
        rest[n] = [0.0, -float(np.linalg.norm(JW[n] - JW[par])), 0.0]
    else:
        rest[n] = (JW[n] - JW[par]).tolist()
for n in NAMES:   # Aポーズにするための回転（親の向きを打ち消してから）
    par = PARENT[n]
    pq = world_q[par] if par else np.array([0, 0, 0, 1.0])
    if n in LIMB:
        d = qrot(qinv(pq), JW[LIMB[n]] - JW[n])
        q = qfrom(np.array([0, -1.0, 0]), d)
        bind[n] = q.tolist()
        world_q[n] = qmul(pq, q)
    else:
        world_q[n] = pq

# ---------- 書き出し ----------
for k, prim in enumerate(PRIMS):
    r = slice(OFF[k], OFF[k + 1])
    prim['indices'] = glb.add(J, B, (IDX[TP == k] - OFF[k]).astype(np.uint32).reshape(-1), 'INDEX', 34963)
    prim['attributes']['POSITION'] = glb.add(J, B, P[r].astype(np.float32), 'POSITION', 34962)
    prim['attributes']['NORMAL'] = glb.add(J, B, N[r].astype(np.float32), 'NORMAL', 34962)
    prim['attributes']['_SKIN_IDX'] = glb.add(J, B, top[r].astype(np.uint16), '_SKIN_IDX', 34962)
    prim['attributes']['_SKIN_W'] = glb.add(J, B, TW[r].astype(np.float32), '_SKIN_W', 34962)
    prim['attributes'].pop('TANGENT', None)
for m in J.get('materials', []):   # 顔は凹凸の絵を使わない（なめらかな陰影にする）
    if m.get('name') == 'yu_face': m.pop('normalTexture', None)
J['meshes'][0]['extras'] = {'rig': {'names': NAMES, 'rest': rest, 'bind': bind, 'joints': {n: JW[n].tolist() for n in NAMES}, 'height': HEIGHT,
                                    **({'face': json.load(open(FACE_JSON))} if FACE_JSON else {})}}
J['nodes'][0].pop('matrix', None); J['nodes'][0].pop('rotation', None); J['nodes'][0].pop('scale', None); J['nodes'][0].pop('translation', None)
J.pop('extensionsUsed', None) if not J.get('extensionsUsed') else None
glb.write(DST, J, B)
print('OK', DST, 'verts', len(P), 'joints', {n: np.round(JW[n], 3).tolist() for n in ('hips', 'neck', 'head', 'rUA', 'rLA', 'rH', 'rUL', 'rLL', 'rF')})
