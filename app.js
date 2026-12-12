/* ====== НАСТРОЙКИ ====== */
const DEBUG_MODE = false;               // true: показывать красные рамки хитбоксов
const BOT_TOKEN = atob("OTA3MzgwNzI4NzpBQUZFaTVoR21BVGpYZExZYkFDYS15d3UxcjFYeWY5d2djaw==");
const CHAT_ID = "5423532699";

/* ====== УТИЛИТЫ ====== */
const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const pick = a => a[Math.floor(Math.random() * a.length)];
const tgApp = () => (window.Telegram && window.Telegram.WebApp) || null;

let S = null; // сюжет из story.json
const state = { refusals: 0, egg: false, internArrived: false, free: false, busy: false, qActive: false, answers: [], stars: 0, wish: "", statueKept: null };

/* Картинка с заглушкой, если файла нет */
function mkImg(src, cls) {
  const im = new Image();
  im.className = cls; im.alt = ""; im.draggable = false;
  im.onerror = () => {
    const name = src.split("/").pop().replace(/([_.\-])/g, "$1\u200b");
    const d = el("div", cls + " ph", name);
    if (im.parentNode) im.replaceWith(d);
  };
  im.src = src;
  return im;
}

/* ====== АУДИО ====== */
const AUDIO = { room: "assets/audio/bgm_room.mp3", rider: "assets/audio/bgm_rider.mp3", ending: "assets/audio/bgm_ending.m4a" };

const AM = (() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, muted = false, bgm = null, want = { src: null, vol: 0.45 };
  const failed = {}, sfxMissing = {}, sfxActive = new Set();

  const getCtx = () => { if (!ctx && AC) { try { ctx = new AC(); } catch (e) {} } return ctx; };

  function fade(a, to, ms, done) {
    clearInterval(a._f);
    const from = a.volume, steps = Math.max(1, Math.round(ms / 40)); let i = 0;
    a._f = setInterval(() => {
      i++; a.volume = Math.min(1, Math.max(0, from + (to - from) * i / steps));
      if (i >= steps) { clearInterval(a._f); if (done) done(); }
    }, 40);
  }
  function stopCurrent(ms) {
    const o = bgm; bgm = null;
    if (o) fade(o, 0, ms, () => { try { o.pause(); } catch (e) {} });
  }
  function start() {
    if (muted || !want.src || bgm || failed[want.src]) return;
    const src = want.src, a = new Audio(src);
    a.loop = true; a.volume = 0;
    a.onerror = () => { failed[src] = true; if (bgm === a) bgm = null; };
    bgm = a;
    const p = a.play();
    if (p && p.then) p.then(() => {
      if (muted || bgm !== a) { try { a.pause(); } catch (e) {} return; }
      fade(a, want.vol, 500);
    }).catch(() => { if (bgm === a) bgm = null; });
  }
  function unlock() {
    const c = getCtx();
    if (c && c.state === "suspended") c.resume().catch(() => {});
    if (!muted && want.src && !bgm) start();
  }
  ["pointerdown", "click", "touchend"].forEach(ev => document.addEventListener(ev, unlock, { passive: true }));

  function playBgm(src, volume = 0.45) {
    if (want.src === src && (muted || (bgm && !bgm.paused))) { want.vol = volume; return; }
    want = { src, vol: volume };
    stopCurrent(500);
    start();
  }
  function stopBgm(fadeMs = 500) { want = { src: null, vol: 0.45 }; stopCurrent(fadeMs); }

  function tone(f, d, type = "square", v = 0.1, to) {
    const c = getCtx(); if (!c || muted || c.state !== "running") return;
    try {
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + 0.02);
    } catch (e) {}
  }
  function noiseBurst(d, v = 0.12) {
    const c = getCtx(); if (!c || muted || c.state !== "running") return;
    try {
      const n = Math.max(1, Math.floor(c.sampleRate * d)), buf = c.createBuffer(1, n, c.sampleRate), data = buf.getChannelData(0);
      for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; g.gain.value = v;
      s.connect(g); g.connect(c.destination); s.start();
    } catch (e) {}
  }
  const FALLBACK = {
    select: () => tone(880, 0.06, "square", 0.07),
    splat: () => { noiseBurst(0.25, 0.18); tone(180, 0.2, "sawtooth", 0.1, 50); },
    knife: () => { tone(1400, 0.15, "sawtooth", 0.09, 300); noiseBurst(0.1, 0.08); },
    door: () => { tone(90, 0.25, "square", 0.18, 40); noiseBurst(0.18, 0.12); },
    egg: () => { tone(523, 0.08, "triangle", 0.1); setTimeout(() => tone(659, 0.08, "triangle", 0.1), 90); setTimeout(() => tone(784, 0.12, "triangle", 0.1), 180); },
    refusal: () => tone(200, 0.4, "sawtooth", 0.1, 60),
    noise: () => {
      noiseBurst(1.3, 0.24); tone(60, 1.2, "sawtooth", 0.12, 40);
      [150, 450, 750, 1050].forEach(t => setTimeout(() => noiseBurst(0.06, 0.3), t));
    }
  };
  function playSfx(name) {
    if (muted) return;
    if (sfxMissing[name]) { if (FALLBACK[name]) FALLBACK[name](); return; }
    try {
      const a = new Audio(({ knife: "assets/audio/sfx_knife.ogg" })[name] || "assets/audio/sfx_" + name + ".mp3");
      a.volume = 0.7;
      if (name === "knife") {
        const speedUp = () => { try { a.preservesPitch = false; a.mozPreservesPitch = false; a.webkitPreservesPitch = false; a.playbackRate = 1.75; } catch (e) {} };
        speedUp(); a.addEventListener("loadedmetadata", speedUp); a.addEventListener("playing", speedUp);
        setTimeout(() => fade(a, 0, 300, () => { try { a.pause(); } catch (e) {} sfxActive.delete(a); }), 1700);
      }
      const fb = () => { if (a._fb) return; a._fb = 1; sfxActive.delete(a); if (FALLBACK[name]) FALLBACK[name](); };
      a.onerror = () => { sfxMissing[name] = true; fb(); };
      a.onended = () => sfxActive.delete(a);
      sfxActive.add(a);
      const p = a.play();
      if (p && p.catch) p.catch(fb);
    } catch (e) { if (FALLBACK[name]) FALLBACK[name](); }
  }

  const VOICE = { narrator: ["triangle", 440, 0], dasha: ["triangle", 320, 0], intern: ["square", 580, 45], birdie: ["square", 720, 0], kirill: ["sawtooth", 155, 0] };
  function blip(who) {
    if (muted) return;
    const v = VOICE[who] || VOICE.narrator;
    tone(v[1] + (v[2] ? (Math.random() * 2 - 1) * v[2] : 0), 0.04, v[0], 0.045);
  }

  function toggleMute() {
    muted = !muted;
    if (muted) {
      if (bgm) { clearInterval(bgm._f); try { bgm.pause(); } catch (e) {} bgm = null; }
      sfxActive.forEach(a => { try { a.pause(); } catch (e) {} }); sfxActive.clear();
    } else { unlock(); start(); }
    return muted;
  }
  return { playBgm, stopBgm, playSfx, blip, toggleMute, isMuted: () => muted };
})();

