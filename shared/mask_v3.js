/* Procedural Mask V3 — Continuous Morphological Chimera Engine for Obscure Detritus Toolkit.
   24 theatrical & uncanny archetype genes merged continuously via 3-to-4-way Dirichlet weights,
   4 spatial morphing fields, 18-step penumbra raymarched shadows, multi-radius AO, and 8 blendable finishes.
   Renders with clean transparent background alpha for 3D Play stage sprites & UI thumbnails. */
(function (global) {
  'use strict';

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smin(a, b, k) {
    const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1);
    return lerp(b, a, h) - k * h * (1 - h);
  }
  function smax(a, b, k) { return -smin(-a, -b, k); }

  function hashStr(str) {
    let h = 2166136261 >>> 0;
    const s = String(str || 'mask');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }
  function hash2(ix, iy, seed) {
    let n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function noise2(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return lerp(
      lerp(hash2(ix, iy, seed), hash2(ix + 1, iy, seed), u),
      lerp(hash2(ix, iy + 1, seed), hash2(ix + 1, iy + 1, seed), u),
      v
    );
  }
  function fbm(x, y, seed) {
    return noise2(x, y, seed) * 0.52
         + noise2(x * 2.03 + 7.1, y * 2.03 - 3.4, seed + 17) * 0.28
         + noise2(x * 4.11 - 2.3, y * 4.11 + 5.9, seed + 53) * 0.13
         + noise2(x * 8.17 + 1.4, y * 8.17 - 6.2, seed + 97) * 0.07;
  }
  function ridgedFbm(x, y, seed) {
    const n1 = 1 - Math.abs(noise2(x, y, seed) * 2 - 1);
    const n2 = 1 - Math.abs(noise2(x * 2.13 + 4.3, y * 2.13 - 2.1, seed + 31) * 2 - 1);
    return n1 * n1 * 0.65 + n2 * n2 * 0.35;
  }
  function voronoiEdge(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y);
    let d1 = 9, d2 = 9;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const rx = ix + i + hash2(ix + i, iy + j, seed);
        const ry = iy + j + hash2(ix + i, iy + j, seed + 79);
        const d = Math.hypot(x - rx, y - ry);
        if (d < d1) { d2 = d1; d1 = d; }
        else if (d < d2) d2 = d;
      }
    }
    return d2 - d1;
  }
  function sdSegment(px, py, ax, ay, bx, by) {
    const pax = px - ax, pay = py - ay, bax = bx - ax, bay = by - ay;
    const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay + 1e-6), 0, 1);
    return Math.hypot(pax - bax * h, pay - bay * h);
  }
  function sdQuadratic(px, py, ax, ay, cx, cy, bx, by) {
    let best = 1e9, bestT = 0, ox = ax, oy = ay;
    for (let i = 1; i <= 6; i++) {
      const t = i / 6, mt = 1 - t;
      const nx = mt * mt * ax + 2 * mt * t * cx + t * t * bx;
      const ny = mt * mt * ay + 2 * mt * t * cy + t * t * by;
      const d = sdSegment(px, py, ox, oy, nx, ny);
      if (d < best) { best = d; bestT = (i - 0.5) / 6; }
      ox = nx; oy = ny;
    }
    return [best, bestT];
  }

  const GENES = [
    { name: 'TRAGOS',     w:.58, h:.90, cut:.00, bauta:.0, onkos:.34, crest:.1, horns:.0, ears:.0, vol:.1, mech:.0, nL:.28, nH:.02, nW:.08, nB:.30, nF:.2, nT:.0, nU:.1, eW:.14, eH:.075, eT:-.16, eS:.1, eG:.0, eC:.0, lid:.45, e3:.0, bT:-.30, bR:.36, ch:.16, mO:.19, mC:-.12, mW:.26, th:.0, tg:.0, wr:.65, wt:.0 },
    { name: 'KOMOS',      w:.74, h:.78, cut:.00, bauta:.0, onkos:.02, crest:.0, horns:.0, ears:.2, vol:.0, mech:.0, nL:.22, nH:-.04,nW:.14, nB:.44, nF:.0, nT:.0, nU:.5, eW:.12, eH:.058, eT:.14,  eS:.2, eG:.0, eC:.8, lid:.05, e3:.0, bT:.26,  bR:.40, ch:.46, mO:.22, mC:.18,  mW:.38, th:.6, tg:.1, wr:.72, wt:.2 },
    { name: 'SATYROS',    w:.68, h:.82, cut:.05, bauta:.0, onkos:.06, crest:.2, horns:.95,ears:.95,vol:.0, mech:.0, nL:.20, nH:-.10,nW:.15, nB:.48, nF:.0, nT:.0, nU:.4, eW:.13, eH:.052, eT:.26,  eS:.7, eG:.0, eC:.3, lid:.10, e3:.0, bT:.40,  bR:.58, ch:.34, mO:.18, mC:.14,  mW:.36, th:.85,tg:.2, wr:.82, wt:.3 },
    { name: 'GORGO',      w:.78, h:.76, cut:.00, bauta:.0, onkos:.10, crest:.8, horns:.4, ears:.3, vol:.6, mech:.0, nL:.22, nH:.00, nW:.15, nB:.42, nF:.0, nT:.0, nU:.7, eW:.14, eH:.115, eT:.00,  eS:.0, eG:.95,eC:.0, lid:.00, e3:.2, bT:.18,  bR:.48, ch:.38, mO:.24, mC:.04,  mW:.42, th:.95,tg:.85,wr:.78, wt:.2 },
    { name: 'PERSONA',    w:.55, h:.88, cut:.00, bauta:.1, onkos:.14, crest:.0, horns:.0, ears:.0, vol:.0, mech:.0, nL:.30, nH:.01, nW:.07, nB:.28, nF:.7, nT:.0, nU:.0, eW:.14, eH:.068, eT:-.04, eS:.1, eG:.0, eC:.0, lid:.20, e3:.0, bT:-.06, bR:.22, ch:.10, mO:.04, mC:-.02, mW:.22, th:.0, tg:.0, wr:.10, wt:.0 },
    { name: 'CHORUS',     w:.60, h:.86, cut:.00, bauta:.0, onkos:.24, crest:.3, horns:.0, ears:.0, vol:.4, mech:.0, nL:.26, nH:.03, nW:.08, nB:.32, nF:.3, nT:.0, nU:.1, eW:.13, eH:.080, eT:-.10, eS:.0, eG:.3, eC:.0, lid:.25, e3:.0, bT:-.18, bR:.34, ch:.20, mO:.22, mC:-.06, mW:.22, th:.0, tg:.0, wr:.45, wt:.0 },
    { name: 'SILENOS',    w:.76, h:.80, cut:.05, bauta:.0, onkos:.00, crest:.0, horns:.2, ears:.7, vol:.0, mech:.0, nL:.24, nH:-.08,nW:.18, nB:.58, nF:.0, nT:.0, nU:.9, eW:.11, eH:.050, eT:.08,  eS:.3, eG:.0, eC:.6, lid:.40, e3:.0, bT:.12,  bR:.52, ch:.52, mO:.16, mC:.10,  mW:.34, th:.3, tg:.2, wr:.92, wt:.7 },
    { name: 'BACCHUS',    w:.64, h:.84, cut:.00, bauta:.0, onkos:.18, crest:.6, horns:.5, ears:.3, vol:.8, mech:.0, nL:.28, nH:.04, nW:.09, nB:.34, nF:.2, nT:.0, nU:.2, eW:.14, eH:.065, eT:.06,  eS:.2, eG:.0, eC:.4, lid:.35, e3:.0, bT:.08,  bR:.32, ch:.24, mO:.14, mC:.08,  mW:.28, th:.2, tg:.0, wr:.35, wt:.0 },
    { name: 'ORACULUM',   w:.54, h:.94, cut:.00, bauta:.2, onkos:.36, crest:.5, horns:.0, ears:.0, vol:.3, mech:.2, nL:.34, nH:.05, nW:.06, nB:.34, nF:.8, nT:.1, nU:.0, eW:.12, eH:.040, eT:-.08, eS:.8, eG:.0, eC:.0, lid:.55, e3:.95,bT:-.20, bR:.30, ch:.08, mO:.12, mC:-.08, mW:.18, th:.0, tg:.0, wr:.30, wt:.0 },
    { name: 'MEDUSA',     w:.66, h:.82, cut:.00, bauta:.0, onkos:.14, crest:.95,horns:.6, ears:.2, vol:.9, mech:.0, nL:.26, nH:.04, nW:.08, nB:.36, nF:.4, nT:.0, nU:.1, eW:.15, eH:.095, eT:.10,  eS:.1, eG:.6, eC:.0, lid:.05, e3:.4, bT:.28,  bR:.42, ch:.22, mO:.18, mC:-.10, mW:.30, th:.8, tg:.5, wr:.55, wt:.0 },
    { name: 'PANTALONE',  w:.68, h:.62, cut:1.0, bauta:.0, onkos:.00, crest:.0, horns:.0, ears:.1, vol:.0, mech:.0, nL:.48, nH:.28, nW:.08, nB:.54, nF:.3, nT:.2, nU:.0, eW:.15, eH:.042, eT:.24,  eS:.9, eG:.0, eC:.1, lid:.15, e3:.0, bT:.36,  bR:.52, ch:.28, mO:.00, mC:.00,  mW:.00, th:.0, tg:.0, wr:.88, wt:.2 },
    { name: 'PULCINELLA', w:.66, h:.64, cut:1.0, bauta:.0, onkos:.00, crest:.0, horns:.0, ears:.0, vol:.0, mech:.0, nL:.56, nH:.36, nW:.10, nB:.64, nF:.1, nT:.3, nU:.2, eW:.11, eH:.052, eT:-.06, eS:.3, eG:.0, eC:.0, lid:.48, e3:.0, bT:-.10, bR:.54, ch:.34, mO:.00, mC:.00,  mW:.00, th:.0, tg:.0, wr:.96, wt:.9 },
    { name: 'ZANNI',      w:.62, h:.56, cut:1.0, bauta:.0, onkos:.02, crest:.3, horns:.1, ears:.3, vol:.0, mech:.0, nL:.72, nH:.06, nW:.065,nB:.58, nF:.2, nT:.85,nU:.0, eW:.13, eH:.046, eT:.10,  eS:.8, eG:.0, eC:.2, lid:.10, e3:.0, bT:.28,  bR:.48, ch:.22, mO:.00, mC:.00,  mW:.00, th:.0, tg:.0, wr:.75, wt:.3 },
    { name: 'ARLECCHINO', w:.70, h:.58, cut:1.0, bauta:.0, onkos:.00, crest:.0, horns:.2, ears:.25,vol:.0, mech:.0, nL:.17, nH:-.12,nW:.14, nB:.34, nF:.0, nT:.0, nU:.5, eW:.12, eH:.050, eT:.26,  eS:.3, eG:.0, eC:.8, lid:.05, e3:.0, bT:.30,  bR:.42, ch:.46, mO:.00, mC:.00,  mW:.00, th:.0, tg:.0, wr:.52, wt:.95},
    { name: 'DOTTORE',    w:.64, h:.48, cut:1.45,bauta:.0, onkos:.02, crest:.0, horns:.0, ears:.0, vol:.0, mech:.0, nL:.30, nH:.03, nW:.16, nB:.64, nF:.0, nT:.0, nU:.95,eW:.15, eH:.075, eT:.02,  eS:.0, eG:.2, eC:.0, lid:.15, e3:.0, bT:.04,  bR:.46, ch:.12, mO:.00, mC:.00,  mW:.00, th:.0, tg:.0, wr:.65, wt:.4 },
    { name: 'CAPITANO',   w:.66, h:.66, cut:.92, bauta:.1, onkos:.10, crest:.5, horns:.2, ears:.1, vol:.0, mech:.1, nL:.44, nH:.20, nW:.12, nB:.56, nF:.4, nT:.2, nU:.1, eW:.14, eH:.044, eT:.22,  eS:.85,eG:.0, eC:.0, lid:.20, e3:.0, bT:.44,  bR:.62, ch:.30, mO:.00, mC:.00,  mW:.00, th:.0, tg:.0, wr:.88, wt:.3 },
    { name: 'BRIGHELLA',  w:.64, h:.58, cut:1.0, bauta:.0, onkos:.00, crest:.0, horns:.1, ears:.2, vol:.0, mech:.0, nL:.30, nH:.12, nW:.08, nB:.42, nF:.7, nT:.0, nU:.0, eW:.16, eH:.038, eT:.30,  eS:.95,eG:.0, eC:.2, lid:.15, e3:.0, bT:.38,  bR:.48, ch:.32, mO:.00, mC:.00,  mW:.00, th:.0, tg:.0, wr:.68, wt:.1 },
    { name: 'BAUTA',      w:.62, h:.84, cut:.00, bauta:1.0,onkos:.04, crest:.0, horns:.0, ears:.0, vol:.0, mech:.2, nL:.32, nH:.06, nW:.08, nB:.44, nF:.95,nT:.0, nU:.0, eW:.13, eH:.062, eT:.02,  eS:.2, eG:.0, eC:.0, lid:.10, e3:.0, bT:.04,  bR:.34, ch:.16, mO:.00, mC:.00,  mW:.00, th:.0, tg:.0, wr:.08, wt:.0 },
    { name: 'MEDICO',     w:.64, h:.62, cut:.95, bauta:.1, onkos:.02, crest:.0, horns:.0, ears:.0, vol:.0, mech:.3, nL:.82, nH:.26, nW:.095,nB:.70, nF:.2, nT:.98,nU:.0, eW:.14, eH:.120, eT:.00,  eS:.0, eG:.98,eC:.0, lid:.00, e3:.0, bT:.02,  bR:.30, ch:.14, mO:.00, mC:.00,  mW:.00, th:.0, tg:.0, wr:.22, wt:.0 },
    { name: 'SCARAMUCCIA',w:.60, h:.60, cut:1.0, bauta:.0, onkos:.00, crest:.2, horns:.0, ears:.15,vol:.1, mech:.0, nL:.40, nH:.18, nW:.07, nB:.46, nF:.6, nT:.1, nU:.0, eW:.14, eH:.046, eT:.18,  eS:.7, eG:.0, eC:.2, lid:.20, e3:.0, bT:.32,  bR:.46, ch:.24, mO:.00, mC:.00,  mW:.00, th:.0, tg:.0, wr:.62, wt:.1 },
    { name: 'COLOMBINA',  w:.62, h:.46, cut:1.35,bauta:.0, onkos:.00, crest:.1, horns:.0, ears:.0, vol:.5, mech:.0, nL:.16, nH:-.04,nW:.07, nB:.24, nF:.3, nT:.0, nU:.0, eW:.16, eH:.065, eT:.22,  eS:.4, eG:.0, eC:.5, lid:.05, e3:.0, bT:.14,  bR:.26, ch:.22, mO:.00, mC:.00,  mW:.00, th:.0, tg:.0, wr:.14, wt:.0 },
    { name: 'TARTAGLIA',  w:.72, h:.64, cut:.88, bauta:.0, onkos:.00, crest:.0, horns:.0, ears:.0, vol:.0, mech:.0, nL:.28, nH:.06, nW:.15, nB:.54, nF:.0, nT:.0, nU:.8, eW:.15, eH:.110, eT:-.04, eS:.0, eG:.9, eC:.0, lid:.20, e3:.0, bT:-.12, bR:.44, ch:.44, mO:.00, mC:.00,  mW:.00, th:.0, tg:.0, wr:.80, wt:.5 },
    { name: 'JANUS',      w:.66, h:.84, cut:.25, bauta:.3, onkos:.16, crest:.3, horns:.2, ears:.1, vol:.2, mech:.2, nL:.36, nH:.12, nW:.09, nB:.44, nF:.5, nT:.2, nU:.2, eW:.14, eH:.062, eT:.08,  eS:.4, eG:.2, eC:.2, lid:.25, e3:.3, bT:.10,  bR:.42, ch:.26, mO:.14, mC:.00,  mW:.26, th:.2, tg:.0, wr:.55, wt:.2 },
    { name: 'AUTOMATON',  w:.60, h:.84, cut:.10, bauta:.6, onkos:.22, crest:.4, horns:.1, ears:.0, vol:.2, mech:.98,nL:.34, nH:.08, nW:.075,nB:.46, nF:.95,nT:.4, nU:.0, eW:.13, eH:.050, eT:.00,  eS:.6, eG:.5, eC:.0, lid:.15, e3:.6, bT:.08,  bR:.40, ch:.18, mO:.07, mC:.00,  mW:.24, th:.4, tg:.0, wr:.12, wt:.0 }
  ];

  // Legacy Commedia ID -> matching V3 anchor gene for backwards-compatible souls
  const LEGACY_MAP = {
    capitano: 'CAPITANO', zanni: 'ZANNI', scaramuccia: 'SCARAMUCCIA', pulcinella: 'PULCINELLA',
    tartaglia: 'TARTAGLIA', naso_turco: 'MEDICO', ride: 'KOMOS', piangi: 'TRAGOS',
    bauta: 'BAUTA', pantalone: 'PANTALONE', arlecchino: 'ARLECCHINO'
  };

  const FINISHES = [
    { palettes: [[228, 222, 210], [204, 200, 192], [188, 176, 160]], spec: 0.22, shin: 18, contour: 0.14, hatch: 0.0,  stipple: 0.0,  pit: 0.05, woodcut: 0.0, bronze: 0.0 },
    { palettes: [[216, 216, 212], [196, 192, 184], [230, 226, 216]], spec: 0.14, shin: 14, contour: 0.62, hatch: 0.0,  stipple: 0.0,  pit: 0.04, woodcut: 0.0, bronze: 0.0 },
    { palettes: [[232, 228, 218], [210, 206, 198], [220, 210, 194]], spec: 0.10, shin: 12, contour: 0.22, hatch: 0.78, stipple: 0.0,  pit: 0.04, woodcut: 0.0, bronze: 0.0 },
    { palettes: [[224, 222, 218], [200, 194, 186], [214, 214, 214]], spec: 0.12, shin: 14, contour: 0.10, hatch: 0.0,  stipple: 0.88, pit: 0.06, woodcut: 0.0, bronze: 0.0 },
    { palettes: [[196, 154, 128], [180, 146, 124], [206, 174, 146]], spec: 0.08, shin: 10, contour: 0.10, hatch: 0.0,  stipple: 0.0,  pit: 0.38, woodcut: 0.0, bronze: 0.0 },
    { palettes: [[158, 140, 122], [136, 126, 118], [170, 138, 114]], spec: 0.56, shin: 36, contour: 0.08, hatch: 0.0,  stipple: 0.0,  pit: 0.12, woodcut: 0.0, bronze: 0.0 },
    { palettes: [[164, 174, 158], [148, 164, 152], [174, 168, 144]], spec: 0.44, shin: 28, contour: 0.16, hatch: 0.0,  stipple: 0.0,  pit: 0.20, woodcut: 0.0, bronze: 0.65 },
    { palettes: [[236, 232, 224], [216, 214, 208], [228, 220, 204]], spec: 0.08, shin: 10, contour: 0.30, hatch: 0.42, stipple: 0.0,  pit: 0.05, woodcut: 0.72, bronze: 0.0 }
  ];

  const GENE_KEYS = Object.keys(GENES[0]).filter(k => k !== 'name');

  function mixGenes(genes, weights, jitterFn) {
    const out = {};
    for (const k of GENE_KEYS) {
      let v = 0;
      for (let i = 0; i < genes.length; i++) v += genes[i][k] * weights[i];
      out[k] = v * jitterFn(0.90, 1.10);
    }
    return out;
  }

  function makeChimeraFromMaskId(maskId) {
    const raw = String(maskId || 'proc:1a2b3c4d').trim();
    let seed, anchorGene = null;
    if (/^proc:[0-9a-f]+$/i.test(raw)) {
      seed = parseInt(raw.slice(5), 16) >>> 0;
    } else {
      const low = raw.toLowerCase().replace(/[\s-]+/g, '_');
      const geneName = LEGACY_MAP[low] || raw.toUpperCase();
      anchorGene = GENES.find(g => g.name === geneName) || null;
      seed = hashStr('od.mask.v3:' + low);
    }

    const rnd = mulberry32(seed);
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const rng = (a, b) => a + rnd() * (b - a);

    const pool = GENES.slice();
    const chosen = [];
    if (anchorGene) {
      chosen.push(anchorGene);
      const ai = pool.indexOf(anchorGene);
      if (ai >= 0) pool.splice(ai, 1);
    }
    const kGenes = rnd() < 0.55 ? 3 : 4;
    while (chosen.length < kGenes) {
      chosen.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    }
    const rawW = chosen.map((_, i) => (anchorGene && i === 0) ? rng(1.1, 1.8) : -Math.log(1 - rnd() * 0.99 + 0.005));
    const sumW = rawW.reduce((a, b) => a + b, 0);
    const weights = rawW.map(v => v / sumW);

    const gA = mixGenes(chosen, weights, rng);
    const gB = mixGenes(chosen, weights.slice().reverse(), rng);

    const morphMode = Math.floor(rnd() * 4);
    const morphSharp = morphMode === 1 ? rng(2.5, 16.0) : rng(1.8, 6.0);
    const morphBias = rng(-0.18, 0.18);

    const f1 = pick(FINISHES), f2 = pick(FINISHES);
    const fMix = rnd() < 0.45 ? rng(0.15, 0.50) : 0;
    const pal1 = pick(f1.palettes), pal2 = pick(f2.palettes);
    const finish = {
      spec: lerp(f1.spec, f2.spec, fMix),
      shin: lerp(f1.shin, f2.shin, fMix),
      contour: lerp(f1.contour, f2.contour, fMix),
      hatch: lerp(f1.hatch, f2.hatch, fMix),
      stipple: lerp(f1.stipple, f2.stipple, fMix),
      pit: lerp(f1.pit, f2.pit, fMix),
      woodcut: lerp(f1.woodcut, f2.woodcut, fMix),
      bronze: lerp(f1.bronze, f2.bronze, fMix),
      rgb: [lerp(pal1[0], pal2[0], fMix), lerp(pal1[1], pal2[1], fMix), lerp(pal1[2], pal2[2], fMix)]
    };

    const cracks = [];
    const nCracks = rnd() < 0.58 ? 1 + Math.floor(rnd() * 2.6) : 0;
    for (let i = 0; i < nCracks; i++) {
      const sx = rng(-0.58, 0.58), sy = rng(-0.68, 0.58);
      const ex = sx + rng(-0.48, 0.48), ey = sy + rng(-0.48, 0.58);
      cracks.push({ ax: sx, ay: sy, cx: (sx + ex) * 0.5 + rng(-0.16, 0.16), cy: (sy + ey) * 0.5 + rng(-0.16, 0.16), bx: ex, by: ey, depth: rng(0.08, 0.22), width: rng(0.010, 0.021) });
    }
    const chips = [];
    const nChips = rnd() < 0.36 ? 1 + Math.floor(rnd() * 1.9) : 0;
    for (let i = 0; i < nChips; i++) {
      const ang = rng(0, Math.PI * 2);
      chips.push({ x: Math.cos(ang) * rng(0.50, 0.74), y: Math.sin(ang) * rng(0.45, 0.88), r: rng(0.10, 0.24) });
    }

    return {
      seed, gA, gB, morphMode, morphSharp, morphBias, finish, cracks, chips,
      eyeX: rng(0.20, 0.29), eyeY: rng(-0.18, -0.09), eyeAsymY: rnd() < 0.55 ? rng(-0.045, 0.045) : 0,
      jawTaper: rng(0.48, 0.90), templePinch: rng(0.03, 0.16), scallopDepth: rng(0.08, 0.25),
      noseSkew: rnd() < 0.52 ? rng(-0.07, 0.07) : 0, nostrilFlare: rng(0.05, 0.14), beakVents: rnd() < 0.55,
      mouthY: rng(0.31, 0.46), toothCount: 4 + Math.floor(rnd() * 5),
      hornCurve: rng(0.14, 0.38), hornLen: rng(0.20, 0.40), earLen: rng(0.15, 0.30),
      wrinkleFreq: rng(18, 36), wartX: (rnd() < 0.5 ? -1 : 1) * rng(0.07, 0.28), wartY: rng(-0.42, -0.20), wartR: rng(0.038, 0.086),
      stitchedSeam: rnd() < 0.38 || (morphMode === 1 && morphSharp > 7),
      voronoiPlates: rnd() < 0.26 ? rng(0.04, 0.12) : 0,
      muscleStriation: rng(0.0, 0.032),
      warpAmt: rng(0.014, 0.056), contourFreq: rng(14, 30), hatchAngle: rng(0.32, 1.18), hatchFreq: rng(44, 72),
      lightX: (rnd() < 0.5 ? -1 : 1) * rng(0.45, 0.84), lightY: rng(-0.78, -0.26)
    };
  }

  function evalBlendedEye(rx, ry, ew, eh, slitAmt, goggleAmt, crescentAmt, lidDroop) {
    const nx = Math.abs(rx) / Math.max(0.02, ew);
    const pinch = Math.max(0.16, 1.0 - nx * nx * lerp(0.48, 0.86, clamp(slitAmt, 0, 1)));
    const cy = ry - crescentAmt * 0.38 * eh * (1.0 - nx * nx);
    const dAlmond = Math.hypot(nx, cy / Math.max(0.012, eh * pinch)) - 1.0;
    const dGoggle = Math.hypot(rx, ry) / Math.max(0.03, (ew + eh) * 0.52) - 1.0;
    let d = lerp(dAlmond, dGoggle, clamp(goggleAmt, 0, 1));
    if (lidDroop > 0.04) d = smax(d, (-eh * (1.0 - lidDroop * 1.38) - ry) / Math.max(0.02, eh), 0.18);
    return d;
  }

  function renderToCanvas(canvas, maskId, W = 128, H = 160, opaqueBg = false) {
    const p = makeChimeraFromMaskId(maskId);
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(W, H);
    const data = img.data;

    const N = W * H;
    const heightField = new Float32Array(N);
    const alphaField = new Float32Array(N);
    const creaseField = new Float32Array(N);
    const patinaField = new Float32Array(N);

    const aspect = H / W;
    const avgCut = (p.gA.cut + p.gB.cut) * 0.5;
    const yCenterOffset = clamp(avgCut * 0.13, -0.02, 0.18);

    const noseStartY = p.eyeY - 0.05;
    const avgNoseLen = lerp(p.gA.nL, p.gB.nL, 0.35);
    const avgNoseHook = lerp(p.gA.nH, p.gB.nH, 0.35);
    const noseEndY = noseStartY + avgNoseLen;
    const noseMidX = p.noseSkew * 0.5 + avgNoseHook * 0.20;
    const noseMidY = lerp(noseStartY, noseEndY, 0.52);
    const noseTipX = p.noseSkew + avgNoseHook * 0.32;

    for (let py = 0; py < H; py++) {
      const ny0 = ((py / (H - 1)) * 2 - 1) * aspect - yCenterOffset;
      for (let px = 0; px < W; px++) {
        const nx0 = (px / (W - 1)) * 2 - 1;
        const wx = (fbm(nx0 * 2.2 + 3.1, ny0 * 2.2 - 1.7, p.seed) - 0.5) * p.warpAmt;
        const wy = (fbm(nx0 * 2.2 - 4.2, ny0 * 2.2 + 2.9, p.seed + 91) - 0.5) * p.warpAmt;
        const x = nx0 + wx, y = ny0 + wy, ax = Math.abs(x);

        let tM = 0;
        if (p.morphMode === 1) tM = 1 / (1 + Math.exp(-(x + p.morphBias) * p.morphSharp));
        else if (p.morphMode === 2) tM = 1 / (1 + Math.exp(-(y + p.morphBias) * p.morphSharp));
        else if (p.morphMode === 3) tM = smoothstep(0.30, 0.70, fbm(x * 1.9 + 5.2, y * 1.9 - 3.1, p.seed + 303));

        const g = (k) => lerp(p.gA[k], p.gB[k], tM);
        const mW = g('w'), mH = g('h'), cut = g('cut'), bauta = g('bauta'), onkos = g('onkos');
        const crest = g('crest'), horns = g('horns'), ears = g('ears'), vol = g('vol'), mech = g('mech');
        const nW = g('nW'), nB = g('nB'), nF = g('nF'), nT = g('nT'), nU = g('nU');
        const eW = g('eW'), eH = g('eH'), eT = g('eT'), eS = g('eS'), eG = g('eG'), eC = g('eC'), lid = g('lid'), e3 = g('e3');
        const bT = g('bT'), bR = g('bR'), ch = g('ch'), mO = g('mO'), mC = g('mC'), mWth = g('mW');
        const teethAmt = g('th'), tongueAmt = g('tg'), wr = g('wr'), wt = g('wt');

        const topLimit = -mH * (0.72 + onkos);
        const botLimit = lerp(mH * 0.90, lerp(0.35, 0.14, clamp(cut - 1.0, 0, 1)), clamp(cut, 0, 1));
        const midY = (topLimit + botLimit) * 0.5, halfH = (botLimit - topLimit) * 0.5;
        const vy = (y - midY) / (halfH + 1e-6);

        let halfW = mW;
        if (vy < -0.52) { const t = (-0.52 - vy) / 0.48; halfW *= (1.0 - t * t * lerp(0.32, 0.12, clamp(onkos * 3, 0, 1))); }
        halfW -= p.templePinch * Math.exp(-Math.pow((vy + 0.32) / 0.22, 2));
        halfW += 0.085 * Math.exp(-Math.pow((vy - 0.05) / 0.26, 2));
        if (vy > 0.08) {
          const t = (vy - 0.08) / 0.92;
          halfW *= lerp(lerp(lerp(1.0, p.jawTaper * 0.58, t * t), lerp(1.0, 0.80, t), clamp(bauta, 0, 1)), 1.0, clamp(cut, 0, 1));
        }

        const exp = lerp(2.22, 3.35, clamp(bauta + mech * 0.5, 0, 1));
        let sdf = Math.pow(Math.pow(ax / Math.max(0.12, halfW), exp) + Math.pow(Math.abs(y - midY) / Math.max(0.12, halfH), exp), 1 / exp) - 1.0;
        if (crest > 0.22 && y < topLimit + 0.26) sdf -= (0.045 * Math.cos(x * 26.0) + 0.025 * Math.sin(x * 52.0)) * crest * smoothstep(topLimit + 0.26, topLimit - 0.04, y);
        if (vol > 0.30) sdf = smin(sdf, (Math.hypot(ax - mW * 0.92, y - (p.eyeY - 0.16)) - 0.14 * vol) * 1.4, 0.08);
        if (horns > 0.28) {
          const hBaseX = mW * 0.50, hBaseY = topLimit + 0.16, hS = clamp((horns - 0.22) * 1.3, 0.25, 1.0);
          const [dH, tH] = sdQuadratic(ax, y, hBaseX, hBaseY, hBaseX + p.hornCurve * 0.9 * hS, hBaseY - p.hornLen * 0.55 * hS, hBaseX + p.hornCurve * 0.4 * hS, hBaseY - p.hornLen * hS);
          sdf = smin(sdf, (dH - lerp(0.088, 0.016, tH) * hS) * 1.45, 0.08);
        }
        if (ears > 0.28) {
          const eScl = clamp((ears - 0.22) * 1.3, 0.25, 1.0), eBaseX = mW * 0.92, eBaseY = p.eyeY + 0.04;
          const dE = sdSegment(ax, y, eBaseX, eBaseY, eBaseX + p.earLen * eScl, eBaseY - p.earLen * 0.55 * eScl);
          sdf = smin(sdf, (dE - lerp(0.08, 0.018, clamp((ax - eBaseX) / (p.earLen * eScl + 1e-4), 0, 1))) * 1.5, 0.06);
        }

        const [dBeak, tBeak] = sdQuadratic(x, y, 0, noseStartY, noseMidX, noseMidY, noseTipX, noseEndY);
        const beakW = lerp(lerp(nW * 0.85, nW * (avgNoseLen > 0.44 ? 0.44 : 1.02), tBeak), lerp(nW * 0.72, nW * 1.42, tBeak * tBeak), clamp(nU, 0, 1));
        const beakSdf = (dBeak - beakW) * 1.55;
        if (cut > 0.18) {
          const arch = lerp(0.24, 0.01, clamp(cut - 0.85, 0, 1)) - p.scallopDepth * Math.exp(-Math.pow((ax - 0.34) / 0.25, 2)) - 0.06 * Math.cos(ax * 5.2);
          sdf = lerp(sdf, smin(Math.max(sdf, (y - arch) * 1.48), beakSdf, 0.085), smoothstep(0.18, 0.82, cut));
        } else if (avgNoseLen > 0.42) sdf = smin(sdf, beakSdf, 0.07);

        for (let i = 0; i < p.chips.length; i++) {
          const c = p.chips[i];
          sdf = smax(sdf, -(Math.hypot(x - c.x, y - c.y) - c.r + (fbm(x * 9, y * 9, p.seed + 41 + i) - 0.5) * 0.06) * 1.3, 0.03);
        }

        const lx0 = x + p.eyeX, ly0 = y - (p.eyeY + p.eyeAsymY * 0.5), cl = Math.cos(eT), sl = Math.sin(eT);
        const rx0 = x - p.eyeX, ry0 = y - (p.eyeY - p.eyeAsymY * 0.5), cr = Math.cos(-eT), sr = Math.sin(-eT);
        let eyeHole = Math.min(
          evalBlendedEye(lx0 * cl - ly0 * sl, lx0 * sl + ly0 * cl, eW, eH, eS, eG, eC, lid),
          evalBlendedEye(rx0 * cr - ry0 * sr, rx0 * sr + ry0 * cr, eW, eH, eS, eG, eC, lid)
        );
        if (e3 > 0.38) eyeHole = Math.min(eyeHole, evalBlendedEye(x, y - (p.eyeY - 0.24), 0.095 * clamp(e3, 0.4, 1), 0.042 * clamp(e3, 0.4, 1), 0.65, eG * 0.4, 0, 0));

        let mouthHole = 10.0, mouthRim = 0.0, toothBridge = 0.0, tongueH = 0.0;
        const effMouthOpen = mO * (1.0 - smoothstep(0.45, 0.85, cut)) * (1.0 - smoothstep(0.45, 0.85, bauta));
        if (effMouthOpen > 0.018 && mWth > 0.08) {
          const mx = x / Math.max(0.08, mWth), my = (y - (p.mouthY + mC * (1 - mx * mx))) / Math.max(0.022, effMouthOpen * (1 - 0.42 * mx * mx));
          mouthHole = Math.hypot(mx, my) - 1.0;
          mouthRim = Math.exp(-Math.pow((mouthHole - 0.20) / 0.24, 2)) * lerp(0.14, 0.30, smoothstep(0.02, 0.16, effMouthOpen));
          if (teethAmt > 0.35 && mouthHole < 0.05 && Math.abs(mx) < 0.86) {
            const tw = Math.cos(mx * p.toothCount * Math.PI);
            if (Math.abs(my) > 0.34 && tw > 0.28) toothBridge = smoothstep(0.28, 0.55, tw) * smoothstep(0.32, 0.58, Math.abs(my)) * smoothstep(0.35, 0.65, teethAmt);
          }
          if (tongueAmt > 0.38 && mouthHole < 0.15 && my > -0.15 && Math.abs(mx) < 0.34) {
            const tEnv = smoothstep(0.34, 0.12, Math.abs(mx)) * smoothstep(-0.15, 0.35, my);
            toothBridge = Math.max(toothBridge, tEnv * smoothstep(0.38, 0.72, tongueAmt)); tongueH = tEnv * 0.26 * tongueAmt;
          }
        }

        let ventHole = 1.0;
        if (p.beakVents && nT > 0.45 && tBeak > 0.55 && tBeak < 0.88 && dBeak < beakW * 0.65) {
          const vDot = Math.cos(tBeak * 38.0) * Math.cos((dBeak / (beakW + 1e-4)) * 4.5);
          if (vDot > 0.84) ventHole = smoothstep(0.92, 0.82, vDot);
        }

        const alpha = smoothstep(0.018, -0.022, sdf) * smoothstep(-0.04, 0.10, eyeHole) * Math.max(smoothstep(-0.04, 0.13, mouthHole), toothBridge) * ventHole;
        const idx = py * W + px;
        alphaField[idx] = alpha;
        if (alpha < 0.004) { heightField[idx] = 0; continue; }

        let h = Math.sqrt(Math.max(0, 1.0 - clamp(sdf + 1.0, 0, 1.0) * 0.70)) * 0.52 * smoothstep(0.02, -0.13, sdf);
        let crease = 0;
        if (bauta > 0.15) { h += Math.max(0, smoothstep(0.04, 0.64, y) * (0.44 - ax * 0.50)) * bauta; h += Math.max(0, 0.16 - ax * 0.32) * smoothstep(-0.55, 0.12, y) * bauta; }
        if (mech > 0.22) {
          const pH = Math.abs(y - (p.eyeY + 0.15)), pS = Math.exp(-Math.pow(pH / 0.014, 2));
          h -= pS * 0.12 * mech; crease += pS * 0.7 * mech;
          if (pH < 0.055 && ax > 0.12) h += Math.pow(Math.max(0, Math.cos(ax * 42.0)), 10.0) * Math.exp(-Math.pow((pH - 0.032) / 0.014, 2)) * 0.12 * mech;
          h += smoothstep(p.eyeY - 0.02, p.eyeY - 0.14, y) * smoothstep(p.eyeY - 0.26, p.eyeY - 0.18, y) * 0.14 * mech;
        }
        if (onkos > 0.08 && y < -0.30) h += smoothstep(-0.28, -0.58, y) * (0.14 + 0.065 * Math.cos(x * 28.0)) * clamp(onkos * 3.2, 0, 1);
        if (horns > 0.28 && y < topLimit + 0.26 && ax > mW * 0.38) h += smoothstep(mW * 0.36, mW * 0.56, ax) * (0.16 + 0.045 * Math.sin((y - topLimit) * 52.0)) * horns;
        if (vol > 0.30) { const vd = Math.hypot(ax - mW * 0.88, y - (p.eyeY - 0.16)); if (vd < 0.18) h += Math.sin(vd * 48.0) * 0.04 * vol * smoothstep(0.18, 0.02, vd); }
        if (cut > 0.30) h += Math.exp(-Math.pow((sdf + 0.052) / 0.036, 2)) * 0.11 * clamp(cut, 0, 1);

        const bx = ax - p.eyeX;
        h += Math.exp(-Math.pow(Math.abs(y - ((p.eyeY - eH - 0.072) - 0.085 * Math.cos(clamp(bx / 0.24, -1.5, 1.5)) + bT * bx)) / 0.065, 2)) * smoothstep(0.60, 0.26, ax) * bR;
        h -= Math.exp(-Math.pow(ax / 0.048, 2)) * Math.exp(-Math.pow((y - (p.eyeY - 0.11)) / 0.095, 2)) * (0.12 + wr * 0.16);
        h += lerp(Math.exp(-Math.pow((eyeHole - 0.17) / 0.22, 2)) * 0.20, Math.exp(-Math.pow((eyeHole - 0.15) / 0.14, 2)) * 0.36 + Math.exp(-Math.pow((eyeHole - 0.42) / 0.11, 2)) * 0.18, clamp(eG, 0, 1));
        h += Math.exp(-Math.pow(Math.hypot((ax - p.eyeX) / 0.14, (y - (p.eyeY + eH + 0.075)) / 0.055), 2) * 2.2) * (0.07 + wr * 0.12);
        h += Math.exp(-Math.pow(Math.hypot((ax - (p.eyeX + 0.13)) / 0.22, (y - (p.eyeY + 0.19)) / 0.14), 2) * 2.3) * ch;
        const naso = Math.exp(-Math.pow(((y - (noseEndY - 0.08)) - (ax - 0.14) * 1.15) / 0.042, 2)) * smoothstep(0.10, 0.20, ax) * smoothstep(0.46, 0.28, ax) * smoothstep(noseStartY + 0.12, noseEndY, y);
        h -= naso * (0.08 + wr * 0.14); crease += naso * 0.35 * wr;

        const nEnv = Math.exp(-Math.pow(dBeak / Math.max(0.024, beakW * 1.06), 2) * 1.55);
        const hClassic = nEnv * nB * (1.0 + Math.max(0, avgNoseHook) * 1.55 * Math.sin(tBeak * Math.PI * 0.82));
        const hFacet = Math.max(0, 1.0 - dBeak / Math.max(0.03, beakW * 1.25)) * nB * (0.65 + 0.65 * Math.sin(tBeak * Math.PI * 0.88));
        const hTube = (Math.sqrt(Math.max(0, 1.0 - Math.pow(clamp(dBeak / Math.max(0.025, beakW * 1.1), 0, 1), 2))) * nB * (0.85 + 0.48 * tBeak) + Math.exp(-Math.pow(dBeak / 0.020, 2)) * 0.14) * smoothstep(1.06, 0.84, tBeak);
        const hBulb = nEnv * nB * 0.70 + Math.exp(-Math.pow(Math.hypot(x - noseTipX, y - (noseEndY - 0.03)) / (nW * 1.08), 2) * 1.8) * nB * 0.78;
        h += (0.35 * hClassic + nF * hFacet + nT * hTube + nU * hBulb) / (0.35 + nF + nT + nU);

        const nWingY = noseEndY - 0.042, wingX = nW * 0.85 + p.nostrilFlare * 0.42;
        h += Math.exp(-Math.pow(Math.hypot((ax - wingX) / 0.062, (y - nWingY) / 0.052), 2) * 2.2) * (0.13 + nB * 0.22);
        h -= Math.exp(-Math.pow(Math.hypot((ax - wingX * 0.72) / 0.028, (y - (nWingY + 0.02)) / 0.024), 2) * 2.8) * 0.24;
        h += mouthRim + tongueH;
        if (toothBridge > 0.05) h = lerp(h, 0.36 + tongueH, toothBridge);

        if (wr > 0.08) {
          const fm = smoothstep(p.eyeY - 0.07, p.eyeY - 0.24, y) * smoothstep(0.56, 0.14, ax), fw = Math.sin((y + 0.16 * ax * ax) * p.wrinkleFreq * 1.25);
          h += fm * fw * 0.048 * wr; crease += fm * Math.max(0, -fw) * 0.40 * wr;
          const cm = Math.exp(-Math.pow((ax - (p.eyeX + eW + 0.08)) / 0.15, 2)) * Math.exp(-Math.pow((y - p.eyeY) / 0.14, 2));
          const cw = Math.sin(Math.atan2(y - p.eyeY, ax - p.eyeX) * 12.0);
          h += cm * cw * 0.036 * wr; crease += cm * Math.max(0, -cw) * 0.35 * wr;
        }
        if (p.muscleStriation > 0.005) h += Math.sin((Math.hypot(ax - p.eyeX, y - p.eyeY) * 44.0) + fbm(x * 5, y * 5, p.seed + 19) * 3.0) * p.muscleStriation;
        if (wt > 0.38) { const wd = Math.hypot(x - p.wartX, y - p.wartY) / p.wartR; if (wd < 1.35) h += Math.exp(-wd * wd * 2.6) * 0.24 * clamp(wt, 0.4, 1.0); }
        if (p.voronoiPlates > 0) { const vg = Math.exp(-Math.pow(voronoiEdge(x * 3.8 + 4.1, y * 3.8 - 2.7, p.seed + 555) / 0.045, 2)); h -= vg * p.voronoiPlates; crease += vg * 0.55; }
        if (p.stitchedSeam) {
          const dSeam = Math.abs(x - (fbm(0, y * 5.0, p.seed + 71) - 0.5) * 0.03), gS = Math.exp(-Math.pow(dSeam / 0.013, 2));
          h -= gS * (p.morphMode === 1 ? 0.13 : 0.075); crease += gS * 0.65;
          if (dSeam < 0.044) h += Math.pow(Math.max(0, Math.cos(y * 62.0)), 6.0) * smoothstep(0.044, 0.012, dSeam) * 0.06;
        }
        for (let i = 0; i < p.cracks.length; i++) {
          const ck = p.cracks[i];
          const [cd] = sdQuadratic(x + (fbm(x * 10, y * 10, p.seed + 13 + i) - 0.5) * 0.035, y + (fbm(x * 10, y * 10, p.seed + 59 + i) - 0.5) * 0.035, ck.ax, ck.ay, ck.cx, ck.cy, ck.bx, ck.by);
          const cg = Math.exp(-Math.pow(cd / ck.width, 2)); h -= cg * ck.depth; crease += cg * 0.85;
        }
        h += (fbm(x * 13.0, y * 13.0, p.seed + 7) - 0.5) * 0.028;
        if (p.finish.pit > 0.10) h -= Math.max(0, ridgedFbm(x * 16.0, y * 16.0, p.seed + 123) - 0.62) * p.finish.pit * 0.35;

        heightField[idx] = Math.max(0, h);
        creaseField[idx] = clamp(crease, 0, 1);
        patinaField[idx] = fbm(x * 5.5 - 1.2, y * 5.5 + 3.4, p.seed + 777);
      }
    }

    const lx = p.lightX, ly = p.lightY, lz = 0.68, lLen = Math.hypot(lx, ly, lz);
    const Lx = lx / lLen, Ly = ly / lLen, Lz = lz / lLen;
    const Rx = -Lx * 0.85, Ry = -Ly * 0.5 + 0.3, Rz = 0.45, rLen = Math.hypot(Rx, Ry, Rz);
    const rLx = Rx / rLen, rLy = Ry / rLen, rLz = Rz / rLen;
    const [br, bg, bb] = p.finish.rgb;
    const scaleStep = W / 240;
    const stepX = (Lx / Math.max(0.25, Lz)) * 1.35 * scaleStep;
    const stepY = (Ly / Math.max(0.25, Lz)) * 1.35 * scaleStep;
    const AO_DIRS = [[1,0],[-1,0],[0,1],[0,-1],[0.7,0.7],[-0.7,0.7],[0.7,-0.7],[-0.7,-0.7]];
    const aoR1 = Math.max(1, Math.round(3 * scaleStep)), aoR2 = Math.max(2, Math.round(8 * scaleStep));
    const cosH = Math.cos(p.hatchAngle), sinH = Math.sin(p.hatchAngle);
    const normScale = 4.4 * (240 / W);

    for (let py = 1; py < H - 1; py++) {
      for (let px = 1; px < W - 1; px++) {
        const idx = py * W + px, p4 = idx * 4;
        const a = alphaField[idx];
        if (a < 0.006) {
          if (opaqueBg) data[p4 + 3] = 255;
          continue;
        }
        const hC = heightField[idx];
        const dhdx = ((heightField[idx - W + 1] + 2 * heightField[idx + 1] + heightField[idx + W + 1]) - (heightField[idx - W - 1] + 2 * heightField[idx - 1] + heightField[idx + W - 1])) * normScale;
        const dhdy = ((heightField[idx + W - 1] + 2 * heightField[idx + W] + heightField[idx + W + 1]) - (heightField[idx - W - 1] + 2 * heightField[idx - W] + heightField[idx - W + 1])) * normScale;
        const nLen = Math.hypot(-dhdx, -dhdy, 1.0);
        const Nx = -dhdx / nLen, Ny = -dhdy / nLen, Nz = 1.0 / nLen;

        let shadow = 1.0;
        for (let s = 1; s <= 14; s++) {
          const sx = Math.round(px + stepX * s), sy = Math.round(py + stepY * s);
          if (sx < 0 || sy < 0 || sx >= W || sy >= H) break;
          const hS = heightField[sy * W + sx], rayH = hC + s * 0.048;
          if (hS > rayH) {
            const pen = clamp(1.0 - ((hS - rayH) * 6.0) / (1.0 + s * 0.09), 0.16, 1.0);
            if (pen < shadow) shadow = pen;
            if (shadow <= 0.17) break;
          }
        }
        let occ = 0;
        for (let d = 0; d < 8; d++) {
          const [ox, oy] = AO_DIRS[d];
          occ += Math.max(0, heightField[clamp(Math.round(py + oy * aoR1), 0, H - 1) * W + clamp(Math.round(px + ox * aoR1), 0, W - 1)] - hC) * 1.4;
          occ += Math.max(0, heightField[clamp(Math.round(py + oy * aoR2), 0, H - 1) * W + clamp(Math.round(px + ox * aoR2), 0, W - 1)] - hC) * 0.7;
        }
        const ao = clamp(1.0 - occ * 0.26 - creaseField[idx] * 0.34, 0.28, 1.0);
        const diff = Math.max(0, Nx * Lx + Ny * Ly + Nz * Lz) * shadow;
        const hLen = Math.hypot(Lx, Ly, Lz + 1.0);
        const spec = Math.pow(Math.max(0, (Nx * Lx + Ny * Ly + Nz * (Lz + 1.0)) / hLen), p.finish.shin) * p.finish.spec * shadow;
        const rimFill = Math.max(0, Nx * rLx + Ny * rLy + Nz * rLz) * 0.28;
        const fresnel = Math.pow(1.0 - clamp(Nz, 0, 1), 2.3) * 0.24;

        let lum = (0.14 + diff * 1.06 + spec + rimFill + fresnel) * ao;

        if (p.finish.contour > 0.05) lum *= lerp(1.0 - p.finish.contour, 1.0, smoothstep(0.0, 0.13, Math.abs(Math.sin(hC * p.contourFreq * Math.PI))));
        if (p.finish.hatch > 0.08) {
          const u = (px / W) * cosH - (py / H) * sinH + hC * 0.22, v = (px / W) * sinH + (py / H) * cosH - hC * 0.18;
          lum = lerp(lum, lum * (0.28 + 0.72 * smoothstep(-0.2, 0.25, Math.sin(u * p.hatchFreq * Math.PI * 2) + (lum - 0.42) * 2.2) * smoothstep(-0.2, 0.25, Math.sin(v * p.hatchFreq * 0.82 * Math.PI * 2) + (lum - 0.24) * 2.6)), p.finish.hatch);
        }
        if (p.finish.stipple > 0.08) { const n = hash2(px, py, p.seed + 211); lum = lerp(lum, smoothstep(n - 0.14, n + 0.14, lum * 1.08) * (0.36 + lum * 0.82), p.finish.stipple); }
        if (p.finish.woodcut > 0.08) lum = lerp(lum, smoothstep(0.22, 0.56, lum) * 1.05, p.finish.woodcut);
        lum = clamp(lum + (hash2(px, py, p.seed + 101) - 0.5) * 0.055, 0, 1.24);

        const pat = p.finish.bronze * clamp((1.0 - ao) * 1.6 + patinaField[idx] * 0.35, 0, 1);
        const rCol = lerp(br * lerp(0.92, 1.03, diff), 108, pat * 0.55);
        const gCol = lerp(bg, 146, pat * 0.55);
        const bCol = lerp(bb * lerp(1.04, 0.98, diff), 126, pat * 0.55);

        data[p4]     = clamp(Math.round(rCol * lum), 0, 255);
        data[p4 + 1] = clamp(Math.round(gCol * lum), 0, 255);
        data[p4 + 2] = clamp(Math.round(bCol * lum), 0, 255);
        data[p4 + 3] = opaqueBg ? 255 : clamp(Math.round(a * 255), 0, 255);
      }
    }

    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  // Fast LRU caches for sprites (canvas) and thumbnails (data URL)
  const canvasCache = new Map();
  const urlCache = new Map();

  function getCanvas(maskId, w = 112, h = 140) {
    const key = `${maskId}@${w}x${h}`;
    if (canvasCache.has(key)) return canvasCache.get(key);
    const cv = document.createElement('canvas');
    renderToCanvas(cv, maskId, w, h, false);
    if (canvasCache.size > 96) canvasCache.delete(canvasCache.keys().next().value);
    canvasCache.set(key, cv);
    return cv;
  }

  function getDataURL(maskId, w = 64, h = 80) {
    const key = `${maskId}@${w}x${h}`;
    if (urlCache.has(key)) return urlCache.get(key);
    const url = getCanvas(maskId, w, h).toDataURL('image/png');
    if (urlCache.size > 96) urlCache.delete(urlCache.keys().next().value);
    urlCache.set(key, url);
    return url;
  }

  function randomMaskId() {
    return 'proc:' + ((Math.random() * 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0');
  }

  global.ODMaskV3 = {
    GENES,
    randomMaskId,
    renderToCanvas,
    getCanvas,
    getDataURL
  };
})(window);
