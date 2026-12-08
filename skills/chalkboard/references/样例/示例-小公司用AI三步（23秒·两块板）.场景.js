/* 示例 · 小公司用 AI，先走这三步（约 23 秒 · 两块板）
 * 声音：示例稿用电脑自带语音读出，只为演示；板上的字全部取自示例稿。
 * 坐标：每块板 1080×1150，b.o(列,行) 之后写的都是板内坐标。时间对着 素材/字幕.srt。
 * 第 1 块 y 账：标题 150 → 问句 330 → 小人 胯 700（头顶约 480、脚约 850）→ 结论 1060
 * 第 2 块 y 账：三行步骤 170 / 450 / 730，每行下面一行小字 +90 → 结论 1080
 */
window.SCENE = function (b) {
  b.chapter(0, '开篇').chapter(6, '三步');

  /* ============ 1 · 老板的问题（0 – 6s） ============ */
  b.o(0, 0);
  b.text(540, 150, '小公司用 AI', { at: .1, dur: 1.0, size: 96, anchor: 'middle', color: 'yellow', rot: -2 });
  b.text(540, 330, 'AI 到底能帮我做什么？', { at: 1.4, dur: 1.8, size: 60, anchor: 'middle' });
  b.fig('man', { x: 300, y: 700, at: .6, dur: 1, color: 'mint', pose: 'think', mood: 'neutral', face: 1 });
  b.cloud(680, 600, 230, 120, { at: 2.4, dur: .8, dots: [[420, 520, 10], [460, 560, 14]] });
  b.text(680, 615, '？？？', { at: 3.0, dur: .6, size: 64, anchor: 'middle', color: 'dim' });
  b.text(540, 1060, '先别急着买工具', { at: 4.3, dur: 1.4, size: 72, anchor: 'middle', color: 'red' });
  b.under(300, 1085, 780, { at: 5.7, dur: .3, color: 'red' });

  /* ============ 2 · 三步（6 – 23.5s） ============ */
  b.o(1, 0);
  b.text(70, 170, '①', { at: 6.2, dur: .3, size: 64, color: 'yellow' });
  b.text(150, 170, '写下每天重复的事', { at: 7.0, dur: 2.0, size: 60 });
  b.text(150, 260, '（先看见，再说用不用 AI）', { at: 8.8, dur: .8, size: 40, color: 'dim' });
  b.text(70, 450, '②', { at: 9.8, dur: .3, size: 64, color: 'yellow' });
  b.text(150, 450, '挑最烦的一件', { at: 10.7, dur: 1.3, size: 60 });
  b.text(150, 540, '让 AI 先试一周', { at: 12.3, dur: 1.4, size: 54, color: 'peach' });
  b.text(70, 730, '③', { at: 13.9, dur: .3, size: 64, color: 'yellow' });
  b.text(150, 730, '算省了多少时间', { at: 14.9, dur: 1.8, size: 60 });
  b.text(150, 820, '再决定推不推广', { at: 17.2, dur: 1.5, size: 54, color: 'peach' });
  b.check(900, 720, 1.4, { at: 16.8, dur: .4 });
  b.text(540, 1000, '小步试，看得见效果', { at: 19.0, dur: 2.0, size: 66, anchor: 'middle', color: 'yellow', pulse: [21.2] });
  b.text(540, 1090, '团队才会跟上', { at: 21.6, dur: 1.4, size: 54, anchor: 'middle' });

  /* ============ 镜头 ============ */
  b.camKey(0, 0, 0, 540, 575, 1)
    .camKey(5.8, 0, 0, 540, 575, 1).camKey(7.0, 1, 0, 540, 575, 1)
    .camKey(9999, 1, 0, 540, 575, 1);
};