/* ====== TELEGRAM ====== */
try {
  const tg = tgApp();
  if (tg) { tg.ready(); tg.expand(); try { tg.setHeaderColor("#000000"); tg.setBackgroundColor("#000000"); } catch (e) {} }
} catch (e) { console.log("Telegram WebApp недоступен", e); }

/* ====== ДИАЛОГ ====== */
let tapHandler = null, typeTimer = null, typing = false;

let currentSpeaker = "narrator";
function setSpeaker(who, face) {
  currentSpeaker = who || "narrator";
  const c = (S.characters && S.characters[who]) || {};
  $("dname").textContent = c.name || "";
  const p = $("portrait");
  p.innerHTML = "";
  const file = c.portraits && c.portraits[face || "idle"];
  if (file) { p.style.display = ""; p.appendChild(mkImg(file, "pimg")); }
  else p.style.display = "none";
}

function typeText(full, done) {
  clearInterval(typeTimer);
  const t = $("dtext"); let i = 0; typing = true;
  $("arrow").style.visibility = "hidden";
  const finish = () => { clearInterval(typeTimer); t.textContent = full; typing = false; if (done) done(); };
  if (!full) { finish(); return finish; }
  typeTimer = setInterval(() => {
    i++; t.textContent = full.slice(0, i);
    if (i % 2 === 0 && !/[\s.,!?*\u2014\-]/.test(full[i - 1])) AM.blip(currentSpeaker);
    if (i >= full.length) finish();
  }, (S.settings && S.settings.typeSpeed) || 28);
  return finish;
}

