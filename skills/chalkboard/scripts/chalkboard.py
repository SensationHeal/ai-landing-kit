#!/usr/bin/env python3
"""黑板报 · 一个入口（粉笔黑板动画板书：口播声音 + 字幕时间 → 竖屏 MP4）。

依赖：Python 3.10+、ffmpeg；pip install playwright pillow numpy mlx-whisper；playwright install chromium
（转写用 mlx-whisper，只能在 Apple Silicon 的 Mac 上跑。）

  PY=python3；BB=<本 skill 目录>/scripts/chalkboard.py

  $PY $BB 新建 <视频或音频> --题 <短题> [--标题 <顶栏标题>] [--根 <项目根>] [--硬盘夹 <夹>]
        建项目夹（自动编号）、抽声音、算响度、转写、出字幕初稿、放一份场景模板
  $PY $BB 备料 --dir <项目夹> [--重转写]        重做声音 / 响度 / 转写
  $PY $BB 原片字幕 --dir <项目夹> 29.7 71.2 …   原片自带字幕时：截这几秒的字幕条拼成一张图，核转写里可疑的词
  $PY $BB 对字幕 --dir <项目夹>                 校好的 素材/字幕稿.txt → 素材/字幕.srt，并打印每条起止秒
  $PY $BB 构建 --dir <项目夹>                   引擎 + 场景 + 声音 + 字幕 → 离线单文件网页
  $PY $BB 截图 --dir <项目夹> [秒 …] [--末] [--整 秒]   联系表；--末 = 每块板写完那一刻；--整 = 一张原大
  $PY $BB 出片 --dir <项目夹> [--封面秒 秒]      逐帧出 MP4 到移动硬盘，出完自己核规格、响度、抽每块板
  $PY $BB 交付 --dir <项目夹>                   照 发布/交付要点.json 出 00-交付说明.html

规矩：大文件（wav、转写、MP4）写「大文件夹」（环境变量 CHALKBOARD_BIG_DIR，可指向移动硬盘）；ffmpeg 都带 -t；出片不落中间帧文件。这里没有任何上传、发布的代码。
"""
import argparse, base64, difflib, io, json, math, os, re, shutil, subprocess, sys, time
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

SK = Path(__file__).resolve().parents[1]                     # skill 根
默认根 = Path(os.environ.get("CHALKBOARD_ROOT") or Path.cwd() / "黑板报")          # 项目夹放哪：环境变量 CHALKBOARD_ROOT，没设就是当前目录下的「黑板报」
盘根 = Path(os.environ["CHALKBOARD_BIG_DIR"]) if os.environ.get("CHALKBOARD_BIG_DIR") else None  # 大文件放哪：没设就放项目夹里的「大文件」
GPU = (["--use-angle=metal"] if sys.platform == "darwin" else []) + ["--enable-gpu", "--ignore-gpu-blocklist"]
FPS = 30


def 读配(D):
    p = D / "配置.json"
    if not p.exists(): sys.exit(f"这个文件夹里没有 配置.json：{D}")
    c = json.loads(p.read_text(encoding="utf-8"))
    c.setdefault("品牌", ""); c.setdefault("讲述人", ""); c.setdefault("场景", "场景.js"); c.setdefault("画风", "chalk")
    c.setdefault("网页", c.get("输出") or (D.name + ".html"))          # 「输出」是样片02 的旧写法
    c.setdefault("成片", D.name + ".mp4")
    if c.get("版式"): c["画风"] = 版式(c).get("画风", c["画风"])        # 版式自带底子画风（比如暖纸板用 paper）
    return c


def 版式(c):
    """配置.json 里写了「版式」才走这里：读 assets/版式/<名>.json，头像转成内嵌图。没写就完全不碰。"""
    f = SK / "assets" / "版式" / (c["版式"] + ".json")
    if not f.exists(): sys.exit(f"没有这个版式：{f}")
    s = json.loads(f.read_text(encoding="utf-8"))
    for k, 键 in (("series", "系列名"), ("cred", "一句头衔"), ("ep", "集数"), ("keyword", "关键词"), ("头像", "头像")):
        if c.get(键) is not None: s[k] = str(c[键])
    return s


