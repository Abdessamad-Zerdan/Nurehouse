// CatArt — draws a cat as SVG from a "look" object, with soft 3D shading.
// Poses:
//   hang  (arms up, holding a string; also standing, jumping and dancing)
//   sit   (sitting, front view; also walking, grooming and eating)
//   loaf  (lying down, paws tucked; also sleeping)
// Shared by the manager (preview, cards) and the overlay (the cats on screen).
(function (global) {
  'use strict';

  const WHITE = '#FBF6EE';
  const PINK = '#E9909E';

  const FUR_COLORS = [
    ['#F2A65A', 'Ginger'], ['#C8743A', 'Copper'], ['#2B2422', 'Black'], ['#5B524E', 'Smoke'],
    ['#9DA3AB', 'Blue grey'], ['#C9B8A4', 'Fawn'], ['#EFE3D0', 'Cream'], ['#FBF6EE', 'White'],
    ['#8A6248', 'Chocolate'], ['#B9917A', 'Cinnamon'], ['#6E6A6F', 'Grey'], ['#D9C9B4', 'Sand']
  ];
  const EYE_COLORS = [
    ['#E2B13C', 'Amber'], ['#8DBB4E', 'Green'], ['#5FA8D3', 'Blue'], ['#C98A2E', 'Copper'],
    ['#A7C957', 'Yellow-green'], ['#7FB7BE', 'Aqua'], ['#9C6B3C', 'Hazel']
  ];
  const ACCENTS = ['#E0565B', '#4F7CF0', '#3FAE7A', '#9B6CF0', '#F08A3E', '#E35FA8', '#2F3A4A'];

  const OPTIONS = {
    body: ['slim', 'normal', 'chonky', 'fluffy'],
    pattern: ['solid', 'tabby', 'tuxedo', 'bicolor', 'calico', 'spots', 'pointed'],
    ears: ['normal', 'folded', 'torn'],
    tail: ['long', 'short', 'fluffy']
  };

  // viewBox heights and anchors (svg units). hang: anchor = paws (top). Others: anchor = feet.
  const POSES = {
    hang: { h: 230, anchor: 13, top: 4, feet: 191 },
    sit: { h: 160, anchor: 157, top: 20, feet: 157 },
    loaf: { h: 120, anchor: 117, top: 22, feet: 117 }
  };

  function defaults() {
    return {
      body: 'normal', fur: '#F2A65A', fur2: '#B5652A', pattern: 'tabby',
      eyeL: '#8DBB4E', eyeR: '#8DBB4E', ears: 'normal', tail: 'long',
      collar: false, collarColor: '#E0565B', bell: false, bow: false, scar: false, blush: true
    };
  }

  function randomLook() {
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const fur = pick(FUR_COLORS)[0];
    const eye = pick(EYE_COLORS)[0];
    return {
      body: pick(OPTIONS.body), fur, fur2: shade(fur, -0.35),
      pattern: pick(OPTIONS.pattern), eyeL: eye, eyeR: Math.random() < 0.12 ? pick(EYE_COLORS)[0] : eye,
      ears: Math.random() < 0.75 ? 'normal' : pick(OPTIONS.ears), tail: pick(OPTIONS.tail),
      collar: Math.random() < 0.5, collarColor: pick(ACCENTS), bell: Math.random() < 0.4,
      bow: Math.random() < 0.15, scar: Math.random() < 0.1, blush: true
    };
  }

  // ---- color helpers ----
  function hexToRgb(h) {
    h = String(h || '#888888').replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  }
  function mix(a, b, t) {
    const x = hexToRgb(a), y = hexToRgb(b);
    return rgbToHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
  }
  function shade(hex, amt) { return amt < 0 ? mix(hex, '#000000', -amt) : mix(hex, '#FFFFFF', amt); }
  function lum(hex) { const [r, g, b] = hexToRgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  // A rounded limb: outline, darker side, base color and a highlight, so it reads as a cylinder.
  function limb(k, d, color, w, cls) {
    const dark = shade(color, -0.18), light = shade(color, lum(color) > 0.8 ? 0.6 : 0.3);
    return `<g class="${cls || ''}">` +
      `<path d="${d}" stroke="${k.outline}" stroke-width="${w + 2.6}" stroke-linecap="round" fill="none"/>` +
      `<path d="${d}" stroke="${dark}" stroke-width="${w}" stroke-linecap="round" fill="none"/>` +
      `<path d="${d}" stroke="${color}" stroke-width="${(w * 0.72).toFixed(1)}" stroke-linecap="round" fill="none" transform="translate(${(-w * 0.12).toFixed(1)} 0)"/>` +
      `<path d="${d}" stroke="${light}" stroke-width="${(w * 0.22).toFixed(1)}" stroke-linecap="round" fill="none" opacity=".55" transform="translate(${(-w * 0.28).toFixed(1)} 0)"/>` +
      `</g>`;
  }
  // A paw: a little ball with shading and a highlight, plus toe lines.
  function paw(k, cx, cy, rx, ry, color, toesUp) {
    const g = `${k.p}-pw${k.pawN = (k.pawN || 0) + 1}`;
    const ty = toesUp ? cy - ry * 0.55 : cy + ry * 0.55;
    const tl = toesUp ? 2.6 : -2.6;
    return `<radialGradient id="${g}" cx="38%" cy="30%" r="75%"><stop offset="0" stop-color="${shade(color, 0.28)}"/><stop offset=".6" stop-color="${color}"/><stop offset="1" stop-color="${shade(color, -0.25)}"/></radialGradient>` +
      `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#${g})" stroke="${k.outline}" stroke-width="1.4"/>` +
      `<path d="M${cx - rx * 0.35},${ty} v${tl} M${cx},${ty + (toesUp ? -0.6 : 0.6)} v${tl} M${cx + rx * 0.35},${ty} v${tl}" stroke="${k.outline}" stroke-width=".9" opacity=".45"/>`;
  }

  function kit(L, p) {
    const pat = L.pattern;
    const base = pat === 'calico' ? WHITE : L.fur;
    const fur2 = L.fur2;
    const dark = lum(base) < 0.25;
    const outline = pat === 'calico' ? '#5A463A' : (dark ? '#0E0B0A' : mix(base, '#2A1F1A', 0.58));
    const C = {
      armL: pat === 'pointed' ? fur2 : (pat === 'calico' ? L.fur : base),
      armR: pat === 'pointed' ? fur2 : base,
      paw: (pat === 'tuxedo' || pat === 'bicolor') ? WHITE : (pat === 'pointed' ? fur2 : null),
      legs: pat === 'pointed' ? fur2 : base,
      feet: (pat === 'tuxedo' || pat === 'bicolor') ? WHITE : (pat === 'pointed' ? fur2 : null),
      tail: (pat === 'calico' || pat === 'pointed') ? fur2 : base,
      earL: pat === 'pointed' ? fur2 : (pat === 'calico' ? L.fur : base),
      earR: pat === 'pointed' ? fur2 : (pat === 'calico' ? fur2 : base)
    };
    C.paw = C.paw || C.armL;
    C.feet = C.feet || C.legs;
    const tabby = pat === 'tabby';
    const stripe = (d, w) => tabby ? `<path d="${d}" stroke="${fur2}" stroke-width="${w}" stroke-dasharray="3.5 6" stroke-linecap="butt" fill="none" opacity=".8"/>` : '';
    const faceInk = dark ? '#D9CFC7' : outline;
    return { L, p, pat, base, fur2, outline, C, tabby, stripe, white: WHITE, faceInk, dark,
      rx: { slim: 22, normal: 27, chonky: 34, fluffy: 30 }[L.body] || 27,
      headR: L.body === 'chonky' ? 29 : 27 };
  }

  // Shared gradients: a shading overlay (light from the top left), ambient shadow, eyes, nose, ears.
  function defs(k, bodyClip) {
    const { p, L } = k;
    const eyeGrad = (id, c) => `<radialGradient id="${id}" cx="50%" cy="42%" r="60%">
      <stop offset="0" stop-color="${shade(c, 0.55)}"/><stop offset=".45" stop-color="${c}"/><stop offset="1" stop-color="${shade(c, -0.45)}"/></radialGradient>`;
    return `<defs>
      <clipPath id="${p}-head"><circle cx="70" cy="62" r="${k.headR + 2}"/></clipPath>
      <clipPath id="${p}-body">${bodyClip}</clipPath>
      <radialGradient id="${p}-shade" cx="34%" cy="26%" r="80%">
        <stop offset="0" stop-color="#fff" stop-opacity="${k.dark ? 0.22 : 0.34}"/>
        <stop offset=".38" stop-color="#fff" stop-opacity="0"/>
        <stop offset=".72" stop-color="#000" stop-opacity="0"/>
        <stop offset="1" stop-color="#000" stop-opacity="${k.dark ? 0.4 : 0.26}"/>
      </radialGradient>
      <radialGradient id="${p}-ao" cx="50%" cy="50%" r="50%">
        <stop offset="0" stop-color="#000" stop-opacity=".3"/><stop offset="1" stop-color="#000" stop-opacity="0"/>
      </radialGradient>
      ${eyeGrad(p + '-eyeL', L.eyeL)}${eyeGrad(p + '-eyeR', L.eyeR)}
      <linearGradient id="${p}-nose" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6B3BE"/><stop offset="1" stop-color="#C96676"/></linearGradient>
      <linearGradient id="${p}-ear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F7B9C3"/><stop offset="1" stop-color="#C9707E"/></linearGradient>
    </defs>`;
  }

  // Pattern marks + 3D shading on an ellipse body part (clipped by the caller).
  function bodyMarks(k, cx, cy, rx, ry, flat) {
    const { pat, fur2, white, L } = k;
    let s = '';
    if (k.tabby) {
      const step = flat ? 9 : 11;
      for (let y = cy - ry + 10; y <= cy + ry - 4; y += step) {
        s += `<path d="M${cx - rx - 4},${y} Q${cx - rx * 0.4},${y + 5} ${cx},${y + (flat ? 6 : 8)} T${cx + rx + 4},${y}" stroke="${fur2}" stroke-width="4" fill="none" opacity=".75" stroke-linecap="round"/>`;
      }
    } else if (pat === 'tuxedo') {
      s += `<ellipse cx="${cx}" cy="${cy - ry * 0.2}" rx="${rx * 0.5}" ry="${ry * 0.7}" fill="${white}"/>`;
    } else if (pat === 'bicolor') {
      s += `<ellipse cx="${cx}" cy="${cy + ry * 0.33}" rx="${rx * 0.72}" ry="${ry * 0.8}" fill="${white}"/>`;
    } else if (pat === 'calico') {
      s += `<ellipse cx="${cx - rx * 0.6}" cy="${cy - ry * 0.38}" rx="${Math.min(18, rx * .6)}" ry="${Math.min(16, ry * .5)}" fill="${L.fur}"/>`;
      s += `<ellipse cx="${cx + rx * 0.7}" cy="${cy + ry * 0.2}" rx="${Math.min(15, rx * .5)}" ry="${Math.min(20, ry * .55)}" fill="${fur2}"/>`;
      s += `<ellipse cx="${cx - rx * 0.3}" cy="${cy + ry * 0.8}" rx="12" ry="10" fill="${fur2}"/>`;
    } else if (pat === 'spots') {
      const pts = [[-0.5, -0.45, 6], [0.35, -0.3, 7], [-0.2, 0.05, 5], [0.55, 0.2, 6], [-0.55, 0.35, 7], [0.15, 0.55, 5.5], [0.0, -0.7, 4.5]];
      for (const [dx, dy, r] of pts) s += `<circle cx="${cx + dx * rx}" cy="${cy + dy * ry}" r="${r}" fill="${fur2}"/>`;
    } else if (pat === 'pointed') {
      s += `<ellipse cx="${cx}" cy="${cy + ry}" rx="${rx}" ry="${ry * 0.45}" fill="${fur2}" opacity=".35"/>`;
    }
    if (!flat) {
      // chest fluff
      const tc = pat === 'tuxedo' || pat === 'bicolor' ? '#E2D9CD' : shade(k.base, k.dark ? 0.25 : 0.3);
      s += `<path d="M${cx - 8},${cy - ry * 0.55} l4,6 l4,-6 l4,6 l4,-6 M${cx - 6},${cy - ry * 0.35} l3,5 l3,-5 l3,5 l3,-5" stroke="${tc}" stroke-width="1.3" fill="none" opacity=".7" stroke-linejoin="round"/>`;
    }
    s += `<ellipse cx="${cx}" cy="${cy}" rx="${rx + 1}" ry="${ry + 1}" fill="url(#${k.p}-shade)"/>`;
    return s;
  }

  function fluffRing(k, cx, cy, rx, ry, n) {
    if (k.L.body !== 'fluffy') return '';
    let t = '';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      t += `<circle cx="${(cx + Math.cos(a) * (rx + 1)).toFixed(1)}" cy="${(cy + Math.sin(a) * (ry + 1)).toFixed(1)}" r="6"/>`;
    }
    return `<g fill="${k.base}" stroke="${k.outline}" stroke-width="1.4">${t}</g>`;
  }

  // Head at (70,62). Same in every pose.
  function head(k, opts) {
    const { L, p, pat, base, fur2, outline, C, white, faceInk, headR } = k;
    let s = '';
    const earPath = (side, torn) => side === 'L'
      ? (torn ? 'M44,52 L47,30 L52,24 L55,31 L68,40 Z' : 'M44,52 Q45,30 49,20 Q60,30 68,40 Z')
      : 'M96,52 Q95,30 91,20 Q80,30 72,40 Z';
    const innerEar = (side) => side === 'L' ? 'M49,46 Q49,34 51,28 Q57,33 62,40 Z' : 'M91,46 Q91,34 89,28 Q83,33 78,40 Z';
    s += `<g class="head">`;
    if (L.ears !== 'folded') {
      s += `<g class="ears"><g class="ear-l"><path d="${earPath('L', L.ears === 'torn')}" fill="${C.earL}" stroke="${outline}" stroke-width="1.6" stroke-linejoin="round"/>`;
      s += `<path d="${innerEar('L')}" fill="url(#${p}-ear)" opacity=".85"/><path d="M52,38 l-2,-6 M55,39 l0,-6" stroke="#fff" stroke-width=".8" opacity=".6"/></g>`;
      s += `<g class="ear-r"><path d="${earPath('R')}" fill="${C.earR}" stroke="${outline}" stroke-width="1.6" stroke-linejoin="round"/>`;
      s += `<path d="${innerEar('R')}" fill="url(#${p}-ear)" opacity=".85"/><path d="M88,38 l2,-6 M85,39 l0,-6" stroke="#fff" stroke-width=".8" opacity=".6"/></g></g>`;
    }
    if (L.body === 'fluffy') {
      s += `<path d="M47,56 L36,62 L45,66 L37,73 L48,74 L42,81 L54,78 Z" fill="${base}" stroke="${outline}" stroke-width="1.4" stroke-linejoin="round"/>`;
      s += `<path d="M93,56 L104,62 L95,66 L103,73 L92,74 L98,81 L86,78 Z" fill="${base}" stroke="${outline}" stroke-width="1.4" stroke-linejoin="round"/>`;
    }
    // head: round skull with fuller cheeks
    const r = headR, y = 62;
    s += `<path d="M70,${y - r} C${70 + r * 0.75},${y - r} ${70 + r + 1},${y - r * 0.45} ${70 + r},${y + 4} C${70 + r + 3},${y + 10} ${70 + r - 2},${y + 14} ${70 + r - 5},${y + 16} C${70 + r * 0.55},${y + r + 2} ${70 - r * 0.55},${y + r + 2} ${70 - r + 5},${y + 16} C${70 - r + 2},${y + 14} ${70 - r - 3},${y + 10} ${70 - r},${y + 4} C${70 - r - 1},${y - r * 0.45} ${70 - r * 0.75},${y - r} 70,${y - r} Z" fill="${base}" stroke="${outline}" stroke-width="1.6"/>`;
    s += `<g clip-path="url(#${p}-head)">`;
    if (k.tabby) {
      s += `<path d="M62,36 L64,48 M70,33 L70,46 M78,36 L76,48" stroke="${fur2}" stroke-width="3" stroke-linecap="round" opacity=".8"/>`;
      s += `<path d="M42,60 Q48,60 52,62 M42,67 L51,67 M98,60 Q92,60 88,62 M98,67 L89,67" stroke="${fur2}" stroke-width="2.6" stroke-linecap="round" fill="none" opacity=".8"/>`;
    } else if (pat === 'tuxedo') {
      s += `<path d="M70,52 C62,60 54,70 56,92 L84,92 C86,70 78,60 70,52 Z" fill="${white}"/>`;
    } else if (pat === 'bicolor') {
      s += `<path d="M70,50 C60,60 46,70 42,92 L98,92 C94,70 80,60 70,50 Z" fill="${white}"/>`;
    } else if (pat === 'calico') {
      s += `<circle cx="50" cy="44" r="17" fill="${L.fur}"/><circle cx="92" cy="50" r="14" fill="${fur2}"/>`;
    } else if (pat === 'spots') {
      s += `<circle cx="86" cy="44" r="5" fill="${fur2}"/><circle cx="52" cy="48" r="3.5" fill="${fur2}"/>`;
    } else if (pat === 'pointed') {
      s += `<ellipse cx="70" cy="70" rx="17" ry="15" fill="${fur2}" opacity=".9"/>`;
    }
    s += `<ellipse cx="70" cy="71" rx="11" ry="7" fill="#fff" opacity="${k.dark ? 0.07 : 0.16}"/>`;
    s += `<circle cx="70" cy="62" r="${r + 3}" fill="url(#${p}-shade)"/>`;
    s += `</g>`;
    // rim light along the top left of the head
    s += `<path d="M${70 - r * 0.8},${y - r * 0.45} Q${70 - r * 0.55},${y - r * 0.95} 70,${y - r + 1}" stroke="#fff" stroke-width="1.6" fill="none" opacity="${k.dark ? 0.3 : 0.45}" stroke-linecap="round"/>`;
    if (L.ears === 'folded') {
      s += `<path d="M46,46 Q49,32 64,36 Q57,42 50,50 Z" fill="${C.earL}" stroke="${outline}" stroke-width="1.4" stroke-linejoin="round"/>`;
      s += `<path d="M94,46 Q91,32 76,36 Q83,42 90,50 Z" fill="${C.earR}" stroke="${outline}" stroke-width="1.4" stroke-linejoin="round"/>`;
    }
    if (L.blush) s += `<ellipse cx="51" cy="71" rx="5.5" ry="3.2" fill="${PINK}" opacity=".35"/><ellipse cx="89" cy="71" rx="5.5" ry="3.2" fill="${PINK}" opacity=".35"/>`;
    // eyes: glossy iris, slit pupil, two catch-lights, a soft lid shadow
    const eye = (cx, id) =>
      `<ellipse cx="${cx}" cy="60.4" rx="6.8" ry="7.3" fill="#000" opacity=".16"/>` +
      `<ellipse cx="${cx}" cy="60" rx="6.1" ry="6.7" fill="url(#${p}-${id})" stroke="${outline}" stroke-width="1.1"/>` +
      `<path d="M${cx - 6},58.5 Q${cx},53.5 ${cx + 6},58.5" stroke="#000" stroke-width="1.8" fill="none" opacity=".2"/>` +
      `<ellipse class="pupil" cx="${cx}" cy="60.4" rx="2.1" ry="5.1" fill="#120C0B"/>` +
      `<circle cx="${cx + 2.2}" cy="57.4" r="1.7" fill="#fff" opacity=".95"/>` +
      `<circle cx="${cx - 2}" cy="63" r=".85" fill="#fff" opacity=".7"/>`;
    const closed = `<path d="M54,61 Q60,65 66,61 M74,61 Q80,65 86,61" stroke="${faceInk}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    if (opts.sleeping) s += `<g>${closed}</g>`;
    else {
      s += `<g class="eyes">${eye(60, 'eyeL')}${eye(80, 'eyeR')}</g>`;
      if (!opts.still) {
        s += `<g class="sleep-eyes">${closed}</g>`;
        s += `<g class="happy-eyes"><path d="M54,62 Q60,55 66,62 M74,62 Q80,55 86,62" stroke="${faceInk}" stroke-width="2.2" fill="none" stroke-linecap="round"/></g>`;
        s += `<g class="brows"><path d="M53,50 L66,54 M87,50 L74,54" stroke="${faceInk}" stroke-width="2.4" stroke-linecap="round"/></g>`;
        s += `<g class="heart-eyes"><path d="M60,65 C53,59.5 54.5,53.5 60,56.8 C65.5,53.5 67,59.5 60,65 Z M80,65 C73,59.5 74.5,53.5 80,56.8 C85.5,53.5 87,59.5 80,65 Z" fill="#E8435A" stroke="#9E2235" stroke-width=".7"/><circle cx="57.6" cy="58.6" r="1" fill="#fff" opacity=".8"/><circle cx="77.6" cy="58.6" r="1" fill="#fff" opacity=".8"/></g>`;
      }
    }
    const faceLine = k.dark && pat !== 'tuxedo' && pat !== 'bicolor' ? '#CFC4BC' : outline;
    s += `<path d="M66,68 Q70,66.6 74,68 Q72.5,71 70,72.5 Q67.5,71 66,68 Z" fill="url(#${p}-nose)" stroke="${shade(PINK, -0.35)}" stroke-width=".7"/>`;
    s += `<ellipse cx="68.6" cy="68.4" rx="1.2" ry=".6" fill="#fff" opacity=".7"/>`;
    s += `<path class="mouth" d="M70,72.5 Q67,77 63.5,75 M70,72.5 Q73,77 76.5,75" stroke="${faceLine}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`;
    if (!opts.still) {
      s += `<g class="mouth-open"><ellipse cx="70" cy="76.5" rx="4" ry="4.2" fill="#6E2533" stroke="${faceLine}" stroke-width="1"/><ellipse cx="70" cy="78.6" rx="2.4" ry="1.5" fill="${PINK}"/></g>`;
      s += `<g class="tongue"><path d="M67.6,74.5 Q70,81.5 72.4,74.5 Z" fill="#E9707F" stroke="#B9505F" stroke-width=".6"/></g>`;
    }
    const wc = k.dark ? '#EDE6DF' : faceLine;
    s += `<g class="whiskers" stroke="${wc}" stroke-width=".9" opacity="${k.dark ? 0.7 : 0.5}" stroke-linecap="round" fill="none"><path d="M56,70 Q45,66 34,66 M56,73 Q45,73 33,75 M57,75.5 Q47,78 37,82 M84,70 Q95,66 106,66 M84,73 Q95,73 107,75 M83,75.5 Q93,78 103,82"/></g>`;
    if (L.scar) s += `<path d="M84,48 L89,57 M83,53 L89,51" stroke="${mix(PINK, '#8A3B44', 0.4)}" stroke-width="1.5" stroke-linecap="round"/>`;
    if (L.bow) s += `<g transform="translate(56 38) rotate(-18)"><path d="M0,0 L-9,-6 Q-11,0 -9,6 Z M0,0 L9,-6 Q11,0 9,6 Z" fill="${L.collarColor}" stroke="${shade(L.collarColor, -0.35)}" stroke-width="1" stroke-linejoin="round"/><path d="M-7,-3 l3,2 M7,-3 l-3,2" stroke="#fff" stroke-width=".8" opacity=".5"/><circle r="2.6" fill="${shade(L.collarColor, -0.2)}"/></g>`;
    if (L.collar) {
      s += `<path d="M49,85 Q70,97 91,85" stroke="${shade(L.collarColor, -0.4)}" stroke-width="7.5" fill="none" stroke-linecap="round"/>`;
      s += `<path d="M49,85 Q70,97 91,85" stroke="${L.collarColor}" stroke-width="5.2" fill="none" stroke-linecap="round"/>`;
      s += `<path d="M51,84.5 Q70,95 89,84.5" stroke="#fff" stroke-width="1.2" fill="none" opacity=".4" stroke-linecap="round"/>`;
      if (L.bell) s += `<circle cx="70" cy="96" r="4.8" fill="#E7B84A" stroke="#9A7420" stroke-width="1.1"/><circle cx="68.5" cy="94.5" r="1.4" fill="#fff" opacity=".7"/><path d="M67.5,97.5 h5" stroke="#9A7420" stroke-width="1"/>`;
    }
    if (opts.halo) s += `<ellipse cx="70" cy="${opts.pose === 'hang' ? 28 : 24}" rx="15" ry="4" fill="none" stroke="#F3D27B" stroke-width="2.6" opacity=".95"/>`;
    s += `</g>`;
    return s;
  }

  // ---------- poses ----------
  function hangBody(k) {
    const { L, base, C, stripe, white, pat, rx, p } = k;
    const ry = { slim: 41, normal: 42, chonky: 45, fluffy: 43 }[L.body] || 42;
    let s = '';
    const tailD = L.tail === 'short' ? 'M78,150 C90,158 96,168 92,180' : 'M78,150 C100,162 110,186 98,214';
    const tailW = L.tail === 'fluffy' ? 17 : (L.tail === 'short' ? 10 : 9);
    s += `<g class="tail hang-tail">${limb(k, tailD, C.tail, tailW)}${stripe(tailD, tailW - 2)}`;
    if (pat === 'tuxedo' || pat === 'bicolor') s += `<circle cx="${L.tail === 'short' ? 92 : 98}" cy="${L.tail === 'short' ? 180 : 214}" r="${tailW / 2}" fill="${white}"/>`;
    s += `</g>`;
    const legL = 'M61,148 L58,180', legR = 'M79,148 L82,180';
    s += `<g class="legs"><g class="leg-l">${limb(k, legL, C.legs, 13)}${stripe(legL, 11)}${paw(k, 57, 184, 8.5, 6.5, C.feet)}</g>`;
    s += `<g class="leg-r">${limb(k, legR, C.legs, 13)}${stripe(legR, 11)}${paw(k, 83, 184, 8.5, 6.5, C.feet)}</g></g>`;
    const armL = 'M53,92 L62,16', armR = 'M87,92 L78,16';
    s += `<g class="arms"><g class="arm-l">${limb(k, armL, C.armL, 13)}${stripe(armL, 11)}${paw(k, 61, 13, 7.5, 7.5, C.paw, true)}</g>`;
    s += `<g class="arm-r">${limb(k, armR, C.armR, 13)}${stripe(armR, 11)}${paw(k, 79, 13, 7.5, 7.5, C.paw, true)}</g></g>`;
    s += `<g class="body">${fluffRing(k, 70, 118, rx, ry, 14)}<ellipse cx="70" cy="118" rx="${rx}" ry="${ry}" fill="${base}" stroke="${k.outline}" stroke-width="1.6"/>`;
    s += `<g clip-path="url(#${p}-body)">${bodyMarks(k, 70, 118, rx, ry)}<ellipse cx="70" cy="84" rx="24" ry="10" fill="url(#${p}-ao)"/></g></g>`;
    return { s, clip: `<ellipse cx="70" cy="118" rx="${rx}" ry="${ry}"/>` };
  }

  function sitBody(k) {
    const { L, base, C, stripe, white, pat, p } = k;
    const rx = { slim: 30, normal: 34, chonky: 42, fluffy: 37 }[L.body] || 34;
    const cy = 122, ry = 33;
    let s = '';
    const tailD = L.tail === 'short' ? 'M92,148 C104,152 112,146 112,138' : 'M90,150 C116,156 128,138 120,116';
    const tailW = L.tail === 'fluffy' ? 16 : (L.tail === 'short' ? 10 : 9);
    s += `<g class="tail sit-tail">${limb(k, tailD, C.tail, tailW)}${stripe(tailD, tailW - 2)}`;
    if (pat === 'tuxedo' || pat === 'bicolor') s += `<circle cx="${L.tail === 'short' ? 112 : 120}" cy="${L.tail === 'short' ? 138 : 116}" r="${tailW / 2}" fill="${white}"/>`;
    s += `</g>`;
    s += `<g class="body">${fluffRing(k, 70, cy, rx, ry, 16)}<ellipse cx="70" cy="${cy}" rx="${rx}" ry="${ry}" fill="${base}" stroke="${k.outline}" stroke-width="1.6"/>`;
    s += `<g clip-path="url(#${p}-body)">${bodyMarks(k, 70, cy, rx, ry)}`;
    // haunch lines give the sitting body volume
    s += `<path d="M${70 - rx + 4},${cy + 8} Q${70 - rx + 8},${cy - 14} ${70 - 13},${cy + 6}" stroke="#000" stroke-width="1.4" fill="none" opacity=".18"/>`;
    s += `<path d="M${70 + rx - 4},${cy + 8} Q${70 + rx - 8},${cy - 14} ${70 + 13},${cy + 6}" stroke="#000" stroke-width="1.4" fill="none" opacity=".18"/>`;
    s += `<ellipse cx="70" cy="${cy - ry + 6}" rx="22" ry="9" fill="url(#${p}-ao)"/></g></g>`;
    s += paw(k, 70 - rx + 6, 153, 11, 5.5, C.feet) + paw(k, 70 + rx - 6, 153, 11, 5.5, C.feet);
    const fl = 'M62,104 L62,146', fr = 'M78,104 L78,146';
    s += `<g class="fleg fleg-l">${limb(k, fl, C.armL, 12)}${stripe(fl, 10)}${paw(k, 61, 151, 7.5, 5.5, C.paw)}</g>`;
    s += `<g class="fleg fleg-r">${limb(k, fr, C.armR, 12)}${stripe(fr, 10)}${paw(k, 79, 151, 7.5, 5.5, C.paw)}</g>`;
    return { s, clip: `<ellipse cx="70" cy="${cy}" rx="${rx}" ry="${ry}"/>` };
  }

  // Drawn after the head in the sit pose: a paw raised to the mouth (grooming), hidden by default.
  function groomPaw(k) {
    const d = 'M80,104 Q86,90 74,80';
    return `<g class="groom-paw">${limb(k, d, k.C.armR, 12)}${paw(k, 72, 78, 7.5, 6.2, k.C.paw, true)}</g>`;
  }

  function loafBody(k) {
    const { L, base, C, stripe, p } = k;
    const rx = { slim: 44, normal: 48, chonky: 56, fluffy: 52 }[L.body] || 48;
    const cy = 96, ry = 21;
    let s = '';
    s += `<g class="body">${fluffRing(k, 70, cy, rx, ry, 18)}<ellipse cx="70" cy="${cy}" rx="${rx}" ry="${ry}" fill="${base}" stroke="${k.outline}" stroke-width="1.6"/>`;
    s += `<g clip-path="url(#${p}-body)">${bodyMarks(k, 70, cy, rx, ry, true)}<ellipse cx="70" cy="${cy - ry + 4}" rx="26" ry="8" fill="url(#${p}-ao)"/></g></g>`;
    const tailD = L.tail === 'short' ? `M${70 + rx - 6},104 C${70 + rx},114 ${70 + rx - 16},116 ${70 + rx - 24},114`
      : `M${70 + rx - 4},100 C${70 + rx + 8},116 ${70 + 20},118 ${70 + 4},115`;
    const tailW = L.tail === 'fluffy' ? 14 : 9;
    s += `<g class="tail loaf-tail">${limb(k, tailD, C.tail, tailW)}${stripe(tailD, tailW - 2)}</g>`;
    s += paw(k, 56, 112, 8, 5, C.paw) + paw(k, 84, 112, 8, 5, C.paw);
    return { s, clip: `<ellipse cx="70" cy="${cy}" rx="${rx}" ry="${ry}"/>` };
  }

  /**
   * opts: { id, pose: 'hang'|'sit'|'loaf', halo, still (no hidden CSS parts, for images), sleeping }
   */
  function svg(lookIn, opts) {
    const L = Object.assign(defaults(), lookIn || {});
    opts = Object.assign({ pose: 'hang' }, opts || {});
    const pose = POSES[opts.pose] ? opts.pose : 'hang';
    const p = 'c' + (opts.id || Math.random().toString(36).slice(2, 8)).replace(/[^a-z0-9]/gi, '') + pose[0];
    const k = kit(L, p);
    const body = pose === 'sit' ? sitBody(k) : pose === 'loaf' ? loafBody(k) : hangBody(k);
    let s = `<svg class="cat-svg pose-${pose}" viewBox="0 0 140 ${POSES[pose].h}" xmlns="http://www.w3.org/2000/svg" overflow="visible">`;
    s += defs(k, body.clip);
    s += body.s;
    s += head(k, Object.assign({}, opts, { pose }));
    if (pose === 'sit' && !opts.still) s += groomPaw(k);
    s += `</svg>`;
    return s;
  }

  global.CatArt = { svg, defaults, randomLook, OPTIONS, POSES, FUR_COLORS, EYE_COLORS, ACCENTS, shade, mix, esc };
})(typeof window !== 'undefined' ? window : globalThis);