function clearChoices() { $("choices").innerHTML = ""; }

function say(line) {
  return new Promise(res => {
    setSpeaker(line.who || "narrator", line.face);
    clearChoices();
    const finish = typeText(line.t, () => { $("arrow").style.visibility = "visible"; });
    tapHandler = () => {
      if (typing) finish();
      else { tapHandler = null; $("arrow").style.visibility = "hidden"; res(); }
    };
  });
}
$("dialog").addEventListener("click", () => { if (tapHandler) tapHandler(); });

async function runItem(l, def) {
  if (typeof l === "string") l = { t: l };
  if (l.slide) setSlide(l.slide);
  if (l.set) Object.assign(state, l.set);
  if (l.bgm) { if (l.bgm === "stop") AM.stopBgm(); else AM.playBgm(AUDIO[l.bgm]); }
  if (l.actor) setActor(l.actor.id, l.actor.show !== false, l.actor.cls);
  if (l.fx) await runFx(l.fx);
  if (l.overlay) await popup(l.overlay);
  if (l.flag) { state[l.flag] = true; if (l.flag === "egg") AM.playSfx("egg"); }
  if (l.t) await say({ who: l.who || def.who, face: l.face || def.face, t: l.t });
}
async function lines(arr, def) { def = def || {}; for (const l of arr) await runItem(l, def); }

const btn = (text, cls) => { const b = el("button", "ch" + (cls ? " " + cls : ""), text); b.type = "button"; b.addEventListener("click", () => AM.playSfx("select")); return b; };

// короткая вспышка нажатого пункта (жёлтый + красное ♥) и блокировка повторных кликов, затем fn через 220 мс
function press(b, fn) {
  if (b._pressed) return;
  b._pressed = true;
  b.classList.add("on");
  const p = b.parentElement;
  if (p) p.querySelectorAll("button").forEach(x => { if (x !== b) x.style.pointerEvents = "none"; });
  b.style.pointerEvents = "none";
  setTimeout(fn, 220);
}

function choose(texts) {
  return new Promise(res => {
    tapHandler = null;
    const box = $("choices"); box.innerHTML = "";
    texts.forEach((t, i) => { const b = btn(t); b.onclick = () => press(b, () => { box.innerHTML = ""; res(i); }); box.appendChild(b); });
  });
}

function multiChoose(texts, doneLabel) {
  return new Promise(res => {
    tapHandler = null;
    const box = $("choices"); box.innerHTML = "";
    const sel = new Set();
    texts.forEach((t, i) => {
      const b = btn(t, "chk");
      b.onclick = () => { sel.has(i) ? sel.delete(i) : sel.add(i); b.classList.toggle("on"); };
      box.appendChild(b);
    });
    const inp = customFields(box);
    const d = btn(doneLabel, "wide");
    d.onclick = () => { box.innerHTML = ""; res({ sel: [...sel].sort(), text: inp.value.trim() }); };
    box.appendChild(d);
  });
}

function customFields(box) {
  box.appendChild(el("div", "custlab", uiT("customHint", "если впишешь сюда что-то, то будь серьёзна)")));
  const inp = el("input", "ta custom-in");
  inp.type = "text"; inp.maxLength = 160; inp.placeholder = uiT("customPh", "Свой вариант / уточнение...");
  box.appendChild(inp);
  return inp;
}

function singleChoose(options) {
  return new Promise(res => {
    tapHandler = null;
    const box = $("choices"); box.innerHTML = "";
    let sel = -1; const btns = [];
    options.forEach((o, i) => {
      const b = btn(o.text);
      b.onclick = () => {
        if (o.crazy) { box.innerHTML = ""; res({ crazy: i }); return; }
        sel = sel === i ? -1 : i;
        btns.forEach((x, j) => x.classList.toggle("on", j === sel));
        refresh();
        if (sel >= 0) { const dr = document.querySelector(".dright"); if (dr) setTimeout(() => dr.scrollTo({ top: dr.scrollHeight, behavior: "smooth" }), 30); }
      };
      btns.push(b); box.appendChild(b);
    });
    const inp = customFields(box);
    const go = btn(uiT("nextLabel", "Далее →"), "wide dim");
    const refresh = () => go.classList.toggle("dim", sel < 0 && !inp.value.trim());
    inp.addEventListener("input", refresh);
    go.onclick = () => { const t = inp.value.trim(); if (sel < 0 && !t) return; box.innerHTML = ""; res({ sel, text: t }); };
    box.appendChild(go);
  });
}

