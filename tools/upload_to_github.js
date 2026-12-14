/* ============================================================
   通过 GitHub REST API 上传（用 curl 发请求）
   ------------------------------------------------------------
   为什么用 curl：当前环境下 Node 的 fetch 会被中间层改写
   Authorization 头，导致持续 401；curl 直连正常。

   流程：逐文件建 blob → 建 tree → 建 commit → 更新 ref
   用法：
     node tools/upload_to_github.js <owner>/<repo> [分支]
   环境变量 GITHUB_TOKEN 提供令牌（classic PAT，scope: repo）
   ============================================================ */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const TOKEN = process.env.GITHUB_TOKEN;
if (!TOKEN) {
  console.error('缺少 GITHUB_TOKEN 环境变量');
  console.error('PowerShell: $env:GITHUB_TOKEN="ghp_xxx"');
  process.exit(1);
}

const REPO = process.argv[2] || 'fanqin314/pixel-art-library';
const BRANCH = process.argv[3] || 'main';
const ROOT = path.join(__dirname, '..');
const API = 'https://api.github.com';

function curl(method, p, bodyFile) {
  const args = ['-s', '-X', method, '-H', 'Authorization: token ' + TOKEN,
                '-H', 'Accept: application/vnd.github+json',
                '-H', 'User-Agent: pixel-art-uploader'];
  if (bodyFile) args.push('-H', 'Content-Type: application/json', '--data-binary', '@' + bodyFile);
  args.push(API + p);
  const out = execFileSync('curl', args, { maxBuffer: 64 * 1024 * 1024, encoding: 'utf8' });
  let j = null;
  try { j = JSON.parse(out); } catch (e) { j = { message: out.slice(0, 300) }; }
  return j;
}

function api(method, p, payload) {
  let bodyFile = null;
  if (payload !== undefined) {
    bodyFile = path.join(os.tmpdir(), 'gh_payload_' + process.pid + '.json');
    fs.writeFileSync(bodyFile, JSON.stringify(payload));
  }
  const j = curl(method, p, bodyFile);
  if (bodyFile) { try { fs.unlinkSync(bodyFile); } catch (e) {} }
  if (j && j.message && !j.sha && !j.commit && !j.tree && !j.object && !j.content) {
    throw new Error(method + ' ' + p + ' -> ' + (j.status || '?') + ' : ' + j.message);
  }
  return j;
}

/* 读 .gitignore，把被忽略的目录/文件排除掉 */
function loadIgnore() {
  const gi = path.join(ROOT, '.gitignore');
  const pats = [];
  if (fs.existsSync(gi)) {
    for (const line of fs.readFileSync(gi, 'utf8').split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      pats.push(t.replace(/^\//, '').replace(/\/$/, ''));
    }
  }
  return pats;
}

function collect() {
  const out = [];
  const ignore = loadIgnore();
  (function walk(dir, rel) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (rel === '' && (e.name === '.git' || e.name === 'node_modules')) continue;
      /* 命中 .gitignore 的目录/文件直接跳过 */
      if (ignore.some(function(p){ return e.name === p || rel + '/' + e.name === p || (rel === '' && e.name === p); })) continue;
      const full = path.join(dir, e.name);
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) walk(full, r);
      else if (e.isFile()) out.push(r);
    }
  })(ROOT, '');
  return out;
}

