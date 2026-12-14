/* ============================================================
   场景元素像素生成器
   ------------------------------------------------------------
   输出的格式与「像素画工作台」的 JSON 导出一致：
       { w, h, pal:[色号], blocks:[[x,y,调色板下标], ...] }
   所以以后任何元素都可以在工作台里画好 → 导出 JSON →
   贴到下面 ART 里 → 重新 node build_props.js 即可。

   ART 里每张图用 ASCII 画，字符对应调色板；'.' 表示透明。
   ============================================================ */
const fs = require('fs');
const path = require('path');

/* ---------- 调色板 ---------- */
const PAL = {
  /* 水泥管道 */
  pipeA: '#242A33', pipeC: '#DCE6F0', pipeD: '#F7FBFF', pipeB: '#8A97A6',
  /* 金属平台 */
  platA: '#59646F', platB: '#8E9BAA', platC: '#DCE6F0', platD: '#B4C0CD',
  /* 砖块 */
  brickA: '#C9802F', brickB: '#E9A34B', brickC: '#F6C97A',
  /* 问号箱 */
  boxA: '#3A2A08', boxB: '#F5C542', boxC: '#FFE38A', boxD: '#C99A1F',
  /* 银兔（收集物） */
  bunA: '#8A97AB', bunD: '#DCE4F0', bunP: '#F7B8C8', bunS: '#F2F6FC',
  /* 兔怪（敌人） */
  rabA: '#E03A5B', rabM: '#B98AA0', rabP: '#F7B8C8', rabS: '#F4F0F6',
  /* 终点旗 */
  flagA: '#8A7A83', flagB: '#E43790', flagC: '#FFD24A', flagD: '#FFFFFF',
  /* 星星 */
  starA: '#F27BB8', starB: '#FFD9EC',
  /* 金币（顶砖弹出） */
  coinA: '#C99A1F', coinB: '#F2C14E', coinC: '#FFF3C4',
};

/* ---------- 管道 / 平台 / 砖块 / 旗子：用函数拼装，避免手写行宽出错 ---------- */
const rep = (ch, n) => ch.repeat(n);
/* 字符矩阵工具：m[y][x] = 'A' */
function mat(w, h, fill) {
  const g = [];
  for (let y = 0; y < h; y++) g.push(new Array(w).fill(fill));
  return g;
}

/* 水泥管道：管身 12 像素宽（居中），管沿 16 像素宽 → 放大后 24px / 32px
   管沿比管身宽，才有马里奥管道那种「喇叭口」的感觉 */
const PIPE_W = 14;                                   /* 管身不透明宽度 */
const PIPE_BODY_ROW = '.' + 'A' + 'C' + 'D' + 'C' + rep('B', 6) + 'C' + 'D' + 'C' + 'A' + '.';
const PIPE_BODY = Array.from({ length: 16 }, () => PIPE_BODY_ROW);
/* 管沿：16 像素满宽的喇叭口 */
const PIPE_CAP = [
  rep('A', 16),
  'A' + rep('C', 14) + 'A',
  'A' + rep('D', 12) + 'C' + 'A' + 'A',
  'A' + rep('C', 14) + 'A',
  'A' + rep('B', 14) + 'A',
  ...Array.from({ length: 11 }, () => PIPE_BODY_ROW),
];
/* 管道下管（管口朝下）：上管倒过来 */
const PIPE_CAP_DOWN = [
  ...Array.from({ length: 11 }, () => PIPE_BODY_ROW),
  'A' + rep('B', 14) + 'A',
  'A' + rep('C', 14) + 'A',
  'A' + rep('D', 12) + 'C' + 'A' + 'A',
  'A' + rep('C', 14) + 'A',
  rep('A', 16),
];