def 写配(D, c): (D / "配置.json").write_text(json.dumps(c, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
def 跑(cmd): subprocess.run([str(x) for x in cmd], check=True)
def 探(src, 项, 流=None):
    cmd = ["ffprobe", "-v", "error"] + (["-select_streams", 流] if 流 else []) + ["-show_entries", 项, "-of", "csv=p=0", str(src)]
    return subprocess.run(cmd, capture_output=True, text=True).stdout.strip().strip(",")
def 响度(src, 秒):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(src), "-t", f"{秒 + .1:.2f}", "-af", "loudnorm=print_format=summary", "-f", "null", "-"], capture_output=True, text=True).stderr
    m = re.search(r"Input Integrated:\s*(-?[\d.]+)", r); return float(m.group(1)) if m else None
def 硬盘夹(c):
    X = Path(c["硬盘夹"])
    if X.parts[:2] == ("/", "Volumes") and len(X.parts) > 2 and not Path("/Volumes", X.parts[2]).exists(): sys.exit(f"移动硬盘 {X.parts[2]} 没插。大文件不往内置盘写，插上再跑。")
    X.mkdir(parents=True, exist_ok=True); return X


# ---------- Whisper 排队 ----------
# 整台电脑同一时间只让一个进程加载 Whisper：large-v3-turbo 一个进程就占 2–4 GB。
# 实测：多个任务同时转写会把 16 GB 内存的 Mac 挤到卡死。
# 用 flock：进程结束（包括被杀）锁自动放开，不会留死锁。别的工具要排进同一队，锁同一个文件就行。
转写锁 = Path.home() / ".cache" / "chalkboard" / "whisper.lock"

@contextmanager
def 转写排队(名):
    import fcntl, os
    转写锁.parent.mkdir(parents=True, exist_ok=True)
    f = open(转写锁, "a+"); t0 = time.time(); 等过 = False
    try: fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        f.seek(0); 谁 = f.read().strip() or "另一个进程"
        print(f"排队：{谁} 正在转写，这台电脑一次只转一条，等它转完……", flush=True); 等过 = True
        fcntl.flock(f, fcntl.LOCK_EX)                           # 阻塞等，前一个一放锁马上接上
    f.seek(0); f.truncate(); f.write(f"「{名}」（pid {os.getpid()}，{datetime.now():%H:%M:%S} 起）"); f.flush()
    if 等过: print(f"轮到了（排了 {time.time() - t0:.0f} 秒），开始转写", flush=True)
    try: yield
    finally:
        f.seek(0); f.truncate(); f.flush(); fcntl.flock(f, fcntl.LOCK_UN); f.close()


# ---------- 出片限流 ----------
# 出片 = 一个无头 Chromium 逐帧截图 + 一个 ffmpeg 编码，一条约 1 GB。整台电脑同一时间限流排队。
# 用 flock：进程结束（包括被杀）槽位自动放开。实测 16 GB 的 Mac 同时出 3 条会卡死，所以默认 1；内存大可调环境变量。
出片槽数 = int(os.environ.get("CHALKBOARD_RENDER_SLOTS", "1"))

def 出片排队(名):
    import fcntl, os
    转写锁.parent.mkdir(parents=True, exist_ok=True)
    t0 = time.time(); 说过 = False
    while True:
        for k in range(出片槽数):
            f = open(转写锁.parent / f"出片槽{k + 1}.lock", "a+")
            try: fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                f.close(); continue
            f.seek(0); f.truncate(); f.write(f"「{名}」（pid {os.getpid()}，{datetime.now():%H:%M:%S} 起）"); f.flush()
            if 说过: print(f"轮到了（排了 {time.time() - t0:.0f} 秒），开始出片", flush=True)
            return f                                            # 调用方拿着它；函数返回或进程退出时自动放开
        if not 说过:
            print(f"排队：已经有 {出片槽数} 条在出片，这台电脑一次最多出 {出片槽数} 条，等前面的出完……", flush=True); 说过 = True
        time.sleep(5)