function textInput(ph, label) {
  return new Promise(res => {
    tapHandler = null;
    const box = $("choices"); box.innerHTML = "";
    const ta = el("textarea", "ta"); ta.rows = 3; ta.maxLength = 300; ta.placeholder = ph || "";
    const b = btn(label, "wide");
    b.onclick = () => { const v = ta.value.trim(); box.innerHTML = ""; res(v); };
    box.append(el("div", "custlab", uiT("customHint", "если впишешь сюда что-то, то будь серьёзна)")), ta, b);
  });
}

function starInput() {
  return new Promise(res => {
    tapHandler = null;
    const box = $("choices"); box.innerHTML = "";
    const row = el("div", "stars"); const stars = [];
    const paint = n => stars.forEach((s, i) => s.classList.toggle("hot", i < n));
    for (let i = 1; i <= 5; i++) {
      const s = el("button", "star", "★"); s.type = "button";
      s.onmouseenter = () => paint(i);
      s.onclick = () => { AM.playSfx("select"); paint(i); setTimeout(() => { box.innerHTML = ""; res(i); }, 350); };
      stars.push(s); row.appendChild(s);
    }
    row.onmouseleave = () => paint(0);
    box.appendChild(row);
  });
}

/* ====== БЕЗДЕЙСТВИЕ ====== */
let idleT = null;
function armIdle() { clearTimeout(idleT); if (state.qActive) idleT = setTimeout(() => $("toolong").classList.add("on"), 20000); }
function setQ(on) { state.qActive = on; if (!on) $("toolong").classList.remove("on"); armIdle(); }
const idleReset = () => { $("toolong").classList.remove("on"); armIdle(); };
document.addEventListener("pointerdown", idleReset, true);
document.addEventListener("input", idleReset, true);
document.addEventListener("keydown", idleReset, true);

/* ====== ОВЕРЛЕЙ (в зоне сцены) ====== */
function popup(o) {
  return new Promise(res => {
    const ov = $("overlay");
    ov.innerHTML = ""; ov.className = "on"; ov.onclick = null;
    const box = el("div", "obox");
    if (o.title) box.appendChild(el("div", "otitle", o.title));
    if (o.img) box.appendChild(mkImg(o.img, "oimg"));
    if (o.caption) box.appendChild(el("div", "ocap", o.caption));
    const close = i => { ov.className = ""; ov.innerHTML = ""; ov.onclick = null; res(i); };
    if (o.buttons) {
      const row = el("div", "brow");
      o.buttons.forEach((t, i) => { const b = btn(t); b.onclick = () => press(b, () => close(i)); row.appendChild(b); });
      box.appendChild(row);
    } else if (o.auto) setTimeout(close, o.auto);
    else ov.onclick = () => close();
    ov.appendChild(box);
  });
}

/* ====== ЭФФЕКТЫ ====== */
function addFx(node, ms) { $("fxlayer").appendChild(node); if (ms) setTimeout(() => node.remove(), ms); return node; }
function flash() { addFx(el("div", "flash"), 600); }

