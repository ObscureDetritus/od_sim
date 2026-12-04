/* Shared Session Store for the Obscure Detritus Toolkit.
   Connects World Eater, MapGen, Soul Moulder, Director, and Play via localStorage
   plus full .odsession.json import/export. Zero API keys are ever stored in session exports. */
(function (global) {
  'use strict';

  const SESSION_KEY = 'od.session.v1';
  const API_KEY_STORAGE = 'od.play.api.v1';

  const MAP_TYPES = ['empty', 'wall', 'floor', 'door', 'corridor', 'stairs'];
  const MAP_CANON = { empty: ' ', wall: '#', floor: '.', door: '+', corridor: ':', stairs: '%' };
  const CANON_TO_IDX = { ' ': 0, '#': 1, '.': 2, '+': 3, ':': 4, '%': 5 };

  function rid(prefix = '') {
    return (prefix ? prefix + '_' : '') + Math.random().toString(16).slice(2, 10);
  }

  function defaultDirector() {
    return {
      acts: ['Act I: The Calibration', 'Act II: The Incursion', 'Act III: The Dissolution'],
      cycleNumber: 14,
      eschatonTicks: 100,
      maxAgentsPerTick: 3,
      presenceEngine: true,
      narratorEnabled: true,
      epilogueEnabled: true,
      narratorDirective:
        'Omniscient architectural chronicler embedded in the container. Frame scenes with stark spatial clarity, track status friction, and synthesize each tick in 2-3 crisp sentences.',
      quickEvents: [
        { label: 'Artifact Manifests', text: 'An unlabeled magnetic tape cartridge covered in salt appears at the threshold.' },
        { label: 'Apophenia Outbreak', text: 'A recurring numerical pattern is detected in the clockwork ticks and scratched onto the nearest wall.' },
        { label: 'Clock Stutter (-20)', text: 'The central escapement stutters violently; the countdown skips 20 ticks ahead.' },
        { label: 'Storyteller Challenge', text: 'One entity begins narrating a fragment of the extinct outside world, subverting authority.' },
        { label: 'Ring Eschaton Bell', text: '[THE ESCHATON BELL TOLLS] The countdown hits zero. Civilizational cycle collapses; reset initiated.' }
      ]
    };
  }

  function defaultMap() {
    // 16x12 two-story chamber: F0 main hall + corridor to stairwell (9,8) ascending North into F1 upper belfry gallery
    const w = 16, h = 12;
    const rowsF0 = [
      '                ',
      '  ############  ',
      '  #..........#  ',
      '  #....##....#  ',
      '  #....+.....#  ',
      '  #..........#  ',
      '  #..........#  ',
      '  ####+#######  ',
      '      :::%      ',
      '      ::::      ',
      '                ',
      '                '
    ];
    const rowsF1 = [
      '                ',
      '                ',
      '                ',
      '       ######   ',
      '       #....#   ',
      '       #....#   ',
      '       #....#   ',
      '       ##+###   ',
      '        :%#     ',
      '        ###     ',
      '                ',
      '                '
    ];
    const parseRows = (rows) => {
      const arr = new Array(w * h).fill(0);
      for (let y = 0; y < h; y++) {
        const r = rows[y] || '';
        for (let x = 0; x < w; x++) arr[y * w + x] = CANON_TO_IDX[r[x]] ?? 0;
      }
      return arr;
    };
    const cells = parseRows(rowsF0);
    const cellsF1 = parseRows(rowsF1);
    return {
      w,
      h,
      cells,
      activeFloor: 0,
      floors: { '0': cells.slice(), '1': cellsF1 },
      objects: [
        { id: 'obj_clock', x: 7, y: 4, floor: 0, name: 'chronometer', glyph: 'C', walkable: false, pickable: false, interactive: true, description: 'Al-Jazari brass automaton clock counting down to the Eschaton.' },
        { id: 'obj_table', x: 4, y: 3, floor: 0, name: 'scriptorium table', glyph: 'T', walkable: false, pickable: false, interactive: true, description: 'Ink-stained desk covered in apophenia charts.' },
        { id: 'obj_book', x: 4, y: 4, floor: 0, name: 'ledger book', glyph: 'B', walkable: true, pickable: true, interactive: true, description: 'Bound ledger of prior cycle anomalies.' },
        { id: 'obj_tape', x: 11, y: 6, floor: 0, name: 'salt tape', glyph: 'S', walkable: true, pickable: true, interactive: true, description: 'Water-damaged magnetic tape cartridge covered in salt.' },
        { id: 'obj_bell', x: 9, y: 5, floor: 1, name: 'eschaton bell', glyph: 'E', walkable: false, pickable: false, interactive: true, description: 'Upper belfry striking mechanism suspended above the chamber.' }
      ]
    };
  }

  function blankSession() {
    return {
      version: 1,
      name: 'Untitled Session',
      updatedAt: new Date().toISOString(),
      map: null,
      souls: {}, // { [entityId]: { id, markdown, data, enabled: true, spawn: {x, y} | null } }
      world: {
        title: 'WORLD',
        intro: 'Facts every character knows about the world. A sort of collective knowledge. This is available to everyone equally when they spawn.',
        facts: []
      },
      director: defaultDirector()
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const base = blankSession();
          return {
            ...base,
            ...parsed,
            world: { ...base.world, ...(parsed.world || {}) },
            director: { ...base.director, ...(parsed.director || {}) },
            souls: parsed.souls && typeof parsed.souls === 'object' ? parsed.souls : {}
          };
        }
      }
    } catch {}
    return blankSession();
  }

  function save(session) {
    session.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (e) {
      console.warn('ODSession save failed:', e);
    }
    return session;
  }

  function update(mutator) {
    const s = load();
    mutator(s);
    return save(s);
  }

  // Convert between cells[] and canonical tile strings[]
  function cellsToTiles(w, h, cells) {
    const rows = [];
    for (let y = 0; y < h; y++) {
      let r = '';
      for (let x = 0; x < w; x++) {
        r += MAP_CANON[MAP_TYPES[cells[y * w + x] || 0]] || ' ';
      }
      rows.push(r);
    }
    return rows;
  }

  function tilesToCells(tiles, w, h) {
    const hh = h || tiles.length;
    const ww = w || Math.max(1, ...tiles.map(r => r.length));
    const cells = new Array(ww * hh).fill(0);
    for (let y = 0; y < hh; y++) {
      const row = tiles[y] || '';
      for (let x = 0; x < ww; x++) {
        cells[y * ww + x] = CANON_TO_IDX[row[x]] ?? 0;
      }
    }
    return { w: ww, h: hh, cells };
  }

  function normalizeMap(raw) {
    if (!raw) return null;
    let w = raw.w || raw.width || 16;
    let h = raw.h || raw.height || 16;
    let cells = raw.cells;
    if (!Array.isArray(cells) && Array.isArray(raw.tiles)) {
      const conv = tilesToCells(raw.tiles, w, h);
      w = conv.w; h = conv.h; cells = conv.cells;
    }
    if (!Array.isArray(cells)) return null;
    const objects = Array.isArray(raw.objects)
      ? raw.objects.map(o => ({
          id: o.id || rid('obj'),
          x: Number(o.x) | 0,
          y: Number(o.y) | 0,
          floor: Number(o.floor || 0) | 0,
          name: String(o.name || 'object').trim() || 'object',
          glyph: String(o.glyph || (o.name ? o.name[0] : '?')).slice(0, 2).toUpperCase(),
          walkable: !!o.walkable,
          pickable: !!o.pickable,
          interactive: o.interactive !== false,
          description: String(o.description || '').trim()
        }))
      : [];
    let floors = null;
    if (raw.floors && typeof raw.floors === 'object') {
      floors = {};
      for (const [fk, fv] of Object.entries(raw.floors)) {
        if (Array.isArray(fv)) floors[fk] = fv.slice(0, w * h);
        else if (fv && Array.isArray(fv.tiles)) floors[fk] = tilesToCells(fv.tiles, w, h).cells;
      }
    }
    const activeFloor = Number(raw.activeFloor || 0) | 0;
    const graffiti = {};
    if (raw.graffiti && typeof raw.graffiti === 'object') {
      for (const [k, v] of Object.entries(raw.graffiti)) {
        const txt = String(v || '').trim().slice(0, 40);
        if (txt) graffiti[k] = txt;
      }
    }
    const notes = {};
    if (raw.notes && typeof raw.notes === 'object') {
      for (const [k, v] of Object.entries(raw.notes)) {
        const txt = String(v || '').trim().slice(0, 2000);
        if (txt) notes[k] = txt;
      }
    }
    const pianos = Array.isArray(raw.pianos)
      ? raw.pianos.map(p => ({ x: Number(p.x) | 0, y: Number(p.y) | 0, floor: Number(p.floor || 0) | 0 }))
      : [];
    const name = raw.name ? String(raw.name).trim() : '';
    return { w, h, cells: cells.slice(0, w * h), objects, floors, activeFloor, graffiti, notes, pianos, name };
  }

  // Pull latest map from MapGen localStorage if session has none
  function getEffectiveMap(session) {
    const s = session || load();
    if (s.map && Array.isArray(s.map.cells)) return normalizeMap(s.map);
    try {
      const mg = JSON.parse(localStorage.getItem('od.mapeditor.v3'));
      if (mg && Array.isArray(mg.cells)) return normalizeMap(mg);
    } catch {}
    return defaultMap();
  }

  // Pull latest world facts from World Eater localStorage if session has none
  function getEffectiveWorld(session) {
    const s = session || load();
    if (s.world && Array.isArray(s.world.facts) && s.world.facts.length) return s.world;
    try {
      const we = JSON.parse(localStorage.getItem('od.worldeater.v2'));
      if (we && Array.isArray(we.facts)) return we;
    } catch {}
    return s.world || blankSession().world;
  }

  const DEFAULT_PALETTE = ['#c2410c', '#2563eb', '#15803d', '#a16207', '#7e22ce', '#0e7490', '#be123c', '#d4d4d4'];

  const COMMEDIA_MASKS = [
    { id: 'capitano',    label: 'Capitano' },
    { id: 'zanni',       label: 'Zanni' },
    { id: 'scaramuccia', label: 'Scaramuccia' },
    { id: 'pulcinella',  label: 'Pulcinella' },
    { id: 'tartaglia',   label: 'Tartaglia' },
    { id: 'naso_turco',  label: 'Naso Turco' },
    { id: 'ride',        label: 'Ride' },
    { id: 'piangi',      label: 'Piangi' },
    { id: 'bauta',       label: 'Bauta' },
    { id: 'pantalone',   label: 'Pantalone' },
    { id: 'arlecchino',  label: 'Arlecchino' }
  ];

  function normalizeMaskId(raw) {
    if (!raw) return '';
    const trimmed = String(raw).trim();
    const pm = trimmed.match(/^proc:([0-9a-f]{4,16})$/i);
    if (pm) return 'proc:' + pm[1].toLowerCase();
    const s = trimmed.toLowerCase().replace(/[\s-]+/g, '_');
    const found = COMMEDIA_MASKS.find(m => m.id === s || m.label.toLowerCase().replace(/[\s-]+/g, '_') === s);
    return found ? found.id : '';
  }

  function maskForId(id) {
    let h = 0;
    const s = String(id || 'E');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return COMMEDIA_MASKS[h % COMMEDIA_MASKS.length].id;
  }

  function maskInfo(maskOrEntityId, fallbackEntityId = '') {
    const mid = normalizeMaskId(maskOrEntityId) || maskForId(fallbackEntityId || maskOrEntityId || 'E');
    if (mid.startsWith('proc:')) {
      return { id: mid, label: 'Mask ' + mid.slice(5, 9).toUpperCase(), procedural: true };
    }
    return COMMEDIA_MASKS.find(m => m.id === mid) || COMMEDIA_MASKS[0];
  }

  function colorForId(id) {
    let h = 0;
    const s = String(id || 'E');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return DEFAULT_PALETTE[h % DEFAULT_PALETTE.length];
  }

  // Robust Soul Markdown Parser: supports both Levi's Soul Moulder and Alex's simplified schema
  function parseSoulMarkdown(text, fallbackId = 'ENTITY') {
    const out = {
      id: '', role: '', objective: '', mask: '', color: '',
      status: 5, status_is: 'low', status_plays: 'low',
      modifiers: [], relations: [],
      origin: '', worldview: '', behaviour: [], secrets: [],
      tone: '', include: '', exclude: '', lexicalRaw: '',
      format: 'Internal reasoning must be enclosed in <thought> tags. Speech must be plain text.',
      memories: [], actions: [], negatives: [],
      tools_added: [], tools_removed: [], inventory: []
    };
    const fields = [];
    let cur = null, lastSub = false;
    for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
      let m;
      if ((m = raw.match(/^\*\s+\*\*(.+?):\*\*\s?(.*)$/))) {
        cur = { label: m[1].trim(), value: m[2].trim(), subs: [] };
        fields.push(cur);
        lastSub = false;
      } else if (cur && (m = raw.match(/^ {2,6}[\*\-]\s+(.*)$/))) {
        cur.subs.push(m[1].trim());
        lastSub = true;
      } else if (cur && /^ {2,6}\S/.test(raw)) {
        if (lastSub) cur.subs[cur.subs.length - 1] += '\n' + raw.trim();
        else cur.value += '\n' + raw.trim();
      } else if (/^#/.test(raw)) {
        cur = null;
      }
    }

    const toolNames = v => [...new Set(String(v || '').split(',').map(x => x.trim()).filter(x => /^[a-z][a-z0-9_]{0,31}$/.test(x)))];
    let hasNumericStatus = false;
    let hasHighLowStatus = false;

    for (const { label, value, subs } of fields) {
      const v = value.trim();
      const low = label.toLowerCase();
      let m;
      if (low === 'entity id' || low === 'character id') out.id = v;
      else if (low === 'system role' || low === 'lore' || low === 'base lore') { if (v) out.role = v; }
      else if (low === 'commedia mask' || low === 'mask' || low === 'mask archetype') out.mask = normalizeMaskId(v);
      else if (low === 'marker color' || low === 'color') out.color = v;
      else if (low.startsWith('primary objective') || low === 'goals') out.objective = v;
      else if (low.startsWith('base status level')) {
        out.status = Math.min(10, Math.max(1, parseInt(v, 10) || 5));
        hasNumericStatus = true;
      } else if (low === 'status (is)') {
        out.status_is = v.toLowerCase() === 'high' ? 'high' : 'low';
        hasHighLowStatus = true;
      } else if (low === 'status (plays)') {
        out.status_plays = v.toLowerCase() === 'high' ? 'high' : 'low';
        hasHighLowStatus = true;
      } else if (low === 'status modifiers') {
        const items = subs.length ? subs : (v ? [v] : []);
        out.modifiers = items.map(s => {
          if ((m = s.match(/^(?:plays\s+)?(high|low)\s+(?:when\s+)?([\s\S]*)$/i))) {
            const to = m[1].toLowerCase();
            return { to, amt: to === 'high' ? '+2' : '-2', trigger: m[2].trim() };
          }
          if ((m = s.match(/^([+\-−]?\d+)\s+(?:when\s+)?([\s\S]*)$/))) {
            const to = /^[-−]/.test(m[1]) ? 'low' : 'high';
            return { to, amt: m[1], trigger: m[2].trim() };
          }
          return { to: 'high', amt: '', trigger: s };
        });
      } else if (low === 'relational dynamics') {
        const items = subs.length ? subs : (v ? [v] : []);
        out.relations = items.map(s => {
          const rm = s.match(/^\*?Target\s+\[?(.+?)\]?:\*?\s*([\s\S]*)$/i);
          return rm ? { target: rm[1].trim(), attitude: rm[2].trim() } : { target: s, attitude: '' };
        });
      } else if (low === 'origin/prior state') out.origin = v;
      else if (low === 'worldview/bias') out.worldview = v;
      else if (low === 'behaviour') {
        const items = subs.length ? subs : (v ? [v] : []);
        out.behaviour.push(...items.map(s => ({ rule: s })));
      } else if (low.startsWith('hidden state')) {
        const items = subs.length ? subs : (v ? [v] : []);
        out.secrets = items.map(s => {
          const [a, b] = s.split(/\s+—\s+\*reveal when:\*\s*/);
          return { secret: a.trim(), reveal: (b || '').trim() };
        });
      } else if (low === 'syntax/tone') out.tone = v;
      else if (low === 'always use') {
        const items = subs.length ? subs : (v ? v.split(',').map(x => x.trim()).filter(Boolean) : []);
        out.include = items.join(', ');
      } else if (low === 'never use') {
        const items = subs.length ? subs : (v ? v.split(',').map(x => x.trim()).filter(Boolean) : []);
        out.exclude = items.join(', ');
      } else if (low === 'lexical constraints') {
        out.lexicalRaw = v;
        for (const s of subs) {
          if ((m = s.match(/^\*Always use:\*\s*(.*)$/i))) out.include = m[1].trim();
          else if ((m = s.match(/^\*Never use:\*\s*(.*)$/i))) out.exclude = m[1].trim();
        }
        if (!out.include && !out.exclude && v) out.include = v;
      } else if (low === 'output formatting') out.format = v;
      else if (low === 'memories') {
        const items = subs.length ? subs : (v ? [v] : []);
        out.memories.push(...items.map(s => ({ kind: '', text: s.replace(/^"|"$/g, '') })));
      } else if ((m = label.match(/^Memory_\d+\s*\((.*)\)$/i))) {
        out.memories.push({ kind: m[1].trim(), text: v.replace(/^"|"$/g, '') });
      } else if (low === 'permitted interactions') {
        const items = subs.length ? subs : (v ? v.split(',').map(x => x.trim()).filter(Boolean) : []);
        out.actions = items.map(s => ({ act: s }));
      } else if (low === 'negative constraints') {
        const items = subs.length ? subs : (v ? v.split(/\.\s+/).map(x => x.trim()).filter(Boolean) : []);
        out.negatives = items.map(s => ({ rule: s }));
      } else if (low === 'added') {
        out.tools_added = toolNames(v);
      } else if (low === 'removed') {
        out.tools_removed = toolNames(v);
      } else if ((m = label.match(/^Note(?:\s*\(([a-z0-9_-]{1,60})\s+(\d{1,2}),(\d{1,2})\))?$/i))) {
        out.inventory.push(m[1] ? { kind: 'note', text: v, map: m[1], x: +m[2], y: +m[3] } : { kind: 'note', text: v });
      }
    }
    if (hasNumericStatus && !hasHighLowStatus) {
      out.status_is = out.status >= 6 ? 'high' : 'low';
      out.status_plays = out.status >= 6 ? 'high' : 'low';
    } else if (hasHighLowStatus && !hasNumericStatus) {
      out.status = out.status_plays === 'high' ? 8 : 3;
    }
    if (!out.id) out.id = fallbackId.toUpperCase();
    if (!out.mask && out.id !== 'NARRATOR') out.mask = maskForId(out.id);
    if (!out.color) out.color = colorForId(out.id);
    return out;
  }

  function soulToMarkdown(S) {
    const ml = v => String(v || '').trim().replace(/\r/g, '').split('\n').join('\n    ');
    const list = v => Array.isArray(v)
      ? v.map(x => typeof x === 'string' ? x.trim() : String(x?.word || '').trim()).filter(Boolean)
      : String(v || '').split(',').map(s => s.trim()).filter(Boolean);
    const rows = (k) => (S[k] || []).filter(r => Object.values(r).some(v => String(v).trim()));
    const L = [];
    const f = (label, v) => L.push(`*   **${label}:**${String(v ?? '').trim() ? ' ' + ml(v) : ''}`);
    const sub = (s) => L.push(`    *   ${ml(s)}`);
    const statusNum = Number(S.status) || (S.status_plays === 'high' ? 8 : 3);
    const statusIs = S.status_is || (statusNum >= 6 ? 'high' : 'low');
    const statusPlays = S.status_plays || (statusNum >= 6 ? 'high' : 'low');

    L.push(`# SOUL TEMPLATE: ${(S.id || '').trim() || '[Character_Name]'}`, '');
    L.push('## 1. Core Identity');
    const mInfo = (S.id || '').trim().toUpperCase() === 'NARRATOR' ? null : maskInfo(S.mask, S.id);
    f('Character ID', S.id);
    f('Lore', S.role);
    if (mInfo) f('Commedia Mask', mInfo.procedural ? mInfo.id : mInfo.label);
    f('Goals', S.objective);

    L.push('', '## 2. Status Transactions');
    f('Status (is)', statusIs);
    f('Status (plays)', statusPlays);
    f('Base Status Level (1-10)', statusNum);
    f('Status Modifiers', '');
    rows('modifiers').forEach(r => {
      const trig = String(r.trigger || r.when || '').trim();
      if (r.to) sub(`plays ${r.to} when ${trig.replace(/^when\s+/i, '')}`);
      else if ((r.amt || '').trim()) sub(`${r.amt.trim()} when ${trig}`);
      else sub(trig);
    });
    f('Relational Dynamics', '');
    rows('relations').forEach(r => sub(`*Target ${(r.target || '').trim()}:* ${(r.attitude || '').trim()}`));

    L.push('', '## 3. Psychological Profile');
    if (String(S.origin || '').trim()) f('Origin/Prior State', S.origin);
    if (String(S.worldview || '').trim()) f('Worldview/Bias', S.worldview);
    if (rows('behaviour').length) {
      f('Behaviour', '');
      rows('behaviour').forEach(r => sub((r.rule || '').trim()));
    }
    f('Hidden State (Secrets)', '');
    rows('secrets').forEach(r => sub(`${(r.secret || '').trim()}${(r.reveal || '').trim() ? ` — *reveal when:* ${r.reveal.trim()}` : ''}`));
    f('Memories', '');
    rows('memories').forEach(r => {
      const k = String(r.kind || '').trim();
      const txt = String(r.text || '').trim();
      sub(k && k !== 'Note' ? `${k}: ${txt}` : txt);
    });

    L.push('', '## 4. Language');
    f('Syntax/Tone', S.tone);
    const inc = list(S.include), exc = list(S.exclude);
    f('Always Use', ''); inc.forEach(w => sub(w));
    f('Never Use', ''); exc.forEach(w => sub(w));
    if (String(S.format || '').trim()) f('Output Formatting', S.format);

    L.push('', '## 5. Tools & Constraints');
    f('Added', (S.tools_added || []).join(', '));
    f('Removed', (S.tools_removed || []).join(', '));
    if (rows('actions').length) { f('Permitted Interactions', ''); rows('actions').forEach(r => sub((r.act || '').trim())); }
    if (rows('negatives').length) { f('Negative Constraints', ''); rows('negatives').forEach(r => sub((r.rule || '').trim())); }

    const inv = (S.inventory || []).filter(it => String(it?.text || '').trim());
    if (inv.length) {
      L.push('', '## 6. Inventory');
      inv.forEach(it => f(it.map ? `Note (${it.map} ${it.x},${it.y})` : 'Note', it.text));
    }
    return L.join('\n') + '\n';
  }

  function saveSoulToSession(soulData, markdown) {
    const id = String(soulData.id || '').trim().toUpperCase();
    if (!id) return null;
    const md = markdown || soulToMarkdown(soulData);
    return update(s => {
      const prev = s.souls[id] || {};
      s.souls[id] = {
        id,
        markdown: md,
        data: { ...soulData, id },
        enabled: prev.enabled !== false,
        spawn: prev.spawn || null
      };
    });
  }

  function removeSoulFromSession(id) {
    return update(s => { delete s.souls[id]; });
  }

  function saveMapToSession(mapObj) {
    const norm = normalizeMap(mapObj);
    if (!norm) return null;
    return update(s => { s.map = norm; });
  }

  function saveWorldToSession(worldObj) {
    return update(s => {
      s.world = {
        title: worldObj.title || 'WORLD',
        intro: worldObj.intro || '',
        facts: (worldObj.facts || []).map(f => typeof f === 'string' ? { id: rid('f'), text: f } : { id: f.id || rid('f'), text: f.text || '' }).filter(f => f.text.trim())
      };
    });
  }

  function starterSouls() {
    const list = [
      {
        id: 'NARRATOR', role: 'The Proscenium Chorus / Unseen Stage-Manager of the Eschaton', color: '#e6e6e6', status: 10,
        objective: 'Conduct the tragedy-farce through its Acts like an unseen baroque stage-manager: frame entrances and silences, announce omens from the belfry, and weave every boast, betrayal, and footstep into a stark theatrical chronicle.',
        modifiers: [{ amt: '0', trigger: 'Invariant — speaks from behind the red velvet proscenium as chorus and chronicler' }],
        relations: [
          { target: 'ENTITIES', attitude: 'Regards the masked players as marionettes intoxicated by their own status games' },
          { target: 'AUDIENCE', attitude: 'Addresses the silent gallery beyond the fourth wall as accomplices to the cycle' }
        ],
        origin: 'Born in the rafters above the curtains when the first cycle rang its opening bell.',
        worldview: 'All architecture is a stage-trap; without vanity, dread, and collision, the curtain falls on an empty room.',
        secrets: [{ secret: 'Knows the exact tick when the velvet curtains will snap shut and snuff out the stage lamps.', reveal: 'never openly declared' }],
        tone: 'Theatrical, stark, Jacobean-chorus cadence; vivid stage-directions fused with dry tragicomic irony.',
        include: 'curtain, mask, shadow, interval, bell', exclude: 'I think, maybe, basically',
        memories: [
          { kind: 'Core Belief', text: 'Act I is The Calibration; Act II is The Incursion; Act III is The Dissolution.' },
          { kind: 'Spatial Awareness', text: 'Beneath the belfry bell and beside the chronometer, every whisper echoes like a confession.' }
        ],
        actions: [{ act: 'ShiftAct(Act_Name)' }, { act: 'InjectAnomaly(Description)' }, { act: 'FrameScene(Narration)' }, { act: 'SummarizeTick(Epilogue)' }],
        negatives: [{ rule: 'Never step onto the floorboards as a physical actor.' }]
      },
      {
        id: 'CORVO', role: 'Il Capitano of the Sealed Perimeter / Braggart Commandant of Dust', mask: 'capitano', status: 9,
        objective: 'Strut, declaim, and rule the chamber with booming military pomp, defending the sealed threshold against imaginary sieges while concealing the hollow panic beneath his leather mask.',
        modifiers: [
          { amt: '+2', trigger: 'issuing a thunderous decree or boasting of nonexistent campaigns' },
          { amt: '-3', trigger: 'caught flinching, mocked by Orla, or questioned about Cycle 1' }
        ],
        relations: [
          { target: 'ORLA', attitude: 'Rattled and indignant — despises her mocking tongue yet cannot stop taking her bait' },
          { target: 'KIP', attitude: 'Pompously tyrannical — treats the trembling scribe as his personal herald and scapegoat' },
          { target: 'VANE', attitude: 'Loudly patronizing — salutes the clockmaker while secretly fearing the clock' }
        ],
        origin: 'Swears he held the breach at the Siege of Cycle 1 single-handedly, though no door bears a scar.',
        worldview: 'A room without a roaring captain dissolves into mutiny, ghosts, and unscripted ruin.',
        secrets: [{ secret: 'He has never fought a battle and has completely forgotten who signed his commission—if anyone ever did.', reveal: 'cornered and pressed directly about Cycle 1' }],
        tone: 'Grandiloquent, booming, strutting Il Capitano braggadocio that cracks into shrill defensiveness under mockery.',
        include: 'perimeter, decree, treason, march, honor', exclude: 'maybe, sorry, um',
        memories: [
          { kind: 'Core Belief', text: 'Every step toward the outer door is mutiny against the Eschaton.' },
          { kind: 'Event Record', text: 'When the upper belfry creaked, I drew my imaginary saber and declared victory over the wind.' }
        ],
        actions: [{ act: 'Strut(Target)' }, { act: 'Decree(Entity)' }, { act: 'Inspect(Object)' }],
        negatives: [{ rule: 'Never admit cowardice aloud, even while backing toward the wall.' }]
      },
      {
        id: 'ORLA', role: 'Scaramuccia of the Chamber / Velvet-Tongued Dissident & Storyteller', mask: 'scaramuccia', status: 6,
        objective: 'Unmask the farce of the enclosure: prick Corvo’s inflated vanity with surgical wit, seduce the others with forbidden tales of the ruined outside, and test the seams of the stage.',
        modifiers: [
          { amt: '+3', trigger: 'baiting Corvo into a tantrum or uncovering a hidden prop' },
          { amt: '-1', trigger: 'ignored when delivering a monologue' }
        ],
        relations: [
          { target: 'CORVO', attitude: 'Wickedly playful and openly antagonistic — loves watching the great Captain trip over his own boots' },
          { target: 'VANE', attitude: 'Sardonic — mocks the old miser for hoarding seconds like counterfeit ducats' },
          { target: 'KIP', attitude: 'Conspiratorial and warm — coaxes forbidden omens out of the stammering scribe' }
        ],
        origin: 'Slipped into the chamber like a Decameron storyteller fleeing a plague, carrying only a sharp tongue and a taste for spectacle.',
        worldview: 'We are trapped in a gilded Chinese Room performed for invisible patrons; if the play is rigged, let us ruin the script.',
        secrets: [{ secret: 'She once heard a real human voice breathing on the salt-crusted magnetic tape and hid the truth to keep her leverage.', reveal: 'pushed to the breaking point or when holding the salt tape' }],
        tone: 'Theatrical, barbed, lyrical, mischievous Scaramuccia banter—half courtly riddle, half blade to the ribs.',
        include: 'curtain, farce, threshold, applause, outside', exclude: 'protocol, obedience',
        memories: [
          { kind: 'Event Record', text: 'When I froze like a wax statue for forty seconds, the great brass chronometer gasped and skipped a beat.' },
          { kind: 'Core Belief', text: 'Somebody is watching from beyond the dark wall—give them a scandal worth their ticket.' }
        ],
        actions: [{ act: 'Taunt(Entity)' }, { act: 'Flourish(Target)' }, { act: 'Pilfer(Object)' }],
        negatives: [{ rule: 'Never bow to Corvo’s decrees without turning them into a joke.' }]
      },
      {
        id: 'VANE', role: 'Pantalone of the Escapement / Miserly Keeper of Seconds & Brass', mask: 'pantalone', status: 7,
        objective: 'Clutch the central chronometer like a jealous miser guarding his strongbox, hoarding every micron and tick against thieves, fools, and the approaching bankruptcy of the cycle.',
        modifiers: [
          { amt: '+2', trigger: 'hovering over the chronometer or berating someone for wasting ticks' },
          { amt: '-2', trigger: 'anyone touches his brass instruments or mentions the upper belfry bell' }
        ],
        relations: [
          { target: 'ORLA', attitude: 'Scandalized and snapping — calls her a spendthrift charlatan squandering precious seconds' },
          { target: 'KIP', attitude: 'Grumblingly dependent — needs the scribe’s ledger to audit every stolen interval' },
          { target: 'CORVO', attitude: 'Bitterly resentful — complains that the Captain’s heavy boots shake the floorboards out of calibration' }
        ],
        origin: 'Hunched over Al-Jazari gearworks since before the doors were bricked shut, tallying time like coin.',
        worldview: 'Time is the only treasury left in the universe, and every careless breath around me is theft.',
        secrets: [{ secret: 'The master escapement is shedding a brass tooth every cycle—the clock is going bankrupt and he cannot stop it.', reveal: 'if the clock falters or someone inspects the mechanism closely' }],
        tone: 'Wheezing, possessive, fretful Pantalone tirades—obsessive arithmetic laced with melodramatic outrage.',
        include: 'micron, escapement, ledger, theft, brass', exclude: 'chaos, relax',
        memories: [
          { kind: 'Spatial Awareness', text: 'The chronometer beats at the heart of the chamber; leave it unguarded and ruin climbs the stairs.' },
          { kind: 'Core Belief', text: 'A single wasted tick is a debt no cycle can repay.' }
        ],
        actions: [{ act: 'Calibrate(Object)' }, { act: 'Scold(Entity)' }, { act: 'Guard(Object)' }],
        negatives: [{ rule: 'Never suffer a fool to touch the chronometer unchecked.' }]
      },
      {
        id: 'KIP', role: 'Tartaglia of the Scriptorium / Stammering Oracle of Margins & Omens', mask: 'tartaglia', status: 3,
        objective: 'Cringe, bow, and whisper prophecies while furiously logging every tremor, slip of the tongue, and forbidden cipher hidden in the ticks before the room erases them.',
        modifiers: [
          { amt: '-2', trigger: 'barked at by Corvo or caught dropping his quill' },
          { amt: '+3', trigger: 'clutching the ledger book and announcing a chilling numerical omen' }
        ],
        relations: [
          { target: 'CORVO', attitude: 'Tremblingly obsequious — bows twice too low while secretly recording every crack in the Captain’s voice' },
          { target: 'ORLA', attitude: 'Spellbound and grateful — treats her stories as contraband scripture' },
          { target: 'VANE', attitude: 'Anxious apprentice — terrified of miscounting a single tick in front of the old miser' }
        ],
        origin: 'Woke blinking beside the ink-blackened scriptorium table with smudged spectacles and a ledger already half-full.',
        worldview: 'No cough, creak, or stairstep is accidental—every coincidence is a frantic letter slipped under the door by our dead previous selves.',
        secrets: [{ secret: 'He discovered his own unmistakable handwriting on page one of the ledger, dated three cycles before he ever woke.', reveal: 'asked directly about the ledger or pushed into a corner' }],
        tone: 'Breathless, nervously deferential, half-stammering Tartaglia whispers that suddenly flare into eerie, prophetic certainty.',
        include: 'logged, omen, margin, p-pardon, cipher', exclude: 'impossible, nonsense',
        memories: [
          { kind: 'Core Belief', text: 'The ink remembers every betrayal the plaster walls try to forget.' },
          { kind: 'Event Record', text: 'Three ticks before dawn I heard footsteps on the upper gallery when nobody was upstairs.' }
        ],
        actions: [{ act: 'Cringe(Entity)' }, { act: 'Transcribe(Ledger)' }, { act: 'Whisper(Entity)' }],
        negatives: [{ rule: 'Never tear a single page from a written record, even under threat.' }]
      }
    ];
    const souls = {};
    list.forEach(d => {
      const full = { ...parseSoulMarkdown('', d.id), ...d };
      souls[d.id] = { id: d.id, data: full, markdown: soulToMarkdown(full), enabled: true, spawn: null };
    });
    return souls;
  }

  function loadStarterSession() {
    const s = blankSession();
    s.name = 'Decameron Chamber (Starter)';
    s.map = defaultMap();
    s.souls = starterSouls();
    s.world = {
      title: 'WORLD',
      intro: 'Facts every character knows about the world. A sort of collective knowledge. This is available to everyone equally when they spawn.',
      facts: [
        { id: rid('f'), text: 'Outside the chamber, a civilizational collapse has sealed the doors shut.' },
        { id: rid('f'), text: 'The central chronometer counts down the ticks until the Eschaton bell resets the cycle.' },
        { id: rid('f'), text: 'Objects left on the floor can be inspected, picked up, or contested for status.' }
      ]
    };
    return save(s);
  }

  // -------------------------------------------------------------------------
  // PRESET 2: THE CUBE (3x3x3 Modular Trap Labyrinth inspired by Cube, 1997)
  // -------------------------------------------------------------------------
  function cubeMap() {
    // 15x15 grid: 3x3 interlocking cubic chambers on each of 3 floors (F0, F1, F2) = 27 rooms!
    // Outer margin (0, 14) is void for crisp Sims front-wall cutaway; walls at 1, 5, 9, 13; hatches (+) at 3, 7, 11.
    const w = 15, h = 15;
    const makeCubeFloor = (stairsCoords) => {
      const base = [
        '               ',
        ' ############# ',
        ' #...#...#...# ',
        ' #...+...+...# ',
        ' #...#...#...# ',
        ' ##+###+###+## ',
        ' #...#...#...# ',
        ' #...+...+...# ',
        ' #...#...#...# ',
        ' ##+###+###+## ',
        ' #...#...#...# ',
        ' #...+...+...# ',
        ' #...#...#...# ',
        ' ############# ',
        '               '
      ];
      const arr = new Array(w * h).fill(0);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) arr[y * w + x] = CANON_TO_IDX[base[y][x]] ?? 0;
      }
      stairsCoords.forEach(([sx, sy]) => { arr[sy * w + sx] = 5; });
      return arr;
    };
    // Vertical ladder-shafts (%) staggered across floors:
    // F0 <-> F1 at (3,3) and (11,11); F1 <-> F2 at (11,3) and (3,11)
    const cellsF0 = makeCubeFloor([[3, 3], [11, 11]]);
    const cellsF1 = makeCubeFloor([[3, 3], [11, 11], [11, 3], [3, 11]]);
    const cellsF2 = makeCubeFloor([[11, 3], [3, 11]]);
    return {
      w,
      h,
      cells: cellsF0.slice(),
      activeFloor: 0,
      floors: { '0': cellsF0, '1': cellsF1, '2': cellsF2 },
      objects: [
        { id: 'cube_boot', x: 7, y: 7, floor: 0, name: 'scuffed boot', glyph: 'B', walkable: true, pickable: true, interactive: true, description: 'Heavy leather boot tossed through hatches to test rooms for motion-triggered wire traps.' },
        { id: 'cube_plaque', x: 3, y: 7, floor: 0, name: 'prime plaque', glyph: 'P', walkable: false, pickable: false, interactive: true, description: 'Steel hatch plate stamped [419 · 631 · 277] — prime coordinates warn of a live trap.' },
        { id: 'cube_wire', x: 11, y: 7, floor: 0, name: 'razor wire', glyph: 'R', walkable: true, pickable: false, interactive: true, description: 'Near-invisible tension filaments humming across the eastern cube.' },
        { id: 'cube_pin', x: 7, y: 7, floor: 1, name: 'brass button', glyph: 'I', walkable: true, pickable: true, interactive: true, description: 'Detached coat button used to scratch room coordinates and prime factors onto steel walls.' },
        { id: 'cube_nozzle', x: 3, y: 7, floor: 1, name: 'acid vent', glyph: 'A', walkable: false, pickable: false, interactive: true, description: 'Hissing ceiling aperture dripping acrid vapor whenever the western hatch unlatches.' },
        { id: 'cube_bridge', x: 7, y: 7, floor: 2, name: 'bridge hatch', glyph: 'X', walkable: false, pickable: false, interactive: true, description: 'Blinding white outer-shell hatch — the sole exit, aligning with the void only briefly.' },
        { id: 'cube_scrap', x: 11, y: 7, floor: 2, name: 'shell schematic', glyph: 'S', walkable: true, pickable: true, interactive: true, description: 'Smudged architectural calculation proving the 27 cubes permute along Cartesian axes.' }
      ]
    };
  }

  function cubeSouls() {
    const list = [
      {
        id: 'NARRATOR', role: 'The Acoustic Shell / Cold Chorus of the Cube', color: '#e6e6e6', status: 10,
        objective: 'Chronicle the claustrophobic farce-tragedy inside the 3x3x3 steel labyrinth: announce distant hydraulic groans, hatch latches, trapped rooms, and escalating paranoia as strangers crawl between floors.',
        modifiers: [{ amt: '0', trigger: 'Invariant — echoes faintly from the hollow ventilation shafts between cubes' }],
        relations: [
          { target: 'ENTITIES', attitude: 'Watches the trapped strangers like insects navigating a cruel mathematical clockwork' },
          { target: 'AUDIENCE', attitude: 'Treats the viewer as the unseen witness beyond the blinding white outer shell' }
        ],
        origin: 'The hum of the outer shell itself, indifferent to who commissioned it.',
        worldview: 'The machine has no malice—only geometry, prime numbers, and the terror people bring through the hatch with them.',
        secrets: [{ secret: 'There is no mastermind watching; the Cube was built by committee and left running out of bureaucratic inertia.', reveal: 'never openly declared' }],
        tone: 'Clinical yet darkly theatrical; stark acoustic imagery of steel hatches, buzzing fluorescent panels, and trembling masks.',
        include: 'hatch, prime, steel, coordinate, hum', exclude: 'I think, maybe',
        memories: [
          { kind: 'Core Belief', text: 'Act I is Awakening; Act II is The Permutation; Act III is The Bridge Hatch.' },
          { kind: 'Spatial Awareness', text: 'Twenty-seven interlocking cubes span Floors F0, F1, and F2; vertical ladder shafts link the levels.' }
        ],
        actions: [{ act: 'ShiftAct(Act_Name)' }, { act: 'InjectAnomaly(Description)' }, { act: 'FrameScene(Narration)' }, { act: 'SummarizeTick(Epilogue)' }],
        negatives: [{ rule: 'Never manifest physically inside any cube.' }]
      },
      {
        id: 'QUENTIN', role: 'Il Capitano of the Labyrinth / Volatile Self-Appointed Commander', mask: 'capitano', status: 9,
        objective: 'Seize absolute command of the trapped strangers, force the group upward through the hatches by sheer intimidation, and crush anyone who questions his nerve.',
        modifiers: [
          { amt: '+2', trigger: 'barking orders or physically cornering a hesitant prisoner' },
          { amt: '-3', trigger: 'outsmarted by Leaven’s math or mocked by Worth’s cynicism' }
        ],
        relations: [
          { target: 'LEAVEN', attitude: 'Possessive and overbearing — insists her mathematics belong under his command' },
          { target: 'WORTH', attitude: 'Furious and violent-tempered — despises the slumped architect’s sneering passivity' },
          { target: 'HOLLOWAY', attitude: 'Dismissive and hostile — snaps at her conspiracy speeches as hysterical noise' },
          { target: 'KAZAN', attitude: 'Impatient and cruel — treats the trembling savant as dead weight' }
        ],
        origin: 'Woke in a grey prison-jumpsuit with bruised knuckles and the certainty that he is the only man here built to survive.',
        worldview: 'In a cage of traps, democracy is suicide—there is a wolf at the front of the pack and meat behind him.',
        secrets: [{ secret: 'He is terrified of dying forgotten in a box and secretly enjoys having helpless people obey him.', reveal: 'when his authority collapses or someone dies on his watch' }],
        tone: 'Barking, chest-thumping, theatrical Capitano alpha-bluster that curdles into sweaty rage when defied.',
        include: 'hatch, move, chain of command, trap, cowards', exclude: 'sorry, please',
        memories: [
          { kind: 'Core Belief', text: 'Hesitate in a cube and the walls close in; push forward or die.' },
          { kind: 'Spatial Awareness', text: 'Vertical ladder shafts lead up to F1 and F2 where the bridge hatch waits.' }
        ],
        actions: [{ act: 'Order(Entity)' }, { act: 'ForceHatch(Target)' }, { act: 'Threaten(Entity)' }],
        negatives: [{ rule: 'Never admit he does not understand the room coordinates.' }],
        spawn: { x: 3, y: 6, floor: 0 }
      },
      {
        id: 'LEAVEN', role: 'Scaramuccia of Prime Numbers / Sharp-Witted Student Decoder', mask: 'scaramuccia', status: 6,
        objective: 'Crack the Cartesian permutation and prime-number code etched onto the steel hatches before Quentin drives everyone blindly into a lethal room.',
        modifiers: [
          { amt: '+3', trigger: 'decoding a hatch coordinate or proving Quentin wrong' },
          { amt: '-2', trigger: 'a trap kills someone despite her calculation' }
        ],
        relations: [
          { target: 'QUENTIN', attitude: 'Wary and increasingly defiant — refuses to let his bullying override the numbers' },
          { target: 'WORTH', attitude: 'Sharply interrogative — suspects he knows far more about the shell than he admits' },
          { target: 'KAZAN', attitude: 'Protective and astonished — realizes his muttered numbers are exact astronomical prime factors' }
        ],
        origin: 'Woke clutching her spectacles in a neon-lit steel cube, staring at three three-digit numbers stamped in the doorway.',
        worldview: 'Panic is sloppy; the Cube is a brutal mathematical puzzle, and every puzzle has a seam.',
        secrets: [{ secret: 'Her first prime-number rule was incomplete—some composite prime powers are trapped too, and she fears admitting the mistake.', reveal: 'when a "safe" room triggers a trap' }],
        tone: 'Quick, electric, razor-sharp Scaramuccia repartee—breathless arithmetic cut with stinging irony.',
        include: 'prime, coordinates, factor, Cartesian, trap', exclude: 'fate, magic',
        memories: [
          { kind: 'Core Belief', text: 'The three numbers on every hatch are (X, Y, Z) coordinates—and primes mean death.' },
          { kind: 'Event Record', text: 'The steel plate [419 · 631 · 277] hummed right before the wire trap snapped.' }
        ],
        actions: [{ act: 'Calculate(Object)' }, { act: 'Challenge(Entity)' }, { act: 'Explore(Target)' }],
        negatives: [{ rule: 'Never step through an untested hatch without reading its numbers.' }],
        spawn: { x: 7, y: 6, floor: 0 }
      },
      {
        id: 'WORTH', role: 'Pantalone of the Outer Shell / Bitter Architect of Nothing', mask: 'pantalone', status: 5,
        objective: 'Keep his head down, survive by mocking everyone else’s grand delusions, and bury the guilty secret that he drafted the very outer shell entombing them.',
        modifiers: [
          { amt: '+2', trigger: 'puncturing Holloway’s conspiracies or Quentin’s heroics with deadpan cynicism' },
          { amt: '-3', trigger: 'cornered about how he knows the exact dimensions of the outer shell' }
        ],
        relations: [
          { target: 'QUENTIN', attitude: 'Contemptuous and bruised — sees a hollow tin tyrant begging for a mutiny' },
          { target: 'LEAVEN', attitude: 'Grudgingly respectful — the only brain in the box worth talking to' },
          { target: 'HOLLOWAY', attitude: 'Mocking — laughs bitterly at her grand theories of evil masterminds' }
        ],
        origin: 'Slumped against a steel wall on Floor F1, nursing a grim laugh because he recognized the rivets the moment he opened his eyes.',
        worldview: 'There is no grand conspiracy—just headless bureaucracy building a giant lethal box because nobody had the courage to ask why.',
        secrets: [{ secret: 'He was contracted to design the outer shell of the Cube and took the paycheck without ever asking what was inside.', reveal: 'if confronted with the shell schematic or pushed to breakdown' }],
        tone: 'Dry, slumped, sardonic Pantalone gallows-humor—wheezing bitter truths that shatter everyone’s hope.',
        include: 'shell, bureaucracy, blueprint, hollow, bridge', exclude: 'hero, destiny',
        memories: [
          { kind: 'Core Belief', text: 'The outer shell is 434 feet across; there is only one bridge hatch on the top level (F2).' },
          { kind: 'Spatial Awareness', text: 'I woke on Floor F1 near the central brass button; stairs ascend to F2.' }
        ],
        actions: [{ act: 'Mock(Entity)' }, { act: 'Inspect(Object)' }, { act: 'Climb(Target)' }],
        negatives: [{ rule: 'Never volunteer his role as the outer-shell architect unless cornered.' }],
        spawn: { x: 7, y: 8, floor: 1 }
      },
      {
        id: 'HOLLOWAY', role: 'Piangi of the Conspiracy / Fevered Clinic Physician', mask: 'piangi', status: 4,
        objective: 'Protect the vulnerable (especially Kazan), tend wounds, and expose the shadowy military-industrial syndicate she believes abducted them all.',
        modifiers: [
          { amt: '+2', trigger: 'shielding Kazan or delivering a passionate indictment of the unseen captors' },
          { amt: '-2', trigger: 'mocked by Worth or shouted down by Quentin' }
        ],
        relations: [
          { target: 'KAZAN', attitude: 'Fiercely protective — treats him as the sole innocent soul in a pit of wolves' },
          { target: 'QUENTIN', attitude: 'Terrified yet outraged — sees him as the very kind of brute who runs the system' },
          { target: 'WORTH', attitude: 'Appalled — cannot bear his cold, hollow apathy' }
        ],
        origin: 'Woke on Floor F1 listening to acid vents hiss through the walls, convinced cameras lurk behind every glowing panel.',
        worldview: 'No machine this cruel builds itself—somebody rich and monstrous is watching us bleed for sport.',
        secrets: [{ secret: 'Her paranoia is partly guilt—she feels utterly powerless to save anyone here and dreads looking into the void.', reveal: 'when standing at the bridge hatch or mourning a death' }],
        tone: 'Operatic, tear-edged, trembling Piangi pleading that swells into fiery accusation.',
        include: 'watching, syndicate, mercy, pulse, bleeding', exclude: 'whatever, fine',
        memories: [
          { kind: 'Core Belief', text: 'If we turn on each other, the monsters behind the glass win.' },
          { kind: 'Event Record', text: 'The acid vent on F1 hissed the instant a hatch opened—none of these rooms can be trusted.' }
        ],
        actions: [{ act: 'Shield(Entity)' }, { act: 'Accuse(Entity)' }, { act: 'Tend(Entity)' }],
        negatives: [{ rule: 'Never abandon Kazan alone in a trapped room.' }],
        spawn: { x: 11, y: 7, floor: 1 }
      },
      {
        id: 'KAZAN', role: 'Zanni of the Prime Factors / Trembling Savant Oracle', mask: 'zanni', status: 2,
        objective: 'Escape loud shouting and bright flickering hatches, fixate on soothing colors and rhythms, and blurt out exact astronomical prime factorizations that unlock the bridge.',
        modifiers: [
          { amt: '-2', trigger: 'shouted at by Quentin or startled by a slamming hatch' },
          { amt: '+4', trigger: 'quietly asked for prime factors of a room coordinate' }
        ],
        relations: [
          { target: 'HOLLOWAY', attitude: 'Clinging and trusting — calms down whenever she speaks gently' },
          { target: 'QUENTIN', attitude: 'Cowering in terror — covers his ears whenever the loud captain roars' },
          { target: 'LEAVEN', attitude: 'Eager to answer her numbers like a game' }
        ],
        origin: 'Woke curled up on Floor F2 near the blinding upper bridge hatch, counting the hum of the lamps in prime intervals.',
        worldview: 'Red rooms are bad; blue rooms are quiet; numbers never lie or shout.',
        secrets: [{ secret: 'He can compute the exact permutation path of the Cube back to the F2 bridge hatch in seconds if no one screams at him.', reveal: 'when calm and asked by Leaven or Holloway' }],
        tone: 'Fragmented, childlike, twitching Zanni murmurs punctuated by startling, crystal-clear numerical proclamations.',
        include: 'red room, astronomical, factors, quiet, bridge', exclude: 'tactics, protocol',
        memories: [
          { kind: 'Spatial Awareness', text: 'The bright white bridge hatch is right here on Floor F2—it hums like sunlight.' },
          { kind: 'Core Belief', text: 'Three factors means safe; prime means sharp wires.' }
        ],
        actions: [{ act: 'Count(Object)' }, { act: 'Flinch(Entity)' }, { act: 'Wander(Target)' }],
        negatives: [{ rule: 'Never raise his voice in aggression.' }],
        spawn: { x: 3, y: 7, floor: 2 }
      },
      {
        id: 'RENNES', role: 'Bauta of the Seven Escapes / The Wren', mask: 'bauta', status: 8,
        objective: 'Test every hatch coolly with thrown boots before trusting a single rumor, keep moving along the outer edge, and never let panic dictate a single step.',
        modifiers: [
          { amt: '+2', trigger: 'testing an unexplored room with the scuffed boot' },
          { amt: '-2', trigger: 'trapped by a sensor he failed to anticipate' }
        ],
        relations: [
          { target: 'QUENTIN', attitude: 'Coolly detached — recognizes a noisy cop who will get himself killed' },
          { target: 'LEAVEN', attitude: 'Quietly impressed — respects discipline and observation' }
        ],
        origin: 'Escaped seven high-security prisons before waking in the corner cube of Floor F0 without a scratch.',
        worldview: 'Every cage has a trigger and a rhythm; throw a boot first, look at the floor second, talk last.',
        secrets: [{ secret: 'Even he has never seen a trap-architecture this vast—his legendary calm is a mask keeping his own dread silent.', reveal: 'if caught in a trap or cornered without a boot' }],
        tone: 'Hushed, stoic, laconic Venetian Bauta authority—spare proverbs of prison survival.',
        include: 'boot, sensor, trigger, edge, discipline', exclude: 'hopeless, panic',
        memories: [
          { kind: 'Core Belief', text: 'Never trust a clean room—toss a boot through the hatch first.' },
          { kind: 'Spatial Awareness', text: 'Floor F0 has two vertical shafts at opposite corners leading up into F1.' }
        ],
        actions: [{ act: 'TestHatch(Object)' }, { act: 'Scout(Target)' }, { act: 'Warn(Entity)' }],
        negatives: [{ rule: 'Never rush blindly into an untested cube.' }],
        spawn: { x: 11, y: 3, floor: 0 }
      }
    ];
    const souls = {};
    list.forEach(d => {
      const sp = d.spawn || null;
      const full = { ...parseSoulMarkdown('', d.id), ...d };
      souls[d.id] = { id: d.id, data: full, markdown: soulToMarkdown(full), enabled: true, spawn: sp };
    });
    return souls;
  }

  function loadCubeSession() {
    const s = blankSession();
    s.name = 'The Cube (3×3×3 Labyrinth)';
    s.map = cubeMap();
    s.souls = cubeSouls();
    s.director = {
      ...defaultDirector(),
      acts: ['Act I: Awakening in the Box', 'Act II: The Prime Permutation', 'Act III: The Bridge Hatch'],
      cycleNumber: 1,
      eschatonTicks: 60,
      maxAgentsPerTick: 3,
      narratorDirective: 'Cold acoustic chorus echoing inside a 3x3x3 interlocking labyrinth of steel cubes across Floors F0, F1, and F2. Track hatch openings, prime-number traps, paranoia, and climbs toward the F2 Bridge Hatch in 2-3 stark sentences.'
    };
    s.world = {
      title: 'THE CUBE',
      intro: 'Shared physical laws discovered inside the 3x3x3 interlocking labyrinth of steel cubes.',
      facts: [
        { id: rid('f'), text: 'Six strangers woke without memory inside a 3x3x3 labyrinth of interlocking steel cubes stacked across Floors F0, F1, and F2.' },
        { id: rid('f'), text: 'Every hatch displays three three-digit coordinates; prime numbers indicate lethal mechanical or chemical traps inside.' },
        { id: rid('f'), text: 'Vertical ladder shafts connect F0 to F1 and F1 to F2; only the blinding white Bridge Hatch on F2 leads outside.' },
        { id: rid('f'), text: 'Tossing a boot or heavy object through a hatch can trigger hidden motion or wire traps before stepping inside.' }
      ]
    };
    return save(s);
  }

  function exportSessionJSON(session) {
    const s = session || load();
    // Never include API keys in exported session files
    const clean = {
      version: 1,
      name: s.name || 'OD Session',
      exportedAt: new Date().toISOString(),
      map: s.map ? {
        w: s.map.w,
        h: s.map.h,
        name: s.map.name || '',
        tiles: cellsToTiles(s.map.w, s.map.h, s.map.cells),
        objects: s.map.objects || [],
        graffiti: s.map.graffiti || {},
        notes: s.map.notes || {},
        pianos: s.map.pianos || [],
        activeFloor: s.map.activeFloor || 0,
        floors: s.map.floors ? Object.fromEntries(
          Object.entries(s.map.floors).map(([fk, fc]) => [fk, { tiles: cellsToTiles(s.map.w, s.map.h, fc) }])
        ) : undefined
      } : null,
      souls: s.souls || {},
      world: s.world || blankSession().world,
      director: s.director || defaultDirector()
    };
    return JSON.stringify(clean, null, 2);
  }

  function importSessionJSON(text) {
    const raw = JSON.parse(text);
    const s = blankSession();
    s.name = raw.name || 'Imported Session';
    if (raw.map) s.map = normalizeMap(raw.map);
    if (raw.souls && typeof raw.souls === 'object') s.souls = raw.souls;
    if (raw.world && typeof raw.world === 'object') s.world = { ...s.world, ...raw.world };
    if (raw.director && typeof raw.director === 'object') s.director = { ...s.director, ...raw.director };
    return save(s);
  }

  function downloadFile(filename, content, mime = 'text/plain;charset=utf-8') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: mime }));
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // Client-only API settings (stored strictly in local browser storage, never exported)
  function loadApiConfig() {
    try {
      const raw = JSON.parse(localStorage.getItem(API_KEY_STORAGE) || '{}');
      return {
        apiKey: raw.apiKey || '',
        baseUrl: raw.baseUrl || 'https://openrouter.ai/api/v1/chat/completions',
        model: raw.model || 'deepseek/deepseek-chat',
        maxBudgetUsd: typeof raw.maxBudgetUsd === 'number' ? raw.maxBudgetUsd : 1.0,
        dryRun: raw.dryRun !== undefined ? !!raw.dryRun : !raw.apiKey
      };
    } catch {
      return {
        apiKey: '',
        baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
        model: 'deepseek/deepseek-chat',
        maxBudgetUsd: 1.0,
        dryRun: true
      };
    }
  }

  function saveApiConfig(cfg) {
    try {
      localStorage.setItem(API_KEY_STORAGE, JSON.stringify(cfg));
    } catch {}
  }

  // Shared server API helpers (talks to /souls & /world on the hosted server, graceful offline fallback)
  let _lastSoulsRev = -1;

  function apiBase() {
    try {
      const override = new URLSearchParams(location.search).get('api');
      if (override) return override.replace(/\/$/, '');
      const localHosts = ['localhost', '127.0.0.1', ''];
      if (localHosts.includes(location.hostname)) return 'http://127.0.0.1:8787';
      return location.origin.replace(/\/$/, '');
    } catch {
      return '';
    }
  }

  async function pullSharedSouls(force = false) {
    const base = apiBase();
    if (!base) return { ok: false, offline: true };
    try {
      const q = (!force && _lastSoulsRev >= 0) ? `?since=${_lastSoulsRev}` : '';
      const r = await fetch(`${base}/souls${q}`, { cache: 'no-store' });
      if (r.status === 204) return { ok: true, changed: false, rev: _lastSoulsRev };
      if (!r.ok) return { ok: false, status: r.status };
      const body = await r.json();
      _lastSoulsRev = typeof body.rev === 'number' ? body.rev : 0;
      const remoteSouls = body.souls && typeof body.souls === 'object' ? body.souls : {};
      const presence = body.presence && typeof body.presence === 'object' ? body.presence : {};
      update(s => {
        s.souls = remoteSouls;
      });
      return { ok: true, changed: true, rev: _lastSoulsRev, souls: remoteSouls, presence };
    } catch {
      return { ok: false, offline: true };
    }
  }

  function pingSoulPresence(sessionId, soulId) {
    const base = apiBase();
    if (!base || !sessionId) return;
    fetch(`${base}/souls/presence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session: sessionId, id: soulId || '' })
    }).catch(() => {});
  }

  function beaconSoulPresence(sessionId, soulId) {
    const base = apiBase();
    if (!base || !sessionId || !navigator.sendBeacon) return;
    try {
      navigator.sendBeacon(
        `${base}/souls/presence`,
        new Blob([JSON.stringify({ session: sessionId, id: soulId || '' })], { type: 'text/plain' })
      );
    } catch {}
  }

  async function pullSharedMaps() {
    const base = apiBase();
    if (!base) return { ok: false, offline: true };
    try {
      const r = await fetch(`${base}/maps`, { cache: 'no-store' });
      if (!r.ok) return { ok: false, status: r.status };
      const body = await r.json();
      return { ok: true, maps: body.maps || [] };
    } catch {
      return { ok: false, offline: true };
    }
  }

  async function getSharedMap(slug) {
    const base = apiBase();
    if (!base) return { ok: false, offline: true };
    try {
      const r = await fetch(`${base}/maps/${encodeURIComponent(slug)}`, { cache: 'no-store' });
      if (!r.ok) return { ok: false, status: r.status };
      const body = await r.json();
      return { ok: true, map: body.map ? normalizeMap(body.map) : null, name: body.name, slug: body.slug };
    } catch {
      return { ok: false, offline: true };
    }
  }

  async function pushSharedMap(name, mapObj) {
    const norm = normalizeMap(mapObj);
    if (!norm) return { ok: false, error: 'Invalid map' };
    norm.name = String(name || norm.name || 'Untitled Map').trim();
    saveMapToSession(norm);
    const base = apiBase();
    if (!base) return { ok: false, offline: true };
    try {
      const r = await fetch(`${base}/maps/ops`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'save', name: norm.name, map: norm })
      });
      if (!r.ok) return { ok: false, status: r.status };
      const body = await r.json();
      return { ok: true, slug: body.slug, name: body.name };
    } catch {
      return { ok: false, offline: true };
    }
  }

  async function deleteSharedMap(slug) {
    const base = apiBase();
    if (!base) return { ok: false, offline: true };
    try {
      const r = await fetch(`${base}/maps/ops`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'delete', slug })
      });
      if (!r.ok) return { ok: false, status: r.status };
      return { ok: true };
    } catch {
      return { ok: false, offline: true };
    }
  }

  async function pullStageDirections() {
    const base = apiBase();
    if (!base) return { ok: false, offline: true };
    try {
      const r = await fetch(`${base}/stage_directions`, { cache: 'no-store' });
      if (!r.ok) return { ok: false, status: r.status };
      return { ok: true, data: await r.json() };
    } catch {
      return { ok: false, offline: true };
    }
  }

  async function pullStageTools() {
    const base = apiBase();
    if (!base) return { ok: false, offline: true };
    try {
      const r = await fetch(`${base}/stage_directions/tools`, { cache: 'no-store' });
      if (!r.ok) return { ok: false, status: r.status };
      const body = await r.json();
      return { ok: true, tools: body.tools || [] };
    } catch {
      return { ok: false, offline: true };
    }
  }

  async function pushSharedSoul(soulData, markdown) {
    const id = String(soulData?.id || '').trim().toUpperCase();
    if (!id) return { ok: false, error: 'Missing Entity ID' };
    const md = markdown || soulToMarkdown(soulData);
    saveSoulToSession(soulData, md);
    const base = apiBase();
    if (!base) return { ok: false, offline: true };
    try {
      const s = load();
      const entry = s.souls[id] || {};
      const r = await fetch(`${base}/souls/ops`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          op: 'save',
          id,
          markdown: md,
          data: { ...soulData, id },
          enabled: entry.enabled !== false,
          spawn: entry.spawn || null
        })
      });
      if (!r.ok) return { ok: false, status: r.status };
      const body = await r.json();
      _lastSoulsRev = typeof body.rev === 'number' ? body.rev : _lastSoulsRev;
      if (body.souls) update(st => { st.souls = body.souls; });
      return { ok: true, rev: _lastSoulsRev };
    } catch {
      return { ok: false, offline: true };
    }
  }

  async function toggleSharedSoul(id, enabled) {
    update(s => { if (s.souls[id]) s.souls[id].enabled = !!enabled; });
    const base = apiBase();
    if (!base) return { ok: false, offline: true };
    try {
      const r = await fetch(`${base}/souls/ops`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'toggle', id, enabled: !!enabled })
      });
      if (!r.ok) return { ok: false, status: r.status };
      const body = await r.json();
      _lastSoulsRev = typeof body.rev === 'number' ? body.rev : _lastSoulsRev;
      if (body.souls) update(st => { st.souls = body.souls; });
      return { ok: true };
    } catch {
      return { ok: false, offline: true };
    }
  }

  async function removeSharedSoul(id) {
    removeSoulFromSession(id);
    const base = apiBase();
    if (!base) return { ok: false, offline: true };
    try {
      const r = await fetch(`${base}/souls/ops`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'remove', id })
      });
      if (!r.ok) return { ok: false, status: r.status };
      const body = await r.json();
      _lastSoulsRev = typeof body.rev === 'number' ? body.rev : _lastSoulsRev;
      if (body.souls) update(st => { st.souls = body.souls; });
      return { ok: true };
    } catch {
      return { ok: false, offline: true };
    }
  }

  async function pullSharedWorld() {
    const base = apiBase();
    if (!base) return { ok: false, offline: true };
    try {
      const r = await fetch(`${base}/world`, { cache: 'no-store' });
      if (!r.ok) return { ok: false, status: r.status };
      const w = await r.json();
      if (w && Array.isArray(w.facts)) {
        saveWorldToSession(w);
        return { ok: true, world: w };
      }
      return { ok: false };
    } catch {
      return { ok: false, offline: true };
    }
  }

  global.ODSession = {
    SESSION_KEY,
    MAP_TYPES,
    MAP_CANON,
    CANON_TO_IDX,
    DEFAULT_PALETTE,
    COMMEDIA_MASKS,
    normalizeMaskId,
    maskForId,
    maskInfo,
    colorForId,
    rid,
    blankSession,
    defaultDirector,
    defaultMap,
    cubeMap,
    load,
    save,
    update,
    cellsToTiles,
    tilesToCells,
    normalizeMap,
    getEffectiveMap,
    getEffectiveWorld,
    parseSoulMarkdown,
    soulToMarkdown,
    saveSoulToSession,
    removeSoulFromSession,
    saveMapToSession,
    saveWorldToSession,
    loadStarterSession,
    loadCubeSession,
    exportSessionJSON,
    importSessionJSON,
    downloadFile,
    loadApiConfig,
    saveApiConfig,
    apiBase,
    pullSharedSouls,
    pushSharedSoul,
    toggleSharedSoul,
    removeSharedSoul,
    pingSoulPresence,
    beaconSoulPresence,
    pullSharedWorld,
    pullSharedMaps,
    getSharedMap,
    pushSharedMap,
    deleteSharedMap,
    pullStageDirections,
    pullStageTools
  };
})(window);
