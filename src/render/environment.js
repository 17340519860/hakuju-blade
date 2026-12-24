import { ARENA, ACT_THEMES } from '../core/constants.js';
import { clamp, lerp, rand } from '../core/math.js';
import { drawVfxSprite } from './vfxAssets.js';

const ENV_PALETTES = {
  act1_sakura: {
    outerBgTop: '#e7ede4',
    outerBgBot: '#f5efe6',
    floorBase: '#f4efe6',
    floorAlt: '#eee7db',
    mortar: '#dfd5c5',
    pondDeep: '#b2d5db',
    pondShallow: '#cbe4e8',
    rail: '#d9534f',
    railDark: '#a83c39',
    railCap: '#d8b268',
    sunRay: 'rgba(255, 248, 224, 0.24)',
    shadowTone: '#cbc5b8'
  },
  act2_bamboo: {
    outerBgTop: '#d7e7da',
    outerBgBot: '#eaf3ea',
    floorBase: '#eef4ec',
    floorAlt: '#e4ede2',
    mortar: '#cbd8ca',
    pondDeep: '#9dc4bf',
    pondShallow: '#c2ded9',
    rail: '#6d5c48',
    railDark: '#4d4032',
    railCap: '#9ab89c',
    sunRay: 'rgba(235, 250, 228, 0.24)',
    shadowTone: '#b8d4c4'
  },
  act3_jade: {
    outerBgTop: '#cfe6f7',
    outerBgBot: '#f2f7fc',
    floorBase: '#f6f8fb',
    floorAlt: '#edf2f7',
    mortar: '#dce4ee',
    gold: '#d8b268',
    goldSoft: 'rgba(216, 178, 104, 0.36)',
    rail: '#eef2f6',
    railDark: '#c6d1de',
    railCap: '#d8b268',
    sunRay: 'rgba(255, 246, 212, 0.28)',
    shadowTone: '#c3d5e6'
  }
};

// Shallow reflective courtyard puddles placed in mid-arena sightlines (low contrast, high elegance)
const SAKURA_PUDDLES = [
  { x: 382, y: 292, rx: 66, ry: 28, rot: -0.14 },
  { x: 984, y: 528, rx: 74, ry: 30, rot: 0.12 },
  { x: 326, y: 590, rx: 52, ry: 22, rot: 0.06 }
];

function mergeEnvPalette(themeId) {
  const base = ENV_PALETTES[themeId] || ENV_PALETTES.act1_sakura;
  const ext = ACT_THEMES && ACT_THEMES[themeId] ? ACT_THEMES[themeId] : null;
  if (!ext) return base;
  return {
    ...base,
    floorBase: ext.floorBase || ext.groundColor || ext.groundBase || base.floorBase,
    mortar: ext.mortarColor || ext.tileLine || base.mortar,
    pondShallow: ext.waterColor || ext.waterBase || base.pondShallow,
    rail: ext.railingColor || ext.railColor || base.rail,
    gold: ext.goldColor || base.gold
  };
}

function drawEnvRoundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export class EnvironmentRenderer {
  constructor() {
    this.themeId = 'act1_sakura';
    this.swayPhase = 0;
    this.cloudScroll = 0;
    this.tileCanvas = null;
    this.koiList = [];
    this.ripples = [];
    this.dynamicRipples = [];
    this.clouds = [];
    this.bambooStalks = [];
    this.motes = [];
    this.dappledSpots = [];
    this._puddleAutoTimer = 0;

    this._initAmbientEntities();
    this.setTheme('act1_sakura');
  }

  _initAmbientEntities() {
    // Sunlit shallow koi pond fish (for act1_sakura)
    this.koiList = [
      { cx: 338, cy: 69, rx: 145, ry: 16, speed: 0.34, phase: 0.0, size: 14.5, body: '#f8fafc', spots: ['#e04f3d', '#e88a35'] },
      { cx: 365, cy: 71, rx: 120, ry: 14, speed: -0.28, phase: 2.1, size: 13.0, body: '#f7a44a', spots: ['#fffaf0', '#dc4a3d'] },
      { cx: 1022, cy: 69, rx: 142, ry: 16, speed: 0.31, phase: 4.3, size: 14.0, body: '#fffaf4', spots: ['#d93e3e', '#2f3542'] },
      { cx: 995, cy: 68, rx: 112, ry: 13, speed: -0.36, phase: 1.0, size: 12.2, body: '#e85d3f', spots: ['#fffdf8'] }
    ];

    this.ripples = [
      { x: 260, y: 69, r: 8, maxR: 42, speed: 18 },
      { x: 430, y: 68, r: 22, maxR: 38, speed: 15 },
      { x: 960, y: 68, r: 12, maxR: 42, speed: 17 },
      { x: 1090, y: 72, r: 28, maxR: 38, speed: 14 }
    ];

    // Parallax cloud banks for act3_jade cloud sea
    this.clouds = [];
    for (let layer = 0; layer < 3; layer++) {
      const count = 9 + layer * 3;
      for (let i = 0; i < count; i++) {
        this.clouds.push({
          layer,
          x: rand(-420, ARENA.W + 420),
          y: rand(-260, ARENA.H + 260),
          rx: rand(120, 240) * (1 - layer * 0.16),
          ry: rand(52, 108) * (1 - layer * 0.16),
          speed: (layer + 1) * 9.5 + rand(-3, 5)
        });
      }
    }

    // Parallax bamboo border stalks for act2_bamboo
    this.bambooStalks = [];
    for (let i = 0; i < 34; i++) {
      const side = i % 2 === 0 ? 'top' : (i % 4 === 1 ? 'left' : 'right');
      let x = rand(-180, ARENA.W + 180);
      let y = rand(-160, 22);
      if (side === 'left') {
        x = rand(-180, 12);
        y = rand(-80, ARENA.H + 80);
      } else if (side === 'right') {
        x = rand(ARENA.W - 12, ARENA.W + 180);
        y = rand(-80, ARENA.H + 80);
      }
      this.bambooStalks.push({
        x,
        y,
        thickness: rand(10, 22),
        depth: rand(0.45, 1.0),
        phase: rand(0, Math.PI * 2),
        hueShift: rand(-10, 12)
      });
    }

    // Komorebi dappled warm sunlight spots drifting softly in central courtyard
    this.dappledSpots = [];
    for (let i = 0; i < 20; i++) {
      this.dappledSpots.push({
        x: rand(140, ARENA.W - 140),
        y: rand(120, ARENA.H - 120),
        rx: rand(22, 54),
        ry: rand(13, 30),
        phase: rand(0, Math.PI * 2),
        speed: rand(0.5, 1.2)
      });
    }

    // Subtle sunlit pollen / jade firefly motes
    this.motes = [];
    for (let i = 0; i < 36; i++) {
      this.motes.push({
        x: rand(0, ARENA.W),
        y: rand(0, ARENA.H),
        r: rand(1.5, 3.6),
        phase: rand(0, Math.PI * 2),
        speed: rand(0.6, 1.6),
        sparkle: i % 5 === 0
      });
    }
  }

  /**
   * Optional interaction hook: spawn an expanding water ripple when footsteps or slashes
   * sweep across shallow courtyard puddles or bamboo streams.
   */
  addWaterRipple(x, y, strength = 1) {
    const s = clamp(strength, 0.35, 2.2);
    this.dynamicRipples.push({
      x,
      y,
      r: 4,
      maxR: 28 + s * 22,
      speed: 28 + s * 16,
      alpha: 0.42 + s * 0.14
    });
    if (this.dynamicRipples.length > 24) {
      this.dynamicRipples.shift();
    }
  }

  setTheme(themeId) {
    this.themeId = ENV_PALETTES[themeId] ? themeId : 'act1_sakura';
    this._rebuildTileCache();
  }

  _rebuildTileCache() {
    if (typeof document === 'undefined') {
      this.tileCanvas = null;
      return;
    }
    const c = document.createElement('canvas');
    c.width = ARENA.W;
    c.height = ARENA.H;
    const g = c.getContext('2d');
    if (!g) {
      this.tileCanvas = null;
      return;
    }

    const pal = mergeEnvPalette(this.themeId);
    g.fillStyle = pal.floorBase;
    g.fillRect(0, 0, ARENA.W, ARENA.H);

    // Pseudo-random deterministic noise helper for stone craft
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    if (this.themeId === 'act1_sakura') {
      // Warm ivory sandstone courtyard slabs with weathered hairline cracks & watercolor grain
      const tileW = 85;
      const tileH = 68;
      for (let row = 0; row * tileH < ARENA.H; row++) {
        const xOffset = (row % 2) * (tileW * 0.5);
        for (let col = -1; col * tileW < ARENA.W + tileW; col++) {
          const x = col * tileW + xOffset;
          const y = row * tileH;
          const tone = nextRand();
          g.fillStyle = tone < 0.35 ? '#f1eae0' : (tone < 0.72 ? '#f5f0e7' : '#ebe3d6');
          g.fillRect(x + 1.5, y + 1.5, tileW - 3, tileH - 3);
          g.strokeStyle = pal.mortar;
          g.lineWidth = 2.0;
          g.strokeRect(x + 1, y + 1, tileW - 2, tileH - 2);

          // Delicate sunlit bevel highlight
          g.strokeStyle = 'rgba(255, 253, 248, 0.62)';
          g.lineWidth = 1.0;
          g.beginPath();
          g.moveTo(x + 3, y + tileH - 4);
          g.lineTo(x + 3, y + 3);
          g.lineTo(x + tileW - 4, y + 3);
          g.stroke();

          // Weathered micro-cracks on select flagstones for handcrafted richness
          if (nextRand() < 0.24) {
            const cx0 = x + 14 + nextRand() * (tileW - 28);
            const cy0 = y + 12 + nextRand() * (tileH - 24);
            g.strokeStyle = 'rgba(136, 122, 106, 0.20)';
            g.lineWidth = 0.9;
            g.beginPath();
            g.moveTo(cx0, cy0);
            g.lineTo(cx0 + (nextRand() - 0.5) * 26, cy0 + (nextRand() - 0.5) * 18);
            g.lineTo(cx0 + (nextRand() - 0.5) * 34, cy0 + (nextRand() - 0.5) * 26);
            g.stroke();
          }

          // Edge moss speckles creeping between joints
          const edgeDist = Math.min(x, y, ARENA.W - x, ARENA.H - y);
          if ((edgeDist < 145 && nextRand() < 0.45) || (nextRand() < 0.08)) {
            g.fillStyle = 'rgba(128, 166, 122, 0.21)';
            g.beginPath();
            g.arc(x + 5 + nextRand() * 14, y + 5 + nextRand() * 10, 3.5 + nextRand() * 6.8, 0, Math.PI * 2);
            g.fill();
          }
        }
      }

      // Cross ceremonial walkway & carved stepping stones (tobi-ishi)
      g.fillStyle = 'rgba(232, 224, 210, 0.62)';
      g.fillRect(ARENA.W * 0.5 - 66, 0, 132, ARENA.H);
      g.fillRect(0, ARENA.H * 0.5 - 58, ARENA.W, 116);
      g.strokeStyle = 'rgba(182, 168, 148, 0.34)';
      g.lineWidth = 2.0;
      g.strokeRect(ARENA.W * 0.5 - 66, -2, 132, ARENA.H + 4);
      g.strokeRect(-2, ARENA.H * 0.5 - 58, ARENA.W + 4, 116);

      // Garden stepping stones leading diagonally toward side shrines
      const steppingStones = [
        [200, 220, 28, 18], [248, 250, 22, 16], [1160, 228, 26, 17], [1110, 260, 21, 15],
        [192, 622, 27, 17], [242, 648, 21, 15], [1152, 626, 26, 17], [1096, 650, 22, 16]
      ];
      for (const [sx, sy, rx, ry] of steppingStones) {
        g.fillStyle = '#ddd4c5';
        g.strokeStyle = '#bfb4a2';
        g.lineWidth = 1.6;
        g.beginPath();
        g.ellipse(sx, sy, rx, ry, nextRand() * 0.4 - 0.2, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }

      // Central carved Sakura Stone Medallion Terrace with gold-inlay trim
      const cx = ARENA.W * 0.5;
      const cy = ARENA.H * 0.5;
      g.save();
      g.translate(cx, cy);
      // Outer stepped plinth edge
      g.fillStyle = 'rgba(222, 212, 196, 0.45)';
      g.beginPath();
      g.arc(0, 0, 198, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(182, 162, 138, 0.46)';
      g.lineWidth = 3.6;
      g.stroke();
      // Subtle inlaid gold ring
      g.strokeStyle = 'rgba(216, 178, 104, 0.36)';
      g.lineWidth = 1.8;
      g.beginPath();
      g.arc(0, 0, 176, 0, Math.PI * 2);
      g.stroke();
      // Radial flagstone joints inside ring
      g.strokeStyle = 'rgba(188, 172, 152, 0.30)';
      g.lineWidth = 1.5;
      for (let i = 0; i < 16; i++) {
        const a = (Math.PI * 2 * i) / 16;
        g.beginPath();
        g.moveTo(Math.cos(a) * 124, Math.sin(a) * 124);
        g.lineTo(Math.cos(a) * 196, Math.sin(a) * 196);
        g.stroke();
      }
      // Inner carved sakura relief
      g.strokeStyle = 'rgba(196, 174, 152, 0.46)';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(0, 0, 124, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = 'rgba(218, 148, 168, 0.28)';
      g.lineWidth = 11;
      g.beginPath();
      g.arc(0, 0, 108, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = 'rgba(232, 164, 184, 0.20)';
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI * 0.5 + (Math.PI * 2 * i) / 5;
        g.save();
        g.rotate(a);
        g.beginPath();
        g.moveTo(0, -16);
        g.bezierCurveTo(30, -34, 28, -80, 0, -86);
        g.bezierCurveTo(-28, -80, -30, -34, 0, -16);
        g.closePath();
        g.fill();
        g.strokeStyle = 'rgba(216, 178, 104, 0.28)';
        g.lineWidth = 1.2;
        g.stroke();
        g.restore();
      }
      // Center gold crest medallion dot
      g.fillStyle = 'rgba(216, 178, 104, 0.34)';
      g.beginPath();
      g.arc(0, 0, 12, 0, Math.PI * 2);
      g.fill();
      g.restore();

      // Side courtyard atmospheric props baked subtly into edge margins:
      // Ema wooden prayer-plaque rack (west wall edge)
      g.save();
      g.translate(68, 250);
      g.fillStyle = 'rgba(130, 98, 72, 0.38)';
      g.fillRect(-10, -48, 6, 96);
      g.fillRect(6, -48, 6, 96);
      g.fillStyle = '#c89b6e';
      g.strokeStyle = '#6f4e32';
      g.lineWidth = 1.5;
      g.fillRect(-12, -52, 26, 8);
      g.strokeRect(-12, -52, 26, 8);
      for (let i = 0; i < 5; i++) {
        g.fillStyle = i % 2 === 0 ? '#f6e7c8' : '#edd5b4';
        g.fillRect(-6, -38 + i * 16, 12, 11);
        g.strokeStyle = '#c94c4c';
        g.lineWidth = 0.9;
        g.strokeRect(-6, -38 + i * 16, 12, 11);
      }
      g.restore();

      // Wooden bokuto sword rack (east wall edge)
      g.save();
      g.translate(ARENA.W - 68, 250);
      g.fillStyle = '#6f523a';
      g.fillRect(-8, -42, 16, 84);
      g.strokeStyle = '#3f2e1f';
      g.lineWidth = 1.4;
      g.strokeRect(-8, -42, 16, 84);
      for (let i = 0; i < 3; i++) {
        g.strokeStyle = '#d4bc8e';
        g.lineWidth = 3.2;
        g.beginPath();
        g.moveTo(-2, -30 + i * 24);
        g.lineTo(-2, -16 + i * 24);
        g.stroke();
      }
      g.restore();

      // Vermilion Torii pillar bases & soft morning shadows flanking north gate
      for (const tx of [ARENA.W * 0.5 - 92, ARENA.W * 0.5 + 92]) {
        g.fillStyle = 'rgba(72, 62, 58, 0.14)';
        g.beginPath();
        g.ellipse(tx + 24, 52, 26, 16, 0.25, 0, Math.PI * 2);
        g.fill();

        g.fillStyle = '#525256';
        g.beginPath();
        g.arc(tx, 30, 18, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#d0423e';
        g.strokeStyle = '#7f2422';
        g.lineWidth = 2.0;
        g.beginPath();
        g.arc(tx, 28, 13.5, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    } else if (this.themeId === 'act2_bamboo') {
      // Celadon zen flagstones + raked white-jade gravel wave bands + inlaid moss stone steps
      const grad = g.createRadialGradient(ARENA.W * 0.5, ARENA.H * 0.5, 120, ARENA.W * 0.5, ARENA.H * 0.5, 760);
      grad.addColorStop(0, '#f0f6ee');
      grad.addColorStop(1, '#e1ece0');
      g.fillStyle = grad;
      g.fillRect(0, 0, ARENA.W, ARENA.H);

      // Raked white-jade gravel framing strip with gentle sinusoidal zen comb waves
      g.fillStyle = '#edf3ec';
      g.fillRect(24, 24, ARENA.W - 48, ARENA.H - 48);
      g.strokeStyle = 'rgba(156, 180, 160, 0.36)';
      g.lineWidth = 1.4;
      for (let i = 0; i < 6; i++) {
        const m = 30 + i * 7;
        g.strokeRect(m, m, ARENA.W - m * 2, ARENA.H - m * 2);
      }

      // Main celadon fitted terrace slabs with mossy joints & subtle cracks
      const tw = 96;
      const th = 76;
      for (let y = 72; y < ARENA.H - 72; y += th) {
        const xOff = (Math.floor(y / th) % 2) * (tw * 0.5);
        for (let x = 72 - xOff; x < ARENA.W - 72; x += tw) {
          const sx = Math.max(72, x);
          const sw = Math.min(ARENA.W - 72, x + tw) - sx;
          if (sw < 12) continue;
          const sh = Math.min(ARENA.H - 72, y + th) - y;
          const n = nextRand();
          g.fillStyle = n < 0.35 ? '#e7f0e6' : (n < 0.72 ? '#eef4ec' : '#dfe9de');
          g.fillRect(sx + 2, y + 2, sw - 4, sh - 4);
          g.strokeStyle = '#c5d6c7';
          g.lineWidth = 2.0;
          g.strokeRect(sx + 1, y + 1, sw - 2, sh - 2);
          if (n < 0.30) {
            g.fillStyle = 'rgba(104, 158, 114, 0.22)';
            g.beginPath();
            g.arc(sx + 7, y + 7, 7 + nextRand() * 8, 0, Math.PI * 2);
            g.fill();
          }
        }
      }

      // Concentric raked gravel zen circle around mid courtyard
      const cx = ARENA.W * 0.5;
      const cy = ARENA.H * 0.5;
      g.save();
      g.translate(cx, cy);
      for (let r = 136; r <= 184; r += 12) {
        g.strokeStyle = r === 136 ? 'rgba(92, 144, 112, 0.34)' : 'rgba(148, 178, 156, 0.26)';
        g.lineWidth = r === 136 ? 3.2 : 1.4;
        g.beginPath();
        g.arc(0, 0, r, 0, Math.PI * 2);
        g.stroke();
      }
      // Central bamboo-joint emblem
      g.strokeStyle = 'rgba(84, 142, 108, 0.34)';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(0, 0, 114, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(0, 0, 92, 0, Math.PI * 2);
      g.stroke();
      // Subtle stylized bamboo leaf engravings
      g.fillStyle = 'rgba(98, 152, 116, 0.16)';
      for (let i = 0; i < 4; i++) {
        g.save();
        g.rotate(i * Math.PI * 0.5 + 0.35);
        g.beginPath();
        g.ellipse(54, 0, 32, 7.5, 0.15, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      g.restore();

      // Stone Tsukubai basin & bamboo shishi-odoshi accents at left & right alcoves
      for (const side of [-1, 1]) {
        const bx = side < 0 ? 88 : ARENA.W - 88;
        const by = 160;
        g.fillStyle = '#adb8ad';
        g.strokeStyle = '#5e6d5f';
        g.lineWidth = 2.0;
        g.beginPath();
        g.arc(bx, by, 22, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = '#a8d1cb';
        g.beginPath();
        g.arc(bx, by, 14, 0, Math.PI * 2);
        g.fill();
        // Bamboo spout pipe
        g.strokeStyle = '#6f9b6e';
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(bx + side * 26, by - 12);
        g.lineTo(bx + side * 4, by - 2);
        g.stroke();
      }
    } else {
      // Act 3: Octagonal star-track white jade ceremonial altar with champagne-gold sundial steps
      const grad = g.createRadialGradient(ARENA.W * 0.5, ARENA.H * 0.45, 90, ARENA.W * 0.5, ARENA.H * 0.5, 780);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.55, '#f6f8fb');
      grad.addColorStop(1, '#e8eff6');
      g.fillStyle = grad;
      g.fillRect(0, 0, ARENA.W, ARENA.H);

      // Large honed white jade slab grid with gold corner inlays
      const jSize = 113;
      for (let x = 0; x < ARENA.W; x += jSize) {
        for (let y = 0; y < ARENA.H; y += jSize) {
          const n = nextRand();
          g.fillStyle = n < 0.5 ? 'rgba(255, 255, 255, 0.48)' : 'rgba(232, 240, 248, 0.45)';
          g.fillRect(x + 2, y + 2, jSize - 4, jSize - 4);
          g.strokeStyle = pal.mortar;
          g.lineWidth = 1.8;
          g.strokeRect(x + 1, y + 1, jSize - 2, jSize - 2);
          // Delicate gold foil corner stud at intersections
          g.fillStyle = 'rgba(216, 178, 104, 0.34)';
          g.fillRect(x - 2, y - 2, 4, 4);
        }
      }

      // Stepped white-jade border dais illusion
      g.strokeStyle = 'rgba(216, 178, 104, 0.44)';
      g.lineWidth = 2.6;
      g.strokeRect(48, 48, ARENA.W - 96, ARENA.H - 96);
      g.strokeStyle = 'rgba(182, 200, 222, 0.48)';
      g.lineWidth = 2.0;
      g.strokeRect(66, 66, ARENA.W - 132, ARENA.H - 132);

      // Octagonal star-track gilded sundial dais
      const cx = ARENA.W * 0.5;
      const cy = ARENA.H * 0.5;
      g.save();
      g.translate(cx, cy);
      // Outer octagonal carved jade bevel
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = Math.PI * 0.125 + (Math.PI * 2 * i) / 8;
        const px = Math.cos(a) * 320;
        const py = Math.sin(a) * 320;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.fillStyle = 'rgba(244, 248, 253, 0.6)';
      g.fill();
      g.strokeStyle = 'rgba(216, 178, 104, 0.52)';
      g.lineWidth = 4.0;
      g.stroke();

      g.strokeStyle = 'rgba(216, 178, 104, 0.48)';
      g.lineWidth = 3.2;
      g.beginPath(); g.arc(0, 0, 285, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 2.0;
      g.beginPath(); g.arc(0, 0, 258, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(0, 0, 152, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(0, 0, 72, 0, Math.PI * 2); g.stroke();

      // 12-hour sundial radial lines
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        g.strokeStyle = i % 3 === 0 ? 'rgba(216, 178, 104, 0.58)' : 'rgba(216, 178, 104, 0.30)';
        g.lineWidth = i % 3 === 0 ? 2.6 : 1.4;
        g.beginPath();
        g.moveTo(Math.cos(a) * 72, Math.sin(a) * 72);
        g.lineTo(Math.cos(a) * 285, Math.sin(a) * 285);
        g.stroke();

        g.beginPath();
        g.moveTo(Math.cos(a) * 258, Math.sin(a) * 258);
        g.lineTo(Math.cos(a) * 272, Math.sin(a) * 272);
        g.stroke();
      }

      // Inscribed 8-point celestial star polygon
      g.strokeStyle = 'rgba(130, 168, 206, 0.36)';
      g.lineWidth = 2.2;
      for (let offset = 0; offset < 2; offset++) {
        g.beginPath();
        for (let i = 0; i <= 4; i++) {
          const a = offset * (Math.PI * 0.25) + (i * Math.PI * 0.5);
          const px = Math.cos(a) * 258;
          const py = Math.sin(a) * 258;
          if (i === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.stroke();
      }
      g.restore();
    }

    // Subtle light watercolor paper grain speckles across entire floor
    for (let i = 0; i < 360; i++) {
      g.fillStyle = nextRand() < 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(120,128,132,0.045)';
      g.beginPath();
      g.arc(nextRand() * ARENA.W, nextRand() * ARENA.H, 1.2 + nextRand() * 3.8, 0, Math.PI * 2);
      g.fill();
    }

    this.tileCanvas = c;
  }

  update(dt, timeSec) {
    const safeDt = clamp(dt || 0.016, 0, 0.06);
    this.swayPhase = timeSec || (this.swayPhase + safeDt);
    this.cloudScroll += safeDt * 10;

    // Update koi pond ripples
    for (let i = 0; i < this.ripples.length; i++) {
      const rp = this.ripples[i];
      rp.r += rp.speed * safeDt;
      if (rp.r >= rp.maxR) {
        rp.r = 4;
      }
    }

    // Gentle periodic rain/petal ripples on sakura courtyard puddles
    this._puddleAutoTimer += safeDt;
    if (this._puddleAutoTimer >= 1.35 && this.themeId === 'act1_sakura') {
      this._puddleAutoTimer = 0;
      const p = SAKURA_PUDDLES[Math.floor(Math.random() * SAKURA_PUDDLES.length)];
      this.addWaterRipple(p.x + rand(-p.rx * 0.45, p.rx * 0.45), p.y + rand(-p.ry * 0.45, p.ry * 0.45), 0.72);
    }

    // Update interactive water ripples
    for (let i = this.dynamicRipples.length - 1; i >= 0; i--) {
      const dr = this.dynamicRipples[i];
      dr.r += dr.speed * safeDt;
      if (dr.r >= dr.maxR) {
        this.dynamicRipples.splice(i, 1);
      }
    }

    // Scroll cloud sea layers
    for (let i = 0; i < this.clouds.length; i++) {
      const cl = this.clouds[i];
      cl.x += cl.speed * safeDt;
      if (cl.x > ARENA.W + 520) {
        cl.x = -520;
      }
    }
  }

  _drawKoiFish(ctx, koi, timeSec) {
    const ang = timeSec * koi.speed + koi.phase;
    const x = koi.cx + Math.cos(ang) * koi.rx;
    const y = koi.cy + Math.sin(ang) * koi.ry;
    const vx = -Math.sin(ang) * koi.rx * koi.speed;
    const vy = Math.cos(ang) * koi.ry * koi.speed;
    const heading = Math.atan2(vy, vx);
    const wiggle = Math.sin(timeSec * 8 + koi.phase) * 0.22;
    const s = koi.size;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);

    ctx.fillStyle = 'rgba(72, 118, 130, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, 7, s * 1.15, s * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(s * 0.15, -s * 0.48, s * 0.42, s * 0.18, -0.5, 0, Math.PI * 2);
    ctx.ellipse(s * 0.15, s * 0.48, s * 0.42, s * 0.18, 0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(-s * 0.75, 0);
    ctx.rotate(wiggle);
    ctx.fillStyle = koi.body;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-s * 0.78, -s * 0.46);
    ctx.quadraticCurveTo(-s * 0.45, 0, -s * 0.78, s * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = koi.body;
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.96, s * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < koi.spots.length; i++) {
      ctx.fillStyle = koi.spots[i];
      ctx.beginPath();
      ctx.ellipse(s * (0.28 - i * 0.42), (i % 2 === 0 ? -1 : 1) * s * 0.08, s * 0.28, s * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawSakuraPondsAndRailings(ctx, pal, timeSec) {
    // 1. Mid-courtyard mirror-shallow rainwater puddles reflecting pale sky & blossoms
    for (let i = 0; i < SAKURA_PUDDLES.length; i++) {
      const pd = SAKURA_PUDDLES[i];
      ctx.save();
      ctx.translate(pd.x, pd.y);
      ctx.rotate(pd.rot);
      const wg = ctx.createLinearGradient(-pd.rx, -pd.ry, pd.rx, pd.ry);
      wg.addColorStop(0, 'rgba(182, 218, 232, 0.34)');
      wg.addColorStop(0.55, 'rgba(218, 238, 246, 0.28)');
      wg.addColorStop(1, 'rgba(255, 224, 236, 0.26)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.ellipse(0, 0, pd.rx, pd.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(176, 198, 208, 0.30)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Subtle diagonal sky specular highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
      ctx.beginPath();
      ctx.ellipse(-pd.rx * 0.22, -pd.ry * 0.24, pd.rx * 0.38, pd.ry * 0.24, -0.25, 0, Math.PI * 2);
      ctx.fill();

      // Tiny floating sakura petals on puddle surface
      ctx.fillStyle = 'rgba(249, 174, 202, 0.72)';
      ctx.beginPath();
      ctx.ellipse(pd.rx * 0.28 + Math.sin(timeSec * 0.8 + i) * 3, pd.ry * 0.12, 4.2, 2.4, 0.4 + i, 0, Math.PI * 2);
      ctx.ellipse(-pd.rx * 0.36, pd.ry * 0.28, 3.6, 2.1, -0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Dynamic expanding white water ripples inside courtyard puddles
    for (let i = 0; i < this.dynamicRipples.length; i++) {
      const dr = this.dynamicRipples[i];
      const a = (1 - dr.r / dr.maxR) * dr.alpha;
      if (a <= 0.01) continue;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${a})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(dr.x, dr.y, dr.r, dr.r * 0.46, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Two sunlit shallow koi pond basins tucked along northern edge
    const drawPond = (x, y, w, h) => {
      ctx.save();
      drawEnvRoundedRect(ctx, x - 8, y - 8, w + 16, h + 16, 26);
      ctx.fillStyle = '#ddd4c4';
      ctx.fill();
      ctx.strokeStyle = '#b9ae9b';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      drawEnvRoundedRect(ctx, x, y, w, h, 20);
      const waterGrad = ctx.createLinearGradient(x, y, x, y + h);
      waterGrad.addColorStop(0, pal.pondDeep);
      waterGrad.addColorStop(1, pal.pondShallow);
      ctx.fillStyle = waterGrad;
      ctx.fill();
      ctx.clip();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      for (let px = x + 28; px < x + w - 20; px += 52) {
        ctx.beginPath();
        ctx.ellipse(px, y + h * 0.65 + Math.sin(px) * 10, 14, 7, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = 0; i < this.koiList.length; i++) {
        const k = this.koiList[i];
        if (k.cx >= x && k.cx <= x + w) this._drawKoiFish(ctx, k, timeSec);
      }

      for (let i = 0; i < this.ripples.length; i++) {
        const rp = this.ripples[i];
        if (rp.x < x || rp.x > x + w) continue;
        const a = (1 - rp.r / rp.maxR) * 0.45;
        ctx.strokeStyle = `rgba(255, 255, 255, ${a})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.44, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const drawLily = (lx, ly, r, hasFlower) => {
        ctx.save();
        ctx.translate(lx, ly);
        ctx.fillStyle = '#75a87a';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r, 0.35, Math.PI * 2 - 0.15);
        ctx.closePath();
        ctx.fill();
        if (hasFlower) {
          ctx.fillStyle = '#ffd6e5';
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI * 2 * i) / 6;
            ctx.beginPath();
            ctx.ellipse(Math.cos(a) * 5, Math.sin(a) * 5, 5, 2.5, a, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#f2c14e';
          ctx.beginPath();
          ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      };
      drawLily(x + 65, y + 36, 16, true);
      drawLily(x + 92, y + 54, 12, false);
      drawLily(x + w - 72, y + 40, 15, true);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.beginPath();
      ctx.moveTo(x + 40, y);
      ctx.lineTo(x + 120, y);
      ctx.lineTo(x + 70, y + h);
      ctx.lineTo(x - 10, y + h);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    };

    drawPond(128, 34, 420, 70);
    drawPond(812, 34, 420, 70);

    // 3. Soft swaying sakura canopy Komorebi shadows across the sunlit courtyard
    ctx.save();
    const sway = Math.sin(timeSec * 0.75) * 18;
    const canopyShadows = [
      { x: 185 + sway, y: 245, r: 96 },
      { x: 265 + sway * 0.8, y: 315, r: 68 },
      { x: 1180 - sway, y: 235, r: 108 },
      { x: 1095 - sway * 0.7, y: 300, r: 66 },
      { x: 1150 + sway * 0.6, y: 660, r: 88 }
    ];
    ctx.fillStyle = 'rgba(136, 114, 118, 0.065)';
    for (const cs of canopyShadows) {
      ctx.beginPath();
      ctx.arc(cs.x, cs.y, cs.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 4. Vermilion railings with brass giboshi caps & warm CC0 glow lanterns
    this._drawPerimeterRailings(ctx, pal, true, timeSec);
  }

  _drawBambooTerraceFeatures(ctx, pal, timeSec) {
    // 1. Northern clear stone water trough (tsukubai stream)
    const drawStreamChannel = (x, y, w, h, vertical = false) => {
      ctx.save();
      drawEnvRoundedRect(ctx, x - 5, y - 5, w + 10, h + 10, 9);
      ctx.fillStyle = '#b9c4b8';
      ctx.fill();
      ctx.strokeStyle = '#6f7e70';
      ctx.lineWidth = 2;
      ctx.stroke();

      drawEnvRoundedRect(ctx, x, y, w, h, 5);
      ctx.fillStyle = pal.pondShallow;
      ctx.fill();
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.56)';
      ctx.lineWidth = 2.0;
      if (vertical) {
        for (let i = 0; i < 6; i++) {
          const ly = y + ((timeSec * 42 + i * 115) % (h + 60)) - 30;
          ctx.beginPath();
          ctx.moveTo(x + 8 + (i % 2) * 8, ly);
          ctx.lineTo(x + 8 + (i % 2) * 8, ly + 36);
          ctx.stroke();
        }
      } else {
        for (let i = 0; i < 6; i++) {
          const lx = x + ((timeSec * 48 + i * 165) % (w + 80)) - 40;
          ctx.beginPath();
          ctx.moveTo(lx, y + 11 + (i % 3) * 9);
          ctx.lineTo(lx + 42, y + 11 + (i % 3) * 9);
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    drawStreamChannel(260, 42, ARENA.W - 520, 40, false);
    // Flanking lateral bamboo aqueduct strips creating lush mid-arena framing
    drawStreamChannel(42, 220, 26, ARENA.H - 440, true);
    drawStreamChannel(ARENA.W - 68, 220, 26, ARENA.H - 440, true);

    // 2. Dynamic ripples inside streams
    for (let i = 0; i < this.dynamicRipples.length; i++) {
      const dr = this.dynamicRipples[i];
      const a = (1 - dr.r / dr.maxR) * dr.alpha;
      if (a <= 0.01) continue;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${a})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(dr.x, dr.y, dr.r, dr.r * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Swaying bamboo stalk shadows across the pale celadon courtyard
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, ARENA.W, ARENA.H);
    ctx.clip();
    const sway = Math.sin(timeSec * 0.9) * 28 + Math.sin(timeSec * 1.7) * 10;
    ctx.fillStyle = 'rgba(84, 128, 104, 0.085)';
    ctx.strokeStyle = 'rgba(84, 128, 104, 0.095)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const bx = 90 + i * 210;
      const topShift = sway * (0.7 + (i % 3) * 0.25);
      ctx.lineWidth = 18 + (i % 3) * 6;
      ctx.beginPath();
      ctx.moveTo(bx + 260, -40);
      ctx.quadraticCurveTo(bx + 80 + topShift * 0.6, ARENA.H * 0.45, bx - 120 + topShift, ARENA.H + 40);
      ctx.stroke();
      for (let k = 0; k < 5; k++) {
        const t = 0.16 + k * 0.18;
        const lx = lerp(bx + 260, bx - 120 + topShift, t);
        const ly = lerp(-40, ARENA.H + 40, t);
        const lSway = Math.sin(timeSec * 1.5 + i + k) * 0.12;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(0.5 + lSway);
        for (let f = -2; f <= 2; f++) {
          ctx.save();
          ctx.rotate(f * 0.34);
          ctx.beginPath();
          ctx.ellipse(26, 0, 28, 5.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    }

    // 4. Warm golden dappled sunlight flecks (Komorebi) between swaying bamboo fronds
    for (let i = 0; i < this.dappledSpots.length; i++) {
      const ds = this.dappledSpots[i];
      const pulse = 0.12 + Math.sin(timeSec * ds.speed + ds.phase) * 0.06;
      ctx.fillStyle = `rgba(255, 250, 214, ${pulse})`;
      ctx.beginPath();
      ctx.ellipse(
        ds.x + Math.sin(timeSec * 0.7 + ds.phase) * 14,
        ds.y + Math.cos(timeSec * 0.6 + ds.phase) * 8,
        ds.rx,
        ds.ry,
        -0.32,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();

    this._drawPerimeterRailings(ctx, pal, false, timeSec);
  }

  _drawJadeAltarDetails(ctx, pal, timeSec) {
    const cx = ARENA.W * 0.5;
    const cy = ARENA.H * 0.5;

    // 1. Slowly rotating inlaid gold celestial magic_03 star wheel
    ctx.save();
    ctx.translate(cx, cy);
    drawVfxSprite(ctx, 'magic_03', 0, 0, 460, 460, timeSec * 0.06, '#c89b44', 0.20);
    drawVfxSprite(ctx, 'magic_03', 0, 0, 452, 452, timeSec * 0.06, '#fff6d6', 0.18, 'lighter');
    ctx.rotate(timeSec * 0.08);
    ctx.strokeStyle = 'rgba(216, 178, 104, 0.38)';
    ctx.lineWidth = 3.2;
    ctx.setLineDash([42, 26]);
    ctx.beginPath();
    ctx.arc(0, 0, 212, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Counter-rotating inner celestial rune arc
    ctx.rotate(-timeSec * 0.14);
    ctx.strokeStyle = 'rgba(130, 168, 206, 0.32)';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([18, 16]);
    ctx.beginPath();
    ctx.arc(0, 0, 118, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 2. Soft golden sunbeams rising from outer cloud sea across corners of altar
    ctx.save();
    const beamCorners = [
      [160, 120],
      [ARENA.W - 160, 120],
      [160, ARENA.H - 120],
      [ARENA.W - 160, ARENA.H - 120]
    ];
    for (let i = 0; i < beamCorners.length; i++) {
      const [bx, by] = beamCorners[i];
      const glow = 0.20 + Math.sin(timeSec * 0.8 + i * 1.4) * 0.07;
      drawVfxSprite(ctx, 'light_01', bx, by, 210, 210, 0, '#ffe8b0', glow, 'screen');
      // White jade pillar pedestal shadow
      ctx.fillStyle = 'rgba(164, 186, 212, 0.18)';
      ctx.beginPath();
      ctx.ellipse(bx + 18, by + 18, 36, 18, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 3. Ornate white-jade & champagne-gold lotus balustrades
    this._drawPerimeterRailings(ctx, pal, false, timeSec, true);
  }

  _drawPerimeterRailings(ctx, pal, withLanterns = false, timeSec = 0, isJade = false) {
    const m = 24;
    const drawSegment = (x1, y1, x2, y2) => {
      ctx.save();
      ctx.strokeStyle = 'rgba(60, 68, 76, 0.16)';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1 + 3, y1 + 6);
      ctx.lineTo(x2 + 3, y2 + 6);
      ctx.stroke();

      ctx.strokeStyle = pal.railDark;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = pal.rail;
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = isJade ? '#ffffff' : 'rgba(255, 240, 224, 0.35)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(x1, y1 - 1.5);
      ctx.lineTo(x2, y2 - 1.5);
      ctx.stroke();

      const len = Math.hypot(x2 - x1, y2 - y1);
      const count = Math.max(2, Math.round(len / 135));
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const px = lerp(x1, x2, t);
        const py = lerp(y1, y2, t);
        ctx.fillStyle = pal.railDark;
        ctx.beginPath();
        ctx.arc(px, py, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pal.railCap;
        ctx.beginPath();
        ctx.arc(px, py, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.beginPath();
        ctx.arc(px - 1.5, py - 1.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const gateW = 140;
    const midX = ARENA.W * 0.5;
    const midY = ARENA.H * 0.5;
    drawSegment(m, m, midX - gateW * 0.5, m);
    drawSegment(midX + gateW * 0.5, m, ARENA.W - m, m);
    drawSegment(m, ARENA.H - m, ARENA.W - m, ARENA.H - m);
    drawSegment(m, m, m, midY - gateW * 0.45);
    drawSegment(m, midY + gateW * 0.45, m, ARENA.H - m);
    drawSegment(ARENA.W - m, m, ARENA.W - m, midY - gateW * 0.45);
    drawSegment(ARENA.W - m, midY + gateW * 0.45, ARENA.W - m, ARENA.H - m);

    // Glowing warm paper lanterns flanking north gate & four corners for Act 1
    if (withLanterns) {
      const lanterns = [
        [midX - gateW * 0.5 - 24, m + 4],
        [midX + gateW * 0.5 + 24, m + 4],
        [m + 6, m + 6],
        [ARENA.W - m - 6, m + 6],
        [m + 6, ARENA.H - m - 6],
        [ARENA.W - m - 6, ARENA.H - m - 6]
      ];
      for (const [lx, ly] of lanterns) {
        const pulse = 0.28 + Math.sin(timeSec * 3.8 + lx * 0.05) * 0.06;
        const glow = ctx.createRadialGradient(lx, ly, 4, lx, ly, 56);
        glow.addColorStop(0, `rgba(255, 212, 134, ${pulse})`);
        glow.addColorStop(1, 'rgba(255, 212, 134, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, ly, 56, 0, Math.PI * 2);
        ctx.fill();

        // GitHub CC0 light_01 soft additive bloom halo
        drawVfxSprite(ctx, 'light_01', lx, ly, 118, 118, 0, '#ffcb6e', pulse * 0.85, 'screen');
        drawVfxSprite(ctx, 'light_01', lx, ly, 62, 62, 0, '#fff7dc', pulse * 0.72, 'lighter');

        ctx.fillStyle = '#fff3d6';
        ctx.strokeStyle = '#c43e3b';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(lx, ly, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  _renderOuterBackdrop(ctx, camX, camY, viewportW, viewportH, pal, timeSec) {
    const padX = Math.max(600, viewportW);
    const padY = Math.max(460, viewportH);
    const bx = camX - padX;
    const by = camY - padY;
    const bw = padX * 2;
    const bh = padY * 2;

    const bgGrad = ctx.createLinearGradient(0, -320, 0, ARENA.H + 320);
    bgGrad.addColorStop(0, pal.outerBgTop);
    bgGrad.addColorStop(1, pal.outerBgBot);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(bx, by, bw, bh);

    const px = (camX - ARENA.W * 0.5) * 0.14;
    const py = (camY - ARENA.H * 0.5) * 0.14;

    if (this.themeId === 'act3_jade') {
      // Subtle auroral golden haze across sky sea
      const aurora = ctx.createLinearGradient(0, -160, ARENA.W, ARENA.H + 160);
      aurora.addColorStop(0, 'rgba(255, 240, 200, 0.22)');
      aurora.addColorStop(0.5, 'rgba(202, 232, 250, 0.10)');
      aurora.addColorStop(1, 'rgba(255, 232, 186, 0.20)');
      ctx.fillStyle = aurora;
      ctx.fillRect(bx, by, bw, bh);

      for (let layer = 0; layer < 3; layer++) {
        const pFactor = 0.08 + layer * 0.07;
        for (let i = 0; i < this.clouds.length; i++) {
          const cl = this.clouds[i];
          if (cl.layer !== layer) continue;
          const cx = cl.x - (camX - ARENA.W * 0.5) * pFactor;
          const cy = cl.y - (camY - ARENA.H * 0.5) * pFactor;
          ctx.fillStyle = layer === 0
            ? 'rgba(210, 230, 246, 0.72)'
            : (layer === 1 ? 'rgba(234, 244, 252, 0.85)' : 'rgba(255, 255, 255, 0.92)');
          ctx.beginPath();
          ctx.ellipse(cx, cy, cl.rx, cl.ry, 0, 0, Math.PI * 2);
          ctx.ellipse(cx - cl.rx * 0.48, cy + cl.ry * 0.16, cl.rx * 0.62, cl.ry * 0.68, 0, 0, Math.PI * 2);
          ctx.ellipse(cx + cl.rx * 0.45, cy + cl.ry * 0.12, cl.rx * 0.58, cl.ry * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (this.themeId === 'act2_bamboo') {
      for (let i = 0; i < this.bambooStalks.length; i++) {
        const b = this.bambooStalks[i];
        const sx = b.x + px * (1 - b.depth);
        const sy = b.y + py * (1 - b.depth);
        const sway = Math.sin(timeSec * 1.1 + b.phase) * 6;
        ctx.save();
        ctx.globalAlpha = 0.25 + b.depth * 0.35;
        ctx.fillStyle = b.depth > 0.75 ? '#5d986f' : '#8db89a';
        ctx.beginPath();
        ctx.arc(sx + sway, sy, b.thickness * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#3f6e4d';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }
    } else {
      const clusters = [
        { x: -120, y: 120, r: 190 },
        { x: ARENA.W + 110, y: 160, r: 210 },
        { x: -90, y: ARENA.H - 110, r: 185 },
        { x: ARENA.W + 120, y: ARENA.H - 90, r: 205 },
        { x: 240, y: -120, r: 165 },
        { x: ARENA.W - 220, y: -130, r: 175 }
      ];
      for (let i = 0; i < clusters.length; i++) {
        const c = clusters[i];
        ctx.fillStyle = i % 2 === 0 ? 'rgba(248, 200, 216, 0.56)' : 'rgba(255, 224, 236, 0.50)';
        ctx.beginPath();
        ctx.arc(c.x + px * 0.5, c.y + py * 0.5, c.r + Math.sin(timeSec * 0.7 + i) * 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /**
   * Renders full daylight environment in world space (0..ARENA.W, 0..ARENA.H).
   */
  renderBackground(ctx, camX = ARENA.W * 0.5, camY = ARENA.H * 0.5, viewportW = 1440, viewportH = 900, timeSec = 0) {
    const pal = mergeEnvPalette(this.themeId);
    this._renderOuterBackdrop(ctx, camX, camY, viewportW, viewportH, pal, timeSec);

    // Raised courtyard deck drop shadow (soft pale daylight slate, never black)
    ctx.save();
    ctx.fillStyle = pal.shadowTone;
    ctx.globalAlpha = 0.45;
    drawEnvRoundedRect(ctx, -10, 14, ARENA.W + 24, ARENA.H + 14, 18);
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawEnvRoundedRect(ctx, 0, 0, ARENA.W, ARENA.H, 12);
    ctx.clip();
    if (this.tileCanvas) {
      ctx.drawImage(this.tileCanvas, 0, 0);
    } else {
      ctx.fillStyle = pal.floorBase;
      ctx.fillRect(0, 0, ARENA.W, ARENA.H);
    }

    if (this.themeId === 'act1_sakura') {
      this._drawSakuraPondsAndRailings(ctx, pal, timeSec);
    } else if (this.themeId === 'act2_bamboo') {
      this._drawBambooTerraceFeatures(ctx, pal, timeSec);
    } else {
      this._drawJadeAltarDetails(ctx, pal, timeSec);
    }

    // Breathing diagonal Tyndall sunlight shafts (God Rays) with soft gradient falloff
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const rx = -140 + i * 380 + Math.sin(timeSec * 0.28 + i * 1.1) * 24;
      const rw = i % 2 === 0 ? 210 : 135;
      const breath = 0.72 + Math.sin(timeSec * 0.55 + i) * 0.28;
      const rayGrad = ctx.createLinearGradient(rx, 0, rx + 260, ARENA.H);
      if (this.themeId === 'act2_bamboo') {
        rayGrad.addColorStop(0, `rgba(232, 255, 224, ${0.28 * breath})`);
        rayGrad.addColorStop(1, 'rgba(232, 255, 224, 0)');
      } else if (this.themeId === 'act3_jade') {
        rayGrad.addColorStop(0, `rgba(255, 244, 200, ${0.32 * breath})`);
        rayGrad.addColorStop(0.7, `rgba(255, 246, 212, ${0.14 * breath})`);
        rayGrad.addColorStop(1, 'rgba(255, 246, 212, 0)');
      } else {
        rayGrad.addColorStop(0, `rgba(255, 246, 218, ${0.28 * breath})`);
        rayGrad.addColorStop(1, 'rgba(255, 246, 218, 0)');
      }
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + rw, 0);
      ctx.lineTo(rx + rw + 290, ARENA.H);
      ctx.lineTo(rx + 290, ARENA.H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Floating sunlit dust motes / emerald fireflies with occasional CC0 star glint
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      const mx = m.x + Math.sin(timeSec * 0.5 + m.phase) * 16;
      const my = m.y + Math.cos(timeSec * 0.4 + m.phase) * 12;
      const wave = Math.sin(timeSec * m.speed + m.phase);
      const a = 0.22 + wave * 0.16;

      if (this.themeId === 'act2_bamboo') {
        ctx.fillStyle = `rgba(196, 246, 178, ${clamp(a * 1.15, 0.08, 0.55)})`;
      } else if (this.themeId === 'act3_jade') {
        ctx.fillStyle = `rgba(255, 236, 172, ${clamp(a * 1.15, 0.08, 0.55)})`;
      } else {
        ctx.fillStyle = `rgba(255, 255, 245, ${clamp(a, 0.06, 0.45)})`;
      }
      ctx.beginPath();
      ctx.arc(mx, my, m.r, 0, Math.PI * 2);
      ctx.fill();

      // Occasional sparkling sunlit mote glint (subtle so foreground combat pops)
      if (m.sparkle && wave > 0.65) {
        const sa = ((wave - 0.65) / 0.35) * 0.48;
        drawVfxSprite(ctx, 'star_04', mx, my, 20, 20, timeSec + m.phase, '#fffdf0', sa, 'lighter');
      } else if (this.themeId === 'act2_bamboo' && m.sparkle) {
        drawVfxSprite(ctx, 'light_01', mx, my, 24, 24, 0, '#9ef0b2', 0.24, 'screen');
      }
    }

    ctx.restore();

    // Crisp outer stone curbing lip framing arena perimeter
    ctx.save();
    drawEnvRoundedRect(ctx, 0, 0, ARENA.W, ARENA.H, 12);
    ctx.strokeStyle = this.themeId === 'act3_jade' ? '#d8b268' : (this.themeId === 'act2_bamboo' ? '#8ca892' : '#c5baa6');
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Subtle overhanging corner foliage / cloud mist silhouettes in world space
   * shifted gently with inverse camera parallax for lush foreground depth.
   */
  renderForegroundOverlay(ctx, camX = ARENA.W * 0.5, camY = ARENA.H * 0.5, timeSec = 0) {
    const px = -(camX - ARENA.W * 0.5) * 0.12;
    const py = -(camY - ARENA.H * 0.5) * 0.12;
    const sway = Math.sin(timeSec * 1.1) * 8;

    ctx.save();
    ctx.translate(px, py);

    if (this.themeId === 'act1_sakura') {
      const drawSakuraBough = (ox, oy, flipX, flipY) => {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(flipX, flipY);
        ctx.rotate(sway * 0.004);
        ctx.strokeStyle = 'rgba(110, 82, 74, 0.24)';
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-40, -15);
        ctx.quadraticCurveTo(85, 25, 195, 92);
        ctx.stroke();
        const puffs = [
          { x: 42, y: 12, r: 44 },
          { x: 118, y: 38, r: 52 },
          { x: 178, y: 78, r: 38 },
          { x: 86, y: 74, r: 36 }
        ];
        for (let i = 0; i < puffs.length; i++) {
          const p = puffs[i];
          ctx.fillStyle = i % 2 === 0 ? 'rgba(249, 174, 202, 0.24)' : 'rgba(255, 220, 232, 0.26)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      };
      drawSakuraBough(0, 0, 1, 1);
      drawSakuraBough(ARENA.W, 0, -1, 1);
      drawSakuraBough(ARENA.W, ARENA.H, -1, -1);
    } else if (this.themeId === 'act2_bamboo') {
      const drawFrondCluster = (ox, oy, flipX, flipY) => {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(flipX, flipY);
        ctx.rotate(sway * 0.005);
        ctx.fillStyle = 'rgba(86, 152, 108, 0.19)';
        for (let i = 0; i < 9; i++) {
          ctx.save();
          ctx.translate(i * 18 - 10, (i % 3) * 16);
          ctx.rotate(0.4 + i * 0.14);
          ctx.beginPath();
          ctx.ellipse(42, 0, 56, 9.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      };
      drawFrondCluster(0, 0, 1, 1);
      drawFrondCluster(ARENA.W, 0, -1, 1);
      drawFrondCluster(0, ARENA.H, 1, -1);
    } else {
      const wisps = [
        { x: 40 + sway * 1.4, y: 24, rx: 145, ry: 48 },
        { x: ARENA.W - 55 - sway * 1.2, y: 36, rx: 155, ry: 52 },
        { x: ARENA.W - 70 + sway, y: ARENA.H - 22, rx: 170, ry: 46 }
      ];
      for (let i = 0; i < wisps.length; i++) {
        const w = wisps[i];
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.beginPath();
        ctx.ellipse(w.x, w.y, w.rx, w.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }
}