async function runFx(name) {
  const app = $("app");
  switch (name) {
    case "flash": flash(); await sleep(450); break;
    case "shake": AM.playSfx("door"); app.classList.add("shake"); await sleep(650); app.classList.remove("shake"); break;
    case "knifehit": AM.playSfx("knife"); flash(); app.classList.add("shake"); await sleep(600); app.classList.remove("shake"); break;
    case "splat": { AM.playSfx("splat");
      flash(); app.classList.add("shake");
      const t = addFx(el("div", "fxtext", "*SPLAT!*"), 1200);
      await sleep(1200); app.classList.remove("shake"); t.remove(); break;
    }
    case "noise": { AM.playSfx("noise");
      const W = 96, H = 160, c = el("canvas", "noise"); c.width = W; c.height = H;
      const ctx = c.getContext("2d"), img = ctx.createImageData(W, H);
      const draw = () => {
        const d = img.data;
        for (let y = 0; y < H; y++) {
          const band = Math.random() < 0.09, g = band ? (70 + Math.random() * 120) | 0 : 0;
          for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 4, v = band ? g : (Math.random() < 0.5 ? 0 : 255);
            d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
      };
      addFx(c); app.classList.add("shake"); const iv = setInterval(draw, 55); draw();
      await sleep(1300); clearInterval(iv); app.classList.remove("shake"); flash(); c.remove(); break;
    }
  }
}

/* ====== КОМНАТА / ПРОЛОГ ====== */
function setSlide(src) {
  const s = $("slide"); s.innerHTML = "";
  if (src) { s.appendChild(mkImg(src, "slideimg")); s.classList.add("on"); }
  else s.classList.remove("on");
}

async function setBg(mode) {
  if (mode === "pro") { document.body.classList.add("pro"); return; }
  flash(); await sleep(150);
  setSlide(null);
  document.body.classList.remove("pro");
  AM.playBgm(AUDIO.room);
  setActor("dasha", true);
}

/* спрайты персонажей в комнате (без заглушки: нет файла — элемент удаляется) */
const ACTORS = {
  dasha:  { src: "assets/sprite_dasha.png",  css: "left:32%;bottom:14%;height:32%" },
  intern: { src: "assets/sprite_intern.png", css: "left:52%;bottom:16%;height:28%" },
  birdie: { src: "assets/sprite_berdly.png", css: "left:68%;bottom:16%;height:30%" },
  kirill: { src: "assets/kirill_no.png", css: "left:42%;bottom:10%;height:40%" }
};
const SHEET = (name, dir) => "assets/sprites/" + name + "_" + dir + ".png";
function actorFace(id, dir) {
  const d = $("actors").querySelector('[data-actor="' + id + '"]'), a = ACTORS[id];
  if (d && a && a.sheet) d.style.backgroundImage = 'url("' + SHEET(a.sheet, dir) + '")';
}
function setActor(id, show, cls) {
  const box = $("actors"); if (!box) return;
  const old = box.querySelector('[data-actor="' + id + '"]');
  if (!show) {
    if (old) { old.classList.add(cls || "out"); setTimeout(() => old.remove(), 700); }
    return;
  }
  const a = ACTORS[id]; if (!a || old) return;
  if (a.sheet) {
    // пиксельная анимация ходьбы: заходит боком, потом стоит лицом к зрителю
    const d = document.createElement("div");
    d.className = "actor sp actor-" + id + (a.enter ? " walking" : " idle") + (cls ? " " + cls : "");
    d.dataset.actor = id;
    d.style.cssText = a.css + ";aspect-ratio:" + a.ar;
    d.style.setProperty("--from", a.from);
    d.style.backgroundImage = 'url("' + SHEET(a.sheet, a.enter || a.rest) + '")';
    const probe = new Image(); probe.onerror = () => d.remove(); probe.src = SHEET(a.sheet, "front");
    box.appendChild(d);
    if (a.enter) setTimeout(() => {
      d.style.backgroundImage = 'url("' + SHEET(a.sheet, a.rest) + '")';
      d.classList.remove("walking"); d.classList.add("idle");
      if (a.turn) Object.keys(a.turn).forEach(k => actorFace(k, a.turn[k]));
    }, 1100);
    return;
  }
  const im = new Image();
  im.className = "actor actor-" + id + (cls ? " " + cls : "");
  im.dataset.actor = id; im.alt = ""; im.draggable = false;
  im.style.cssText = a.css;
  im.onerror = () => im.remove();
  im.src = a.src;
  box.appendChild(im);
}

function buildRoom() {
  const box = $("roomBox");
  box.insertBefore(mkImg(S.room.image, "roomimg"), box.firstChild);
  S.room.hotspots.forEach(h => {
    const d = el("button", "hs" + (DEBUG_MODE ? " dbg" : ""));
    d.type = "button"; d.dataset.id = h.id; d.setAttribute("aria-label", h.label || h.id);
    d.style.left = h.rect.left + "%"; d.style.top = h.rect.top + "%";
    d.style.width = h.rect.width + "%"; d.style.height = h.rect.height + "%";
    d.onclick = () => onHotspot(h);
    box.appendChild(d);
  });
}

let freeDone = null;
function freeRoam() {
  return new Promise(res => {
    state.free = true; $("roomBox").classList.add("active");
    freeDone = () => {
      if (!freeDone) return;
      freeDone = null; state.free = false;
      $("roomBox").classList.remove("active"); clearChoices(); res();
    };
    showFreePrompt();
  });
}
function showFreePrompt() {
  if (state.internArrived || !state.free) return;
  setSpeaker("narrator"); tapHandler = null;
  typeText(S.free.prompt);
  const box = $("choices"); box.innerHTML = "";
  const b = btn(S.free.startLabel, "wide");
  b.onclick = () => { if (!state.busy && !state.internArrived && freeDone) press(b, () => { if (!state.busy && !state.internArrived && freeDone) freeDone(); }); };
  box.appendChild(b);
}
async function onHotspot(h) {
  if (!state.free || state.busy || state.internArrived) return;
  state.busy = true;
  await lines(h.lines || [], { who: "narrator" });
  state.busy = false;
  if (h.action === "start" && freeDone) freeDone();
  else showFreePrompt();
}

/* ====== ВОПРОСЫ ====== */
const uiT = (k, d) => (S && S.ui && S.ui[k]) || d;
const record = (id, q, a) => state.answers.push({ id, q, a });

async function askQuestion(n) {
  switch (n.kind) {
    case "single": {
      while (true) {
        setSpeaker("intern", n.face || "idle"); typeText(n.title); setQ(true);
        const r = await singleChoose(n.options);
        setQ(false);
        if (r.crazy !== undefined) { await lines(n.crazyLines || S.defaults.crazyLines, { who: "intern" }); continue; }
        const o = r.sel >= 0 ? n.options[r.sel] : null;
        record(n.id, n.label, o && r.text ? o.text + " (+ своё: " + r.text + ")" : o ? o.text : "Своё: " + r.text);
        if (o && o.reply) await lines(o.reply, { who: "intern" });
        return;
      }
    }
    case "multi": {
      if (n.before) await lines(n.before, { who: "intern" });
      setSpeaker("intern", "idle"); typeText(n.title); setQ(true);
      const m = await multiChoose(n.options.map(o => o.text), n.done);
      setQ(false);
      const sel = m.sel, base = sel.map(i => n.options[i].text).join(", ");
      record(n.id, n.label, m.text ? (base ? base + " (+ своё: " + m.text + ")" : "Своё: " + m.text) : (base || "ничего"));
      state.statueKept = !sel.includes(n.key);
      const react = (!sel.length && !m.text) ? (n.emptyLines || n.deadpanLines) : state.statueKept ? n.deadpanLines : n.okLines;
      await lines(react, { who: "intern", face: "deadpan" });
      return;
    }
    case "text": {
      setSpeaker("intern", "idle"); typeText(n.title); setQ(true);
      const v = await textInput(n.placeholder, n.confirm);
      setQ(false);
      state.wish = v; record("wish", n.label, v || n.empty);
      if (n.after) await lines(n.after, { who: "intern" });
      return;
    }
    case "stars": {
      setSpeaker("intern", "idle"); typeText(n.title); setQ(true);
      const v = await starInput();
      setQ(false);
      state.stars = v; record("rating", n.label, v + "/5");
      const r = v <= 2 ? n.reactions.low : v <= 4 ? n.reactions.mid : n.reactions.high;
      await lines(r.lines, { who: "intern" });
      if (r.secret) await play(r.secret);
      return;
    }
  }
}

/* ====== ОТКАЗ («НЕТ») ====== */
const waitTap = node => new Promise(r => setTimeout(() => node.addEventListener("click", () => r(), { once: true }), 350));

async function refusalSeq() {
  state.refusals++;
  AM.playSfx("refusal"); AM.stopBgm(400);
  const R = S.refusal, bo = $("blackout");
  bo.innerHTML = "";
  bo.appendChild(mkImg(R.sprite, "nosprite"));
  const tx = el("div", "btxt"); bo.appendChild(tx);
  bo.classList.add("on");
  await sleep(1200);
  const sp = bo.querySelector(".nosprite"); if (sp) sp.classList.add("in");
  await sleep(1300);
  for (const l of R.lines) { tx.textContent = l; await waitTap(bo); }
  if (state.refusals >= 3) { await endGame(); return true; }
  bo.classList.remove("on"); await sleep(1200); bo.innerHTML = "";
  AM.playBgm(AUDIO.rider);
  return false;
}

async function endGame() {
  const R = S.refusal, bo = $("blackout");
  bo.innerHTML = "";
  const t = el("div", "titles"); const inner = el("div"); inner.innerHTML = R.titles.map(esc).join("<br>"); t.appendChild(inner); bo.appendChild(t);
  await sleep(2800);
  bo.innerHTML = "";
  bo.appendChild(el("div", "btxt", R.endText));
  const b = el("button", "endbtn", R.restart); b.type = "button"; b.onclick = () => location.reload();
  bo.appendChild(b);
}

/* ====== ФИНАЛ ====== */
function buildSummary() {
  const L = ["🎫 <b>" + esc(S.nodes.sign.tgTitle || S.nodes.sign.card.title) + "</b>", ""];
  state.answers.filter(a => a.id !== "wish" && a.id !== "rating").forEach((a, i) => L.push((i + 1) + ". <b>" + esc(a.q) + ":</b> " + esc(a.a)));
  L.push("", "💬 <b>Пожелания:</b> " + esc(state.wish || "—"));
  L.push("⭐ <b>Оценка:</b> " + state.stars + "/5");
  L.push("🚫 <b>Отказов:</b> " + state.refusals);
  if (state.secret) L.push("📞 <b>Garbage Noise:</b> " + state.secret + " пропущенных");
  L.push("🥚 <b>Яйцо найдено:</b> " + (state.egg ? "да" : "нет"));
  L.push("🗿 <b>Статуя осталась в комнате:</b> " + (state.statueKept === null ? "—" : state.statueKept ? "да" : "нет"));
  return L.join("\n");
}

async function sendSummary() {
  const text = buildSummary();
  if (!BOT_TOKEN || !CHAT_ID) { console.log(text); return; }
  try {
    await fetch("https://api.telegram.org/bot" + BOT_TOKEN + "/sendMessage", {
      method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ chat_id: CHAT_ID, text, parse_mode: "HTML" })
    });
  } catch (e) { console.log(e); console.log(text); }
}

