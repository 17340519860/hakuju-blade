import { ARENA, ACT_THEMES } from '../core/constants.js';
import { clamp, lerp, rand } from '../core/math.js';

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

function mergeEnvPalette(themeId) {
  const base = ENV_PALETTES[themeId] || ENV_PALETTES.act1_sakura;
  const ext = ACT_THEMES && ACT_THEMES[themeId] ? ACT_THEMES[themeId] : null;
  if (!ext) return base;
  return {
    ...base,
    floorBase: ext.floorBase || ext.groundColor || base.floorBase,
    mortar: ext.mortarColor || base.mortar,
    pondShallow: ext.waterColor || base.pondShallow,
    rail: ext.railingColor || base.rail,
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
    this.clouds = [];
    this.bambooStalks = [];
    this.motes = [];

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

    // Subtle sunlit pollen / dust motes
    this.motes = [];
    for (let i = 0; i < 28; i++) {
      this.motes.push({
        x: rand(0, ARENA.W),
        y: rand(0, ARENA.H),
        r: rand(1.4, 3.2),
        phase: rand(0, Math.PI * 2),
        speed: rand(0.6, 1.5)
      });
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
      // Warm ivory sandstone courtyard slabs with mortar joints & subtle watercolor texture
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
          // Delicate inner bevel highlight for sunlit stone
          g.strokeStyle = 'rgba(255, 253, 248, 0.58)';
          g.lineWidth = 1.0;
          g.beginPath();
          g.moveTo(x + 3, y + tileH - 4);
          g.lineTo(x + 3, y + 3);
          g.lineTo(x + tileW - 4, y + 3);
          g.stroke();
          // Tiny edge moss speckles near courtyard perimeter
          const edgeDist = Math.min(x, y, ARENA.W - x, ARENA.H - y);
          if (edgeDist < 120 && nextRand() < 0.42) {
            g.fillStyle = 'rgba(132, 168, 128, 0.22)';
            g.beginPath();
            g.arc(x + 6 + nextRand() * 14, y + 6 + nextRand() * 10, 4 + nextRand() * 7, 0, Math.PI * 2);
            g.fill();
          }
        }
      }

      // Cross stepping-stone walkway leading to central courtyard
      g.fillStyle = 'rgba(232, 224, 210, 0.62)';
      g.fillRect(ARENA.W * 0.5 - 64, 0, 128, ARENA.H);
      g.fillRect(0, ARENA.H * 0.5 - 56, ARENA.W, 112);

      // Subtle painted sakura medallion in the center (very soft so slashes POP)
      const cx = ARENA.W * 0.5;
      const cy = ARENA.H * 0.5;
      g.save();
      g.translate(cx, cy);
      g.strokeStyle = 'rgba(196, 174, 152, 0.42)';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(0, 0, 122, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = 'rgba(218, 148, 168, 0.22)';
      g.lineWidth = 10;
      g.beginPath();
      g.arc(0, 0, 108, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = 'rgba(232, 164, 184, 0.16)';
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI * 0.5 + (Math.PI * 2 * i) / 5;
        g.save();
        g.rotate(a);
        g.beginPath();
        g.moveTo(0, -14);
        g.bezierCurveTo(28, -32, 26, -78, 0, -82);
        g.bezierCurveTo(-26, -78, -28, -32, 0, -14);
        g.closePath();
        g.fill();
        g.restore();
      }
      g.restore();
    } else if (this.themeId === 'act2_bamboo') {
      // Pale celadon zen flagstones + raked gravel border strip
      const grad = g.createRadialGradient(ARENA.W * 0.5, ARENA.H * 0.5, 120, ARENA.W * 0.5, ARENA.H * 0.5, 760);
      grad.addColorStop(0, '#f0f6ee');
      grad.addColorStop(1, '#e1ece0');
      g.fillStyle = grad;
      g.fillRect(0, 0, ARENA.W, ARENA.H);

      // Raked white-jade gravel framing strip
      g.fillStyle = '#edf3ec';
      g.fillRect(24, 24, ARENA.W - 48, ARENA.H - 48);
      g.strokeStyle = 'rgba(162, 184, 166, 0.35)';
      g.lineWidth = 1.4;
      for (let i = 0; i < 5; i++) {
        const m = 30 + i * 8;
        g.strokeRect(m, m, ARENA.W - m * 2, ARENA.H - m * 2);
      }

      // Main celadon fitted terrace slabs
      const tw = 96;
      const th = 76;
      for (let y = 68; y < ARENA.H - 68; y += th) {
        const xOff = (Math.floor(y / th) % 2) * (tw * 0.5);
        for (let x = 68 - xOff; x < ARENA.W - 68; x += tw) {
          const sx = Math.max(68, x);
          const sw = Math.min(ARENA.W - 68, x + tw) - sx;
          if (sw < 12) continue;
          const sh = Math.min(ARENA.H - 68, y + th) - y;
          const n = nextRand();
          g.fillStyle = n < 0.35 ? '#e7f0e6' : (n < 0.72 ? '#eef4ec' : '#dfe9de');
          g.fillRect(sx + 2, y + 2, sw - 4, sh - 4);
          g.strokeStyle = '#c5d6c7';
          g.lineWidth = 2.0;
          g.strokeRect(sx + 1, y + 1, sw - 2, sh - 2);
          // Soft mossy corner cushion
          if (n < 0.25) {
            g.fillStyle = 'rgba(116, 166, 126, 0.18)';
            g.beginPath();
            g.arc(sx + 6, y + 6, 8 + nextRand() * 6, 0, Math.PI * 2);
            g.fill();
          }
        }
      }

      // Central bamboo-circle stone emblem
      g.save();
      g.translate(ARENA.W * 0.5, ARENA.H * 0.5);
      g.strokeStyle = 'rgba(104, 152, 122, 0.28)';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(0, 0, 118, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(0, 0, 96, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    } else {
      // Act 3: Luminous white jade ceremonial altar with champagne-gold sundial engravings
      const grad = g.createRadialGradient(ARENA.W * 0.5, ARENA.H * 0.45, 90, ARENA.W * 0.5, ARENA.H * 0.5, 780);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.55, '#f6f8fb');
      grad.addColorStop(1, '#e8eff6');
      g.fillStyle = grad;
      g.fillRect(0, 0, ARENA.W, ARENA.H);

      // Large honed white jade slab grid
      const jSize = 113;
      for (let x = 0; x < ARENA.W; x += jSize) {
        for (let y = 0; y < ARENA.H; y += jSize) {
          const n = nextRand();
          g.fillStyle = n < 0.5 ? 'rgba(255, 255, 255, 0.45)' : 'rgba(232, 240, 248, 0.45)';
          g.fillRect(x + 2, y + 2, jSize - 4, jSize - 4);
          g.strokeStyle = pal.mortar;
          g.lineWidth = 1.8;
          g.strokeRect(x + 1, y + 1, jSize - 2, jSize - 2);
        }
      }

      // Delicate champagne-gold sundial astrolabe engraving
      const cx = ARENA.W * 0.5;
      const cy = ARENA.H * 0.5;
      g.save();
      g.translate(cx, cy);
      g.strokeStyle = 'rgba(216, 178, 104, 0.46)';
      g.lineWidth = 3.2;
      g.beginPath(); g.arc(0, 0, 285, 0, Math.PI * 2); g.stroke();
      g.lineWidth = 2.0;
      g.beginPath(); g.arc(0, 0, 258, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(0, 0, 152, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(0, 0, 72, 0, Math.PI * 2); g.stroke();

      // 12-hour sundial radial lines & geometric diamond star
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        g.strokeStyle = i % 3 === 0 ? 'rgba(216, 178, 104, 0.52)' : 'rgba(216, 178, 104, 0.28)';
        g.lineWidth = i % 3 === 0 ? 2.4 : 1.4;
        g.beginPath();
        g.moveTo(Math.cos(a) * 72, Math.sin(a) * 72);
        g.lineTo(Math.cos(a) * 285, Math.sin(a) * 285);
        g.stroke();

        // Compass rim ticks
        g.beginPath();
        g.moveTo(Math.cos(a) * 258, Math.sin(a) * 258);
        g.lineTo(Math.cos(a) * 272, Math.sin(a) * 272);
        g.stroke();
      }

      // Inscribed 8-point celestial star polygon
      g.strokeStyle = 'rgba(130, 168, 206, 0.34)';
      g.lineWidth = 2.0;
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
    for (let i = 0; i < 320; i++) {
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

    // Subtle soft submerged shadow
    ctx.fillStyle = 'rgba(72, 118, 130, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, 7, s * 1.15, s * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pectoral fins
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.ellipse(s * 0.15, -s * 0.48, s * 0.42, s * 0.18, -0.5, 0, Math.PI * 2);
    ctx.ellipse(s * 0.15, s * 0.48, s * 0.42, s * 0.18, 0.5, 0, Math.PI * 2);
    ctx.fill();

    // Animated waving tail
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

    // Streamlined koi body
    ctx.fillStyle = koi.body;
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.96, s * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    // Calico ink spots
    for (let i = 0; i < koi.spots.length; i++) {
      ctx.fillStyle = koi.spots[i];
      ctx.beginPath();
      ctx.ellipse(s * (0.28 - i * 0.42), (i % 2 === 0 ? -1 : 1) * s * 0.08, s * 0.28, s * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawSakuraPondsAndRailings(ctx, pal, timeSec) {
    // Two sunlit shallow koi pond basins tucked gracefully along the northern edge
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

      // Pale submerged river pebbles
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      for (let px = x + 28; px < x + w - 20; px += 52) {
        ctx.beginPath();
        ctx.ellipse(px, y + h * 0.65 + Math.sin(px) * 10, 14, 7, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Swimming koi inside clip
      for (let i = 0; i < this.koiList.length; i++) {
        const k = this.koiList[i];
        if (k.cx >= x && k.cx <= x + w) this._drawKoiFish(ctx, k, timeSec);
      }

      // Expanding white water ripples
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

      // Lily pads + blooming pink water lily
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

      // Gentle diagonal sunlit water sheen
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

    // Vermilion wooden courtyard railings with brass giboshi caps & warm lanterns
    this._drawPerimeterRailings(ctx, pal, true, timeSec);
  }

  _drawBambooTerraceFeatures(ctx, pal, timeSec) {
    // Northern clear stone water trough (tsukubai stream)
    const tx = 260;
    const ty = 42;
    const tw = ARENA.W - 520;
    const th = 40;
    ctx.save();
    drawEnvRoundedRect(ctx, tx - 6, ty - 6, tw + 12, th + 12, 10);
    ctx.fillStyle = '#b9c4b8';
    ctx.fill();
    ctx.strokeStyle = '#6f7e70';
    ctx.lineWidth = 2;
    ctx.stroke();

    drawEnvRoundedRect(ctx, tx, ty, tw, th, 6);
    ctx.fillStyle = pal.pondShallow;
    ctx.fill();
    ctx.clip();
    // Moving crystal stream highlight lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.56)';
    ctx.lineWidth = 2.0;
    for (let i = 0; i < 6; i++) {
      const lx = tx + ((timeSec * 48 + i * 165) % (tw + 80)) - 40;
      ctx.beginPath();
      ctx.moveTo(lx, ty + 11 + (i % 3) * 9);
      ctx.lineTo(lx + 42, ty + 11 + (i % 3) * 9);
      ctx.stroke();
    }
    ctx.restore();

    // Gentle swaying translucent ink bamboo shadows across the pale celadon floor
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
      // Leaf shadow clusters dangling off stalks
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
    ctx.restore();

    this._drawPerimeterRailings(ctx, pal, false, timeSec);
  }

  _drawJadeAltarDetails(ctx, pal, timeSec) {
    // Slowly rotating champagne-gold astrolabe halo arc in the center
    ctx.save();
    ctx.translate(ARENA.W * 0.5, ARENA.H * 0.5);
    ctx.rotate(timeSec * 0.08);
    ctx.strokeStyle = 'rgba(216, 178, 104, 0.34)';
    ctx.lineWidth = 3.2;
    ctx.setLineDash([42, 26]);
    ctx.beginPath();
    ctx.arc(0, 0, 212, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Ornate white-jade & champagne-gold lotus balustrades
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

      // Specular rail highlight
      ctx.strokeStyle = isJade ? '#ffffff' : 'rgba(255, 240, 224, 0.35)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(x1, y1 - 1.5);
      ctx.lineTo(x2, y2 - 1.5);
      ctx.stroke();

      // Posts with brass/gold finials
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
    // Top edge split around central north gate
    drawSegment(m, m, midX - gateW * 0.5, m);
    drawSegment(midX + gateW * 0.5, m, ARENA.W - m, m);
    // Bottom edge continuous
    drawSegment(m, ARENA.H - m, ARENA.W - m, ARENA.H - m);
    // Left / Right edges split around center gates
    drawSegment(m, m, m, midY - gateW * 0.45);
    drawSegment(m, midY + gateW * 0.45, m, ARENA.H - m);
    drawSegment(ARENA.W - m, m, ARENA.W - m, midY - gateW * 0.45);
    drawSegment(ARENA.W - m, midY + gateW * 0.45, ARENA.W - m, ARENA.H - m);

    // Glowing warm paper lanterns flanking north gate for Act 1
    if (withLanterns) {
      for (const lx of [midX - gateW * 0.5 - 24, midX + gateW * 0.5 + 24]) {
        const ly = m + 4;
        const pulse = 0.24 + Math.sin(timeSec * 3.8 + lx) * 0.05;
        const glow = ctx.createRadialGradient(lx, ly, 4, lx, ly, 44);
        glow.addColorStop(0, `rgba(255, 212, 134, ${pulse})`);
        glow.addColorStop(1, 'rgba(255, 212, 134, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, ly, 44, 0, Math.PI * 2);
        ctx.fill();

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

    // Subtle camera parallax offset
    const px = (camX - ARENA.W * 0.5) * 0.14;
    const py = (camY - ARENA.H * 0.5) * 0.14;

    if (this.themeId === 'act3_jade') {
      // Multi-layer billowing sky-blue & ivory cloud sea beyond the white jade altar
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
      // Distant misty emerald bamboo forest parallax stalks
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
      // Soft distant weeping sakura blossom silhouettes around outer courtyard garden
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
   * Outer sky/cloud/garden backdrop fills cleanly beyond viewport edges.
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

    // Cached stone/jade courtyard floor surface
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

    // Soft diagonal morning sunlight shafts across arena floor
    ctx.save();
    ctx.fillStyle = pal.sunRay;
    for (let i = 0; i < 4; i++) {
      const rx = -140 + i * 380 + Math.sin(timeSec * 0.25 + i) * 18;
      const rw = i % 2 === 0 ? 190 : 120;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + rw, 0);
      ctx.lineTo(rx + rw + 280, ARENA.H);
      ctx.lineTo(rx + 280, ARENA.H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Subtle golden floating sunlight motes
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      const a = 0.22 + Math.sin(timeSec * m.speed + m.phase) * 0.16;
      ctx.fillStyle = this.themeId === 'act3_jade'
        ? `rgba(255, 240, 188, ${a})`
        : `rgba(255, 255, 245, ${a})`;
      ctx.beginPath();
      ctx.arc(m.x + Math.sin(timeSec * 0.5 + m.phase) * 16, m.y + Math.cos(timeSec * 0.4 + m.phase) * 12, m.r, 0, Math.PI * 2);
      ctx.fill();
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
      // Corner overhanging sakura blossom boughs (ultra-light alpha)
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
      // Soft emerald bamboo leaf fronds in opposite corners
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
      // Drifting sunlit white-jade cloud wisps near corners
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
