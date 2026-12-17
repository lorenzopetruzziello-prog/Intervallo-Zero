/* =====================================================================
   Intervallo Zero
   Sections: CONFIG · SCHEDULE (pure) · CLOCK · SOUND · SCREEN-AWAKE · UI
   ===================================================================== */
(function () {
  'use strict';

  /* ---------------------------- CONFIG ---------------------------- */
  var STORE_KEY = 'intervallo-zero-v2';

  var FIELDS = [
    { key: 'prep',      group: 'rowsTime', label: 'Preparazione',     min: 0, max: 120, step: 5, color: '--prep' },
    { key: 'work',      group: 'rowsTime', label: 'Lavoro',           min: 1, max: 3540, step: 5, color: '--work' },
    { key: 'rest',      group: 'rowsTime', label: 'Riposo',           min: 0, max: 900, step: 5, color: '--rest' },
    { key: 'cycleRest', group: 'rowsTime', label: 'Pausa tra cicli',  min: 0, max: 600, step: 5, color: '--cycle' },
    { key: 'rounds',    group: 'rowsReps', label: 'Round',            min: 1, max: 60,  step: 1 },
    { key: 'cycles',    group: 'rowsReps', label: 'Cicli',            min: 1, max: 20,  step: 1 }
  ];

  var PRESETS = [
    { name: 'Tabata',     cfg: { prep: 10, work: 20,  rest: 10, cycleRest: 0,  rounds: 8,  cycles: 1 } },
    { name: 'HIIT 40/20', cfg: { prep: 10, work: 40,  rest: 20, cycleRest: 0,  rounds: 10, cycles: 1 } },
    { name: 'Circuito',   cfg: { prep: 10, work: 45,  rest: 15, cycleRest: 60, rounds: 6,  cycles: 3 } },
    { name: 'EMOM 10',    cfg: { prep: 10, work: 60,  rest: 0,  cycleRest: 0,  rounds: 10, cycles: 1 } },
    { name: 'Boxe',       cfg: { prep: 10, work: 180, rest: 60, cycleRest: 0,  rounds: 12, cycles: 1 } }
  ];

  var PHASE_NAME = { prep: 'Preparati', work: 'Lavoro', rest: 'Riposo', cycleRest: 'Pausa ciclo', seriesRest: 'Recupero', done: 'Finito' };

  /* Swimming: a session is a queue of series, each with its own label. */
  var ZONES = [
    { key: 've', name: 'Velocità',         color: '--z-ve' },
    { key: 'pa', name: 'Potenza aerobica', color: '--z-pa' },
    { key: 'so', name: 'Soglia',           color: '--z-so' },
    { key: 'ae', name: 'Aerobico',         color: '--z-ae' }
  ];
  var SWIM_FIELDS = {
    prep:   { key: 'prep',   group: 'rowsTime', label: 'Preparazione',           min: 0, max: 120,  step: 5, color: '--swim-prep' },
    rounds: { key: 'rounds', group: 'rowsReps', label: 'Giri',                   min: 1, max: 99,   step: 1 },
    work:   { key: 'work',   group: 'rowsTime', label: 'Lavoro',                 min: 1, max: 3540, step: 5 },
    rest:   { key: 'rest',   group: 'rowsTime', label: 'Riposo tra i giri',      min: 0, max: 900,  step: 5, color: '--rest' },
    after:  { key: 'after',  group: 'rowsTime', label: 'Recupero dopo la serie', min: 0, max: 900,  step: 5, color: '--recover' }
  };
  var MAX_SERIES = 30;

  var idSeq = 0;
  function newId() { idSeq += 1; return 'x' + Date.now().toString(36) + idSeq.toString(36); }
  function zoneByKey(k) { for (var i = 0; i < ZONES.length; i++) if (ZONES[i].key === k) return ZONES[i]; return ZONES[3]; }
  function makeSeries(zone, rounds, work, rest, after) { return { id: newId(), zone: zone, rounds: rounds, work: work, rest: rest, after: after }; }
  function defaultSwim() { return { prep: 10, series: [] }; }
  function defaultDraft() { var d = makeSeries('ae', 5, 155, 20, 60); d.id = 'draft'; return d; }
  function cleanSeries(o) {
    o = o || {};
    function val(k, fallback) { return clampField(SWIM_FIELDS[k], o[k] != null ? o[k] : fallback); }
    return makeSeries(zoneByKey(o.zone).key, val('rounds', 5), val('work', 120), val('rest', 20), val('after', 60));
  }
  function cleanSwim(o) {
    if (!o || !Array.isArray(o.series)) return defaultSwim();
    var list = o.series.slice(0, MAX_SERIES).map(cleanSeries);
    return { prep: clampField(SWIM_FIELDS.prep, o.prep != null ? o.prep : 10), series: list };
  }

  var state = {
    mode: 'timer',     // 'timer' | 'swim'
    cfg: Object.assign({}, PRESETS[0].cfg),
    swim: defaultSwim(),
    swimDraft: defaultDraft(),  // the next series being prepared, not in the queue yet
    swimDraftDirty: false,      // changed since the last time it was added
    sound: true,
    awake: true,
    saved: [],         // [{ id, name, cfg, used }] — the user's named workouts
    swimSaved: []      // [{ id, name, cfg: { prep, series }, used }] — same, for swimming
  };
  var MAX_SAVED = 50;

  function fieldByKey(k) { for (var i = 0; i < FIELDS.length; i++) if (FIELDS[i].key === k) return FIELDS[i]; }
  function clampField(f, v) { v = Math.round(Number(v)); if (!isFinite(v)) v = f.min; return Math.min(f.max, Math.max(f.min, v)); }

  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (!s) return;
      if (s.cfg) FIELDS.forEach(function (f) { if (s.cfg[f.key] != null) state.cfg[f.key] = clampField(f, s.cfg[f.key]); });
      if (typeof s.sound === 'boolean') state.sound = s.sound;
      if (typeof s.awake === 'boolean') state.awake = s.awake;
      if (s.mode === 'swim') state.mode = 'swim';
      if (s.swim) state.swim = cleanSwim(s.swim);
      if (s.swimDraft) { state.swimDraft = cleanSeries(s.swimDraft); state.swimDraft.id = 'draft'; }
      state.swimDraftDirty = s.swimDraftDirty === true;
      if (Array.isArray(s.swimSaved)) {
        state.swimSaved = s.swimSaved.filter(function (w) { return w && typeof w.name === 'string' && w.cfg; }).slice(0, MAX_SAVED).map(function (w) {
          return { id: newId(), name: w.name.slice(0, 40), cfg: cleanSwim(w.cfg), used: Number(w.used) || 0 };
        });
      }
      if (Array.isArray(s.saved)) {
        state.saved = s.saved.filter(function (w) { return w && typeof w.name === 'string' && w.cfg; }).slice(0, MAX_SAVED).map(function (w) {
          var cfg = {};
          FIELDS.forEach(function (f) { cfg[f.key] = clampField(f, w.cfg[f.key] != null ? w.cfg[f.key] : PRESETS[0].cfg[f.key]); });
          return { id: String(w.id || Date.now() + Math.random()), name: w.name.slice(0, 40), cfg: cfg, used: Number(w.used) || 0 };
        });
      }
    } catch (e) {}
  }
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {} }

  /* ------------------------ SCHEDULE (pure) ------------------------
     Turns the settings into a list of phases with exact start/end times
     in whole milliseconds. Every boundary is a fixed number computed once,
     so nothing is ever added up tick by tick. */
  //#schedule-start
  function buildSchedule(cfg) {
    var phases = [], t = 0;
    function add(type, seconds, round, cycle) {
      if (seconds <= 0) return;
      var ms = seconds * 1000;
      phases.push({ type: type, start: t, end: t + ms, dur: ms, round: round, cycle: cycle });
      t += ms;
    }
    add('prep', cfg.prep, 0, 1);
    for (var c = 1; c <= cfg.cycles; c++) {
      for (var r = 1; r <= cfg.rounds; r++) {
        add('work', cfg.work, r, c);
        if (r < cfg.rounds) add('rest', cfg.rest, r, c);
        else if (c < cfg.cycles) add('cycleRest', cfg.cycleRest, r, c);
      }
    }
    return { phases: phases, total: t };
  }
  // Swimming: every series runs its own laps, then the next one starts by itself.
  function buildSwimSchedule(swim) {
    var phases = [], t = 0, list = swim.series;
    if (!list.length) return { phases: phases, total: 0 };
    function add(type, seconds, s, round, zone) {
      if (seconds <= 0) return;
      var ms = seconds * 1000;
      phases.push({
        type: type, start: t, end: t + ms, dur: ms, round: round, rounds: list[s].rounds, series: s, zone: zone,
        newSeries: type === 'work' && round === 1 && s > 0
      });
      t += ms;
    }
    add('prep', swim.prep, 0, 0, '');
    list.forEach(function (x, s) {
      for (var r = 1; r <= x.rounds; r++) {
        add('work', x.work, s, r, x.zone);
        if (r < x.rounds) add('rest', x.rest, s, r, x.zone);
        else if (s < list.length - 1) add('seriesRest', x.after, s, r, x.zone);
      }
    });
    return { phases: phases, total: t };
  }
  function seriesSeconds(x) { return x.rounds * x.work + (x.rounds - 1) * x.rest; }
  function phaseIndexAt(phases, ms) {
    var lo = 0, hi = phases.length - 1;
    while (lo < hi) { var mid = (lo + hi) >> 1; if (ms < phases[mid].end) hi = mid; else lo = mid + 1; }
    return lo;
  }
  //#schedule-end

  function swimMode() { return state.mode === 'swim'; }
  function buildPlan() { return swimMode() ? buildSwimSchedule(state.swim) : buildSchedule(state.cfg); }
  var plan = buildPlan();

  /* ----------------------------- CLOCK -----------------------------
     Elapsed time = time banked before the last pause
                  + (performance.now() − moment of the last start).
     performance.now() is a monotonic high-resolution counter: redraw
     timing can be late, the measured time cannot drift. */
  var clock = { running: false, banked: 0, startedAt: 0, startedWall: 0 };
  var finished = false;
  var idx = 0;

  function now() { return performance.now(); }
  // performance.now() stops while the phone sleeps (screen locked with the side button):
  // the wall clock keeps going, so the larger of the two is the real time since the start.
  function sinceStart() { return Math.max(now() - clock.startedAt, Date.now() - clock.startedWall); }
  function elapsed() { return clock.banked + (clock.running ? sinceStart() : 0); }
  function clockMark() { clock.startedAt = now(); clock.startedWall = Date.now(); }
  function clockStart() { if (!clock.running) { clock.running = true; clockMark(); } }
  function clockStop() { if (clock.running) { clock.banked = elapsed(); clock.running = false; } }
  function clockSet(ms) { clock.banked = ms; if (clock.running) clockMark(); }
  function clockReset() { clock = { running: false, banked: 0, startedAt: 0, startedWall: 0 }; finished = false; idx = 0; }

  /* ----------------------------- SOUND -----------------------------
     Beeps are queued on the audio hardware clock up to 2.5 s ahead,
     so they land on the exact second even if the page is busy. */
  var audio = { ctx: null, voices: [], queued: {} };
  var LOOKAHEAD = 2500;

  function audioUnlock() {
    try {
      if (!audio.ctx) { var AC = window.AudioContext || window.webkitAudioContext; if (AC) audio.ctx = new AC(); }
      if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
    } catch (e) {}
  }
  function tone(freq, at, dur, vol) {
    var ctx = audio.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(at); o.stop(at + dur + 0.03);
    audio.voices.push(o);
    o.onended = function () { var i = audio.voices.indexOf(o); if (i > -1) audio.voices.splice(i, 1); };
  }
  function sound(kind, at) {
    switch (kind) {
      case 'count':     return tone(880, at, 0.10, 0.4);
      case 'work':      return tone(1320, at, 0.55, 0.55);
      case 'rest':      return tone(660, at, 0.55, 0.5);
      case 'cycleRest':
      case 'seriesRest': return tone(520, at, 0.7, 0.5);
      case 'series':    tone(1320, at, 0.18, 0.55); return tone(1320, at + 0.24, 0.5, 0.55); // first lap of a new series
      case 'prep':      return tone(780, at, 0.25, 0.4);
      case 'end':       tone(1320, at, 0.18, 0.55); tone(1320, at + 0.25, 0.18, 0.55); return tone(1760, at + 0.5, 0.7, 0.55);
    }
  }
  function soundsCancel() {
    audio.voices.slice().forEach(function (o) { try { o.stop(); } catch (e) {} });
    audio.voices = []; audio.queued = {};
  }
  function soundsQueue(el) {
    // While the phone keeps the audio asleep its clock is frozen: beeps queued now would all
    // come out together later. Wait until it runs (the next tick queues them).
    if (!state.sound || !audio.ctx || audio.ctx.state !== 'running' || !clock.running) return;
    var horizon = el + LOOKAHEAD, ph = plan.phases;
    for (var i = idx; i < ph.length; i++) {
      var p = ph[i];
      if (p.start > horizon) break;
      var events = [[p.start, p.newSeries ? 'series' : p.type]];
      if (p.dur >= 4000) events.push([p.end - 3000, 'count'], [p.end - 2000, 'count'], [p.end - 1000, 'count']);
      if (i === ph.length - 1) events.push([p.end, 'end']);
      for (var j = 0; j < events.length; j++) {
        var at = events[j][0], kind = events[j][1], id = i + '|' + at + '|' + kind;
        if (at > horizon || audio.queued[id]) continue;
        audio.queued[id] = true;
        if (at < el - 50) continue;
        sound(kind, audio.ctx.currentTime + Math.max(0, (at - el) / 1000));
      }
    }
  }

  /* -------------------------- SCREEN AWAKE --------------------------
     1) Screen Wake Lock API.  2) Fallback: a silent looping video.
     Both need a tap first, so we retry on every touch until one holds. */
  // pending: a request is on its way (never ask twice at once, or extra locks leak and the
  // screen can no longer switch off). quick: locks dropped right after being granted.
  var awake = { lock: null, pending: false, quick: 0, video: null };
  function videoEl() {
    if (awake.video) return awake.video;
    var v = document.createElement('video');
    v.muted = true; v.loop = true;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    v.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:.01;pointer-events:none';
    v.src = 'assets/keep-awake.mp4';
    document.body.appendChild(v);
    return (awake.video = v);
  }
  function videoPlay() { try { var p = videoEl().play(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
  function videoPause() { try { if (awake.video) awake.video.pause(); } catch (e) {} }
  function releaseLock(l) { try { var r = l.release(); if (r && r.catch) r.catch(function () {}); } catch (e) {} }
  function keepAwake() {
    if (!state.awake || document.visibilityState !== 'visible' || awake.lock || awake.pending) return;
    // Some phones grant the lock and drop it at once, over and over (the screen dims and
    // brightens): after 3 such drops in a row the silent video takes over.
    if (navigator.wakeLock && navigator.wakeLock.request && awake.quick < 3) {
      awake.pending = true;
      navigator.wakeLock.request('screen').then(function (l) {
        awake.pending = false;
        if (!state.awake || document.visibilityState !== 'visible') { releaseLock(l); return; }
        var since = now();
        awake.lock = l; videoPause();
        // The system can drop the lock (battery saver, tab switch): ask again.
        l.addEventListener('release', function () {
          if (awake.lock !== l) return; // released on purpose, or an old lock
          awake.lock = null;
          awake.quick = document.visibilityState === 'visible' && now() - since < 5000 ? awake.quick + 1 : 0;
          setTimeout(keepAwake, 300);
        });
      }, function () {
        awake.pending = false;
        if (state.awake) videoPlay();
      });
    } else {
      videoPlay();
    }
  }
  function awakeHolding() { return !!awake.lock || awake.pending || !!(awake.video && !awake.video.paused); }
  function letSleep() { var l = awake.lock; awake.lock = null; if (l) releaseLock(l); videoPause(); }

  /* ------------------------------ UI ------------------------------ */
  var $ = function (id) { return document.getElementById(id); };
  var el = {
    setup: $('setup'), run: $('run'), sumTotal: $('sumTotal'), sumInfo: $('sumInfo'), sumName: $('sumName'),
    phaseName: $('phaseName'), digits: $('digits'), nextUp: $('nextUp'), totRemain: $('totRemain'),
    track: $('track'), statRound: $('statRound'), statCycle: $('statCycle'), playIcon: $('playIcon'), playBtn: $('playBtn'),
    statRoundLabel: $('statRoundLabel'), statCycleLabel: $('statCycleLabel'),
    panelTimer: $('panelTimer'), panelSwim: $('panelSwim'), tabTimer: $('tabTimer'), tabSwim: $('tabSwim'),
    seriesList: $('seriesList'), addSeries: $('addSeries'), draftCard: $('draftCard'), draftBody: $('draftBody'), sumStrip: $('sumStrip'), sumZones: $('sumZones')
  };
  var ICON = {
    play: '<path d="M7 4.5v15L19.5 12z"/>',
    pause: '<path d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z"/>',
    again: '<path d="M12 5V2L7 6.5 12 11V8a5 5 0 1 1-5 5H5a7 7 0 1 0 7-8z"/>'
  };

  function two(n) { return n < 10 ? '0' + n : '' + n; }
  function fmt(sec) {
    sec = Math.max(0, sec);
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    return h ? h + ':' + two(m) + ':' + two(s) : two(m) + ':' + two(s);
  }
  function shortDur(sec) { return sec < 60 ? sec + 's' : Math.floor(sec / 60) + ':' + two(sec % 60) + ' min'; }

  // Setup inputs: time fields show plain seconds under a minute, m:ss from 60s up.
  function isTime(f) { return f.group === 'rowsTime'; }
  function fieldText(f, v) { return isTime(f) && v >= 60 ? Math.floor(v / 60) + ':' + two(v % 60) : '' + v; }
  // Accepts "90", "1:30", "1.30" or "1,30" (the phone keypad may only offer . or ,).
  function parseField(f, text) {
    text = String(text).trim();
    var m = isTime(f) && text.match(/^(\d*)[:.,](\d{0,2})$/);
    return m ? Number(m[1] || 0) * 60 + Number(m[2] || 0) : text;
  }

  var painted = {};
  function paint(node, key, value, asHTML) {
    if (painted[key] === value) return;
    painted[key] = value;
    if (asHTML) node.innerHTML = value; else node.textContent = value;
  }

  /* ---- Setup screen ---- */
  function buildRows() {
    FIELDS.forEach(function (f) {
      var row = document.createElement('div');
      row.className = 'row';
      row.innerHTML =
        (f.color ? '<span class="swatch" style="--c: var(' + f.color + ')"></span>' : '') +
        '<label for="in-' + f.key + '">' + f.label + '</label>' +
        '<div class="stepper">' +
          '<button type="button" data-key="' + f.key + '" data-dir="-1" aria-label="Meno ' + f.label + '">−</button>' +
          (isTime(f)
            ? '<input id="in-' + f.key + '" type="text" inputmode="decimal" autocomplete="off" value="' + fieldText(f, state.cfg[f.key]) + '">'
            : '<input id="in-' + f.key + '" type="number" inputmode="numeric" min="' + f.min + '" max="' + f.max + '" value="' + state.cfg[f.key] + '">') +
          '<button type="button" data-key="' + f.key + '" data-dir="1" aria-label="Più ' + f.label + '">+</button>' +
        '</div>';
      $(f.group).appendChild(row);
    });
  }
  function setValue(key, v) {
    if (key.indexOf('sw:') === 0) { setSwimValue(key, v); return; }
    var f = fieldByKey(key);
    state.cfg[key] = clampField(f, parseField(f, v));
    $('in-' + key).value = fieldText(f, state.cfg[key]);
    configChanged();
  }
  function nudge(key, dir) {
    if (key.indexOf('sw:') === 0) { nudgeSwim(key, dir); return; }
    var f = fieldByKey(key), cur = state.cfg[key], next;
    // Time fields: 5s steps under a minute, 10s steps from one minute up.
    var s = isTime(f) && (dir > 0 ? cur >= 60 : cur > 60) ? 10 : f.step;
    if (s > 1) next = dir > 0 ? Math.floor(cur / s) * s + s : Math.ceil(cur / s) * s - s;
    else next = cur + dir;
    setValue(key, next);
  }
  function configChanged() {
    save();
    plan = buildPlan();
    paintSummary();
  }
  function paintSummary() {
    el.sumTotal.textContent = fmt(plan.total / 1000);
    el.sumName.textContent = currentName();
    var noQueue = swimMode() && !state.swim.series.length;
    el.sumStrip.hidden = el.sumZones.hidden = !swimMode() || noQueue;
    $('saveBtn').disabled = noQueue;
    if (noQueue) { el.sumInfo.textContent = 'Coda vuota'; return; }
    if (swimMode()) {
      el.sumInfo.textContent = state.swim.series.map(function (x) { return x.rounds + ' × ' + clockText(x.work); }).join(' · ');
      el.sumStrip.innerHTML = stripHTML(state.swim);
      el.sumZones.innerHTML = zonesHTML(state.swim);
      return;
    }
    var c = state.cfg;
    var info = c.rounds + ' round · ' + shortDur(c.work) + ' lavoro' + (c.rest ? ' / ' + shortDur(c.rest) + ' riposo' : '');
    if (c.cycles > 1) info += ' · ' + c.cycles + ' cicli';
    el.sumInfo.textContent = info;
  }

  /* ---- Swimming setup: a queue of series, each with its own label ----
     Stepper keys: "sw:prep" for the preparation, "sw:<series id>:<field>" for a series. */
  function clockText(sec) { return sec < 60 ? sec + 's' : Math.floor(sec / 60) + ':' + two(sec % 60); }
  function seriesById(id) {
    if (id === 'draft') return state.swimDraft;
    return state.swim.series.filter(function (x) { return x.id === id; })[0] || null;
  }
  function swimTarget(key) {
    var part = key.split(':');
    if (part[1] === 'prep') return { obj: state.swim, f: SWIM_FIELDS.prep };
    var x = seriesById(part[1]);
    return x ? { obj: x, f: SWIM_FIELDS[part[2]] } : null;
  }
  function setSwimValue(key, v) {
    var t = swimTarget(key); if (!t) return;
    t.obj[t.f.key] = clampField(t.f, parseField(t.f, v));
    var input = $('in-' + key);
    if (input) input.value = fieldText(t.f, t.obj[t.f.key]);
    if (t.obj === state.swimDraft) state.swimDraftDirty = true;
    if (t.obj !== state.swim) paintSerieNumbers(t.obj);
    configChanged();
  }
  function nudgeSwim(key, dir) {
    var t = swimTarget(key); if (!t) return;
    // 5s steps at every length: swimming times like 2:35 must stay reachable.
    var s = t.f.step, cur = t.obj[t.f.key];
    setSwimValue(key, s > 1 ? (dir > 0 ? Math.floor(cur / s) * s + s : Math.ceil(cur / s) * s - s) : cur + dir);
  }
  function serieSub(x) { return x.rounds + ' × ' + clockText(x.work) + ' · ' + fmt(seriesSeconds(x)); }
  function rowSub(x) {
    return x.rounds + ' × ' + clockText(x.work) + (x.rounds < 2 ? '' : x.rest ? ' · riposo ' + clockText(x.rest) : ' · senza riposo');
  }
  function afterText(x) { return x.after ? 'Recupero ' + clockText(x.after) : 'Subito la serie dopo'; }
  function paintSerieNumbers(x) {
    var draft = x === state.swimDraft;
    var card = draft ? el.draftCard : el.seriesList.querySelector('[data-id="' + x.id + '"]');
    if (!card) return;
    card.querySelector('.serie-sub').textContent = draft ? serieSub(x) : rowSub(x);
    var gap = card.querySelector('.q-after');
    if (gap) gap.textContent = afterText(x);
    var restRow = card.querySelector('[data-row="rest"]');
    if (restRow) restRow.classList.toggle('off', x.rounds < 2); // one lap: nothing to rest between
  }
  function stepperHTML(key, f, value, extra) {
    var id = 'in-' + key;
    return '<div class="row"' + (extra || '') + '>' +
      (f.color ? '<span class="swatch" style="--c: var(' + f.color + ')"></span>' : '') +
      '<label for="' + id + '">' + f.label + '</label>' +
      '<div class="stepper">' +
        '<button type="button" data-key="' + key + '" data-dir="-1" aria-label="Meno ' + f.label + '">−</button>' +
        (isTime(f)
          ? '<input id="' + id + '" type="text" inputmode="decimal" autocomplete="off" value="' + fieldText(f, value) + '">'
          : '<input id="' + id + '" type="number" inputmode="numeric" min="' + f.min + '" max="' + f.max + '" value="' + value + '">') +
        '<button type="button" data-key="' + key + '" data-dir="1" aria-label="Più ' + f.label + '">+</button>' +
      '</div></div>';
  }
  var ICON_UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7.2 5.6 13.6 7 15l5-5 5 5 1.4-1.4z"/></svg>';
  var ICON_DOWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16.8 18.4 10.4 17 9l-5 5-5-5-1.4 1.4z"/></svg>';
  var ICON_COPY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h11v13h-3v5H4V8h5zm2 2v3h6v6h1V5zM6 10v9h9v-9z"/></svg>';
  function zonePicker(x, name) {
    return '<div class="zones" role="radiogroup" aria-label="Etichetta ' + name + '">' +
      ZONES.map(function (o) {
        return '<button type="button" class="zone" role="radio" data-zone="' + o.key + '" aria-checked="' + (o.key === x.zone) + '" style="--c: var(' + o.color + ')"><i></i><span>' + o.name + '</span></button>';
      }).join('') +
    '</div>';
  }
  function seriesFields(x, i, showAfter) {
    var k = 'sw:' + x.id + ':', z = zoneByKey(x.zone);
    return stepperHTML(k + 'rounds', SWIM_FIELDS.rounds, x.rounds) +
      stepperHTML(k + 'work', Object.assign({}, SWIM_FIELDS.work, { color: z.color }), x.work) +
      stepperHTML(k + 'rest', SWIM_FIELDS.rest, x.rest, ' data-row="rest"') +
      (showAfter ? stepperHTML(k + 'after', SWIM_FIELDS.after, x.after) : '');
  }
  // One line per series in the queue; tap it to change it.
  var openSeries = null;
  function serieHTML(x, i, n) {
    var z = zoneByKey(x.zone), open = openSeries === x.id, name = 'della serie ' + (i + 1);
    return '<li class="qitem" data-id="' + x.id + '" style="--z: var(' + z.color + ')">' +
      '<div class="serie">' +
        '<button type="button" class="q-row" data-act="toggle" aria-expanded="' + open + '">' +
          '<span class="q-num">' + (i + 1) + '</span>' +
          '<span class="q-text"><b>' + esc(z.name) + '</b><span class="serie-sub"></span></span>' +
          '<span class="q-edit">' + (open ? 'Chiudi' : 'Modifica') + '</span>' +
        '</button>' +
        (open
          ? zonePicker(x, name) + seriesFields(x, i, i < n - 1) +
            '<div class="q-foot"><div class="serie-acts">' +
              '<button type="button" data-act="up" aria-label="Sposta su la serie ' + (i + 1) + '"' + (i === 0 ? ' disabled' : '') + '>' + ICON_UP + '</button>' +
              '<button type="button" data-act="down" aria-label="Sposta giù la serie ' + (i + 1) + '"' + (i === n - 1 ? ' disabled' : '') + '>' + ICON_DOWN + '</button>' +
              '<button type="button" data-act="copy" aria-label="Duplica la serie ' + (i + 1) + '"' + (n >= MAX_SERIES ? ' disabled' : '') + '>' + ICON_COPY + '</button>' +
              '<button type="button" data-act="del" aria-label="Elimina la serie ' + (i + 1) + '">' + ICON_TRASH + '</button>' +
            '</div><button type="button" class="q-done" data-act="toggle">Fatto</button></div>'
          : '') +
      '</div>' +
      (i < n - 1 ? '<div class="q-after"></div>' : '') +
    '</li>';
  }
  // The next series: it always carries the number it will get in the queue.
  function renderDraft(refocus) {
    var d = state.swimDraft, z = zoneByKey(d.zone), n = state.swim.series.length;
    el.draftCard.style.setProperty('--z', 'var(' + z.color + ')');
    el.draftBody.innerHTML =
      '<div class="serie-head"><div class="serie-title"><b>Serie ' + (n + 1) + '</b><span class="serie-sub"></span></div></div>' +
      zonePicker(d, 'della prossima serie') + seriesFields(d, n, true);
    paintSerieNumbers(d);
    if (!addFeedbackT) paintAddButton();
    if (refocus) { var node = el.draftBody.querySelector(refocus); if (node) node.focus({ preventScroll: true }); }
  }
  var addFeedbackT = 0;
  function paintAddButton() {
    var full = state.swim.series.length >= MAX_SERIES;
    el.addSeries.disabled = full;
    $('addSeriesText').textContent = full ? 'Massimo ' + MAX_SERIES + ' serie' : 'Aggiungi in coda';
    el.addSeries.classList.remove('added');
  }
  // refocus: CSS selector of the control to focus after the list is redrawn.
  function renderSwim(refocus) {
    var list = state.swim.series;
    el.seriesList.innerHTML = list.length
      ? list.map(function (x, i) { return serieHTML(x, i, list.length); }).join('')
      : '<li class="q-empty">La coda è vuota.<br>Imposta la serie qui sotto e tocca «Aggiungi in coda».</li>';
    list.forEach(paintSerieNumbers);
    $('queueLabel').textContent = list.length ? 'Coda · ' + list.length + ' serie' : 'Coda';
    $('queueHint').hidden = !list.length;
    renderDraft();
    $('in-sw:prep').value = fieldText(SWIM_FIELDS.prep, state.swim.prep);
    if (refocus) {
      var node = el.seriesList.querySelector(refocus);
      if (node && !node.disabled) node.focus({ preventScroll: true });
    }
  }
  function revealCard(id) {
    var card = el.seriesList.querySelector('[data-id="' + id + '"]');
    if (card && card.scrollIntoView) card.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
  }
  function pushDraft() {
    var x = cleanSeries(state.swimDraft);
    state.swim.series.push(x);
    state.swimDraftDirty = false;
    openSeries = null;
    return x;
  }
  // The button stays under the finger: the new line appears above it, the card below is the next series.
  function addDraft() {
    var list = state.swim.series;
    if (list.length >= MAX_SERIES) return;
    var before = el.addSeries.getBoundingClientRect().top;
    var x = pushDraft(), number = list.length;
    renderSwim(); configChanged();
    window.scrollBy(0, el.addSeries.getBoundingClientRect().top - before);
    var row = el.seriesList.querySelector('[data-id="' + x.id + '"]');
    if (row) row.classList.add('just-added');
    clearTimeout(addFeedbackT);
    el.addSeries.classList.add('added');
    el.addSeries.disabled = false;
    $('addSeriesText').textContent = 'Aggiunta come serie ' + number;
    addFeedbackT = setTimeout(function () { addFeedbackT = 0; paintAddButton(); }, 1400);
  }
  function seriesAction(act, id) {
    var list = state.swim.series, i = -1;
    list.forEach(function (x, k) { if (x.id === id) i = k; });
    if (i < 0) return;
    var sel = '[data-id="' + id + '"] [data-act="' + act + '"]';
    if (act === 'toggle') {
      openSeries = openSeries === id ? null : id;
      renderSwim('[data-id="' + id + '"] .q-row');
      revealCard(id);
    }
    else if (act === 'up' && i > 0) { list.splice(i - 1, 0, list.splice(i, 1)[0]); renderSwim(sel); configChanged(); }
    else if (act === 'down' && i < list.length - 1) { list.splice(i + 1, 0, list.splice(i, 1)[0]); renderSwim(sel); configChanged(); }
    else if (act === 'copy' && list.length < MAX_SERIES) {
      var c = cleanSeries(list[i]);
      list.splice(i + 1, 0, c); openSeries = c.id; renderSwim(); configChanged(); revealCard(c.id);
    } else if (act === 'del') {
      ask({ title: 'Eliminare la serie ' + (i + 1) + '?', text: zoneByKey(list[i].zone).name + ' · ' + rowSub(list[i]), ok: 'Elimina', danger: true }).then(function (yes) {
        if (!yes) return;
        state.swim.series = state.swim.series.filter(function (x) { return x.id !== id; });
        if (openSeries === id) openSeries = null;
        renderSwim(); configChanged();
      });
    }
  }
  function setSeriesZone(id, zone) {
    var x = seriesById(id); if (!x || x.zone === zone) return;
    x.zone = zone;
    renderSwim('[data-id="' + id + '"] [data-zone="' + zone + '"]');
    configChanged();
  }
  function setDraftZone(zone) {
    if (state.swimDraft.zone === zone) return;
    state.swimDraft.zone = zone; state.swimDraftDirty = true;
    renderDraft('[data-zone="' + zone + '"]');
    save();
  }
  function stripHTML(swim) {
    var list = swim.series;
    return list.map(function (x, i) {
      return '<i style="flex-grow:' + seriesSeconds(x) + ';background:var(' + zoneByKey(x.zone).color + ')"></i>' +
        (i < list.length - 1 && x.after > 0 ? '<i class="gap" style="flex-grow:' + x.after + '"></i>' : '');
    }).join('');
  }
  function zonesHTML(swim) {
    return ZONES.map(function (z) {
      var sec = swim.series.reduce(function (sum, x) { return x.zone === z.key ? sum + x.rounds * x.work : sum; }, 0);
      return sec ? '<li><i style="background:var(' + z.color + ')"></i>' + z.name + ' <b>' + fmt(sec) + '</b></li>' : '';
    }).join('');
  }
  function setMode(mode) {
    state.mode = mode === 'swim' ? 'swim' : 'timer';
    var swim = swimMode();
    el.panelTimer.hidden = swim; el.panelSwim.hidden = !swim;
    el.tabTimer.setAttribute('aria-selected', String(!swim));
    el.tabSwim.setAttribute('aria-selected', String(swim));
    configChanged();
  }

  /* ---- Workouts: saved by the user + built-in presets ----
     Saved workouts live only in this phone's storage (localStorage).
     Timer and swimming keep separate lists; these helpers act on the open section. */
  function sameCfg(a, b) { return FIELDS.every(function (f) { return a[f.key] === b[f.key]; }); }
  // The recovery after the last series never runs, so it doesn't make two sessions different.
  function sameSwim(a, b) {
    if (a.prep !== b.prep || a.series.length !== b.series.length) return false;
    return a.series.every(function (x, i) {
      var y = b.series[i];
      return x.zone === y.zone && x.rounds === y.rounds && x.work === y.work && x.rest === y.rest &&
        (i === a.series.length - 1 || x.after === y.after);
    });
  }
  function savedItems() { return swimMode() ? state.swimSaved : state.saved; }
  function setSavedItems(list) { if (swimMode()) state.swimSaved = list; else state.saved = list; }
  function activeCfg() { return swimMode() ? state.swim : state.cfg; }
  function sameActive(a, b) { return swimMode() ? sameSwim(a, b) : sameCfg(a, b); }
  function copyCfg(c) { return swimMode() ? cleanSwim(c) : Object.assign({}, c); }
  function byId(id) { return savedItems().filter(function (w) { return w.id === id; })[0] || null; }
  function findByName(name) {
    var n = name.trim().toLowerCase();
    return savedItems().filter(function (w) { return w.name.trim().toLowerCase() === n; })[0] || null;
  }
  function currentSaved() { var c = activeCfg(); return savedItems().filter(function (w) { return sameActive(w.cfg, c); })[0] || null; }
  function currentPreset() { return swimMode() ? null : PRESETS.filter(function (p) { return sameCfg(p.cfg, state.cfg); })[0] || null; }
  function currentName() { var s = currentSaved(), p = currentPreset(); return s ? s.name : p ? p.name : swimMode() ? 'Sessione nuoto' : 'Personalizzato'; }
  function meta(c) {
    if (swimMode()) {
      var laps = c.series.reduce(function (sum, x) { return sum + x.rounds; }, 0), n = c.series.length;
      return fmt(buildSwimSchedule(c).total / 1000) + ' · ' + n + ' serie · ' + laps + (laps === 1 ? ' giro' : ' giri');
    }
    return fmt(buildSchedule(c).total / 1000) + ' · ' + c.rounds + ' round · ' + shortDur(c.work) +
      (c.rest ? ' / ' + shortDur(c.rest) : '') + (c.cycles > 1 ? ' · ' + c.cycles + ' cicli' : '');
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  var lastLoaded = { timer: null, swim: null };
  var ICON_TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 12H7zm4 2v8h1.6v-8zm2.4 0v8H14v-8z"/></svg>';
  var ICON_CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 16.2 5.3 12l-1.4 1.4 5.6 5.6L20.1 8.4 18.7 7z"/></svg>';

  function itemHTML(key, name, cfg, on, deletable) {
    var swim = swimMode();
    return '<li class="item">' +
      '<button type="button" class="item-main" data-load="' + esc(key) + '"' + (on ? ' aria-current="true"' : '') + '>' +
        '<span class="item-name">' + esc(name) + '</span>' +
        '<span class="item-meta">' + meta(cfg) + '</span>' +
        (swim ? '<span class="strip" aria-hidden="true">' + stripHTML(cfg) + '</span>' : '') +
      '</button>' +
      (on ? '<span class="item-on">' + ICON_CHECK + '</span>' : '') +
      (swim && deletable ? '<button type="button" class="item-queue" data-queue="' + esc(key.slice(2)) + '" aria-label="Aggiungi ' + esc(name) + ' in coda">+ Coda</button>' : '') +
      (deletable ? '<button type="button" class="item-del" data-del="' + esc(key.slice(2)) + '" aria-label="Elimina ' + esc(name) + '">' + ICON_TRASH + '</button>' : '') +
    '</li>';
  }
  function renderLib() {
    var cs = currentSaved(), cp = cs ? null : currentPreset();
    var swim = swimMode();
    var saved = savedItems().slice().sort(function (a, b) { return b.used - a.used; });
    $('libTitle').textContent = swim ? 'Allenamenti nuoto' : 'Allenamenti';
    $('savedList').innerHTML = saved.length
      ? saved.map(function (w) { return itemHTML('s:' + w.id, w.name, w.cfg, cs && cs.id === w.id, true); }).join('')
      : '<li class="empty">Nessun allenamento salvato.<br>' + (swim ? 'Prepara le serie' : 'Imposta tempi e round') + ', poi tocca «Salva».</li>';
    $('presetLabel').textContent = swim ? 'Da zero' : 'Predefiniti';
    $('presetList').innerHTML = swim
      ? '<li class="item"><button type="button" class="item-main" data-load="new"><span class="item-name">Nuova sessione</span><span class="item-meta">Svuota la coda</span></button></li>'
      : PRESETS.map(function (p, i) { return itemHTML('p:' + i, p.name, p.cfg, cp === p, false); }).join('');
  }

  /* ---- Overlays: one manager for sheet, dialog and done screen ----
     Animated in and out, Esc / backdrop close, focus goes in and comes back. */
  var layers = [];
  function reduceMotion() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function openLayer(wrap, focusEl) {
    // A layer closed a moment ago may still have its "hide" pending: cancel it, or the
    // reopened layer (e.g. a second dialog right after the first) is hidden and the app looks frozen.
    clearTimeout(wrap._hideT);
    layers.push({ wrap: wrap, back: document.activeElement });
    wrap.hidden = false;
    document.body.classList.add('locked');
    // A text field gets the focus right away, still inside the tap: only then does the
    // iPhone open the keyboard (later, it needs a second tap on the field).
    var typing = focusEl && focusEl.tagName === 'INPUT';
    if (typing) focusEl.focus({ preventScroll: true });
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      wrap.classList.add('open');
      if (focusEl && !typing) focusEl.focus({ preventScroll: true });
    }); });
  }
  function closeLayer(wrap) {
    var i = -1; layers.forEach(function (l, k) { if (l.wrap === wrap) i = k; });
    if (i < 0) return;
    var back = layers[i].back; layers.splice(i, 1);
    wrap.classList.remove('open');
    clearTimeout(wrap._hideT);
    wrap._hideT = setTimeout(function () { if (!wrap.classList.contains('open')) wrap.hidden = true; }, reduceMotion() ? 0 : 280);
    if (!layers.length) document.body.classList.remove('locked');
    if (back && back.focus && document.contains(back)) back.focus({ preventScroll: true });
  }

  // ask(): one dialog for confirmations and for typing a name.
  // Resolves with true / the typed text, or null when cancelled.
  var dlg = null;
  function ask(o) {
    return new Promise(function (resolve) {
      if (dlg) dlgEnd(null); // close the old one properly, so the layer stack stays right
      $('dlgTitle').textContent = o.title;
      $('dlgText').textContent = o.text || ''; $('dlgText').hidden = !o.text;
      $('dlgErr').textContent = '';
      var inp = $('dlgInput'); inp.hidden = !o.input;
      if (o.input) { inp.value = o.input.value || ''; inp.placeholder = o.input.placeholder || ''; }
      $('dlgOk').textContent = o.ok || 'OK';
      $('dlgOk').classList.toggle('danger', !!o.danger);
      $('dlgCancel').textContent = o.cancel || 'Annulla';
      // Tapping the second button can mean a real choice (false); leaving the dialog is always null.
      dlg = { resolve: resolve, validate: o.validate, input: !!o.input, cancelValue: o.cancel ? false : null };
      openLayer($('dlg'), o.input ? inp : $('dlgCancel'));
    });
  }
  function dlgEnd(value) { if (!dlg) return; var d = dlg; dlg = null; closeLayer($('dlg')); d.resolve(value); }
  function shake(node) { node.classList.remove('shake'); void node.offsetWidth; node.classList.add('shake'); }

  // Confirmation screen: big check that draws itself, then fades away.
  var doneT = 0, doneHideT = 0;
  function done(title, sub) {
    var w = $('done');
    $('doneTitle').textContent = title; $('doneSub').textContent = sub || '';
    clearTimeout(doneT); clearTimeout(doneHideT);
    w.classList.remove('open'); w.hidden = false;
    requestAnimationFrame(function () { requestAnimationFrame(function () { w.classList.add('open'); }); });
    doneT = setTimeout(function () {
      w.classList.remove('open');
      doneHideT = setTimeout(function () { if (!w.classList.contains('open')) w.hidden = true; }, reduceMotion() ? 0 : 260);
    }, 1300);
  }

  /* ---- Workouts: actions ---- */
  function openLib() { renderLib(); openLayer($('lib'), $('lib').querySelector('.close-btn')); }
  function closeLib() { closeLayer($('lib')); }
  function applyCfg(cfg) {
    FIELDS.forEach(function (f) { state.cfg[f.key] = cfg[f.key]; $('in-' + f.key).value = fieldText(f, cfg[f.key]); });
    configChanged();
  }
  function loadSwim(cfg) { state.swim = cleanSwim(cfg); openSeries = null; renderSwim(); configChanged(); }
  function emptyQueue() { loadSwim({ prep: state.swim.prep, series: [] }); lastLoaded.swim = null; closeLib(); }
  function loadKey(key) {
    if (key === 'new') {
      var n = state.swim.series.length;
      if (!n || currentSaved()) { emptyQueue(); return; }
      ask({ title: 'Svuotare la coda?', text: 'Le ' + n + ' serie in coda non sono salvate con un nome.', ok: 'Svuota', danger: true })
        .then(function (yes) { if (yes) emptyQueue(); });
      return;
    }
    if (key.indexOf('p:') === 0) { applyCfg(PRESETS[Number(key.slice(2))].cfg); lastLoaded.timer = null; }
    else {
      var w = byId(key.slice(2)); if (!w) return;
      if (swimMode()) loadSwim(w.cfg); else applyCfg(w.cfg);
      w.used = Date.now(); lastLoaded[state.mode] = w.id; save();
    }
    closeLib();
  }
  // Puts a saved swimming workout at the end of the queue, after what is already there.
  function queueSaved(id) {
    var w = byId(id); if (!w) return;
    var room = MAX_SERIES - state.swim.series.length, add = w.cfg.series;
    if (add.length > room) { done('Coda piena', 'Massimo ' + MAX_SERIES + ' serie'); return; }
    add.forEach(function (x) { state.swim.series.push(cleanSeries(x)); });
    w.used = Date.now();
    lastLoaded.swim = null;
    renderSwim(); configChanged(); closeLib();
    done('In coda', w.name);
  }
  function saveFlow() {
    var mode = state.mode, cur = currentSaved() || byId(lastLoaded[mode]);
    ask({
      title: 'Salva allenamento',
      text: meta(activeCfg()),
      input: { value: cur ? cur.name : '', placeholder: swimMode() ? 'Nome, es. Soglia 15 giri' : 'Nome, es. Circuito gambe' },
      ok: 'Salva',
      validate: function (v) {
        if (!v) return 'Scrivi un nome.';
        if (!findByName(v) && savedItems().length >= MAX_SAVED) return 'Hai già ' + MAX_SAVED + ' allenamenti salvati: eliminane uno.';
        return '';
      }
    }).then(function (name) {
      if (!name) return null;
      var existing = findByName(name);
      if (!existing) {
        var w = { id: newId(), name: name, cfg: copyCfg(activeCfg()), used: Date.now() };
        savedItems().push(w); lastLoaded[mode] = w.id;
        return ['Salvato', name];
      }
      if (sameActive(existing.cfg, activeCfg())) { existing.used = Date.now(); lastLoaded[mode] = existing.id; return ['Già salvato', existing.name]; }
      return ask({
        title: 'Sostituire «' + existing.name + '»?',
        text: 'Attuale: ' + meta(existing.cfg) + '\nNuovo: ' + meta(activeCfg()),
        ok: 'Sostituisci'
      }).then(function (yes) {
        if (!yes) return null;
        existing.cfg = copyCfg(activeCfg()); existing.name = name; existing.used = Date.now(); lastLoaded[mode] = existing.id;
        return ['Aggiornato', name];
      });
    }).then(function (r) {
      if (!r) return;
      save(); paintSummary(); done(r[0], r[1]);
    });
  }
  function deleteFlow(id) {
    var w = byId(id); if (!w) return;
    ask({
      title: 'Eliminare «' + w.name + '»?',
      text: 'Verrà cancellato da questo telefono e non si potrà recuperare.',
      ok: 'Elimina', danger: true
    }).then(function (yes) {
      if (!yes) return;
      setSavedItems(savedItems().filter(function (x) { return x.id !== id; }));
      if (lastLoaded[state.mode] === id) lastLoaded[state.mode] = null;
      save(); renderLib(); paintSummary(); done('Eliminato', w.name);
    });
  }

  // Steppers: tap = one step, hold = repeat faster. The step lands on release, not on touch:
  // starting a scroll with a finger on a button (browser sends pointercancel) must change nothing.
  var hold = { t: null, i: null, btn: null, fired: false, upT: 0 };
  function holdStop() { clearTimeout(hold.t); clearInterval(hold.i); hold.t = hold.i = hold.btn = null; }
  function wireSteppers(container) {
    container.addEventListener('pointerdown', function (e) {
      var b = e.target.closest('button[data-key]'); if (!b) return;
      e.preventDefault();
      // A number typed but not confirmed yet must count before the step (typed 45, then + = 50).
      // preventDefault keeps the focus in the field, so confirm it by hand (this also closes the keyboard).
      var a = document.activeElement;
      if (a && a.tagName === 'INPUT' && a.id.indexOf('in-') === 0) a.blur();
      var k = b.dataset.key, d = Number(b.dataset.dir);
      holdStop();
      hold.btn = b; hold.fired = false;
      hold.t = setTimeout(function () { hold.fired = true; nudge(k, d); hold.i = setInterval(function () { nudge(k, d); }, 90); }, 420);
    });
    container.addEventListener('pointerup', function (e) {
      var b = hold.btn, tap = b && !hold.fired && e.target.closest('button[data-key]') === b;
      if (b) hold.upT = Date.now(); // the click that follows was already handled here
      holdStop();
      if (tap) nudge(b.dataset.key, Number(b.dataset.dir));
    });
    ['pointerleave', 'pointercancel'].forEach(function (ev) { container.addEventListener(ev, holdStop); });
    // A notification or app switch while holding a button: the finger lift never arrives, stop repeating.
    window.addEventListener('blur', holdStop);
    document.addEventListener('visibilitychange', holdStop);
    container.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-key]');
      // Keyboard, VoiceOver or Switch Control: a click with no finger/mouse press just before it.
      if (b && Date.now() - hold.upT > 700) nudge(b.dataset.key, Number(b.dataset.dir));
    });
    container.addEventListener('change', function (e) {
      if (e.target.matches('input[id^="in-"]')) setValue(e.target.id.slice(3), e.target.value);
    });
  }

  /* ---- Run screen ---- */
  var trackSeries = null; // swimming: the track shows the laps of the series in progress
  function buildTrack(count) {
    el.track.innerHTML = '';
    el.track.classList.toggle('dense', count > 30);
    for (var r = 0; r < count; r++) {
      var s = document.createElement('div'); s.className = 'seg'; s.appendChild(document.createElement('i'));
      el.track.appendChild(s);
    }
    painted = {};
  }
  function paintTrack(p, el2) {
    var segs = el.track.children, rounds = segs.length;
    for (var r = 0; r < rounds; r++) {
      var fill;
      if (finished) fill = 1;
      else if (p.type === 'prep') fill = 0;
      else if (r + 1 < p.round) fill = 1;
      else if (r + 1 > p.round) fill = 0;
      else fill = p.type === 'work' ? (el2 - p.start) / p.dur : 1;
      var w = Math.round(Math.min(1, Math.max(0, fill)) * 1000) / 10 + '%';
      if (painted['seg' + r] !== w) { painted['seg' + r] = w; segs[r].firstChild.style.width = w; }
    }
  }
  // What comes after phase i. A new series also shows its label, as a colour dot and by name.
  function swimNextText(i) {
    var p = plan.phases[i], n = plan.phases[i + 1];
    if (!n) return 'Ultima fase';
    if (n.type === 'rest') return 'Poi riposo ' + clockText(n.dur / 1000);
    if (n.type === 'seriesRest') return 'Poi recupero ' + clockText(n.dur / 1000);
    if (p.type === 'prep' || n.series !== p.series) {
      var z = zoneByKey(n.zone);
      return '<span class="next-dot" style="--c: var(' + z.color + ')"></span>Poi ' + z.name + ' · ' + n.rounds + ' × ' + clockText(n.dur / 1000);
    }
    return 'Poi giro ' + n.round + '/' + n.rounds + ' · ' + clockText(n.dur / 1000);
  }
  function render(t) {
    var swim = swimMode(), c = state.cfg, type, remainMs, p, next = '';
    if (finished) {
      type = 'done'; remainMs = 0; p = plan.phases[plan.phases.length - 1];
      next = 'Allenamento completato';
    } else {
      p = plan.phases[idx]; type = p.type; remainMs = p.end - t;
      var n = plan.phases[idx + 1];
      next = swim ? swimNextText(idx) : n ? 'Poi ' + PHASE_NAME[n.type].toLowerCase() + ' ' + shortDur(n.dur / 1000) : 'Ultima fase';
    }
    if (swim && trackSeries !== p.series) { buildTrack(p.rounds); trackSeries = p.series; }
    // Swimming: the work colour comes from the label of the series.
    var zone = swim && type === 'work' ? p.zone : '';
    if (el.run.dataset.phase !== type || (el.run.dataset.zone || '') !== zone) {
      el.run.dataset.phase = type; el.run.dataset.zone = zone;
      setBarColor(zone || (swim && type === 'prep' ? 'swimPrep' : type));
    }
    var digits = fmt(Math.ceil(remainMs / 1000));
    var title = zone ? esc(zoneByKey(zone).name) + '<span class="phase-x"> · ' + p.round + '/' + p.rounds + '</span>' : PHASE_NAME[type];
    if (painted.phase !== title) { paint(el.phaseName, 'phase', title, true); fitPhase(); }
    paint(el.digits, 'digits', digits);
    if (digits.length !== fitLen) fitDigits();
    paint(el.nextUp, 'next', next, true);
    paint(el.totRemain, 'tot', fmt(Math.ceil((plan.total - Math.min(t, plan.total)) / 1000)));
    paint(el.statRoundLabel, 'roundLabel', swim ? 'Giro' : 'Round');
    paint(el.statCycleLabel, 'cycleLabel', swim ? 'Serie' : 'Ciclo');
    if (swim) {
      paint(el.statRound, 'round', p.round + '<small>/' + p.rounds + '</small>', true);
      paint(el.statCycle, 'cycle', (p.series + 1) + '<small>/' + state.swim.series.length + '</small>', true);
    } else {
      paint(el.statRound, 'round', (finished ? c.rounds : p.round) + '<small>/' + c.rounds + '</small>', true);
      paint(el.statCycle, 'cycle', (finished ? c.cycles : p.cycle) + '<small>/' + c.cycles + '</small>', true);
    }
    paintTrack(p, t);
  }
  // Size the digits to the space really available: widest that fits, measured, not guessed.
  var fitLen = 0;
  function fitDigits() {
    if (el.run.hidden) return;
    var box = el.digits.parentNode, d = el.digits;
    var W = box.clientWidth, H = box.clientHeight - el.nextUp.offsetHeight - 6;
    if (W <= 0 || H <= 0) return;
    d.style.fontSize = '100px';
    var s = Math.min((W * 0.96) / d.scrollWidth, (H * 0.96) / d.offsetHeight) * 100;
    d.style.fontSize = Math.max(24, Math.floor(s)) + 'px';
    fitLen = d.textContent.length;
  }
  // Long labels ("Potenza aerobica", "Pausa ciclo") shrink to stay on one line on narrow phones.
  // The title box keeps a fixed height (CSS), so the digits below never move or resize when it shrinks.
  function fitPhase() {
    var n = el.phaseName;
    n.style.fontSize = '';
    if (el.run.hidden || n.scrollWidth <= n.clientWidth) return;
    n.style.fontSize = Math.floor(parseFloat(getComputedStyle(n).fontSize) * n.clientWidth / n.scrollWidth * 0.98) + 'px';
  }
  function fitRun() { fitPhase(); fitDigits(); }
  window.addEventListener('resize', fitRun);
  if (window.ResizeObserver) new ResizeObserver(function () { fitDigits(); }).observe(el.digits.parentNode);
  window.addEventListener('orientationchange', function () { setTimeout(fitRun, 250); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitRun);

  function paintButton() {
    var k = clock.running ? 'pause' : (finished ? 'again' : 'play');
    paint(el.playIcon, 'icon', ICON[k], true);
    el.playBtn.setAttribute('aria-label', { pause: 'Pausa', again: 'Ricomincia', play: 'Riprendi' }[k]);
    el.run.classList.toggle('paused', !clock.running);
  }

  /* ---- Loop ----
     requestAnimationFrame redraws while the page is visible; a tiny worker
     keeps sounds queued if the browser throttles the page. Both only READ
     the clock, they never advance it. */
  var loop = { raf: 0, worker: null };
  function tick() {
    // A late tick (worker message already on its way) after the workout was closed must not
    // repaint it, or the setup screen gets the phase colour.
    if (el.run.hidden) return;
    var t = elapsed();
    if (clock.running && t >= plan.total) { complete(); return; }
    if (!finished) idx = phaseIndexAt(plan.phases, t);
    soundsQueue(t);
    render(t);
  }
  function frame() { tick(); if (clock.running) loop.raf = requestAnimationFrame(frame); }
  function loopStart() {
    cancelAnimationFrame(loop.raf); loop.raf = requestAnimationFrame(frame);
    if (!loop.worker) {
      try {
        var src = 'var h=setInterval(function(){postMessage(0)},100);onmessage=function(){clearInterval(h);close()}';
        loop.worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
        loop.worker.onmessage = tick;
      } catch (e) { loop.worker = null; }
    }
  }
  function loopStop() {
    cancelAnimationFrame(loop.raf); loop.raf = 0;
    if (loop.worker) { try { loop.worker.postMessage(0); loop.worker.terminate(); } catch (e) {} loop.worker = null; }
  }

  /* ---- Actions ---- */
  function play() {
    if (finished) { finished = false; clockSet(0); }
    audioUnlock(); keepAwake();
    clockStart(); audio.queued = {};
    loopStart(); tick(); paintButton();
  }
  function pause() {
    clockStop(); soundsCancel(); loopStop(); tick(); paintButton();
  }
  function complete() {
    clockStop(); clockSet(plan.total); finished = true;
    loopStop(); render(plan.total); paintButton();
  }
  function jump(ms) {
    ms = Math.max(0, Math.min(plan.total, ms));
    soundsCancel(); clockSet(ms);
    if (ms >= plan.total) { complete(); return; }
    finished = false; tick(); paintButton();
  }
  function skipNext() { if (finished) return; jump(plan.phases[phaseIndexAt(plan.phases, elapsed())].end); }
  function skipPrev() {
    if (finished) { jump(plan.phases[plan.phases.length - 1].start); return; }
    var t = elapsed(), i = phaseIndexAt(plan.phases, t), p = plan.phases[i];
    jump(t - p.start > 2000 || i === 0 ? p.start : plan.phases[i - 1].start);
  }
  // Swimming: a series still in the form must never be dropped without asking.
  function startPressed() {
    // Unlock the audio inside the tap itself: after the confirmation dialog the tap is
    // "over" and the iPhone would keep the beeps muted.
    audioUnlock();
    if (!swimMode()) { startRun(); return; }
    if (!state.swim.series.length) { pushDraft(); renderSwim(); configChanged(); startRun(); return; }
    if (!state.swimDraftDirty || state.swim.series.length >= MAX_SERIES) { startRun(); return; }
    var d = state.swimDraft;
    ask({
      title: 'La serie ' + (state.swim.series.length + 1) + ' non è in coda',
      text: zoneByKey(d.zone).name + ' · ' + rowSub(d),
      ok: 'Aggiungi e avvia',
      cancel: 'Avvia senza'
    }).then(function (add) {
      if (add === null) return;
      if (add) { pushDraft(); renderSwim(); configChanged(); }
      startRun();
    });
  }
  // Opened from the Home Screen icon the app already fills the screen: asking for fullscreen
  // again only makes the screen flash and jump. In a browser tab it hides the address bar.
  function installedApp() {
    var mm = window.matchMedia;
    return navigator.standalone === true ||
      !!(mm && (mm('(display-mode: fullscreen)').matches || mm('(display-mode: standalone)').matches));
  }
  function enterFullscreen() {
    if (installedApp()) return;
    try {
      var d = document.documentElement, fs = d.requestFullscreen || d.webkitRequestFullscreen;
      if (fs) { var r = fs.call(d); if (r && r.catch) r.catch(function () {}); }
    } catch (e) {}
  }
  function exitFullscreen() {
    try {
      if (document.fullscreenElement && document.exitFullscreen) { var r = document.exitFullscreen(); if (r && r.catch) r.catch(function () {}); }
      else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
    } catch (e) {}
  }
  function startRun() {
    openRun();
    enterFullscreen();
  }
  function openRun() {
    var cur = currentSaved(); if (cur) { cur.used = Date.now(); save(); }
    plan = buildPlan();
    clockReset();
    runOpenedAt = now();
    trackSeries = null;
    buildTrack(swimMode() ? state.swim.series[0].rounds : state.cfg.rounds);
    if (swimMode()) trackSeries = 0;
    el.run.classList.toggle('swim', swimMode());
    delete el.run.dataset.phase; delete el.run.dataset.zone; // force the first render to set the phase and the bar colour
    el.setup.hidden = true; $('startBar').hidden = true; el.run.hidden = false;
    window.scrollTo(0, 0);
    play();
    fitDigits();
  }
  /* The strip at the top of the phone (clock, battery) is coloured by the phone,
     not by the page. Tell it the new colour on every phase change, and the
     setup colour when leaving the workout. */
  var themeMeta = document.querySelector('meta[name="theme-color"]');
  if (!themeMeta) { themeMeta = document.createElement('meta'); themeMeta.name = 'theme-color'; document.head.appendChild(themeMeta); }
  var BAR_VAR = {
    prep: '--prep', work: '--work', rest: '--rest', cycleRest: '--cycle', done: '--done', setup: '--bg',
    ve: '--z-ve', pa: '--z-pa', so: '--z-so', ae: '--z-ae', swimPrep: '--swim-prep', seriesRest: '--recover'
  };
  function setBarColor(type) {
    var c = getComputedStyle(document.documentElement).getPropertyValue(BAR_VAR[type] || '--bg').trim();
    if (!c || themeMeta.getAttribute('content') === c) return;
    themeMeta.setAttribute('content', c);
    document.documentElement.style.backgroundColor = type === 'setup' ? '' : c;
  }

  function closeRun() {
    clockStop(); soundsCancel(); loopStop();
    clockReset();
    el.run.hidden = true; el.setup.hidden = false; $('startBar').hidden = false;
    delete el.run.dataset.phase; delete el.run.dataset.zone; setBarColor('setup');
    exitFullscreen(); // also when leaving with Esc
    reloadIfIdle();   // a new version arrived during the workout
  }

  /* ---- Wiring ---- */
  load();
  buildRows();
  $('rowsSwim').innerHTML = stepperHTML('sw:prep', SWIM_FIELDS.prep, state.swim.prep);
  wireSteppers($('rowsTime')); wireSteppers($('rowsReps')); wireSteppers($('rowsSwim')); wireSteppers(el.seriesList); wireSteppers(el.draftCard);
  renderSwim();
  setMode(state.mode);
  el.tabTimer.addEventListener('click', function () { setMode('timer'); });
  el.tabSwim.addEventListener('click', function () { setMode('swim'); });
  el.addSeries.addEventListener('click', addDraft);
  el.draftCard.addEventListener('click', function (e) {
    var z = e.target.closest('[data-zone]'); if (z) setDraftZone(z.dataset.zone);
  });
  el.seriesList.addEventListener('click', function (e) {
    var card = e.target.closest('.qitem'); if (!card) return;
    var a = e.target.closest('[data-act]'); if (a) { seriesAction(a.dataset.act, card.dataset.id); return; }
    var z = e.target.closest('[data-zone]'); if (z) setSeriesZone(card.dataset.id, z.dataset.zone);
  });
  // Ask the browser not to clear our storage when space runs low (honoured on Android/Chrome).
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) {}

  $('openLib').addEventListener('click', openLib);
  $('saveBtn').addEventListener('click', saveFlow);
  $('lib').addEventListener('click', function (e) {
    if (e.target.closest('[data-close]')) { closeLib(); return; }
    var d = e.target.closest('[data-del]'); if (d) { deleteFlow(d.dataset.del); return; }
    var q = e.target.closest('[data-queue]'); if (q) { queueSaved(q.dataset.queue); return; }
    var l = e.target.closest('[data-load]'); if (l) loadKey(l.dataset.load);
  });
  $('dlgForm').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!dlg) return;
    var v = dlg.input ? $('dlgInput').value.replace(/\s+/g, ' ').trim() : true;
    var err = dlg.validate ? dlg.validate(v) : '';
    if (err) { $('dlgErr').textContent = err; $('dlgInput').focus(); shake($('dlgForm')); return; }
    dlgEnd(v);
  });
  $('dlgCancel').addEventListener('click', function () { dlgEnd(dlg ? dlg.cancelValue : null); });
  $('dlg').addEventListener('click', function (e) { if (e.target.classList.contains('backdrop')) dlgEnd(null); });
  $('dlgInput').addEventListener('input', function () { $('dlgErr').textContent = ''; });
  $('done').addEventListener('click', function () { clearTimeout(doneT); $('done').classList.remove('open'); $('done').hidden = true; });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !layers.length) return;
    var top = layers[layers.length - 1].wrap;
    if (top.id === 'dlg') dlgEnd(null); else closeLib();
  });
  $('optSound').checked = state.sound;
  $('optAwake').checked = state.awake;
  // Replay the switch pulse on every change.
  function pulse(input) { var t = input.nextElementSibling; t.classList.remove('pulse'); void t.offsetWidth; t.classList.add('pulse'); }
  $('optSound').addEventListener('change', function (e) { pulse(e.target); state.sound = e.target.checked; save(); if (!state.sound) soundsCancel(); else audioUnlock(); });
  $('optAwake').addEventListener('change', function (e) { pulse(e.target); state.awake = e.target.checked; save(); if (state.awake) keepAwake(); else letSleep(); });

  $('startBtn').addEventListener('click', startPressed);

  // The workout screen opens right where the finger is: the second tap of a quick double tap
  // on Avvia would land on pause / next / close. Taps in the first moment after opening are ignored.
  var runOpenedAt = -1e9;
  function runTap(fn) { return function () { if (!el.run.hidden && now() - runOpenedAt > 600) fn(); }; }
  $('closeBtn').addEventListener('click', runTap(closeRun));
  $('playBtn').addEventListener('click', runTap(function () { clock.running ? pause() : play(); }));
  $('prevBtn').addEventListener('click', runTap(skipPrev));
  $('nextBtn').addEventListener('click', runTap(skipNext));

  document.addEventListener('keydown', function (e) {
    if (el.run.hidden) return;
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) clock.running ? pause() : play(); }
    else if (e.key === 'ArrowRight') skipNext();
    else if (e.key === 'ArrowLeft') skipPrev();
    else if (e.key === 'Escape') closeRun();
  });
  // Screen on from the moment the page opens, no tap needed where the browser allows it.
  // A watchdog re-arms it every 5 s if anything switched it off. Any touch also re-arms it.
  keepAwake();
  setInterval(function () { if (state.awake && !awakeHolding()) keepAwake(); }, 5000);
  window.addEventListener('pageshow', keepAwake);
  window.addEventListener('focus', keepAwake);
  document.addEventListener('pointerdown', function () { if (state.awake && !awake.lock) keepAwake(); }, true);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') { awake.quick = 0; return; }
    keepAwake();
    if (clock.running) {
      // The phone may have paused the audio clock while the app was in the background:
      // wake it and queue the beeps again from the real time, so none arrive late or in a burst.
      audioUnlock(); soundsCancel(); loopStart(); tick();
    }
  });
  // iPhone: a two-finger pinch zooms the whole app and leaves it zoomed. It is an app, not a page.
  ['gesturestart', 'gesturechange'].forEach(function (ev) {
    document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false });
  });

  /* ---- Offline / installable app ---- */
  // When a new version is published it is installed in the background, and the page reloads
  // only while it is out of sight (app in the background), never in front of the user
  // (that was the flash right after opening the app) and never during a workout.
  // The files on screen are already the newest: the service worker fetches them from the network first.
  var reloadPending = false, reloading = false;
  function reloadIfIdle() {
    if (!reloadPending || reloading || !el.run.hidden || document.visibilityState !== 'hidden') return;
    reloading = true; location.reload();
  }
  document.addEventListener('visibilitychange', reloadIfIdle);
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController) { hadController = true; return; }
      reloadPending = true; reloadIfIdle();
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
        reg.update().catch(function () {});
        document.addEventListener('visibilitychange', function () {
          if (document.visibilityState === 'visible') reg.update().catch(function () {});
        });
      }).catch(function () {});
    });
  }
})();
