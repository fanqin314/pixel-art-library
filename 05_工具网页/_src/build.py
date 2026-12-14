# -*- coding: utf-8 -*-
"""把 _src/人像工坊.template.html + forge_models.json 合成 像素人像工坊.html。

用法：python build.py            （读 %TEMP%/forge_models.json，由 gen_forge_data.py 生成）
"""
import os, json, sys

HERE = os.path.dirname(os.path.abspath(__file__))
TPL = os.path.join(HERE, '人像工坊.template.html')
OUT = os.path.join(os.path.dirname(HERE), '像素人像工坊.html')
DATA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.environ.get('TEMP', '/tmp'), 'forge_models.json')

tpl = open(TPL, encoding='utf-8').read()
models = json.load(open(DATA, encoding='utf-8'))
payload = json.dumps(models, ensure_ascii=False, separators=(',', ':'))
assert '/*@MODELS@*/' in tpl, '模板缺少 /*@MODELS@*/ 占位'
html = tpl.replace('/*@MODELS@*/', payload, 1)
open(OUT, 'w', encoding='utf-8').write(html)
print('模板 %d 字 → 成品 %d 字，模型 %d 个，默认 %s' %
      (len(tpl), len(html), len(models), models[0]['name']))
