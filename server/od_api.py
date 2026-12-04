#!/usr/bin/env python3
"""Obscure Detritus API: the shared data behind the toolkit (World Eater's world, Soul Moulder's souls).

Python standard library only. Run it behind an HTTPS proxy (Caddy) on the Contabo server.

Data layout (OD_DATA, default: the folder this file is in):
  world/world.json   the world, with an id per entry so simultaneous edits don't clash (the working copy)
  world/world.md     the same world as markdown, rewritten after every change
  souls/SLUG.md      one file per soul, in the Soul Moulder template; SLUG = Character ID, lowercase, [a-z0-9_-].
                     Its last section, "## 7. Inventory", lists what the soul holds (notes picked up on maps).
                     "## 6. Tools" lists only how the soul differs from the default tools (Added / Removed).
  stage_directions/tools.md   the Orchestrator's tool catalog: every tool agents can have, which ones every soul
                     gets by default, and what each does (written for the model). Edited by hand for now.
  stage_directions/           the Orchestrator (edited in the Orchestrator page):
    orchestrator.md        the Orchestrator as a character: name, lore, tone, behaviour
    rules.md           rules every agent follows: output format and a list of rules
    tools.md           every tool agents can have, which ones every soul gets by default, and what each does
    play_structure.md  how an event is paced: the tick length, then beats in order, each with an id, a duration in
                       ticks, what happens, when it ends early, and the actions the Orchestrator runs at given ticks
  maps/SLUG/         one folder per map:
    map.json           the drawing: {name, width, height, legend, tiles}
    walls/X_Y.md       the graffiti on wall X,Y (just the text)
    notes/X_Y.md       the note on cell X,Y (just the text)

World (World Eater):
  GET  /world            -> {"rev", "title", "intro", "facts": [{"id", "text"}]}
  GET  /world?since=REV  -> 204 if nothing changed since REV, else the world as above
  GET  /world.md         -> the world as markdown (what agents read)
  POST /world/ops        -> apply one edit, returns the new world.
                            With no OD_KEY anyone may make any edit. Without the key every edit is
                            rate-limited per visitor and each text is capped at 1000 characters.
                            With OD_KEY set, only "add" stays open (if OD_PUBLIC_ADD), the rest need the key.
       {"op": "add",     "text": "..."}
       {"op": "edit",    "id": "...", "text": "..."}
       {"op": "remove",  "id": "..."}
       {"op": "move",    "id": "...", "to": 0}
       {"op": "meta",    "title": "...", "intro": "..."}     (key holders only; either key optional)
       {"op": "replace", "facts": ["...", ...]}              (title/intro only honoured for key holders)

Souls (Soul Moulder): one shared library of character souls, open to everyone like the world.
  GET  /souls            -> {"souls": [{"slug", "id", "lore", "mask", "rev", "updated"}]}
  GET  /souls/SLUG       -> {"slug", "rev", "updated", "data"}   (data = the Soul Moulder form fields)
  GET  /souls/SLUG.md    -> the soul's .md file
  GET  /souls?session=ID -> each soul also gets "open": how many OTHER pages have it open right now
  POST /souls/presence   -> {"session": ID, "slug": SLUG or null}: "this page has SLUG open" (heartbeat,
                            every ~15 s). Anonymous random ids, memory only, forgotten after 40 s of silence.
  POST /souls/ops        -> {"op": "save", "data": {...}, "base_rev": REV or null, "force": false}
                            {"op": "delete", "slug": "...", "base_rev": REV or null}
                            409 {"error", "conflict": true, "current"} when someone else saved it meanwhile.
                            REV is a fingerprint of the file's contents without the inventory; null means
                            "this is a new soul"; force overwrites.
                            A save may also send "inventory" (what the form shows) and "inventory_base" (what
                            it showed when opened): only the form's own additions and removals are applied, so
                            notes picked up meanwhile are kept.

Maps (MapGen): a shared library of maps whose walls can be written on. The writing persists between runs.
  GET  /maps             -> {"maps": [{"slug", "name", "width", "height", "written", "rev", "updated"}]}
  GET  /maps/SLUG        -> {"slug", "rev", "updated", "map": {...}}
  GET  /maps/SLUG.json   -> the whole map in one piece (tiles + objects + inscriptions), for other tools
  GET  /maps/SLUG/walls/X_Y.md, /maps/SLUG/notes/X_Y.md -> one wall's graffiti or one note, as text
  POST /maps/ops         -> {"op": "save", "data": {"name", "width", "height", "tiles": [...]}, "base_rev", "force"}
                              saves the drawing; the walls' writing is never changed by a save
                            {"op": "write", "slug", "x", "y", "text"}   write on a wall (40 characters, one line;
                              "" wipes it). Only wall tiles ("#") can be written on.
                            {"op": "pick", "slug", "x", "y", "soul"}   SOUL picks the note at X,Y up: it leaves
                              the map for good and goes into the soul's inventory
                            {"op": "drop", "slug", "x", "y", "soul", "item"}   SOUL puts down inventory item ITEM
                              (its index) as a note at X,Y (a floor, wall or corridor with nothing on it)
                            {"op": "play", "slug", "x", "y", "soul", "score"}   SOUL plays SCORE on the piano at X,Y
                              (needs the play_piano tool; up to 1 minute; nothing is kept once it ends).
                              SCORE: "tempo 100: C4 q, E4 q, G4 h | C4+E4+G4 w"  notes A-G with # or b and an
                              octave 0-8, r = rest, + = chord; lengths w h q e s, "." = dotted. Tempo 40-240.
                            {"op": "delete", "slug", "base_rev"}
                            REV is a fingerprint of the drawing only, so wall writes and picks never block a save.

Stage directions (the Orchestrator):
  GET  /stage_directions/tools      -> {"tools": [{"name", "default", "text"}]}
  GET  /stage_directions/tools.md   -> the catalog as markdown
  GET  /stage_directions/rules.md   -> the rules every agent follows (e.g. how to format its output)
  GET  /stage_directions/orchestrator.md, /stage_directions/play_structure.md -> the Orchestrator as a character; the pacing
  GET  /stage_directions            -> {"rev", "data": {"orchestrator", "rules", "tools", "structure"}} (the Orchestrator page)
  POST /stage_directions/ops        -> {"op": "save", "data": {...}, "base_rev", "force"}: writes all four files;
                                       409 {"conflict": true} when someone else saved since BASE_REV
  GET  /status                      -> {"now", "activities": [{"id", "soul", "doing", "map", "x", "y", "since", "until"}]}
                                       what souls are doing right now (memory only; e.g. playing the piano)
  GET  /status/ID.mid               -> the MIDI of a piece being played (only while it plays)

  GET  /health           -> {"ok", "rev", "locked", "public_add"}
  GET  /auth             -> 200 if header X-World-Key is right (or no key is set), else 401

Environment:
  OD_DATA          data folder (see above)
  OD_KEY           passphrase for editing the world (unset = anyone can edit)
  OD_PUBLIC_ADD    1 (default) = anyone may add world entries; 0 = adding needs the key too
  OD_ADD_LIMIT     world adds allowed per visitor without the key: "per_minute,per_day" (default 6,60)
  OD_EDIT_LIMIT    other world edits allowed per visitor without the key (default 90,1500)
  OD_SOUL_LIMIT    soul saves/deletes allowed per visitor (default 20,300)
  OD_MAP_LIMIT     map saves/deletes allowed per visitor (default 20,300)
  OD_WALL_LIMIT    wall writes allowed per visitor (default 60,2000)
  OD_ORIGINS       comma-separated origins allowed by CORS
  OD_HOST/OD_PORT  listen address (default 127.0.0.1:8787)

Safety: nothing a visitor sends is ever executed, evaluated or passed to a shell. File names come only
from the slug pattern above, so a visitor can't reach any other path. Text is stored as plain text and
returned as JSON or markdown.
"""
import hashlib, hmac, json, os, re, secrets, shutil, tempfile, threading, time
from collections import defaultdict, deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs

ENV = lambda name, default: os.environ.get('OD_' + name, default)
KEY = ENV('KEY', '')
ROOT = ENV('DATA', os.path.dirname(os.path.abspath(__file__)))
WORLD_DIR, SOULS_DIR, MAPS_DIR = os.path.join(ROOT, 'world'), os.path.join(ROOT, 'souls'), os.path.join(ROOT, 'maps')
STAGE_DIR = os.path.join(ROOT, 'stage_directions')
TOOLS_MD = os.path.join(STAGE_DIR, 'tools.md')
RULES_MD = os.path.join(STAGE_DIR, 'rules.md')
ORCHESTRATOR_MD = os.path.join(STAGE_DIR, 'orchestrator.md')
STRUCTURE_MD = os.path.join(STAGE_DIR, 'play_structure.md')   # was structure.md
DATA = os.path.join(WORLD_DIR, 'world.json')
WORLD_MD = os.path.join(WORLD_DIR, 'world.md')
ORIGINS = {o.strip() for o in ENV(
    'ORIGINS', 'https://toolkit.obscuredetritus.online,http://localhost:8000,http://127.0.0.1:8000').split(',') if o.strip()}
HOST, PORT = ENV('HOST', '127.0.0.1'), int(ENV('PORT', '8787'))
PUBLIC_ADD = ENV('PUBLIC_ADD', '1') != '0'
LIMITS = {'add': tuple(int(x) for x in ENV('ADD_LIMIT', '6,60').split(',')),
          'edit': tuple(int(x) for x in ENV('EDIT_LIMIT', '90,1500').split(',')),
          'soul': tuple(int(x) for x in ENV('SOUL_LIMIT', '20,300').split(',')),
          'map': tuple(int(x) for x in ENV('MAP_LIMIT', '20,300').split(',')),
          'wall': tuple(int(x) for x in ENV('WALL_LIMIT', '60,2000').split(',')),
          'presence': (30, 20000)}
PRESENCE_TTL, MAX_SESSIONS = 40, 5000
MAX_SOULS, MAX_MAPS = 500, 200
MAX_PUBLIC_TEXT = 1000
MAX_SOUL_TEXT = 10000   # each field or list item of a soul (Soul Moulder)

MAX_BODY, MAX_TEXT, MAX_FACTS = 256 * 1024, 4000, 2000
DEFAULT_INTRO = 'Facts every character knows about the world. A sort of collective knowledge. This is available to everyone equally when they spawn.'
lock = threading.Lock()
recent = defaultdict(deque)   # (visitor, kind) -> times of their edits in the last day
rate_lock = threading.Lock()


