# case-report · 个案报告生成器

把一次心理咨询 / 教练对话的逐字稿，变成三份报告，并且每一句判断都回到原文找依据。

Turn one counseling or coaching transcript into three reports, with every claim traced back to the transcript.

## 它做什么 / What it does

| 产物 | 给谁看 | 内容 |
|---|---|---|
| `01-案主版报告` | 案主 | 本次收获、核心洞察、行动清单，通俗语言 |
| `02-思想结构拆解` | 咨询师 / 督导 | 维特根斯坦语言游戏 + 五层概念拆解 |
| `03-默会知识提取` | 咨询师 / 督导 | Polanyi 默会知识：没说出口的那部分 |
| `00-审核报告` | 咨询师 | 逐条原文溯源 + 专有名词语义核查 |

流程有一道硬闸：**审核 → 修订 → 复审 → 通过**，才能出 PDF、才能归档。

## 安装 / Install

把整个 `case-report/` 文件夹放进你的 AI 助手的 skills 目录：

- Claude Code：`~/.claude/skills/case-report/`
- Codex 等支持 `SKILL.md` 的 Agent：放进对应的 skills 目录

PDF 依赖（可选，只在出 PDF 时需要）：

```bash
brew install pandoc          # macOS；其他系统见 https://pandoc.org
pip install websockets
# 还需要本机装有 Google Chrome 或 Chromium
```

## 用法 / Usage

在 Claude Code 里输入 `/case-report`，或者说「生成个案报告」，按提示给出逐字稿路径。第一次使用时 AI 会问你四项配置（档案库位置、咨询师姓名、编码前缀、PDF 页眉），见 `SKILL.md` 开头。

单独出 PDF：

```bash
REPORT_HEADER="XX工作室个案报告 · 仅供案主本人参考" \
python3 tools/md_to_pdf.py 01-案主版报告.md 01-案主版报告.pdf
```

## 隐私提醒 / Privacy

逐字稿和报告是高度敏感的个人信息：
- 建议案主一律用代号；
- 档案库不要放进公开仓库或公共云同步目录；
- 案主版发出前由咨询师本人审阅。

本工具只在你自己的电脑和你选择的 AI 服务里处理文稿，不会主动上传到任何别的地方；但你所用的 AI 服务商会看到文稿内容，请按你所在地的法规和行业伦理取得案主同意。

## 文件 / Files

```text
case-report/
  SKILL.md                      执行手册（AI 读这个）
  README.md                     本说明
  references/archive-rules.md   档案库主规则模板
  tools/md_to_pdf.py            Markdown → PDF（Pandoc + Chrome 无头打印）
```
