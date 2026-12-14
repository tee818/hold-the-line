// Hold the Line, standalone edition.
// The app was first built inside Claude, which gave it a database, a mic and an AI.
// This file gives it the same things on its own: your data in this browser (IndexedDB),
// the browser's own speech recognition for "Speak it", real call recording, backups,
// and an AI connection that goes through your own small backend (see functions/).
(function () {
  'use strict';

  // ---------- IndexedDB ----------
  const DB_NAME = 'hold-the-line', DB_VER = 1;
  let dbp = null;
  function idb() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, DB_VER);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('docs')) d.createObjectStore('docs');
        if (!d.objectStoreNames.contains('recs')) d.createObjectStore('recs', { keyPath: 'id' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  function tx(store, mode, fn) {
    return idb().then(d => new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      fn(t.objectStore(store));
      t.oncomplete = () => res();
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    }));
  }
  async function allDocs() {
    const d = await idb();
    return new Promise((res, rej) => {
      const t = d.transaction('docs', 'readonly'), s = t.objectStore('docs'), out = [];
      const c = s.openCursor();
      c.onsuccess = () => { const cur = c.result; if (cur) { out.push([cur.key, cur.value]); cur.continue(); } else res(out); };
      c.onerror = () => rej(c.error);
    });
  }
  const putDoc = (k, v) => tx('docs', 'readwrite', s => { s.put(v, k); });
  const delDoc = k => tx('docs', 'readwrite', s => { s.delete(k); });
  const clearDocs = () => tx('docs', 'readwrite', s => { s.clear(); });

  // A tiny stand-in for the database the app used inside Claude: one collection of documents.
  const fakeDb = {
    collection() {
      return {
        async get() {
          const docs = (await allDocs()).map(([id, v]) => ({ id, data: () => v }));
          return { docs, metadata: { fromCache: false } };
        },
        doc(id) {
          return {
            set: v => putDoc(id, JSON.parse(JSON.stringify(v))),
            delete: () => delDoc(id),
          };
        },
      };
    },
  };

  // ---------- AI connection ----------
  const AI_KEY = 'htl_ai';
  const aiCfg = () => { try { return JSON.parse(localStorage.getItem(AI_KEY) || 'null') || {}; } catch (e) { return {}; } };
  const aiReady = () => { const c = aiCfg(); return !!(c.url && c.key); };
  function aiSave(url, key) { localStorage.setItem(AI_KEY, JSON.stringify({ url: String(url || '').trim(), key: String(key || '').trim() })); }
  function aiClear() { localStorage.removeItem(AI_KEY); }

  async function aiCall(body, signal) {
    const c = aiCfg();
    if (!c.url || !c.key) { const e = new Error('AI not set up'); e.code = 'not_set_up'; throw e; }
    let r;
    try {
      r = await fetch(c.url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-HTL-Key': c.key }, body: JSON.stringify(body), signal });
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      const er = new Error('Could not reach your AI connection'); er.code = 'offline'; throw er;
    }
    let j = {};
    try { j = await r.json(); } catch (e) {}
    if (!r.ok) { const e = new Error(j.error || ('HTTP ' + r.status)); e.code = r.status === 401 ? 'not_granted' : r.status === 429 ? 'rate_limited' : (j.error || 'http_' + r.status); e.status = r.status; throw e; }
    return j;
  }
  function parseJson(t) {
    t = String(t || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    try { return JSON.parse(t); } catch (e) {}
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
    throw new Error('Not JSON');
  }
  function makeSample() {
    const body = (input, opts) => {
      const o = opts || {};
      const b = { tier: o.modelTier === 'quick' ? 'quick' : 'full' };
      if (Array.isArray(input)) b.messages = input.map(m => ({ role: m.role, content: String(m.content) }));
      else b.prompt = String(input);
      return b;
    };
    const SAM = async (input, opts) => { const j = await aiCall(body(input, opts), opts && opts.signal); return { text: j.text || '' }; };
    SAM.json = async (input, opts) => { const j = await aiCall(body(input, opts), opts && opts.signal); return parseJson(j.text); };
    return SAM;
  }
  async function aiTest() { return aiCall({ ping: 1 }); }

  // ---------- speech recognition (one engine, shared) ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const voiceIn = { owner: null, rec: null };
  function newRec() {
    const r = new SR();
    r.lang = (navigator.language || 'en-US');
    r.interimResults = true;
    r.continuous = true;
    return r;
  }

  // "Speak it" buttons: the same shape the app used inside Claude.
  function makeDictation() {
    if (!SR) return null;
    const cbs = { partial: [], final: [], state: [] };
    const emit = (k, v) => cbs[k].forEach(f => { try { f(v); } catch (e) {} });
    let rec = null;
    const D = {
      onPartial: f => cbs.partial.push(f),
      onFinal: f => cbs.final.push(f),
      onState: f => cbs.state.push(f),
      start() {
        return new Promise((resolve, reject) => {
          transcriber.pause();
          try { rec && rec.abort(); } catch (e) {}
          rec = newRec(); voiceIn.owner = 'dict'; voiceIn.rec = rec;
          rec.onstart = () => { emit('state', { state: 'listening' }); resolve(); };
          rec.onresult = ev => {
            let interim = '';
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
              const res = ev.results[i];
              if (res.isFinal) { const t = res[0].transcript.trim(); if (t) { emit('final', { text: t }); transcriber.heard(t); } }
              else interim += res[0].transcript;
            }
            emit('partial', { text: interim });
          };
          rec.onerror = ev => {
            if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { const e = new Error('mic'); e.code = 'not_granted'; reject(e); }
          };
          rec.onend = () => {
            if (voiceIn.rec === rec) { voiceIn.owner = null; voiceIn.rec = null; }
            rec = null; emit('partial', { text: '' }); emit('state', { state: 'idle' });
            transcriber.resume();
          };
          try { rec.start(); } catch (e) { reject(e); }
        });
      },
      stop() { try { rec && rec.stop(); } catch (e) {} return Promise.resolve(); },
    };
    return D;
  }

  // While a call is being recorded, this keeps a running transcript of what you say.
  const transcriber = {
    on: false, paused: false, rec: null, lines: [], t0: 0, onUpdate: null, interim: '', failed: '',
    start(t0, onUpdate) {
      this.on = true; this.paused = false; this.lines = []; this.t0 = t0; this.onUpdate = onUpdate; this.interim = ''; this.failed = SR ? '' : 'none';
      this._go();
    },
    stop() { this.on = false; this._halt(); const l = this.lines; return l; },
    pause() { if (!this.on) return; this.paused = true; this._halt(); },
    resume() { if (!this.on || !this.paused) return; this.paused = false; setTimeout(() => this._go(), 250); },
    heard(text) { if (this.on && this.paused) this._push('me', text); },
    _push(who, text) { this.lines.push({ who, text, at: Date.now() - this.t0 }); this.interim = ''; this.onUpdate && this.onUpdate(); },
    _halt() { const r = this.rec; this.rec = null; if (r) { try { r.onend = null; r.abort(); } catch (e) {} } this.interim = ''; },
    _go() {
      if (!SR || !this.on || this.paused || this.rec || this.failed) return;
      const r = newRec(); this.rec = r; voiceIn.owner = 'rec'; voiceIn.rec = r;
      r.onresult = ev => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          if (res.isFinal) { const t = res[0].transcript.trim(); if (t) this._push('me', t); }
          else interim += res[0].transcript;
        }
        this.interim = interim; this.onUpdate && this.onUpdate();
      };
      r.onerror = ev => {
        if (ev.error === 'audio-capture' || ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { this.failed = ev.error; this.onUpdate && this.onUpdate(); }
      };
      r.onend = () => {
        if (this.rec === r) this.rec = null;
        if (voiceIn.rec === r) { voiceIn.owner = null; voiceIn.rec = null; }
        if (this.on && !this.paused && !this.failed) setTimeout(() => this._go(), 300);
      };
      try { r.start(); } catch (e) { this.rec = null; }
    },
  };

  // ---------- recording ----------
  const canRecord = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  function pickMime() {
    const list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    for (const m of list) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) {} }
    return '';
  }
  const recorder = {
    mr: null, stream: null, chunks: [], t0: 0, meta: null, callerLines: [],
    get active() { return !!this.mr; },
    async start(meta, onUpdate) {
      if (this.mr) return;
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const mime = pickMime();
      this.mr = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined);
      this.chunks = []; this.meta = meta || {}; this.callerLines = []; this.t0 = Date.now();
      this.mr.ondataavailable = e => { if (e.data && e.data.size) this.chunks.push(e.data); };
      this.mr.start(1000);
      transcriber.start(this.t0, onUpdate);
      try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
    },
    note(who, text) { if (this.mr && text) this.callerLines.push({ who, text: String(text), at: Date.now() - this.t0 }); },
    stop() {
      return new Promise(resolve => {
        const mr = this.mr; if (!mr) return resolve(null);
        const mine = transcriber.stop();
        mr.onstop = async () => {
          const type = mr.mimeType || (this.chunks[0] && this.chunks[0].type) || 'audio/webm';
          const blob = new Blob(this.chunks, { type });
          const lines = mine.concat(this.callerLines).sort((a, b) => a.at - b.at);
          const rec = { id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), created: this.t0, ms: Date.now() - this.t0, type, size: blob.size, title: this.meta.title || 'Practice call', persona: this.meta.persona || '', lines, blob };
          try { this.stream.getTracks().forEach(t => t.stop()); } catch (e) {}
          this.mr = null; this.stream = null; this.chunks = [];
          if (blob.size) { try { await tx('recs', 'readwrite', s => { s.put(rec); }); } catch (e) { rec.saveError = true; } }
          resolve(rec);
        };
        try { mr.requestData && mr.requestData(); } catch (e) {}
        mr.stop();
      });
    },
  };
  async function listRecs() {
    const d = await idb();
    return new Promise((res, rej) => {
      const t = d.transaction('recs', 'readonly'), r = t.objectStore('recs').getAll();
      r.onsuccess = () => res((r.result || []).sort((a, b) => b.created - a.created));
      r.onerror = () => rej(r.error);
    });
  }
  const delRec = id => tx('recs', 'readwrite', s => { s.delete(id); });
  const putRec = rec => tx('recs', 'readwrite', s => { s.put(rec); });

  // ---------- backup ----------
  const b64 = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
  const unb64 = (s, type) => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type }); };
  async function exportAll(withRecs) {
    const docs = await allDocs();
    const out = { app: 'hold-the-line', v: 1, at: new Date().toISOString(), docs: Object.fromEntries(docs), local: {} };
    ['htl_v1', 'htl_mc'].forEach(k => { const v = localStorage.getItem(k); if (v) out.local[k] = v; });
    const c = aiCfg(); if (c.url) out.aiUrl = c.url;
    if (withRecs) {
      const rs = await listRecs(); out.recs = [];
      for (const r of rs) { const { blob, ...rest } = r; out.recs.push({ ...rest, data: await b64(blob) }); }
    }
    return new Blob([JSON.stringify(out)], { type: 'application/json' });
  }
  async function importAll(file) {
    const j = JSON.parse(await file.text());
    if (!j || j.app !== 'hold-the-line' || !j.docs) throw new Error('This file is not a Hold the Line backup.');
    await clearDocs();
    for (const [k, v] of Object.entries(j.docs)) await putDoc(k, v);
    Object.entries(j.local || {}).forEach(([k, v]) => { try { localStorage.setItem(k, v); } catch (e) {} });
    if (j.aiUrl && !aiCfg().url) aiSave(j.aiUrl, '');
    let n = 0;
    for (const r of (j.recs || [])) { const { data, ...rest } = r; await putRec({ ...rest, blob: unb64(data, r.type) }); n++; }
    return { recs: n };
  }
  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  // ---------- the stand-in for Claude's page tools ----------
  window.claude = {
    use(what) {
      if (what === 'db') return Promise.resolve(window.indexedDB ? fakeDb : null);
      if (what === 'user') return Promise.resolve({ id: async () => 'me' });
      if (what === 'sample') return Promise.resolve(aiReady() ? makeSample() : null);
      if (what === 'dictation') return Promise.resolve(makeDictation());
      return Promise.resolve(null); // no Claude voices outside Claude; the device's voices are used
    },
  };

  window.HTL = { aiCfg, aiReady, aiSave, aiClear, aiTest, makeSample, recorder, transcriber, canRecord, hasSR: !!SR, listRecs, delRec, putRec, exportAll, importAll, download };

  // Install to home screen and work offline.
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
})();