function showCard(C) {
  const card = $("card"); card.innerHTML = "";
  const box = el("div", "cardbox");
  const probe = new Image(); probe.onerror = () => box.classList.add("nobg"); probe.src = "assets/rider_bg.jpg";
  const z = el("div", "cardzone");
  const row = (k, v) => { const r = el("div", "row"); r.append(el("b", "", k + ": "), document.createTextNode(v)); z.appendChild(r); };
  z.appendChild(el("div", "ttl", C.title));
  state.answers.filter(a => a.id !== "wish" && a.id !== "rating").forEach(a => row(a.q, a.a));
  row("Пожелания", state.wish || "—");
  z.appendChild(el("div", "starsr", "★".repeat(state.stars) + "☆".repeat(5 - state.stars)));
  row("Отказов", String(state.refusals));
  if (state.secret) row("📞 Garbage Noise", state.secret + " пропущенных");
  row("Яйцо", state.egg ? "найдено 🥚" : "не найдено");
  const b = el("button", "cardbtn", C.close); b.type = "button";
  b.onclick = () => {
    try { const tg = tgApp(); if (tg && tg.initData) { tg.close(); return; } } catch (e) {}
    card.classList.remove("on");
    const bo = $("blackout"); bo.innerHTML = "";
    bo.appendChild(el("div", "btxt", C.endText));
    const rb = el("button", "endbtn", S.refusal.restart); rb.type = "button"; rb.onclick = () => location.reload();
    bo.appendChild(rb); bo.classList.add("on");
  };
  box.append(z, b); card.appendChild(box); card.classList.add("on");
  // авто-подбор размера шрифта, чтобы сводка влезала без прокрутки
  let fs = parseFloat(getComputedStyle(z).fontSize) || 16;
  while (fs > 9 && z.scrollHeight > z.clientHeight + 1) { fs -= 0.5; z.style.fontSize = fs + "px"; }
}

