# Freesound から CC0（自由に使える・クレジット不要）の音の候補を集める（検索ページの試聴用 MP3 を保存）
# 使い方：python3 freesound_collect.py 出力フォルダ
# ・検索は「Creative Commons 0」だけに絞る。使う音は、あとで各ページのライセンスも確認する（verify）
import sys, re, json, os, time, html, urllib.parse, urllib.request
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
UA = {'User-Agent': 'Mozilla/5.0 (kids tennis game; asset search)'}
QUERIES = {
    'hit': ['tennis ball hit', 'tennis racket hit', 'tennis forehand', 'tennis serve hit', 'tennis volley', 'tennis shot'],
    'bounce': ['tennis ball bounce', 'tennis ball bounce court', 'ball bounce concrete'],
    'squeak': ['sneaker squeak', 'shoe squeak court', 'basketball shoe squeak'],
    'applause': ['tennis applause', 'crowd applause', 'stadium applause', 'clapping crowd'],
    'crowd': ['crowd ooh', 'crowd gasp', 'crowd cheer', 'stadium crowd ambience', 'crowd murmur'],
    'swing': ['racket swing whoosh', 'swing whoosh', 'whoosh fast'],
    'net': ['tennis net', 'ball hits net'],
    'step': ['footsteps sneakers hard court', 'running sneakers'],
    'umpire': ['umpire', 'tennis umpire', 'out call'],
}
def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=40) as r: return r.read()
items = {}
for cat, qs in QUERIES.items():
    for q in qs:
        url = 'https://freesound.org/search/?' + urllib.parse.urlencode({'q': q, 'f': 'license:"Creative Commons 0"'})
        try: s = get(url).decode('utf-8', 'ignore')
        except Exception as e: print('fail', q, e); continue
        for m in re.finditer(r'data-similar-sounds-modal-url="/people/([^/]+)/sounds/(\d+)/similar/', s):
            blk = s[m.start(): m.start() + 2500]
            mp3 = re.search(r'data-mp3="([^"]+)"', blk); title = re.search(r'data-title="([^"]*)"', blk); dur = re.search(r'data-duration="([\d.]+)"', blk)
            if not mp3: continue
            sid = m.group(2)
            if sid in items: continue
            items[sid] = {'id': sid, 'user': m.group(1), 'title': html.unescape(title.group(1)) if title else '', 'duration': float(dur.group(1)) if dur else None,
                          'cat': cat, 'query': q, 'page': f'https://freesound.org/people/{m.group(1)}/sounds/{sid}/', 'mp3': mp3.group(1).replace('-lq.mp3', '-hq.mp3')}
        time.sleep(1.0)
    print(cat, sum(1 for v in items.values() if v['cat'] == cat))
# 短いものだけ（長い環境音は crowd/applause のみ 40 秒まで）
for sid, it in list(items.items()):
    lim = 40 if it['cat'] in ('applause', 'crowd') else 8
    if it['duration'] and it['duration'] > lim: del items[sid]; continue
    fn = os.path.join(OUT, f"{it['cat']}_{sid}.mp3")
    if not os.path.exists(fn):
        try: open(fn, 'wb').write(get(it['mp3'])); time.sleep(0.3)
        except Exception as e: print('dl fail', sid, e); del items[sid]; continue
    it['file'] = fn
json.dump(items, open(os.path.join(OUT, 'candidates.json'), 'w'), ensure_ascii=False, indent=1)
print('candidates', len(items))
