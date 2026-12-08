/* 板书引擎 V0.6（粉笔黑板动画板书）
 * media.skin 有值时换一套顶栏 / 底栏（头像圆 + 右下圆章），没有就是默认版。
 * 板按 b.o(列,行) 铺，用到几列几行，底纹就铺多大。
 * 一切画面状态都由时间 t 算出来（不用 CSS 动画），所以：
 *   · 跟着音频播放、能拖进度条；
 *   · 能逐帧截图出 MP4，帧帧一致。
 * 画布 1080×1920 竖屏。中间 y 215–1365 是「板书窗口」，世界坐标按 2 列 × 2 行排四块板，
 * 每块 1080×1150；镜头在四块板之间移动，最后拉远看全图。
 * V0.2：加「画风」。同一份场景文件，换一套画风就是另一种片子：
 *   chalk 粉笔黑板 ｜ paper 暖纸手绘 ｜ shadow 皮影戏 ｜ ink 水墨 ｜ cartoon 卡通
 * 场景里的颜色写的是「角色」不是色值：paper 正文、peach 太太、mint 男人、yellow 重点、red 否定、dim 弱。
 */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const W = 1080, H = 1920, WY0 = 215, WY1 = 1365, WH = WY1 - WY0, WCX = 540, WCY = (WY0 + WY1) / 2;
  const HAND = '"Hannotate SC","HanziPen SC","Kaiti SC","STKaiti",cursive', PEN = '"HanziPen SC","Hannotate SC","Kaiti SC",cursive',
    KAI = '"Kaiti SC","STKaiti","Songti SC",serif', XING = '"Xingkai SC","Kaiti SC","STKaiti",serif', LI = '"Libian SC","Baoli SC","Kaiti SC",serif',
    WAWA = '"Wawati SC","Yuanti SC","Hannotate SC",sans-serif', YUAN = '"Yuanti SC","PingFang SC",sans-serif',
    SANS = '"Source Han Sans SC","PingFang SC","Noto Sans SC",sans-serif', SERIF = '"Source Han Serif SC","Songti SC",serif';

  /* ---------- 五种画风 ---------- */
  const THEMES = {
    chalk: {
      name: '粉笔黑板', bg: '#153C32', band: '#0F2E27', ledge: '#0A2620', sep: '#F2B89C',
      col: { paper: '#F6F1E6', peach: '#F2B89C', yellow: '#F6D873', red: '#F28B78', mint: '#A9E0CD', dim: '#9DB5AC' },
      font: () => HAND, weight: 700, sw: 1, sop: .96, grain: '#153C32', fig: 'line', tip: '#F6F1E6', vig: ['#000', .32], capFont: SANS, capWeight: 500,
      hud: { text: '#F6F1E6', accent: '#F6D873', nar: '#F6F1E6', name: '#F2B89C', brand: '#EDB195', cap: '#F6F1E6', capLine: '#F6F1E6' }
    },
    paper: {
      name: '暖纸手绘', bg: '#F7F2E6', band: '#ECE5D4', ledge: '#D6CDB8', sep: '#153C32',
      col: { paper: '#153C32', peach: '#B3512D', yellow: '#CF8A1C', red: '#C7402D', mint: '#2F6F86', dim: '#8C8674' },
      tcol: { yellow: '#153C32' }, hi: { color: '#F6D873', op: .9 },
      font: () => PEN, weight: 700, sw: .85, sop: 1, grain: null, fig: 'line', tip: '#153C32', vig: ['#5A4A2A', .14], capFont: SANS, capWeight: 500,
      hud: { text: '#153C32', accent: '#B3512D', nar: '#153C32', name: '#B3512D', brand: '#153C32', cap: '#153C32', capLine: '#153C32' }
    },
    shadow: {
      name: '皮影戏', bg: 'url(#lamp)', band: '#22120B', ledge: '#140905', sep: '#C99A4B',
      col: { paper: '#3A1A12', peach: '#9C2A3A', yellow: '#C0261A', red: '#170B08', mint: '#1F4E48', dim: '#7A5A3A' },
      font: s => s >= 60 ? LI : KAI, weight: 700, sw: 1.1, sop: 1, grain: null, fig: 'solid', figOp: .93, figFace: '#FFE2A0', rivets: true,
      tip: '#3A1A12', vig: ['#2A0C02', .6], capFont: KAI, capWeight: 700,
      hud: { text: '#F3D9A4', accent: '#E0B04A', nar: '#E0B04A', name: '#E0B04A', brand: '#C99A4B', cap: '#F8E7C0', capLine: '#C99A4B' }
    },
    ink: {
      name: '水墨', bg: '#F2ECDD', band: '#E6DFCE', ledge: '#CBC2AE', sep: '#1C1C1A',
      col: { paper: '#1C1C1A', peach: '#B4495A', yellow: '#C23B22', red: '#1C1C1A', mint: '#2E4A6B', dim: '#8A857A' },
      tcol: { red: '#77726A' },
      font: s => s >= 56 ? XING : KAI, weight: 700, sw: 1.3, sop: .93, grain: '#F2ECDD', fig: 'line', tip: '#1C1C1A', vig: ['#3A3020', .18], capFont: KAI, capWeight: 700,
      hud: { text: '#1C1C1A', accent: '#C23B22', nar: '#1C1C1A', name: '#FFFFFF', brand: '#1C1C1A', cap: '#1C1C1A', capLine: '#1C1C1A' }, seal: '#C23B22'
    },
    cartoon: {
      name: '卡通', bg: '#FFF4E6', band: '#2B3A4A', ledge: '#1E2A37', sep: '#FFB199',
      col: { paper: '#2B3A4A', peach: '#FF7A59', yellow: '#F5A300', red: '#E5484D', mint: '#2BA6A0', dim: '#9AA5B1' },
      tcol: { yellow: '#2B3A4A' }, hi: { color: '#FFC53D', op: 1, full: true },
      font: () => WAWA, weight: 400, sw: 1.05, sop: 1, grain: null, fig: 'solid', figOp: 1, figSkin: '#FFE0C2', figOutline: '#2B3A4A', figHair: '#4A2F27', figFace: '#2B3A4A',
      tip: '#2B3A4A', vig: ['#FF9C7A', .1], capFont: YUAN, capWeight: 700,
      hud: { text: '#FFF4E6', accent: '#FFC53D', nar: '#FFF4E6', name: '#FFB199', brand: '#FFB199', cap: '#FFF4E6', capLine: '#FFB199' }
    }
  };

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, u) => a + (b - a) * u;
  const eio = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2, eo = u => 1 - Math.pow(1 - u, 3);
  function RNG(seed) { let a = Math.imul(seed | 0, 2654435761) >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const J = (r, m) => (r() * 2 - 1) * m;
  const f1 = n => Math.round(n * 10) / 10;
  function el(tag, attrs, parent) { const e = document.createElementNS(NS, tag); if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }

  /* ---------- 手绘路径 ---------- */
  function spline(pts) {
    const n = pts.length; if (n < 2) return '';
    let d = 'M' + f1(pts[0][0]) + ',' + f1(pts[0][1]);
    for (let i = 0; i < n - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += ' C' + f1(p1[0] + (p2[0] - p0[0]) / 6) + ',' + f1(p1[1] + (p2[1] - p0[1]) / 6) + ' ' + f1(p2[0] - (p3[0] - p1[0]) / 6) + ',' + f1(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + f1(p2[0]) + ',' + f1(p2[1]);
    }
    return d;
  }
  function wline(r, x1, y1, x2, y2, m) {
    const L = Math.hypot(x2 - x1, y2 - y1) || 1; if (m == null) m = Math.min(5, 1.2 + L * 0.012);
    const nx = -(y2 - y1) / L, ny = (x2 - x1) / L, a = J(r, m), b = J(r, m);
    return spline([[x1 + J(r, m * .4), y1 + J(r, m * .4)], [lerp(x1, x2, .33) + nx * a, lerp(y1, y2, .33) + ny * a], [lerp(x1, x2, .67) + nx * b, lerp(y1, y2, .67) + ny * b], [x2 + J(r, m * .4), y2 + J(r, m * .4)]]);
  }
  function wlines(r, pts, m) { let d = ''; for (let i = 0; i < pts.length - 1; i++) d += (d ? ' ' : '') + wline(r, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], m); return d; }
  function wpoly(r, pts, m) { m = m == null ? 2.5 : m; return spline(pts.map(p => [p[0] + J(r, m), p[1] + J(r, m)])); }
  function wellipse(r, cx, cy, rx, ry, m, over, st) {
    const N = 14, k = over == null ? .14 : over, pts = []; m = m == null ? .035 : m; if (st == null) st = r() * 6.283;
    const tot = Math.round(N * (1 + k));
    for (let i = 0; i <= tot; i++) { const a = st + i * 6.283 / N, f = 1 + J(r, m) + (i / tot - .5) * 0.03; pts.push([cx + Math.cos(a) * rx * f, cy + Math.sin(a) * ry * f]); }
    return spline(pts);
  }
  /* 闭合的形（能填色）：皮影、卡通用 */
  function cpoly(r, pts, m) { let d = ''; pts.forEach((p, i) => { d += (i ? ' L' : 'M') + f1(p[0] + J(r, m)) + ',' + f1(p[1] + J(r, m)); }); return d + ' Z'; }
  function cellipse(r, cx, cy, rx, ry, m) {
    const N = 12, pts = []; for (let i = 0; i < N; i++) { const a = -1.57 + i * 6.283 / N, f = 1 + J(r, m); pts.push([cx + Math.cos(a) * rx * f, cy + Math.sin(a) * ry * f]); }
    let d = 'M' + f1(pts[0][0]) + ',' + f1(pts[0][1]);
    for (let i = 0; i < N; i++) { const p0 = pts[(i - 1 + N) % N], p1 = pts[i], p2 = pts[(i + 1) % N], p3 = pts[(i + 2) % N]; d += ' C' + f1(p1[0] + (p2[0] - p0[0]) / 6) + ',' + f1(p1[1] + (p2[1] - p0[1]) / 6) + ' ' + f1(p2[0] - (p3[0] - p1[0]) / 6) + ',' + f1(p2[1] - (p3[1] - p1[1]) / 6) + ' ' + f1(p2[0]) + ',' + f1(p2[1]); }
    return d + ' Z';
  }
  function quadPts(x1, y1, x2, y2, bend, n) {
    const L = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / L, ny = (x2 - x1) / L, cx = (x1 + x2) / 2 + nx * bend * L, cy = (y1 + y2) / 2 + ny * bend * L, pts = []; n = n || 6;
    for (let i = 0; i <= n; i++) { const u = i / n; pts.push([(1 - u) * (1 - u) * x1 + 2 * u * (1 - u) * cx + u * u * x2, (1 - u) * (1 - u) * y1 + 2 * u * (1 - u) * cy + u * u * y2]); }
    return { pts, cx, cy };
  }

  /* ---------- 小人骨架（可摆姿势）。line = 线条小人；solid = 填色小人（皮影、卡通） ---------- */
  const POSE = {
    stand: { lean: 0, hd: 0, aL: [-14, -6], aR: [14, 6], lL: [-7, -4], lR: [7, 4] },
    droop: { lean: 4, hd: 24, aL: [-3, 3], aR: [8, 5], lL: [-6, -3], lR: [6, 3] },
    head: { lean: 3, hd: 20, aL: [-120, -200], aR: [120, 200], lL: [-6, -3], lR: [6, 3] },
    think: { lean: 0, hd: 10, aL: [-10, -4], aR: [30, 200], lL: [-7, -4], lR: [7, 4] },
    hug: { lean: 0, hd: 8, aL: [-25, 80], aR: [25, -80], lL: [-6, -3], lR: [6, 3] },
    raise: { lean: -2, hd: -6, aL: [-12, -6], aR: [150, 175], lL: [-7, -4], lR: [7, 4] },
    open: { lean: -2, hd: -8, aL: [-60, -110], aR: [60, 110], lL: [-8, -4], lR: [8, 4] },
    hips: { lean: -2, hd: -6, aL: [-40, 35], aR: [40, -35], lL: [-9, -5], lR: [9, 5] },
    away: { lean: 9, hd: 6, aL: [-20, -30], aR: [24, 40], lL: [-20, -6], lR: [24, 34] }
  };
  function lerpPose(a, b, u) {
    const o = { lean: lerp(a.lean, b.lean, u), hd: lerp(a.hd, b.hd, u) };
    for (const k of ['aL', 'aR', 'lL', 'lR']) o[k] = [lerp(a[k][0], b[k][0], u), lerp(a[k][1], b[k][1], u)];
    return o;
  }
  const rad = a => a * Math.PI / 180, dir = a => [Math.sin(rad(a)), Math.cos(rad(a))];
  function figParts(kind, P, mood, face, r, s, X, Y, solid, rivets) {
    const T = 120, R = 46, U = 62, F = 58, TH = 72, SH = 70, wife = kind === 'wife', sw = wife ? 15 : 28, m = solid ? .9 : 1.5;
    const out = [], fd = face < 0 ? -1 : 1;
    const map = p => [X + s * p[0], Y + s * p[1]];
    const jm = (p, k) => { const q = map(p); return [q[0] + J(r, k * s), q[1] + J(r, k * s)]; };
    const sm = (k, role, pts, j, w) => out.push({ k, role, d: spline(pts.map(p => jm(p, j == null ? m : j))), w });
    const ln = (k, role, pts, j, w) => out.push({ k, role, d: wlines(r, pts.map(map), (j == null ? m : j) * s), w });
    const fl = (k, role, pts, j) => out.push({ k, role, fill: 1, d: cpoly(r, pts.map(map), (j == null ? m : j) * s) });
    const nk = [T * Math.sin(rad(P.lean)), -T * Math.cos(rad(P.lean))];
    const ha = P.lean + P.hd * fd, hc = [nk[0] + (R + 6) * Math.sin(rad(ha)), nk[1] - (R + 6) * Math.cos(rad(ha))];
    const tv = [nk[0] / T, nk[1] / T], sh = [nk[0] - tv[0] * 14, nk[1] - tv[1] * 14], wa = [nk[0] * .42, nk[1] * .42];
    const hw = map(hc), joints = [];
    const arms = [-1, 1].map(sd => { const a = sd < 0 ? P.aL : P.aR, s0 = [sh[0] + sd * sw * .9, sh[1] + 3], d1 = dir(a[0]), d2 = dir(a[1]), eb = [s0[0] + U * d1[0], s0[1] + U * d1[1]]; joints.push(s0, eb); return [s0, eb, [eb[0] + F * d2[0], eb[1] + F * d2[1]]]; });
    const legs = [-1, 1].map(sd => {
      if (wife) return [[sd * 20, 52], [sd * 21, 100], [sd * 22, 146], [sd * 34, 150]];
      const a = sd < 0 ? P.lL : P.lR, h0 = [sd * 9, 0], d1 = dir(a[0]), d2 = dir(a[1]), kn = [h0[0] + TH * d1[0], h0[1] + TH * d1[1]], ft = [kn[0] + SH * d2[0], kn[1] + SH * d2[1]], td = face ? fd : sd;
      joints.push(kn); return [h0, kn, ft, [ft[0] + 14 * td, ft[1] + 2]];
    });
    const hairSide = sd => [[hc[0] + sd * R * .72, hc[1] - R * .66], [hc[0] + sd * (R + 7), hc[1] - 2], [hc[0] + sd * (R + 4), hc[1] + R * .85], [hc[0] + sd * (R - 8), hc[1] + R + 14]];
    const capLine = [[hc[0] - R * .97, hc[1] - R * .2], [hc[0] - R * .6, hc[1] - R * .62], [hc[0], hc[1] - R * .5], [hc[0] + R * .6, hc[1] - R * .62], [hc[0] + R * .97, hc[1] - R * .2]];
    if (!solid) {
      out.push({ k: 'head', role: 'skin', d: wellipse(r, hw[0], hw[1], R * s, R * s * 1.05, .022, .1, -1.9) });
      if (wife) {
        out.push({ k: 'bun', role: 'hair', d: wellipse(r, hw[0] + 20 * s * -fd, hw[1] - (R + 9) * s, 17 * s, 16 * s, .03, .12, 1.2) });
        sm('hairL', 'hair', hairSide(-1), 1.2); sm('hairR', 'hair', hairSide(1), 1.2);
        sm('torso', 'body', [nk, [(nk[0] + wa[0]) / 2, (nk[1] + wa[1]) / 2], wa]);
        ln('skirt', 'body', [[wa[0] - 13, wa[1]], [-58, 52], [58, 52], [wa[0] + 13, wa[1]], [wa[0] - 13, wa[1]]], 1.2);
      } else {
        sm('hair', 'hair', capLine, .8, 5.5 * s);
        { let hd = ''; for (let i = -3; i <= 3; i++) { const x0 = i * R * .26, x1 = x0 + 7, y1 = -Math.sqrt(R * R - x1 * x1) + 4, p0 = map([hc[0] + x0, hc[1] - R * .56 + Math.abs(i) * 2]), p1 = map([hc[0] + x1, hc[1] + y1]); hd += (hd ? ' ' : '') + wline(r, p0[0], p0[1], p1[0], p1[1], .7 * s); } out.push({ k: 'hatch', role: 'hair', d: hd, w: 5 * s }); }
        sm('torso', 'body', [nk, [nk[0] / 2, nk[1] / 2], [0, 0]]);
        sm('shld', 'body', [[sh[0] - sw, sh[1] + 3], [sh[0], sh[1] - 2], [sh[0] + sw, sh[1] + 3]], 1);
      }
      sm('legL', 'limb', legs[0]); sm('legR', 'limb', legs[1]);
      sm('armL', 'limb', arms[0]); sm('armR', 'limb', arms[1]);
    } else {
      const lw = (wife ? 11 : 17) * s, aw = (wife ? 12 : 15) * s;
      sm('legL', 'limb', legs[0], .6, lw); sm('legR', 'limb', legs[1], .6, lw);
      sm('armL', 'limb', arms[0], .6, aw); sm('armR', 'limb', arms[1], .6, aw);
      if (wife) {
        fl('torso', 'body', [[sh[0] - 17, sh[1] - 2], [sh[0] + 17, sh[1] - 2], [wa[0] + 14, wa[1] + 4], [wa[0] - 14, wa[1] + 4]]);
        fl('skirt', 'body', [[wa[0] - 14, wa[1]], [wa[0] + 14, wa[1]], [60, 54], [-60, 54]]);
      } else {
        fl('torso', 'body', [[sh[0] - sw - 3, sh[1] - 3], [sh[0] + sw + 3, sh[1] - 3], [15, 8], [-15, 8]]);
      }
      out.push({ k: 'neck', role: 'limb', d: wline(r, map(nk)[0], map(nk)[1] + 6 * s, map(sh)[0], map(sh)[1], .5 * s), w: 12 * s });
      out.push({ k: 'head', role: 'skin', fill: 1, d: cellipse(r, hw[0], hw[1], R * s, R * s * 1.05, .012) });
      if (wife) {
        out.push({ k: 'bun', role: 'hair', fill: 1, d: cellipse(r, hw[0] + 20 * s * -fd, hw[1] - (R + 9) * s, 18 * s, 17 * s, .02) });
        sm('hairL', 'hair', hairSide(-1), .7, 11 * s); sm('hairR', 'hair', hairSide(1), .7, 11 * s);
        sm('fringe', 'hair', [[hc[0] - R * .86, hc[1] - R * .42], [hc[0], hc[1] - R * .98], [hc[0] + R * .86, hc[1] - R * .42]], .5, 12 * s);
      } else {
        const cap = capLine.slice(); for (let i = 0; i <= 6; i++) { const a = rad(-12 - i * 26); cap.push([hc[0] + Math.cos(a) * R * 1.04, hc[1] + Math.sin(a) * R * 1.09]); }
        fl('hair', 'hair', cap, .5);
      }
    }
    /* 脸 */
    const fx = (face || 0) * 10, ew = 9.5 * Math.pow(s, .8);
    const dot = (k, x, y) => { const q = map([hc[0] + fx + x, hc[1] + y]); out.push({ k, role: 'face', d: 'M' + f1(q[0]) + ',' + f1(q[1]) + ' l0.4,0', w: ew }); };
    const fp = pts => pts.map(p => [hc[0] + fx + p[0], hc[1] + p[1]]);
    if (mood === 'calm' || mood === 'smile') { sm('eyeL', 'face', fp([[-22, -5], [-15, 0], [-8, -5]]), .5, 5 * s); sm('eyeR', 'face', fp([[8, -5], [15, 0], [22, -5]]), .5, 5 * s); }
    else { dot('eyeL', -15, -4); dot('eyeR', 15, -4); }
    if (mood === 'sad' || mood === 'cry') { sm('browL', 'face', fp([[-26, -19], [-9, -27]]), .5, 5 * s); sm('browR', 'face', fp([[9, -27], [26, -19]]), .5, 5 * s); }
    if (mood === 'sad' || mood === 'cry') sm('mouth', 'face', fp([[-12, 25], [0, 18], [12, 25]]), .6, 5.5 * s);
    else if (mood === 'calm' || mood === 'smile') sm('mouth', 'face', fp([[-13, 15], [0, 25], [13, 15]]), .6, 5.5 * s);
    else if (mood === 'o') { const q = map([hc[0] + fx, hc[1] + 21]); out.push({ k: 'mouth', role: 'face', d: wellipse(r, q[0], q[1], 6 * s, 7.5 * s, .04, .1, 0), w: 5 * s }); }
    else sm('mouth', 'face', fp([[-9, 20], [9, 20]]), .6, 5.5 * s);
    if (mood === 'cry') sm('tear', 'face', fp([[-17, 6], [-21.5, 17], [-17, 23], [-12.5, 17], [-17, 6]]), .4, 4.5 * s);
    if (solid && rivets) joints.forEach((j, i) => { const q = map(j); out.push({ k: 'rv' + i, role: 'face', d: 'M' + f1(q[0]) + ',' + f1(q[1]) + ' l0.4,0', w: 5.5 * s }); });
    return out;
  }

  /* ---------- 场景搭建器（场景文件里用 b.xxx 写板书） ---------- */
  function Builder() {
    const els = []; let ox = 0, oy = 0, seed = 11, mc = 1, mr = 1;   /* mc / mr：用到的最大列、行（至少 2×2） */
    const push = o => { els.push(o); return o; };
    const b = {
      els, cam: [], chapters: [], W, WH,
      o(c, r) { ox = c * W; oy = r * WH; mc = Math.max(mc, c); mr = Math.max(mr, r); return b; },
      ext() { return [mc + 1, mr + 1]; },
      raw(ds, o) { return push(Object.assign({ type: 'strokes', ds, at: 0, dur: .5, color: 'paper', w: 7 }, o || {})); },
      line(x1, y1, x2, y2, o) { const r = RNG(seed++); return b.raw([wline(r, x1 + ox, y1 + oy, x2 + ox, y2 + oy)], o); },
      curve(pts, o) { const r = RNG(seed++); return b.raw([wpoly(r, pts.map(p => [p[0] + ox, p[1] + oy]), 1.5)], o); },
      arrow(x1, y1, x2, y2, o) {
        o = o || {}; const r = RNG(seed++), q = quadPts(x1 + ox, y1 + oy, x2 + ox, y2 + oy, o.bend || 0, 6), p = q.pts, e = p[p.length - 1], ang = Math.atan2(e[1] - q.cy, e[0] - q.cx), h = o.head || 26;
        return b.raw([wpoly(r, p, 1.5), wline(r, e[0], e[1], e[0] + Math.cos(ang + Math.PI - .5) * h, e[1] + Math.sin(ang + Math.PI - .5) * h, 1), wline(r, e[0], e[1], e[0] + Math.cos(ang + Math.PI + .5) * h, e[1] + Math.sin(ang + Math.PI + .5) * h, 1)], o);
      },
      ellipse(cx, cy, rx, ry, o) { const r = RNG(seed++); return b.raw([wellipse(r, cx + ox, cy + oy, rx, ry)], o); },
      box(x, y, w, h, o) { const r = RNG(seed++), k = 7; x += ox; y += oy; return b.raw([wline(r, x - k, y, x + w + k, y), wline(r, x + w, y - k, x + w, y + h + k), wline(r, x + w + k, y + h, x - k, y + h), wline(r, x, y + h + k, x, y - k)], o); },
      cross(x1, y1, x2, y2, o) { const r = RNG(seed++); return b.raw([wline(r, x1 + ox, y1 + oy, x2 + ox, y2 + oy), wline(r, x2 + ox, y1 + oy, x1 + ox, y2 + oy)], Object.assign({ color: 'red', w: 9 }, o || {})); },
      under(x1, y, x2, o) { const r = RNG(seed++), n = Math.max(3, Math.round((x2 - x1) / 70)), pts = []; for (let i = 0; i <= n; i++) pts.push([x1 + ox + (x2 - x1) * i / n, y + oy + (i % 2 ? 5 : -3)]); return b.raw([wpoly(r, pts, 1.5)], o); },
      scribble(cx, cy, w, h, o) { const r = RNG(seed++), n = 9, pts = []; for (let i = 0; i <= n; i++) pts.push([cx + ox - w / 2 + w * i / n + J(r, 5), cy + oy + (i % 2 ? h / 2 : -h / 2) + J(r, 5)]); return b.raw([wlines(r, pts, 2)], Object.assign({ color: 'red', w: 8 }, o || {})); },
      cloud(cx, cy, rx, ry, o) {
        o = o || {}; const r = RNG(seed++), n = 11, st = -2.4; let d = ''; cx += ox; cy += oy;
        for (let i = 0; i <= n; i++) {
          const a = st + i * 6.283 / n, x = cx + Math.cos(a) * rx + J(r, 4), y = cy + Math.sin(a) * ry + J(r, 4);
          if (!i) d = 'M' + f1(x) + ',' + f1(y);
          else { const am = a - 3.1415 / n; d += ' Q' + f1(cx + Math.cos(am) * rx * 1.2 + J(r, 5)) + ',' + f1(cy + Math.sin(am) * ry * 1.24 + J(r, 5)) + ' ' + f1(x) + ',' + f1(y); }
        }
        const ds = [d]; (o.dots || []).forEach(q => ds.push(wellipse(r, q[0] + ox, q[1] + oy, q[2], q[2] * .9, .05, .12)));
        return b.raw(ds, o);
      },
      heart(cx, cy, s, o) {
        o = o || {}; cx += ox; cy += oy;
        const ds = ['M' + f1(cx) + ',' + f1(cy + .95 * s) + ' C' + f1(cx - 1.7 * s) + ',' + f1(cy - .2 * s) + ' ' + f1(cx - .8 * s) + ',' + f1(cy - 1.35 * s) + ' ' + f1(cx) + ',' + f1(cy - .45 * s) + ' C' + f1(cx + .8 * s) + ',' + f1(cy - 1.35 * s) + ' ' + f1(cx + 1.7 * s) + ',' + f1(cy - .2 * s) + ' ' + f1(cx) + ',' + f1(cy + .95 * s)];
        if (o.broken) { const r = RNG(seed++); ds.push(wlines(r, [[cx + .1 * s, cy - .45 * s], [cx - .28 * s, cy - .05 * s], [cx + .22 * s, cy + .3 * s], [cx - .08 * s, cy + .8 * s]], .6)); }
        return b.raw(ds, o);
      },
      sun(cx, cy, R, o) { const r = RNG(seed++), ds = [wellipse(r, cx + ox, cy + oy, R, R)]; for (let i = 0; i < 9; i++) { const a = -3.3 + i * .785; ds.push(wline(r, cx + ox + Math.cos(a) * R * 1.3, cy + oy + Math.sin(a) * R * 1.3, cx + ox + Math.cos(a) * R * 1.75, cy + oy + Math.sin(a) * R * 1.75, 1.2)); } return b.raw(ds, o); },
      check(x, y, s, o) { const r = RNG(seed++); x += ox; y += oy; return b.raw([wlines(r, [[x - 14 * s, y], [x - 3 * s, y + 12 * s], [x + 18 * s, y - 16 * s]], 1)], Object.assign({ color: 'yellow', w: 7 }, o || {})); },
      doodle(kind, x, y, s, o) {
        const r = RNG(seed++); x += ox; y += oy; const P = (a, c) => [x + a * s, y + c * s]; let ds = [];
        if (kind === 'house') ds = [wlines(r, [P(-44, -6), P(0, -46), P(44, -6)], 1.2), wlines(r, [P(-31, -8), P(-31, 34), P(31, 34), P(31, -8)], 1.2), wlines(r, [P(-8, 34), P(-8, 10), P(8, 10), P(8, 34)], 1)];
        else if (kind === 'car') ds = [wlines(r, [P(-46, 16), P(-46, -2), P(-26, -5), P(-15, -27), P(19, -27), P(31, -5), P(47, -1), P(47, 16), P(-46, 16)], 1.1), wellipse(r, x - 25 * s, y + 20 * s, 10 * s, 10 * s, .04), wellipse(r, x + 26 * s, y + 20 * s, 10 * s, 10 * s, .04)];
        else {
          ds = [wellipse(r, x, y - 24 * s, 14 * s, 14 * s, .04), wline(r, x, y - 10 * s, x, y + 12 * s, 1), wline(r, x - 17 * s, y - 2 * s, x + 17 * s, y - 2 * s, 1), wlines(r, [P(-11, 36), P(0, 12), P(11, 36)], 1)];
          if (kind === 'girl') ds.push(wlines(r, [P(-13, 20), P(0, 0), P(13, 20), P(-13, 20)], 1), wline(r, x - 13 * s, y - 30 * s, x - 22 * s, y - 16 * s, 1), wline(r, x + 13 * s, y - 30 * s, x + 22 * s, y - 16 * s, 1));
        }
        return b.raw(ds, Object.assign({ w: 5.5 }, o || {}));
      },
      text(x, y, str, o) { o = o || {}; const n = [...str].length; return push(Object.assign({ type: 'text', x: x + ox, y: y + oy, str, size: 56, color: 'paper', anchor: 'start', rot: 0, at: 0, dur: Math.max(.35, n * .12) }, o)); },
      fig(kind, o) { o = Object.assign({ type: 'fig', kind, s: 1, at: 0, dur: 1, pose: 'stand', mood: 'neutral', face: 0, color: 'paper', seed: seed++ }, o); o.x += ox; o.y += oy; return push(o); },
      camKey(t, c, r, lx, ly, z) { mc = Math.max(mc, c); mr = Math.max(mr, r); b.cam.push({ t, x: c * W + lx, y: r * WH + ly, z: z || 1 }); return b; },
      chapter(t, label) { b.chapters.push({ t, label }); return b; }
    };
    return b;
  }

  /* ---------- 引擎 ---------- */
  function mount(svg, sceneFn, media, themeId, opts) {
    opts = opts || {};   /* opts.board：只出黑板这一块（不画顶栏、底栏、讲述人），给 3D 舞台当贴图 */
    const SKIN = (!opts.board && media.skin) || null;   /* 版式：只在 配置.json 写了「版式」时才有 */
    const TH0 = THEMES[themeId] || THEMES.chalk, TH = SKIN && SKIN.theme ? Object.assign({}, TH0, SKIN.theme, { col: Object.assign({}, TH0.col, SKIN.theme.col), hud: Object.assign({}, TH0.hud, SKIN.theme.hud) }) : TH0, tid = THEMES[themeId] ? themeId : 'chalk', solid = TH.fig === 'solid';
    const col = c => TH.col[c] || c, tcol = c => (TH.tcol && TH.tcol[c]) || TH.col[c] || c;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const b = Builder(); sceneFn(b);
    const els = b.els, cam = b.cam.sort((x, y) => x.t - y.t), chapters = b.chapters, DUR = media.dur, cues = media.cues || [], env = media.env || '';
    svg.setAttribute('viewBox', opts.board ? '0 ' + WY0 + ' ' + W + ' ' + WH : '0 0 ' + W + ' ' + H);
    const defs = el('defs', null, svg);
    el('rect', { x: 0, y: WY0, width: W, height: WH }, el('clipPath', { id: 'winclip' }, defs));
    const vg = el('radialGradient', { id: 'vig', cx: .5, cy: .5, r: .75 }, defs); el('stop', { offset: .55, 'stop-color': TH.vig[0], 'stop-opacity': 0 }, vg); el('stop', { offset: 1, 'stop-color': TH.vig[0], 'stop-opacity': TH.vig[1] }, vg);
    if (TH.grain) { /* 颗粒：一层和底同色的小点压在线条上，粉笔有沙感、毛笔有飞白 */
      const pat = el('pattern', { id: 'grain', width: 260, height: 260, patternUnits: 'userSpaceOnUse' }, defs), gr = RNG(7), n = tid === 'ink' ? 380 : 520;
      for (let i = 0; i < n; i++) { const x = gr() * 260, y = gr() * 260, rr = .5 + gr() * 1.5, lg = tid === 'ink' ? 1 + gr() * 4 : 1 + gr(); el('ellipse', { cx: f1(x), cy: f1(y), rx: f1(rr * lg), ry: f1(rr), fill: TH.grain, opacity: f1(.45 + gr() * .5), transform: 'rotate(' + Math.round(tid === 'ink' ? -20 + gr() * 40 : gr() * 180) + ' ' + f1(x) + ' ' + f1(y) + ')' }, pat); }
    }

    el('rect', { x: 0, y: 0, width: W, height: H, fill: TH.band }, svg);
    const win = el('g', { 'clip-path': 'url(#winclip)' }, svg);
    if (tid === 'shadow') { const lg = el('radialGradient', { id: 'lamp', gradientUnits: 'userSpaceOnUse', cx: 540, cy: 700, r: 900 }, defs); el('stop', { offset: 0, 'stop-color': '#FFEDB8' }, lg); el('stop', { offset: .5, 'stop-color': '#F8C875' }, lg); el('stop', { offset: 1, 'stop-color': '#C27326' }, lg); }
    el('rect', { x: 0, y: WY0, width: W, height: WH, fill: TH.bg }, win);
    const world = el('g', null, win);
    const sr = RNG(3), EX = b.ext(), WW = EX[0] * W, WT = EX[1] * WH, AR = EX[0] * EX[1] / 4;   /* 世界大小：几列 × 几行；2×2 时和 V0.3 一模一样 */
    /* 各画风的底：黑板擦痕 / 点阵纸 / 幕布纹 / 墨晕远山 / 色块 */
    if (tid === 'chalk') {
      const sg = el('radialGradient', { id: 'smg' }, defs); el('stop', { offset: 0, 'stop-color': '#F6F1E6', 'stop-opacity': .07 }, sg); el('stop', { offset: 1, 'stop-color': '#F6F1E6', 'stop-opacity': 0 }, sg);
      for (let i = 0; i < Math.round(9 * AR); i++) el('ellipse', { cx: Math.round(sr() * WW), cy: Math.round(sr() * WT), rx: Math.round(260 + sr() * 320), ry: Math.round(160 + sr() * 240), fill: 'url(#smg)' }, world);
      for (let i = 0; i < Math.round(7 * AR); i++) { const x = sr() * WW, y = sr() * WT; el('path', { d: wline(sr, x, y, x + 300 + sr() * 500, y - 120 + sr() * 240, 14), stroke: '#F6F1E6', 'stroke-opacity': .022, 'stroke-width': 70, 'stroke-linecap': 'round', fill: 'none' }, world); }
    } else if (tid === 'paper') {
      const p = el('pattern', { id: 'dots', width: 54, height: 54, patternUnits: 'userSpaceOnUse' }, defs); el('circle', { cx: 27, cy: 27, r: 2.3, fill: '#D3C9B1' }, p);
      el('rect', { x: -700, y: -700, width: WW + 1400, height: WT + 1400, fill: 'url(#dots)' }, world);
    } else if (tid === 'shadow') {
      const p = el('pattern', { id: 'weave', width: 9, height: 9, patternUnits: 'userSpaceOnUse' }, defs); el('path', { d: 'M0,4.5 H9 M4.5,0 V9', stroke: '#7A3E0E', 'stroke-opacity': .1, 'stroke-width': 1 }, p);
      el('rect', { x: -700, y: -700, width: WW + 1400, height: WT + 1400, fill: 'url(#weave)' }, world);
    } else if (tid === 'ink') {
      const sg = el('radialGradient', { id: 'wash' }, defs); el('stop', { offset: 0, 'stop-color': '#2B2B28', 'stop-opacity': .075 }, sg); el('stop', { offset: 1, 'stop-color': '#2B2B28', 'stop-opacity': 0 }, sg);
      for (let i = 0; i < Math.round(9 * AR); i++) el('ellipse', { cx: Math.round(sr() * WW), cy: Math.round(sr() * WT), rx: Math.round(240 + sr() * 300), ry: Math.round(120 + sr() * 200), fill: 'url(#wash)' }, world);
      for (let row = 0; row < EX[1]; row++) for (let k = 0; k < 2; k++) { const base = (row + 1) * WH - 30 - k * 46, pts = [[-200, base + 200]]; for (let x = -200; x <= WW + 200; x += 150) pts.push([x, base - 40 - sr() * (150 - k * 60) - (k ? 0 : 30)]); pts.push([WW + 200, base + 200]); el('path', { d: spline(pts) + ' Z', fill: '#2B2B28', 'fill-opacity': k ? .05 : .035 }, world); }
    } else if (tid === 'cartoon') {
      const cs = ['#FFD9C7', '#CFEFE9', '#FFE9A8', '#DDE6FF'];
      for (let i = 0; i < Math.round(12 * AR); i++) el('circle', { cx: Math.round(sr() * WW), cy: Math.round(sr() * WT), r: Math.round(150 + sr() * 220), fill: cs[i % 4], 'fill-opacity': .5 }, world);
    }
    const layer = el('g', null, world);
    if (TH.grain) el('rect', { x: -700, y: -700, width: WW + 1400, height: WT + 1400, fill: 'url(#grain)', 'pointer-events': 'none' }, world);
    const tip = el('g', { visibility: 'hidden' }, world);
    el('line', { x1: 4, y1: 4, x2: 30, y2: -34, stroke: '#000', 'stroke-opacity': .2, 'stroke-width': 14, 'stroke-linecap': 'round' }, tip);
    el('line', { x1: 0, y1: 0, x2: 26, y2: -38, stroke: TH.tip, 'stroke-width': 13, 'stroke-linecap': 'round' }, tip);
    let flick = null;
    if (tid === 'shadow') { /* 灯在闪 + 台口的帷子 */
      flick = el('rect', { x: 0, y: WY0, width: W, height: WH, fill: '#FFF3C4', opacity: 0, 'pointer-events': 'none' }, win);
      let d = 'M0,' + WY0 + ' H' + W + ' V' + (WY0 + 20); for (let i = 9; i >= 0; i--) d += ' Q' + (i * 108 + 54) + ',' + (WY0 + 62) + ' ' + (i * 108) + ',' + (WY0 + 20); d += ' Z';
      el('path', { d, fill: '#6A1512' }, win); el('path', { d, fill: 'none', stroke: '#C99A4B', 'stroke-width': 3 }, win);
    }
    el('rect', { x: 0, y: WY0, width: W, height: WH, fill: 'url(#vig)', 'pointer-events': 'none' }, win);

    /* 建元素 */
    let uid = 0;
    for (const e of els) {
      e.g = el('g', null, layer); e.lastKey = ''; e.tipPt = null;
      if (e.type === 'strokes') {
        e.paths = e.ds.map(d => el('path', { d, fill: 'none', stroke: col(e.color), 'stroke-opacity': TH.sop, 'stroke-width': f1(e.w * TH.sw), 'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1, visibility: 'hidden' }, e.g));
        e.lens = e.paths.map(p => p.getTotalLength() || 1); e.tot = e.lens.reduce((a, c) => a + c, 0);
      } else if (e.type === 'text') {
        const id = 'tc' + (uid++), cp = el('clipPath', { id }, defs); e.clip = el('rect', { x: 0, y: 0, width: 0, height: 0 }, cp);
        const rg = el('g', { transform: 'rotate(' + e.rot + ' ' + e.x + ' ' + e.y + ')' }, e.g), cg = el('g', { 'clip-path': 'url(#' + id + ')' }, rg);
        const hi = TH.hi && e.color === 'yellow'; e.hiRect = hi ? el('rect', { fill: TH.hi.color, 'fill-opacity': TH.hi.op }, cg) : null;
        const c = tcol(e.color);
        const tx = el('text', { x: e.x, y: e.y, 'font-size': e.size, 'font-family': TH.font(e.size), 'font-weight': TH.weight, fill: c, 'fill-opacity': .97, stroke: c, 'stroke-width': f1(e.size * .012), 'text-anchor': e.anchor }, cg);
        tx.textContent = e.str; e.tx = tx; e.n = [...e.str].length;
      } else if (e.type === 'fig') { e.nodes = {}; e.keys = (e.keys || []).slice().sort((x, y) => x.t - y.t); if (solid) e.g.setAttribute('opacity', TH.figOp); }
    }
    function measure() {
      for (const e of els) {
        if (e.type === 'text') {
          const bb = e.tx.getBBox(); e.bx = bb.x - 16; e.by = bb.y - 10; e.bw = bb.width + 32; e.bh = bb.height + 20; e.clip.setAttribute('x', f1(e.bx)); e.clip.setAttribute('y', f1(e.by)); e.clip.setAttribute('height', f1(e.bh)); e.cx = bb.x + bb.width / 2; e.cy = bb.y + bb.height / 2;
          if (e.hiRect) { const full = TH.hi.full, hh = full ? bb.height * .92 : bb.height * .42, hy = full ? bb.y + bb.height * .06 : bb.y + bb.height * .5; for (const [k, v] of [['x', bb.x - (full ? 13 : 6)], ['y', hy], ['width', bb.width + (full ? 26 : 12)], ['height', hh], ['rx', full ? hh / 2 : 5]]) e.hiRect.setAttribute(k, f1(v)); }
        } else if (e.type === 'strokes') { const bb = e.g.getBBox(); e.cx = bb.x + bb.width / 2; e.cy = bb.y + bb.height / 2; }
        e.lastKey = '';
      }
    }

    /* 顶栏：标题 + 四步导航 */
    const hud = el('g', null, svg), HU = TH.hud;
    el('line', { x1: 0, y1: WY0, x2: W, y2: WY0, stroke: TH.sep, 'stroke-opacity': .4, 'stroke-width': 3 }, hud);
    const ttl = el('text', { x: 540, y: 112, 'text-anchor': 'middle', 'font-size': 40, 'font-family': TH.font(40), 'font-weight': TH.weight, fill: HU.text, 'fill-opacity': .92 }, hud); ttl.textContent = media.title || '';
    const chN = chapters.map((c, i) => {
      const x = W * (i + .5) / chapters.length, g = el('g', null, hud);
      const t = el('text', { x, y: 182, 'text-anchor': 'middle', 'font-size': 33, 'font-family': TH.font(33), 'font-weight': TH.weight, fill: HU.text }, g); t.textContent = '①②③④⑤⑥'[i] + ' ' + c.label;
      const u = el('path', { d: wline(RNG(90 + i), x - 92, 198, x + 92, 198, 2), stroke: HU.accent, 'stroke-width': 5, 'stroke-linecap': 'round', fill: 'none' }, g);
      return { g, t, u };
    });
    /* 底栏：槽、进度、讲述人、字幕、品牌 */
    el('rect', { x: 0, y: WY1, width: W, height: 14, fill: TH.ledge }, hud);
    el('line', { x1: 0, y1: WY1, x2: W, y2: WY1, stroke: TH.sep, 'stroke-opacity': .5, 'stroke-width': 3 }, hud);
    const bar = el('line', { x1: 0, y1: WY1 + 7, x2: 0, y2: WY1 + 7, stroke: HU.accent, 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-opacity': .9 }, hud);
    const nar = el('g', null, hud), narN = {};
    if (TH.seal) el('rect', { x: 106, y: 1632, width: 88, height: 48, rx: 7, fill: TH.seal }, hud);
    const nameT = el('text', { x: 150, y: 1668, 'text-anchor': 'middle', 'font-size': 34, 'font-family': TH.font(34), 'font-weight': TH.weight, fill: HU.name }, hud); nameT.textContent = media.narrator || '';
    const br = RNG(55);
    el('path', { d: wlines(br, [[306, 1420], [1030, 1418], [1034, 1574], [300, 1572], [304, 1420]], 2.5), fill: 'none', stroke: HU.capLine, 'stroke-opacity': .5, 'stroke-width': 4, 'stroke-linecap': 'round' }, hud);
    el('path', { d: wlines(br, [[304, 1478], [272, 1494], [304, 1516]], 1.5), fill: 'none', stroke: HU.capLine, 'stroke-opacity': .5, 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, hud);
    const cap = el('text', { x: 668, y: 1512, 'text-anchor': 'middle', 'font-size': 46, 'font-family': TH.capFont, 'font-weight': TH.capWeight, fill: HU.cap }, hud);
    const brand = el('text', { x: 540, y: 1742, 'text-anchor': 'middle', 'font-size': 34, 'font-family': SERIF, 'font-weight': 700, fill: HU.brand, 'fill-opacity': .6, 'letter-spacing': 8 }, hud); brand.textContent = media.brand || '';

    if (opts.board) hud.setAttribute('display', 'none');

    /* ---------- 版式（V0.6）：顶栏换题栏，底栏换成 字幕条 + 左下真人头像圆 + 中间署名 + 右下圆章 ---------- */
    let skinNar = null, ready = Promise.resolve();
    if (SKIN) {
      hud.setAttribute('display', 'none');
      const S = SKIN, T = S.top || {}, B = S.bottom || {}, G = S.badge || {}, h2 = el('g', null, svg);
      const tx = (x, y, str, a) => { const n = el('text', Object.assign({ x, y, 'text-anchor': 'middle', 'font-family': SERIF, 'font-weight': 700 }, a), h2); n.textContent = str; return n; };
      /* 顶 */
      if (T.fill) el('rect', { x: 0, y: 0, width: W, height: WY0, fill: T.fill }, h2);
      const card = !!T.card; if (card) el('rect', { x: 36, y: 24, width: 1008, height: 134, rx: 22, fill: T.card }, h2);
      const kick = [S.series, S.ep ? '第 ' + S.ep + ' 集' : ''].filter(Boolean).join(' · ');
      tx(540, card ? 68 : 60, kick, { 'font-size': 27, fill: T.kicker, 'letter-spacing': 6 });
      const tl = [...(media.title || '')].length;
      tx(540, card ? 126 : 124, media.title || '', { 'font-size': tl > 20 ? Math.floor(920 / tl) : 46, fill: T.title });
      el('line', { x1: 0, y1: WY0, x2: W, y2: WY0, stroke: TH.sep, 'stroke-opacity': .5, 'stroke-width': 3 }, h2);
      chN.length = 0;
      chapters.forEach((c, i) => {
        const x = W * (i + .5) / chapters.length, g = el('g', null, h2), y = card ? 194 : 186;
        const t = el('text', { x, y, 'text-anchor': 'middle', 'font-size': 29, 'font-family': SANS, 'font-weight': 500, fill: HU.text }, g); t.textContent = '①②③④⑤⑥'[i] + ' ' + c.label;
        const u = el('line', { x1: x - 70, y1: y + 13, x2: x + 70, y2: y + 13, stroke: HU.accent, 'stroke-width': 4, 'stroke-linecap': 'round' }, g);
        chN.push({ g, t, u });
      });
      /* 底 */
      if (B.fill) el('rect', { x: 0, y: WY1, width: W, height: H - WY1, fill: B.fill }, h2);
      el('rect', { x: 0, y: WY1, width: W, height: 14, fill: TH.ledge }, h2);
      el('line', { x1: 0, y1: WY1, x2: W, y2: WY1, stroke: TH.sep, 'stroke-opacity': .5, 'stroke-width': 3 }, h2);
      h2.appendChild(bar);
      el('rect', { x: 40, y: 1398, width: 1000, height: 86, rx: 43, fill: B.capBg, 'fill-opacity': B.capBgOp == null ? 1 : B.capBgOp }, h2);
      h2.appendChild(cap); cap.setAttribute('x', 540); cap.setAttribute('y', 1457); cap.setAttribute('fill', B.cap);
      /* 左下：真人头像圆（VI 定的那张），外面一圈跟着声音大小起伏 */
      const PX = 186, PY = 1642, PR = 138;
      const pulse = el('circle', { cx: PX, cy: PY, r: PR + 10, fill: 'none', stroke: B.pulse || B.ring, 'stroke-width': 5, 'stroke-opacity': .3 }, h2);
      el('circle', { cx: PX, cy: PY, r: PR, fill: '#153C32' }, el('clipPath', { id: 'pclip' }, defs));
      el('circle', { cx: PX, cy: PY, r: PR, fill: '#153C32' }, h2);
      if (S.portrait) {
        el('image', { href: S.portrait, x: PX - PR, y: PY - PR, width: PR * 2, height: PR * 2, preserveAspectRatio: 'xMidYMid slice', 'clip-path': 'url(#pclip)' }, h2);
        if (typeof Image !== 'undefined') { const im = new Image(); im.src = S.portrait; ready = im.decode ? im.decode().catch(() => { }) : ready; }
      }
      el('circle', { cx: PX, cy: PY, r: PR, fill: 'none', stroke: B.ring, 'stroke-width': 6 }, h2);
      /* 中间：署名 + 一句实力 + 品牌 */
      const MX = 362;
      tx(MX, 1618, media.narrator || '', { 'text-anchor': 'start', 'font-size': 62, fill: B.name, 'letter-spacing': 6 });
      if (S.cred) tx(MX, 1676, S.cred, { 'text-anchor': 'start', 'font-size': 31, 'font-family': SANS, 'font-weight': 500, fill: B.cred });
      tx(MX, 1730, media.brand || '', { 'text-anchor': 'start', 'font-size': 25, fill: B.brand, 'fill-opacity': .8, 'letter-spacing': 6 });
      /* 右下：圆章（episode 集数 / keyword 本集关键词 / series 系列标，转着走的环字） */
      const CX = 900, CY = 1642, CR = 120; let spin = null;
      if (G.type === 'episode') {
        el('circle', { cx: CX, cy: CY, r: CR, fill: G.fill || 'none', stroke: G.color, 'stroke-width': 6 }, h2);
        el('circle', { cx: CX, cy: CY, r: CR - 13, fill: 'none', stroke: G.color, 'stroke-width': 2 }, h2);
        tx(CX, CY - 48, '第', { 'font-size': 30, fill: G.color });
        tx(CX, CY + 34, S.ep || '01', { 'font-size': 92, fill: G.num || G.color, 'font-family': 'Baskerville,"Songti SC",serif' });
        tx(CX, CY + 78, '集', { 'font-size': 30, fill: G.color });
      } else if (G.type === 'keyword') {
        const g = el('g', { transform: 'rotate(-8 ' + CX + ' ' + CY + ')' }, h2), kw = S.keyword || '', kn = [...kw].length || 1;
        el('circle', { cx: CX, cy: CY, r: CR, fill: G.fill }, g);
        el('circle', { cx: CX, cy: CY, r: CR - 12, fill: 'none', stroke: G.color, 'stroke-width': 2.5, 'stroke-dasharray': '3 9', 'stroke-linecap': 'round' }, g);
        const a = el('text', { x: CX, y: CY - 44, 'text-anchor': 'middle', 'font-size': 23, 'font-family': SANS, 'font-weight': 500, fill: G.color, 'letter-spacing': 4 }, g); a.textContent = '本集关键词';
        const k = el('text', { x: CX, y: CY + (kn <= 2 ? 44 : 36), 'text-anchor': 'middle', 'font-size': kn <= 2 ? 82 : kn === 3 ? 60 : 46, 'font-family': SERIF, 'font-weight': 700, fill: G.color }, g); k.textContent = kw;
      } else if (G.type === 'series') {
        const rr = CR - 22; el('path', { id: 'ringp', d: 'M' + CX + ',' + (CY - rr) + ' a' + rr + ',' + rr + ' 0 1,1 -0.01,0 Z' }, defs);
        el('circle', { cx: CX, cy: CY, r: CR, fill: G.fill || 'none', stroke: G.color, 'stroke-width': 3, 'stroke-opacity': .7 }, h2);
        spin = el('g', null, h2);
        const rt = el('text', { 'font-size': 24, 'font-family': SERIF, 'font-weight': 700, fill: G.color }, spin), tp = el('textPath', { href: '#ringp', textLength: f1(2 * Math.PI * rr - 4), lengthAdjust: 'spacing' }, rt);
        tp.textContent = G.ring || ((S.series || '') + ' · ' + (S.series || '') + ' · ');
        el('circle', { cx: CX, cy: CY, r: CR - 44, fill: 'none', stroke: G.color, 'stroke-width': 2, 'stroke-opacity': .7 }, h2);
        (G.center || []).forEach((ln, i, arr) => tx(CX, CY + 16 - (arr.length - 1) * 24 + i * 48, ln, { 'font-size': arr.length > 1 ? 40 : 52, fill: G.centerColor || G.color }));
      }
      skinNar = function (t) {
        const fi = Math.round(t * 30), v = i => (i >= 0 && i < env.length ? +env[i] : 0) / 9, e = (v(fi - 2) + 2 * v(fi - 1) + 3 * v(fi) + 2 * v(fi + 1) + v(fi + 2)) / 9;
        pulse.setAttribute('r', f1(PR + 9 + e * 15)); pulse.setAttribute('stroke-opacity', (.22 + e * .7).toFixed(2)); pulse.setAttribute('stroke-width', f1(4 + e * 5));
        if (spin) spin.setAttribute('transform', 'rotate(' + f1(t * 5 % 360) + ' ' + CX + ' ' + CY + ')');
      };
    }

    function narrator(t) {
      if (opts.board) return;
      if (SKIN) return skinNar(t);
      const fi = Math.round(t * 30), v = i => (i >= 0 && i < env.length ? +env[i] : 0) / 9, e = (v(fi - 1) + 2 * v(fi) + v(fi + 1)) / 4;
      const bi = Math.floor(t * 6) % 3, mo = Math.round(e * 6), key = bi + '-' + mo; if (key === narN.key) return; narN.key = key;
      const r = RNG(700 + bi), X = 150, Y = 1492 - e * 3, R = 58, parts = [];
      parts.push(['head', wellipse(r, X, Y, R, R * 1.06, .02, .1, -1.9), 6.5]);
      parts.push(['hair', spline([[X - R * .97, Y - R * .2], [X - R * .6, Y - R * .64], [X, Y - R * .5], [X + R * .6, Y - R * .64], [X + R * .97, Y - R * .2]].map(p => [p[0] + J(r, .8), p[1] + J(r, .8)])), 5.5]);
      { let hd = ''; for (let i = -4; i <= 4; i++) { const x0 = i * R * .21, x1 = x0 + 8, y1 = -Math.sqrt(R * R * 1.1 - x1 * x1) + 2; hd += (hd ? ' ' : '') + wline(r, X + x0, Y - R * .57 + Math.abs(i) * 1.6, X + x1, Y + y1, .8); } parts.push(['hatch', hd, 5]); }
      parts.push(['eyeL', 'M' + (X - 19) + ',' + f1(Y - 6) + ' l0.4,0', 10], ['eyeR', 'M' + (X + 19) + ',' + f1(Y - 6) + ' l0.4,0', 10]);
      parts.push(['brL', wline(r, X - 30, Y - 24, X - 10, Y - 26, .8), 4.5], ['brR', wline(r, X + 10, Y - 26, X + 30, Y - 24, .8), 4.5]);
      parts.push(['mouth', wellipse(r, X, Y + 26, 12 - e * 3, 1.6 + e * 12, .04, .08, 0), 5]);
      /* 立领盘扣上衣 */
      parts.push(['shld', spline([[X - 96, 1640], [X - 86, 1580], [X - 34, 1556], [X - 16, 1548]].map(p => [p[0] + J(r, 1.2), p[1] + J(r, 1.2)])), 6.5]);
      parts.push(['shld2', spline([[X + 16, 1548], [X + 34, 1556], [X + 78, 1574]].map(p => [p[0] + J(r, 1.2), p[1] + J(r, 1.2)])), 6.5]);
      parts.push(['collar', wlines(r, [[X - 18, 1546], [X - 4, 1572], [X, TH.seal ? 1626 : 1640]], 1) + ' ' + wlines(r, [[X + 18, 1546], [X + 4, 1572]], 1), 5.5]);
      parts.push(['knot', wline(r, X - 16, 1598, X + 16, 1598, .8) + (TH.seal ? '' : ' ' + wline(r, X - 16, 1626, X + 16, 1626, .8)), 5]);
      /* 拿笔的手 */
      const hy = 1470 - e * 5;
      parts.push(['arm', spline([[X + 78, 1574], [X + 104, 1590], [X + 108, 1540], [X + 96, hy + 14]].map(p => [p[0] + J(r, 1.2), p[1] + J(r, 1.2)])), 6.5]);
      parts.push(['chalk', 'M' + (X + 94) + ',' + f1(hy + 12) + ' L' + (X + 106) + ',' + f1(hy - 20), 11]);
      for (const [k, d, w] of parts) { let n = narN[k]; if (!n) n = narN[k] = el('path', { fill: 'none', stroke: k === 'chalk' ? HU.accent : HU.nar, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-opacity': .96 }, nar); n.setAttribute('d', d); n.setAttribute('stroke-width', w); }
    }

    function camAt(t) {
      if (!cam.length) return { x: 540, y: WH / 2, z: 1 };
      if (t <= cam[0].t) return cam[0];
      for (let i = 0; i < cam.length - 1; i++) {
        const a = cam[i], c = cam[i + 1];
        if (t <= c.t) { const u = eio((t - a.t) / (c.t - a.t)), far = Math.hypot(c.x - a.x, c.y - a.y) > 500 ? 1 - .07 * Math.sin(Math.PI * u) : 1; return { x: lerp(a.x, c.x, u), y: lerp(a.y, c.y, u), z: a.z * Math.pow(c.z / a.z, u) * far }; }
      }
      return cam[cam.length - 1];
    }
    function figState(e, t) {
      let P = POSE[e.pose], mood = e.mood, face = e.face, x = e.x, y = e.y, moving = false;
      for (const k of e.keys) {
        if (t < k.t) break; const raw = clamp((t - k.t) / (k.tr || .6), 0, 1), u = eio(raw); if (raw < 1) moving = true;
        if (k.pose) P = lerpPose(P, POSE[k.pose], u); if (k.mood && raw > .5) mood = k.mood; if (k.face != null && raw > .5) face = k.face;
        if (k.x != null) x = lerp(x, k.x, u); if (k.y != null) y = lerp(y, k.y, u);
      }
      return { P, mood, face, x, y, moving };
    }
    /* 填色小人：每个零件按「皮 / 发 / 身 / 肢 / 脸」上色 */
    function figPaint(pt, c, s) {
      if (!solid) return { stroke: c, fill: 'none', w: pt.w || 7 * Math.pow(s, .6) };
      if (pt.role === 'face') return { stroke: TH.figFace, fill: 'none', w: pt.w };
      if (pt.role === 'skin') return { stroke: TH.figOutline || c, fill: TH.figSkin || c, w: 4.5 * s };
      if (pt.role === 'hair') { const h = TH.figHair || c; return { stroke: h, fill: pt.fill ? h : 'none', w: pt.w || 4 * s }; }
      if (pt.role === 'body') return { stroke: c, fill: c, w: 5 * s };
      return { stroke: c, fill: 'none', w: pt.w || 14 * s };
    }

    let lastCue = null;
    function render(t) {
      t = clamp(t, 0, DUR);
      const c = camAt(t);
      world.setAttribute('transform', 'translate(' + WCX + ',' + WCY + ') scale(' + c.z.toFixed(4) + ') translate(' + f1(-c.x) + ',' + f1(-c.y) + ')');
      if (flick) flick.setAttribute('opacity', (.05 + .035 * Math.sin(t * 13.1) + .025 * Math.sin(t * 29.7 + 1)).toFixed(3));
      let tipAt = null, tipT = -1e9;
      for (const e of els) {
        if (t < e.at) { if (e.lastKey !== 'h') { e.g.setAttribute('visibility', 'hidden'); e.lastKey = 'h'; } continue; }
        let p = e.dur > 0 ? clamp((t - e.at) / e.dur, 0, 1) : 1;
        let op = 1, sc = 1;
        if (e.out != null && t > e.out) op = 1 - clamp((t - e.out) / (e.outDur || .6), 0, 1);
        if (e.pulse) for (const tp of e.pulse) { const u = (t - tp) / .7; if (u > 0 && u < 1) sc = 1 + .16 * Math.sin(Math.PI * u); }
        const drawing = p > 0 && p < 1 && op > 0;
        if (e.type === 'fig') {
          const st = figState(e, t), bi = Math.floor(t * 6) % 3, key = [p.toFixed(3), bi, st.moving ? t.toFixed(3) : '', st.mood, st.face, op.toFixed(2)].join('|');
          if (key === e.lastKey) continue; e.lastKey = key;
          e.g.setAttribute('visibility', op <= 0 ? 'hidden' : 'visible'); e.g.setAttribute('opacity', (op * (solid ? TH.figOp : 1)).toFixed(3));
          const parts = figParts(e.kind, st.P, st.mood, st.face, RNG(e.seed * 13 + bi), e.s, st.x, st.y, solid, TH.rivets), seen = {}, n = parts.length, fc = col(e.color);
          parts.forEach((pt, i) => {
            let nd = e.nodes[pt.k]; if (!nd) nd = e.nodes[pt.k] = el('path', { 'stroke-opacity': solid ? 1 : TH.sop, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1 }, e.g);
            const pa = figPaint(pt, fc, e.s), pi = clamp(p * n - i, 0, 1);
            seen[pt.k] = 1; nd.setAttribute('d', pt.d); nd.setAttribute('stroke', pa.stroke); nd.setAttribute('fill', pa.fill); nd.setAttribute('stroke-width', f1(pa.w * (solid ? 1 : TH.sw)));
            if (pa.fill !== 'none') nd.setAttribute('fill-opacity', pi.toFixed(3));
            if (pi <= 0) nd.setAttribute('visibility', 'hidden'); else { nd.setAttribute('visibility', 'inherit'); if (pi >= 1) nd.setAttribute('stroke-dasharray', 'none'); else { nd.setAttribute('stroke-dasharray', '1 1'); nd.setAttribute('stroke-dashoffset', (1 - pi).toFixed(4)); } }
          });
          for (const k in e.nodes) if (!seen[k]) e.nodes[k].setAttribute('visibility', 'hidden');
          continue;
        }
        const key = p.toFixed(4) + '|' + op.toFixed(3) + '|' + sc.toFixed(3);
        if (key !== e.lastKey) {
          e.lastKey = key;
          e.g.setAttribute('visibility', op <= 0 ? 'hidden' : 'visible'); e.g.setAttribute('opacity', op.toFixed(3));
          if (sc !== 1) e.g.setAttribute('transform', 'translate(' + f1(e.cx) + ',' + f1(e.cy) + ') scale(' + sc.toFixed(3) + ') translate(' + f1(-e.cx) + ',' + f1(-e.cy) + ')'); else e.g.removeAttribute('transform');
          if (e.type === 'strokes') {
            const pp = lerp(p, eio(p), .5); let acc = 0;
            for (let i = 0; i < e.paths.length; i++) {
              const li = e.lens[i], pi = clamp((pp * e.tot - acc) / li, 0, 1), P = e.paths[i]; acc += li;
              if (pi <= 0) P.setAttribute('visibility', 'hidden');
              else { P.setAttribute('visibility', 'inherit'); if (pi >= 1) P.setAttribute('stroke-dasharray', 'none'); else { P.setAttribute('stroke-dasharray', '1 1'); P.setAttribute('stroke-dashoffset', (1 - pi).toFixed(4)); if (drawing) e.tipPt = P.getPointAtLength(pi * li); } }
            }
          } else {
            const k = p * e.n, rev = p >= 1 ? 1 : (Math.floor(k) + eo(k - Math.floor(k))) / e.n;
            e.clip.setAttribute('width', f1(e.bw * rev));
            if (drawing) { const a = rad(e.rot), dx = e.bx + e.bw * rev - e.x, dy = (e.by + e.bh * .55 + Math.sin(k * 9.4) * e.size * .26) - e.y; e.tipPt = { x: e.x + dx * Math.cos(a) - dy * Math.sin(a), y: e.y + dx * Math.sin(a) + dy * Math.cos(a) }; }
          }
        }
        if (drawing && e.tipPt && e.at > tipT) { tipT = e.at; tipAt = e.tipPt; }
      }
      if (tipAt) { tip.setAttribute('visibility', 'visible'); tip.setAttribute('transform', 'translate(' + f1(tipAt.x) + ',' + f1(tipAt.y) + ')'); } else tip.setAttribute('visibility', 'hidden');
      /* 顶栏导航 */
      let ci = 0; chapters.forEach((ch, i) => { if (t >= ch.t) ci = i; });
      chN.forEach((n, i) => { n.t.setAttribute('fill', i === ci ? HU.accent : HU.text); n.t.setAttribute('fill-opacity', i === ci ? 1 : i < ci ? .8 : .34); n.u.setAttribute('visibility', i === ci ? 'visible' : 'hidden'); });
      bar.setAttribute('x2', f1(W * t / DUR));
      /* 字幕 */
      let cue = null; for (const q of cues) { if (t >= q.s && t < q.e + .35) cue = q; }
      if (cue !== lastCue) { lastCue = cue; const s = cue ? cue.text : '', n = [...s].length; cap.textContent = s; cap.setAttribute('font-size', n > 15 ? Math.floor(700 / n) : 46); }
      narrator(t);
    }
    /* 这一刻正在写哪一个（黑板上的位置 0–1）：3D 讲述人靠它知道该指哪儿 */
    function probe(t) {
      let cur = null; for (const e of els) if (e.dur > 0 && t >= e.at && t < e.at + e.dur && (!cur || e.at >= cur.at)) cur = e;
      if (!cur) return null;
      const c = camAt(t), x = cur.cx != null ? cur.cx : cur.x, y = cur.cy != null ? cur.cy : cur.y - 120 * (cur.s || 1);
      return { u: (WCX + (x - c.x) * c.z) / W, v: (WCY + (y - c.y) * c.z - WY0) / WH, at: cur.at };
    }
    measure(); render(0);
    return { render, measure, probe, chapters, DUR, theme: tid, ready, cams: cam.map(c => ({ t: c.t, x: c.x, y: c.y, z: c.z })) };   /* cams：镜头表，工具靠它算「每块板写完是第几秒」 */
  }
  window.Banshu = { mount, themes: Object.keys(THEMES).map(id => ({ id, name: THEMES[id].name })) };
})();
