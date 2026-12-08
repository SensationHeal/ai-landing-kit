# 中小企业 AI 落地 · 开源基座（暂名）

> 仓库名、许可证、作者署名都还在待定（见项目内的待定项 G1–G3），本 README 是占位稿。

这里放的是我们在真实业务里跑过、打磨过的 AI 基座能力：每一个都是一个能直接装进 AI 助手（Claude Code、Codex 等）的 skill 或小工具。朋友和客户拿到这个地址，就能自己装、自己用，不用每次都来找我们。

This repository collects AI building blocks we have run and refined in real work. Each one is a skill or small tool you can drop into an AI assistant (Claude Code, Codex, and others) and use on your own.

## 目录 / Contents

| 能力 | 一句话 | 状态 |
|---|---|---|
| [case-report](skills/case-report/) | 个案逐字稿 → 三份报告 + 原文溯源审核 + PDF | v1.0.0（首个开源样板） |

后续会一个一个加进来，每次更新记在 [CHANGELOG.md](CHANGELOG.md)。

## 怎么用 / How to use

1. 打开你要的能力的文件夹，读它的 `README.md`。
2. 把整个文件夹复制进你的 AI 助手的 skills 目录（Claude Code 是 `~/.claude/skills/`）。
3. 在对话里按 README 写的触发词调用。

## 隐私与安全 / Privacy

- 仓库里不包含任何真实个案、学员、客户信息，也不包含任何密钥。
- 每次提交前都会跑 `tools/privacy_scan.sh` 做隐私扫描。参与维护的人 clone 后先执行 `git config core.hooksPath .githooks`，提交时就会自动扫。
- 发现疑似隐私泄露，请通过 Issue 告诉我们（不要在 Issue 里贴出敏感内容本身）。

## 许可证 / License

见 [LICENSE](LICENSE)（待定）。
