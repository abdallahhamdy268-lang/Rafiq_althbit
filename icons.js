/**
 * ui/icons.js — Bespoke Serene Duotone/Line SVG Icon Set (v9.3)
 * Inspired by Sabr.Ai calm geometry. Zero 6-pointed stars anywhere.
 */
(function (root) {
  'use strict';

  function svg(paths, cls, size) {
    const s = size || 18;
    const c = cls ? ` class="ic ${cls}"` : ' class="ic"';
    return `<svg${c} width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  }

  const OasisIcons = {
    // Approved 4-pointed star (plus-like sparkle, zero 6-pointed star)
    clock(s) {
      return svg('<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity="0.12"/><polyline points="12 7 12 12 15.5 14"/>', 'ic-clock', s);
    },
    sparkle(s) {
      return this.star4(s);
    },
    star4(s) {
      return svg('<path d="M12 2.5L14.2 9.8L21.5 12L14.2 14.2L12 21.5L9.8 14.2L2.5 12L9.8 9.8Z" fill="currentColor" fill-opacity="0.22"/>', 'ic-star4', s);
    },
    sprout(s) {
      return svg('<path d="M12 21v-9"/><path d="M12 12C12 7.5 15.5 5 20 5c0 4.5-2.5 7-8 7Z" fill="currentColor" fill-opacity="0.2"/><path d="M12 15C12 11 9 8.5 4.5 8.5c0 4 2.5 6.5 7.5 6.5Z" fill="currentColor" fill-opacity="0.16"/>', 'ic-sprout', s);
    },
    dome(s) {
      return svg('<path d="M12 3v2"/><path d="M6 13c0-4 2.5-7 6-8 3.5 1 6 4 6 8v7H6v-7Z" fill="currentColor" fill-opacity="0.18"/><path d="M3 20h18"/><path d="M10 20v-4a2 2 0 0 1 4 0v4"/>', 'ic-dome', s);
    },
    droplet(s) {
      return svg('<path d="M12 3.2C12 3.2 6 10.2 6 14.5a6 6 0 0 0 12 0C18 10.2 12 3.2 12 3.2Z" fill="currentColor" fill-opacity="0.2"/>', 'ic-droplet', s);
    },
    restore(s) {
      return svg('<path d="M4 19h16"/><path d="M6 19v-7l6-5 6 5v7" fill="currentColor" fill-opacity="0.15"/><path d="M12 11v4"/><path d="M10 13h4"/>', 'ic-restore', s);
    },
    dune(s) {
      return svg('<path d="M2 18c3.5-4 6.5-5 10-3 3.5 2 6.5 1 10-3v6H2Z" fill="currentColor" fill-opacity="0.16"/><circle cx="17.5" cy="7.5" r="2.2"/>', 'ic-dune', s);
    },
    khatim(s) {
      return svg('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" fill="currentColor" fill-opacity="0.14"/><path d="M12 6.5l1.1 2.4 2.4 1.1-2.4 1.1L12 13.5l-1.1-2.4-2.4-1.1 2.4-1.1Z" fill="currentColor"/>', 'ic-khatim', s);
    },
    habits(s) {
      return svg('<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity="0.12"/><path d="M8.5 12.4l2.3 2.3 4.8-5.2"/>', 'ic-habits', s);
    },
    mission(s) {
      return svg('<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity="0.14"/><path d="M10 8.5l6 3.5-6 3.5V8.5Z" fill="currentColor"/>', 'ic-mission', s);
    },
    world(s) {
      return svg('<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity="0.12"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18"/>', 'ic-world', s);
    },
    tools(s) {
      return svg('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2" fill="currentColor" fill-opacity="0.2"/><circle cx="10" cy="17" r="2" fill="currentColor" fill-opacity="0.2"/>', 'ic-tools', s);
    },
    sun(s) {
      return svg('<circle cx="12" cy="12" r="4" fill="currentColor" fill-opacity="0.24"/><path d="M12 2.5v2M12 19.5v2M4.5 12h-2M21.5 12h-2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>', 'ic-sun', s);
    },
    sunset(s) {
      return svg('<path d="M12 4v3M5.6 8.6l1.8 1.8M18.4 8.6l-1.8 1.8"/><path d="M7 16a5 5 0 0 1 10 0" fill="currentColor" fill-opacity="0.22"/><path d="M3 16h18M6 20h12"/>', 'ic-sunset', s);
    },
    moon(s) {
      return svg('<path d="M20 14.5A8 8 0 0 1 9.5 4a8.2 8.2 0 1 0 10.5 10.5Z" fill="currentColor" fill-opacity="0.22"/>', 'ic-moon', s);
    },
    grid(s) {
      return svg('<rect x="3.5" y="3.5" width="7" height="7" rx="1.8" fill="currentColor" fill-opacity="0.16"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8" fill="currentColor" fill-opacity="0.16"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8" fill="currentColor" fill-opacity="0.16"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8" fill="currentColor" fill-opacity="0.16"/>', 'ic-grid', s);
    },
    flame(s) {
      return svg('<path d="M12 3c2.5 3 5 5.8 5 9.5a5 5 0 0 1-10 0c0-2.2 1-4.1 2.2-5.6.3 1.5 1.3 2.3 2.3 2.3-.3-2.2.2-4.4.5-6.2Z" fill="currentColor" fill-opacity="0.24"/>', 'ic-flame', s);
    },
    compass(s) {
      return svg('<circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity="0.12"/><polygon points="15.8 8.2 13.8 13.8 8.2 15.8 10.2 10.2 15.8 8.2" fill="currentColor" fill-opacity="0.35"/>', 'ic-compass', s);
    },
    layers(s) {
      return svg('<polygon points="12 3 21 8 12 13 3 8 12 3" fill="currentColor" fill-opacity="0.18"/><path d="M3 12.5l9 5 9-5"/><path d="M3 17l9 5 9-5"/>', 'ic-layers', s);
    },
    headphones(s) {
      return svg('<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13.5" width="4" height="6.5" rx="2" fill="currentColor" fill-opacity="0.2"/><rect x="17" y="13.5" width="4" height="6.5" rx="2" fill="currentColor" fill-opacity="0.2"/>', 'ic-headphones', s);
    },
    check(s) {
      return svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'ic-check', s);
    },
    plus(s) {
      return svg('<path d="M12 5v14M5 12h14"/>', 'ic-plus', s);
    },
    close(s) {
      return svg('<path d="M6 6l12 12M18 6l-12 12"/>', 'ic-close', s);
    },
    book(s) {
      return svg('<path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H11v17H4.5A2.5 2.5 0 0 0 2 22.5V5.5Z" fill="currentColor" fill-opacity="0.14"/><path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H13v17h6.5a2.5 2.5 0 0 1 2.5 2.5V5.5Z" fill="currentColor" fill-opacity="0.14"/>', 'ic-book', s);
    },
    statusIcon(status, size) {
      if (status === 'mastered') return this.star4(size);
      if (status === 'seedling') return this.sprout(size);
      if (status === 'building') return this.dome(size);
      if (status === 'fading') return this.droplet(size);
      if (status === 'ruined') return this.restore(size);
      return this.dune(size);
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = OasisIcons;
  } else {
    root.OasisIcons = OasisIcons;
  }
})(typeof window !== 'undefined' ? window : globalThis);
