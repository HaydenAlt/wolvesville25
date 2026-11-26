/* Wolvesville 25 - derivations: status, teams, conflicts, deductions */
(function (WV) {
  "use strict";

  var D = WV.data;
  var ROLES = D.ROLES;
  var AB = D.ABILITIES;
  var NEG = D.TEAM_NEG;
  var TERM = { village: "village", werewolf: "werewolves", solo: "solo" };

  function roleGlyphs(p) {
    return p.glyphs.filter(function (g) { return g.t === "role"; });
  }
  function knownRole(p) {
    var rs = roleGlyphs(p);
    return rs.length ? rs[0].id : null;
  }
  function cursedTurned(p) {
    var g = roleGlyphs(p).filter(function (x) { return x.id === "cursed"; })[0];
    if (!g) return false;
    return g.turn === "turned" || p.glyphs.some(function (x) { return x.t === "wolf"; });
  }
  function roleTeam(id, turned) {
    if (id === "cursed") return turned ? "werewolf" : "village";
    return ROLES[id] ? ROLES[id].team : null;
  }
  function roleAura(id, turned) {
    if (id === "cursed") return turned ? "bad" : "good";
    return ROLES[id] && ROLES[id].aura ? ROLES[id].aura : "unk";
  }

  /* Which teams can show each aura result (from the real role pool). */
  var AURA_TEAMS = (function () {
    var map = { good: {}, unk: {}, bad: {} };
    Object.keys(ROLES).forEach(function (id) {
      var r = ROLES[id];
      (map[r.aura] = map[r.aura] || {})[r.team] = true;
    });
    return map;
  })();

  function auraTeamFits(aura, v) {
    var teams = AURA_TEAMS[aura] || {};
    return Object.keys(teams).some(function (t) { return teamValueFits(v, t); });
  }

  function teamCouldBeVillage(v) {
    return teamValueFits(v, "village");
  }

  function teamValueFits(v, team) {
    switch (v) {
      case "vil": return team === "village";
      case "notVil": return team !== "village";
      case "ww": return team === "werewolf";
      case "notWw": return team !== "werewolf";
      case "solo": return team === "solo";
      case "notSolo": return team !== "solo";
      default: return true;
    }
  }

  /* ---------- player status ---------- */
  function statusOf(p) {
    var deaths = 0, revives = 0, couple = false;
    p.glyphs.forEach(function (g) {
      if (g.t === "death") deaths++;
      if (g.t === "couple") couple = true;
      if (g.t === "ab") {
        var a = AB[g.id];
        if (a && a.revive) revives++;
      }
    });
    return {
      deaths: deaths,
      revives: revives,
      dead: deaths > revives,
      couple: couple
    };
  }

  /* ---------- teams ---------- */
  function computeTeams(state) {
    var explicit = [], derived = [], implied = [], all = [];
    var i;

    for (i = 0; i < 25; i++) { explicit[i] = new Set(); derived[i] = new Set(); implied[i] = new Set(); }

    state.players.forEach(function (p, idx) {
      p.glyphs.forEach(function (g) { if (g.t === "team") explicit[idx].add(g.v); });
      var hasWolf = p.glyphs.some(function (g) { return g.t === "wolf"; });
      function addTeamOf(t) { implied[idx].add(t === "village" ? "vil" : t === "werewolf" ? "ww" : "solo"); }
      var r = knownRole(p);
      if (r) addTeamOf(roleTeam(r, cursedTurned(p) || (r === "cursed" && hasWolf)));
      if (roleGlyphs(p).length > 1) {
        roleGlyphs(p).forEach(function (g) {
          addTeamOf(roleTeam(g.id, g.turn === "turned" || (g.id === "cursed" && hasWolf)));
        });
      }
      /* "became a plain werewolf" is a real team fact (and it makes a Cursed turned) */
      if (hasWolf) implied[idx].add("ww");
    });

    var adj = [];
    for (i = 0; i < 25; i++) adj[i] = [];
    state.links.forEach(function (l) {
      adj[l.a].push({ to: l.b, same: l.same });
      adj[l.b].push({ to: l.a, same: l.same });
    });

    var queue = [];
    function seed(idx, v) {
      if (!derived[idx].has(v)) { derived[idx].add(v); queue.push([idx, v]); }
    }
    for (i = 0; i < 25; i++) {
      explicit[i].forEach(function (v) { seed(i, v); });
      implied[i].forEach(function (v) { seed(i, v); });
    }
    while (queue.length) {
      var cur = queue.shift();
      var edges = adj[cur[0]];
      for (var e = 0; e < edges.length; e++) {
        seed(edges[e].to, edges[e].same ? cur[1] : NEG[cur[1]]);
      }
    }

    for (i = 0; i < 25; i++) {
      all[i] = new Set([].concat(Array.from(explicit[i]), Array.from(derived[i])));
    }
    return { explicit: explicit, derived: derived, implied: implied, all: all };
  }

  function teamConflict(set) {
    var bad = null;
    set.forEach(function (v) { if (set.has(NEG[v])) bad = v; });
    return bad;
  }

  /* ---------- marks shown on a tile (role > team > aura) ---------- */
  function marksFor(p, i, teams) {
    var roleMarks = [];
    var seenRole = {};
    roleGlyphs(p).forEach(function (g) {
      if (!seenRole[g.id]) { seenRole[g.id] = 1; roleMarks.push({ type: "role", id: g.id, s: g.s, turn: g.turn, uid: g.uid }); }
    });

    var teamMarks = [];
    var extraTeams = [];
    teams.explicit[i].forEach(function (v) {
      var g = p.glyphs.filter(function (x) { return x.t === "team" && x.v === v; })[0];
      teamMarks.push({ type: "team", v: v, explicit: true, s: g ? g.s : null, uid: g ? g.uid : null });
    });
    if (!teamMarks.length) {
      teams.derived[i].forEach(function (v) {
        if (!teams.implied[i].has(v)) teamMarks.push({ type: "team", v: v, ghost: true });
      });
    }
    teams.implied[i].forEach(function (v) {
      if (teams.explicit[i].has(NEG[v]) || teams.derived[i].has(NEG[v])) extraTeams.push({ type: "team", v: NEG[v], explicit: teams.explicit[i].has(NEG[v]), ghost: !teams.explicit[i].has(NEG[v]) });
    });
    teamMarks = teamMarks.concat(extraTeams);

    /* Three independent kinds of info:
       - aura: good / unknown / evil, carried by the role itself
       - seer / vigi: village team result ("good")
       - wolf: this player became a plain werewolf (Cursed turned / Wolf Seer resigned) */
    var auraMarks = [], goodMarks = [], wolfMarks = [], auraSeen = {}, goodSeen = {};
    p.glyphs.forEach(function (g) {
      if (g.t === "aura" && !auraSeen[g.v]) {
        auraSeen[g.v] = 1;
        auraMarks.push({ type: "aura", v: g.v, s: g.s, from: "aura", uid: g.uid });
      }
      if ((g.t === "seer" || g.t === "vigi") && !goodSeen[g.t]) {
        goodSeen[g.t] = 1;
        goodMarks.push({ type: "aura", v: "good", s: g.s, from: g.t, uid: g.uid });
      }
      if (g.t === "wolf") wolfMarks.push({ type: "wolf", s: g.s, uid: g.uid });
    });

    var primary = roleMarks[0] || wolfMarks[0] || teamMarks[0] || auraMarks[0] || goodMarks[0] || null;
    var extras = [];
    var reasons = [];

    if (roleMarks.length > 1) {
      for (var r = 1; r < roleMarks.length; r++) extras.push(roleMarks[r]);
      reasons.push("Two different known roles");
    }

    if (roleMarks.length) {
      var rTurned = roleMarks[0].turn === "turned" || (roleMarks[0].id === "cursed" && wolfMarks.length > 0);
      var rTeam = roleTeam(roleMarks[0].id, rTurned);
      var rAura = roleAura(roleMarks[0].id, rTurned);
      wolfMarks.forEach(function (m) {
        extras.push(m);
        if (roleMarks[0].id !== "cursed" && rTeam !== "werewolf") {
          reasons.push("Role (" + TERM[rTeam] + ") but marked as a werewolf");
        }
      });
      teamMarks.forEach(function (m) {
        if (!teamValueFits(m.v, rTeam)) { extras.push(m); reasons.push("Role (" + TERM[rTeam] + ") vs team mark " + shortTeam(m.v)); }
      });
      auraMarks.forEach(function (m) {
        if (m.v !== rAura) { extras.push(m); reasons.push("Role " + rAura + " aura vs Aura " + m.v); }
      });
      if (goodMarks.length && rTeam !== "village") {
        goodMarks.forEach(function (m) { extras.push(m); });
        reasons.push("Role (" + TERM[rTeam] + ") vs " + (goodMarks[0].from === "vigi" ? "Vigi" : "Seer") + " good");
      }
    } else if (teamMarks.length) {
      var tv = teamMarks[0].v;
      auraMarks.forEach(function (m) {
        if (!auraTeamFits(m.v, tv)) { extras.push(m); reasons.push("Team " + shortTeam(tv) + " vs " + m.v + " aura"); }
      });
      if (goodMarks.length && !teamCouldBeVillage(tv)) {
        goodMarks.forEach(function (m) { extras.push(m); });
        reasons.push("Team " + shortTeam(tv) + " vs " + (goodMarks[0].from === "vigi" ? "Vigi" : "Seer") + " good");
      }
    } else if (goodMarks.length && auraSeen.bad) {
      goodMarks.forEach(function (m) { extras.push(m); });
      reasons.push("Good result vs evil aura");
    }

    var tc = teamConflict(teams.all[i]);
    if (tc) {
      teamMarks.forEach(function (m) { extras.push(m); });
      reasons.push("Team marks contradict (" + shortTeam(tc) + " / " + shortTeam(NEG[tc]) + ")");
    }

    if (auraMarks.length > 1) {
      var vals = auraMarks.map(function (m) { return m.v; });
      if (vals.indexOf("good") !== -1 && vals.indexOf("bad") !== -1) {
        auraMarks.forEach(function (m) {
          if (!primary || primary.type !== "role") extras.push(m);
        });
        reasons.push("Aura good and bad recorded");
      }
    }

    /* de-dupe extras against primary */
    var out = [];
    var keySeen = {};
    function key(m) {
      if (m.type === "role") return "r:" + m.id;
      if (m.type === "team") return "t:" + m.v;
      if (m.type === "wolf") return "w:" + m.s;
      return "a:" + (m.from || "") + m.v;
    }
    if (primary) { out.push(primary); keySeen[key(primary)] = 1; }
    extras.forEach(function (m) { if (!keySeen[key(m)]) { keySeen[key(m)] = 1; out.push(m); } });

    return { primary: primary, extras: out.slice(1), conflict: reasons.length > 0, reasons: dedupe(reasons) };
  }

  function shortTeam(v) {
    var g = D.TEAM_GLYPHS.filter(function (x) { return x.v === v; })[0];
    return g ? g.short : v;
  }
  function dedupe(arr) {
    var out = [];
    arr.forEach(function (x) { if (out.indexOf(x) === -1) out.push(x); });
    return out;
  }

  /* ---------- conflicts ---------- */
  function conflictsFor(p, i, teams, dupRoles) {
    var out = [];
    var st = statusOf(p);
    var marks = marksFor(p, i, teams);
    out = out.concat(marks.reasons);

    var tconf = teamConflict(teams.all[i]);
    if (tconf) out.push("Team marks contradict (" + shortTeam(tconf) + " / " + shortTeam(NEG[tconf]) + ")");

    var roleIds = roleGlyphs(p).map(function (g) { return g.id; });
    roleIds.forEach(function (r) {
      if (dupRoles[r] && dupRoles[r].length > 1) {
        out.push(ROLES[r].name + " used on " + dupRoles[r].length + " players");
      }
    });

    var hasGood = false, hasBad = false;
    p.glyphs.forEach(function (g) {
      if (g.t === "aura" && g.v === "good") hasGood = true;
      if (g.t === "aura" && g.v === "bad") hasBad = true;
    });
    if (hasGood && hasBad && roleIds.indexOf("cursed") !== -1) {
      out.push("Cursed: switch the turn state if this is the change");
    }

    return dedupe(out);
  }

  /* ---------- abilities ---------- */
  function abilityUsage(state) {
    var byId = {}, byStage = {};
    state.players.forEach(function (p, i) {
      p.glyphs.forEach(function (g) {
        if (g.t !== "ab") return;
        (byId[g.id] = byId[g.id] || []).push({ p: i, s: g.s, uid: g.uid });
        var key = g.s + "|" + g.id;
        byStage[key] = (byStage[key] || 0) + 1;
      });
    });
    (state.used || []).forEach(function (u) {
      if (!AB[u.id]) return;
      (byId[u.id] = byId[u.id] || []).push({ p: -1, s: u.s, uid: null });
      var key = u.s + "|" + u.id;
      byStage[key] = (byStage[key] || 0) + 1;
    });
    return { byId: byId, byStage: byStage };
  }

  function groupCount(usage, state, ab, stage, id) {
    if (ab.group) {
      var n = 0;
      D.ABILITY_ORDER.forEach(function (gid) {
        if (AB[gid] && AB[gid].group === ab.group) n += usage.byStage[stage + "|" + gid] || 0;
      });
      return n;
    }
    return usage.byStage[stage + "|" + (id || ab.id)] || 0;
  }

  function ownerDead(state, id) {
    var ab = AB[id];
    if (!ab || ab.special) return false;
    var roles = Array.isArray(ab.role) ? ab.role : [ab.role];
    var seen = false, alive = false;
    state.players.forEach(function (p) {
      roleGlyphs(p).forEach(function (g) {
        if (roles.indexOf(g.id) === -1) return;
        seen = true;
        if (!statusOf(p).dead) alive = true;
      });
    });
    return seen && !alive;
  }

  function abilityStatus(state, id, usage) {
    var ab = AB[id];
    usage = usage || abilityUsage(state);

    if (ab.charges) {
      var charges = Math.max(0, Math.min(5, state.canniCharges | 0));
      return {
        id: id,
        used: (usage.byId[id] || []).length,
        max: 5,
        remaining: charges,
        charges: charges,
        spent: charges <= 0,
        stageBlocked: false,
        tooEarly: false,
        blocked: charges <= 0,
        reason: charges <= 0 ? "No stored bodies" : null,
        deadOwner: ownerDead(state, id),
        timing: ab.timing,
        wrongPhase: !!ab.timing && ((ab.timing === "day") !== !WV.stage.isNight(state.stage))
      };
    }

    var uses = usage.byId[id] || [];
    var used = uses.length;
    var remaining = Math.max(0, ab.max - used);
    var spent = remaining <= 0;
    var stageBlocked = !!(ab.perStage && groupCount(usage, state, ab, state.stage, id) >= ab.perStage);
    var tooEarly = ab.minStage != null && state.stage < ab.minStage;
    var reason = null;
    if (spent) reason = "All uses spent";
    else if (stageBlocked) reason = "Already used at " + WV.stage.label(state.stage);
    else if (tooEarly) reason = "Available from " + WV.stage.label(ab.minStage);
    return {
      id: id,
      used: used,
      max: ab.max,
      remaining: remaining,
      spent: spent,
      stageBlocked: stageBlocked,
      tooEarly: tooEarly,
      blocked: spent || stageBlocked || tooEarly,
      reason: reason,
      deadOwner: ownerDead(state, id),
      timing: ab.timing,
      wrongPhase: !!ab.timing && ((ab.timing === "day") !== !WV.stage.isNight(state.stage))
    };
  }

  function killTargets(state, stageIdx) {
    var out = [];
    state.players.forEach(function (p, i) {
      p.glyphs.forEach(function (g) {
        if (g.t === "ab" && g.s === stageIdx && AB[g.id] && AB[g.id].kill) {
          out.push({ p: i, id: g.id, uid: g.uid, out: g.out || "hit" });
        }
      });
    });
    return out;
  }

  function deathAt(p, stageIdx) {
    return p.glyphs.some(function (g) { return g.t === "death" && g.s === stageIdx; });
  }

  /* ---------- deduction solver ---------- */
  function solve(state, teams) {
    var roles = WV.rolesFor(state.variant);
    var roleSet = {};
    roles.forEach(function (r) { roleSet[r] = true; });

    var dupRoles = {};
    var knownAt = {};
    state.players.forEach(function (p, i) {
      var rs = roleGlyphs(p);
      rs.forEach(function (g) { (dupRoles[g.id] = dupRoles[g.id] || []).push(i); });
      if (rs.length) knownAt[i] = rs[0].id;
    });

    var taken = {};
    Object.keys(dupRoles).forEach(function (r) { taken[r] = true; });

    var cands = [];
    var i;
    for (i = 0; i < 25; i++) {
      var p = state.players[i];
      if (knownAt[i] != null) {
        cands[i] = [knownAt[i]];
        continue;
      }
      var list = [];
      for (var r = 0; r < roles.length; r++) {
        var id = roles[r];
        if (taken[id]) continue;
        if (!candidateFits(state, p, id, teams.all[i])) continue;
        list.push(id);
      }
      cands[i] = list;
    }

    /* arc consistency: unique role placement */
    var forced = {};
    for (var pass = 0; pass < 6; pass++) {
      var changed = false;

      var where = {};
      for (i = 0; i < 25; i++) {
        if (knownAt[i] != null || forced[i]) continue;
        for (var c = 0; c < cands[i].length; c++) {
          (where[cands[i][c]] = where[cands[i][c]] || []).push(i);
        }
      }
      Object.keys(where).forEach(function (role) {
        if (where[role].length === 1) {
          var idx = where[role][0];
          if (!forced[idx] && cands[idx].length > 1) { forced[idx] = role; changed = true; }
        }
      });

      if (changed) {
        for (i = 0; i < 25; i++) {
          if (forced[i]) { cands[i] = [forced[i]]; continue; }
          if (knownAt[i] != null) continue;
          cands[i] = cands[i].filter(function (r2) { return !Object.keys(forced).some(function (k) { return forced[k] === r2; }); });
          if (cands[i].length === 1 && !forced[i]) { forced[i] = cands[i][0]; changed = true; }
        }
      }
      if (!changed) break;
    }

    var certain = [];
    for (i = 0; i < 25; i++) {
      if (knownAt[i] != null) { certain[i] = null; continue; }
      var teamsIn = [];
      cands[i].forEach(function (r2) {
        effectiveTeams(r2, state.players[i]).forEach(function (t2) { teamsIn.push(t2); });
      });
      if (!teamsIn.length) { certain[i] = null; continue; }
      if (teamsIn.every(function (t2) { return t2 === "village"; })) certain[i] = "vil";
      else if (teamsIn.every(function (t2) { return t2 === "werewolf"; })) certain[i] = "ww";
      else if (teamsIn.every(function (t2) { return t2 === "solo"; })) certain[i] = "solo";
      else if (teamsIn.every(function (t2) { return t2 !== "village"; })) certain[i] = "notVil";
      else certain[i] = null;
    }

    return { cands: cands, forced: forced, certain: certain, knownAt: knownAt, taken: taken, dupRoles: dupRoles };
  }

  /* Team(s) a candidate role can actually be on right now. Cursed is uncertain:
     an evil aura result pins it as turned (werewolf), a good one as unturned. */
  function effectiveTeams(roleId, p) {
    if (roleId !== "cursed") return ROLES[roleId] ? [ROLES[roleId].team] : [];
    if (p.glyphs.some(function (g) { return g.t === "wolf"; })) return ["werewolf"];
    var good = false, bad = false;
    p.glyphs.forEach(function (g) {
      if (g.t === "aura") {
        if (g.v === "good") good = true;
        if (g.v === "bad") bad = true;
      }
    });
    if (bad) return ["werewolf"];
    if (good) return ["village"];
    return ["village", "werewolf"];
  }

  function candidateFits(state, p, roleId, teamSet) {
    var role = ROLES[roleId];
    if (!role) return false;

    var auraWants = [], seerGood = false;
    p.glyphs.forEach(function (g) {
      if (g.t === "aura") auraWants.push(g.v);
      if (g.t === "seer" || g.t === "vigi") seerGood = true;
    });

    if (roleId === "cursed") {
      /* unturned = village / good aura, turned = werewolf / evil aura, so it can
         satisfy vil/ww teams and good/bad auras — but never a solo mark or an
         "unknown aura" result. This is the Cursed uncertainty handled exactly. */
      if (auraWants.indexOf("unk") !== -1) return false;
      var possible = ["village", "werewolf"];
      return possible.some(function (t) {
        var ok = true;
        teamSet.forEach(function (v) { if (!teamValueFits(v, t)) ok = false; });
        return ok;
      });
    }

    var teamOK = true;
    teamSet.forEach(function (v) { if (!teamValueFits(v, role.team)) teamOK = false; });
    if (!teamOK) return false;

    if (seerGood && role.team !== "village") return false;

    for (var a = 0; a < auraWants.length; a++) {
      if (auraWants[a] !== role.aura) return false;
    }
    return true;
  }

  /* ---------- one shot derivation ---------- */
  function derive(state) {
    var teams = computeTeams(state);
    var usage = abilityUsage(state);
    var statuses = state.players.map(statusOf);
    var sol = solve(state, teams);

    var dupRoles = sol.dupRoles;
    var marks = [], conflicts = [], ghostTeams = [];
    for (var i = 0; i < 25; i++) {
      marks[i] = marksFor(state.players[i], i, teams);
      conflicts[i] = conflictsFor(state.players[i], i, teams, dupRoles);
      ghostTeams[i] = null;
      if (!sol.knownAt[i] && sol.certain[i] && !teams.explicit[i].size) {
        ghostTeams[i] = sol.certain[i];
      }
    }

    var ability = {};
    D.ABILITY_ORDER.forEach(function (id) { ability[id] = abilityStatus(state, id, usage); });

    var counts = { village: 0, werewolf: 0, solo: 0 };
    Object.keys(sol.knownAt).forEach(function (k) {
      var team = roleTeam(sol.knownAt[k], cursedTurned(state.players[+k]));
      if (team) counts[team]++;
    });

    return {
      teams: teams,
      statuses: statuses,
      marks: marks,
      conflicts: conflicts,
      ghostTeams: ghostTeams,
      ability: ability,
      usage: usage,
      solve: sol,
      counts: counts,
      roleTotal: WV.roleCounts(state.variant)
    };
  }

  WV.logic = {
    derive: derive,
    statusOf: statusOf,
    abilityStatus: abilityStatus,
    abilityUsage: abilityUsage,
    computeTeams: computeTeams,
    knownRole: knownRole,
    roleGlyphs: roleGlyphs,
    cursedTurned: cursedTurned,
    roleTeam: roleTeam,
    roleAura: roleAura,
    effectiveTeams: effectiveTeams,
    auraTeamFits: auraTeamFits,
    killTargets: killTargets,
    deathAt: deathAt,
    markKey: shortTeam,
    teamShort: shortTeam
  };
})(window.WV);

