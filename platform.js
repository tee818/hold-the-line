// Hold the Line, standalone edition.
// The app was first built inside Claude, which gave it a database, a mic and an AI.
// This file gives it the same things on its own: your data in this browser (IndexedDB),
// the browser's own speech recognition for "Speak it", real call recording, backups,
// and an AI connection that uses your own provider keys, the way Bloodink does.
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
  // Works like Bloodink: your own provider keys, typed into Personas & settings,
  // kept in this browser only (never in the code, never in a backup file).
  // OpenRouter carries most models; Azure, Featherless and Tinker are optional.
  const AI_KEY = 'htl_ai2';
  // Featherless models made for adult roleplay, offered to anyone with a Featherless key (checked Dec 17 2026).
  const FL_NSFW = [['ReadyArt/Dark-Scarlett-27B-v2.0', 'Dark Scarlett 27B v2 · NSFW roleplay'], ['ReadyArt/L3.3-The-Omega-Directive-70B-Unslop-v2.1', 'Omega Directive 70B · NSFW roleplay'], ['ReadyArt/Broken-Tutu-24B-Unslop-v2.0', 'Broken Tutu 24B · NSFW roleplay']];
  const OR_MODELS = [["openai/gpt-4o-2024-11-20","GPT-4o (Nov 2024)","OpenAI"],["openai/gpt-4o","GPT-4o","OpenAI"],["openai/gpt-4o-mini","GPT-4o Mini","OpenAI"],["openai/gpt-5.5","GPT-5.5","OpenAI"],["openai/gpt-5.6-sol","GPT-5.6 Sol","OpenAI"],["openai/gpt-5.6-terra","GPT-5.6 Terra","OpenAI"],["openai/gpt-6.3-astra","GPT-6.3 Astra","OpenAI"],["anthropic/claude-opus-5","Claude Opus 5","Anthropic"],["anthropic/claude-opus-4","Claude Opus 4","Anthropic"],["anthropic/claude-sonnet-4.5","Claude Sonnet 4.5","Anthropic"],["anthropic/claude-haiku-4.5","Claude Haiku 4.5","Anthropic"],["deepseek/deepseek-v3.2","DeepSeek V3.2","DeepSeek"],["deepseek/deepseek-r1","DeepSeek R1","DeepSeek"],["deepseek/deepseek-v4-flash","DeepSeek V4 Flash","DeepSeek"],["deepseek/deepseek-v4-pro","DeepSeek V4 Pro","DeepSeek"],["deepseek/deepseek-v4-pro-0813","DeepSeek V4 Pro (Aug)","DeepSeek"],["deepseek/deepseek-chat-v3-0324","DeepSeek V3 0324","DeepSeek"],["deepseek/deepseek-chat-v3.1","DeepSeek V3.1","DeepSeek"],["deepseek/deepseek-v3.1-terminus","DeepSeek V3.1 Terminus","DeepSeek"],["thinkingmachines/inkling","Inkling","Thinking Machines"],["thinkingmachines/inkling-small","Inkling Small","Thinking Machines"],["thinkingmachines/inkling-2-small","Inkling 2 Small","Thinking Machines"],["thinkingmachines/inkling-2-mini","Inkling 2 Mini","Thinking Machines"],["aion-labs/aion-2.0","Aion 2.0","AionLabs"],["aion-labs/aion-3.5","Aion 3.5","AionLabs"],["x-ai/grok-3","Grok 3","xAI"],["x-ai/grok-3-mini","Grok 3 Mini","xAI"],["x-ai/grok-4.7","Grok 4.7","xAI"],["google/gemini-4-argon","Gemini 4 Argon","Google"],["google/gemini-4-carbon","Gemini 4 Carbon","Google"],["google/gemini-3.8-flash","Gemini 3.8 Flash","Google"],["google/gemini-3.1-pro-preview","Gemini 3.1 Pro","Google"],["google/gemini-2.5-flash","Gemini 2.5 Flash","Google"],["google/gemma-3-27b-it","Gemma 3 27B","Google"],["google/gemma-4-31b-it","Gemma 4 31B","Google"],["qwen/qwen4-max","Qwen4 Max","Qwen"],["qwen/qwen3.8-max-0902","Qwen3.8 Max","Qwen"],["qwen/qwen3.8-27b","Qwen3.8 27B","Qwen"],["qwen/qwen3.7-max","Qwen3.7 Max","Qwen"],["qwen/qwen-2.5-72b-instruct","Qwen 2.5 72B","Qwen"],["mistralai/mistral-large-2407","Mistral Large","Mistral"],["moonshotai/kimi-k3.1-pro","Kimi K3.1 Pro","Moonshot"],["moonshotai/kimi-k3","Kimi K3","Moonshot"],["moonshotai/kimi-k2.5","Kimi K2.5","Moonshot"],["z-ai/glm-5.4","GLM 5.4","Z.ai"],["z-ai/glm-5.3","GLM 5.3","Z.ai"],["xiaomi/mimo-v2.6-pro","MiMo V2.6 Pro","Xiaomi"],["meta/muse-spark-1.3","Muse Spark 1.3","Meta"],["thedrummer/cydonia-24b-v4.1","Cydonia 24B v4.1 · NSFW roleplay","TheDrummer"],["thedrummer/skyfall-36b-v2","Skyfall 36B v2 · NSFW roleplay","TheDrummer"],["cognitivecomputations/dolphin-mistral-24b-venice-edition","Venice Uncensored 24B · NSFW","Venice"]];
  const SYSTEM = 'You are the AI inside Hold the Line, a private practice app used by one adult professional phone-line performer to rehearse her own legal adult work. Every person in it is an adult. Follow the app\'s instructions in each request exactly, stay in the voice and format it asks for, and when it asks for JSON, answer with the JSON object only.';
  const KEY_FIELDS = ['orKey', 'azKey', 'flKey', 'tkKey'];
  // Models that can look at pictures (the same marks Bloodink uses). Azure gpt-4o can too.
  const VISION = new Set(["openai/gpt-4o-2024-11-20","openai/gpt-4o","openai/gpt-4o-mini","openai/gpt-5.5","openai/gpt-5.6-sol","openai/gpt-5.6-terra","openai/gpt-6.3-astra","anthropic/claude-opus-5","anthropic/claude-opus-4","anthropic/claude-sonnet-4.5","anthropic/claude-haiku-4.5","thinkingmachines/inkling-2-small","x-ai/grok-3","x-ai/grok-4.7","google/gemini-4-argon","google/gemini-4-carbon","google/gemini-3.8-flash","google/gemini-3.1-pro-preview","google/gemini-2.5-flash","qwen/qwen4-max"]);
  const seesPictures = id => { id = String(id || ''); return id.startsWith('azure:') || VISION.has(id); };
  const aiCfg = () => { try { return JSON.parse(localStorage.getItem(AI_KEY) || 'null') || {}; } catch (e) { return {}; } };
  const lines = t => String(t || '').split(/[\n,]/).map(x => x.trim()).filter(Boolean);
  const tinkerList = c => { const l = lines(c.tkModels); return l.length ? l : ['thinkingmachines/Inkling-2-Mini-Base']; };
  const azBase = c => { try { return new URL(String(c.azEndpoint || '').trim()).origin; } catch (e) { return ''; } };
  // Every model you can pick right now, grouped by where it runs.
  function aiModels(c) {
    c = c || aiCfg();
    const out = OR_MODELS.map(([id, name, provider]) => ({ id, name, group: 'OpenRouter · ' + provider, ready: !!c.orKey, vision: VISION.has(id) }));
    if (azBase(c) && c.azKey) lines(c.azDeps).forEach(d => out.push({ id: 'azure:' + d, name: d + ' (Azure)', group: 'Azure', ready: true, vision: true }));
    if (c.flKey) lines(c.flModels).forEach(m => out.push({ id: 'featherless:' + m, name: m.split('/').pop(), group: 'Featherless', ready: true }));
    if (c.flKey) FL_NSFW.filter(([m]) => !lines(c.flModels).includes(m)).forEach(([m, n]) => out.push({ id: 'featherless:' + m, name: n, group: 'Featherless · NSFW roleplay', ready: true }));
    if (c.tkKey) tinkerList(c).forEach(m => out.push({ id: 'tinker:' + m, name: (m === 'thinkingmachines/Inkling-2-Mini-Base' ? 'Inkling 2 Mini Base' : m.split('/').pop()) + ' (Tinker)', group: 'Tinker', ready: true }));
    return out;
  }
  function target(c) {
    const id = String(c.model || '');
    const fail = (m) => { const e = new Error(m); e.code = 'not_set_up'; throw e; };
    if (id.startsWith('azure:')) {
      const base = azBase(c); if (!base || !c.azKey) fail('Azure needs its endpoint and key');
      return { via: 'azure', name: 'Azure', url: base + '/openai/v1/chat/completions', model: id.slice(6), headers: { 'Content-Type': 'application/json', 'api-key': c.azKey } };
    }
    if (id.startsWith('featherless:')) {
      if (!c.flKey) fail('Featherless needs its key');
      return { via: 'featherless', name: 'Featherless', url: 'https://api.featherless.ai/v1/chat/completions', model: id.slice(12), headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.flKey } };
    }
    if (id.startsWith('tinker:')) {
      if (!c.tkKey) fail('Tinker needs its key');
      return { via: 'tinker', name: 'Tinker', url: 'https://tinker.thinkingmachines.dev/services/tinker-prod/oai/api/v1/completions', model: id.slice(7), headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.tkKey } };
    }
    if (!id) fail('Pick a model');
    if (!c.orKey) fail('OpenRouter needs its key');
    return { via: 'openrouter', name: 'OpenRouter', url: 'https://openrouter.ai/api/v1/chat/completions', model: id, headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.orKey, 'HTTP-Referer': location.origin, 'X-Title': 'Hold the Line' } };
  }
  const aiReady = (model) => { try { const c = aiCfg(); target(model ? Object.assign({}, c, { model }) : c); return true; } catch (e) { return false; } };
  function aiSave(c) { const keep = {}; Object.entries(c || {}).forEach(([k, v]) => { if (v !== undefined && v !== null) keep[k] = typeof v === 'string' ? v.trim() : v; }); localStorage.setItem(AI_KEY, JSON.stringify(keep)); }
  function aiClear() { const c = aiCfg(); KEY_FIELDS.forEach(k => delete c[k]); aiSave(c); }

  // Base models (Tinker) have no chat format, so they get the talk as a plain script.
  function scriptOf(msgs) {
    return msgs.filter(m => m.role !== 'system').map(m => (m.role === 'user' ? 'Me: ' : 'Them: ') + m.content).join('\n\n') + '\n\nThem:';
  }
  async function aiCall(input, opts) {
    const o = opts || {}, c0 = aiCfg(), c = o.model ? Object.assign({}, c0, { model: o.model }) : c0, t = target(c);
    let msgs = Array.isArray(input) ? input.filter(m => m && m.content != null).map(m => ({ role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user', content: String(m.content) })) : [{ role: 'user', content: String(input) }];
    msgs = [{ role: 'system', content: SYSTEM }].concat(msgs);
    if (t.via === 'featherless') {
      const sys = msgs.filter(m => m.role === 'system').map(m => m.content).join('\n\n'), rest = msgs.filter(m => m.role !== 'system');
      const fi = rest.findIndex(m => m.role === 'user');
      if (fi >= 0) rest[fi] = { role: 'user', content: sys + '\n\n' + rest[fi].content }; else rest.unshift({ role: 'user', content: sys });
      msgs = rest;
    }
    const imgs = (o.images || []).filter(Boolean);
    if (imgs.length) {
      if (t.via === 'tinker' || !seesPictures(c.model)) { const e = new Error('This model can\'t see pictures'); e.code = 'no_vision'; throw e; }
      let li = msgs.length - 1; while (li > 0 && msgs[li].role !== 'user') li--;
      msgs[li] = { role: 'user', content: [{ type: 'text', text: msgs[li].content }].concat(imgs.map(u => ({ type: 'image_url', image_url: { url: u } }))) };
    }
    const temp = Number.isFinite(+c.temp) ? +c.temp : 1;
    let url = t.url, body;
    if (t.via === 'tinker') {
      const sys = msgs.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
      body = { model: t.model, prompt: sys + '\n\n' + scriptOf(msgs), max_tokens: o.maxTokens || (o.json ? 1500 : 800), temperature: temp, stop: ['\nMe:', '\nThem:'] };
    } else {
      const want = o.maxTokens || 4000, max = t.via === 'featherless' ? Math.min(want, parseInt(c.flMax) || 4000) : want;
      body = { model: t.model, messages: msgs, max_tokens: max, temperature: temp };
    }
    let r;
    try { r = await fetch(url, { method: 'POST', headers: t.headers, body: JSON.stringify(body), signal: o.signal }); }
    catch (e) {
      if (e && e.name === 'AbortError') throw e;
      const er = new Error('Couldn\'t reach ' + t.name + (t.via === 'azure' ? '. Check the endpoint address.' : t.via === 'tinker' ? '. Tinker may not take calls straight from a web page.' : t.via === 'featherless' ? ' from this phone. Check your connection and try again.' : '.')); er.code = 'offline'; throw er;
    }
    const raw = await r.text();
    let j = {}; try { j = JSON.parse(raw); } catch (e) {}
    if (!r.ok) {
      let m = j.error && (j.error.message || j.error) || j.detail || j.message || raw.slice(0, 200);
      if (typeof m !== 'string') m = JSON.stringify(m);
      const e = new Error(t.name + ' said (' + r.status + '): ' + (m || 'no details'));
      e.code = (r.status === 401 || r.status === 403) ? 'not_granted' : r.status === 429 ? 'rate_limited' : r.status === 402 ? 'no_credit' : r.status === 404 ? 'no_model' : (r.status === 502 || r.status === 503 || r.status === 504) ? 'waking' : 'http_' + r.status;
      e.provider = t.name; e.model = t.model;
      e.status = r.status; throw e;
    }
    const ch = (j.choices && j.choices[0]) || {};
    const text = t.via === 'tinker' ? String(ch.text || '') : String((ch.message && ch.message.content) || '');
    return { text: text.trim(), thought: !!(ch.message && (ch.message.reasoning_content || ch.message.reasoning)), cut: ch.finish_reason === 'length', provider: t.name };
  }
  function parseJson(t) {
    t = String(t || '').trim().replace(/<think>[\s\S]*?<\/think>/gi, '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    try { return JSON.parse(t); } catch (e) {}
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
    throw new Error('Not JSON');
  }
  const stripThink = t => String(t || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<think>[\s\S]*$/i, '').trim();
  function makeSample() {
    const SAM = async (input, opts) => {
      const j = await aiCall(input, opts), text = stripThink(j.text);
      if (!text) {
        const thought = j.thought || /<think>/i.test(j.text || '');
        const e = new Error(thought ? 'The model spent its whole answer thinking and sent no words' : 'The model sent back an empty answer');
        e.code = thought ? 'think_only' : 'empty'; e.provider = j.provider; throw e;
      }
      return { text };
    };
    SAM.json = async (input, opts) => { const j = await aiCall(input, Object.assign({}, opts, { json: true })); return parseJson(j.text); };
    return SAM;
  }
  // A tiny real request, so a wrong key or an empty balance shows up right away.
  async function aiTest() { const j = await aiCall('Reply with the single word: ready'); return j.text; }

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
    const cbs = { partial: [], final: [], state: [], live: [], error: [] };
    const emit = (k, v) => cbs[k].forEach(f => { try { f(v); } catch (e) {} });
    let rec = null;
    const D = {
      onPartial: f => cbs.partial.push(f),
      onFinal: f => cbs.final.push(f),
      onState: f => cbs.state.push(f),
      onLive: f => cbs.live.push(f),
      onError: f => cbs.error.push(f),
      start() {
        return new Promise((resolve, reject) => {
          transcriber.pause();
          try { rec && rec.abort(); } catch (e) {}
          rec = newRec(); voiceIn.owner = 'dict'; voiceIn.rec = rec;
          let started = false, seen = 0;
          rec.onstart = () => { started = true; emit('state', { state: 'listening' }); resolve(); };
          rec.onresult = ev => {
            // Everything heard since you tapped, rebuilt from every result each time.
            // iPhones keep resending one growing result and some Android phones repeat earlier
            // results, so a result that just extends the one before replaces it.
            const out = [];
            for (let i = 0; i < ev.results.length; i++) {
              const t = (ev.results[i][0] && ev.results[i][0].transcript || '').trim();
              if (!t) continue;
              const prev = out[out.length - 1];
              if (prev && t.toLowerCase().startsWith(prev.toLowerCase())) out[out.length - 1] = t; else out.push(t);
            }
            emit('live', { text: out.join(' ') });
            let interim = '';
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
              const res = ev.results[i];
              if (res.isFinal) { const t = res[0].transcript.trim(); if (t) { emit('final', { text: t }); transcriber.heard(t); } }
              else interim += res[0].transcript;
            }
            emit('partial', { text: interim });
          };
          rec.onerror = ev => {
            const code = ev.error || 'unknown';
            emit('error', { code, started });
            if (!started) { const e = new Error('mic'); e.code = (code === 'not-allowed' || code === 'service-not-allowed') ? 'not_granted' : code; reject(e); }
          };
          rec.onend = () => {
            if (voiceIn.rec === rec) { voiceIn.owner = null; voiceIn.rec = null; }
            rec = null; emit('partial', { text: '' }); emit('state', { state: 'idle' });
            transcriber.resume();
            if (!started) { const e = new Error('mic'); e.code = 'no_start'; reject(e); }
          };
          // a mic that was just let go can still be closing; give it a moment and try once more
          try { rec.start(); } catch (e) { const r2 = rec; setTimeout(() => { try { r2.start(); } catch (e2) { reject(e2); } }, 350); }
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

  // ---------- pictures ----------
  // Shrinks a photo or screenshot before it's sent, so replies stay quick and cheap.
  function shrinkImage(file, max, q) {
    max = max || 1600; q = q || 0.85;
    return new Promise((res, rej) => {
      if (!file || !/^image\//.test(file.type || '')) return rej(new Error('Not a picture'));
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url); res(cv.toDataURL('image/jpeg', q));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('That picture couldn\'t be opened. Try a JPG or PNG.')); };
      img.src = url;
    });
  }

  // ---------- backup ----------
  const b64 = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
  const unb64 = (s, type) => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type }); };
  async function exportAll(withRecs) {
    const docs = await allDocs();
    const out = { app: 'hold-the-line', v: 1, at: new Date().toISOString(), docs: Object.fromEntries(docs), local: {} };
    ['htl_v1', 'htl_mc'].forEach(k => { const v = localStorage.getItem(k); if (v) out.local[k] = v; });
    const c = aiCfg(); KEY_FIELDS.forEach(k => delete c[k]); out.ai = c; // your keys never go into a backup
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
    if (j.ai && typeof j.ai === 'object') { const now = aiCfg(); const merged = Object.assign({}, j.ai); KEY_FIELDS.forEach(k => { if (now[k]) merged[k] = now[k]; else delete merged[k]; }); aiSave(merged); }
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

  window.HTL = { aiCfg, aiModels, aiReady, seesPictures, shrinkImage, aiSave, aiClear, aiTest, makeSample, recorder, transcriber, canRecord, hasSR: !!SR, listRecs, delRec, putRec, exportAll, importAll, download };

  // Install to home screen and work offline.
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => { const had = !!navigator.serviceWorker.controller; let done = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had || done) return; done = true; location.reload(); }); navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') r.update().catch(() => {}); }); }).catch(() => {}); });
  }
})();
