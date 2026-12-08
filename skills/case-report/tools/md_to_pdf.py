#!/usr/bin/env python3
"""
md_to_pdf.py — Markdown → PDF 转换器（个案报告版）
方案：Pandoc → HTML（CSS 内嵌）→ Chrome CDP Page.printToPDF（自定义页眉页脚）
用法：python3 md_to_pdf.py <输入.md> <输出.pdf>

可选环境变量（optional env vars）：
  REPORT_HEADER  页眉文字，默认「个案咨询报告 · 仅供案主本人参考使用」
  CHROME_PATH    Chrome / Chromium 可执行文件路径（默认自动查找）
  PANDOC_PATH    pandoc 路径（默认自动查找）
依赖：pandoc、Google Chrome 或 Chromium、pip install websockets
"""
import asyncio, base64, json, os, random, re, subprocess, sys, tempfile, time
import shutil, urllib.request

def _find_chrome() -> str:
    env = os.environ.get("CHROME_PATH")
    if env:
        return env
    candidates = [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",      # macOS
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",        # Windows
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ]
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome"):
        p = shutil.which(name)
        if p:
            candidates.insert(0, p)
    for c in candidates:
        if os.path.exists(c):
            return c
    return candidates[-1]


CHROME = _find_chrome()
PANDOC = os.environ.get("PANDOC_PATH") or shutil.which("pandoc") or "pandoc"
HEADER = os.environ.get("REPORT_HEADER", "个案咨询报告 · 仅供案主本人参考使用")

# ── 报告配色（可按自家品牌改） ──────────────────────────────────────────────────────────────
PRIMARY  = "#c96442"   # 赤陶土
BG       = "#faf9f5"   # 象牙白
H1_COLOR = "#501428"
H2_COLOR = "#c96442"
H3_COLOR = "#503c32"
BODY     = "#323232"
META     = "#888888"
RULE     = "#d2bfaf"
QUOTE_FG = "#8c5032"
QUOTE_BG = "#fcf7f0"
TH_BG    = "#c96442"
TD_ALT   = "#f4f0eb"