def allow(who, kind):
    per_min, per_day = LIMITS[kind]
    now = time.time()
    with rate_lock:
        q = recent[(who, kind)]
        while q and q[0] < now - 86400:
            q.popleft()
        if len(q) >= per_day or sum(1 for t in q if t > now - 60) >= per_min:
            return False
        q.append(now)
        if len(recent) > 20000:   # forget idle visitors so memory stays small
            for k in [k for k, v in recent.items() if not v or v[-1] < now - 86400]:
                del recent[k]
    return True


def check_public_sizes(op):
    texts = [op.get('text'), op.get('intro')] + (op['facts'] if isinstance(op.get('facts'), list) else [])
    if any(isinstance(t, str) and len(t) > MAX_PUBLIC_TEXT for t in texts):
        raise Bad(f'each text is limited to {MAX_PUBLIC_TEXT} characters')


def load():
    try:
        with open(DATA, encoding='utf-8') as f:
            w = json.load(f)
        if isinstance(w.get('facts'), list):
            return w
    except (OSError, ValueError):
        pass
    return {'rev': 0, 'title': 'WORLD', 'intro': DEFAULT_INTRO, 'facts': []}


def write_file(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(path), suffix='.tmp')
    with os.fdopen(fd, 'w', encoding='utf-8') as f:
        f.write(text)
    os.replace(tmp, path)   # atomic: a crash never leaves a half-written file


def save(w):
    write_file(DATA, json.dumps(w, ensure_ascii=False, indent=1))
    write_file(WORLD_MD, to_markdown(w))   # readable copy next to the working copy


WORLD = load()


def to_markdown(w):
    lines = [f"# {w['title'].strip() or 'WORLD'}", '']
    if w['intro'].strip():
        lines += [w['intro'].strip(), '']
    for i, f in enumerate(w['facts']):
        lead = f'{i + 1}. '
        lines.append(lead + f['text'].strip().replace('\r', '').replace('\n', '\n' + ' ' * len(lead)))
    return '\n'.join(lines).rstrip('\n') + '\n'


class Bad(Exception):
    pass


def text_of(v, limit=MAX_TEXT):
    if not isinstance(v, str):
        raise Bad('text must be a string')
    v = v.replace('\r', '')
    if len(v) > limit:
        raise Bad(f'text longer than {limit} characters')
    return v


def find(w, fid):
    for i, f in enumerate(w['facts']):
        if f['id'] == fid:
            return i
    raise Bad('no such fact')   # already removed by someone else


def apply(w, op):
    kind = op.get('op')
    facts = w['facts']
    if kind == 'add':
        t = text_of(op.get('text')).strip()
        if not t:
            raise Bad('empty fact')
        if len(facts) >= MAX_FACTS:
            raise Bad('too many facts')
        fid = op.get('id')   # the page picks the id so it can keep editing the fact before the reply arrives
        if not (isinstance(fid, str) and re.fullmatch(r'[0-9a-z]{4,24}', fid)) or any(f['id'] == fid for f in facts):
            fid = secrets.token_hex(6)
        facts.append({'id': fid, 'text': t})
    elif kind == 'edit':
        facts[find(w, op.get('id'))]['text'] = text_of(op.get('text'))
    elif kind == 'remove':
        facts.pop(find(w, op.get('id')))
    elif kind == 'move':
        f = facts.pop(find(w, op.get('id')))
        to = op.get('to')
        if not isinstance(to, int):
            raise Bad('to must be a number')
        facts.insert(max(0, min(to, len(facts))), f)
    elif kind == 'meta':
        if 'title' in op:
            w['title'] = text_of(op['title'], 200)
        if 'intro' in op:
            w['intro'] = text_of(op['intro'], MAX_TEXT)
    elif kind == 'replace':
        new = op.get('facts')
        if not isinstance(new, list) or len(new) > MAX_FACTS:
            raise Bad('facts must be a list')
        if 'title' in op:
            w['title'] = text_of(op['title'], 200)
        if 'intro' in op:
            w['intro'] = text_of(op['intro'], MAX_TEXT)
        w['facts'] = [{'id': secrets.token_hex(6), 'text': t} for t in (text_of(x).strip() for x in new) if t]
    else:
        raise Bad('unknown op')
    w['rev'] += 1


# ---------------------------------------------------------------- souls (Soul Moulder's shared library)
# Only these fields are kept; anything else a visitor sends is dropped. Every value is plain text.
SOUL_TEXT = ['id', 'lore', 'goals', 'tone']   # output format: the Orchestrator's rules.md; origin: the Orchestrator too
# modifiers: what makes the status the character plays go high or low ({to: high|low, when})
SOUL_LISTS = {'modifiers': ['to', 'when'], 'relations': ['target', 'attitude'], 'behaviour': ['rule'],
              'secrets': ['secret', 'reveal'], 'memories': ['text'], 'include': ['word'], 'exclude': ['word']}
TOOL_NAME_RE = re.compile(r'[a-z][a-z0-9_]{0,31}')
MAX_SOUL_TOOLS = 40
MAX_SOUL_ITEMS = 40
# The inventory: what a soul holds, e.g. notes picked up on maps. It changes during runs, so like graffiti on a map
# it belongs to the server: Soul Moulder saves keep it as it is, and it doesn't count towards the soul's REV.
INVENTORY_HEAD = '## 7. Inventory'
INVENTORY_SPLIT = re.compile(r'\n## \d+\. Inventory')   # older files call it "## 8. Inventory"
INVENTORY_RE = re.compile(r'^Note(?: \(([a-z0-9_-]{1,60}) (\d{1,2}),(\d{1,2})\))?$')   # "Note" or "Note (map x,y)"
MAX_INVENTORY = 200
# A soul's mask is a picture from Are.na. Only links to Are.na's image host are kept, so a soul can't point
# visitors' browsers at any other site.
MASK_RE = re.compile(r'https://images\.are\.na/[A-Za-z0-9+/=_-]{1,1500}(\?[A-Za-z0-9=&_-]{0,100})?')


def clean_mask(v):
    v = (v or '').strip() if isinstance(v, str) else ''
    if v and not MASK_RE.fullmatch(v):
        raise Bad('the mask must be an Are.na image')
    return v


SLUG_RE = re.compile(r'[a-z0-9_-]{1,60}')
_soul_cache = {}   # slug -> (mtime_ns, size, entry): parsing is skipped while a file is unchanged


def soul_path(slug):
    if not SLUG_RE.fullmatch(slug or ''):
        raise Bad('invalid soul name')
    return os.path.join(SOULS_DIR, slug + '.md')   # slug can only be [a-z0-9_-], so this stays inside souls/


def soul_slugs():
    try:
        names = os.listdir(SOULS_DIR)
    except OSError:
        return []
    return sorted(n[:-3] for n in names if n.endswith('.md') and SLUG_RE.fullmatch(n[:-3]))


def fingerprint(text):
    return hashlib.sha256(text.encode('utf-8')).hexdigest()[:16]


def inventory_label(it):
    return f"Note ({it['map']} {it['x']},{it['y']})" if it.get('map') else 'Note'


def clean_inventory(items):
    """Inventory items sent by Soul Moulder: notes with text, optionally where they came from."""
    if not isinstance(items, list) or len(items) > MAX_INVENTORY:
        raise Bad(f'the inventory holds at most {MAX_INVENTORY} items')
    out = []
    for it in items:
        if not isinstance(it, dict) or it.get('kind', 'note') != 'note':
            raise Bad('inventory items must be notes')
        text = plain_line(it.get('text'), MAX_NOTE)
        if not text:
            continue   # an empty note is dropped
        o = {'kind': 'note', 'text': text}
        if isinstance(it.get('map'), str) and SLUG_RE.fullmatch(it['map']) and type(it.get('x')) is int and type(it.get('y')) is int \
                and 0 <= it['x'] < 100 and 0 <= it['y'] < 100:
            o.update(map=it['map'], x=it['x'], y=it['y'])
        out.append(o)
    return out


def merge_inventory(current, base, mine):
    """Apply the form's changes (base -> mine) to what the server has now, keeping notes picked up meanwhile."""
    key = lambda it: json.dumps(it, sort_keys=True)
    mine_k, base_k = {key(i) for i in mine}, {key(i) for i in base}
    kept = [i for i in current if not (key(i) in base_k and key(i) not in mine_k)]   # removed in the form
    have = {key(i) for i in kept}
    added = [i for i in mine if key(i) not in base_k and key(i) not in have]          # added in the form
    return (kept + added)[:MAX_INVENTORY]


def set_inventory(slug, md, inventory):
    """Rewrite only a soul file's inventory section; everything above it stays exactly as it is."""
    head = INVENTORY_SPLIT.split(md, 1)[0].rstrip('\n')
    lines = [f'*   **{inventory_label(it)}:** {it["text"]}' for it in inventory]
    new = head + '\n\n' + INVENTORY_HEAD + '\n' + ''.join(l + '\n' for l in lines)
    write_file(soul_path(slug), new)
    _soul_cache.pop(slug, None)


def soul_rev(md):
    """A soul's REV leaves the inventory out, so picking something up never blocks a Soul Moulder save."""
    return fingerprint(INVENTORY_SPLIT.split(md, 1)[0])


def read_soul(slug):
    """The soul stored in souls/SLUG.md as {rev, updated, data, md}, or None."""
    path = soul_path(slug)
    try:
        st = os.stat(path)
    except OSError:
        _soul_cache.pop(slug, None)
        return None
    hit = _soul_cache.get(slug)
    if hit and hit[0] == st.st_mtime_ns and hit[1] == st.st_size:
        return hit[2]
    with open(path, encoding='utf-8') as f:
        md = f.read()
    data = parse_soul_markdown(md)
    if not data['id'].strip():
        data['id'] = slug   # a hand-made file without a Character ID still gets a name
    entry = {'rev': soul_rev(md), 'updated': int(st.st_mtime), 'data': data, 'md': md}
    _soul_cache[slug] = (st.st_mtime_ns, st.st_size, entry)
    return entry


