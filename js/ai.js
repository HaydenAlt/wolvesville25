/* Wolvesville 25 - built-in AI assistant (OpenRouter + tool calls) */
(function (WV) {
  "use strict";

  var KEY_LS = "wv25.ai.key";
  var MODEL_LS = "wv25.ai.model";
  var DEFAULT_MODEL = "nvidia/nemotron-3.5-lightning:free";
  var API = "https://openrouter.ai/api/v1/chat/completions";

  var log = [];          /* {role:'user'|'assistant', content} */
  var busy = false;
  var key = "";
  var model = DEFAULT_MODEL;
  var booted = false;

  var $ = function (id) { return document.getElementById(id); };

  /* ------------------------------------------------------------------ */
  /* state summary                                                       */
  /* ------------------------------------------------------------------ */
  function snap() {
    var s = WV.store.get();
    var d = WV.logic.derive(s);
    var L = WV.stage.label;

    var players = [];
    s.players.forEach(function (p, i) {
      var known = WV.logic.knownRole(p);
      var status = WV.logic.statusOf(p);
      var gs = [];
      p.glyphs.forEach(function (g) {
        if (g.t === "role") gs.push("role:" + g.id + (g.turn === "turned" ? ":turned" : "") + "@" + L(g.s));
        else if (g.t === "aura") gs.push("aura:" + g.v + "@" + L(g.s));
        else if (g.t === "seer") gs.push("seer:good@" + L(g.s));
        else if (g.t === "vigi") gs.push("vigi:good@" + L(g.s));
        else if (g.t === "team") gs.push("team:" + g.v + "@" + L(g.s));
        else if (g.t === "wolf") gs.push("becameWerewolf@" + L(g.s));
        else if (g.t === "ab") gs.push("ability:" + g.id + (g.out ? ":" + g.out : "") + "@" + L(g.s));
        else if (g.t === "death") gs.push("death@" + L(g.s));
        else if (g.t === "couple") gs.push("coupleDead");
      });
      var note = (p.note || "").trim();
      if (!gs.length && !status.dead && !note) return;
      var o = { p: i + 1 };
      if (known) o.role = known;
      if (status.dead) o.dead = true;
      if (d.solve.certain[i] && d.solve.certain[i] !== "vil") o.certainTeam = d.solve.certain[i];
      if (gs.length) o.glyphs = gs;
      if (note) o.note = note.slice(0, 160);
      players.push(o);
    });

    var forced = Object.keys(d.solve.forced).map(function (k) {
      return { p: (+k) + 1, role: d.solve.forced[k] };
    });

    return JSON.stringify({
      stage: L(s.stage),
      variant: s.variant,
      canniCharges: s.canniCharges,
      shadowUsed: (s.used || []).some(function (u) { return u.id === "shadow"; }),
      knownCounts: d.counts,
      forced: forced,
      players: players,
      links: s.links.map(function (l) {
        return { a: l.a + 1, b: l.b + 1, same: l.same, at: L(l.stage) };
      })
    });
  }

  /* ------------------------------------------------------------------ */
  /* system prompt + catalog                                             */
  /* ------------------------------------------------------------------ */
  function catalog() {
    var groups = {};
    Object.keys(WV.data.ROLES).forEach(function (id) {
      var r = WV.data.ROLES[id];
      var key = (r.team === "village" ? "VILLAGE" : r.team === "werewolf" ? "WEREWOLF" : "SOLO") +
        " / " + (r.aura === "good" ? "good aura" : r.aura === "bad" ? "evil aura" : "unknown aura");
      (groups[key] = groups[key] || []).push(id + " " + r.name);
    });
    return Object.keys(groups).map(function (k) { return k + ": " + groups[k].join(", "); }).join("\n");
  }

  var SYSTEM = [
    "You are the built-in assistant for a live 25-player Wolvesville notebook.",
    "You can read the current state (sent as compact JSON) and change the notebook with apply_game_actions.",
    "",
    "INPUT FORMAT",
    "- Every action uses player numbers 1-25 (the notebook numbers), never 0-based.",
    "- glyphs in the state look like: role:seer@N1, aura:bad@D2, seer:good@D2, vigi:good@D3, team:ww@N1, becameWerewolf@D2, ability:mm_arrow:hit@N2, death@N2, coupleDead.",
    "- 'becameWerewolf' is NOT a role slot: it means the player is now a plain werewolf (Cursed turned or Wolf Seer resigned).",
    "- roles are unique. Do not place a role that is already assigned to another player unless the user is correcting.",
    "",
    "ACTION TYPES (field names)",
    "- {\"type\":\"role\",\"player\":4,\"role\":\"seer\",\"stage\":\"N1\"}   (stage optional, defaults to current)",
    "- {\"type\":\"wolf\",\"player\":4}   became a plain werewolf",
    "- {\"type\":\"info\",\"player\":4,\"info\":\"aura\",\"value\":\"bad\"}  info = aura|seer|vigi; value = good|unk|bad for aura, ignored for seer/vigi",
    "- {\"type\":\"team\",\"player\":4,\"value\":\"ww\"}   value = vil|notVil|ww|notWw|solo|notSolo",
    "- {\"type\":\"ability\",\"ability\":\"vigi_bullet\",\"player\":7}   ability ids: vigi_bullet, vigi_reveal, mm_arrow (add \"outcome\":\"hit\"|\"back\"), med_revive, ws_revive, canni_eat, prot, shadow (no player needed)",
    "- {\"type\":\"death\",\"player\":7} or {\"type\":\"couple\",\"a\":3,\"b\":9}",
    "- {\"type\":\"link\",\"a\":3,\"b\":9,\"same\":true}   Detective equality",
    "- {\"type\":\"stage\",\"value\":\"next\"}   also \"prev\" or \"N3\"/\"D2\"",
    "- {\"type\":\"variant\",\"value\":\"baker\"} / {\"type\":\"theme\",\"value\":\"light\"} / {\"type\":\"highlight\",\"on\":true}",
    "- {\"type\":\"note\",\"player\":4,\"text\":\"claims seer\"}",
    "- {\"type\":\"remove\",\"player\":4,\"kind\":\"role|wolf|info|team|ability|death|couple\"}   removes the latest matching glyph",
    "- {\"type\":\"clear\",\"player\":4} / {\"type\":\"undo\"}",
    "- {\"type\":\"ui\",\"kind\":\"roles|info|abilities|status|teams\"} or {\"type\":\"ui\",\"player\":4} to open the player panel",
    "",
    "RULES",
    "- Be fast: put EVERY change into ONE apply_game_actions call, and write one short sentence next to it. Do not make extra tool calls.",
    "- Each action may carry its own \"stage\" (N1, D2 ...). Always set it when the user talks about another day; otherwise it defaults to the current stage.",
    "- When backfilling a kill (Vigilante shot, Marksman arrow, Cannibal eat) on a past night/day, also add the matching death action with the same stage.",
    "- Never invent game information; only record what the user states. If a player number or role is ambiguous, ask one short question.",
    "- If the user asks a question, answer from the state; only make edits when asked.",
    "- Keep the final sentence under ~25 words, mentioning the player numbers you touched.",
    "",
    "ROLE CATALOG (id = name, team, aura)",
    catalog()
  ].join("\n");

  function toolDef() {
    return [{
      type: "function",
      function: {
        name: "apply_game_actions",
        description: "Apply one or more changes to the Wolvesville notebook. Player numbers are 1-25.",
        parameters: {
          type: "object",
          properties: {
            actions: {
              type: "array",
              description: "Ordered list of actions.",
              items: {
                type: "object",
                properties: {
                  type: { type: "string", enum: ["role", "wolf", "info", "team", "ability", "death", "couple", "link", "stage", "variant", "theme", "highlight", "note", "remove", "clear", "undo", "ui"] },
                  player: { type: "integer" },
                  a: { type: "integer" },
                  b: { type: "integer" },
                  role: { type: "string" },
                  info: { type: "string", enum: ["aura", "seer", "vigi"] },
                  value: { type: "string" },
                  ability: { type: "string" },
                  outcome: { type: "string", enum: ["hit", "back"] },
                  same: { type: "boolean" },
                  text: { type: "string" },
                  stage: { type: "string" },
                  kind: { type: "string" },
                  on: { type: "boolean" }
                },
                required: ["type"]
              }
            }
          },
          required: ["actions"]
        }
      }
    }];
  }

  /* ------------------------------------------------------------------ */
  /* action execution                                                    */
  /* ------------------------------------------------------------------ */
  function stageIdx(label) {
    if (!label) return null;
    var m = /^([ND])\s*(\d+)$/i.exec(String(label).trim());
    if (!m) return null;
    var n = parseInt(m[2], 10) - 1;
    if (n < 0) return null;
    return m[1].toUpperCase() === "N" ? n * 2 : n * 2 + 1;
  }

  function playerIdx(n) {
    var i = parseInt(n, 10);
    if (!(i >= 1 && i <= 25)) throw new Error("player must be 1-25");
    return i - 1;
  }

  function exec(a) {
    var s = WV.store.get();
    var d = WV.logic.derive(s);
    var stage = stageIdx(a.stage);
    var cur = stage != null ? stage : s.stage;

    function add(idx, glyph, label) {
      WV.store.addGlyph(idx, glyph);
      return "P" + (idx + 1) + " " + label;
    }

    switch (a.type) {
      case "role": {
        if (!WV.data.ROLES[a.role]) throw new Error("unknown role " + a.role);
        if (WV.data.ROLES[a.role].variant && WV.data.ROLES[a.role].variant !== s.variant) {
          throw new Error("role " + a.role + " is not in the " + s.variant + " variant");
        }
        return add(playerIdx(a.player), { t: "role", id: a.role, s: cur }, "= " + WV.data.ROLES[a.role].name + " at " + WV.stage.label(cur));
      }
      case "wolf":
        return add(playerIdx(a.player), { t: "wolf", s: cur }, "became werewolf at " + WV.stage.label(cur));
      case "info": {
        var p = playerIdx(a.player);
        var at = WV.stage.infoIndex(cur);
        if (a.info === "seer") return add(p, { t: "seer", s: at }, "Seer good at " + WV.stage.label(at));
        if (a.info === "vigi") return add(p, { t: "vigi", s: at }, "Vigi good at " + WV.stage.label(at));
        var v = a.value;
        if (v === "unknown") v = "unk";
        if (["good", "unk", "bad"].indexOf(v) === -1) throw new Error("aura value must be good, unk or bad");
        return add(p, { t: "aura", v: v, s: at }, "aura " + v + " at " + WV.stage.label(at));
      }
      case "team": {
        var known = WV.data.TEAM_GLYPHS.some(function (g) { return g.v === a.value; });
        if (!known) throw new Error("unknown team mark " + a.value);
        return add(playerIdx(a.player), { t: "team", v: a.value, s: WV.stage.infoIndex(cur) }, "team " + a.value);
      }
      case "ability": {
        var ab = WV.data.ABILITIES[a.ability];
        if (!ab) throw new Error("unknown ability " + a.ability);
        var view = Object.assign({}, s, { stage: cur });
        var st = WV.logic.abilityStatus(view, a.ability);
        if (st.blocked) throw new Error(ab.short + ": " + (st.reason || "not available"));
        if (a.ability === "shadow") {
          WV.store.useAbility("shadow");
          return "Shadow marked used at " + WV.stage.label(s.stage);
        }
        var pi = playerIdx(a.player);
        if (ab.reviveTeam) {
          var target = s.players[pi];
          if (!WV.logic.statusOf(target).dead) throw new Error("revive needs a dead player");
          var possible = {};
          d.solve.cands[pi].forEach(function (r) { WV.logic.effectiveTeams(r, target).forEach(function (t) { possible[t] = true; }); });
          if (!possible[ab.reviveTeam]) throw new Error(ab.short + " can only revive " + (ab.reviveTeam === "village" ? "village" : "werewolves"));
        }
        if (a.ability === "canni_eat") {
          if ((s.canniCharges || 0) < 1) throw new Error("no stored bodies");
          WV.store.mutate(function (st2) {
            st2.players[pi].glyphs.push({ t: "ab", id: "canni_eat", s: cur, uid: "ai" + (++st2.uid) });
            st2.canniCharges = Math.max(0, (st2.canniCharges || 0) - 1);
          }, "glyph");
          return "P" + (pi + 1) + " eaten (" + WV.stage.label(s.stage) + ")";
        }
        var g = { t: "ab", id: a.ability, s: cur };
        if (a.ability === "mm_arrow") g.out = a.outcome === "back" ? "back" : "hit";
        return add(pi, g, ab.short + (g.out ? " (" + g.out + ")" : "") + " on P" + (pi + 1));
      }
      case "death":
        return add(playerIdx(a.player), { t: "death", s: cur }, "death at " + WV.stage.label(cur));
      case "couple": {
        var a1 = playerIdx(a.a), b1 = playerIdx(a.b);
        WV.store.mutate(function (st2) {
          [a1, b1].forEach(function (x) { st2.players[x].glyphs.push({ t: "couple", s: cur, uid: "ai" + (++st2.uid) }); });
        }, "couple");
        return "couple P" + (a1 + 1) + " + P" + (b1 + 1);
      }
      case "link": {
        var la = playerIdx(a.a), lb = playerIdx(a.b);
        if (la === lb) throw new Error("link needs two different players");
        WV.store.addLink(la, lb, !!a.same, WV.stage.infoIndex(cur));
        return (a.same ? "same" : "different") + " link P" + (la + 1) + " / P" + (lb + 1);
      }
      case "stage":
        if (a.value === "next") { WV.app.nextStage(); return "stage → " + WV.stage.label(WV.store.get().stage); }
        if (a.value === "prev") { WV.app.prevStage(); return "stage → " + WV.stage.label(WV.store.get().stage); }
        var si = stageIdx(a.value);
        if (si == null) throw new Error("bad stage " + a.value);
        WV.store.setStage(si);
        return "stage = " + WV.stage.label(si);
      case "variant":
        if (a.value !== "preacher" && a.value !== "baker") throw new Error("variant must be preacher or baker");
        WV.store.setVariant(a.value);
        return "variant = " + a.value;
      case "theme":
        if (a.value !== "light" && a.value !== "dark") throw new Error("theme must be light or dark");
        WV.store.setting({ theme: a.value });
        return "theme = " + a.value;
      case "highlight":
        WV.store.setting({ highlight: !!a.on });
        return "roleless highlight " + (a.on ? "on" : "off");
      case "note": {
        var ni = playerIdx(a.player);
        WV.store.setNote(ni, String(a.text || "").slice(0, 500));
        return "note saved on P" + (ni + 1);
      }
      case "remove": {
        var ri = playerIdx(a.player);
        var kind = a.kind || "role";
        var map = { role: ["role"], wolf: ["wolf"], info: ["aura", "seer", "vigi"], team: ["team"], ability: ["ab"], death: ["death"], couple: ["couple"] };
        var kinds = map[kind];
        if (!kinds) throw new Error("unknown remove kind " + kind);
        var list = s.players[ri].glyphs;
        for (var k = list.length - 1; k >= 0; k--) {
          if (kinds.indexOf(list[k].t) !== -1) {
            WV.store.removeGlyph(ri, list[k].uid);
            return "removed " + kind + " from P" + (ri + 1);
          }
        }
        throw new Error("no " + kind + " glyph on P" + (ri + 1));
      }
      case "clear":
        WV.store.clearPlayer(playerIdx(a.player));
        return "cleared P" + a.player;
      case "undo":
        if (!WV.store.undo()) throw new Error("nothing to undo");
        return "undo";
      case "ui": {
        if (a.kind) {
          WV.ui.tab = a.kind;
          WV.app.refresh();
        }
        if (a.player) {
          WV.app.openPlayer(playerIdx(a.player));
        }
        return "panel " + (a.kind || ("P" + a.player));
      }
      default:
        throw new Error("unknown action " + a.type);
    }
  }

  function applyActions(actions) {
    var out = [];
    (actions || []).forEach(function (a) {
      try { out.push({ ok: true, text: exec(a) }); }
      catch (e) { out.push({ ok: false, text: e.message }); }
    });
    if (WV.app && WV.app.refresh) WV.app.refresh();
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* OpenRouter                                                          */
  /* ------------------------------------------------------------------ */
  async function call(messages) {
    var res = await fetch(API, {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + key,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://wolvesville25.local",
        "X-Title": "Wolvesville 25 Notebook"
      },
      body: JSON.stringify({
        model: model,
        messages: messages,
        tools: toolDef(),
        tool_choice: "auto",
        temperature: 0.15,
        max_tokens: 900
      })
    });

    var text = await res.text();
    var data;
    try { data = JSON.parse(text); } catch (e) { data = null; }
    if (!res.ok) {
      var msg = data && data.error ? (data.error.message || data.error) : text.slice(0, 300);
      throw new Error("OpenRouter " + res.status + ": " + msg);
    }
    if (!data || !data.choices || !data.choices[0]) throw new Error("Empty response from OpenRouter");
    return data.choices[0].message;
  }

  function localSummary(results) {
    if (!results.length) return "Nothing to change.";
    return results.map(function (r) { return (r.ok ? "" : "⚠ ") + r.text; }).join(" · ");
  }

  function runTools(msg, messages, applied) {
    var failures = 0;
    messages.push({ role: "assistant", content: msg.content || null, tool_calls: msg.tool_calls });
    msg.tool_calls.forEach(function (tc) {
      var args = {};
      try { args = JSON.parse(tc.function.arguments || "{}"); } catch (e) { args = {}; }
      var results = applyActions(args.actions);
      results.forEach(function (r) { applied.push(r); if (!r.ok) failures++; });
      messages.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify(results) });
    });
    return failures;
  }

  async function runTurn() {
    var user = log[log.length - 1];
    var prior = log.slice(0, -1).slice(-6);

    /* Stable system prefix: DeepSeek caches it automatically, others ignore cache hints. */
    var messages = [{ role: "system", content: SYSTEM }];
    prior.forEach(function (m) { messages.push({ role: m.role, content: m.content }); });
    messages.push({
      role: "user",
      content: "CURRENT STATE (JSON):\n" + snap() + "\n\nUSER REQUEST:\n" + user.content
    });

    var applied = [];
    var msg = await call(messages);

    /* One round trip is the goal: execute the batch, keep the model's sentence. */
    if (!msg.tool_calls || !msg.tool_calls.length) {
      log.push({ role: "assistant", content: (msg.content || "").trim() || "Nothing to change." });
      render();
      return;
    }

    var failures = runTools(msg, messages, applied);
    var answer = (msg.content || "").trim();

    /* Only spend a second call when an action failed and might be fixable. */
    if (failures > 0) {
      var fix = await call(messages);
      if (fix.tool_calls && fix.tool_calls.length) {
        runTools(fix, messages, applied);
        answer = (fix.content || "").trim() || answer;
      } else if (fix.content) {
        answer = fix.content.trim();
      }
    }

    if (!answer) answer = localSummary(applied);
    log.push({ role: "assistant", content: answer });
    render();
  }

  /* ------------------------------------------------------------------ */
  /* UI                                                                  */
  /* ------------------------------------------------------------------ */
  function render() {
    var box = $("aiLog");
    if (!box) return;
    box.innerHTML = log.map(function (m) {
      if (m.role === "user") return '<div class="ai-msg user">' + esc(m.content) + "</div>";
      return '<div class="ai-msg bot">' + esc(m.content).replace(/\n/g, "<br>") + "</div>";
    }).join("");
    if (busy) box.innerHTML += '<div class="ai-msg bot typing"><i></i><i></i><i></i></div>';
    box.scrollTop = box.scrollHeight;
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function status(text, kind) {
    var el = $("aiStatus");
    if (!el) return;
    el.textContent = text;
    el.className = kind || "";
  }

  function syncSettings() {
    $("aiKey").value = key;
    $("aiModel").value = model;
    $("aiKeyState").textContent = key ? "key saved" : "no key";
    $("aiKeyState").className = key ? "ok" : "warn";
    $("aiSettings").hidden = !!key;
  }

  function openSettings(force) {
    $("aiSettings").hidden = !force && !!key;
    if (force || !key) $("aiKey").focus();
  }

  function open() {
    $("aiDrawer").classList.add("open");
    $("btnAI").classList.add("on");
    if (!key) openSettings(true);
    render();
  }

  function close() {
    $("aiDrawer").classList.remove("open");
    $("btnAI").classList.remove("on");
  }

  async function send(text) {
    text = (text || "").trim();
    if (!text || busy) return;
    if (!key) { openSettings(true); status("Add your OpenRouter API key first.", "warn"); return; }
    if (!$("aiDrawer").classList.contains("open")) open();

    log.push({ role: "user", content: text });
    $("aiInput").value = "";
    $("aiInput").style.height = "";
    busy = true;
    render();
    status("Thinking…", "");
    try {
      await runTurn();
      status("Ready", "ok");
    } catch (e) {
      log.push({ role: "assistant", content: "⚠ " + (e.message || String(e)) });
      status("Request failed", "warn");
      render();
    } finally {
      busy = false;
      render();
    }
  }

  function chips() {
    var list = [
      "What should I do next?",
      "Who is unassigned?",
      "Advance stage",
      "Summarize the board"
    ];
    $("aiChips").innerHTML = list.map(function (t) {
      return '<button type="button" class="ai-chip">' + esc(t) + "</button>";
    }).join("");
  }

  var AI = {
    init: function () {
      if (booted) return;
      booted = true;
      try { key = localStorage.getItem(KEY_LS) || ""; } catch (e) { key = ""; }
      try { model = localStorage.getItem(MODEL_LS) || DEFAULT_MODEL; } catch (e) { model = DEFAULT_MODEL; }

      $("btnAI").addEventListener("click", function () {
        if ($("aiDrawer").classList.contains("open")) close(); else open();
      });
      $("aiClose").addEventListener("click", close);
      $("aiSettingsBtn").addEventListener("click", function () {
        $("aiSettings").hidden = !$("aiSettings").hidden;
      });
      $("aiSettings").addEventListener("click", function (e) {
        var b = e.target.closest("[data-model]");
        if (!b) return;
        model = b.dataset.model;
        try { localStorage.setItem(MODEL_LS, model); } catch (err) { /* ignore */ }
        syncSettings();
        status("Model: " + model.split("/").pop(), "ok");
      });

      $("aiSaveKey").addEventListener("click", function () {
        key = $("aiKey").value.trim();
        model = ($("aiModel").value.trim() || DEFAULT_MODEL);
        try { localStorage.setItem(KEY_LS, key); localStorage.setItem(MODEL_LS, model); } catch (e) { /* ignore */ }
        syncSettings();
        status(key ? "Ready" : "No key", key ? "ok" : "warn");
      });
      $("aiForget").addEventListener("click", function () {
        key = "";
        try { localStorage.removeItem(KEY_LS); } catch (e) { /* ignore */ }
        syncSettings();
        status("Key removed", "warn");
      });
      $("aiForm").addEventListener("submit", function (e) {
        e.preventDefault();
        send($("aiInput").value);
      });
      $("aiInput").addEventListener("keydown", function (e) {
        if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send($("aiInput").value); }
      });
      $("aiInput").addEventListener("input", function () {
        this.style.height = "auto";
        this.style.height = Math.min(110, this.scrollHeight) + "px";
      });
      $("aiChips").addEventListener("click", function (e) {
        var b = e.target.closest(".ai-chip");
        if (b) send(b.textContent);
      });
      $("aiLog").addEventListener("click", function (e) {
        var b = e.target.closest("[data-ai-open]");
        if (b) WV.app.openPlayer(+b.dataset.aiOpen);
      });

      chips();
      syncSettings();
      status("Ready", key ? "ok" : "warn");

      if (!log.length) {
        log.push({
          role: "assistant",
          content: "I can edit the board for you: say things like “P4 is the Seer”, “P9 aura bad”, “P12 was checked good by Vigi”, “advance stage”, or ask “who is still unassigned?”."
        });
        render();
      }
    },
    open: open,
    close: close,
    toggle: function () { if ($("aiDrawer").classList.contains("open")) close(); else open(); },
    _apply: applyActions,
    _snap: snap
  };

  WV.ai = AI;
})(window.WV);



