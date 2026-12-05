# ゲーム用の効果音を作る：切り出し・フェード・音量そろえ・ループ化・mp3 化。出典（CC0）の一覧も書く
# 使い方：python3 build_sfx.py 素材wavのフォルダ 切り出しフォルダ ライセンスjson 出力フォルダ
import sys, os, json, subprocess, struct
import numpy as np
SRC, SEG, LIC, OUT = sys.argv[1:5]
os.makedirs(OUT, exist_ok=True)
SR = 44100
def load(path):
    raw = open(path, 'rb').read()
    return np.frombuffer(raw[44:], dtype=np.int16).astype(float) / 32768
def src(sid): return load([os.path.join(SRC, f) for f in os.listdir(SRC) if f.endswith(f'_{sid}.wav')][0])
def write_mp3(name, x, kbps=96):
    x = np.clip(x, -1, 1)
    d = (x * 32767).astype(np.int16).tobytes()
    hdr = b'RIFF' + struct.pack('<I', 36 + len(d)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, SR, SR * 2, 2, 16) + b'data' + struct.pack('<I', len(d))
    tmp = os.path.join(OUT, '_tmp.wav'); open(tmp, 'wb').write(hdr + d)
    subprocess.run(['ffmpeg', '-v', 'quiet', '-y', '-i', tmp, '-ac', '1', '-ar', str(SR), '-b:a', f'{kbps}k', os.path.join(OUT, name + '.mp3')], check=True)
    os.remove(tmp)
    return name + '.mp3'