def parse_soul_markdown(text):
    """Same rules as Soul Moulder's fromMarkdown(): reads the soul template back into form fields."""
    out = {k: '' for k in SOUL_TEXT}
    out['mask'] = ''
    out['status_is'] = out['status_plays'] = 'low'   # status: what the character is, and what it plays
    out.update({k: [] for k in SOUL_LISTS})
    out['inventory'] = []
    out['tools_added'], out['tools_removed'] = [], []
    tool_names = lambda v: [n for n in (x.strip() for x in v.split(',')) if TOOL_NAME_RE.fullmatch(n)][:MAX_SOUL_TOOLS]
    fields, cur, last_sub = [], None, False
    for raw in text.replace('\r', '').split('\n'):
        m = re.match(r'^\*\s+\*\*(.+?):\*\*\s?(.*)$', raw)
        if m:
            cur = {'label': m.group(1), 'value': m.group(2), 'subs': []}; fields.append(cur); last_sub = False
        elif cur and (m := re.match(r'^ {4}\*\s+(.*)$', raw)):
            cur['subs'].append(m.group(1)); last_sub = True
        elif cur and raw.startswith('    '):   # continuation of a value or sub-item (may itself start with spaces or be blank)
            if last_sub:
                cur['subs'][-1] += '\n' + raw[4:]
            else:
                cur['value'] += '\n' + raw[4:]
        elif raw.startswith('#'):
            cur = None
    for fd in fields:
        label, v, subs = fd['label'], fd['value'].strip(), fd['subs']
        if label in ('Character ID', 'Entity ID'): out['id'] = v   # Entity ID: older files
        elif label == 'Mask': out['mask'] = v if MASK_RE.fullmatch(v) else ''   # a hand-edited bad link is ignored
        elif label in ('Lore', 'Base Lore'): out['lore'] = v
        elif label == 'System Role' and v and not out['lore']: out['lore'] = v   # older files: the role becomes the lore
        elif label in ('Goals', 'Primary Objective Vector'): out['goals'] = v   # Primary Objective Vector: older files
        elif label == 'Status (is)': out['status_is'] = 'high' if v.lower() == 'high' else 'low'
        elif label == 'Status (plays)': out['status_plays'] = 'high' if v.lower() == 'high' else 'low'
        elif label.startswith('Base Status Level'):   # older files: 1-5 = low, 6-10 = high, for both
            m = re.match(r'\s*([+-]?\d+)', v)
            out['status_is'] = out['status_plays'] = 'high' if m and int(m.group(1)) >= 6 else 'low'
        elif label == 'Status Modifiers':   # "plays high when X"; older files: "+2 when X" (+ = high, - = low)
            for x in subs:
                if m := re.match(r'^(?:plays\s+)?(high|low)\s+(?:when\s+)?(.*)$', x, re.S | re.I):
                    out['modifiers'].append({'to': m.group(1).lower(), 'when': m.group(2)})
                elif m := re.match(r'^([+\-\u2212]?)\d+\s+(?:when\s+)?(.*)$', x, re.S):
                    out['modifiers'].append({'to': 'low' if m.group(1) in '-\u2212' and m.group(1) else 'high', 'when': m.group(2)})
                else:
                    out['modifiers'].append({'to': 'high', 'when': x})
        elif label == 'Relational Dynamics':
            out['relations'] = [{'target': m.group(1), 'attitude': m.group(2)} if (m := re.match(r'^\*Target (.+?):\*\s*(.*)$', x, re.S))
                                else {'target': x, 'attitude': ''} for x in subs]
        elif label == 'Origin/Prior State' and v: out['memories'].insert(0, {'text': 'Origin: ' + v})   # older files
        elif label == 'Worldview/Bias' and v: out['behaviour'].append({'rule': v})   # older files: becomes behaviour
        elif label == 'Behaviour': out['behaviour'] += [{'rule': x} for x in subs]
        elif label == 'Hidden State (Secrets)':
            out['secrets'] = [dict(zip(('secret', 'reveal'), (re.split(r'\s+\u2014\s+\*reveal when:\*\s*', x, maxsplit=1) + [''])[:2])) for x in subs]
        elif label == 'Syntax/Tone': out['tone'] = v
        elif label == 'Always Use': out['include'] += [{'word': x} for x in subs]
        elif label == 'Never Use': out['exclude'] += [{'word': x} for x in subs]
        elif label == 'Lexical Constraints':   # older files: "*Always use:* a, b" on one line
            for x in subs:
                if (m := re.match(r'^\*Always use:\*\s*(.*)$', x)): out['include'] += [{'word': w} for w in word_list(m.group(1))]
                if (m := re.match(r'^\*Never use:\*\s*(.*)$', x)): out['exclude'] += [{'word': w} for w in word_list(m.group(1))]
        elif label == 'Memories': out['memories'] += [{'text': x} for x in subs]
        elif (m := re.match(r'^Memory_\d+ \((.*)\)$', label)):   # older files: one field per memory, with a kind
            out['memories'].append({'text': v if m.group(1).strip() in ('', 'Note') else f'{m.group(1).strip()}: {v}'})
        elif label == 'Negative Constraints': out['behaviour'] += [{'rule': x} for x in subs]   # older files: becomes behaviour
        elif label == 'Added': out['tools_added'] = tool_names(v)
        elif label == 'Removed': out['tools_removed'] = tool_names(v)
        elif (m := INVENTORY_RE.match(label)) and len(out['inventory']) < MAX_INVENTORY:
            it = {'kind': 'note', 'text': plain_line(v, MAX_NOTE)}
            if m.group(1):   # where it was picked up
                it.update(map=m.group(1), x=int(m.group(2)), y=int(m.group(3)))
            out['inventory'].append(it)
    return out


def word_list(v):
    """'a, b' or '"a, b", "c"' -> ['a', 'b'] / ['a, b', 'c']: quoted phrases stay whole."""
    quoted = re.findall(r'"([^"]+)"', v)
    return [q.strip() for q in quoted if q.strip()] if quoted else [w.strip() for w in v.split(',') if w.strip()]


def slug_of(name):
    return re.sub(r'[^a-z0-9_-]+', '_', name.strip().lower()).strip('_')[:60]


def clean_soul(d):
    if not isinstance(d, dict):
        raise Bad('data must be an object')
    out = {}
    for k in SOUL_TEXT:
        out[k] = text_of(d.get(k, '') if d.get(k) is not None else '', 120 if k == 'id' else MAX_SOUL_TEXT)
    out['mask'] = clean_mask(d.get('mask'))
    for k in ('status_is', 'status_plays'):
        out[k] = 'high' if d.get(k) == 'high' else 'low'
    for k, cols in SOUL_LISTS.items():
        items = d.get(k) or []
        if not isinstance(items, list) or len(items) > MAX_SOUL_ITEMS:
            raise Bad(f'{k} must be a list of at most {MAX_SOUL_ITEMS}')
        rows = []
        for it in items:
            if not isinstance(it, dict):
                raise Bad(f'{k} items must be objects')
            rows.append({c: text_of(it.get(c, '') if it.get(c) is not None else '', MAX_SOUL_TEXT) for c in cols})
            if k == 'modifiers':
                rows[-1]['to'] = 'low' if rows[-1]['to'] == 'low' else 'high'
        out[k] = rows
    for k in ('tools_added', 'tools_removed'):   # how this soul's tools differ from the defaults
        names = d.get(k) or []
        if not isinstance(names, list) or len(names) > MAX_SOUL_TOOLS:
            raise Bad(f'{k} must be a list of at most {MAX_SOUL_TOOLS} tool names')
        out[k] = list(dict.fromkeys(n for n in names if isinstance(n, str) and TOOL_NAME_RE.fullmatch(n)))
    if not slug_of(out['id']):
        raise Bad('the soul needs a Character ID')
    return out


def soul_markdown(d, inventory=()):
    """Same layout as Soul Moulder's toMarkdown(). The inventory comes from the server, never from the form."""
    ml = lambda v: str(v if v is not None else '').strip().replace('\r', '').replace('\n', '\n    ')
    lst = lambda v: [x.strip() for x in str(v or '').split(',') if x.strip()]
    rows = lambda k: [r for r in d.get(k, []) if any(str(x).strip() for x in r.values())]
    L = []
    f = lambda label, v: L.append(f'*   **{label}:**' + (' ' + ml(v) if str(v if v is not None else '').strip() else ''))
    sub = lambda x: L.append('    *   ' + ml(x))
    L += [f"# SOUL TEMPLATE: {d['id'].strip() or '[Character_Name]'}", '', '## 1. Core Identity']
    f('Character ID', d['id']); f('Lore', d['lore'])
    L += ['', '## 2. Mask']
    f('Mask', d.get('mask', ''))
    L += ['', '## 3. Status Transactions']
    f('Status (is)', d['status_is']); f('Status (plays)', d['status_plays'])
    f('Status Modifiers', '')   # what makes the played status go high or low
    for r in rows('modifiers'):
        if r['when'].strip():
            sub(f"plays {r['to']} when {r['when'].strip()}")
    f('Relational Dynamics', '')
    for r in rows('relations'):
        sub(f"*Target {r['target'].strip()}:* {r['attitude'].strip()}")
    L += ['', '## 4. Psychological Profile']
    f('Goals', d['goals'])
    f('Behaviour', '')
    for r in rows('behaviour'):
        sub(r['rule'].strip())
    f('Hidden State (Secrets)', '')
    for r in rows('secrets'):
        sub(r['secret'].strip() + (f" — *reveal when:* {r['reveal'].strip()}" if r['reveal'].strip() else ''))
    f('Memories', '')
    for r in rows('memories'):
        sub(r['text'].strip())
    L += ['', '## 5. Language']
    f('Syntax/Tone', d['tone'])
    f('Always Use', '')
    for r in rows('include'):
        sub(r['word'].strip())
    f('Never Use', '')
    for r in rows('exclude'):
        sub(r['word'].strip())
    L += ['', '## 6. Tools']   # only how this soul differs from the default tools in stage_directions/tools.md
    f('Added', ', '.join(d.get('tools_added') or []))
    f('Removed', ', '.join(d.get('tools_removed') or []))
    L += ['', INVENTORY_HEAD]   # what the soul holds; changes during runs
    for it in inventory:
        f(inventory_label(it), it['text'])
    return '\n'.join(L) + '\n'


# ---------------------------------------------------------------- presence: who has which soul open (memory only)
presence = {}   # session id -> (slug, last heartbeat time)
SESSION_RE = re.compile(r'[a-z0-9]{8,32}')


def set_presence(session, slug):
    now = time.time()
    for k in [k for k, (_, t) in presence.items() if t < now - PRESENCE_TTL]:
        del presence[k]
    if slug is None:
        presence.pop(session, None)
    elif session in presence or len(presence) < MAX_SESSIONS:
        presence[session] = (slug, now)


def open_counts(exclude=None):
    now, counts = time.time(), {}
    for k, (slug, t) in presence.items():
        if k != exclude and t >= now - PRESENCE_TTL:
            counts[slug] = counts.get(slug, 0) + 1
    return counts


def soul_summary(slug, e):
    return {'slug': slug, 'id': e['data']['id'], 'lore': e['data']['lore'][:120], 'mask': e['data'].get('mask', ''), 'rev': e['rev'], 'updated': e['updated']}


