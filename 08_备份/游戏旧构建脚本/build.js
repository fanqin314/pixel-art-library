/* 把 data.json + game.js 注入模板，产出单文件游戏 */
const fs=require('fs'),path=require('path');
const dir=__dirname;
const tpl=fs.readFileSync(path.join(dir,'飞行游戏.template.html'),'utf8');
const data=fs.readFileSync(path.join(dir,'data.json'),'utf8');
const game=fs.readFileSync(path.join(dir,'game.js'),'utf8');
if(game.includes('</script>')) throw new Error('game.js 含 </script>，会截断内联脚本');
const out=tpl.replace('/*@DATA@*/','const DATA='+data+';')
             .replace('/*@GAME@*/',game);
const dest=path.join(dir,'..','飞行游戏.html');
fs.writeFileSync(dest,out);
console.log('成品:',dest,(fs.statSync(dest).size/1024).toFixed(1)+'KB');