def fade(x, fi=0.003, fo=0.05):
    x = x.copy(); a, b = int(fi * SR), min(int(fo * SR), len(x) // 2)
    if a: x[:a] *= np.linspace(0, 1, a)
    if b: x[-b:] *= np.linspace(1, 0, b) ** 1.5
    return x
def peak_norm(x, db=-1.0): return x / (np.abs(x).max() + 1e-9) * 10 ** (db / 20)
def rms_norm(x, db): return x / (np.sqrt(np.mean(x * x)) + 1e-9) * 10 ** (db / 20)
def hp(x, fc=60):   # 低いゴロゴロ（マイクのふかれ）を軽く切る
    a = np.exp(-2 * np.pi * fc / SR); y = np.zeros_like(x); prev = 0.0; px = 0.0
    for i in range(len(x)): prev = a * (prev + x[i] - px); px = x[i]; y[i] = prev
    return y
def loudest(x, sec):
    n = int(sec * SR); e = np.convolve(x * x, np.ones(n) / n, 'valid'); s = int(np.argmax(e)); return x[s:s + n]
def windows(x, sec, k, gap=1.0):
    n = int(sec * SR); e = np.convolve(x * x, np.ones(n) / n, 'valid'); out = []
    for _ in range(k):
        s = int(np.argmax(e)); out.append(x[s:s + n]); e[max(0, s - int((sec + gap) * SR)): s + int((sec + gap) * SR)] = 0
    return out
def seg(name): return load(os.path.join(SEG, name + '.wav'))

M = {}
def pool(key, items): M[key] = items
# 打つ音（ふつう）：フォアの連続録音から6打＋別録音2つ
pool('hit', [write_mp3(f'hit{i}', peak_norm(fade(hp(seg(n)), 0.001, 0.04))) for i, n in enumerate(
    ['hit_662263_0', 'hit_662263_1', 'hit_662263_2', 'hit_662263_3', 'hit_662263_4', 'hit_662263_5', 'hit_710041_0', 'hit_709678_0'])])
# 強い打球（スマッシュ・強打）
sm = src('412863'); pk = int(np.argmax(np.abs(sm)))
pool('hitHard', [write_mp3('hitHard0', peak_norm(fade(hp(sm[max(0, pk - 200): pk + int(0.35 * SR)]), 0.001, 0.12))),
                 write_mp3('hitHard1', peak_norm(fade(hp(seg('hit_418547_0')), 0.001, 0.1)))])
# バウンド（ふつう）と、弱いバウンド（転がる前）
pool('bounce', [write_mp3(f'bounce{i}', peak_norm(fade(hp(seg(n)), 0.001, 0.04))) for i, n in enumerate(
    ['bounce_533410_0', 'bounce_533410_1', 'bounce_533410_3', 'bounce_533410_5'])])
pool('bounceSoft', [write_mp3(f'bounceSoft{i}', peak_norm(fade(hp(seg(n)), 0.001, 0.04), -4)) for i, n in enumerate(
    ['bounce_394355_0', 'bounce_394355_1', 'bounce_394355_2', 'bounce_394355_3', 'bounce_394355_4'])])
# ネットに当たる：ボールがぶつかる音を低くこもらせる（ゲーム側でさらに低音にする）
pool('net', [write_mp3(f'net{i}', peak_norm(fade(hp(seg(n)), 0.001, 0.06), -3)) for i, n in enumerate(['hit_788265_0', 'hit_788265_2', 'hit_788265_4'])])
# シューズのキュッ
sq = src('190558')
pool('squeak', [write_mp3('squeak0', peak_norm(fade(hp(sq, 200), 0.002, 0.05), -3))])
# ラケットを振るシュッ
sw = []
for i, sid in enumerate(['389590', '562191', '719636']):
    x = src(sid); x = x[: int(0.6 * SR)]
    sw.append(write_mp3(f'swing{i}', peak_norm(fade(hp(x, 120), 0.005, 0.08), -3)))
pool('swing', sw)
# 拍手（小・大）
pool('applause', [write_mp3(f'applause{i}', fade(rms_norm(loudest(hp(src(s)), 3.6), -16), 0.12, 1.4), 80) for i, s in enumerate(['138113', '858309', '138111'])])
pool('cheer', [write_mp3(f'cheer{i}', fade(rms_norm(loudest(hp(src(s)), 4.5), -15), 0.08, 1.8), 80) for i, s in enumerate(['410868', '221567', '397434'])])
# 「おぉー」「あぁー」（いい球・おしい球）と、どよめき（ネットのかすり・ぎりぎり）
ooh = windows(hp(src('264499')), 2.6, 3) + [loudest(hp(src('870652')), 2.6)]
pool('ooh', [write_mp3(f'ooh{i}', fade(rms_norm(x, -17), 0.1, 0.9), 80) for i, x in enumerate(ooh)])
pool('gasp', [write_mp3(f'gasp{i}', fade(rms_norm(loudest(hp(src(s)), 2.2), -17), 0.05, 0.8), 80) for i, s in enumerate(['763993', '764102', '764211', '764320', '763876'])])
# 観客のざわめき（つなぎ目のないループ）：8秒をとり、最後の1秒を最初に重ねる
x = hp(src('381373')); n = int(9 * SR); mid = len(x) // 2
x = x[max(0, mid - n // 2): max(0, mid - n // 2) + n]
L = int(1.0 * SR); body = x[:-L].copy(); tail = x[-L:]
t = np.linspace(0, 1, L); body[:L] = body[:L] * np.sqrt(t) + tail * np.sqrt(1 - t)
M['ambience'] = write_mp3('ambience', rms_norm(body, -24), 64)
json.dump(M, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)
# 出典（CC0：クレジットは不要だが、感謝をこめて記録）
L = json.load(open(LIC))
with open(os.path.join(OUT, 'CREDITS.md'), 'w') as f:
    f.write('# 効果音の出典\n\nすべて Freesound の **CC0（パブリックドメイン）** の音を、切り出し・音量調整して使っています。\n\n')
    for sid, it in L.items():
        f.write(f"- [{it['title']}]({it['page']}) by {it['user']}（{it['license']}）\n")
print(json.dumps(M, indent=1))