def apply_soul(op):
    """Saves or deletes one soul file. Returns (status, body). Raises Bad for invalid input. Call with lock held."""
    kind = op.get('op')
    base = op.get('base_rev')
    if base is not None and not isinstance(base, str):
        raise Bad('base_rev must be a string or null')
    if kind == 'save':
        data = clean_soul(op.get('data'))
        slug = slug_of(data['id'])
        cur = read_soul(slug)
        if cur and not op.get('force') and base != cur['rev']:
            return 409, {'error': 'someone else saved this soul since you opened it' if base is not None else 'a soul with this Character ID already exists',
                         'conflict': True, 'current': {**soul_summary(slug, cur), 'data': cur['data']}}
        if not cur and len(soul_slugs()) >= MAX_SOULS:
            raise Bad('the soul library is full')
        inventory = cur['data']['inventory'] if cur else []
        if 'inventory' in op:   # the form's additions and removals, applied to what the soul holds now
            mine = clean_inventory(op.get('inventory'))
            base = clean_inventory(op.get('inventory_base') or []) if cur else []
            inventory = merge_inventory(inventory, base, mine)
        md = soul_markdown(data, inventory)
        write_file(soul_path(slug), md)
        return 200, {'slug': slug, 'rev': soul_rev(md), 'updated': int(time.time()), 'inventory': inventory}
    if kind == 'delete':
        slug = op.get('slug')
        cur = read_soul(slug) if isinstance(slug, str) and SLUG_RE.fullmatch(slug) else None
        if not cur:
            raise Bad('no such soul')   # already deleted by someone else
        if not op.get('force') and base is not None and base != cur['rev']:
            return 409, {'error': 'someone else changed this soul since you opened it', 'conflict': True,
                         'current': {**soul_summary(slug, cur), 'data': cur['data']}}
        os.remove(soul_path(slug))
        _soul_cache.pop(slug, None)
        return 200, {'deleted': slug}
    raise Bad('unknown op')

# ---------------------------------------------------------------- stage directions: the Orchestrator's tool catalog
# stage_directions/tools.md lists every tool an agent can have. "(default)" tools are given to every soul; a soul's
# file adds or removes tools by name. The runner gives each agent exactly its resulting list.
DEFAULT_TOOLS_MD = """# Tools

Every tool an agent can have. Tools marked (default) are given to every soul; a soul can add or remove tools
in Soul Moulder. Each line is what the agent is told the tool does.

*   **move** (default): Move one cell north, south, east or west.
*   **read** (default): Read a note, or the graffiti on a wall, next to you.
*   **write** (default): Write up to 40 characters on a wall next to you.
*   **pick_up** (default): Pick up a note on or next to you. It goes into your inventory and stays with you.
*   **drop** (default): Put a note from your inventory down next to you.
*   **play_piano**: Play up to one minute of music on a piano next to you. Write it as a score, e.g. "tempo 90: C4 q, E4 q, G4 h | C4+E4+G4 w": notes A-G with # or b and an octave, r for a rest, + for a chord; lengths w h q e s, a dot makes it one and a half times longer.
"""
DEFAULT_RULES_MD = """# Rules

Stage directions every agent follows, whoever they are.

## Output format
Internal reasoning must be enclosed in <thought> tags. Speech must be plain text.
"""
DEFAULT_ORCHESTRATOR_MD = """# Orchestrator

The Orchestrator as a character: how it speaks to the cast and runs the event.

*   **Name:** The Orchestrator
*   **Lore:**
*   **Syntax/Tone:**
*   **Behaviour:**
"""
PLAY_STRUCTURE_INTRO = ('How an event is paced: beats in order. Each lasts a number of ticks, can end early when its condition is met, '
                        'and runs actions at given ticks.')
DEFAULT_STRUCTURE_MD = f"""# Play Structure

{PLAY_STRUCTURE_INTRO}

*   **Tick Length:** 1 s
"""
# What the Orchestrator can do at a tick: each action type and its fields (text / audio file / choice / number).
ARENA_AUDIO_RE = re.compile(r'https://(attachments\.are\.na/[A-Za-z0-9._~%/=+-]{1,400}(\?[A-Za-z0-9._~%&=+-]{0,200})?|(www\.)?are\.na/block/\d{1,12})')
ACTIONS = {
    'play_music':   {'file': 'file', 'loop': ('yes', 'no'), 'volume': (0, 100)},
    'sound_effect': {'file': 'file', 'volume': (0, 100)},
    'speak':        {'text': 'text', 'voice': 'line', 'rate': (0.5, 2), 'pitch': (0, 2)},
    'show_text':    {'text': 'text', 'seconds': (1, 600)},
    'message_cast': {'text': 'text', 'to': 'line'},
}
ACTION_RE = re.compile(r'^\*At tick (\d{1,6}):\*\s*([a-z_]+)\s*(.*)$', re.S)
ATTR_RE = re.compile(r'([a-z]+)=("(?:[^"\\]|\\.)*")')
MAX_TICKS = 100000
TOOL_LINE_RE = re.compile(r'^\*\s+\*\*([a-z][a-z0-9_]{0,31})\*\*( \(default\))?:\s*(.*)$')
_tools_cache = [None, None]


def read_tools():
    """[{name, default, text}] from stage_directions/tools.md (re-read when the file changes)."""
    try:
        st = os.stat(TOOLS_MD)
    except OSError:
        return parse_tools(DEFAULT_TOOLS_MD)
    if _tools_cache[0] != st.st_mtime_ns:
        try:
            with open(TOOLS_MD, encoding='utf-8') as f:
                _tools_cache[:] = [st.st_mtime_ns, parse_tools(f.read())]
        except OSError:
            return parse_tools(DEFAULT_TOOLS_MD)
    return _tools_cache[1]


def parse_tools(text):
    out, seen = [], set()
    for line in text.replace('\r', '').split('\n'):
        if (m := TOOL_LINE_RE.match(line)) and m.group(1) not in seen:
            seen.add(m.group(1))
            out.append({'name': m.group(1), 'default': bool(m.group(2)), 'text': m.group(3).strip()})
    return out


def md_fields(text):
    """[{label, value, subs}] from '*   **Label:** value' lines and their '    *   sub' items (same rules as souls)."""
    fields, cur, last_sub = [], None, False
    for raw in text.replace('\r', '').split('\n'):
        if m := re.match(r'^\*\s+\*\*(.+?):\*\*\s?(.*)$', raw):
            cur = {'label': m.group(1), 'value': m.group(2), 'subs': []}; fields.append(cur); last_sub = False
        elif cur and (m := re.match(r'^ {4}\*\s+(.*)$', raw)):
            cur['subs'].append(m.group(1)); last_sub = True
        elif cur and raw.startswith('    '):
            if last_sub:
                cur['subs'][-1] += '\n' + raw[4:]
            else:
                cur['value'] += '\n' + raw[4:]
        elif raw.startswith('#'):
            cur = None
    return fields


def read_text(path, default):
    try:
        with open(path, encoding='utf-8') as f:
            return f.read()
    except OSError:
        return default


def read_stage():
    """The Orchestrator's four files as form data, plus a REV over all of them."""
    texts = [read_text(p, d) for p, d in ((ORCHESTRATOR_MD, DEFAULT_ORCHESTRATOR_MD), (RULES_MD, DEFAULT_RULES_MD),
                                          (TOOLS_MD, DEFAULT_TOOLS_MD), (STRUCTURE_MD, DEFAULT_STRUCTURE_MD))]
    orchestrator = {'name': '', 'lore': '', 'tone': '', 'behaviour': []}
    for fd in md_fields(texts[0]):
        v = fd['value'].strip()
        if fd['label'] == 'Name': orchestrator['name'] = v
        elif fd['label'] == 'Lore': orchestrator['lore'] = v
        elif fd['label'] == 'Syntax/Tone': orchestrator['tone'] = v
        elif fd['label'] == 'Behaviour': orchestrator['behaviour'] = [{'rule': x} for x in fd['subs']]
    rules = {'format': '', 'rules': []}
    for fd in md_fields(texts[1]):
        if fd['label'] == 'Output Format': rules['format'] = fd['value'].strip()
        elif fd['label'] == 'Rules': rules['rules'] = [{'rule': x} for x in fd['subs']]
    if not rules['format'] and (m := re.search(r'^## Output format\n(.*?)(?=\n#|\Z)', texts[1], re.S | re.M)):
        rules['format'] = m.group(1).strip()   # the first rules.md had the format under a heading
    structure = {'tick': 1.0, 'beats': []}
    for fd in md_fields(texts[3]):
        if fd['label'] == 'Tick Length' and (m := re.match(r'^\s*([\d.]+)', fd['value'])):
            structure['tick'] = clamp_num(m.group(1), 0.1, 60, 1.0)
        elif m := re.match(r'^Beat \d+(?: \((.*)\))?$', fd['label']):
            beat = {'id': m.group(1) or '', 'duration': 0, 'happens': fd['value'].strip(), 'until': '', 'actions': []}
            for x in fd['subs']:
                if m2 := re.match(r'^\*Duration:\*\s*(\d+)', x):
                    beat['duration'] = int(m2.group(1))
                elif m2 := re.match(r'^\*Moves on when:\*\s*(.*)$', x, re.S):
                    beat['until'] = m2.group(1).strip()
                elif m2 := ACTION_RE.match(x):
                    act = {'at': int(m2.group(1)), 'type': m2.group(2)}
                    for k, v in ATTR_RE.findall(m2.group(3)):
                        try:
                            act[k] = json.loads(v)
                        except ValueError:
                            pass
                    beat['actions'].append(act)
            structure['beats'].append(beat)
    return {'rev': fingerprint('\x00'.join(texts)),
            'data': {'orchestrator': orchestrator, 'rules': rules, 'tools': parse_tools(texts[2]), 'structure': clean_structure(structure)}}


def clean_stage(d):
    if not isinstance(d, dict):
        raise Bad('data must be an object')
    t = lambda v, n=MAX_PUBLIC_TEXT: text_of(v if isinstance(v, str) else '', n).strip()
    items = lambda v, cols, n=MAX_SOUL_ITEMS: [{c: t(it.get(c)) for c in cols} for it in (v if isinstance(v, list) else [])[:n] if isinstance(it, dict)]
    dr = next((d[k] for k in ('orchestrator', 'director') if isinstance(d.get(k), dict)), {})   # 'director': pages from before the rename
    ru = d.get('rules') if isinstance(d.get('rules'), dict) else {}
    tools, seen = [], set()
    for it in (d.get('tools') if isinstance(d.get('tools'), list) else [])[:60]:
        if isinstance(it, dict) and isinstance(it.get('name'), str) and TOOL_NAME_RE.fullmatch(it['name']) and it['name'] not in seen:
            seen.add(it['name'])
            tools.append({'name': it['name'], 'default': it.get('default') is True, 'text': plain_line(it.get('text'), 600)})
    return {'orchestrator': {'name': t(dr.get('name'), 80), 'lore': t(dr.get('lore')), 'tone': t(dr.get('tone')),
                         'behaviour': [r for r in items(dr.get('behaviour'), ['rule']) if r['rule']]},
            'rules': {'format': t(ru.get('format')), 'rules': [r for r in items(ru.get('rules'), ['rule']) if r['rule']]},
            'tools': tools,
            'structure': clean_structure(d.get('structure'))}


