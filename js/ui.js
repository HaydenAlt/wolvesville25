/* Wolvesville 25 - rendering */
(function (WV) {
  "use strict";

  var D = WV.data;
  var ROLES = D.ROLES;
  var AB = D.ABILITIES;
  var TEAM_GLYPHS = D.TEAM_GLYPHS;

  var UI = {
    armed: null,     /* placement payload or null */
    picks: [],       /* couple picker */
    detSame: true,
    lastDetA: -1,
    lastDetB: -1,
    tab: "roles"
  };

  function curseBlock(p) {
    var g = p.glyphs.filter(function (x) { return x.t === "role" && x.id === "cursed"; })[0];
    if (!g) return "";
    var turned = g.turn === "turned" || p.glyphs.some(function (x) { return x.t === "wolf"; });
    return '<div class="pd-section"><div class="pd-label">Cursed state</div>' +
      '<div class="seg wide">' +
      '<button type="button" data-curse="unturned" class="' + (!turned ? "on" : "") + '">Unturned &middot; village</button>' +
      '<button type="button" data-curse="turned" class="' + (turned ? "on" : "") + '">Turned &middot; werewolf</button>' +
      "</div>" +
      '<p class="field-note">Unturned reads <b>good</b> and counts as village; turned reads <b>bad</b> and counts as a werewolf. A Wolf Seer can fake the turn, so this is a hypothesis &mdash; the solver keeps Cursed as a possible fit for either aura.</p></div>';
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function stg(s) {
    if (s == null) return "";
    return '<span class="stg" style="color:' + WV.stage.color(s) + '">' + WV.stage.label(s) + "</span>";
  }

  function roleImg(id, cls) {
    var r = ROLES[id];
    return '<img src="assets/roles/' + (r.icon || id) + '.svg" alt="' + esc(r.name) + '" draggable="false">';
  }

  function teamShort(v) {
    var g = TEAM_GLYPHS.filter(function (x) { return x.v === v; })[0];
    return g ? g.short : v;
  }

  function roleGlyphsOf(p) {
    return p.glyphs.filter(function (g) { return g.t === "role"; });
  }

  function roleDead(state, d, id) {
    var seen = false, alive = false;
    state.players.forEach(function (p, i) {
      if (WV.logic.roleGlyphs(p).some(function (g) { return g.id === id; })) {
        seen = true;
        if (!d.statuses[i].dead) alive = true;
      }
    });
    return seen && !alive;
  }

  function markHTML(m, small) {
    var drag = m.uid ? ' draggable="true" data-glyph="' + m.uid + '"' : "";
    if (m.type === "wolf") {
      return '<span class="mark role wolf' + (small ? " small" : "") + '"' + drag + ' title="Became a plain werewolf (Cursed turned or Wolf Seer resigned) · ' + WV.stage.label(m.s) + '">' +
        '<img src="assets/roles/werewolf.svg" alt="Werewolf">' + stg(m.s) + '<i class="wtag">W</i></span>';
    }
    if (m.type === "role") {
      var r = ROLES[m.id];
      var turn = m.turn === "turned" && m.id === "cursed" ? " turned" : "";
      return '<span class="mark role' + (small ? " small" : "") + '"' + drag + ' title="' +
        esc(r.name + " (" + D.TEAM_LABEL[r.team] + ")" + turn + " · seen " + WV.stage.label(m.s)) + '">' +
        roleImg(m.id) + stg(m.s) + "</span>";
    }
    if (m.type === "team") {
      return '<span class="mark team' + (m.ghost ? " ghost" : "") + (small ? " small" : "") + '"' + drag + ' data-v="' + m.v + '" title="' +
        esc(teamLabel(m.v) + (m.ghost ? " (derived)" : "")) + '"><span>' + teamShort(m.v) + "</span>" + (m.s != null ? stg(m.s) : "") + "</span>";
    }
    var lbl = m.from === "seer" ? "SEER" : m.from === "vigi" ? "VIGI" : "AURA";
    var ico = m.from === "vigi" ? "target" : m.v === "good" ? "good" : m.v === "bad" ? "bad" : "unk";
    var what = m.from === "seer" ? "Seer: good" : m.from === "vigi" ? "Vigilante: good" : "Aura result: " + m.v;
    return '<span class="mark aura' + (small ? " small" : "") + '"' + drag + ' data-v="' + m.v + '" data-from="' + (m.from || "") + '" title="' +
      esc(what + (m.s != null ? " · " + WV.stage.label(m.s) : "")) + '">' +
      WV.icon(ico) + '<span class="lbl">' + lbl + "</span>" + (m.s != null ? stg(m.s) : "") + "</span>";
  }

  function teamLabel(v) {
    var g = TEAM_GLYPHS.filter(function (x) { return x.v === v; })[0];
    return g ? g.label : v;
  }

  /* ---------------- board ---------------- */
  function tileHTML(state, d, i) {
    var p = state.players[i];
    var st = d.statuses[i];
    var mk = d.marks[i];
    var conf = d.conflicts[i];
    var roleless = d.solve.knownAt[i] == null;
    var cls = "tile";
    if (st.dead) cls += " dead";
    if (conf.length) cls += " conflict";
    if (state.highlight && roleless) cls += " roleless-hl";
    if (UI.picks.indexOf(i) !== -1) cls += " picked";

    var head = "";
    p.glyphs.forEach(function (g) {
      if (g.t === "death") {
        head += '<span class="chip death" data-glyph="' + g.uid + '" draggable="true" title="Death at ' + WV.stage.label(g.s) + '">' +
          WV.icon("skull") + stg(g.s) + "</span>";
      }
      if (g.t === "couple") {
        head += '<span class="chip couple" data-glyph="' + g.uid + '" draggable="true" title="Couple dead">' +
          WV.icon("heartbreak") + "</span>";
      }
      if (g.t === "role" && g.id === "cursed" &&
          (g.turn === "turned" || p.glyphs.some(function (x) { return x.t === "wolf"; }))) {
        head += '<span class="chip turn" title="Cursed has turned">turned</span>';
      }
    });


    var main = "";
    if (mk.primary) {
      main += markHTML(mk.primary, false);
      mk.extras.forEach(function (m) { main += markHTML(m, true); });
    } else if (d.ghostTeams[i] && d.ghostTeams[i] !== "vil") {
      main += '<span class="mark team ghost" data-v="' + d.ghostTeams[i] + '"><span>' + teamShort(d.ghostTeams[i]) + "</span><span class=\"sac\">auto</span></span>";
    }

    var chips = "";
    state.links.forEach(function (l) {
      if (l.a !== i && l.b !== i) return;
      var other = l.a === i ? l.b : l.a;
      chips += '<span class="chip link" draggable="false" style="--c:' + WV.stage.color(l.stage) + '" title="' +
        esc((l.same ? "Same team as " : "Different team from ") + "P" + (other + 1) + " · " + WV.stage.label(l.stage)) + '">' +
        '<b>' + (l.same ? "=" : "#") + "</b>" + (other + 1) + stg(l.stage) + "</span>";
    });

    p.glyphs.forEach(function (g) {
      if (g.t !== "ab") return;
      var a = AB[g.id];
      var col = abilityColorKey(a);
      var kind = (a.kill ? "kill" : a.revive ? "revive" : "") + (g.out === "back" ? " backfire" : "");
      var title = a.name + " · " + WV.stage.label(g.s) +
        (g.out === "back" ? " · backfire: marksman died, target confirmed village" :
          g.out === "hit" ? " · hit: target died" : "");
      chips += '<span class="chip ab ' + kind + '" data-ab="' + col + '" data-glyph="' + g.uid + '" draggable="true" title="' + esc(title) + '">' +
        WV.icon(WV.abilityIcon(g.id)) + stg(g.s) + (g.out === "back" ? '<b class="out">&#8617;</b>' : "") + "</span>";
    });

    var shownTeam = {};
    if (mk.primary && mk.primary.type === "team") shownTeam[mk.primary.v] = 1;
    mk.extras.forEach(function (m) { if (m.type === "team") shownTeam[m.v] = 1; });
    var hasWolfGlyph = p.glyphs.some(function (g) { return g.t === "wolf"; });
    if (d.ghostTeams[i] && d.ghostTeams[i] !== "vil" && mk.primary && !hasWolfGlyph && !shownTeam[d.ghostTeams[i]]) {
      chips += '<span class="chip team auto" data-v="' + d.ghostTeams[i] + '" title="Derived from unique roles">auto ' + teamShort(d.ghostTeams[i]) + "</span>";
    }

    var note = p.note ? '<div class="tile-note" title="' + esc(p.note) + '">' + esc(p.note) + "</div>" : "";
    if (!main && !chips && !head && !note) cls += " blank";

    var teamAttr = "";
    var kr = d.solve.knownAt[i];
    if (kr) {
      teamAttr = WV.logic.roleTeam(kr, WV.logic.cursedTurned(p));
    } else {
      var tv = null;
      if (mk.primary && mk.primary.type === "team") tv = mk.primary.v;
      if (!tv && d.ghostTeams[i]) tv = d.ghostTeams[i];
      if (tv === "vil") teamAttr = "village";
      else if (tv === "ww") teamAttr = "werewolf";
      else if (tv === "solo") teamAttr = "solo";
    }

    return '<div class="' + cls + '" data-p="' + i + '"' + (teamAttr ? ' data-team="' + teamAttr + '"' : "") +
      ' title="' + esc(conf.join(" · ")) + '">' +
      '<div class="tile-head"><span class="pnum">' + (i + 1) + "</span>" +
      '<span class="head-chips">' + head + "</span></div>" +
      '<div class="tile-main">' + main + "</div>" +
      '<div class="tile-chips">' + chips + "</div>" + note + "</div>";
  }

  /* ---------------- palettes ---------------- */
  function rolePalette(state, d) {
    var ids = WV.rolesFor(state.variant).slice().sort(function (a, b) {
      var ta = D.TEAM_ORDER.indexOf(ROLES[a].team), tb = D.TEAM_ORDER.indexOf(ROLES[b].team);
      if (ta !== tb) return ta - tb;
      return ROLES[a].name.localeCompare(ROLES[b].name);
    });
    return ids.map(function (id) {
      var count = d.solve.dupRoles[id] ? d.solve.dupRoles[id].length : 0;
      var dead = roleDead(state, d, id);
      var cls = "pal role" + (count ? " taken" : "") + (dead ? " dead-role" : "");
      var auraLabel = ROLES[id].aura === "good" ? "Good aura" : ROLES[id].aura === "bad" ? "Evil aura" : "Unknown aura";
      return '<button class="' + cls + '" draggable="true" data-kind="role" data-id="' + id + '" data-team="' + ROLES[id].team + '"' +
        (count ? ' data-count="' + count + '"' : "") +
        ' title="' + esc(ROLES[id].name + " · " + D.TEAM_LABEL[ROLES[id].team] + " · " + auraLabel) + '">' +
        '<img class="picon" src="assets/roles/' + ROLES[id].icon + '.svg" alt="" draggable="false">' +
        '<span class="pname">' + esc(ROLES[id].name) + "</span>" +
        '<i class="aura-dot" data-a="' + ROLES[id].aura + '" title="' + auraLabel + '"></i></button>';
    }).join("");
  }

  function wolfCard() {
    return '<button class="pal wolf-card" draggable="true" data-kind="wolf" data-id="werewolf" title="Became a plain werewolf: Cursed turned or Wolf Seer resigned. Not one of the 25 assigned roles.">' +
      '<img src="assets/roles/werewolf.svg" alt="">' +
      '<span><b>Werewolf</b><small>Became a plain wolf &mdash; Cursed turned / Wolf Seer resigned. Not a role slot.</small></span></button>';
  }

  function infoPalette() {
    return D.INFO_GLYPHS.map(function (g) {
      var ic = g.kind === "seer" ? "eye-check" : g.kind === "vigi" ? "target" : (g.v === "good" ? "good" : g.v === "bad" ? "bad" : "unk");
      var col = g.kind === "seer" ? "var(--teal)" : g.kind === "vigi" ? "var(--green)" : (g.v === "good" ? "var(--green)" : g.v === "bad" ? "var(--red)" : "var(--amber)");
      return '<button class="pal info" draggable="true" data-kind="info" data-id="' + g.id + '" title="' + esc(g.title) + '">' +
        '<span class="picon" style="color:' + col + '">' + WV.icon(ic) + "</span>" +
        '<span class="pname">' + esc(g.label) + "</span></button>";
    }).join("") +
      '<button class="pal info click-only" data-kind="det" title="Detective: check two players">' +
      '<img class="picon" src="assets/roles/det.svg" alt=""><span class="pname">Detective<small>pair check</small></span></button>';
  }

  function abilityColorKey(a) {
    if (a.grey) return "grey";
    var r = Array.isArray(a.role) ? a.role[0] : a.role;
    return ROLES[r].team === "village" ? "vil" : "notvil";
  }

  function abilityRoleName(a) {
    if (Array.isArray(a.role)) return a.role.map(function (r) { return ROLES[r].name; }).join(" / ");
    return ROLES[a.role].name;
  }

  function abilityPalette(state, d) {
    return D.ABILITY_ORDER.map(function (id) {
      var a = AB[id];
      var st = d.ability[id];
      var col = abilityColorKey(a);
      var cls = "pal ability" + (st.spent ? " blocked" : st.stageBlocked ? " stagerest" : st.tooEarly ? " blocked" : "") +
        (st.deadOwner ? " dead-role" : "") +
        (st.wrongPhase && !st.blocked ? " offphase" : "") + (a.click ? " click-only" : "");
      var pips = "";
      if (a.max <= 5) {
        var bits = "";
        for (var k = 0; k < a.max; k++) bits += '<i class="' + (k < st.remaining ? "on" : "spent") + '"></i>';
        pips = '<span class="pips">' + bits + "</span>";
      }
      var uses = (state.used || []).filter(function (u) { return u.id === id; });
      var when = uses.length ? uses[uses.length - 1].s : null;

      var title = a.charges
        ? a.name + " · " + abilityRoleName(a) + " · " + st.remaining + "/5 charges · +1 every night · no per-night use limit"
        : a.name + " · " + abilityRoleName(a) + " · " + (st.remaining > 0 ? st.remaining + " left" : "spent") +
          (a.perStage ? " · " + a.perStage + " per stage" : "") +
          (a.timing ? " · usually " + a.timing : "");

      title += (st.blocked && st.reason ? " · " + st.reason : "") +
        (a.outcome && !a.charges ? " · choose hit or backfire on placement" : "") +
        (a.targetless ? " · click to mark used" : "") +
        (when != null ? " · used " + WV.stage.label(when) : "") +
        (st.deadOwner ? " · role known dead (Conjuror may still use it)" : "");

      return '<button class="' + cls + '" data-color="' + col + '" draggable="' + (!a.click && !a.targetless && !st.blocked) +
        '" data-kind="ab" data-id="' + id + '" title="' + esc(title) + '">' +
        '<span class="picon">' + WV.icon(WV.abilityIcon(id)) + "</span>" +
        '<span class="pname">' + esc(a.short) + "<small>" + esc(abilityRoleName(a)) + "</small></span>" +
        (when != null ? '<span class="when">' + WV.stage.label(when) + "</span>" : "") + pips + "</button>";
    }).join("");
  }

  function statusPalette() {
    return '<button class="pal status" draggable="true" data-kind="status" data-id="death" title="Add a death (draggable)">' +
      '<span class="picon" style="color:var(--red)">' + WV.icon("skull") + '</span><span class="pname">Death</span></button>' +
      '<button class="pal status click-only" data-kind="couple" title="Pick two players - both marked couple dead">' +
      '<span class="picon" style="color:var(--pink)">' + WV.icon("heartbreak") + '</span><span class="pname">Couple dead<small>pick two</small></span></button>';
  }

  function teamPalette() {
    return TEAM_GLYPHS.map(function (g) {
      var col = g.axis === "village" ? "var(--teal)" : g.axis === "werewolf" ? "var(--pink)" : "var(--violet)";
      return '<button class="pal team" draggable="true" data-kind="team" data-id="' + g.v + '" title="' + esc(g.label) + '">' +
        '<span class="badge" style="color:' + col + '">' + g.short + "</span>" +
        '<span class="pname">' + esc(g.label) + "</span></button>";
    }).join("");
  }

  function linkList(state) {
    if (!state.links.length) return '<div class="empty">No links yet. Use Detective.</div>';
    return state.links.slice().reverse().map(function (l) {
      var c = WV.stage.color(l.stage);
      return '<div class="link-row" style="--c:' + c + '">' +
        '<span class="sym">' + (l.same ? "=" : "#") + "</span>" +
        '<span class="who">P' + (l.a + 1) + " &middot; P" + (l.b + 1) + "</span>" +
        '<span class="st">' + WV.stage.label(l.stage) + "</span>" +
        '<button class="del" data-unlink="' + l.id + '" title="Remove link">&times;</button></div>';
    }).join("");
  }

  function deductions(state, d) {
    var out = [];
    var sol = d.solve;

    Object.keys(sol.forced).forEach(function (k) {
      var i = +k;
      if (sol.knownAt[i] != null) return;
      out.push('<div class="ded ghost"><span class="pl" data-open="' + i + '">' + (i + 1) + "</span> only <b>" +
        esc(ROLES[sol.forced[k]].name) + "</b> left for this player</div>");
    });

    var nonVil = [];
    for (var i = 0; i < 25; i++) {
      if (sol.knownAt[i] != null) continue;
      if (d.teams.explicit[i].size || d.teams.implied[i].size) continue;
      if (sol.certain[i] === "notVil" || sol.certain[i] === "ww" || sol.certain[i] === "solo") {
        nonVil.push('<span class="pl" data-open="' + i + '">' + (i + 1) + "</span>");
      }
    }
    if (nonVil.length) {
      out.push('<div class="ded ghost">Not village (auto): ' + nonVil.join(" ") + "</div>");
    }

    /* cursed hints */
    for (i = 0; i < 25; i++) {
      var good = false, bad = false;
      state.players[i].glyphs.forEach(function (g) {
        if (g.t === "aura" && g.v === "good") good = true;
        if (g.t === "aura" && g.v === "bad") bad = true;
        if (g.t === "seer") good = true;
      });
      if (good && bad) {
        out.push('<div class="ded hint"><span class="pl" data-open="' + i + '">' + (i + 1) +
          "</span> good &rarr; bad aura: <b>Cursed</b> turned, or a lying Seer / Aura</div>");
      }
    }

    var knownCursed = Object.keys(sol.knownAt).some(function (k) { return sol.knownAt[k] === "cursed"; }) || !!sol.dupRoles.cursed;
    var villageTotal = d.roleTotal.village;
    var villageKnown = d.counts.village;
    if (!knownCursed && villageTotal - villageKnown === 1) {
      out.push('<div class="ded warn">Only the <b>Cursed</b> slot is left in the village &mdash; one of the roleless players is a hidden villager. Auto &ldquo;not village&rdquo; calls wait for the curse to resolve.</div>');
    }

    Object.keys(sol.dupRoles).forEach(function (r) {
      var arr = sol.dupRoles[r];
      if (arr.length > 1) {
        out.push('<div class="ded warn"><b>' + esc(ROLES[r].name) + "</b> placed on " + arr.length + " players.</div>");
      }
    });

    if (!out.length) {
      out.push('<div class="ded">Placing roles unlocks deductions &mdash; every role exists exactly once.</div>');
    }
    return out.slice(0, 14).join("");
  }

  /* ---------------- render ---------------- */
  UI.render = function (state, d) {
    document.documentElement.setAttribute("data-theme", state.theme);
    document.body.setAttribute("data-phase", WV.stage.isNight(state.stage) ? "night" : "day");

    var label = WV.stage.label(state.stage);
    var phase = WV.stage.isNight(state.stage) ? "NIGHT" : "DAY";
    var sp = document.getElementById("stagePill");
    if (sp) sp.parentElement.setAttribute("data-phase", WV.stage.isNight(state.stage) ? "night" : "day");
    document.getElementById("stageLabel").textContent = label;
    document.getElementById("phaseLabel").textContent = phase;
    var mini = document.getElementById("stageMini");
    if (mini) {
      mini.children[0].textContent = label;
      mini.children[1].textContent = WV.stage.isNight(state.stage) ? "night" : "day";
    }

    /* sidebar controls */
    document.querySelectorAll("#variantSeg button").forEach(function (b) {
      b.classList.toggle("on", b.dataset.v === state.variant);
    });
    document.getElementById("btnHighlight").classList.toggle("on", !!state.highlight);
    var themeBtn = document.getElementById("btnThemeHead");
    if (themeBtn) themeBtn.innerHTML = state.theme === "dark" ? "&#9789;" : "&#9728;";
    document.getElementById("btnUndo").disabled = !WV.store.canUndo();
    var roleless = state.players.filter(function (p) { return !roleGlyphsOf(p).length; }).length;
    document.querySelector("#btnHighlight span").textContent = "Highlight roleless (" + roleless + ")";
    document.title = label + " · Wolvesville 25";

    /* board */
    var board = document.getElementById("board");
    var html = "";
    for (var i = 0; i < 25; i++) html += tileHTML(state, d, i);
    board.innerHTML = html;

    /* glyph tabs */
    document.querySelectorAll("#glyphTabs button").forEach(function (b) {
      b.classList.toggle("on", b.dataset.tab === UI.tab);
    });
    var pane = document.getElementById("glyphPane");
    var known = Object.keys(d.solve.knownAt).length;
    if (UI.tab === "info") {
      pane.innerHTML = '<div class="palette small">' + infoPalette() + "</div>" +
        '<p class="field-note">Checks are stamped with the current day. Detective opens a pair dialog.</p>' +
        '<p class="field-note">Aura belongs to the role: good (most villagers), unknown (Vigilante, Medium, Marksman, Conjuror, Beast Hunter, Alpha, Wolf Summoner, all solo) or evil (Wolf Fluencer, Shadow, Guardian, Wolf Seer). Dot on a role card = its aura.</p>';
    } else if (UI.tab === "abilities") {
      pane.innerHTML = '<div class="palette small">' + abilityPalette(state, d) + "</div>" +
        '<p class="field-note">Green = village, red = werewolf / solo, grey = vote protection. Dead-role abilities stay usable (Conjuror).</p>' +
        '<p class="field-note">Cannibal: +1 body per night (max 5), one charge per Eat, no per-night limit &mdash; the eaten player dies on advance. Shadow is clicked here, no target.</p>';
    } else if (UI.tab === "status") {
      pane.innerHTML = '<div class="palette small">' + statusPalette() + "</div>" +
        '<p class="field-note">Death is also added automatically for kill abilities when the stage advances.</p>';
    } else if (UI.tab === "teams") {
      pane.innerHTML = '<div class="palette">' + teamPalette() + "</div>" +
        '<p class="field-note">Detective equality links fill teams automatically.</p>';
    } else {
      pane.innerHTML = wolfCard() + '<div class="palette roles">' + rolePalette(state, d) + "</div>" +
        '<p class="field-note">Drag onto a player, or click a role then a player. Dot = aura: <span style="color:var(--green)">green good</span> · <span style="color:var(--amber)">amber unknown</span> · <span style="color:var(--red)">red evil</span>. Left edge = team.</p>';
    }

    document.getElementById("rolesCount").textContent = known + " / 25";

    document.getElementById("link-list").innerHTML = linkList(state);
    document.getElementById("linksCount").textContent = state.links.length;
    document.getElementById("deductions").innerHTML = deductions(state, d);
    document.getElementById("deductionsHint").textContent = Object.keys(d.solve.forced).length
      ? Object.keys(d.solve.forced).length + " forced"
      : "";

    var counts = document.getElementById("roleCounts");
    counts.innerHTML = D.TEAM_ORDER.map(function (t) {
      return '<div class="c" data-t="' + t + '"><b>' + d.counts[t] + " / " + d.roleTotal[t] +
        "</b><span>" + D.TEAM_LABEL[t] + "</span></div>";
    }).join("");

    /* armed highlight */
    document.querySelectorAll(".pal").forEach(function (el) {
      var a = UI.armed;
      var match = a && a.kind === el.dataset.kind && a.id === el.dataset.id;
      if (match) el.classList.add("armed");
    });

    renderArmHint();
  };

  function payloadName(a) {
    if (!a) return "";
    if (a.kind === "role") return ROLES[a.id].name;
    if (a.kind === "wolf") return "Werewolf (became)";
    if (a.kind === "info") return D.INFO_GLYPHS.filter(function (g) { return g.id === a.id; })[0].label;
    if (a.kind === "ab") return AB[a.id].name;
    if (a.kind === "team") return teamLabel(a.id);
    if (a.kind === "status") return a.id === "death" ? "Death" : "Couple dead";
    if (a.kind === "couple") return "Couple dead";
    return "";
  }

  function renderArmHint() {
    var el = document.getElementById("armHint");
    if (!UI.armed) { el.hidden = true; el.innerHTML = ""; return; }
    var a = UI.armed;
    var ico = a.kind === "role" ? '<img src="assets/roles/' + ROLES[a.id].icon + '.svg" alt="">' :
      a.kind === "wolf" ? '<img src="assets/roles/werewolf.svg" alt="">' :
      a.kind === "team" ? '<span style="font-weight:800;color:var(--teal)">' + teamShort(a.id) + "</span>" :
      a.kind === "info" ? (function () {
        var g = D.INFO_GLYPHS.filter(function (x) { return x.id === a.id; })[0];
        return g ? WV.icon(g.kind === "seer" ? "eye-check" : g.v === "good" ? "good" : g.v === "bad" ? "bad" : "unk") : "";
      })() :
      a.kind === "ab" ? WV.icon(WV.abilityIcon(a.id)) :
      a.kind === "status" ? WV.icon(a.id === "death" ? "skull" : "heartbreak") : WV.icon("heartbreak");
    var text = a.kind === "couple" ? "Pick two players for the dead couple" : "Click a player to place " + esc(payloadName(a));
    el.hidden = false;
    el.innerHTML = ico + "<span>" + text + "</span><kbd>Esc</kbd>";
  }

  UI.setArmed = function (a) { UI.armed = a; };
  UI.stageTag = stg;

  /* ---------------- player dialog ---------------- */
  UI.renderPlayer = function (state, d, i) {
    var p = state.players[i];
    var st = d.statuses[i];
    var sol = d.solve;
    var known = sol.knownAt[i];

    var stateChips = [];
    if (st.dead) stateChips.push('<span class="chip death">dead</span>');
    else stateChips.push('<span class="chip" style="color:var(--green)">alive</span>');
    if (st.couple) stateChips.push('<span class="chip couple">couple</span>');
    if (d.conflicts[i].length) stateChips.push('<span class="chip" style="color:var(--red)">' + d.conflicts[i].length + " conflict(s)</span>");

    var glyphs = "";
    if (!p.glyphs.length) glyphs = '<div class="empty">Empty. Drag a glyph onto the tile.</div>';
    p.glyphs.forEach(function (g) {
      var label = "", ico = "";
      if (g.t === "role") { label = ROLES[g.id].name; ico = '<img src="assets/roles/' + ROLES[g.id].icon + '.svg" alt="">'; }
      else if (g.t === "aura") { label = "Aura " + g.v; ico = WV.icon(g.v === "good" ? "good" : g.v === "bad" ? "bad" : "unk"); }
      else if (g.t === "seer") { label = "Seer good"; ico = WV.icon("eye-check"); }
      else if (g.t === "vigi") { label = "Vigi good"; ico = WV.icon("target"); }
      else if (g.t === "wolf") { label = "Became werewolf"; ico = '<img src="assets/roles/werewolf.svg" alt="">'; }
      else if (g.t === "team") { label = teamLabel(g.v); ico = '<span style="font-weight:800;font-size:10px">' + teamShort(g.v) + "</span>"; }
      else if (g.t === "ab") { label = AB[g.id].name; ico = WV.icon(WV.abilityIcon(g.id)); }
      else if (g.t === "death") { label = "Death"; ico = WV.icon("skull"); }
      else if (g.t === "couple") { label = "Couple dead"; ico = WV.icon("heartbreak"); }
      glyphs += '<span class="pd-glyph ' + (g.t === "role" ? "role" : "") + '">' + ico + esc(label) +
        (g.s != null ? '<span class="stg">' + WV.stage.label(g.s) + "</span>" : "") +
        '<button data-del="' + g.uid + '" title="Remove">&times;</button></span>';
    });

    var cands = "";
    if (known) {
      cands = '<span class="pd-cand ' + ROLES[known].team + ' forced">' + esc(ROLES[known].name) + "</span>";
    } else if (sol.cands[i].length) {
      cands = sol.cands[i].map(function (r) {
        return '<button class="pd-cand ' + ROLES[r].team + '" data-role="' + r + '" title="Mark as ' + esc(ROLES[r].name) + '">' +
          esc(ROLES[r].name) + "</button>";
      }).join("");
    } else {
      cands = '<span class="pd-cand none">No role fits the recorded info</span>';
    }

    var myLinks = state.links.filter(function (l) { return l.a === i || l.b === i; });
    var links = myLinks.length ? myLinks.map(function (l) {
      var other = l.a === i ? l.b : l.a;
      return '<div class="pd-glyph pd-link" style="--c:' + WV.stage.color(l.stage) + '">' +
        '<b style="color:var(--c)">' + (l.same ? "=" : "#") + "</b> P" + (other + 1) +
        '<span class="stg">' + WV.stage.label(l.stage) + "</span>" +
        '<button data-unlink="' + l.id + '" title="Remove">&times;</button></div>';
    }).join("") : '<div class="empty">None</div>';

    var conf = d.conflicts[i].length
      ? '<div class="pd-section"><div class="pd-label">Conflicts</div>' + d.conflicts[i].map(function (c) {
        return '<div class="ded warn">' + esc(c) + "</div>";
      }).join("") + "</div>"
      : "";

    return '<div class="pd-head">' +
      '<div class="pd-num">' + (i + 1) + "</div>" +
      '<div><div class="pd-title">Player ' + (i + 1) + "</div>" +
      '<div class="pd-sub">' + (known ? esc(ROLES[known].name) : p.glyphs.length ? "role unknown" : "no glyphs") + "</div></div>" +
      '<div class="pd-state">' + stateChips.join(" ") + "</div></div>" +

      '<div class="pd-section"><div class="pd-label">' + (known ? "Known role" : "Possible roles (" + sol.cands[i].length + ")") + "</div>" +
      '<div class="pd-cands">' + cands + "</div>" +
      (known ? "" : '<p class="field-note">All 25 roles are unique &mdash; click one to mark it.</p>') + "</div>" +

      '<div class="pd-section"><div class="pd-label">Glyphs</div><div class="pd-glyphs">' + glyphs + "</div></div>" +
      curseBlock(p) +
      conf +
      '<div class="pd-section"><div class="pd-label">Detective links</div><div class="pd-glyphs">' + links + "</div></div>" +

      '<div class="pd-note"><label class="pd-label">Note</label>' +
      '<textarea id="pdNote" placeholder="Claims, behaviour, time of death...">' + esc(p.note) + "</textarea></div>" +

      '<div class="dlg-actions"><button type="button" class="btn danger" data-clear="' + i + '">Clear player</button>' +
      '<button type="button" class="btn primary" data-close>Close</button></div>';
  };

  WV.ui = UI;
})(window.WV);

