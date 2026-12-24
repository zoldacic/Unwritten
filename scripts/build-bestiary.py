"""Builds src/rules/bestiary.json from the npm package @opencharacter/5e-srd-5.2 (CC-BY-4.0).

    npm pack @opencharacter/5e-srd-5.2 && tar xzf opencharacter-5e-srd-5.2-*.tgz
    python3 -I scripts/build-bestiary.py ./package src/rules/bestiary.json

Keeps monsters up to CR 5 (the game runs levels 1-5) that have an attack or a damaging save the
engine can play. Needs PyYAML.
"""
import glob, json, os, re, sys
import yaml

pack, out = sys.argv[1], sys.argv[2]
text = {}
for f in glob.glob(f'{pack}/i18n/**/*.yaml', recursive=True):
    text.update(yaml.safe_load(open(f)))
XP = {0: 10, .125: 25, .25: 50, .5: 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800}
NUM = {'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5}
strip = lambda v: str(v).replace(' ', '')
short = lambda v: v.split('.')[-1]

def multiattack(desc, names):
    """[[ids to choose from], ...], one entry per attack; None if the text isn't understood."""
    attacks = []
    first = desc.split('. ')[0]
    m = re.search(r'makes (\w+) attacks?, using (.+?) in any combination', first)
    if m and m[1] in NUM:
        ids = [i for n, i in names.items() if re.search(rf'\b{re.escape(n)}\b', m[2])]
        return [ids] * NUM[m[1]] if ids else None
    for m in re.finditer(r'\b(one|two|three|four|five) ((?:[A-Z][\w’\'-]*(?: (?:or )?)?)+)attacks?', first):
        ids = [i for n, i in names.items() if re.search(rf'\b{re.escape(n)}\b', m[2])]
        if ids: attacks += [ids] * NUM[m[1]]
    return attacks or None

res, skipped = [], []
for f in sorted(glob.glob(f'{pack}/content/monsters/*.yaml')):
    d = yaml.safe_load(open(f)); F = d['fields']; mid = short(d['id'])
    if F['cr'] > 5: continue
    attacks, powers, traits, multi, names = [], [], [], None, {}
    entries = []
    for e in F.get('entries', []):
        p = f'{pack}/content/monsters/{mid}/{short(e)}.yaml'
        if os.path.exists(p): entries.append((short(e), e, yaml.safe_load(open(p))['fields']))
    for eid, key, E in entries:
        name = text.get(key + '.name', eid.replace('-', ' ').title())
        if E.get('attack'):
            names[name] = eid
            a = {'id': eid, 'name': name, 'kind': E['attack'], 'hit': E['toHit'], 'dmg': strip(E.get('damage', 0)), 'type': E.get('damageType', '')}
            if E['attack'] != 'melee' or E.get('normalRange'): a['range'] = E.get('normalRange', 0)
            if E.get('damage2'): a['dmg2'], a['type2'] = strip(E['damage2']), E['damage2Type']
            c = [short(x) for x in E.get('conditions', [])]
            if c: a['cond'] = c
            if E.get('save'): a['save'], a['dc'] = E['save'], E['saveDc']
            if E.get('recharge'): a['recharge'] = E['recharge']
            attacks.append(a)
        elif E.get('save') and E['kind'] == 'action' and (E.get('damage') or E.get('conditions')) and not E.get('spell'):
            powers.append({k: v for k, v in {
                'id': eid, 'name': name, 'save': E['save'], 'dc': E['saveDc'], 'dmg': strip(E.get('damage', 0)), 'type': E.get('damageType', ''),
                'half': E.get('saveEffect') == 'half', 'cond': [short(x) for x in E.get('conditions', [])],
                'recharge': E.get('recharge'), 'perDay': E.get('perDay')}.items() if v})
        if eid in ('pack-tactics', 'undead-fortitude', 'parry', 'magic-resistance', 'nimble-escape'): traits.append(eid)
    for eid, key, E in entries:
        if eid == 'multiattack':
            multi = multiattack(text.get(key + '.description', ''), names)
            if not multi: skipped.append((mid, text.get(key + '.description', '')[:150]))
    if not attacks and not any(p.get('dmg', '0') != '0' for p in powers): continue
    mod = lambda a: (F[a] - 10) // 2
    prof = 2 if F['cr'] < 5 else 3
    saves = [mod(a) + (prof if f'save.{a}' in F.get('saves', []) else 0) for a in ('str', 'dex', 'con', 'int', 'wis', 'cha')]
    m = {'id': mid, 'name': text[d['id'] + '.name'], 'type': F['creatureType'], 'size': F['size'], 'cr': F['cr'], 'xp': XP[F['cr']],
         'ac': F['ac'], 'hp': F['hp'], 'init': F.get('initiative', mod('dex')), 'speed': max([v for v in (F.get('speed'), F.get('flySpeed')) if isinstance(v, int)] or [30]),
         'saves': saves, 'attacks': attacks}
    if powers: m['powers'] = powers
    if multi: m['multi'] = multi
    if traits: m['traits'] = traits
    for src, dst in (('damageResistances', 'resist'), ('damageImmunities', 'immune'), ('damageVulnerabilities', 'vuln'), ('conditionImmunities', 'condImmune')):
        if F.get(src): m[dst] = m.get(dst, []) + [short(x) for x in F[src]]
    res.append(m)
json.dump(res, open(out, 'w'), separators=(',', ':'), ensure_ascii=False)
print(len(res), 'monsters;', 'multiattack not understood:', skipped)
