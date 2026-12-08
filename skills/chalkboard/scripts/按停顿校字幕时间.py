#!/usr/bin/env python3
"""黑板报 · 按停顿校字幕时间（合成声音用）。

为什么要它：声音是 TTS / 声音复刻合成的时候，`chalkboard.py 对字幕` 用的 whisper 字时间整体早 0.3–0.7 秒，
板书照着它排会「剧透」；TTS 服务自带的 .srt 句首也常有比声音晚半秒的（那一刻还在说上一句），也不能直接用。
合成声的停顿很干净，所以拿声音里的停顿把每条字幕的起点挪准。

用法（先跑 对字幕，再跑这个）：
    $PY 按停顿校字幕时间.py --dir <项目夹> [--对照 <TTS 给的 .srt>]

  · 读 配置.json 的「硬盘夹」/口播-16k.wav 和 素材/字幕.srt；转写对齐的原样另存 素材/字幕-转写对齐.srt。
  · 每条的起点挪到附近那段停顿的末尾；附近没有停顿（行断在句中）就按前一条的偏移推。终点 = 停顿开始后 0.45 秒或下一条之前。
  · 校过一次会记下（素材/.字幕已校），再跑不会在校过的上面再挪一遍；改了字幕稿重新 对字幕 之后再跑，会自动从新的转写对齐起算。
  · 打印每条：起止秒、怎么定的（停 = 对到停顿 / 推 = 按偏移推 / ! = 挤了往后让）、比转写挪了多少；给了 --对照 就再列 TTS 的句首。
  · 字幕稿的行尽量断在原稿的逗号、句号处，这样每条起点都有停顿可对。

只读声音、只改 素材/字幕.srt，不碰别的。
"""
import argparse, hashlib, json, re, shutil, sys, wave
from pathlib import Path

import numpy as np


def 读srt(p):
    out = []
    for blk in re.split(r"\n\s*\n", Path(p).read_text(encoding="utf-8").strip()):
        ls = blk.strip().splitlines()
        m = re.match(r"(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)", ls[1]) if len(ls) >= 3 else None
        if not m: continue
        g = [int(x) for x in m.groups()]
        out.append([g[0] * 3600 + g[1] * 60 + g[2] + g[3] / 1000, g[4] * 3600 + g[5] * 60 + g[6] + g[7] / 1000, " ".join(ls[2:])])
    return out


def 停顿(wav):
    w = wave.open(str(wav)); sr = w.getframerate()
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    hop = int(sr * .01); n = len(x) // hop
    db = 20 * np.log10(np.array([np.sqrt(np.mean(x[i * hop:(i + 1) * hop] ** 2) + 1e-12) for i in range(n)]))
    sil = db < np.percentile(db, 95) - 22                     # 比响的地方低 22 dB 算停顿
    P, i = [], 0
    while i < n:
        if sil[i]:
            j = i
            while j < n and sil[j]: j += 1
            P.append([i / 100, j / 100]); i = j
        else: i += 1
    M = []
    for a, b in P:                                            # 中间夹着不到 0.06 秒的杂音，算一段
        if M and a - M[-1][1] <= .06: M[-1][1] = b
        else: M.append([a, b])
    return [p for p in M if p[1] - p[0] >= .12]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dir", required=True); ap.add_argument("--对照")
    a = ap.parse_args()
    D = Path(a.dir).expanduser().resolve(); c = json.loads((D / "配置.json").read_text(encoding="utf-8"))
    wav = Path(c["硬盘夹"]) / "口播-16k.wav"; 字幕 = D / "素材" / "字幕.srt"; 原 = D / "素材" / "字幕-转写对齐.srt"; 记 = D / "素材" / ".字幕已校"
    if not wav.exists(): sys.exit(f"没有 {wav}（移动硬盘插着吗、跑过 新建 / 备料 吗）")
    if not 字幕.exists(): sys.exit("先跑 黑板报.py 对字幕")
    已校 = 记.exists() and 记.read_text().strip() == hashlib.md5(字幕.read_bytes()).hexdigest()
    if 已校:
        if not 原.exists(): sys.exit("字幕.srt 已经校过，但找不到 字幕-转写对齐.srt：重新跑 对字幕 再来")
        print("字幕.srt 是上次校过的，这次从 字幕-转写对齐.srt 起算")
    else:
        shutil.copy(字幕, 原)
    cues = 读srt(原); M = 停顿(wav); 尾 = float(c.get("时长") or cues[-1][1])

    new, off = [], 0.0
    for k, (s, e, t) in enumerate(cues):
        cand = [p for p in M if s - .45 <= p[1] <= s + .9]   # 转写多半偏早，往后多看一点
        if k == 0:
            ns, how = (max(0.0, M[0][1] - .02), "头") if M and M[0][0] < .05 else (s, "头")
        elif cand:
            p = min(cand, key=lambda p: abs(p[1] - (s + .25))); ns = p[1] - .03; off = ns - s; how = "停"
        else:
            ns, how = s + off, "推"
        if new and ns <= new[-1][0] + .25: ns = new[-1][0] + .25; how += "!"
        new.append([ns, None, t, how, s])
    for k, q in enumerate(new):
        nxt = new[k + 1][0] if k + 1 < len(new) else 尾
        ps = [p for p in M if q[0] + .3 < p[0] < nxt + .01]
        说完 = ps[-1][0] if ps and ps[-1][1] >= nxt - .05 else nxt
        q[1] = max(q[0] + .3, min(nxt - .02, 说完 + .45) if nxt - q[0] > .4 else nxt - .02)

    f = lambda t: (lambda ms: f"{ms // 3600000:02d}:{ms % 3600000 // 60000:02d}:{ms % 60000 // 1000:02d},{ms % 1000:03d}")(int(round(t * 1000)))  # 先整体取整到毫秒，23.9996 不再写成 23,000
    字幕.write_text("\n".join(f"{i + 1}\n{f(q[0])} --> {f(q[1])}\n{q[2]}\n" for i, q in enumerate(new)), encoding="utf-8")
    记.write_text(hashlib.md5(字幕.read_bytes()).hexdigest())

    vs = [v[0] for v in 读srt(a.对照)] if a.对照 else []
    for q in new:
        对 = ""
        if vs:
            near = min(vs, key=lambda v: abs(v - q[0]))
            if abs(q[0] - near) < .8: 对 = f"TTS{near:7.2f}({q[0] - near:+.2f})"
        print(f"{q[0]:7.2f} {q[1]:7.2f} {q[3]:3s} 转写{q[4]:7.2f}({q[0] - q[4]:+.2f}) {对:20s} {q[2]}")
    推 = sum(q[3].startswith("推") for q in new)
    print(f"\n已写 {字幕}：{len(new)} 条，{len(new) - 推} 条对到停顿、{推} 条按偏移推。后面排板书的时间看这份打印。")


if __name__ == "__main__":
    main()
