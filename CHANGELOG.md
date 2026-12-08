# 更新记录 / Changelog

格式参照 Keep a Changelog；每个能力单独记版本号。

## 2026-12-08 · 仓库建立（未公开）

### 新增
- 仓库定名 ai-landing-kit，许可证 MIT。
- 提交前隐私扫描钩子放进仓库 `.githooks/`（随仓库走，clone 后 `git config core.hooksPath .githooks` 启用）。
- 仓库骨架：README、LICENSE 占位、CHANGELOG、`tools/privacy_scan.sh` 隐私扫描。
- **case-report v1.0.0**：来自内部 V4.1（2026-09 定版）的脱敏开源版。
  - 去掉：所有个人路径、咨询师本人和案主的姓名、个案示例、内部报告编码。
  - 改成可配置：档案库位置 `CASE_ROOT`、咨询师姓名 `COUNSELOR_NAME`、编码前缀 `CASE_CODE_PREFIX`、PDF 页眉 `REPORT_HEADER`。
  - Agent B 的拆解法统一称「五层概念拆解法」（方法描述不变）。
  - 合并了内部档案库规则，作为 `references/archive-rules.md` 模板。
  - `md_to_pdf.py`：Chrome / pandoc 路径自动查找，页眉可配置，支持 Windows / Linux 路径。
