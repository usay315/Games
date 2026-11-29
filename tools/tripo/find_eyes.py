# 顔の絵（正面から写したもの）から目の場所をさがす（白目＝明るくて色のうすい所）
# 使い方：python find_eyes.py 顔の絵.png 出力.json
import sys, json
import numpy as np
from PIL import Image
im = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
H, W, _ = im.shape
lum = im.mean(2); sat = im.max(2) - im.min(2)
ys, xs = np.mgrid[0:H, 0:W]
white = (lum > 200) & (sat < 45) & (ys > H * 0.42) & (ys < H * 0.7)   # 目の高さの帯（歯の白は入れない）
eyes = []
for side in (xs < W / 2, xs >= W / 2):
    m = white & side
    yy, xx = ys[m], xs[m]
    # 目のまわり（上のまつげまでふくめる）
    x0, x1, y0, y1 = np.percentile(xx, 2), np.percentile(xx, 98), np.percentile(yy, 2), np.percentile(yy, 98)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2 - (y1 - y0) * 0.12
    eyes.append([round(cx / W, 4), round(cy / H, 4), round((x1 - x0) / 2 * 1.12 / W, 4), round((y1 - y0) / 2 * 1.35 / H, 4)])
json.dump({'eyes': eyes}, open(sys.argv[2], 'w'))
print('eyes (u, v, rx, ry)', eyes)