/* 金属平台：中间段可水平平铺，16×9（2 倍后 32×18） */
const PLAT = [
  'CCCCCCCCCCCCCCCC',
  'DDDDDDDDDDDDDDDD',
  'BBBBBBBBBBBBBBBB',
  'BBBBBBBBBBBBBBBB',
  'BBBAABBBBBBAABBB',
  'BBBAABBBBBBAABBB',
  'BBBBBBBBBBBBBBBB',
  'AAAAAAAAAAAAAABB',
  'AAAAAAAAAAAAAABB',
];
/* 平台左端头 */
const PLAT_L = [
  '.CCCCCCCCCCCCCCC',
  '.DDDDDDDDDDDDDDD',
  '.BBBBBBBBBBBBBBB',
  '.BBBBBBBBBBBBBBB',
  '.BBBAABBBBAABBBB',
  '.BBBAABBBBAABBBB',
  '.BBBBBBBBBBBBBBB',
  '.AAAAAAAAAAAAAAB',
  '.AAAAAAAAAAAAAAB',
];
/* 平台右端头 */
const PLAT_R = [
  'CCCCCCCCCCCCCCCC',
  'DDDDDDDDDDDDDDDD',
  'BBBBBBBBBBBBBBBB',
  'BBBBBBBBBBBBBBBB',
  'BBBAABBBBAABBBBB',
  'BBBAABBBBAABBBBB',
  'BBBBBBBBBBBBBBBB',
  'BBBBAAAAAAAAAAAA',
  'BBBBAAAAAAAAAAAA',
];

/* 砖块：16×8（2 倍后 32×16） */
const BRICK = [
  'CCCCCCCCCCCCCCCC',
  'CCCCCCCCCCCCCCCC',
  'BBBBBBBABBBBBBBB',
  'BBBBBBBABBBBBBBB',
  'BBBBBBBABBBBBBBB',
  'BBBBBBBABBBBBBBB',
  'AAAAAAAAAAAAAAAB',
  'AAAAAAAAAAAAAAAB',
];

/* 问号箱：16×16，中间是 5×7 的问号 */
const QMARK = [
  'AAA..',
  'A..A.',
  'A..A.',
  '...A.',
  '..A..',
  '.A...',
  '.A...',
];
const QBOX = (function(){
  const g = mat(16, 16, 'B');
  for (let y = 0; y < 2; y++) for (let x = 0; x < 16; x++) g[y][x] = 'C';
  for (let y = 13; y < 16; y++) for (let x = 0; x < 16; x++) g[y][x] = 'D';
  for (let y = 0; y < 16; y++) { g[y][0] = 'A'; g[y][15] = 'A'; }
  for (let y = 0; y < QMARK.length; y++)
    for (let x = 0; x < 5; x++)
      if (QMARK[y][x] === 'A') g[4 + y][5 + x] = 'A';
  return g.map(r => r.join(''));
})();

/* 银色小兔（收集物）：16×16 */
const BUNNY = [
  '....PP....PP....',
  '....PP....PP....',
  '....PP....PP....',
  '....PP....PP....',
  '..SSSSSSSSSSSS..',
  '..SSSSSSSSSSSS..',
  '..SSKSSSSSSKSS..',
  '..SSSSSSSSSSSS..',
  '..SSSSSSSSSSSS..',
  '...SSSSSSSSSS...',
  '...SSSSSSSSSS...',
  '...SSSSSSSSSS...',
  '...SSSSSSSSSS...',
  '..DDDDDDDDDDDD..',
  '..DDDDDDDDDDDD..',
  '................',
];

/* 兔怪（敌人）：16×16 */
const RABBIT = [
  '....PP....PP....',
  '....PP....PP....',
  '....PP....PP....',
  '....PP....PP....',
  '..SSSSSSSSSSSS..',
  '..SSSSSSSSSSSS..',
  '..SSKKSSSSKKSS..',
  '..SSSSSSSSSSSS..',
  '..SSMMMMMMMMSS..',
  '..SSSSSSSSSSSS..',
  '..SSSSSSSSSSSS..',
  '..SSSSSSSSSSSS..',
  '..SSSSSSSSSSSS..',
  '..SSSSSSSSSSSS..',
  '.SSSS......SSSS.',
  '.SSSS......SSSS.',
];

