"""Извлекает процессы TO-BE ЭМГ из BPMN в JSON для прототипа.

Запуск из папки prototype:
  python -X utf8 tools/extract.py "../_src/to-be/ЭМГ TO-BE 01.12.2026" src/data/bpmn.json

В каждом файле — один пул процесса TO-BE, пулы «Входящие / Исходящие смежные процессы» и легенды.
Системы — хранилища данных (dataStoreReference), документы — объекты данных (dataObjectReference),
связанные с шагом входными / выходными ассоциациями или простой ассоциацией.
"""
import xml.etree.ElementTree as ET, glob, json, re, sys, os, unicodedata

NS = '{http://www.omg.org/spec/BPMN/20100524/MODEL}'
DC = '{http://www.omg.org/spec/DD/20100524/DC}'
DI = '{http://www.omg.org/spec/BPMN/20100524/DI}'
DDI = '{http://www.omg.org/spec/DD/20100524/DI}'
TASKS = {'task', 'userTask', 'manualTask', 'serviceTask', 'sendTask', 'receiveTask', 'subProcess', 'scriptTask',
         'businessRuleTask', 'callActivity'}
STEP_RE = re.compile(r'^(\d+(?:\.\d+)*)\.?\s+(.*)$')

# Дорожка BPMN → роль прототипа
ROLE = [
    (r'^ЦИО', 'cio'),
    (r'^НГДУ', 'ngdu'),
    (r'^КМГИ', 'kmgi'),
    (r'^КМГ', 'kmg'),
    (r'^(Департаменты ДЗО|ДЗО \(ЭМГ\)|ЭМГ \(ДЗО\)|ЭМГ)$', 'dzo'),
    (r'^(Подрядная организация|Подрядчики|PGSK)$', 'contractor'),
    (r'^Проектный институт', 'pi'),
]
DIR = {'Г': 'geo', 'Р': 'dev', 'Б': 'well', 'Д': 'prod', 'КС': 'cs'}


def clean(s):
    return re.sub(r'\s+', ' ', unicodedata.normalize('NFC', s or '')).strip()


def role_of(lane):
    for rx, r in ROLE:
        if re.search(rx, lane):
            return r
    return 'ext'


def r1(v):
    return round(v, 1)


