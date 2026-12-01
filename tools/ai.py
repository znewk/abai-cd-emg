"""ИИ-карта KMG Digital → src/data/ai.json.

Запуск из папки prototype:
  python -X utf8 tools/ai.py "../_src/ii-karta/ЦД_ЭМГ_ИИ-карта_проект" tools/ai-karta.txt src/data/ai.json

Источники:
  - tools/ai-karta.txt — текст страницы «ИИ-карта» (снят браузером): матрица ИИ × процессы, коды ИИ-X-NN и статусы для ЭМГ
    (статусы — как на странице, с учётом ручных поправок авторов карты);
  - ai-karta/index.html, константа MXD — порядок элементов в матрице и их идентификаторы;
  - ai-gipotezy/index.html, константа DATA — по каждому решению: что делает (S45), шаги TO-BE с описанием действия (STEPS),
    гипотеза и показатели (HYP, UPDN), паспорта моделей (AI), открытые вопросы.
Тексты переносятся без изменений.
"""
import ast, json, os, re, sys
from collections import Counter

root, txt, dst = sys.argv[1], sys.argv[2], sys.argv[3]

# ---------- Матрица из текста страницы ----------
L = [l.rstrip('\n') for l in open(txt, encoding='utf-8')]
i0 = next(i for i, l in enumerate(L) if l.startswith('Код\tИИ-элемент'))
matrix = []
i = i0 + 1
while i < len(L):
    m = re.match(r'^(ИИ-[А-ЯA-Z]+-\d+)\t', L[i])
    if not m:
        if L[i].startswith('Свернуть'):
            break
        i += 1
        continue
    cols = L[i + 2].split('\t')
    status, who, steps = cols[1].strip(), cols[2].strip(), cols[3].strip()
    refs = []
    for part in re.split(r';\s*', steps):
        mm = re.match(r'^(КС\d|[ГБРД]\d(?:\.\d)?)\s+(.*)$', part.strip())
        if mm:
            refs += [(mm.group(1), s.strip()) for s in mm.group(2).split(',')]
    matrix.append({'code': m.group(1), 'name': L[i + 1].strip(), 'status': status, 'who': who, 'steps': steps, 'refs': refs})
    i += 3

# ---------- MXD: идентификаторы в порядке матрицы ----------
html = open(os.path.join(root, 'ai-karta', 'index.html'), encoding='utf-8').read()
k = html.find('const MXD = ') + len('const MXD = ')
depth = 0
for j in range(k, len(html)):
    if html[j] == '[':
        depth += 1
    elif html[j] == ']':
        depth -= 1
        if depth == 0:
            break
MXD = ast.literal_eval(html[k:j + 1])
PFX = {'Геология': 'Г', 'Разработка': 'Р', 'Бурение и ВСР': 'Б', 'Добыча и эксплуатация': 'Д', 'КС и обустройство': 'КС'}
code2id = {}
for d, _procs, items in MXD:
    for n, it in enumerate(items, 1):
        code2id[f'ИИ-{PFX[d]}-{n:02d}'] = it[0]

# ---------- DATA страницы гипотез ----------
g = open(os.path.join(root, 'ai-gipotezy', 'index.html'), encoding='utf-8').read()
p = g.find('const DATA')
p = g.find('=', p) + 1
DATA, _ = json.JSONDecoder().raw_decode(g[p:].lstrip())
S45 = {x['id']: x for x in DATA['S45']}
PASS = DATA['AI']

out = []
for a in matrix:
    sid = code2id.get(a['code'])
    s = S45.get(sid, {})
    pas = PASS.get(s.get('b')) or PASS.get(sid)
    if pas:
        pas = {kk: pas[kk] for kk in ('full', 'func', 'inputs', 'prep', 'model', 'outputs', 'decision', 'eff', 'lim') if kk in pas}
    item = {
        **a,
        'id': sid,
        'cls': s.get('m'),
        'owner': s.get('o'),
        'does': s.get('does'),
        'out': s.get('out'),
        'dec': s.get('dec'),
        'abai': s.get('abai'),
        'ned': s.get('ned'),
        'sys': s.get('sys'),
        'src': s.get('src'),
        'q': s.get('q') or [],
        'verdict': s.get('v'),
        'stepInfo': DATA['STEPS'].get(sid, []),
        'hyp': DATA['HYP'].get(sid),
        'updn': DATA['UPDN'].get(sid),
        'pass': pas,
        'nostep': DATA['NOSTEP'].get(sid),
    }
    out.append({kk: v for kk, v in item.items() if v not in (None, '', [])})

res = {'items': out, 'drv': DATA['DRV'], 'pstage': DATA['PSTAGE'], 'verd': DATA['VERD'], 'source': 'ИИ-карта цифрового двойника ЭМГ, KMG Digital, 18–24.11.2026'}
json.dump(res, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(len(out), Counter(o['status'] for o in out))
print('с описанием шагов:', sum(1 for o in out if o.get('stepInfo')), '· с гипотезой:', sum(1 for o in out if o.get('hyp')),
      '· с паспортом:', sum(1 for o in out if o.get('pass')), '· без id:', [o['code'] for o in out if not o.get('id')])