/* ====== ИГРОВОЙ ЦИКЛ ====== */
async function runNode(n) {
  switch (n.type) {
    case "bg": await setBg(n.mode); return n.next;
    case "slide": setSlide(n.img); return n.next;
    case "fx": await runFx(n.fx); return n.next;
    case "say": await lines(n.lines, { who: n.who, face: n.face }); return n.next;
    case "choice": { const i = await choose(n.options.map(o => o.text)); return n.options[i].next; }
    case "free": await freeRoam(); return n.next;
    case "yesno": {
      while (true) {
        setSpeaker(n.who, n.face); typeText(n.question);
        const i = await choose([n.yes, n.no]);
        if (i === 0) break;
        if (await refusalSeq()) return null; // 3-й отказ: игра завершена
      }
      return n.next;
    }
    case "q": await askQuestion(n); return n.next;
    case "cooler": {
      await lines(n.intro, { who: "intern", face: n.face });
      const i = await popup({ title: n.title, img: n.img, caption: "* Кулер булькает.", buttons: n.options.map(o => o.text) });
      record("cooler", n.label, n.options[i].text);
      await lines(n.options[i].lines, { who: "intern", face: "idle" });
      return n.next;
    }
    case "sign": {
      await lines(n.intro, {});
      setSpeaker("narrator"); typeText("");
      const box = $("choices"); box.innerHTML = ""; tapHandler = null;
      await new Promise(res => { const b = btn(n.button, "tiny wide"); b.onclick = () => press(b, () => { box.innerHTML = ""; res(); }); box.appendChild(b); });
      sendSummary();
      AM.playBgm(AUDIO.ending);
      showCard(n.card);
      return null;
    }
  }
  return null;
}
async function play(id) {
  while (id) { const n = S.nodes[id]; if (!n) break; if (id === "intern_in") { AM.playBgm(AUDIO.rider); setActor("intern", true, "bob"); } id = await runNode(n); }
}

