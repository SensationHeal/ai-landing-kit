# 更新记录 / Changelog

格式参照 Keep a Changelog；每个能力单独记版本号。

## 2026-12-08 · chalkboard v1.0.0

### 新增
- **chalkboard（黑板报）v1.0.0**：内部引擎 V0.6 的脱敏开源版。
  - 去掉：讲述人姓名和头像、品牌名、内部样片三条、平台存草稿脚本、写死的个人路径和移动硬盘名。
  - 改成可配置：项目根 `CHALKBOARD_ROOT`、大文件夹 `CHALKBOARD_BIG_DIR`、出片并发 `CHALKBOARD_RENDER_SLOTS`；讲述人、品牌、头像写在 `配置.json`。
  - 新增一条虚构示例（小公司用 AI 三步，23 秒两块板），用开源版脚本从新建到出片实跑通过。
  - 非 macOS 时不加 Metal 显卡参数。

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
