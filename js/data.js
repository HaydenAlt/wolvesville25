/* Wolvesville 25 - static data */
window.WV = window.WV || {};

(function (WV) {
  "use strict";

  var ROLES = {
    /* ---------------- village (16) ---------------- */
    doc:            { name: "Doctor",          team: "village",  aura: "good", icon: "doc" },
    bg:             { name: "Bodyguard",       team: "village",  aura: "good", icon: "bg" },
    vigi:           { name: "Vigilante",       team: "village",  aura: "unk",  icon: "vigi" },
    mm:             { name: "Marksman",        team: "village",  aura: "unk",  icon: "mm" },
    seer:           { name: "Seer",            team: "village",  aura: "good", icon: "seer" },
    aura:           { name: "Aura Seer",       team: "village",  aura: "good", icon: "aura" },
    sa:             { name: "Seer Apprentice", team: "village",  aura: "good", icon: "sa" },
    det:            { name: "Detective",       team: "village",  aura: "good", icon: "det" },
    med:            { name: "Medium",          team: "village",  aura: "unk",  icon: "med" },
    conj:           { name: "Conjuror",        team: "village",  aura: "unk",  icon: "conj" },
    bh:             { name: "Beast Hunter",    team: "village",  aura: "unk",  icon: "bh" },
    fc:             { name: "Flower Child",    team: "village",  aura: "good", icon: "fc" },
    grandma:        { name: "Grumpy Grandma",  team: "village",  aura: "good", icon: "grandma" },
    cupid:          { name: "Cupid",           team: "village",  aura: "good", icon: "cupid" },
    cursed:         { name: "Cursed",          team: "village",  aura: "good", icon: "cursed", special: "curse" },
    preacher:       { name: "Preacher",        team: "village",  aura: "good", icon: "preacher", variant: "preacher" },
    baker:          { name: "Baker",           team: "village",  aura: "good", icon: "baker",    variant: "baker" },

    /* ---------------- werewolves (6) ---------------- */
    wolffluencer:   { name: "Wolf Fluencer",   team: "werewolf", aura: "bad",  icon: "wolffluencer" },
    shadow:         { name: "Shadow Wolf",     team: "werewolf", aura: "bad",  icon: "shadow" },
    gww:            { name: "Guardian Wolf",   team: "werewolf", aura: "bad",  icon: "gww" },
    alpha:          { name: "Alpha Werewolf",  team: "werewolf", aura: "unk",  icon: "alpha" },
    wolf_summoner:  { name: "Wolf Summoner",   team: "werewolf", aura: "unk",  icon: "wolf_summoner" },
    wolf_seer:      { name: "Wolf Seer",       team: "werewolf", aura: "bad",  icon: "wolf_seer" },

    /* ---------------- solo (3) ---------------- */
    fool:           { name: "Fool",            team: "solo",     aura: "unk",  icon: "fool" },
    bomber:         { name: "Bomber",          team: "solo",     aura: "unk",  icon: "bomber" },
    canni:          { name: "Cannibal",        team: "solo",     aura: "unk",  icon: "canni" }
  };

  var TEAM_ORDER = ["village", "werewolf", "solo"];
  var TEAM_LABEL = { village: "Village", werewolf: "Werewolves", solo: "Solo" };
  var TEAM_ABBR  = { village: "VIL", werewolf: "WW", solo: "SOLO" };

  /* team glyph values: { key, axis, positive, label } */
  var TEAM_GLYPHS = [
    { v: "vil",     axis: "village",  pos: true,  label: "Village",       short: "VIL" },
    { v: "notVil",  axis: "village",  pos: false, label: "Not village",   short: "≠VIL" },
    { v: "ww",      axis: "werewolf", pos: true,  label: "Werewolf",      short: "WW" },
    { v: "notWw",   axis: "werewolf", pos: false, label: "Not werewolf",  short: "≠WW" },
    { v: "solo",    axis: "solo",     pos: true,  label: "Solo",          short: "SOLO" },
    { v: "notSolo", axis: "solo",     pos: false, label: "Not solo",      short: "≠SOLO" }
  ];

  /* negated counterpart used when walking a "different team" link */
  var TEAM_NEG = {
    vil: "notVil", notVil: "vil",
    ww: "notWw",   notWw: "ww",
    solo: "notSolo", notSolo: "solo"
  };

  var TEAM_VALUE_AXIS = {
    vil: ["village", true], notVil: ["village", false],
    ww: ["werewolf", true], notWw: ["werewolf", false],
    solo: ["solo", true],   notSolo: ["solo", false]
  };

  /*
   * Ability glyphs (draggable onto a player unless click:true).
   * max      - total uses allowed
   * perStage - uses allowed per stage within `group`
   * group    - abilities sharing a per-stage budget
   * kill     - adds a death glyph when the stage is advanced
   * revive   - counts as a revival for the death check
   */
  var ABILITIES = {
    vigi_bullet:  { name: "Vigilante shot",   role: "vigi",           max: 1,  perStage: 1, group: "vigi", timing: "day",   kill: true,  short: "Shot" },
    vigi_reveal:  { name: "Vigilante reveal", role: "vigi",           max: 1,  perStage: 1, group: "vigi", timing: "day",                short: "Reveal" },
    mm_arrow:     { name: "Marksman arrow",   role: "mm",             max: 2,  perStage: 1, timing: "night", kill: true,  outcome: true, short: "Arrow" },
    med_revive:   { name: "Medium revive",    role: "med",            max: 1,  timing: "night", revive: true, reviveTeam: "village",  short: "Revive" },
    ws_revive:    { name: "Summoner revive",  role: "wolf_summoner",  max: 1,  timing: "night", revive: true, reviveTeam: "werewolf", short: "Revive" },
    canni_eat:    { name: "Cannibal eat",     role: "canni",          max: 5,  charges: true, timing: "night", kill: true, short: "Eat" },
    prot:         { name: "Protection",       role: ["fc", "gww"],    max: 2,  perStage: 1, timing: "day",   click: true, grey: true, short: "Protect" },
    shadow:       { name: "Shadow",           role: "shadow",         max: 1,  timing: "day",   targetless: true, click: true, short: "Shadow" }
  };

  var ABILITY_ORDER = [
    "vigi_bullet", "vigi_reveal", "mm_arrow", "med_revive", "ws_revive",
    "canni_eat", "prot", "shadow"
  ];

  var INFO_GLYPHS = [
    { id: "seer_good", kind: "seer", label: "Seer saw good",  title: "Seer: good" },
    { id: "vigi_good", kind: "vigi", label: "Vigi saw good",  title: "Vigilante: good" },
    { id: "aura_good", kind: "aura", v: "good", label: "Aura good",  title: "Aura: good" },
    { id: "aura_unk",  kind: "aura", v: "unk",  label: "Aura unknown", title: "Aura: unknown" },
    { id: "aura_bad",  kind: "aura", v: "bad",  label: "Aura bad",   title: "Aura: bad" }
  ];

  var STATUS_GLYPHS = [
    { id: "death",  label: "Death",       title: "Death" },
    { id: "couple", label: "Couple dead", title: "Couple dead" }
  ];

  var STAGE_COLORS = [
    "#f6c453", "#7cb8ff", "#ff8fb1", "#8de0b0", "#c9a2ff", "#ffb06b",
    "#7fe3e0", "#ff9f6b", "#b7c7ff", "#f9a8d4", "#a7e08d", "#e4b3ff"
  ];

  /* Not one of the 25 assigned roles: a player who became a plain werewolf
     (Cursed turned, or Wolf Seer resigned their ability). */
  var WOLF = { id: "werewolf", name: "Werewolf", team: "werewolf", aura: "bad", icon: "werewolf" };

  WV.data = {
    WOLF: WOLF,
    ROLES: ROLES,
    TEAM_ORDER: TEAM_ORDER,
    TEAM_LABEL: TEAM_LABEL,
    TEAM_ABBR: TEAM_ABBR,
    TEAM_GLYPHS: TEAM_GLYPHS,
    TEAM_NEG: TEAM_NEG,
    TEAM_VALUE_AXIS: TEAM_VALUE_AXIS,
    ABILITIES: ABILITIES,
    ABILITY_ORDER: ABILITY_ORDER,
    INFO_GLYPHS: INFO_GLYPHS,
    STATUS_GLYPHS: STATUS_GLYPHS,
    STAGE_COLORS: STAGE_COLORS
  };

  /* ---- stage helpers ---- */
  WV.stage = {
    label: function (i) {
      if (i < 0) return "—";
      return (i % 2 === 0 ? "N" : "D") + (Math.floor(i / 2) + 1);
    },
    isNight: function (i) { return i % 2 === 0; },
    /* index of the day this information belongs to (checks happen at day) */
    infoIndex: function (i) { return i % 2 === 1 ? i : Math.max(0, i - 1); },
    color: function (i) { return STAGE_COLORS[Math.abs(i) % STAGE_COLORS.length]; }
  };

  WV.rolesFor = function (variant) {
    return Object.keys(ROLES).filter(function (id) {
      var r = ROLES[id];
      return !r.variant || r.variant === variant;
    });
  };

  WV.roleCounts = function (variant) {
    var out = { village: 0, werewolf: 0, solo: 0 };
    WV.rolesFor(variant).forEach(function (id) { out[ROLES[id].team]++; });
    return out;
  };
})(window.WV);

