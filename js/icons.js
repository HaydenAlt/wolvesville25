/* Wolvesville 25 - inline glyph icons */
(function (WV) {
  "use strict";

  var S = '<svg class="gicon" viewBox="0 0 24 24" aria-hidden="true">';

  var ICONS = {
    eye:
      '<path d="M1.9 12S5.5 5.7 12 5.7 22.1 12 22.1 12 18.5 18.3 12 18.3 1.9 12 1.9 12Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>' +
      '<circle cx="12" cy="12" r="3.1" fill="none" stroke="currentColor" stroke-width="1.7"/>',

    "eye-check":
      '<path d="M1.9 12S5.5 5.7 12 5.7 22.1 12 22.1 12 18.5 18.3 12 18.3 1.9 12 1.9 12Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<circle cx="12" cy="12" r="2.7" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
      '<path d="M15.4 19.4l2 2 3.6-4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',

    good:
      '<circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<path d="M8.2 12.3l2.7 2.7 5.1-5.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',

    unk:
      '<circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.4c-.8.4-1 .9-1 1.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' +
      '<circle cx="12" cy="16.9" r="1.15" fill="currentColor"/>',

    bad:
      '<circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
      '<path d="M8.9 8.9l6.2 6.2M15.1 8.9l-6.2 6.2" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',

    bullet:
      '<path d="M8 21h8v-6.4H8z" fill="currentColor"/>' +
      '<path d="M8 14.6c0-4.1 1.4-6.7 4-9.2 2.6 2.5 4 5.1 4 9.2z" fill="currentColor"/>',

    target:
      '<circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.7"/>' +
      '<circle cx="12" cy="12" r="3.1" fill="none" stroke="currentColor" stroke-width="1.7"/>' +
      '<path d="M12 1.4v3.4M12 19.2v3.4M1.4 12h3.4M19.2 12h3.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' +
      '<path d="M15.4 19.6l2 2 3.4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',

    arrow:
      '<path d="M4.6 19.4 18.7 5.3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' +
      '<path d="M11.6 5h7.7v7.7" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M4.5 15.6l3.9 3.9" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',

    revive:
      '<path d="M12 3.4a8.6 8.6 0 1 0 0 17.2 8.6 8.6 0 0 0 0-17.2Z" fill="none" stroke="currentColor" stroke-width="1.7"/>' +
      '<path d="M12 7.4v9.2M7.4 12h9.2" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',

    mute:
      '<path d="M4 5.4h16v9.8H9.6L4 19.2z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>' +
      '<path d="M3.6 3.6l16.8 16.8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',

    shield:
      '<path d="M12 2.9 19 5.7v5.6c0 4.3-3 7.5-7 9.4-4-1.9-7-5.1-7-9.4V5.7z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>' +
      '<path d="M8.8 11.9l2.2 2.3 4.2-4.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',

    moon:
      '<path d="M20.3 14.7A8.7 8.7 0 0 1 9.3 3.7a8.7 8.7 0 1 0 11 11Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',

    skull:
      '<path d="M12 2.7a7.2 7.2 0 0 0-7.2 7.2v3.3c0 .9.5 1.6 1.3 2l.6.3v3.2c0 .9.7 1.6 1.6 1.6h1.6v-2h1.6v2h1.8v-2h1.6v2h1.6c.9 0 1.6-.7 1.6-1.6v-3.2l.6-.3c.8-.4 1.3-1.1 1.3-2v-3.3A7.2 7.2 0 0 0 12 2.7Z" fill="currentColor"/>' +
      '<circle cx="9.4" cy="10.6" r="1.6" fill="#0e0b16"/>' +
      '<circle cx="14.6" cy="10.6" r="1.6" fill="#0e0b16"/>',

    heartbreak:
      '<path d="M12 20.6s-7.7-4.7-7.7-10.6A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 7.7 3c0 5.9-7.7 10.6-7.7 10.6Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>' +
      '<path d="M12 7.4l-1.9 3.3 3.2 1.6-2.1 3.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',

    bone:
      '<path d="M8.3 15.7 15.7 8.3" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="6.4" cy="13.8" r="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
      '<circle cx="4.9" cy="17.6" r="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
      '<circle cx="17.6" cy="10.2" r="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
      '<circle cx="19.1" cy="6.4" r="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/>',

    link:
      '<path d="M8.4 8.2H6.6A3.8 3.8 0 0 0 6.6 15.8h1.8M15.6 8.2h1.8a3.8 3.8 0 0 1 0 7.6h-1.8M8.4 12h7.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',

    slash:
      '<path d="M4.4 19.6 19.6 4.4" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>',

    dot:
      '<circle cx="12" cy="12" r="7.5" fill="currentColor"/>',

    minus:
      '<path d="M6 12h12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',

    plus:
      '<path d="M12 6v12M6 12h12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'
  };

  WV.icon = function (name) {
    return S + (ICONS[name] || "") + "</svg>";
  };

  /* map ability -> icon */
  WV.abilityIcon = function (id) {
    switch (id) {
      case "vigi_bullet": return "bullet";
      case "vigi_reveal": return "eye";
      case "mm_arrow": return "arrow";
      case "med_revive": return "revive";
      case "ws_revive": return "revive";
      case "grandma_mute": return "mute";
      case "prot": return "shield";
      case "shadow": return "moon";
      case "canni_eat": return "bone";
      default: return "dot";
    }
  };

  WV.iconSet = ICONS;
})(window.WV);
