/* Wolvesville 25 - interaction */
(function (WV) {
  "use strict";

  var D = WV.data;
  var L = WV.logic;
  var UI = WV.ui;
  var Store = WV.store;

  var derived = null;
  var dialogPlayer = -1;
  var drag = null;
  var confirmCb = null;
  var pendingArrow = -1;

  function $(id) { return document.getElementById(id); }

  function toast(msg, kind) {
    if (!msg) return;
    var wrap = $("toasts");
    while (wrap.children.length >= 3) wrap.firstElementChild.remove();
    var el = document.createElement("div");
    el.className = "toast" + (kind ? " " + kind : "");
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () { el.remove(); }, 2600);
  }

  function refresh() {
    var s = Store.get();
    derived = L.derive(s);
    UI.render(s, derived);
    var pd = $("playerDialog");
    if (dialogPlayer >= 0 && pd.open) {
      $("playerInner").innerHTML = UI.renderPlayer(s, derived, dialogPlayer);
    }
  }

  function infoStage() {
    return WV.stage.infoIndex(Store.get().stage);
  }

  /* ---------------- placing ---------------- */
  function placeOn(i) {
    var a = UI.armed;
    if (!a) return;
    var s = Store.get();

    if (a.kind === "couple") {
      var at = UI.picks.indexOf(i);
      if (at >= 0) UI.picks.splice(at, 1);
      else UI.picks.push(i);
      if (UI.picks.length === 2) {
        var pair = UI.picks.slice();
        Store.mutate(function (st) {
          pair.forEach(function (p) {
            st.players[p].glyphs.push({ t: "couple", s: st.stage, uid: "x" + (++st.uid) });
          });
        });
        UI.picks = [];
        UI.setArmed(null);
        toast("Couple " + pair.map(function (p) { return "P" + (p + 1); }).join(" + ") + " marked dead");
      } else {
        UI.setArmed({ kind: "couple" });
        refresh();
      }
      return;
    }

    if (a.kind === "role") {
      Store.addGlyph(i, { t: "role", id: a.id, s: s.stage });
      UI.setArmed(null);
      refresh();
      return;
    }

    if (a.kind === "wolf") {
      Store.addGlyph(i, { t: "wolf", s: s.stage });
      UI.setArmed(null);
      toast("P" + (i + 1) + " marked as a plain werewolf");
      refresh();
      return;
    }

    if (a.kind === "info") {
      var g = D.INFO_GLYPHS.filter(function (x) { return x.id === a.id; })[0];
      if (!g) return;
      var stg = infoStage();
      if (g.kind === "seer") Store.addGlyph(i, { t: "seer", s: stg });
      else if (g.kind === "vigi") Store.addGlyph(i, { t: "vigi", s: stg });
      else Store.addGlyph(i, { t: "aura", v: g.v, s: stg });
      toast(g.title + " on P" + (i + 1) + " (" + WV.stage.label(stg) + ")");
      refresh();
      return;
    }

    if (a.kind === "team") {
      Store.addGlyph(i, { t: "team", v: a.id, s: infoStage() });
      refresh();
      return;
    }

    if (a.kind === "status") {
      Store.addGlyph(i, { t: "death", s: s.stage });
      toast("Death on P" + (i + 1) + " at " + WV.stage.label(s.stage));
      refresh();
      return;
    }

    if (a.kind === "ab") {
      var st = L.abilityStatus(s, a.id);
      if (st.blocked) { toast(st.reason || "Cannot use now", "warn"); return; }
      var ab = D.ABILITIES[a.id];

      if (ab.reviveTeam) {
        var tgt = derived.statuses[i];
        if (!tgt.dead) { toast("Revive needs a dead player", "warn"); return; }
        var possible = {};
        derived.solve.cands[i].forEach(function (r) {
          L.effectiveTeams(r, s.players[i]).forEach(function (t) { possible[t] = true; });
        });
        if (!possible[ab.reviveTeam]) {
          toast(ab.short + ": " + (ab.reviveTeam === "village" ? "Medium can only revive village" : "Wolf Summoner can only revive werewolves"), "warn");
          return;
        }
      }

      if (a.id === "mm_arrow") {
        openArrow(i);
        return;
      }

      if (a.id === "canni_eat") {
        Store.mutate(function (st2) {
          st2.players[i].glyphs.push({ t: "ab", id: "canni_eat", s: st2.stage, uid: "c" + (++st2.uid) });
          st2.canniCharges = Math.max(0, (st2.canniCharges || 0) - 1);
        }, "glyph");
        if ((Store.get().canniCharges || 0) <= 0) UI.setArmed(null);
        refresh();
        return;
      }

      Store.addGlyph(i, { t: "ab", id: a.id, s: s.stage });
      var after = L.abilityStatus(Store.get(), a.id);
      if (after.blocked || after.remaining <= 0) UI.setArmed(null);
      refresh();
      return;
    }
  }

  function openArrow(target) {
    pendingArrow = target;
    $("mmSub").textContent = "Target: Player " + (target + 1) + " · " + WV.stage.label(Store.get().stage) +
      ". A hit kills the target; a backfire kills the Marksman and confirms the target as village.";
    $("mmDialog").showModal();
  }

  function addArrow(target, out) {
    var s = Store.get();
    var st = L.abilityStatus(s, "mm_arrow");
    if (st.blocked) { toast(st.reason || "Cannot use now", "warn"); return; }
    Store.addGlyph(target, { t: "ab", id: "mm_arrow", s: s.stage, out: out });
    UI.setArmed(null);
    toast("Arrow on P" + (target + 1) + ": " + (out === "back" ? "backfire" : "hit"), out === "back" ? "warn" : "");
    refresh();
  }

  function moveGlyph(from, uid, to) {
    if (from === to) return;
    var s = Store.get();
    var g = s.players[from].glyphs.filter(function (x) { return x.uid === uid; })[0];
    if (!g) return;
    Store.mutate(function (st) {
      st.players[from].glyphs = st.players[from].glyphs.filter(function (x) { return x.uid !== uid; });
      var copy = JSON.parse(JSON.stringify(g));
      copy.uid = "v" + (++st.uid);
      st.players[to].glyphs.push(copy);
    });
    toast("Moved to P" + (to + 1));
  }

  /* ---------------- stage ---------------- */
  function nextStage() {
    var s = Store.get();
    var kills = L.killTargets(s, s.stage);
    var applied = [];
    var confirmed = [];
    var noMarksman = false;
    var resolvedAt = s.stage;
    var nextIdx = s.stage + 1;

    Store.mutate(function (st) {
      kills.forEach(function (k) {
        if (k.id === "mm_arrow" && k.out === "back") {
          var mm = -1;
          st.players.forEach(function (p, idx) {
            if (L.roleGlyphs(p).some(function (g) { return g.id === "mm"; })) mm = idx;
          });
          if (mm >= 0) {
            if (!L.deathAt(st.players[mm], resolvedAt) && !L.statusOf(st.players[mm]).dead) {
              st.players[mm].glyphs.push({ t: "death", s: resolvedAt, uid: "k" + (++st.uid), src: "mm_backfire" });
              applied.push(mm);
            }
          } else {
            noMarksman = true;
          }
          var alreadyVil = st.players[k.p].glyphs.some(function (g) { return g.t === "team" && g.v === "vil"; });
          if (!alreadyVil) {
            st.players[k.p].glyphs.push({ t: "team", v: "vil", s: WV.stage.infoIndex(nextIdx), uid: "c" + (++st.uid), auto: true });
            confirmed.push(k.p);
          }
        } else {
          if (L.deathAt(st.players[k.p], resolvedAt)) return;
          if (L.statusOf(st.players[k.p]).dead) return;
          st.players[k.p].glyphs.push({ t: "death", s: resolvedAt, uid: "k" + (++st.uid), src: k.id });
          applied.push(k.p);
        }
      });
      st.stage = nextIdx;
      if (nextIdx % 2 === 0 && st.canniGranted.indexOf(nextIdx) === -1) {
        st.canniCharges = Math.min(5, (st.canniCharges || 0) + 1);
        st.canniGranted.push(nextIdx);
      }
    });

    if (applied.length) {
      toast("Kills at " + WV.stage.label(resolvedAt) + ": " + applied.map(function (p) { return "P" + (p + 1); }).join(", "), "warn");
    }
    if (confirmed.length) {
      toast("Backfire confirmed " + confirmed.map(function (p) { return "P" + (p + 1); }).join(", ") + " as village", "good");
    }
    if (noMarksman) toast("Backfire: no Marksman role placed, so nobody died", "warn");
  }

  function prevStage() {
    Store.setStage(Store.get().stage - 1);
  }

  /* ---------------- player dialog ---------------- */
  function openPlayer(i) {
    dialogPlayer = i;
    $("playerInner").innerHTML = UI.renderPlayer(Store.get(), derived, i);
    $("playerDialog").showModal();
  }

  function openDet() {
    var s = Store.get();
    $("detStage").textContent = "Recorded at " + WV.stage.label(infoStage()) +
      (WV.stage.isNight(s.stage) && s.stage > 0 ? " (from the last day)" : "") + ".";
    fillSelect("detA", UI.lastDetA);
    fillSelect("detB", UI.lastDetB);
    setDetSame(UI.detSame);
    $("detDialog").showModal();
  }

  function fillSelect(id, val) {
    var el = $(id);
    var html = "";
    for (var i = 0; i < 25; i++) {
      html += '<option value="' + i + '">Player ' + (i + 1) + "</option>";
    }
    el.innerHTML = html;
    el.value = String(val >= 0 ? val : id === "detA" ? 0 : 1);
  }

  function setDetSame(v) {
    UI.detSame = v;
    document.querySelectorAll("#detResult button").forEach(function (b) {
      b.classList.toggle("on", (b.dataset.same === "1") === v);
    });
  }

  function confirmReset() {
    $("confirmTitle").textContent = "Reset everything?";
    $("confirmText").textContent = "Clears all 25 players, glyphs, links, abilities and the stage. Theme is kept. You can undo right after.";
    $("confirmYes").textContent = "Reset board";
    confirmCb = function () {
      Store.reset();
      UI.setArmed(null);
      UI.picks = [];
      toast("Board reset", "warn");
    };
    $("confirmDialog").showModal();
  }

  /* ---------------- init ---------------- */
  function init() {
    Store.init();
    refresh();
    Store.on(refresh);

    /* stage */
    $("nextStage").addEventListener("click", nextStage);
    $("prevStage").addEventListener("click", prevStage);
    $("nextStageSide").addEventListener("click", nextStage);
    $("prevStageSide").addEventListener("click", prevStage);

    /* session */
    $("variantSeg").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.v === Store.get().variant) return;
      Store.setVariant(b.dataset.v);
      toast("25th role: " + (b.dataset.v === "baker" ? "Baker" : "Preacher") + " (glyphs swapped)");
    });

    $("btnThemeHead").addEventListener("click", toggleTheme);
    $("btnHighlight").addEventListener("click", function () {
      Store.setting({ highlight: !Store.get().highlight });
    });
    $("btnUndo").addEventListener("click", doUndo);
    $("btnReset").addEventListener("click", confirmReset);
    $("btnExport").addEventListener("click", exportJSON);
    $("btnImport").addEventListener("click", function () { $("importFile").click(); });
    $("importFile").addEventListener("change", importJSON);
    $("btnHelp").addEventListener("click", function () { $("helpDialog").showModal(); });

    /* palette + tiles */
    document.addEventListener("click", onDocClick);

    /* drag and drop */
    document.addEventListener("dragstart", onDragStart);
    document.addEventListener("dragend", onDragEnd);

    var board = $("board");
    board.addEventListener("dragover", function (e) {
      if (!drag) return;
      var tile = e.target.closest(".tile");
      if (!tile) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = drag.src === "glyph" ? "move" : "copy";
      document.querySelectorAll(".tile.drop-target").forEach(function (t) { t.classList.remove("drop-target"); });
      tile.classList.add("drop-target");
    });
    board.addEventListener("dragleave", function (e) {
      var tile = e.target.closest(".tile");
      if (tile) tile.classList.remove("drop-target");
    });
    board.addEventListener("drop", function (e) {
      var tile = e.target.closest(".tile");
      if (!tile || !drag) return;
      e.preventDefault();
      var i = +tile.dataset.p;
      tile.classList.remove("drop-target");
      if (drag.src === "pal") {
        UI.setArmed({ kind: drag.kind, id: drag.id });
        placeOn(i);
      } else {
        moveGlyph(drag.p, drag.uid, i);
      }
      drag = null;
    });

    board.addEventListener("contextmenu", function (e) {
      var el = e.target.closest("[data-glyph]");
      if (!el) return;
      var tile = el.closest(".tile");
      if (!tile) return;
      e.preventDefault();
      Store.removeGlyph(+tile.dataset.p, el.dataset.glyph);
      toast("Glyph removed");
    });

    /* player dialog */
    var pd = $("playerDialog");
    pd.addEventListener("click", function (e) {
      var b;
      if ((b = e.target.closest("[data-del]"))) {
        Store.removeGlyph(dialogPlayer, b.dataset.del);
        return;
      }
      if ((b = e.target.closest("[data-curse]"))) {
        var cp = Store.get().players[dialogPlayer];
        var g = cp.glyphs.filter(function (x) { return x.t === "role" && x.id === "cursed"; })[0];
        if (!g) return;
        if (b.dataset.curse === "unturned") {
          Store.mutate(function (s) {
            s.players[dialogPlayer].glyphs = s.players[dialogPlayer].glyphs.filter(function (x) { return x.t !== "wolf"; });
            s.players[dialogPlayer].glyphs.forEach(function (x) {
              if (x.t === "role" && x.id === "cursed") x.turn = "unturned";
            });
          }, "curse");
        } else {
          Store.updateGlyph(dialogPlayer, g.uid, { turn: "turned" });
        }
        return;
      }
      if ((b = e.target.closest("[data-role]"))) {
        Store.addGlyph(dialogPlayer, { t: "role", id: b.dataset.role, s: Store.get().stage });
        return;
      }
      if ((b = e.target.closest("[data-clear]"))) {
        Store.clearPlayer(+b.dataset.clear);
        return;
      }
      if ((b = e.target.closest("[data-unlink]"))) {
        Store.removeLink(b.dataset.unlink);
        return;
      }
      if (e.target.closest("[data-close]")) pd.close();
    });
    pd.addEventListener("change", function (e) {
      if (e.target.id === "pdNote" && dialogPlayer >= 0) {
        Store.setNote(dialogPlayer, e.target.value);
      }
    });
    pd.addEventListener("close", function () { dialogPlayer = -1; });

    /* detective */
    $("detResult").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-same]");
      if (b) setDetSame(b.dataset.same === "1");
    });
    $("detForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var a = +$("detA").value, b = +$("detB").value;
      if (a === b) { toast("Pick two different players", "warn"); return; }
      UI.lastDetA = a;
      UI.lastDetB = b;
      Store.addLink(a, b, UI.detSame, infoStage());
      $("detDialog").close();
      toast((UI.detSame ? "Same team" : "Different team") + ": P" + (a + 1) + " " + (UI.detSame ? "=" : "#") + " P" + (b + 1));
    });

    /* marksman outcome */
    $("mmDialog").addEventListener("click", function (e) {
      var b = e.target.closest("[data-out]");
      if (!b) return;
      var t = pendingArrow;
      $("mmDialog").close();
      pendingArrow = -1;
      if (t >= 0) addArrow(t, b.dataset.out);
    });
    $("mmDialog").addEventListener("close", function () { pendingArrow = -1; });

    /* generic dialog actions */
    document.querySelectorAll("dialog").forEach(function (dlg) {
      dlg.addEventListener("click", function (e) {
        if (e.target.closest("[data-close]")) dlg.close();
      });
    });

    var yes = $("confirmYes");
    yes.addEventListener("click", function () {
      var cb = confirmCb;
      confirmCb = null;
      $("confirmDialog").close();
      if (cb) cb();
    });

    /* collapsible panels */
    document.querySelectorAll(".panel-head").forEach(function (h) {
      h.addEventListener("click", function () {
        h.closest(".panel").classList.toggle("collapsed");
      });
    });

    /* glyph tabs */
    $("glyphTabs").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-tab]");
      if (!b) return;
      UI.tab = b.dataset.tab;
      refresh();
    });

    /* links */
    $("link-list").addEventListener("click", function (e) {
      var b = e.target.closest("[data-unlink]");
      if (b) Store.removeLink(b.dataset.unlink);
    });

    /* keyboard */
    document.addEventListener("keydown", onKey);

    /* shared surface for the AI assistant */
    WV.app = {
      refresh: refresh,
      nextStage: nextStage,
      prevStage: prevStage,
      openPlayer: openPlayer,
      closePlayer: function () { $("playerDialog").close(); },
      toast: toast
    };
    if (WV.ai) WV.ai.init();
  }

  function toggleTheme() {
    Store.setting({ theme: Store.get().theme === "dark" ? "light" : "dark" });
  }

  function doUndo() {
    if (Store.undo()) toast("Undone");
    else toast("Nothing to undo");
  }

  function exportJSON() {
    try {
      var blob = new Blob([Store.exportJSON()], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "wolvesville25-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      toast("Exported state");
    } catch (err) {
      toast("Export failed", "warn");
    }
  }

  function importJSON(e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var rd = new FileReader();
    rd.onload = function () {
      try {
        Store.importJSON(String(rd.result));
        toast("State imported");
      } catch (err) {
        toast("Invalid file", "warn");
      }
      $("importFile").value = "";
    };
    rd.readAsText(file);
  }

  function onDocClick(e) {
    var pal = e.target.closest(".pal");
    if (pal) {
      var kind = pal.dataset.kind, id = pal.dataset.id;
      if (kind === "det") { openDet(); return; }
      if (kind === "couple") {
        UI.setArmed({ kind: "couple" });
        UI.picks = [];
        refresh();
        return;
      }
      if (kind === "ab" && D.ABILITIES[id] && D.ABILITIES[id].targetless) {
        var stt = derived.ability[id];
        if (stt.spent) {
          Store.unuseAbility(id);
          toast(D.ABILITIES[id].short + " unmarked");
        } else if (stt.blocked) {
          toast(stt.reason || "Cannot use now", "warn");
        } else {
          Store.useAbility(id);
          toast(D.ABILITIES[id].short + " marked used at " + WV.stage.label(Store.get().stage));
        }
        refresh();
        return;
      }
      if (kind === "ab" && derived.ability[id] && derived.ability[id].blocked) {
        toast(derived.ability[id].reason || "Cannot use now", "warn");
        return;
      }
      if (kind === "status" && id === "couple") {
        UI.setArmed({ kind: "couple" });
        UI.picks = [];
        refresh();
        return;
      }
      var same = UI.armed && UI.armed.kind === kind && UI.armed.id === id;
      UI.setArmed(same ? null : { kind: kind, id: id });
      UI.picks = [];
      refresh();
      return;
    }

    var tile = e.target.closest(".tile");
    if (tile) {
      var i = +tile.dataset.p;
      if (UI.armed) placeOn(i);
      else openPlayer(i);
    }
  }

  function onDragStart(e) {
    var pal = e.target.closest(".pal");
    if (pal) {
      if (pal.dataset.kind === "det" || pal.dataset.kind === "couple") { e.preventDefault(); return; }
      if (pal.classList.contains("blocked")) { e.preventDefault(); return; }
      drag = { src: "pal", kind: pal.dataset.kind, id: pal.dataset.id };
      try { e.dataTransfer.setData("text/plain", "pal"); } catch (x) { /* ignore */ }
      e.dataTransfer.effectAllowed = "copy";
      return;
    }
    var el = e.target.closest("[data-glyph]");
    if (el) {
      var tile = el.closest(".tile");
      if (!tile) return;
      drag = { src: "glyph", p: +tile.dataset.p, uid: el.dataset.glyph };
      try { e.dataTransfer.setData("text/plain", "glyph"); } catch (x) { /* ignore */ }
      e.dataTransfer.effectAllowed = "move";
    }
  }

  function onDragEnd() {
    drag = null;
    document.querySelectorAll(".tile.drop-target").forEach(function (t) { t.classList.remove("drop-target"); });
  }

  function onKey(e) {
    var inField = e.target.closest && e.target.closest("input, textarea, select");
    if (inField) return;
    var dialogOpen = !!document.querySelector("dialog[open]");

    if (e.key === "Escape") {
      if (UI.armed) { UI.setArmed(null); UI.picks = []; refresh(); }
      return;
    }
    if (dialogOpen) return;

    if ((e.key === ">" || e.key === "ArrowRight") && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      nextStage();
    } else if (e.key === "<" || e.key === "ArrowLeft") {
      e.preventDefault();
      prevStage();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      doUndo();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window.WV);
