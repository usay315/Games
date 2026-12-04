# 録音から「1打ずつ」切り出して候補にする（打つ音・バウンド）。図（波形＋音の高さ）も作る
# 使い方：python3 sfx_segments.py wavのフォルダ 出力フォルダ id:種類 ...
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw
SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
SR = 44100
def load(path):
    raw = open(path, 'rb').read()
    return np.frombuffer(raw[44:], dtype=np.int16).astype(float) / 32768
def save(path, x):
    x = np.clip(x, -1, 1)
    d = (x * 32767).astype(np.int16).tobytes()
    import struct
    hdr = b'RIFF' + struct.pack('<I', 36 + len(d)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, SR, SR * 2, 2, 16) + b'data' + struct.pack('<I', len(d))
    open(path, 'wb').write(hdr + d)
segs = []
for spec in sys.argv[3:]:
    sid, kind = spec.split(':')
    path = [os.path.join(SRC, f) for f in os.listdir(SRC) if f.endswith(f'_{sid}.wav')][0]
    x = load(path)
    env = np.sqrt(np.convolve(x * x, np.ones(220) / 220, 'same'))   # 5ms
    peak = env.max()
    # 音の始まり：5ms の音量が、直前 30ms の平均の 4 倍を超え、ファイルの最大の 15% 以上
    on = []
    i = 0
    while i < len(x):
        if env[i] > peak * 0.15 and env[i] > 4 * (env[max(0, i - 1323): max(1, i - 200)].mean() + 1e-6):
            on.append(i); i += int(0.15 * SR)
        else: i += 44
    for k, o in enumerate(on):
        s = max(0, o - int(0.004 * SR))
        e = min(len(x), on[k + 1] - int(0.01 * SR) if k + 1 < len(on) else len(x), s + int(0.5 * SR))
        seg = x[s:e].copy()
        # 終わり：-40dB まで下がったところ
        se = np.sqrt(np.convolve(seg * seg, np.ones(220) / 220, 'same'))
        pk = int(np.argmax(se)); end = len(seg)
        for j in range(pk, len(seg)):
            if se[j] < se[pk] * 0.01: end = j; break
        seg = seg[:max(end, pk + int(0.03 * SR))]
        n = len(seg)
        if n < int(0.02 * SR): continue
        fi, fo = int(0.002 * SR), min(int(0.05 * SR), n // 3)
        seg[:fi] *= np.linspace(0, 1, fi); seg[-fo:] *= np.linspace(1, 0, fo)
        p = np.abs(seg).max()
        if p < 1e-4: continue
        sp = np.abs(np.fft.rfft(seg * np.hanning(n))); f = np.fft.rfftfreq(n, 1 / SR)
        cen = float((sp * f).sum() / (sp.sum() + 1e-9))
        decay = (np.argmax(se[pk:] < se[pk] * 0.03) if (se[pk:] < se[pk] * 0.03).any() else len(se) - pk) / SR * 1000
        name = f'{kind}_{sid}_{k}'
        save(os.path.join(OUT, name + '.wav'), seg / p * 0.89)
        segs.append(dict(name=name, src=sid, kind=kind, level=round(float(env[o:o + 2205].max() / peak), 2), dur=round(n / SR * 1000), cen=int(cen), decay=round(float(decay))))
json.dump(segs, open(os.path.join(OUT, 'segments.json'), 'w'), indent=1)
# 図：1つずつ、波形（上）と音の高さ（下）
W, H = 220, 140
cols = 6
rows = (len(segs) + cols - 1) // cols
img = Image.new('RGB', (cols * W, rows * H), 'white')
d = ImageDraw.Draw(img)
for i, sg in enumerate(segs):
    x = load(os.path.join(OUT, sg['name'] + '.wav'))
    ox, oy = (i % cols) * W, (i // cols) * H
    n = len(x); step = max(1, n // (W - 10))
    for j in range(0, W - 10):
        blk = x[j * step:(j + 1) * step]
        if len(blk) == 0: break
        a = float(np.abs(blk).max())
        d.line([(ox + 5 + j, oy + 40 - a * 30), (ox + 5 + j, oy + 40 + a * 30)], fill=(30, 60, 160))
    # 音の高さ（短時間フーリエ、0〜8kHz）
    hop = max(64, n // (W - 10)); win = 512
    for j in range(0, W - 10):
        a0 = j * hop
        if a0 + win > n: break
        s = np.abs(np.fft.rfft(x[a0:a0 + win] * np.hanning(win)))[:93]   # 〜8kHz
        s = np.log10(s + 1e-4); s = (s + 4) / 4
        for k in range(0, 93, 2):
            v = int(max(0, min(1, s[k])) * 255)
            d.point((ox + 5 + j, oy + 130 - k // 2 * 1), fill=(v, v // 2, 255 - v))
    d.text((ox + 4, oy + 2), f"{sg['name']} {sg['dur']}ms c{sg['cen']} lv{sg['level']}", fill='black')
img.save(os.path.join(OUT, 'sheet.png'))
for s in segs: print(s)