# ── 页面主体 CSS ─────────────────────────────────────────────────────────────
CSS = f"""
* {{ box-sizing: border-box; margin: 0; padding: 0; }}

body {{
  font-family: "PingFang SC", "STHeiti", "Microsoft YaHei", "Hiragino Sans GB", sans-serif;
  font-size: 11pt;
  line-height: 1.85;
  color: {BODY};
  background: {BG};
}}

h1 {{
  font-size: 20pt;
  font-weight: 700;
  color: {H1_COLOR};
  text-align: center;
  margin: 14pt 0 8pt;
  line-height: 1.3;
}}

h2 {{
  font-size: 13pt;
  font-weight: 700;
  color: {H2_COLOR};
  margin: 18pt 0 4pt;
  padding-bottom: 4pt;
  border-bottom: 1.5px solid {H2_COLOR};
}}

h3 {{
  font-size: 11pt;
  font-weight: 700;
  color: {H3_COLOR};
  margin: 12pt 0 3pt;
}}

h4 {{
  font-size: 10.5pt;
  font-weight: 700;
  color: {BODY};
  margin: 8pt 0 2pt;
}}

p {{ margin: 5pt 0; }}

ul, ol {{
  margin: 4pt 0 4pt 22pt;
  padding: 0;
}}

li {{ margin: 3pt 0; }}
li > ul, li > ol {{ margin-top: 2pt; }}

blockquote {{
  margin: 8pt 0;
  padding: 6pt 14pt;
  border-left: 3px solid {PRIMARY};
  background: {QUOTE_BG};
  color: {QUOTE_FG};
  font-size: 10pt;
}}
blockquote p {{ margin: 0; }}

hr {{
  border: none;
  border-top: 1px solid {RULE};
  margin: 12pt 0;
}}

code {{
  font-family: "Menlo", "Courier New", monospace;
  font-size: 9pt;
  background: #f0ece6;
  padding: 1px 5px;
  border-radius: 3px;
}}

pre {{
  background: #f0ece6;
  padding: 10pt;
  border-radius: 4px;
  font-size: 9pt;
  margin: 8pt 0;
  white-space: pre-wrap;
  word-break: break-all;
}}
pre code {{ background: none; padding: 0; }}

/* 表格 */
table {{
  width: 100%;
  border-collapse: collapse;
  margin: 10pt 0;
  font-size: 10pt;
  table-layout: auto;
}}
col {{ width: auto !important; }}

th {{
  background: {TH_BG};
  color: #ffffff;
  font-weight: 700;
  padding: 6pt 8pt;
  text-align: left;
  border: 1px solid #b05535;
  white-space: nowrap;
}}

td {{
  padding: 5pt 8pt;
  border: 1px solid #d0c8be;
  vertical-align: top;
  line-height: 1.65;
}}

tr:nth-child(even) td {{ background: {TD_ALT}; }}
tr:nth-child(odd)  td {{ background: {BG}; }}

/* CSS Paged Media：页眉、页脚、分页控制 */
@page {{
  size: A4;
  margin: 22mm 18mm 18mm 18mm;

  @top-right {{
    content: "{HEADER}";
    font-size: 7pt;
    color: {PRIMARY};
    font-family: "PingFang SC", "STHeiti", sans-serif;
    vertical-align: bottom;
    padding-bottom: 3pt;
    border-bottom: 0.5px solid {PRIMARY};
  }}

  @bottom-center {{
    content: "第 " counter(page) " / " counter(pages) " 页";
    font-size: 7pt;
    color: {RULE};
    font-family: "PingFang SC", "STHeiti", sans-serif;
    vertical-align: top;
    padding-top: 3pt;
  }}
}}

@media print {{
  h1, h2, h3 {{ page-break-after: avoid; }}
  table, blockquote, pre {{ page-break-inside: avoid; }}
  tr {{ page-break-inside: avoid; }}
}}
"""

# 页眉/页脚已通过 CSS @page margin boxes 实现，无需 Chrome CDP 模板


def inject_css(html: str, css: str) -> str:
    """替换 pandoc 默认样式，注入品牌 CSS，修复 pandoc 格式问题"""
    # 移除 pandoc 内置 <style>
    html = re.sub(r'<style[^>]*>.*?</style>', '', html, flags=re.DOTALL)
    # 注入品牌 CSS
    html = html.replace('</head>', f'<style>\n{css}\n</style>\n</head>', 1)
    # 修复：删除 pandoc 强制的 col width: XX%
    html = re.sub(r'<col\s+style="width:\s*[\d.]+%"\s*/>', '<col />', html)
    # 修复：元信息行内 **字段** 之间加 <br>
    html = re.sub(
        r'(<strong>[^<]+</strong>[：:][^<\n]*?)\s+(<strong>)',
        r'\1<br/>\2',
        html
    )
    return html


async def cdp_send(ws, req_id: int, method: str, params: dict = None) -> dict:
    """发送 CDP 命令，跳过事件消息，返回匹配 id 的响应"""
    import websockets
    msg = {"id": req_id, "method": method}
    if params:
        msg["params"] = params
    await ws.send(json.dumps(msg))
    # 循环读取直到拿到匹配 id 的响应（跳过事件）
    while True:
        raw = await asyncio.wait_for(ws.recv(), timeout=30)
        resp = json.loads(raw)
        if resp.get("id") == req_id:
            return resp