/* 终点旗：16×16，旗杆在左，粉色旗面带白色小兔标 */
const FLAG = (function(){
  const g = mat(16, 16, '.');
  for (let y = 0; y < 16; y++) g[y][0] = 'A';
  for (let y = 1; y < 12; y++) for (let x = 1; x < 15; x++) g[y][x] = 'B';
  /* 白色小兔标：5×7 */
  const mark = ['DD.DD', 'DDDDD', 'D.D.D', '.....', 'D.D.D', 'D...D', '.....'];
  for (let y = 0; y < 7; y++)
    for (let x = 0; x < 5; x++)
      if (mark[y][x] === 'D') g[3 + y][5 + x] = 'D';
  /* 旗面下缘的金条 */
  for (let x = 1; x < 15; x++) g[12][x] = 'C';
  return g.map(r => r.join(''));
})();

/* 星星：8×8 */
const STAR = [
  '...BB...',
  '...BB...',
  '.BBBBBB.',
  'BBBBBBBB',
  '.BBBBBB.',
  '..BBBB..',
  '..B..B..',
  '.B....B.',
];

/* 金币：8×8 */
const COIN = [
  '..BBBB..',
  '.BCCCCB.',
  'BCCCCCCB',
  'BCCCCCCB',
  'BCCCCCCB',
  'BCCCCCCB',
  '.BCCCCB.',
  '..BBBB..',
];

/* ---------- 元素表：每一项是一张像素图 ---------- */
const ART = {
  pipe_body: { pal: { A: PAL.pipeA, B: PAL.pipeB, C: PAL.pipeC, D: PAL.pipeD }, rows: PIPE_BODY },
  pipe_cap:  { pal: { A: PAL.pipeA, B: PAL.pipeB, C: PAL.pipeC, D: PAL.pipeD }, rows: PIPE_CAP },
  pipe_cap_down: { pal: { A: PAL.pipeA, B: PAL.pipeB, C: PAL.pipeC, D: PAL.pipeD }, rows: PIPE_CAP_DOWN },
  platform:  { pal: { A: PAL.platA, B: PAL.platB, C: PAL.platC, D: PAL.platD }, rows: PLAT },
  plat_l:    { pal: { A: PAL.platA, B: PAL.platB, C: PAL.platC, D: PAL.platD }, rows: PLAT_L },
  plat_r:    { pal: { A: PAL.platA, B: PAL.platB, C: PAL.platC, D: PAL.platD }, rows: PLAT_R },
  brick:     { pal: { A: PAL.brickA, B: PAL.brickB, C: PAL.brickC }, rows: BRICK },
  qbox:      { pal: { A: PAL.boxA, B: PAL.boxB, C: PAL.boxC, D: PAL.boxD }, rows: QBOX },
  bunny:     { pal: { A: PAL.bunA, K: PAL.bunA, D: PAL.bunD, P: PAL.bunP, S: PAL.bunS }, rows: BUNNY },
  rabbit:    { pal: { A: PAL.rabA, K: PAL.rabA, M: PAL.rabM, P: PAL.rabP, S: PAL.rabS }, rows: RABBIT },
  flag:      { pal: { A: PAL.flagA, B: PAL.flagB, C: PAL.flagC, D: PAL.flagD }, rows: FLAG },
  star:      { pal: { A: PAL.starA, B: PAL.starB }, rows: STAR },
  coin:      { pal: { A: PAL.coinA, B: PAL.coinB, C: PAL.coinC }, rows: COIN },
};

/* ---------- 转成工作台 JSON 格式 ---------- */
function toJSON(name, def) {
  const rows = def.rows;
  const h = rows.length;
  const w = rows[0].length;
  const colors = Object.keys(def.pal).sort();
  const idx = new Map(colors.map((c, i) => [c, i]));
  const pal = colors.map((c) => def.pal[c]);
  const blocks = [];
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (row.length !== w) {
      throw new Error(`${name} 第 ${y + 1} 行宽度 ${row.length}，应为 ${w}`);
    }
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      if (!idx.has(ch)) throw new Error(`${name} 第 ${y + 1} 行出现未定义字符 "${ch}"`);
      blocks.push([x, y, idx.get(ch)]);
    }
  }
  return { name, w, h, pal, blocks };
}