def 放掉模型():
    # mlx_whisper 转完会把模型一直缓存在 ModelHolder 里；进程接着干别的活时就一直占着几个 G
    import gc
    from mlx_whisper.transcribe import ModelHolder
    import mlx.core as mx
    ModelHolder.model = None; ModelHolder.model_path = None; gc.collect(); mx.clear_cache()


# ---------- 新建 / 备料 ----------
def 新建(a):
    src = Path(a.src).expanduser().resolve()
    if not src.exists(): sys.exit(f"找不到：{src}")
    根 = Path(a.根).expanduser() if a.根 else 默认根
    号 = [int(m.group(1)) for p in 根.iterdir() for m in [re.match(r"(?:黑板报-|动画板书-样片)(\d+)", p.name)] if m] if 根.exists() else []
    n = max(号, default=0) + 1; 题 = a.题.strip().replace("/", "·"); 名 = f"黑板报-{n:02d}-{题}"
    D = 根 / 名
    if D.exists(): sys.exit(f"已经有这个文件夹了：{D}")
    (D / "素材").mkdir(parents=True); (D / "发布").mkdir(); (D / "检查").mkdir()
    c = {"编号": f"{n:02d}", "短题": 题, "标题": a.标题 or 题, "品牌": a.品牌 or "", "讲述人": a.讲述人 or "", "原片": str(src),
         "硬盘夹": str(Path(a.硬盘夹).expanduser() if a.硬盘夹 else (盘根 / f"{n:02d}-{题}" if 盘根 else D / "大文件")),
         "场景": "场景.js", "网页": 名 + ".html", "成片": f"黑板报{n:02d}-{题}.mp4", "封面秒": None, "画风": "chalk", "建于": datetime.now().strftime("%Y-%m-%d %H:%M")}
    写配(D, c)
    t = (SK / "assets" / "场景模板.js").read_text(encoding="utf-8")
    (D / "场景.js").write_text(t.replace("{{名}}", 名).replace("{{日期}}", datetime.now().strftime("%Y-%m-%d")).replace("{{原片}}", str(src)), encoding="utf-8")
    print("项目夹：", D); 备料(argparse.Namespace(dir=str(D), 重转写=False))
    print("\n下一步：① 读转写、定结构；可疑的词用「原片字幕」核 ② 校 素材/字幕稿.txt（一行一条，≤15 字）③ 对字幕 ④ 写 场景.js ⑤ 构建、截图")