async def cdp_print(html_path: str, pdf_path: str) -> None:
    """用 Chrome CDP 将 HTML 打印为 PDF（自定义页眉页脚）"""
    import websockets

    port = random.randint(9400, 9900)

    proc = subprocess.Popen(
        [
            CHROME,
            f"--remote-debugging-port={port}",
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--disable-extensions",
            "--no-first-run",
            f"file://{html_path}",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    try:
        # 等待 Chrome 就绪，找到 file:// 页面的 WebSocket URL
        ws_url = None
        for _ in range(20):
            await asyncio.sleep(0.5)
            try:
                data = urllib.request.urlopen(
                    f"http://localhost:{port}/json", timeout=1
                ).read()
                tabs = json.loads(data)
                # 找 type=page 且 url 是我们的文件
                for tab in tabs:
                    if tab.get("type") == "page" and "webSocketDebuggerUrl" in tab:
                        ws_url = tab["webSocketDebuggerUrl"]
                        break
                if ws_url:
                    break
            except Exception:
                pass

        if not ws_url:
            raise RuntimeError("Chrome 启动超时，无法连接 CDP")

        async with websockets.connect(ws_url, max_size=100 * 1024 * 1024) as ws:
            # 启用 Page 域
            await cdp_send(ws, 0, "Page.enable")

            # 等待页面渲染完成
            await asyncio.sleep(2.5)

            # 打印为 PDF（页眉/页脚由 CSS @page 控制，Chrome 不加默认 URL）
            resp = await cdp_send(ws, 1, "Page.printToPDF", {
                "landscape": False,
                "displayHeaderFooter": False,
                "printBackground": True,
                "paperWidth": 8.2677,    # A4: 210mm
                "paperHeight": 11.6929,  # A4: 297mm
                "marginTop": 0.87,       # ~22mm（与 CSS @page margin 一致）
                "marginBottom": 0.71,    # ~18mm
                "marginLeft": 0.71,      # ~18mm
                "marginRight": 0.71,
            })

            if "error" in resp:
                raise RuntimeError(f"CDP 错误：{resp['error']}")

            pdf_data = base64.b64decode(resp["result"]["data"])

        with open(pdf_path, "wb") as f:
            f.write(pdf_data)

    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


def md_to_pdf(md_path: str, pdf_path: str) -> None:
    md_path  = os.path.expanduser(md_path)
    pdf_path = os.path.expanduser(pdf_path)

    if not os.path.exists(md_path):
        print(f"❌ 找不到文件：{md_path}")
        sys.exit(1)
    if not os.path.exists(CHROME):
        print(f"❌ 找不到 Chrome：{CHROME}（可用环境变量 CHROME_PATH 指定）")
        sys.exit(1)
    if not (os.path.exists(PANDOC) or shutil.which(PANDOC)):
        print("❌ 找不到 pandoc（macOS: brew install pandoc；其他系统见 pandoc.org）")
        sys.exit(1)

    with tempfile.TemporaryDirectory() as tmpdir:
        html_file = os.path.join(tmpdir, "output.html")

        # Step 1: Pandoc Markdown → HTML
        result = subprocess.run(
            [
                PANDOC, md_path,
                "--from", "markdown+task_lists+pipe_tables+smart+hard_line_breaks",
                "--to", "html5",
                "--standalone",
                "--output", html_file,
            ],
            capture_output=True, text=True,
        )
        if result.returncode != 0:
            print(f"❌ Pandoc 失败：{result.stderr}")
            sys.exit(1)

        # Step 2: 注入品牌 CSS，修复 pandoc 格式问题
        with open(html_file, "r", encoding="utf-8") as f:
            html = f.read()
        html = inject_css(html, CSS)
        with open(html_file, "w", encoding="utf-8") as f:
            f.write(html)

        # Step 3: Chrome CDP 打印为 PDF
        asyncio.run(cdp_print(html_file, pdf_path))

    if not os.path.exists(pdf_path):
        print("❌ PDF 未生成")
        sys.exit(1)

    size_kb = os.path.getsize(pdf_path) // 1024
    print(f"✓ PDF 生成成功：{pdf_path}（{size_kb} KB）")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print("用法：python3 md_to_pdf.py <输入.md> <输出.pdf>")
        sys.exit(1)
    md_to_pdf(sys.argv[1], sys.argv[2])
