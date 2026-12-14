/* ============================================================
   光带拖尾 —— 沿飞行轨迹生成的柔和彩色渐变带 + 星光
   参考 NewJeans SuperGirls 的观感：角色身后拖一条粉→橙→透明的
   渐变光带，带上飘着闪烁的星星。
   依赖外部传入的轨迹数组 hist（每帧记录一次角色位置）。
   ============================================================ */
(function (global) {
  'use strict';

  var COL = {
    near: '#FF4FA3',   /* 靠近角色：亮粉 */
    mid:  '#FFA8D2',   /* 中段：柔粉 */
    far:  '#FFD9A6',   /* 远端：暖橙 */
    core: '#FFFFFF'    /* 内芯高光 */
  };

  /* 取最近 N 帧轨迹 → 一条带子（左右边界 + 渐变填充 + 内芯） */
  function ribbon(ctx, hist, cam, t, opt) {
    opt = opt || {};
    var FR = opt.frames || 26;          /* 用多少帧历史 */
    var MAXW = opt.width || 17;         /* 根部半宽 */
    var SPREAD = opt.spread || 1.0;      /* 摆动幅度 */
    if (!hist || hist.length < 4) return null;

    var n = hist.length;
    var N = Math.min(FR, n - 1);
    var pts = [];
    for (var i = 0; i <= N; i++) {
      var h = hist[n - 1 - i];
      if (!h) break;
      pts.push({ x: h.x - cam, y: h.y });
    }
    if (pts.length < 4) return null;

    var left = [], right = [];
    for (var k = 0; k < pts.length; k++) {
      var p = pts[k];
      var pr = pts[Math.max(0, k - 1)], nx = pts[Math.min(pts.length - 1, k + 1)];
      var dx = nx.x - pr.x, dy = nx.y - pr.y;
      var L = Math.sqrt(dx * dx + dy * dy) || 1;
      var ux = -dy / L, uy = dx / L;
      var f = k / (pts.length - 1);
      var wob = Math.sin(t * 5.2 - f * 3.1) * 3.4 * f * SPREAD
              + Math.sin(t * 2.6 + f * 5.0) * 1.8 * f * SPREAD;
      var w = (1 - f) * MAXW + 1.6;
      var cx = p.x + ux * wob, cy = p.y + uy * wob;
      left.push([cx + ux * w, cy + uy * w]);
      right.push([cx - ux * w, cy - uy * w]);
    }

    function bandPath(scale) {
      ctx.beginPath();
      ctx.moveTo(left[0][0], left[0][1]);
      for (var i = 1; i < left.length; i++) ctx.lineTo(left[i][0], left[i][1]);
      for (var j = right.length - 1; j >= 0; j--) {
        var c = pts[Math.min(right.length - 1, j)];
        var l = left[j], r = right[j];
        ctx.lineTo(c.x + (r[0] - c.x) * scale, c.y + (r[1] - c.y) * scale);
      }
      ctx.closePath();
    }

    /* 外层柔光 */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    bandPath(1);
    var g = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y);
    g.addColorStop(0, hexA(COL.near, 0.55));
    g.addColorStop(0.35, hexA(COL.mid, 0.30));
    g.addColorStop(0.72, hexA(COL.far, 0.16));
    g.addColorStop(1, hexA(COL.far, 0));
    ctx.fillStyle = g;
    ctx.fill();
    /* 内芯亮线 */
    bandPath(0.42);
    var g2 = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y);
    g2.addColorStop(0, hexA(COL.core, 0.42));
    g2.addColorStop(0.45, hexA(COL.core, 0.16));
    g2.addColorStop(1, hexA(COL.core, 0));
    ctx.fillStyle = g2;
    ctx.fill();
    ctx.restore();

    return { pts: pts, left: left, right: right };
  }

  /* 沿光带撒星星（白/粉小十字 + 四角星） */
  function ribbonStars(ctx, band, t, cell) {
    if (!band) return;
    cell = cell || 4;
    var pts = band.pts;
    for (var i = 3; i < pts.length - 1; i += 4) {
      var seed = i * 7.13;
      var ph = (t * 0.9 + seed) % 1;
      var a = Math.sin(Math.PI * ph);
      if (a < 0.12) continue;
      var f = i / (pts.length - 1);
      var x = pts[i].x + Math.sin(seed) * 10 * f;
      var y = pts[i].y + Math.cos(seed * 1.7) * 9 * f;
      var L = 1 + Math.round(a * 2.4);
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(Math.round(x), Math.round(y), cell - 1, cell - 1);
      if (L >= 2) {
        ctx.fillRect(Math.round(x - cell), Math.round(y), cell - 1, cell - 1);
        ctx.fillRect(Math.round(x + cell), Math.round(y), cell - 1, cell - 1);
        ctx.fillRect(Math.round(x), Math.round(y - cell), cell - 1, cell - 1);
        ctx.fillRect(Math.round(x), Math.round(y + cell), cell - 1, cell - 1);
      }
      if (L >= 3) {
        ctx.fillStyle = '#FBCFE2';
        ctx.fillRect(Math.round(x - cell * 2), Math.round(y), cell - 1, cell - 1);
        ctx.fillRect(Math.round(x + cell * 2), Math.round(y), cell - 1, cell - 1);
        ctx.fillRect(Math.round(x), Math.round(y - cell * 2), cell - 1, cell - 1);
        ctx.fillRect(Math.round(x), Math.round(y + cell * 2), cell - 1, cell - 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  function hexA(hex, a) {
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  global.Ribbon = { ribbon: ribbon, stars: ribbonStars, COL: COL };
})(window);