def clamp_num(v, lo, hi, default):
    try:
        x = float(v)
    except (TypeError, ValueError):
        return default
    return default if x != x else min(hi, max(lo, x))


def clean_action(a):
    """One action: a known type, its fields checked (audio only from Are.na), everything else dropped."""
    if not isinstance(a, dict) or a.get('type') not in ACTIONS:
        return None
    out = {'at': int(clamp_num(a.get('at'), 0, MAX_TICKS, 0)), 'type': a['type']}
    for k, kind in ACTIONS[a['type']].items():
        v = a.get(k)
        if kind == 'file':
            v = v.strip() if isinstance(v, str) else ''
            out[k] = v if ARENA_AUDIO_RE.fullmatch(v) else ''
        elif kind == 'text':
            out[k] = text_of(v if isinstance(v, str) else '', MAX_PUBLIC_TEXT).strip()
        elif kind == 'line':
            out[k] = plain_line(v, 120)
        elif isinstance(kind, tuple) and isinstance(kind[0], str):
            out[k] = v if v in kind else kind[0]
        else:
            lo, hi = kind
            x = clamp_num(v, lo, hi, None)
            out[k] = (int(x) if float(x).is_integer() else round(x, 2)) if x is not None else (hi if k == 'volume' else 1)
    return out


def clean_structure(st):
    """{tick, beats: [{id, duration, happens, until, actions}]}. Older pages sent a plain list of beats."""
    if isinstance(st, list):
        st = {'beats': st}
    st = st if isinstance(st, dict) else {}
    beats = []
    for b in (st.get('beats') if isinstance(st.get('beats'), list) else [])[:60]:
        if not isinstance(b, dict):
            continue
        bid = re.sub(r'[^a-z0-9_-]+', '_', str(b.get('id') or b.get('name') or '').strip().lower()).strip('_')[:40]
        beat = {'id': bid, 'duration': int(clamp_num(b.get('duration'), 0, MAX_TICKS, 0)),
                'happens': text_of(b.get('happens') if isinstance(b.get('happens'), str) else '', MAX_PUBLIC_TEXT).strip(),
                'until': plain_line(b.get('until'), 300),
                'actions': [x for x in (clean_action(a) for a in (b.get('actions') if isinstance(b.get('actions'), list) else [])[:40]) if x]}
        beat['actions'].sort(key=lambda a: a['at'])
        if beat['id'] or beat['happens'] or beat['duration'] or beat['actions'] or beat['until']:
            beats.append(beat)
    return {'tick': clamp_num(st.get('tick'), 0.1, 60, 1.0), 'beats': beats}


def stage_markdown(d):
    """-> {path: text} for the four files, in the same layout read_stage() reads."""
    ml = lambda v: str(v or '').strip().replace('\r', '').replace('\n', '\n    ')
    f = lambda label, v: f'*   **{label}:**' + (' ' + ml(v) if str(v or '').strip() else '')
    sub = lambda x: '    *   ' + ml(x)
    dr, ru = d['orchestrator'], d['rules']
    orchestrator = ['# Orchestrator', '', 'The Orchestrator as a character: how it speaks to the cast and runs the event.', '',
                f('Name', dr['name']), f('Lore', dr['lore']), f('Syntax/Tone', dr['tone']), f('Behaviour', '')] + [sub(r['rule']) for r in dr['behaviour']]
    rules = ['# Rules', '', 'Stage directions every agent follows, whoever they are.', '',
             f('Output Format', ru['format']), f('Rules', '')] + [sub(r['rule']) for r in ru['rules']]
    tools = DEFAULT_TOOLS_MD.split('\n*   **', 1)[0].rstrip('\n').split('\n') + [''] + \
        [f"*   **{x['name']}**{' (default)' if x['default'] else ''}: {x['text']}" for x in d['tools']]
    st = d['structure']
    tick = st['tick']
    structure = ['# Play Structure', '', PLAY_STRUCTURE_INTRO, '', f"*   **Tick Length:** {int(tick) if float(tick).is_integer() else tick} s"]
    for i, b in enumerate(st['beats']):
        structure.append(f(f"Beat {i + 1}" + (f" ({b['id']})" if b['id'] else ''), b['happens']))
        structure.append(sub(f"*Duration:* {b['duration']} ticks"))
        if b['until']:
            structure.append(sub(f"*Moves on when:* {b['until']}"))
        for a in b['actions']:
            attrs = ' '.join(f'{k}={json.dumps(str(a[k]), ensure_ascii=False)}' for k in ACTIONS[a['type']])
            structure.append(f"    *   *At tick {a['at']}:* {a['type']} {attrs}")
    return {ORCHESTRATOR_MD: '\n'.join(orchestrator) + '\n', RULES_MD: '\n'.join(rules) + '\n',
            TOOLS_MD: '\n'.join(tools) + '\n', STRUCTURE_MD: '\n'.join(structure) + '\n'}


def apply_stage(op):
    """Save the Orchestrator's four files. Returns (status, body). Call with lock held."""
    if op.get('op') != 'save':
        raise Bad('unknown op')
    base = op.get('base_rev')
    cur = read_stage()
    if not op.get('force') and base != cur['rev']:
        return 409, {'error': 'someone else saved the Orchestrator since you opened it', 'conflict': True}
    for path, text in stage_markdown(clean_stage(op.get('data'))).items():
        write_file(path, text)
    _tools_cache[0] = None
    new = read_stage()
    return 200, {'rev': new['rev'], 'data': new['data']}


def soul_tools(data):
    """The tools a soul has: the defaults, minus what it removed, plus what it added."""
    have = [t['name'] for t in read_tools() if t['default'] and t['name'] not in data.get('tools_removed', [])]
    return have + [n for n in data.get('tools_added', []) if n not in have]


# ---------------------------------------------------------------- status: what souls are doing right now (memory only)
activities = {}   # id -> {id, soul, doing, map, x, y, since, until, midi?}
MAX_PIECE_SECONDS = 60


def current_activities():
    now = time.time()
    for k in [k for k, a in activities.items() if a['until'] <= now]:
        del activities[k]
    return [{k: v for k, v in a.items() if k != 'midi'} for a in activities.values()]


# A score is plain text, e.g. "tempo 90: C4 q, E4 q, G4 h | C4+E4+G4 w"; the server writes the MIDI itself.
NOTE_RE = re.compile(r'([A-Ga-g])([#b]?)(\d)')
LENGTHS = {'w': 4, 'h': 2, 'q': 1, 'e': .5, 's': .25}
SEMITONE = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}


def parse_score(score):
    """-> (tempo, [(midi notes, beats)], seconds). Raises Bad with a message an agent can act on."""
    if not isinstance(score, str) or not score.strip():
        raise Bad('the score is empty')
    if len(score) > 4000:
        raise Bad('the score is too long')
    text, tempo = score.strip(), 100
    if m := re.match(r'^tempo\s*=?\s*(\d{2,3})\s*[:;]?\s*', text, re.I):
        tempo, text = int(m.group(1)), text[m.end():]
        if not 40 <= tempo <= 240:
            raise Bad('tempo must be between 40 and 240')
    events = []
    for tok in re.split(r'[,|\n]+', text):
        tok = tok.strip()
        if not tok:
            continue
        parts = tok.split()
        if len(parts) != 2:
            raise Bad(f'"{tok}" should be a note and a length, like "C4 q"')
        pitch, length = parts
        dotted = length.endswith('.')
        beats = LENGTHS.get(length.rstrip('.').lower())
        if beats is None:
            raise Bad(f'"{length}" is not a length (w h q e s, with an optional dot)')
        beats *= 1.5 if dotted else 1
        notes = []
        if pitch.lower() not in ('r', 'rest'):
            for p in pitch.split('+'):
                m = NOTE_RE.fullmatch(p)
                if not m:
                    raise Bad(f'"{p}" is not a note (like C4, F#3, Bb5)')
                n = 12 * (int(m.group(3)) + 1) + SEMITONE[m.group(1).lower()] + {'#': 1, 'b': -1, '': 0}[m.group(2)]
                if not 21 <= n <= 108:
                    raise Bad(f'{p} is outside the piano')
                notes.append(n)
            if len(notes) > 8:
                raise Bad('a chord can have at most 8 notes')
        events.append((notes, beats))
        if len(events) > 600:
            raise Bad('the score has too many notes')
    if not events:
        raise Bad('the score has no notes')
    seconds = sum(b for _, b in events) * 60 / tempo
    if seconds > MAX_PIECE_SECONDS:
        raise Bad(f'the piece lasts {seconds:.0f} seconds; the most is {MAX_PIECE_SECONDS}')
    return tempo, events, seconds


