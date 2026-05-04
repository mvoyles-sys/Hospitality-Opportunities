// ==UserScript==
// @name         Hospitality Form
// @namespace    http://tampermonkey.net/
// @version      1.5
// @description  Auto-fills the Monday Hospitality Opportunities form from enabledplus.com
// @author       You
// @match        https://*.enabledplus.com/*
// @match        https://enabledplus.com/*
// @grant        GM_openInTab
// ==/UserScript==

(function () {
  'use strict';

  // ─── CONFIGURATION ─────────────────────────────────────────────────────────
  const FORM_BASE_URL = 'https://forms.monday.com/forms/6a628547cd4475d6c766d37ecee89755?r=use1';

  const TERRITORY_MAP = {
    'chattanooga':   'Chattanooga',
    'cincinnati':    'Cincinnati',
    'georgia':       'Georgia',
    'indianapolis':  'Indianapolis',
    'south bend':    'South Bend',
    'knoxville':     'Knoxville',
    'nashville':     'Nashville',
    'long island':   'Long Island',
    'new jersey':    'New Jersey',
    'toronto':       'Toronto',
    'westchester':   'Westchester',
    'san francisco': 'San Francisco',
  };
  // ─── END CONFIGURATION ─────────────────────────────────────────────────────

  /**
   * Parses the "@CONF - First Last - Territory" string from the top-right corner.
   * Returns { name, territory } — either may be empty string on failure.
   */
  function parseConfHeader() {
    // Look for the element that contains the @CONF string.
    // It typically renders as visible text somewhere near the top of the page.
    const allText = Array.from(document.querySelectorAll('*'))
      .map(el => el.childNodes)
      .reduce((acc, nodes) => {
        nodes.forEach(n => { if (n.nodeType === Node.TEXT_NODE) acc.push(n.textContent.trim()); });
        return acc;
      }, [])
      .join('\n');

    // Match "@CONF - First Last - Territory Name"
    const m = allText.match(/@CONF\s*[-–]\s*([A-Za-z]+\s+[A-Za-z]+)\s*[-–]\s*([A-Za-z\s]+)/);
    if (m) {
      return {
        name:      m[1].trim(),
        territory: m[2].trim(),
      };
    }
    return { name: '', territory: '' };
  }

  /**
   * Detects the territory by first trying the @CONF header, then falling back
   * to scanning the page text/URL against TERRITORY_MAP.
   */
  function detectTerritory() {
    const { territory } = parseConfHeader();
    if (territory) {
      // Normalize against our map (handles case differences)
      const lower = territory.toLowerCase();
      for (const [keyword, label] of Object.entries(TERRITORY_MAP)) {
        if (lower.includes(keyword)) return label;
      }
      // If it looks like a known territory but isn't in the map, return as-is
      return territory;
    }

    // Fallback: scan URL + body text
    const haystack = (window.location.href + ' ' + (document.body.innerText || '')).toLowerCase();
    for (const [keyword, label] of Object.entries(TERRITORY_MAP)) {
      if (haystack.includes(keyword)) return label;
    }
    return '';
  }

  /**
   * Returns the logged-in rep's full name from the @CONF header.
   */
  function detectYourName() {
    const { name } = parseConfHeader();
    return name;
  }

  /**
   * Grabs the homeowner's last name from the Lead box.
   * The Lead box shows a linked name like "Robert Cole+" — we want "Cole".
   *
   * Strategy:
   *  1. Find the element with heading text "Lead" (the green/dark header cell).
   *  2. Look for the first anchor tag inside the Lead panel — its text is "First Last+".
   *  3. Split on spaces and take the last word (before any trailing "+").
   */
  function detectLastName() {
    // Try to find the lead name link — it's typically an <a> tag inside the Lead section
    // The section header says "Lead" in a table cell
    const allLinks = Array.from(document.querySelectorAll('a'));
    for (const a of allLinks) {
      const text = a.textContent.trim();
      // The lead link often ends with "+" e.g. "Robert Cole+"
      // Look for links that look like a name (2 words, possibly trailing +)
      if (/^[A-Z][a-z'\-]+\s+[A-Z][a-z'\-]+\+?$/.test(text)) {
        const cleaned = text.replace(/\+$/, '').trim();
        const parts = cleaned.split(/\s+/);
        if (parts.length >= 2) return parts[parts.length - 1];
      }
    }

    // Fallback: look for a heading cell that says "Lead", then grab nearby text
    const cells = Array.from(document.querySelectorAll('td, th, div, span'));
    let inLeadSection = false;
    for (const el of cells) {
      const text = el.textContent.trim();
      if (text === 'Lead') { inLeadSection = true; continue; }
      if (inLeadSection && /^[A-Z][a-z'\-]+\s+[A-Z][a-z'\-]+/.test(text)) {
        const parts = text.split(/\s+/);
        return parts[1]?.replace(/\+$/, '') || '';
      }
    }

    // Last-ditch: original regex patterns on full page text
    const pageText = document.body.innerText || '';
    const patterns = [
      /last\s*name[:\s]+([A-Z][a-z'\-]+)/i,
      /homeowner[:\s]+\w+\s+([A-Z][a-z'\-]+)/i,
      /customer[:\s]+\w+\s+([A-Z][a-z'\-]+)/i,
    ];
    for (const re of patterns) {
      const m = pageText.match(re);
      if (m) return m[1].trim();
    }

    return '';
  }

  function buildFormURL() {
    const params = new URLSearchParams();

    const yourName = detectYourName();
    params.set('name', yourName);

    params.set('linkrzvxh7bx', window.location.href);

    const lastName = detectLastName();
    if (lastName) params.set('short_textpid8vdhe', lastName);

    const territory = detectTerritory();
    if (territory) params.set('single_selectr0na5uh', territory);

    // Stage, "If other", and Description are left blank for manual entry
    return FORM_BASE_URL + '&' + params.toString();
  }

  function createButton() {
    const btn = document.createElement('button');
    btn.id = 'rba-monday-btn';
    btn.innerHTML = 'Hospitality?<br>Submit here';

    Object.assign(btn.style, {
      position:     'fixed',
      bottom:       '28px',
      right:        '28px',
      zIndex:       '999999',
      padding:      '10px 16px',
      background:   '#3dff00',
      color:        '#005b0a',
      border:       '2px solid #005b0a',
      borderRadius: '8px',
      fontWeight:   'bold',
      fontSize:     '14px',
      cursor:       'pointer',
      boxShadow:    '0 4px 12px rgba(0,0,0,0.3)',
      fontFamily:   'sans-serif',
      userSelect:   'none',
      transition:   'transform .1s',
      lineHeight:   '1.4',
      textAlign:    'center',
      display:      'flex',
      alignItems:   'center',
      justifyContent: 'center',
    });

    btn.addEventListener('mouseenter', () => (btn.style.transform = 'scale(1.05)'));
    btn.addEventListener('mouseleave', () => (btn.style.transform = 'scale(1)'));

    btn.addEventListener('click', () => {
      if (!detectTerritory()) {
        const ok = confirm(
          '⚠️ Territory could not be auto-detected from this page.\n\n' +
          'The form will open — please select the Territory manually.\n\nContinue?'
        );
        if (!ok) return;
      }
      GM_openInTab(buildFormURL(), { active: true, insert: true });
    });

    return btn;
  }

  function init() {
    if (document.getElementById('rba-monday-btn')) return;
    document.body.appendChild(createButton());
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Re-inject after SPA navigation
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      setTimeout(init, 800);
    }
  }).observe(document.body, { childList: true, subtree: true });

})();