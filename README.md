# ai-landing-kit · 中小企业 AI 落地工具箱

这里放的是我们在真实业务里跑过、打磨过的 AI 基座能力：每一个都是一个能直接装进 AI 助手（Claude Code、Codex 等）的 skill 或小工具。朋友和客户拿到这个地址，就能自己装、自己用，不用每次都来找我们。

This repository collects AI building blocks we have run and refined in real work. Each one is a skill or small tool you can drop into an AI assistant (Claude Code, Codex, and others) and use on your own.

## 目录 / Contents

| 能力 | 一句话 | 状态 |
|---|---|---|
| [case-report](skills/case-report/) | 个案逐字稿 → 三份报告 + 原文溯源审核 + PDF | v1.0.0 |
| [chalkboard](skills/chalkboard/) | 口播 → 粉笔动画板书竖屏视频（黑板报） | v1.0.0 |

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

[MIT](LICENSE)：可以自由使用、修改、商用，保留版权声明即可。
MIT licensed: free to use, modify and use commercially, as long as the copyright notice is kept.
