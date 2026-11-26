/* Wolvesville 25 - state, persistence, undo */
(function (WV) {
  "use strict";

  var KEY = "wv25.state.v1";
  var MAX_UNDO = 80;

  var listeners = [];
  var history = [];
  var state = null;

  function fresh() {
    var players = [];
    for (var i = 0; i < 25; i++) players.push({ glyphs: [], note: "" });
    return {
      v: 1,
      stage: 0,
      variant: "preacher",
      theme: "dark",
      highlight: false,
      players: players,
      links: [],
      used: [],
      canniCharges: 1,
      canniGranted: [0],
      uid: 1
    };
  }

  function normalize(s) {
    var base = fresh();
    if (!s || typeof s !== "object") return base;
    base.stage = Math.max(0, s.stage | 0);
    base.variant = s.variant === "baker" ? "baker" : "preacher";
    base.theme = s.theme === "light" ? "light" : "dark";
    base.highlight = !!s.highlight;
    base.links = Array.isArray(s.links) ? s.links.filter(function (l) {
      return l && l.a >= 0 && l.a < 25 && l.b >= 0 && l.b < 25 && l.a !== l.b;
    }).map(function (l) {
      return { id: l.id || nextId(base), a: l.a, b: l.b, same: !!l.same, stage: l.stage | 0 };
    }) : [];
    if (Array.isArray(s.players)) {
      var seenUid = {};
      var D = WV.data;
      function valid(g) {
        if (!g || typeof g !== "object" || !g.t) return false;
        if (g.t === "role") return !!D.ROLES[g.id];
        if (g.t === "ab") return !!D.ABILITIES[g.id];
        if (g.t === "aura") return ["good", "unk", "bad"].indexOf(g.v) !== -1;
        if (g.t === "team") return D.TEAM_GLYPHS.some(function (x) { return x.v === g.v; });
        return g.t === "death" || g.t === "couple" || g.t === "seer" || g.t === "vigi" || g.t === "wolf";
      }
      for (var i = 0; i < 25; i++) {
        var p = s.players[i];
        if (!p || !Array.isArray(p.glyphs)) continue;
        base.players[i].glyphs = p.glyphs.filter(valid).map(function (g) {
          g.s = Math.max(0, g.s | 0);
          if (!g.uid || seenUid[g.uid]) g.uid = "n" + (++base.uid);
          seenUid[g.uid] = 1;
          return g;
        });
        base.players[i].note = typeof p.note === "string" ? p.note : "";
      }
    }

    var eaten = 0;
    base.players.forEach(function (p) {
      p.glyphs.forEach(function (g) { if (g.t === "ab" && g.id === "canni_eat") eaten++; });
    });
    base.used = Array.isArray(s.used) ? s.used.filter(function (u) {
      return u && WV.data.ABILITIES[u.id];
    }).map(function (u) { return { id: u.id, s: Math.max(0, u.s | 0) }; }) : [];

    if (typeof s.canniCharges === "number") {
      base.canniCharges = Math.max(0, Math.min(5, s.canniCharges | 0));
    } else {
      base.canniCharges = Math.max(0, Math.min(5, Math.floor(base.stage / 2) + 1) - eaten);
    }
    if (Array.isArray(s.canniGranted)) {
      base.canniGranted = s.canniGranted.filter(function (n) { return typeof n === "number"; });
    } else {
      base.canniGranted = [];
      for (var nIdx = 0; nIdx <= base.stage; nIdx += 2) base.canniGranted.push(nIdx);
    }
    base.uid = Math.max(1, s.uid | 0);
    if (!base.links.length) base.links = [];
    return base;
  }

  function nextId(s) {
    s.uid = (s.uid || 1) + 1;
    return "g" + s.uid;
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* file:// may refuse */ }
  }

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (!raw) return fresh();
    try { return normalize(JSON.parse(raw)); } catch (e) { return fresh(); }
  }

  function emit(reason) {
    listeners.slice().forEach(function (fn) { fn(state, reason); });
  }

  var Store = {
    init: function () {
      state = load();
      document.documentElement.setAttribute("data-theme", state.theme);
      return state;
    },
    on: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; },
    get: function () { return state; },
    canUndo: function () { return history.length > 0; },

    /* every mutation is undoable and persisted */
    mutate: function (fn, reason) {
      var snap = JSON.stringify(state);
      fn(state);
      history.push(snap);
      if (history.length > MAX_UNDO) history.shift();
      save();
      emit(reason || "mutate");
    },

    /* non-undoable UI changes (theme, highlight, variant? no - variant is content) */
    setting: function (patch) {
      Object.keys(patch).forEach(function (k) { state[k] = patch[k]; });
      save();
      emit("setting");
    },

    undo: function () {
      if (!history.length) return false;
      state = normalize(JSON.parse(history.pop()));
      save();
      emit("undo");
      return true;
    },

    addGlyph: function (pIdx, glyph) {
      Store.mutate(function (s) {
        glyph.uid = nextId(s);
        s.players[pIdx].glyphs.push(glyph);
      }, "glyph");
    },

    removeGlyph: function (pIdx, uid) {
      Store.mutate(function (s) {
        var g = s.players[pIdx].glyphs.filter(function (x) { return x.uid === uid; })[0];
        if (g && g.t === "ab" && g.id === "canni_eat") {
          s.canniCharges = Math.min(5, (s.canniCharges || 0) + 1);
        }
        s.players[pIdx].glyphs = s.players[pIdx].glyphs.filter(function (x) { return x.uid !== uid; });
      }, "glyph");
    },

    updateGlyph: function (pIdx, uid, patch) {
      Store.mutate(function (s) {
        s.players[pIdx].glyphs.forEach(function (g) {
          if (g.uid === uid) Object.keys(patch).forEach(function (k) { g[k] = patch[k]; });
        });
      }, "glyph");
    },

    setNote: function (pIdx, note) {
      Store.mutate(function (s) { s.players[pIdx].note = note; }, "note");
    },

    clearPlayer: function (pIdx) {
      Store.mutate(function (s) {
        var eaten = s.players[pIdx].glyphs.filter(function (g) { return g.t === "ab" && g.id === "canni_eat"; }).length;
        if (eaten) s.canniCharges = Math.min(5, (s.canniCharges || 0) + eaten);
        s.players[pIdx].glyphs = [];
        s.players[pIdx].note = "";
        s.links = s.links.filter(function (l) { return l.a !== pIdx && l.b !== pIdx; });
      }, "clear");
    },

    useAbility: function (id) {
      Store.mutate(function (s) {
        var ab = WV.data.ABILITIES[id];
        var count = s.used.filter(function (u) { return u.id === id; }).length;
        if (ab && ab.max != null && count >= ab.max) return;
        s.used.push({ id: id, s: s.stage });
      }, "ability");
    },

    unuseAbility: function (id) {
      Store.mutate(function (s) {
        s.used = s.used.filter(function (u) { return u.id !== id; });
      }, "ability");
    },

    addLink: function (a, b, same, stage) {
      Store.mutate(function (s) {
        s.links.push({ id: nextId(s), a: a, b: b, same: !!same, stage: stage });
      }, "link");
    },

    removeLink: function (id) {
      Store.mutate(function (s) {
        s.links = s.links.filter(function (l) { return l.id !== id; });
      }, "link");
    },

    setStage: function (i) {
      Store.mutate(function (s) { s.stage = Math.max(0, i); }, "stage");
    },

    setVariant: function (variant) {
      var other = variant === "baker" ? "preacher" : "baker";
      Store.mutate(function (s) {
        s.variant = variant;
        s.players.forEach(function (p) {
          p.glyphs.forEach(function (g) {
            if (g.t === "role" && g.id === other) g.id = variant;
          });
        });
      }, "variant");
    },

    reset: function () {
      var theme = state.theme;
      Store.mutate(function (s) {
        var f = fresh();
        Object.keys(f).forEach(function (k) { s[k] = f[k]; });
        s.theme = theme;
      }, "reset");
    },

    exportJSON: function () {
      return JSON.stringify(state, null, 2);
    },

    importJSON: function (text) {
      var obj = JSON.parse(text);
      var next = normalize(obj);
      Store.mutate(function (s) {
        Object.keys(fresh()).forEach(function (k) { if (k in next) s[k] = next[k]; });
      }, "import");
    }
  };

  WV.store = Store;
})(window.WV);