/* ---------- 合并工作台导出的素材 ----------
   工作台「游戏」标签页导出的条目，粘进 props_extra.js 即可。
   格式：  my_prop: { pal: { A:'#xxx', ... }, rows: [ '...', ... ] },
   同名条目会覆盖上面的 ART。                                */
const EXTRA_FILE = path.join(__dirname, 'props_extra.js');
if (fs.existsSync(EXTRA_FILE)) {
  const src = fs.readFileSync(EXTRA_FILE, 'utf8');
  /* props_extra.js 里写：  const EXTRA = { 名字: {pal:{...},rows:[...]}, ... };
     名字可加引号，也可不加（工作台导出的就是裸标识符） */
  const extra = {};
  try {
    /* 文件内容是 `const EXTRA = {...};`，用 Function 构造器求值 */
    new Function(src + '\nreturn EXTRA;')();
    const ex2 = new Function(src + '\nreturn EXTRA;')();
    Object.assign(ART, ex2);
    console.log('已合并工作台素材', Object.keys(ex2).length, '个：', Object.keys(ex2).join(', '));
  } catch (e) {
    console.error('[props_extra.js] 解析失败：' + e.message);
    console.error('  正确写法： const EXTRA = { my_prop: { pal: {...}, rows: [...] } };');
    process.exit(1);
  }
}

/* ---------- 输出 ---------- */
const out = {};
for (const [name, def] of Object.entries(ART)) out[name] = toJSON(name, def);

const js = `/* ============================================================
   游戏场景元素 · 像素数据
   ------------------------------------------------------------
   本文件由 tools/build_props.js 生成，请勿手改。
   数据格式与「像素画工作台」的 JSON 导出一致：
       { w, h, pal:[色号], blocks:[[x,y,调色板下标]] }
   想改这些元素：打开 05_工具网页/像素画工作台.html 画好 →
   导出 JSON → 贴进 tools/build_props.js 的 ART → 重新生成本文件。
   ============================================================ */
const PROPS = ${JSON.stringify(out, null, 1)};
if (typeof window !== 'undefined') window.PROPS = PROPS;   /* 方便在控制台查看 */
if (typeof module !== 'undefined') module.exports = PROPS;
`;

const dest = path.join(__dirname, '..', 'js', 'props.js');
fs.writeFileSync(dest, js, 'utf8');

/* 顺带出一张 HTML 预览，方便肉眼核对 */
const prev = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<title>场景元素预览</title><style>
body{background:#15171c;color:#dfe3ea;font:13px/1.6 system-ui,"Microsoft YaHei";padding:24px}
h1{font-size:16px;margin:0 0 18px}
.grid{display:flex;flex-wrap:wrap;gap:22px}
.item{text-align:center}
canvas{image-rendering:pixelated;background:
  repeating-conic-gradient(#20232b 0 25%,#171a20 0 50%) 0 0/16px 16px;
  border:1px solid #2c313b;border-radius:4px}
.n{margin-top:6px;font-size:12px;color:#9aa3b2}
</style></head><body><h1>场景元素像素预览（生成自 tools/build_props.js）</h1><div class="grid" id="g"></div>
<script>
const PROPS=${JSON.stringify(out)};
const g=document.getElementById('g');
for(const [name,p] of Object.entries(PROPS)){
  const S=4;
  const c=document.createElement('canvas'); c.width=p.w*S; c.height=p.h*S;
  const x=c.getContext('2d'); x.imageSmoothingEnabled=false;
  for(const [bx,by,ci] of p.blocks){ x.fillStyle=p.pal[ci]; x.fillRect(bx*S,by*S,S,S); }
  const w=document.createElement('div'); w.className='item';
  w.appendChild(c);
  const n=document.createElement('div'); n.className='n'; n.textContent=name+' '+p.w+'×'+p.h;
  w.appendChild(n); g.appendChild(w);
}
</script></body></html>`;
fs.writeFileSync(path.join(__dirname, '..', 'assets', '元素预览.html'), prev, 'utf8');

console.log('已生成', dest, (fs.statSync(dest).size / 1024).toFixed(1) + 'KB');
console.log('元素', Object.keys(out).length, '个：', Object.keys(out).join(', '));