def extract(path):
    root = ET.parse(path).getroot()
    names = {e.get('id'): clean(e.get('name')) for e in root.iter() if e.get('id')}
    bounds, edges = {}, {}
    for sh in root.iter(DI + 'BPMNShape'):
        b = sh.find(DC + 'Bounds')
        if b is not None:
            bounds[sh.get('bpmnElement')] = tuple(float(b.get(k)) for k in ('x', 'y', 'width', 'height'))
    for ed in root.iter(DI + 'BPMNEdge'):
        edges[ed.get('bpmnElement')] = [(r1(float(w.get('x'))), r1(float(w.get('y')))) for w in ed.findall(DDI + 'waypoint')]
    texts = {ta.get('id'): clean(ta.findtext(NS + 'text')) for ta in root.iter(NS + 'textAnnotation')}
    notes = {}
    for a in root.iter(NS + 'association'):
        s, t = a.get('sourceRef'), a.get('targetRef')
        if t in texts:
            notes.setdefault(s, []).append(texts[t])
        elif s in texts:
            notes.setdefault(t, []).append(texts[s])
    procs = {p.get('id'): p for p in root.iter(NS + 'process')}
    parts = [p for p in root.iter(NS + 'participant') if procs.get(p.get('processRef')) is not None]

    def kind_of_part(name):
        if re.search(r'Входящ|входящ', name):
            return 'in'
        if re.search(r'Исходящ|исходящ', name):
            return 'out'
        if name.startswith('Легенда'):
            return 'legend'
        return 'main'

    adjacent = {'in': [], 'out': []}
    main = []
    for part in parts:
        k = kind_of_part(clean(part.get('name')))
        proc = procs[part.get('processRef')]
        if k in ('in', 'out'):
            for el in proc.iter():
                tag = el.tag.replace(NS, '')
                nm = names.get(el.get('id'), '')
                if (tag in TASKS or tag.endswith('Event')) and nm and nm not in adjacent[k]:
                    adjacent[k].append(nm)
        elif k == 'main':
            n_tasks = sum(1 for el in proc.iter() if el.tag.replace(NS, '') in TASKS)
            if n_tasks:
                main.append((n_tasks, part, proc))
    main.sort(key=lambda t: -t[0])
    if not main:
        return None
    _, part, proc = main[0]
    pb = bounds.get(part.get('id'), (0, 0, 0, 0))

    lanes, lane_of = [], {}

    def walk(lane_set):
        for l in lane_set.findall(NS + 'lane'):
            lb = bounds.get(l.get('id'), (0, 0, 0, 0))
            nm = clean(l.get('name'))
            lanes.append({'id': l.get('id'), 'name': nm, 'role': role_of(nm), 'y': r1(lb[1] - pb[1]), 'h': r1(lb[3])})
            for r in l.findall(NS + 'flowNodeRef'):
                lane_of[r.text] = l.get('id')
            child = l.find(NS + 'childLaneSet')
            if child is not None:
                walk(child)
    for ls in proc.findall(NS + 'laneSet'):
        walk(ls)
    lanes.sort(key=lambda l: l['y'])
    lane_by = {l['id']: l for l in lanes}

    stores = {}
    for el in root.iter():
        tag = el.tag.replace(NS, '')
        if tag in ('dataStoreReference', 'dataObjectReference'):
            stores[el.get('id')] = {'name': names.get(el.get('id')), 'doc': tag == 'dataObjectReference'}

    nodes, flows = [], []
    for el in proc.iter():
        tag = el.tag.replace(NS, '')
        if tag in TASKS or (tag.endswith('Event') and not tag.endswith('EventDefinition')) or tag.endswith('Gateway'):
            refs_in, refs_out = [], []
            for d in el.findall(NS + 'dataInputAssociation'):
                refs_in += [s.text for s in d.findall(NS + 'sourceRef') if s.text in stores]
            for d in el.findall(NS + 'dataOutputAssociation'):
                tr = d.find(NS + 'targetRef')
                if tr is not None and tr.text in stores:
                    refs_out.append(tr.text)
            b = bounds.get(el.get('id'), (0, 0, 0, 0))
            kind = 'task' if tag in TASKS else 'event' if tag.endswith('Event') else 'gateway'
            name = names.get(el.get('id'), '')
            m = STEP_RE.match(name)
            # Дорожка — по положению центра шага (самая узкая из охватывающих), иначе по flowNodeRef
            cy = b[1] - pb[1] + b[3] / 2
            inside = [l for l in lanes if l['y'] <= cy <= l['y'] + l['h']]
            ln = min(inside, key=lambda l: l['h']) if inside else lane_by.get(lane_of.get(el.get('id')))
            ev = ''
            if kind == 'event':
                ev = 'start' if tag == 'startEvent' else 'end' if tag == 'endEvent' else \
                    ('link' if el.find(NS + 'linkEventDefinition') is not None else 'mid')
            nodes.append({'id': el.get('id'), 'kind': kind, 'type': tag, 'ev': ev, 'name': name,
                          'code': m.group(1) if m and kind == 'task' else '',
                          'title': m.group(2) if m and kind == 'task' else name,
                          'lane': ln['id'] if ln else None, 'role': ln['role'] if ln else None,
                          'x': r1(b[0] - pb[0]), 'y': r1(b[1] - pb[1]), 'w': r1(b[2]), 'h': r1(b[3]),
                          '_in': refs_in, '_out': refs_out, 'notes': notes.get(el.get('id'), [])})
        elif tag == 'sequenceFlow':
            wp = [(r1(x - pb[0]), r1(y - pb[1])) for x, y in edges.get(el.get('id'), [])]
            flows.append({'from': el.get('sourceRef'), 'to': el.get('targetRef'), 'label': names.get(el.get('id'), ''), 'wp': wp})
    by_id = {n['id']: n for n in nodes}
    for a in root.iter(NS + 'association'):
        s, t = a.get('sourceRef'), a.get('targetRef')
        if s in stores and t in by_id:
            by_id[t]['_in'].append(s)
        elif t in stores and s in by_id:
            by_id[s]['_out'].append(t)
    for n in nodes:
        ri, ro = n.pop('_in'), n.pop('_out')
        n['sys'] = sorted({stores[r]['name'] for r in ri + ro if not stores[r]['doc'] and stores[r]['name']})
        n['docsIn'] = sorted({stores[r]['name'] for r in ri if stores[r]['doc'] and stores[r]['name']})
        n['docsOut'] = sorted({stores[r]['name'] for r in ro if stores[r]['doc'] and stores[r]['name']})
    nodes.sort(key=lambda n: (n['x'], n['y']))
    titled = [clean(p.get('name')) for p in root.iter(NS + 'participant') if re.match(r'^(КС_?\d|[ГБРД]\d)', clean(p.get('name')))]
    return {'pool': clean(part.get('name')), 'titled': titled[0] if titled else '', 'w': r1(pb[2]), 'h': r1(pb[3]), 'lanes': lanes, 'nodes': nodes,
            'flows': flows, 'adjacent': adjacent}