def score_midi(tempo, events):
    """A one-track MIDI file (acoustic grand piano) for the parsed score."""
    def vlq(n):
        out = [n & 0x7F]
        while n > 0x7F:
            n >>= 7
            out.insert(0, (n & 0x7F) | 0x80)
        return bytes(out)
    ppq, trk, wait = 480, bytearray(), 0
    trk += b'\x00\xff\x51\x03' + (60_000_000 // tempo).to_bytes(3, 'big') + b'\x00\xc0\x00'   # tempo, piano
    for notes, beats in events:
        ticks = round(beats * ppq)
        if not notes:
            wait += ticks
            continue
        for i, n in enumerate(notes):
            trk += vlq(wait if i == 0 else 0) + bytes([0x90, n, 80])
        for i, n in enumerate(notes):
            trk += vlq(ticks if i == 0 else 0) + bytes([0x80, n, 0])
        wait = 0
    trk += vlq(wait) + b'\xff\x2f\x00'
    return b'MThd' + (6).to_bytes(4, 'big') + (0).to_bytes(2, 'big') + (1).to_bytes(2, 'big') + ppq.to_bytes(2, 'big') \
        + b'MTrk' + len(trk).to_bytes(4, 'big') + bytes(trk)


# ---------------------------------------------------------------- maps (MapGen's shared library, with writing on the walls)
# One folder per map: maps/SLUG/map.json (the drawing), maps/SLUG/walls/X_Y.md (graffiti), maps/SLUG/notes/X_Y.md
# (notes). Each wall or note is its own small file, so a spray or a pick only touches that one file. The API still
# hands the map out in one piece: {name, width, height, legend, tiles, objects, inscriptions}.
# objects = [{x, y, text}]: notes placed on top of a floor, wall or corridor (the tile stays). Each holds the
# text (up to 2000 characters) of a random block from the Are.na channel npc-dialogues.
# Only MapGen places them (agents read them, they can't write on them); agents pick
# them up during a run ({"op": "pick"}), which takes them off the map for the next runs too. Like graffiti, picks
# don't count as changes to the drawing, so they never block a MapGen save (a save puts back what MapGen sends).
# inscriptions = {"x,y": "text"}: what is written on each wall. Saving the tiles never changes it; only wall
# writes do, so writing persists from run to run. Text on a spot that is no longer a wall is kept but not shown.
MAP_LEGEND = {'empty': ' ', 'wall': '#', 'floor': '.', 'door': '+', 'corridor': ':', 'stairs': '%'}
MAP_CHARS = set(MAP_LEGEND.values())
COORD_RE = re.compile(r'(\d{1,2}),(\d{1,2})')
MAX_INSCRIPTION, MAX_INSCRIPTIONS = 40, 1000
MAX_OBJECTS = 1000
MAX_NOTE = 2000   # characters of text on a note, one plain line
OBJECT_TILES = set('#.:')   # wall, floor, corridor
# fixtures = [{type, x, y, w, h}]: things built into the map that agents use but can't take, like a piano (3x1, or
# 1x3 turned). They're part of the drawing, stand on floor or corridor, and don't overlap each other or notes.
FIXTURES = {'piano': (3, 1)}
FIXTURE_TILES = set('.:')
MAX_FIXTURES = 100
_map_cache = {}


ITEM_RE = re.compile(r'(\d{1,2})_(\d{1,2})\.md')
ITEM_KINDS = ('walls', 'notes')


def map_dir(slug):
    if not SLUG_RE.fullmatch(slug or ''):
        raise Bad('invalid map name')
    return os.path.join(MAPS_DIR, slug)   # slug can only be [a-z0-9_-], so this stays inside maps/


def item_path(slug, kind, x, y):
    assert kind in ITEM_KINDS and type(x) is int and type(y) is int
    return os.path.join(map_dir(slug), kind, f'{x}_{y}.md')


def map_slugs():
    try:
        names = os.listdir(MAPS_DIR)
    except OSError:
        return []
    return sorted(n for n in names if SLUG_RE.fullmatch(n) and os.path.isfile(os.path.join(MAPS_DIR, n, 'map.json')))


def read_items(folder, limit):
    """{"x,y": text} from the X_Y.md files in a map's walls/ or notes/ folder."""
    out = {}
    try:
        names = sorted(os.listdir(folder))
    except OSError:
        return out
    for n in names[:MAX_INSCRIPTIONS + MAX_OBJECTS]:
        if c := ITEM_RE.fullmatch(n):
            try:
                with open(os.path.join(folder, n), encoding='utf-8') as f:
                    t = plain_line(f.read(limit * 4), limit)
            except (OSError, UnicodeDecodeError):
                continue
            if t:
                out[f'{int(c.group(1))},{int(c.group(2))}'] = t
    return out


def write_item(slug, kind, x, y, text):
    """One wall's graffiti or one note: write its file, or remove it when the text is empty."""
    path = item_path(slug, kind, x, y)
    if text:
        write_file(path, text + '\n')
    else:
        try:
            os.remove(path)
        except FileNotFoundError:
            pass
    _map_cache.pop(slug, None)


def map_stamp(slug):
    """Changes whenever the drawing, a wall or a note changes, also when a file is edited by hand on the server."""
    d = map_dir(slug)
    try:
        out = [os.stat(os.path.join(d, 'map.json')).st_mtime_ns]
    except OSError:
        return (0,)
    for kind in ITEM_KINDS:
        try:
            with os.scandir(os.path.join(d, kind)) as it:
                out.append(hash(tuple(sorted((e.name, e.stat().st_mtime_ns) for e in it))))
        except OSError:
            out.append(0)
    return tuple(out)


def tiles_rev(m):
    """Fingerprint of the drawing only: graffiti and objects change during runs, so they never block a MapGen save."""
    return fingerprint(json.dumps([m['width'], m['height'], m['tiles']] + ([m['fixtures']] if m.get('fixtures') else [])))


def clean_fixtures(items, tiles):
    """[{type, x, y, w, h}] that fit the map, stand on floor or corridor, and don't overlap. Others are dropped."""
    out, taken = [], set()
    if not isinstance(items, list):
        return out
    for f in items[:MAX_FIXTURES]:
        if not isinstance(f, dict) or f.get('type') not in FIXTURES:
            continue
        x, y, w, h = (f.get(k) for k in ('x', 'y', 'w', 'h'))
        size = FIXTURES[f['type']]
        if not all(type(v) is int for v in (x, y, w, h)) or (w, h) not in (size, size[::-1]):
            continue
        cells = {(x + i, y + j) for i in range(w) for j in range(h)}
        if any(not (0 <= cy < len(tiles) and 0 <= cx < len(tiles[cy]) and tiles[cy][cx] in FIXTURE_TILES) for cx, cy in cells) or cells & taken:
            continue
        taken |= cells
        out.append({'type': f['type'], 'x': x, 'y': y, 'w': w, 'h': h})
    return out


def fixture_at(m, x, y):
    return next((f for f in m.get('fixtures', []) if f['x'] <= x < f['x'] + f['w'] and f['y'] <= y < f['y'] + f['h']), None)


def read_map(slug):
    d = map_dir(slug)
    stamp = map_stamp(slug)
    if not stamp[0]:
        _map_cache.pop(slug, None)
        return None
    hit = _map_cache.get(slug)
    if hit and hit[0] == stamp:
        return hit[1]
    try:
        with open(os.path.join(d, 'map.json'), encoding='utf-8') as f:
            m = json.load(f)
        clean_tiles(m)
    except (OSError, ValueError, Bad):
        return None   # a damaged map is skipped rather than crashing the list
    ins = read_items(os.path.join(d, 'walls'), MAX_INSCRIPTION)
    notes = read_items(os.path.join(d, 'notes'), MAX_NOTE)
    objs = clean_objects([{'x': int(k.split(',')[0]), 'y': int(k.split(',')[1]), 'text': t} for k, t in notes.items()], m['tiles'])
    fixtures = clean_fixtures(m.get('fixtures'), m['tiles'])
    objs = [o for o in objs if not fixture_at({'fixtures': fixtures}, o['x'], o['y'])]
    m = {'name': m.get('name') or slug, 'width': m['width'], 'height': m['height'], 'legend': MAP_LEGEND,
         'tiles': m['tiles'], 'fixtures': fixtures, 'objects': objs, 'inscriptions': ins}
    entry = {'rev': tiles_rev(m), 'updated': stamp[0] // 10 ** 9, 'map': m}
    _map_cache[slug] = (stamp, entry)
    return entry


def clean_tiles(d):
    if not isinstance(d, dict):
        raise Bad('map must be an object')
    w, h, tiles = d.get('width'), d.get('height'), d.get('tiles')
    if not (isinstance(w, int) and isinstance(h, int) and 4 <= w <= 64 and 4 <= h <= 64):
        raise Bad('map size must be 4 to 64')
    if not (isinstance(tiles, list) and len(tiles) == h and all(isinstance(r, str) and len(r) == w for r in tiles)):
        raise Bad('tiles must be one row of text per line, each as wide as the map')
    if any(c not in MAP_CHARS for r in tiles for c in r):
        raise Bad('tiles contain unknown characters')
    return w, h, tiles


def clean_inscription(t):
    if not isinstance(t, str):
        raise Bad('writing must be text')
    t = re.sub(r'\s+', ' ', ''.join(c for c in t if c.isprintable() or c.isspace())).strip()   # one plain line
    if len(t) > MAX_INSCRIPTION:
        raise Bad(f'writing is limited to {MAX_INSCRIPTION} characters')
    return t


def plain_line(v, n):
    return re.sub(r'\s+', ' ', ''.join(c for c in v if c.isprintable() or c.isspace())).strip()[:n] if isinstance(v, str) else ''


def clean_objects(items, tiles):
    """[{x, y, text?}] on walls, floors and corridors only, one per cell, in reading order. Text is one plain line."""
    seen = {}
    if not isinstance(items, list):
        return []
    for o in items[:MAX_OBJECTS]:
        x, y = (o.get('x'), o.get('y')) if isinstance(o, dict) else (None, None)
        if type(x) is int and type(y) is int and 0 <= y < len(tiles) and 0 <= x < len(tiles[y]) and tiles[y][x] in OBJECT_TILES:
            out = {'x': x, 'y': y}
            if text := plain_line(o.get('text'), MAX_NOTE):
                out['text'] = text
            seen[(y, x)] = out
    return [seen[k] for k in sorted(seen)]


def clean_inscriptions(d):
    out = {}
    if not isinstance(d, dict):
        return out
    for k, v in list(d.items())[:MAX_INSCRIPTIONS]:
        if isinstance(k, str) and COORD_RE.fullmatch(k):
            t = clean_inscription(v)
            if t:
                out[k] = t
    return out


def is_wall(m, x, y):
    return 0 <= y < m['height'] and 0 <= x < m['width'] and m['tiles'][y][x] == '#'


def map_summary(slug, e):
    m = e['map']
    shown = sum(1 for k in m['inscriptions'] if (c := COORD_RE.fullmatch(k)) and is_wall(m, int(c.group(1)), int(c.group(2))))
    return {'slug': slug, 'name': m.get('name') or slug, 'width': m['width'], 'height': m['height'],
            'written': shown, 'objects': len(m['objects']), 'rev': e['rev'], 'updated': e['updated']}


def write_map(slug, m, walls=False):
    """Save: the notes MapGen sent (and, for a new map, its graffiti), then map.json last, so an interrupted save
    leaves the old drawing in place. Graffiti on an existing map is never touched by a save."""
    d = map_dir(slug)
    keep = {f"{o['x']}_{o['y']}.md" for o in m['objects'] if o.get('text')}
    try:
        old = os.listdir(os.path.join(d, 'notes'))
    except OSError:
        old = []
    for n in old:
        if ITEM_RE.fullmatch(n) and n not in keep:
            os.remove(os.path.join(d, 'notes', n))   # notes MapGen no longer has
    for o in m['objects']:
        if o.get('text'):
            write_file(item_path(slug, 'notes', o['x'], o['y']), o['text'] + '\n')
    if walls:
        for k, t in m['inscriptions'].items():
            x, y = (int(v) for v in k.split(','))
            write_file(item_path(slug, 'walls', x, y), t + '\n')
    os.makedirs(os.path.join(d, 'walls'), exist_ok=True)
    os.makedirs(os.path.join(d, 'notes'), exist_ok=True)
    drawing = {'name': m['name'], 'width': m['width'], 'height': m['height'], 'legend': MAP_LEGEND, 'tiles': m['tiles'],
               'fixtures': m.get('fixtures', [])}
    write_file(os.path.join(d, 'map.json'), json.dumps(drawing, ensure_ascii=False, indent=1))
    _map_cache.pop(slug, None)


def migrate_maps():
    """Maps saved before folders (maps/SLUG.json with everything inside) become maps/SLUG/ folders."""
    try:
        names = os.listdir(MAPS_DIR)
    except OSError:
        return
    for n in names:
        slug = n[:-5]
        if not (n.endswith('.json') and SLUG_RE.fullmatch(slug)):
            continue
        path = os.path.join(MAPS_DIR, n)
        try:
            with open(path, encoding='utf-8') as f:
                old = json.load(f)
            clean_tiles(old)
        except (OSError, ValueError, Bad):
            continue
        if not os.path.exists(os.path.join(MAPS_DIR, slug, 'map.json')):
            m = {'name': old.get('name') or slug, 'width': old['width'], 'height': old['height'], 'tiles': old['tiles'],
                 'objects': clean_objects(old.get('objects'), old['tiles']),
                 'inscriptions': clean_inscriptions(old.get('inscriptions'))}
            write_map(slug, m, walls=True)
        os.remove(path)
        print(f'maps: moved {n} into the folder {slug}/', flush=True)


def apply_map(op):
    """Save a drawing, write on a wall, or delete a map. Returns (status, body). Call with lock held."""
    kind = op.get('op')
    base = op.get('base_rev')
    if base is not None and not isinstance(base, str):
        raise Bad('base_rev must be a string or null')
    if kind == 'save':
        d = op.get('data')
        name = text_of((d or {}).get('name', '') if isinstance(d, dict) else '', 80).strip()
        slug = slug_of(name)
        if not slug:
            raise Bad('the map needs a name')
        w, h, tiles = clean_tiles(d)
        cur = read_map(slug)
        if cur and not op.get('force') and base != cur['rev']:
            return 409, {'error': 'someone else saved this map since you opened it' if base is not None else 'a map with this name already exists',
                         'conflict': True, 'current': map_summary(slug, cur)}
        if not cur and len(map_slugs()) >= MAX_MAPS:
            raise Bad('the map library is full')
        # the drawing comes from MapGen; the writing stays as it is (a new map may bring its own)
        ins = cur['map']['inscriptions'] if cur else clean_inscriptions(d.get('inscriptions'))
        # for now a wall holds graffiti or an object, not both: graffiti already there wins
        fixtures = clean_fixtures(d.get('fixtures'), tiles)
        objs = [o for o in clean_objects(d.get('objects'), tiles)
                if not (tiles[o['y']][o['x']] == '#' and ins.get(f"{o['x']},{o['y']}")) and not fixture_at({'fixtures': fixtures}, o['x'], o['y'])]
        m = {'name': name, 'width': w, 'height': h, 'legend': MAP_LEGEND, 'tiles': tiles,
             'fixtures': fixtures, 'objects': objs, 'inscriptions': ins}
        write_map(slug, m, walls=not cur)
        return 200, {'slug': slug, 'rev': tiles_rev(m), 'inscriptions': ins, 'objects': objs, 'fixtures': fixtures}
    if kind == 'write':
        slug, x, y = op.get('slug'), op.get('x'), op.get('y')
        cur = read_map(slug) if isinstance(slug, str) and SLUG_RE.fullmatch(slug) else None
        if not cur:
            raise Bad('no such map')
        if not (isinstance(x, int) and isinstance(y, int) and is_wall(cur['map'], x, y)):
            raise Bad('only walls can be written on')
        text = clean_inscription(op.get('text', ''))
        if text and any(o['x'] == x and o['y'] == y for o in cur['map'].get('objects', [])):
            raise Bad('this wall has an object on it')   # a wall holds graffiti or an object, not both
        ins = dict(cur['map']['inscriptions'])
        if text:
            if f'{x},{y}' not in ins and len(ins) >= MAX_INSCRIPTIONS:
                raise Bad('this map has no room for more writing')
            ins[f'{x},{y}'] = text
        else:
            ins.pop(f'{x},{y}', None)   # writing nothing wipes the wall
        write_item(slug, 'walls', x, y, text)   # only this wall's file changes
        return 200, {'slug': slug, 'x': x, 'y': y, 'text': text, 'inscriptions': ins}
    if kind in ('pick', 'drop'):   # a soul picks a note up (map -> inventory) or puts one down (inventory -> map)
        slug, x, y, who = op.get('slug'), op.get('x'), op.get('y'), op.get('soul')
        cur = read_map(slug) if isinstance(slug, str) and SLUG_RE.fullmatch(slug) else None
        if not cur:
            raise Bad('no such map')
        soul = read_soul(who) if isinstance(who, str) and SLUG_RE.fullmatch(who) else None
        if not soul:
            raise Bad('no such soul')
        if not (type(x) is int and type(y) is int):
            raise Bad('x and y must be whole numbers')
        objs, inv = cur['map'].get('objects', []), list(soul['data']['inventory'])
        hit = next((o for o in objs if o['x'] == x and o['y'] == y), None)
        if kind == 'pick':
            if not hit:
                raise Bad('no object here')
            if len(inv) >= MAX_INVENTORY:
                raise Bad('this soul cannot hold any more')
            item = {'kind': 'note', 'text': hit.get('text', ''), 'map': slug, 'x': x, 'y': y}
            set_inventory(who, soul['md'], inv + [item])   # into the soul's hands first,
            write_item(slug, 'notes', x, y, '')            # then off the map
            return 200, {'slug': slug, 'soul': who, 'picked': item, 'objects': [o for o in objs if o is not hit]}
        i = op.get('item')
        if not (type(i) is int and 0 <= i < len(inv)):
            raise Bad('no such item in this soul\'s inventory')
        tile = cur['map']['tiles'][y][x] if 0 <= y < cur['map']['height'] and 0 <= x < cur['map']['width'] else ' '
        if tile not in OBJECT_TILES:
            raise Bad('notes go on floors, walls and corridors')
        if hit:
            raise Bad('there is already a note here')
        if fixture_at(cur['map'], x, y):
            raise Bad('there is a fixture here')
        if tile == '#' and cur['map']['inscriptions'].get(f'{x},{y}'):
            raise Bad('this wall has graffiti on it')   # a wall holds graffiti or a note, not both
        item = inv.pop(i)
        write_item(slug, 'notes', x, y, item['text'])   # onto the map first,
        set_inventory(who, soul['md'], inv)              # then out of the soul's hands
        return 200, {'slug': slug, 'soul': who, 'dropped': {'x': x, 'y': y, 'text': item['text']}, 'inventory': inv}
    if kind == 'play':   # a soul plays a score on a piano; nothing is kept once the piece ends
        slug, x, y, who = op.get('slug'), op.get('x'), op.get('y'), op.get('soul')
        cur = read_map(slug) if isinstance(slug, str) and SLUG_RE.fullmatch(slug) else None
        if not cur:
            raise Bad('no such map')
        soul = read_soul(who) if isinstance(who, str) and SLUG_RE.fullmatch(who) else None
        if not soul:
            raise Bad('no such soul')
        if 'play_piano' not in soul_tools(soul['data']):
            raise Bad(f"{soul['data']['id']} can't play the piano")
        piano = fixture_at(cur['map'], x, y) if type(x) is int and type(y) is int else None
        if not piano or piano['type'] != 'piano':
            raise Bad('there is no piano here')
        tempo, events, seconds = parse_score(op.get('score'))
        busy = current_activities()
        if any(a['map'] == slug and (a['x'], a['y']) == (piano['x'], piano['y']) for a in busy):
            raise Bad('someone is already playing this piano')
        if any(a['soul'] == who for a in busy):
            raise Bad(f"{soul['data']['id']} is busy")
        now = time.time()
        act = {'id': secrets.token_hex(6), 'soul': who, 'doing': 'playing the piano', 'map': slug,
               'x': piano['x'], 'y': piano['y'], 'since': round(now, 2), 'until': round(now + seconds, 2)}
        activities[act['id']] = {**act, 'midi': score_midi(tempo, events)}
        return 200, {**act, 'seconds': round(seconds, 1), 'midi': f"/status/{act['id']}.mid"}
    if kind == 'delete':
        slug = op.get('slug')
        cur = read_map(slug) if isinstance(slug, str) and SLUG_RE.fullmatch(slug) else None
        if not cur:
            raise Bad('no such map')
        if not op.get('force') and base is not None and base != cur['rev']:
            return 409, {'error': 'someone else changed this map since you opened it', 'conflict': True, 'current': map_summary(slug, cur)}
        shutil.rmtree(map_dir(slug))   # the whole folder: drawing, graffiti, notes
        _map_cache.pop(slug, None)
        return 200, {'deleted': slug}
    raise Bad('unknown op')

class Handler(BaseHTTPRequestHandler):
    server_version = 'ODToolkit/1'
    timeout = 15   # drop connections that stall

    def cors(self):
        origin = self.headers.get('Origin', '')
        if origin in ORIGINS:
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Vary', 'Origin')

    def reply(self, code, body=b'', ctype='application/json; charset=utf-8'):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False).encode()
        elif isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.cors()
        self.send_header('Cache-Control', 'no-store')
        if code != 204:
            self.send_header('Content-Type', ctype)
            self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        if code != 204:
            self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-World-Key')
        self.send_header('Access-Control-Max-Age', '86400')
        self.end_headers()

    def do_GET(self):
        url = urlsplit(self.path)
        with lock:
            w = json.loads(json.dumps(WORLD))
        if url.path == '/world':
            since = parse_qs(url.query).get('since', [''])[0]
            if since.isdigit() and int(since) == w['rev']:
                return self.reply(204)
            return self.reply(200, w)
        if url.path == '/world.md':
            return self.reply(200, to_markdown(w), 'text/markdown; charset=utf-8')
        if url.path == '/souls':
            me = parse_qs(url.query).get('session', [''])[0]
            with lock:
                counts = open_counts(exclude=me)
                lst = [{**soul_summary(k, e), 'open': counts.get(k, 0)} for k in soul_slugs() if (e := read_soul(k))]
            return self.reply(200, {'souls': sorted(lst, key=lambda x: x['id'].lower())})
        m = re.fullmatch(r'/souls/([a-z0-9_-]{1,60})(\.md)?', url.path)
        if m:
            with lock:
                e = read_soul(m.group(1))
            if not e:
                return self.reply(404, {'error': 'no such soul'})
            if m.group(2):
                return self.reply(200, e['md'], 'text/markdown; charset=utf-8')
            return self.reply(200, {'slug': m.group(1), 'rev': e['rev'], 'updated': e['updated'], 'data': e['data']})
        if url.path == '/maps':
            with lock:
                lst = [map_summary(k, e) for k in map_slugs() if (e := read_map(k))]
            return self.reply(200, {'maps': sorted(lst, key=lambda x: x['name'].lower())})
        m = re.fullmatch(r'/maps/([a-z0-9_-]{1,60})/(walls|notes)/(\d{1,2})_(\d{1,2})(?:\.md)?', url.path)
        if m:   # one wall's graffiti or one note, as text (only what the map currently shows)
            with lock:
                e = read_map(m.group(1))
            if not e:
                return self.reply(404, {'error': 'no such map'})
            x, y = int(m.group(3)), int(m.group(4))
            if m.group(2) == 'walls':
                t = e['map']['inscriptions'].get(f'{x},{y}') if is_wall(e['map'], x, y) else None
            else:
                t = next((o.get('text') for o in e['map']['objects'] if o['x'] == x and o['y'] == y), None)
            if not t:
                return self.reply(404, {'error': f'nothing on {m.group(2)[:-1]} {x},{y}'})
            return self.reply(200, t + '\n', 'text/markdown; charset=utf-8')
        m = re.fullmatch(r'/maps/([a-z0-9_-]{1,60})(\.json)?', url.path)
        if m:
            with lock:
                e = read_map(m.group(1))
                e = json.loads(json.dumps(e)) if e else None
            if not e:
                return self.reply(404, {'error': 'no such map'})
            if m.group(2):
                return self.reply(200, e['map'])
            return self.reply(200, {'slug': m.group(1), 'rev': e['rev'], 'updated': e['updated'], 'map': e['map']})
        if url.path == '/stage_directions':
            with lock:
                return self.reply(200, read_stage())
        if url.path in ('/stage_directions/orchestrator.md', '/stage_directions/director.md', '/stage_directions/play_structure.md',
                        '/stage_directions/structure.md'):
            path, default = (STRUCTURE_MD, DEFAULT_STRUCTURE_MD) if 'structure' in url.path else (ORCHESTRATOR_MD, DEFAULT_ORCHESTRATOR_MD)
            return self.reply(200, read_text(path, default), 'text/markdown; charset=utf-8')
        if url.path in ('/stage_directions/rules', '/stage_directions/rules.md'):
            try:
                with open(RULES_MD, encoding='utf-8') as f:
                    text = f.read()
            except OSError:
                text = DEFAULT_RULES_MD
            return self.reply(200, text, 'text/markdown; charset=utf-8')
        if url.path in ('/stage_directions/tools', '/stage_directions/tools.md'):
            if url.path.endswith('.md'):
                try:
                    with open(TOOLS_MD, encoding='utf-8') as f:
                        return self.reply(200, f.read(), 'text/markdown; charset=utf-8')
                except OSError:
                    return self.reply(200, DEFAULT_TOOLS_MD, 'text/markdown; charset=utf-8')
            return self.reply(200, {'tools': read_tools()})
        if url.path == '/status':
            with lock:
                return self.reply(200, {'now': round(time.time(), 2), 'activities': current_activities()})
        if m := re.fullmatch(r'/status/([0-9a-f]{12})\.mid', url.path):
            with lock:
                current_activities()
                a = activities.get(m.group(1))
            if not a:
                return self.reply(404, {'error': 'nothing is playing with this id'})
            return self.reply(200, a['midi'], 'audio/midi')
        if url.path == '/health':
            return self.reply(200, {'ok': True, 'rev': w['rev'], 'locked': bool(KEY), 'public_add': PUBLIC_ADD})
        if url.path == '/auth':   # lets the page check a key before showing edit controls
            ok = not KEY or hmac.compare_digest(self.headers.get('X-World-Key', '').encode(), KEY.encode())
            return self.reply(200 if ok else 401, {'ok': ok})
        self.reply(404, {'error': 'not found'})

    def do_POST(self):
        path = urlsplit(self.path).path
        if path not in ('/world/ops', '/souls/ops', '/souls/presence', '/maps/ops', '/stage_directions/ops'):
            return self.reply(404, {'error': 'not found'})
        try:
            n = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            n = -1
        if n <= 0 or n > MAX_BODY:
            return self.reply(413, {'error': 'body too large or empty'})
        try:
            op = json.loads(self.rfile.read(n))
            if not isinstance(op, dict):
                raise Bad('body must be an object')
            if path == '/souls/ops':
                return self.souls_op(op)
            if path == '/maps/ops':
                return self.maps_op(op)
            if path == '/stage_directions/ops':
                return self.stage_op(op)
            if path == '/souls/presence':
                return self.presence_op(op)
            keyed = bool(KEY) and hmac.compare_digest(self.headers.get('X-World-Key', '').encode(), KEY.encode())
            if not keyed:   # everyone without a key: open edits, but capped and rate-limited
                kind = 'add' if op.get('op') == 'add' else 'edit'
                if KEY and not (PUBLIC_ADD and kind == 'add'):
                    return self.reply(401, {'error': 'wrong or missing key'})
                if op.get('op') == 'meta':   # heading and intro are read-only for visitors
                    return self.reply(403, {'error': 'the heading and intro are read-only'})
                op.pop('title', None)
                op.pop('intro', None)
                check_public_sizes(op)
                if not allow(self.visitor(), kind):
                    return self.reply(429, {'error': 'Too many changes at once. Try again in a minute.'})
            with lock:
                trial = json.loads(json.dumps(WORLD))
                apply(trial, op)
                save(trial)
                WORLD.clear()
                WORLD.update(trial)
                w = json.loads(json.dumps(WORLD))
        except ValueError:
            return self.reply(400, {'error': 'invalid JSON'})
        except Bad as e:
            with lock:
                w = json.loads(json.dumps(WORLD))
            return self.reply(409, {'error': str(e), 'world': w})
        self.reply(200, w)

    def presence_op(self, op):
        session, slug = op.get('session'), op.get('slug')
        if not (isinstance(session, str) and SESSION_RE.fullmatch(session)):
            return self.reply(400, {'error': 'invalid session'})
        if slug is not None and not (isinstance(slug, str) and SLUG_RE.fullmatch(slug)):
            return self.reply(400, {'error': 'invalid soul name'})
        if not allow(self.visitor(), 'presence'):
            return self.reply(429, {'error': 'too many heartbeats'})
        with lock:
            set_presence(session, slug)
        return self.reply(204)

    def maps_op(self, op):
        if not allow(self.visitor(), 'wall' if op.get('op') in ('write', 'pick', 'drop', 'play') else 'map'):   # run-time changes share the wall limit
            return self.reply(429, {'error': 'Too many changes at once. Try again in a minute.'})
        try:
            with lock:
                code, body = apply_map(op)
        except Bad as e:
            return self.reply(400, {'error': str(e)})
        return self.reply(code, body)

    def stage_op(self, op):
        if not allow(self.visitor(), 'soul'):   # the Orchestrator's saves share the souls' limit
            return self.reply(429, {'error': 'Too many saves at once. Try again in a minute.'})
        try:
            with lock:
                code, body = apply_stage(op)
        except Bad as e:
            return self.reply(400, {'error': str(e)})
        return self.reply(code, body)

    def souls_op(self, op):
        if not allow(self.visitor(), 'soul'):
            return self.reply(429, {'error': 'Too many saves at once. Try again in a minute.'})
        try:
            with lock:
                code, body = apply_soul(op)
        except Bad as e:
            return self.reply(400, {'error': str(e)})
        return self.reply(code, body)

    def visitor(self):
        # behind Caddy every request comes from 127.0.0.1; Caddy puts the real address in X-Forwarded-For
        ip = self.client_address[0]
        if ip in ('127.0.0.1', '::1'):
            ip = (self.headers.get('X-Forwarded-For', '').split(',')[0].strip() or ip)
        return ip

    def log_message(self, fmt, *args):
        print(f'{self.address_string()} {fmt % args}', flush=True)


if __name__ == '__main__':
    os.makedirs(SOULS_DIR, exist_ok=True)
    os.makedirs(MAPS_DIR, exist_ok=True)
    migrate_maps()
    old = os.path.join(STAGE_DIR, 'director.md')   # the Orchestrator was called the Director before
    if os.path.exists(old) and not os.path.exists(ORCHESTRATOR_MD):
        text = read_text(old, DEFAULT_ORCHESTRATOR_MD)
        for was, now in (('# Director\n', '# Orchestrator\n'), ('The Director as a character', 'The Orchestrator as a character'),
                         ('*   **Name:** The Director\n', '*   **Name:** The Orchestrator\n')):
            text = text.replace(was, now)
        write_file(ORCHESTRATOR_MD, text)
        os.remove(old)
        print('stage_directions: director.md is now orchestrator.md', flush=True)
    old = os.path.join(STAGE_DIR, 'structure.md')   # the play structure was called the structure before
    if os.path.exists(old) and not os.path.exists(STRUCTURE_MD):
        write_file(STRUCTURE_MD, read_text(old, DEFAULT_STRUCTURE_MD).replace('# Structure\n', '# Play Structure\n', 1))
        os.remove(old)
        print('stage_directions: structure.md is now play_structure.md', flush=True)
    for path, text in ((TOOLS_MD, DEFAULT_TOOLS_MD), (RULES_MD, DEFAULT_RULES_MD), (ORCHESTRATOR_MD, DEFAULT_ORCHESTRATOR_MD),
                       (STRUCTURE_MD, DEFAULT_STRUCTURE_MD)):   # the Orchestrator's starting files
        if not os.path.exists(path):
            try:
                write_file(path, text)
            except OSError as e:
                print(f'stage_directions: could not write {path} ({e}); serving the built-in text', flush=True)
    if not os.path.exists(WORLD_MD):
        write_file(WORLD_MD, to_markdown(WORLD))
    print(f'Obscure Detritus API on http://{HOST}:{PORT}  key={"set" if KEY else "OFF (open editing)"}  data={ROOT}', flush=True)
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