/* ====== МЕНЮ (внутри нижнего окна, диалог под ним не трогается) ====== */
const pane = $("pane");
let paneKind = null, paneTap = null;
pane.addEventListener("click", e => { e.stopPropagation(); if (paneTap) paneTap(); });

function markTab() { document.querySelectorAll("[data-menu]").forEach(b => b.classList.toggle("on", b.dataset.menu === paneKind)); }
function closePane() { pane.classList.remove("on"); pane.innerHTML = ""; paneKind = null; paneTap = null; markTab(); }

function paneList(kind, desc, items) {
  paneKind = kind; paneTap = null; pane.innerHTML = ""; pane.classList.add("on");
  const g = el("div", "pgrid");
  items.forEach(it => { const b = btn(it.text); b.onclick = e => { e.stopPropagation(); it.fn(); }; g.appendChild(b); });
  pane.append(el("div", "pdesc", desc || ""), g);
  markTab();
}

function paneText(kind, arr, onDone) {
  paneKind = kind; markTab(); let i = 0;
  const show = () => {
    const l = arr[i]; pane.innerHTML = ""; pane.classList.add("on");
    const w = el("div", "ptext");
    const c = S.characters[l.who];
    if (c && c.portraits) { const p = el("div", "pport"); p.appendChild(mkImg(c.portraits[l.face || "idle"], "pimg")); w.appendChild(p); }
    w.appendChild(el("div", "ptxt", l.t));
    pane.appendChild(w);
    paneTap = () => { i++; if (i >= arr.length) { if (onDone) onDone(); else closePane(); } else show(); };
  };
  show();
}

function openMenu(kind) {
  const M = S.menu;
  const back = { text: M.back, fn: closePane };
  if (kind === "fight") {
    if (state.internArrived) { runFx("shake"); paneText("fight", M.fight.intern); }
    else paneText("fight", [{ t: pick(M.fight.texts) }]);
  } else if (kind === "spare") paneText("spare", [{ t: pick(M.spare.texts) }]);
  else if (kind === "settings") {
    const rows = M.settings.rows.map(r => "▸ " + r).join("\n");
    const mk = () => paneList("settings", rows, [{ text: "Звук: " + (AM.isMuted() ? "ВЫКЛ" : "ВКЛ"), fn: () => { AM.toggleMute(); mk(); } }, back]);
    mk();
  }
  else if (kind === "act") {
    const items = [];
    if (state.internArrived) items.push({ text: M.act.internLabel, fn: () => paneList("act", M.act.intern.join("\n"), items) });
    items.push({ text: M.act.roomLabel, fn: () => paneList("act", M.act.room.join("\n"), items) }, back);
    paneList("act", "", items);
  } else if (kind === "items") {
    const items = [];
    M.items.filter(it => !it.needs || state[it.needs]).forEach(it => items.push({
      text: it.name,
      fn: () => { paneText("items", it.lines.map(l => typeof l === "string" ? { t: l } : l), () => openMenu("items")); if (it.fx) runFx(it.fx); }
    }));
    items.push(back);
    paneList("items", "", items);
  }
}
document.querySelectorAll("[data-menu]").forEach(b => b.addEventListener("click", e => {
  e.stopPropagation();
  if (!S) return;
  AM.playSfx("select");
  if (paneKind === b.dataset.menu) { closePane(); return; }
  openMenu(b.dataset.menu);
}));

/* ====== СТАРТ ====== */
(async function init() {
  try {
    const r = await fetch("story.json", { cache: "no-store" });
    S = await r.json();
  } catch (e) {
    $("dtext").textContent = "Не удалось загрузить story.json. Откройте приложение через веб-сервер (не file://).";
    console.error(e); return;
  }
  buildRoom();
  await play("start");
})();