def meta(fn, pool):
    stem = unicodedata.normalize('NFC', fn[:-5])
    m = re.search(r'(?:^|_)(КС|[ГБРД])_?(\d+(?:[._]\d+)?)', stem)
    code = (m.group(1) + m.group(2).replace('_', '.')) if m else stem
    if stem.startswith('КМГИ_Г1_1'):
        code = 'Г1.1'
    title = pool.pop('titled') or pool['pool']
    title = re.sub(r'^.*?·\s*', '', title) if '·' in title else title
    title = re.sub(r'\s*·\s*TO-BE$|\s*—\s*TO[ -]BE$', '', title)
    title = re.sub(r'^(КС_?\d+|[ГБРД]\d+(\.\d+)?)\.?\s*', '', title).strip()
    if not title:
        title = re.sub(r'_(TO-BE|v\d)$', '', stem[m.end():] if m else stem).replace('_', ' ').strip(' .')
    return code, title


src, dst = sys.argv[1], sys.argv[2]
out = []
for f in sorted(glob.glob(os.path.join(src, '**', '*.bpmn'), recursive=True)):
    fn = os.path.basename(f)
    pool = extract(f)
    if not pool:
        print('SKIP', fn)
        continue
    code, title = meta(fn, pool)
    d = re.match(r'(КС|[ГБРД])', code).group(1)
    out.append({'code': code, 'dir': DIR[d], 'title': title, 'file': unicodedata.normalize('NFC', fn), **pool})


def sk(p):
    order = ['geo', 'dev', 'well', 'prod', 'cs']
    nums = [int(x) for x in re.findall(r'\d+', p['code'])]
    return (order.index(p['dir']), nums)


out.sort(key=sk)
os.makedirs(os.path.dirname(os.path.abspath(dst)), exist_ok=True)
with open(dst, 'w', encoding='utf-8', newline='\n') as fh:
    json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
print('processes', len(out), 'bytes', os.path.getsize(dst))
for p in out:
    t = [n for n in p['nodes'] if n['kind'] == 'task']
    roles = sorted({n['role'] or '-' for n in t})
    print(f"{p['code']:6} {p['title'][:60]:60} tasks={len(t):3} sys={sum(1 for n in t if n['sys']):3} roles={roles} lanes={[l['name'] for l in p['lanes']]}")