def 备料(a):
    import numpy as np, wave
    D = Path(a.dir).resolve(); c = 读配(D); X = 硬盘夹(c); src = c["原片"]
    if not Path(src).exists(): sys.exit(f"原片不在了：{src}")
    dur = float(探(src, "format=duration")); T = f"{dur + .05:.2f}"; wav = X / "口播-16k.wav"
    跑(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", src, "-t", T, "-vn", "-ac", "1", "-ar", "16000", wav])
    跑(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", src, "-t", T, "-vn", "-c:a", "libmp3lame", "-b:a", "128k", D / "素材" / "口播.mp3"])
    w = wave.open(str(wav)); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768; sr = w.getframerate()
    n = int(len(x) / sr * FPS); rms = np.array([np.sqrt(np.mean(x[int(i * sr / FPS): int((i + 1) * sr / FPS)] ** 2) + 1e-12) for i in range(n)])
    env = "".join(str(int(v)) for v in np.clip(np.round(rms / np.percentile(rms, 98) * 9), 0, 9))   # 每帧一位数：讲述人嘴形用
    (D / "素材" / "响度.txt").write_text(env)
    c["时长"] = round(n / FPS, 3); c["原片响度"] = 响度(src, dur); c["原片有画面"] = bool(探(src, "stream=width", "v:0")); 写配(D, c)
    js = X / "转写-原始.json"
    if a.重转写 or not js.exists():
        with 转写排队(D.name):                                  # 多个会话同时备料时在这里排队，一次只转一条
            import mlx_whisper
            try:
                r = mlx_whisper.transcribe(str(wav), path_or_hf_repo="mlx-community/whisper-large-v3-turbo", language="zh", word_timestamps=True, condition_on_previous_text=False,
                                           initial_prompt="以下是普通话口播，简体中文，带标点。这条讲：" + c["标题"] + "。" + c.get("转写提示词", ""))
                # 提示里带上这条的题目和关键词，转写才认得领域词；还不准就在 配置.json 加「转写提示词」（比如本行业常用词）再 备料 --重转写
            finally:
                放掉模型()                                        # 先放掉模型再放锁，下一个排队的才不会叠着占内存
        js.write_text(json.dumps(r, ensure_ascii=False), encoding="utf-8")
    r = json.loads(js.read_text(encoding="utf-8"))
    稿 = D / "素材" / "字幕稿.txt"
    if not 稿.exists(): 稿.write_text("\n".join(s["text"].strip() for s in r["segments"]) + "\n", encoding="utf-8")
    print(f"时长 {dur:.2f} 秒（{n} 帧）；原片响度 {c['原片响度']} LUFS；原片{'有' if c['原片有画面'] else '没有'}画面；转写 {len(r['segments'])} 段 → {js}")
    print("—— 转写（带噪声：否定词、专业词、他/她、漏字都要核）——")
    for s in r["segments"]: print(f"{s['start']:7.2f}-{s['end']:7.2f}  {s['text'].strip()}")


def 原片字幕(a):
    from PIL import Image, ImageDraw
    D = Path(a.dir).resolve(); c = 读配(D); src = c["原片"]
    if not c.get("原片有画面", True) or not 探(src, "stream=width", "v:0"): sys.exit("原片没有画面（是纯音频），没有自带字幕可核：可疑的词问讲述人本人。")
    lo, hi = [float(x) for x in a.带.split(",")]; ims = []
    for t in a.秒:
        r = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-ss", str(t), "-i", src, "-frames:v", "1", "-t", "1",
                            "-vf", f"crop=iw:ih*{hi - lo:.3f}:0:ih*{lo:.3f},scale=540:-2", "-f", "image2pipe", "-c:v", "png", "-"], capture_output=True)
        im = Image.open(io.BytesIO(r.stdout)).convert("RGB"); ImageDraw.Draw(im).text((5, 3), f"{t}s", fill="#ffee00"); ims.append(im)
    h = max(i.height for i in ims); sh = Image.new("RGB", (1080, h * math.ceil(len(ims) / 2)), "#000")
    for i, im in enumerate(ims): sh.paste(im, ((i % 2) * 540, (i // 2) * h))
    out = D / "检查" / "原片字幕.jpg"; out.parent.mkdir(exist_ok=True); sh.save(out, quality=88)
    print("已出（Read 它来看）：", out, "；字幕条不在这一带就换 --带 起,止（占画面高度的比例）")


# ---------- 对字幕 ----------
def 对字幕(a):
    D = Path(a.dir).resolve(); c = 读配(D); r = json.loads((Path(c["硬盘夹"]) / "转写-原始.json").read_text(encoding="utf-8"))
    keep = lambda ch: bool(re.match(r"[0-9A-Za-z一-鿿]", ch)); ref = []
    for s in r["segments"]:
        for w in s.get("words", []):
            cs = [ch for ch in w["word"] if keep(ch)]
            for i, ch in enumerate(cs): ref.append((ch, w["start"] + (w["end"] - w["start"]) * i / len(cs), w["start"] + (w["end"] - w["start"]) * (i + 1) / len(cs)))
    lines = [l.strip() for l in (D / "素材" / "字幕稿.txt").read_text(encoding="utf-8").splitlines() if l.strip()]
    hyp = [(ch, li) for li, l in enumerate(lines) for ch in l if keep(ch)]
    sm = difflib.SequenceMatcher(None, [x for x, _ in hyp], [x for x, _, _ in ref], autojunk=False)
    t0 = [None] * len(hyp); t1 = [None] * len(hyp)
    for b in sm.get_matching_blocks():
        for k in range(b.size): t0[b.a + k] = ref[b.b + k][1]; t1[b.a + k] = ref[b.b + k][2]
    对上 = sum(x is not None for x in t0)
    for i in range(len(hyp)):                                 # 改过的字夹在前后两个对上的字中间
        if t0[i] is None:
            p = next((t1[j] for j in range(i - 1, -1, -1) if t1[j] is not None), 0.0)
            q = next((t0[j] for j in range(i + 1, len(hyp)) if t0[j] is not None), p + .3)
            t0[i] = p; t1[i] = max(p, min(q, p + .35))
    cues = []
    for li, l in enumerate(lines):
        idx = [i for i, (_, k) in enumerate(hyp) if k == li]
        if idx: cues.append([t0[idx[0]], t1[idx[-1]], l])
    for i, q in enumerate(cues):
        nxt = cues[i + 1][0] if i + 1 < len(cues) else q[1] + .8
        q[1] = max(q[0] + .3, min(nxt - .02, q[1] + .45))
    f = lambda t: (lambda ms: f"{ms // 3600000:02d}:{ms % 3600000 // 60000:02d}:{ms % 60000 // 1000:02d},{ms % 1000:03d}")(int(round(t * 1000)))  # 先整体取整到毫秒，23.9996 不再写成 23,000
    (D / "素材" / "字幕.srt").write_text("\n".join(f"{i + 1}\n{f(q[0])} --> {f(q[1])}\n{q[2]}\n" for i, q in enumerate(cues)), encoding="utf-8")
    长 = [q[2] for q in cues if len(q[2]) > 15]
    print(f"字幕 {len(cues)} 条；字对上 {对上}/{len(hyp)}" + (f"；超过 15 字的 {len(长)} 条（字会缩小）：{长[:4]}" if 长 else ""))
    if 对上 < len(hyp) * .9: print("⚠ 对上的字不到九成：字幕稿和录音差得多，检查是不是漏了一段或贴错了稿")
    for q in cues: print(f"{q[0]:7.2f} {q[1]:7.2f}  {q[2]}")


# ---------- 构建 ----------
def srt_cues(p):
    cues = []
    for blk in re.split(r"\n\s*\n", p.read_text(encoding="utf-8").strip()):
        ls = blk.strip().splitlines()
        m = re.match(r"(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)", ls[1]) if len(ls) >= 3 else None
        if not m: continue
        g = [int(x) for x in m.groups()]
        cues.append({"s": round(g[0] * 3600 + g[1] * 60 + g[2] + g[3] / 1000, 3), "e": round(g[4] * 3600 + g[5] * 60 + g[6] + g[7] / 1000, 3), "text": " ".join(ls[2:]).strip()})
    return cues


def 构建(a):
    D = Path(a.dir).resolve(); c = 读配(D)
    engine = (SK / "assets" / "引擎" / "板书引擎.js").read_text(encoding="utf-8"); scene = (D / c["场景"]).read_text(encoding="utf-8")
    for 名, js in (("引擎", engine), ("场景", scene)): assert "</script" not in js, f"{名} 里有 </script，不能内嵌"
    cues = srt_cues(D / "素材" / "字幕.srt"); env = (D / "素材" / "响度.txt").read_text().strip()
    media = {"dur": round(len(env) / FPS, 3), "cues": cues, "env": env, "title": c["标题"], "brand": c["品牌"], "narrator": c.get("讲述人", ""), "theme": c["画风"]}
    if c.get("版式"):
        sk = 版式(c); 头 = sk.pop("头像", "")                         # 头像：配置.json 写「头像」: "<jpg 路径>"；不写就不放头像
        if 头:
            像 = Path(头).expanduser() if Path(头).expanduser().is_absolute() else D / 头
            if not 像.exists(): sys.exit(f"头像文件不在：{像}")
            sk["portrait"] = "data:image/jpeg;base64," + base64.b64encode(像.read_bytes()).decode()
        media["skin"] = sk
    html = (SK / "assets" / "网页模板.html").read_text(encoding="utf-8").replace("/*ENGINE*/", engine).replace("/*SCENE*/", scene) \
        .replace("/*MEDIA*/", json.dumps(media, ensure_ascii=False)).replace("AUDIO_B64", base64.b64encode((D / "素材" / "口播.mp3").read_bytes()).decode()).replace("{{TITLE}}", c["标题"])
    out = D / c["网页"]; out.write_text(html, encoding="utf-8")
    if len(c["标题"]) > 22: print(f"⚠ 顶栏标题 {len(c['标题'])} 个字，超过 22 个会顶到边")
    print(f"已出：{out}  （{out.stat().st_size / 1e6:.1f} MB，时长 {media['dur']} 秒，字幕 {len(cues)} 条）"); return out


# ---------- 截图 / 出片 ----------
class 页:
    def __init__(self, D, c):
        from playwright.sync_api import sync_playwright
        self.html = D / c["网页"]
        if not self.html.exists(): sys.exit("还没有网页，先跑 构建")
        self.pw = sync_playwright().start(); self.b = self.pw.chromium.launch(args=GPU)
        self.pg = self.b.new_page(viewport={"width": 1080, "height": 1920}); self.错 = []
        self.pg.on("console", lambda m: self.错.append(m.text) if m.type == "error" else None); self.pg.on("pageerror", lambda e: self.错.append(str(e)))
        self.pg.goto(self.html.as_uri() + "#render&theme=" + c["画风"]); self.pg.wait_for_function("window.__ready===true", timeout=30000)
        self.dur = self.pg.evaluate("window.__B.DUR"); cams = self.pg.evaluate("window.__B.cams")
        # 每块板写完的那一刻 = 镜头开始往下一块板走之前；最后一块 = 片尾
        self.末 = [round(x["t"] - .05, 2) for x, y in zip(cams, cams[1:]) if math.hypot(y["x"] - x["x"], y["y"] - x["y"]) > 500 and x["t"] > .1] + [round(self.dur - .1, 2)]
    def 帧(self, t, 质=None):
        self.pg.evaluate(f"window.__seek({t:.5f})")
        return self.pg.screenshot(type="png") if 质 is None else self.pg.screenshot(type="jpeg", quality=质)
    def 关(self): self.b.close(); self.pw.stop()


def 截图(a):
    from PIL import Image
    D = Path(a.dir).resolve(); c = 读配(D); P = 页(D, c); out = D / "检查"; out.mkdir(exist_ok=True)
    if a.整 is not None:
        f = out / f"整帧-{a.整:g}秒.png"; f.write_bytes(P.帧(a.整)); P.关(); print("已出（Read 它来看）：", f); return
    ts = sorted(set([float(x) for x in a.秒] + (P.末 if a.末 or not a.秒 else [])))
    ims = [Image.open(io.BytesIO(P.帧(t))).convert("RGB") for t in ts]; 错 = P.错[:5]; P.关()
    w, h = (540, 960) if len(ims) <= 4 else (360, 640); cols = min(len(ims), 4 if len(ims) <= 4 else 6)
    sh = Image.new("RGB", (cols * w, math.ceil(len(ims) / cols) * h), "#000")
    for i, im in enumerate(ims): sh.paste(im.resize((w, h), Image.LANCZOS), ((i % cols) * w, (i // cols) * h))
    f = out / f"截图-{datetime.now():%H%M%S}.png"; sh.save(f)
    if 错: print("⚠ 页面报错：", 错)
    print("秒：", ts, "（从左到右、从上到下）"); print("每块板写完的秒：", P.末); print("已出（Read 它来看）：", f)


def 出片(a):
    from PIL import Image
    D = Path(a.dir).resolve(); c = 读配(D); X = 硬盘夹(c); out = X / c["成片"]; (D / "发布").mkdir(exist_ok=True)
    n = len((D / "素材" / "响度.txt").read_text().strip()); dur = n / FPS
    _槽 = 出片排队(D.name)                                        # 全机一次只出 1 条（见「出片限流」）
    src = c["原片"] if Path(c["原片"]).exists() else str(D / "素材" / "口播.mp3")
    P = 页(D, c); 封 = a.封面秒 if a.封面秒 is not None else (c.get("封面秒") if c.get("封面秒") is not None else P.末[0])
    (D / "发布" / "封面.png").write_bytes(P.帧(封))
    ff = subprocess.Popen(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "mjpeg", "-i", "-", "-i", src,
                           "-map", "0:v", "-map", "1:a", "-vf", "scale=in_range=full:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "18",
                           "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", "-t", f"{dur:.3f}", str(out)], stdin=subprocess.PIPE)
    t0 = time.time()
    for i in range(n):
        ff.stdin.write(P.帧(封 if i == 0 else i / FPS, 96))          # 第 0 帧放封面：平台从第一帧取封面
        if i % 600 == 0: print(f"帧 {i}/{n}  已用 {time.time() - t0:.0f} 秒", flush=True)
    末, 错 = P.末, P.错[:5]; P.关(); ff.stdin.close()
    if ff.wait() != 0: sys.exit("ffmpeg 没出成")
    # 出完自己核：规格、帧数、响度，再从成片里抽每块板写完的那一帧
    宽高 = 探(out, "stream=width,height", "v:0").replace(",", "×"); 帧数 = int(探(out, "stream=nb_frames", "v:0") or 0); 成响 = 响度(out, dur)
    ims = []
    for t in 末:
        r = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-ss", f"{t:.2f}", "-i", str(out), "-frames:v", "1", "-t", "1", "-vf", "scale=360:640", "-f", "image2pipe", "-c:v", "png", "-"], capture_output=True)
        ims.append(Image.open(io.BytesIO(r.stdout)).convert("RGB"))
    cols = 3 if len(ims) > 4 else len(ims); sh = Image.new("RGB", (cols * 370 - 10, math.ceil(len(ims) / cols) * 650 - 10), "#F7F5EF")
    for i, im in enumerate(ims): sh.paste(im, ((i % cols) * 370, (i // cols) * 650))
    sh.save(D / "发布" / "各块板.jpg", quality=84)
    info = {"成片": str(out), "宽高": 宽高, "帧数": 帧数, "应有帧数": n, "时长": round(dur, 2), "大小MB": round(out.stat().st_size / 1e6, 1), "响度": 成响, "原片响度": c.get("原片响度"),
            "封面秒": 封, "各块末秒": 末, "出片用秒": round(time.time() - t0), "出于": datetime.now().strftime("%Y-%m-%d %H:%M")}
    (D / "发布" / "成片信息.json").write_text(json.dumps(info, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    坏 = [x for x in [帧数 != n and f"帧数 {帧数} ≠ {n}", 宽高 != "1080×1920" and f"宽高 {宽高}", (成响 is not None and c.get("原片响度") is not None and abs(成响 - c["原片响度"]) > 1) and f"响度差 {成响} / {c['原片响度']}", 错 and f"页面报错 {错}"] if x]
    print(json.dumps(info, ensure_ascii=False, indent=1)); print("⚠ 没过：" + "；".join(坏) if 坏 else "规格、帧数、响度都对。每块板的图：" + str(D / "发布" / "各块板.jpg") + "（Read 它，逐块看过再交付）")


# ---------- 交付说明 ----------
要点样 = {"一句话": "（这条是什么、用的哪条声音）", "理解": "", "板表": [["1 开篇", "0:00–0:30", "讲什么", "板上的重点"]],
       "同步核对": "写到一半的时刻截了 _ 个、每块写完的时刻截了 _ 个，逐张看过字幕和板上进度对得上。", "原话核对": "板上的字全部取自原话，只截短。可疑的词怎么核的：_",
       "字幕": "转写错的已改：_", "版面": "每块板写完的样子逐张看过，没有字压字、没有被裁掉的字。", "提醒": ["（没验证的、要讲述人知道的，一条一句）"], "待定": ["（要讲述人定的，一条一句；没有就留空数组）"]}


def 交付(a):
    D = Path(a.dir).resolve(); c = 读配(D); 点 = D / "发布" / "交付要点.json"; 信 = D / "发布" / "成片信息.json"
    if not 信.exists(): sys.exit("还没出片（没有 发布/成片信息.json）")
    if not 点.exists():
        点.write_text(json.dumps(要点样, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"); sys.exit(f"先把这份填了再跑一次：{点}")
    k = json.loads(点.read_text(encoding="utf-8")); i = json.loads(信.read_text(encoding="utf-8"))
    if "_" in json.dumps(k, ensure_ascii=False) or "（" == k["一句话"][:1]: print("⚠ 交付要点里还有没填的空（_ 或括号里的提示）")
    分秒 = f"{int(i['时长'] // 60)} 分 {int(round(i['时长'] % 60))} 秒"
    li = lambda xs: "\n".join(f"  <p>{x}</p>" for x in xs) or "  <p>没有。</p>"
    rep = {"{{名}}": D.name, "{{标题}}": c["标题"], "{{一句话}}": k["一句话"], "{{日期}}": i["出于"][:10], "{{成片}}": i["成片"], "{{网页}}": c["网页"],
           "{{规格}}": f"{i['宽高']} 竖屏、30 帧、{分秒}、{i['大小MB']:g} MB，H.264 + AAC。第一帧是封面（第 {i['封面秒']:g} 秒的画面），另存了一张 <code>发布/封面.png</code>。",
           "{{理解}}": f'<p class="note">{k["理解"]}</p>' if k.get("理解") else "",
           "{{图}}": base64.b64encode((D / "发布" / "各块板.jpg").read_bytes()).decode(),
           "{{板表}}": "\n".join("  <tr>" + "".join(f"<td>{x}</td>" for x in r) + "</tr>" for r in k["板表"]),
           "{{V1}}": f"声音就是原片的口播，{i['时长']:g} 秒，没剪没改。成片响度 {i['响度']} LUFS，原片 {i['原片响度']}。",
           "{{V2}}": k["同步核对"], "{{V3}}": k["原话核对"], "{{V4}}": k["字幕"], "{{V6}}": k["版面"],
           "{{V5}}": f"MP4：{i['宽高']}、30 帧、{i['帧数']} 帧（应有 {i['应有帧数']}）、{i['时长']:g} 秒、{i['大小MB']:g} MB；第 0 帧是封面。",
           "{{提醒}}": li(k.get("提醒") or []), "{{待定}}": li(k.get("待定") or []), "{{原片}}": c["原片"]}
    t = (SK / "assets" / "交付说明模板.html").read_text(encoding="utf-8")
    for x, y in rep.items(): t = t.replace(x, str(y))
    out = D / "00-交付说明.html"; out.write_text(t, encoding="utf-8"); print("已出：", out)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); sub = ap.add_subparsers(dest="做", required=True)
    s = sub.add_parser("新建"); s.add_argument("src"); s.add_argument("--题", required=True); s.add_argument("--标题"); s.add_argument("--根"); s.add_argument("--硬盘夹"); s.add_argument("--品牌"); s.add_argument("--讲述人")
    s = sub.add_parser("备料"); s.add_argument("--dir", required=True); s.add_argument("--重转写", action="store_true")
    s = sub.add_parser("原片字幕"); s.add_argument("--dir", required=True); s.add_argument("秒", nargs="+", type=float); s.add_argument("--带", default="0.695,0.81")
    for n in ("对字幕", "构建", "交付"): sub.add_parser(n).add_argument("--dir", required=True)
    s = sub.add_parser("截图"); s.add_argument("--dir", required=True); s.add_argument("秒", nargs="*"); s.add_argument("--末", action="store_true"); s.add_argument("--整", type=float)
    s = sub.add_parser("出片"); s.add_argument("--dir", required=True); s.add_argument("--封面秒", type=float)
    a = ap.parse_args(); {"新建": 新建, "备料": 备料, "原片字幕": 原片字幕, "对字幕": 对字幕, "构建": 构建, "截图": 截图, "出片": 出片, "交付": 交付}[a.做](a)
