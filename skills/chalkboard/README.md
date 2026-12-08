# chalkboard · 黑板报（粉笔动画板书视频）

把一段口播变成「绿黑板 + 粉笔一笔一笔写出来」的竖屏视频：声音一字不动，讲到哪写到哪，带字幕、讲述人小人张嘴、章节栏，出 1080×1920 MP4 和封面。

Turn a voice-over into a vertical chalkboard video: the audio stays untouched, chalk writing appears in sync with the words, with subtitles, a talking narrator figure and chapter bar. Outputs a 1080×1920 MP4 and a cover image.

## 适合谁 / Who it's for

做知识口播、讲课、讲方法的人：同一段录音，换成板书画面，观众不开声音也看得懂。

## 安装 / Install

需要 macOS（Apple Silicon）：

```bash
brew install ffmpeg
pip install playwright pillow numpy mlx-whisper
playwright install chromium
```

把整个 `chalkboard/` 文件夹放进 AI 助手的 skills 目录（Claude Code：`~/.claude/skills/chalkboard/`）。

> 转写用 mlx-whisper，只能在 Apple Silicon 的 Mac 上跑。板书字体调用的是 macOS 自带的手写体，不随仓库分发；其他系统会退回通用字体。

## 用法 / Usage

在 Claude Code 里说「把这段音频做成黑板报」，给出音频或视频路径，AI 会照 `SKILL.md` 一步步走：转写 → 校字幕 → 排板书 → 截图检查 → 出片 → 交付说明。

想先看效果：`references/样例/` 里有一条 23 秒、两块板的示例（原稿、字幕稿、场景文件）。用电脑自带语音把 `示例-原稿.txt` 读成音频，照 SKILL.md 走一遍就能出片。

## 工作原理 / How it works

- `assets/引擎/板书引擎.js`：画面全由时间 t 算出来（不用 CSS 动画），所以能拖进度条、能逐帧截图出片、帧帧一致。
- 场景文件 `场景.js` 写「第几秒在哪块板写什么、画什么」，引擎负责手写笔迹、小人、镜头移动。
- `scripts/chalkboard.py` 把引擎 + 场景 + 声音 + 字幕打包成离线网页，再用无头 Chromium 逐帧截图、ffmpeg 编码。

## 隐私 / Privacy

本工具只在你自己的电脑上处理音频和画面，不上传任何东西。转写模型第一次运行时会从 Hugging Face 下载。