(function main(){
  const files = collect();
  console.log('待上传文件：', files.length);

  let baseCommit = null;
  try {
    const ref = api('GET', '/repos/' + REPO + '/git/ref/heads/' + BRANCH);
    baseCommit = ref.object.sha;
    console.log('基线 commit:', baseCommit.slice(0, 7));
  } catch (e) {
    console.log('分支不存在，从空仓库开始');
  }

  /* 缓存：内容 sha -> blob sha。内容不变就不必重传（blob 是内容寻址的） */
  const cacheFile = path.join(os.tmpdir(), 'gh_blob_cache_' + process.argv[2].replace(/[^\w]/g, '_') + '.json');
  let cache = {};
  try { cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch (e) {}
  console.log('缓存命中:', Object.keys(cache).length);

  const entries = [];
  let done = 0, fail = 0, reused = 0;
  for (const rel of files) {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    const key = require('crypto').createHash('sha1').update(buf).digest('hex');
    if (cache[key]) {
      entries.push({ path: rel, mode: '100644', type: 'blob', sha: cache[key] });
      reused++; done++;
      if (done % 20 === 0 || done === files.length) console.log('  blob ' + done + '/' + files.length + ' (复用 ' + reused + ')');
      continue;
    }
    const payloadFile = path.join(os.tmpdir(), 'gh_blob_' + process.pid + '.json');
    fs.writeFileSync(payloadFile, JSON.stringify({
      content: buf.toString('base64'), encoding: 'base64'
    }));
    const j = curl('POST', '/repos/' + REPO + '/git/blobs', payloadFile);
    try { fs.unlinkSync(payloadFile); } catch (e) {}
    if (j.sha) {
      entries.push({ path: rel, mode: '100644', type: 'blob', sha: j.sha });
      cache[key] = j.sha;
    } else {
      fail++;
      console.log('  x ' + rel + ' : ' + (j.message || 'unknown'));
      if (fail > 5) { console.log('失败过多，停止'); process.exit(1); }
    }
    done++;
    if (done % 20 === 0 || done === files.length) {
      console.log('  blob ' + done + '/' + files.length + (fail ? ' (失败 ' + fail + ')' : ''));
    }
  }
  try { fs.writeFileSync(cacheFile, JSON.stringify(cache)); } catch (e) {}
  if (!entries.length) { console.error('没有任何文件上传成功'); process.exit(1); }

  /* 远程有、本地没有的文件 → 用 contents API 删除 */
  let remotePaths = [];
  try {
    const t = api('GET', '/repos/' + REPO + '/git/trees/' + BRANCH + '?recursive=1');
    remotePaths = (t.tree || []).filter(function(x){ return x.type === 'blob'; })
                        .map(function(x){ return x.path; });
  } catch (e) {}
  const localSet = new Set(entries.map(function(e){ return e.path; }));
  const stale = remotePaths.filter(function(rp){ return !localSet.has(rp); });
  for (const rp of stale) {
    try {
      const cur = api('GET', '/repos/' + REPO + '/contents/' + rp.split('/').map(encodeURIComponent).join('/'));
      api('DELETE', '/repos/' + REPO + '/contents/' + rp.split('/').map(encodeURIComponent).join('/'),
          { message: 'chore: 移除本地已不存在的文件', sha: cur.sha, branch: BRANCH });
      console.log('  删除远程:', rp);
    } catch (e) {
      console.log('  删除失败 ' + rp + ' : ' + e.message);
    }
  }

  const tree = api('POST', '/repos/' + REPO + '/git/trees', { tree: entries });
  console.log('tree:', tree.sha.slice(0, 7));

  const msg = 'feat: 像素画素材库首次提交\n\n' +
    '包含完整素材库与像素画工具链：\n\n' +
    '素材\n' +
    '- 01_原始素材 ~ 04_清晰化成品：NewJeans 五位成员的像素化流程产物\n' +
    '  （原图 → 矢量化 → 成品 SVG → 清晰化 PNG）\n' +
    '- 07_动画演示：待机、飞行动画、拖尾逐帧等演示页\n' +
    '- 08_备份：历史版本存档\n\n' +
    '工具\n' +
    '- 05_工具网页/像素画工作台.html：取色/修图/压缩/导出，导出分 SVG/HTML/JSON/游戏\n' +
    '  四档；「游戏」档输出可直接接入游戏的像素素材条目\n' +
    '- 05_工具网页/像素人像工坊.html：像素人物搭建器\n' +
    '- 05_工具网页/SVG压缩与去白底.html\n\n' +
    '游戏\n' +
    '- 06_游戏/云端护航.html：横版零重力飞行闯关（ETA 主题）\n' +
    '- 角色与场景元素同源于像素画工作台格式 {w,h,pal,blocks}\n' +
    '- tools/build_props.js：ASCII 画定义场景元素并生成 js/props.js\n' +
    '  （带行宽与调色板校验）；tools/props_extra.js 接收工作台导出的素材\n\n' +
    '第三方素材\n' +
    '- 09_参考项目/ThePowerJeans：MIT，原 LICENSE 保留\n' +
    '- 10_借用素材_ThePowerJeans：借用素材原件与出处说明\n\n' +
    '版权说明见 README.md 与 LICENSE。\n';
  const commit = api('POST', '/repos/' + REPO + '/git/commits', {
    message: msg, tree: tree.sha,
    parents: baseCommit ? [baseCommit] : []
  });
  console.log('commit:', commit.sha.slice(0, 7));

  if (baseCommit) {
    api('PATCH', '/repos/' + REPO + '/git/refs/heads/' + BRANCH, { sha: commit.sha, force: true });
  } else {
    api('POST', '/repos/' + REPO + '/git/refs', { ref: 'refs/heads/' + BRANCH, sha: commit.sha });
  }
  console.log('分支已更新:', BRANCH);

  try { api('PATCH', '/repos/' + REPO, { default_branch: BRANCH }); } catch (e) {}

  console.log('\n完成 -> https://github.com/' + REPO + '/tree/' + BRANCH);
})();
