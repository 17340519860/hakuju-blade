/**
 * HAKUJU: Blade of Drifting Petals
 * Main game loop, viewport camera framing, DPR canvas setup, input buffering,
 * live animated title background, world-space telegraph rendering, and UI bridge.
 */

import { ARENA, COMBAT_PHYSICS, ACT_THEMES } from '../core/constants.js';
import { clamp, lerp, dist, angleTo, angleDiff } from '../core/math.js';
import { KatanaAudioEngine } from '../core/audio.js';
import { loadSave, saveData } from '../core/storage.js';
import { getWeaponById } from '../data/weapons.js';
import { EnvironmentRenderer } from '../render/environment.js';
import { VfxManager } from '../render/vfx.js';
import { preloadVfxAssets } from '../render/vfxAssets.js';
import {
  draw2DSwordsman,
  drawEnemy,
  drawBoss,
  drawProjectile,
  drawProp,
  drawShuraTethers,
  drawShuraBeacons,
  updateProceduralGait
} from '../render/sprites.js';
import { createPlayer, updatePlayer, bufferPlayerAction } from '../gameplay/player.js';
import { ENEMY_CATALOG, updateEnemies, updateProjectiles } from '../gameplay/enemies.js';
import { BOSS_CATALOG, updateBoss } from '../gameplay/bosses.js';
import {
  performPlayerSlash,
  performPlayerIai,
  updateDelayedCuts,
  updateCombatExtras,
  hasShuraEdict,
  spawnShuraBeacon
} from '../gameplay/combat.js';
import { UIManager } from '../ui/uiManager.js';
import { RunManager } from './runManager.js';
import { TouchControls } from './touchControls.js';

function createInitialState(save, audio, vfx, env, ui, runManager) {
  return {
    run: null,
    player: null,
    weapon: getWeaponById('yukibashiri'),
    save,
    mode: 'adventure',
    themeId: 'act1_sakura',
    actIndex: 0,
    shuraDepth: 0,
    activeEdicts: [],
    shuraBeacons: [],
    shuraEdictChoices: [],
    encounterMeta: null,
    reinforceGraceSec: 0,
    reinforceTimer: 0,
    beaconInterval: 0,
    shuraBeaconTimer: 0,
    _beaconToggle: 0,
    silver: 0,
    jadeSouls: save?.jadeSouls || 0,
    wave: 1,
    totalWaves: 1,
    roomLabel: '晨雾樱庭',
    roomCleared: false,
    enemies: [],
    boss: null,
    projectiles: [],
    props: [],
    delayedCuts: [],
    pendingSpawns: [],
    hazardRings: [],
    inkClones: [],
    inkDomains: [],
    orbitSwords: [],
    taijiArrays: [],
    lotusSeals: [],
    shadowSlashes: [],
    bossClones: [],
    telegraphs: [],
    delayedBlasts: [],
    lotusMarks: [],
    hitstop: 0,
    shake: 0,
    shakeMag: 0,
    shakeX: 0,
    shakeY: 0,
    shakeDirX: 0,
    shakeDirY: 0,
    shakeScale: clamp(save?.settings?.screenShake ?? 1.0, 0, 1.8),
    slowmoTimer: 0,
    timeScale: 1.0,
    parryFlash: 0,
    hurtFlash: 0,
    zoomPunch: 0,
    combo: 0,
    comboTimer: 0,
    comboRank: 'D',
    maxCombo: 0,
    onKill: null,
    onParry: null,
    onPlayerDeath: null,
    addShake: null,
    audio,
    vfx,
    env,
    ui,
    runManager
  };
}

function createDemoSwordsman() {
  const weapon = getWeaponById('yukibashiri');
  const p = createPlayer(weapon, {
    maxHpBonus: 0,
    dmgMult: 1,
    iaiRechargeMult: 1,
    startSilver: 0,
    parryWindowBonus: 0,
    postureDmgMult: 1,
    revives: 0
  });
  p.x = ARENA.W * 0.68;
  p.y = ARENA.H * 0.56;
  p.facing = -1;
  p.aimAngle = Math.PI;
  p._demoTimer = 1.6;
  p._demoStep = 0;
  p._demoTargetX = ARENA.W * 0.66;
  p._demoTargetY = ARENA.H * 0.54;
  return p;
}

export class HakujuGame {
  constructor(canvas, uiRoot) {
    this.canvas = canvas || null;
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.uiRoot = uiRoot || null;

    this.save = loadSave();
    this.audio = new KatanaAudioEngine();
    this.env = new EnvironmentRenderer();
    this.vfx = new VfxManager();
    preloadVfxAssets?.();
    this.runManager = new RunManager(this);
    this.ui = (this.uiRoot && typeof document !== 'undefined') ? new UIManager(this.uiRoot, this) : null;

    this.state = createInitialState(this.save, this.audio, this.vfx, this.env, this.ui, this.runManager);
    this.state.onKill = (enemy) => this.runManager.recordKill(enemy);
    this.state.onParry = () => {
      this.runManager.recordParry();
      this.state.parryFlash = 1.0;
    };
    this.state.onPlayerDeath = () => {
      if (this.run && this.run.mode !== 'dojo' && !this.run.finished) {
        this.runManager.finishRun(false);
      }
    };
    this.state.addShake = (mag, angle) => this.addShake(mag, angle);
    this.phase = 'title'; // 'title' | 'map' | 'playing' | 'paused' | 'modal' | 'summary'
    this._pausePrevPhase = 'playing';

    this.timeSec = 0;
    this._lastTs = 0;
    this._rafId = null;
    this._destroyed = false;

    this.viewportW = 1280;
    this.viewportH = 720;
    this.dpr = 1;
    this.viewScale = 1;
    this.camX = ARENA.W * 0.5;
    this.camY = ARENA.H * 0.5;

    this.input = {
      up: false,
      down: false,
      left: false,
      right: false,
      attackDown: false,
      attackHeld: false,
      attackPressed: false,
      iaiPressed: false,
      dashPressed: false,
      pointerScreenX: 640,
      pointerScreenY: 360,
      pointerWorldX: ARENA.W * 0.5,
      pointerWorldY: ARENA.H * 0.5,
      mouseWorldX: ARENA.W * 0.5,
      mouseWorldY: ARENA.H * 0.5,
      hasPointer: false
    };

    this._lastWeaponId = 'yukibashiri';
    this._demoPlayer = createDemoSwordsman();
    this._audioUnlocked = false;
    this._boundEvents = false;
    this._hudSyncAccum = 0;
    this._waterRippleTimer = 0;
    this._orientationTimer = null;

    this._touchDetected = false;
    this._usingMouseAim = !this._detectInitialTouchCapable();
    this._lastTouchEventMs = 0;
    this._lastTapEndMs = 0;
    this._lastTapEndX = 0;
    this._lastTapEndY = 0;
    this._touchAimTarget = null;
    this.touchControls = null;

    this.applySettings(this.save.settings);
    this.env.setTheme('act1_sakura');
    this.vfx.resetForRoom('act1_sakura');

    if (typeof document !== 'undefined') {
      const touchRoot = document.getElementById('touch-controls-root');
      this.touchControls = new TouchControls(this, touchRoot);
    }

    if (this.canvas && typeof window !== 'undefined') {
      this._resize();
      this._bindInputs();
    }

    this._syncTouchBodyClass();

    if (this.ui) {
      this.ui.showScreen('title');
    }
  }

  get run() {
    return this.runManager ? this.runManager.run : null;
  }

  set run(val) {
    if (this.runManager) {
      this.runManager.run = val;
    }
  }

  start() {
    if (this._rafId !== null || typeof requestAnimationFrame === 'undefined') return;
    this._lastTs = 0;
    const tick = (ts) => {
      if (this._destroyed) return;
      if (!this._lastTs) this._lastTs = ts;
      const realDt = clamp((ts - this._lastTs) / 1000, 0, 0.05);
      this._lastTs = ts;
      this.step(realDt);
      this.render();
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  destroy() {
    this._destroyed = true;
    if (this._rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._unbindInputs();
    this.touchControls?.destroy?.();
    this.touchControls = null;
    this.ui?.destroy?.();
    this.audio?.setBgmMode?.('off');
  }

  _detectInitialTouchCapable() {
    if (typeof window === 'undefined') return false;
    const hasCoarse = typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
    const maxTP = typeof navigator !== 'undefined' ? (navigator.maxTouchPoints || 0) : 0;
    const vw = window.innerWidth || 1280;
    return Boolean(hasCoarse || (vw <= 900 && (maxTP > 0 || ('ontouchstart' in window))));
  }

  _nowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  _syncTouchBodyClass() {
    if (typeof document !== 'undefined' && document.body && document.body.classList) {
      document.body.classList.toggle('hk-touch-active', this.isTouchModeActive());
    }
  }

  _markTouchDetected() {
    const prevActive = this.isTouchModeActive();
    this._touchDetected = true;
    this._usingMouseAim = false;
    this._lastTouchEventMs = this._nowMs();
    const nextActive = this.isTouchModeActive();
    if (prevActive !== nextActive) {
      this._syncTouchBodyClass();
      this._resize();
    }
    this.touchControls?.syncVisuals?.(this.state);
  }

  isTouchModeActive() {
    const mode = this.save?.settings?.touchControlsMode || 'auto';
    if (mode === 'on') return true;
    if (mode === 'off') return false;
    if (this._touchDetected) return true;
    if (typeof window === 'undefined') return false;
    const hasCoarse = typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
    const maxTP = typeof navigator !== 'undefined' ? (navigator.maxTouchPoints || 0) : 0;
    const vw = this.viewportW || window.innerWidth || 1280;
    return Boolean(hasCoarse || (vw <= 900 && (maxTP > 0 || ('ontouchstart' in window))));
  }

  setTouchControlsMode(mode) {
    const nextMode = (mode === 'on' || mode === 'off' || mode === 'auto') ? mode : 'auto';
    if (!this.save) this.save = loadSave();
    if (!this.save.settings) this.save.settings = {};
    this.save.settings.touchControlsMode = nextMode;
    saveData(this.save);
    if (nextMode === 'on') {
      this._usingMouseAim = false;
    } else if (nextMode === 'off') {
      this._usingMouseAim = true;
      this.touchControls?.reset?.();
      this._touchAimTarget = null;
    }
    this._syncTouchBodyClass();
    this._resize();
    this.touchControls?.syncVisuals?.(this.state);
    return nextMode;
  }

  setJoystickMode(mode) {
    const nextMode = mode === 'fixed' ? 'fixed' : 'dynamic';
    if (!this.save) this.save = loadSave();
    if (!this.save.settings) this.save.settings = {};
    this.save.settings.joystickMode = nextMode;
    saveData(this.save);
    this.touchControls?.setJoystickMode?.(nextMode);
    this.touchControls?.syncVisuals?.(this.state);
    return nextMode;
  }

  _unlockAudioOnce() {
    if (this._audioUnlocked) return;
    this._audioUnlocked = true;
    this.audio.init();
    if (this.phase === 'title' || this.phase === 'map') {
      this.audio.setBgmMode('menu');
    } else if (this.phase === 'playing') {
      if (this.state.boss && !this.state.boss.dead) this.audio.setBgmMode('boss');
      else if (this.state.mode === 'dojo') this.audio.setBgmMode('calm');
      else this.audio.setBgmMode('combat');
    }
  }

  _resize() {
    if (!this.canvas || typeof window === 'undefined') return;
    const vv = window.visualViewport;
    this.viewportW = Math.max(320, Math.round(vv?.width || window.innerWidth || 1280));
    this.viewportH = Math.max(240, Math.round(vv?.height || window.innerHeight || 720));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(this.viewportW * this.dpr);
    this.canvas.height = Math.round(this.viewportH * this.dpr);
    this.canvas.style.width = `${this.viewportW}px`;
    this.canvas.style.height = `${this.viewportH}px`;

    const fitX = this.viewportW / (ARENA.W + 72);
    const fitY = this.viewportH / (ARENA.H + 64);

    if (this.viewportW >= 1000 && this.viewportH >= 580) {
      // Desktop / wide displays: keep full 1360x820 courtyard framing intact
      this.viewScale = clamp(Math.min(fitX, fitY), 0.45, 2.4);
    } else if (this.viewportW < this.viewportH) {
      // Mobile portrait: zoom in so swordsman & enemies read crisply (~720-760px width visible)
      this.viewScale = clamp(Math.max(fitX, this.viewportW / 760), 0.48, 0.92);
    } else {
      // Mobile / compact landscape: frame combat area warmly without tiny sprites
      this.viewScale = clamp(
        Math.min(this.viewportW / (ARENA.W * 0.82), this.viewportH / (ARENA.H * 0.78)),
        0.46,
        0.95
      );
    }

    this._syncTouchBodyClass();
    this.touchControls?.setJoystickMode?.(this.save?.settings?.joystickMode === 'fixed' ? 'fixed' : 'dynamic');
    this.touchControls?.syncVisuals?.(this.state);
  }

  _getEffectiveScale() {
    const st = this.state;
    const punch = clamp(Math.max(st?.zoomPunch || 0, this.vfx?.zoomPunch || 0), 0, 0.16);
    return this.viewScale * (1 + punch);
  }

  _screenToWorld(sx, sy) {
    const scale = Math.max(0.1, this._getEffectiveScale());
    const wx = (sx - this.viewportW * 0.5) / scale + this.camX + (this.state.shakeX || 0);
    const wy = (sy - this.viewportH * 0.5) / scale + this.camY + (this.state.shakeY || 0);
    return { x: wx, y: wy };
  }

  _bindInputs() {
    if (this._boundEvents || typeof window === 'undefined') return;
    this._boundEvents = true;

    this._onResize = () => {
      this._resize();
      this.touchControls?.onViewportResize?.();
    };
    this._onOrientationChange = () => {
      this._resize();
      this.touchControls?.onViewportResize?.();
      if (this._orientationTimer !== null) {
        clearTimeout(this._orientationTimer);
      }
      this._orientationTimer = setTimeout(() => {
        this._orientationTimer = null;
        this._resize();
        this.touchControls?.onViewportResize?.();
      }, 140);
    };

    this._onDblClickBlock = (e) => {
      const tag = e?.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e && e.cancelable) e.preventDefault();
    };

    this._onGestureBlock = (e) => {
      if (e && e.cancelable) e.preventDefault();
    };

    this._onTouchEndZoomGuard = (e) => {
      if (!e || (e.touches && e.touches.length > 0)) return;
      const target = e.target;
      if (target && typeof target.closest === 'function') {
        if (target.closest('#touch-controls-root')) return;
        if (target.closest('button, a, input, select, textarea, label, [role="button"], [data-node-id], [data-pick-perk], [data-shura-edict], [data-select-weapon], [data-unlock-weapon]')) {
          return;
        }
      }
      const ch = e.changedTouches && e.changedTouches[0];
      const now = this._nowMs();
      const x = ch ? ch.clientX : 0;
      const y = ch ? ch.clientY : 0;
      const dt = now - (this._lastTapEndMs || 0);
      const moved = Math.hypot(x - (this._lastTapEndX || 0), y - (this._lastTapEndY || 0));
      if (dt > 0 && dt <= 320 && moved < 32 && e.cancelable) {
        e.preventDefault();
      }
      this._lastTapEndMs = now;
      this._lastTapEndX = x;
      this._lastTapEndY = y;
    };

    this._onTouchStartUnlock = () => {
      this._unlockAudioOnce();
      this._markTouchDetected();
    };

    this._onPointerDownGlobal = (e) => {
      this._unlockAudioOnce();
      if (e && (e.pointerType === 'touch' || e.pointerType === 'pen')) {
        this._markTouchDetected();
      } else if (e && e.pointerType === 'mouse' && !this.touchControls?.isActive?.()) {
        const mode = this.save?.settings?.touchControlsMode || 'auto';
        if (mode !== 'on') {
          this._usingMouseAim = true;
        }
      }
    };

    this._onPointerMoveGlobal = (e) => {
      if (!e || e.pointerType !== 'mouse') return;
      if (this._nowMs() - this._lastTouchEventMs < 700) return;
      if (this.touchControls?.isActive?.()) return;
      this._usingMouseAim = true;
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      this.input.pointerScreenX = e.clientX - rect.left;
      this.input.pointerScreenY = e.clientY - rect.top;
      this.input.hasPointer = true;
      const w = this._screenToWorld(this.input.pointerScreenX, this.input.pointerScreenY);
      this.input.pointerWorldX = w.x;
      this.input.pointerWorldY = w.y;
      this.input.mouseWorldX = w.x;
      this.input.mouseWorldY = w.y;
    };

    this._onKeyDown = (e) => {
      this._unlockAudioOnce();
      const key = (e.key || '').toLowerCase();
      const code = e.code || '';

      if (key === 'm') {
        const nextMuted = this.audio.toggleMute();
        if (this.save.settings) {
          this.save.settings.muted = nextMuted;
          saveData(this.save);
        }
        this.ui?.showToast?.(nextMuted ? '已静音' : '已恢复音效', 'info');
        return;
      }

      if (key === 'escape' || key === 'p') {
        if (this.phase === 'playing' || this.phase === 'paused') {
          e.preventDefault();
          this.togglePause();
        }
        return;
      }

      if (key === 'w' || key === 'arrowup') this.input.up = true;
      if (key === 's' || key === 'arrowdown') this.input.down = true;
      if (key === 'a' || key === 'arrowleft') this.input.left = true;
      if (key === 'd' || key === 'arrowright') this.input.right = true;

      if (this.phase !== 'playing') return;

      const preset = this.save?.settings?.keybindPreset === 'classic' ? 'classic' : 'modern';

      if (key === 'j') {
        if (!e.repeat) {
          this.input.attackPressed = true;
          this.input.attackDown = true;
          this.input.attackHeld = true;
        }
      }
      if (preset === 'modern') {
        if (code === 'Space' || key === ' ') {
          e.preventDefault();
          if (!e.repeat) this.input.dashPressed = true;
        }
        if (code === 'ShiftLeft' || code === 'ShiftRight' || key === 'shift' || key === 'l') {
          if (!e.repeat) this.input.dashPressed = true;
        }
        if (key === 'k' || key === 'e') {
          if (!e.repeat) this.input.iaiPressed = true;
        }
      } else {
        if (code === 'Space' || key === ' ') {
          e.preventDefault();
          if (!e.repeat) this.input.iaiPressed = true;
        }
        if (key === 'k') {
          if (!e.repeat) this.input.iaiPressed = true;
        }
        if (code === 'ShiftLeft' || code === 'ShiftRight' || key === 'shift' || key === 'l') {
          if (!e.repeat) this.input.dashPressed = true;
        }
      }
    };

    this._onKeyUp = (e) => {
      const key = (e.key || '').toLowerCase();
      const code = e.code || '';
      const preset = this.save?.settings?.keybindPreset === 'classic' ? 'classic' : 'modern';
      if (key === 'w' || key === 'arrowup') this.input.up = false;
      if (key === 's' || key === 'arrowdown') this.input.down = false;
      if (key === 'a' || key === 'arrowleft') this.input.left = false;
      if (key === 'd' || key === 'arrowright') this.input.right = false;
      if (key === 'j') {
        this.input.attackDown = false;
        this.input.attackHeld = false;
      }
      if (code === 'Space' || key === ' ') {
        if (preset === 'modern') {
          this.input.dashPressed = false;
        } else {
          this.input.iaiPressed = false;
        }
      }
    };

    this._onMouseMove = (e) => {
      if (this._nowMs() - this._lastTouchEventMs < 700) return;
      if (this.touchControls?.isActive?.()) return;
      if (!this.isTouchModeActive()) {
        this._usingMouseAim = true;
      }
      const rect = this.canvas.getBoundingClientRect();
      this.input.pointerScreenX = e.clientX - rect.left;
      this.input.pointerScreenY = e.clientY - rect.top;
      this.input.hasPointer = true;
      const w = this._screenToWorld(this.input.pointerScreenX, this.input.pointerScreenY);
      this.input.pointerWorldX = w.x;
      this.input.pointerWorldY = w.y;
      this.input.mouseWorldX = w.x;
      this.input.mouseWorldY = w.y;
    };

    this._onMouseDown = (e) => {
      this._unlockAudioOnce();
      if (this._nowMs() - this._lastTouchEventMs < 700) return;
      if (this.isTouchModeActive() && !this._usingMouseAim) return;
      const rect = this.canvas.getBoundingClientRect();
      this.input.pointerScreenX = e.clientX - rect.left;
      this.input.pointerScreenY = e.clientY - rect.top;
      this.input.hasPointer = true;
      const w = this._screenToWorld(this.input.pointerScreenX, this.input.pointerScreenY);
      this.input.pointerWorldX = w.x;
      this.input.pointerWorldY = w.y;
      this.input.mouseWorldX = w.x;
      this.input.mouseWorldY = w.y;

      if (this.phase !== 'playing') return;
      if (e.button === 0) {
        this.input.attackPressed = true;
        this.input.attackDown = true;
        this.input.attackHeld = true;
      } else if (e.button === 2) {
        e.preventDefault();
        this.input.iaiPressed = true;
      }
    };

    this._onMouseUp = (e) => {
      if (e.button === 0) {
        this.input.attackDown = false;
        this.input.attackHeld = false;
      }
    };

    this._onContextMenu = (e) => {
      e.preventDefault();
    };

    this._onBlur = () => {
      this.input.up = false;
      this.input.down = false;
      this.input.left = false;
      this.input.right = false;
      this.input.attackDown = false;
      this.input.attackHeld = false;
    };

    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onOrientationChange);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', this._onResize);
    }
    window.addEventListener('touchstart', this._onTouchStartUnlock, { passive: true });
    window.addEventListener('pointerdown', this._onPointerDownGlobal, { passive: true });
    window.addEventListener('pointermove', this._onPointerMoveGlobal, { passive: true });
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('blur', this._onBlur);
    this.canvas.addEventListener('mousedown', this._onMouseDown);
    this.canvas.addEventListener('contextmenu', this._onContextMenu);
    this.canvas.addEventListener('dblclick', this._onDblClickBlock);
    if (this.uiRoot) {
      this.uiRoot.addEventListener('dblclick', this._onDblClickBlock);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('touchend', this._onTouchEndZoomGuard, { passive: false });
      document.addEventListener('gesturestart', this._onGestureBlock, { passive: false });
      document.addEventListener('gesturechange', this._onGestureBlock, { passive: false });
    }
  }

  _unbindInputs() {
    if (!this._boundEvents || typeof window === 'undefined') return;
    this._boundEvents = false;
    if (this._orientationTimer !== null) {
      clearTimeout(this._orientationTimer);
      this._orientationTimer = null;
    }
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onOrientationChange);
    if (window.visualViewport) {
      window.visualViewport.removeEventListener('resize', this._onResize);
    }
    window.removeEventListener('touchstart', this._onTouchStartUnlock);
    window.removeEventListener('pointerdown', this._onPointerDownGlobal);
    window.removeEventListener('pointermove', this._onPointerMoveGlobal);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('blur', this._onBlur);
    if (this.canvas) {
      this.canvas.removeEventListener('mousedown', this._onMouseDown);
      this.canvas.removeEventListener('contextmenu', this._onContextMenu);
      this.canvas.removeEventListener('dblclick', this._onDblClickBlock);
    }
    if (this.uiRoot) {
      this.uiRoot.removeEventListener('dblclick', this._onDblClickBlock);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('touchend', this._onTouchEndZoomGuard);
      document.removeEventListener('gesturestart', this._onGestureBlock);
      document.removeEventListener('gesturechange', this._onGestureBlock);
    }
  }

  setPhase(nextPhase) {
    this.phase = nextPhase;
    if (nextPhase !== 'playing') {
      this.input.attackDown = false;
      this.input.attackHeld = false;
      this.input.attackPressed = false;
      this.input.iaiPressed = false;
      this.input.dashPressed = false;
      this._touchAimTarget = null;
      this.touchControls?.reset?.();
    }
    this.touchControls?.syncVisuals?.(this.state);
  }

  addShake(mag, angle = null) {
    const st = this.state;
    const scale = clamp(this.save?.settings?.screenShake ?? 1.0, 0, 1.8);
    const amount = (mag || 0) * scale;
    st.shakeMag = Math.min(26, Math.max(st.shakeMag || 0, amount) + amount * 0.25);
    if (angle !== null && Number.isFinite(angle)) {
      st.shakeDirX = clamp((st.shakeDirX || 0) + Math.cos(angle) * 0.8, -1.5, 1.5);
      st.shakeDirY = clamp((st.shakeDirY || 0) + Math.sin(angle) * 0.8, -1.5, 1.5);
    }
  }

  applySettings(settings) {
    if (!settings) return;
    this.audio.setMasterVolume(settings.masterVol ?? 0.75);
    this.audio.setBgmVolume(settings.bgmVol ?? 0.45);
    this.audio.setMuted(Boolean(settings.muted));
    this.state.save = this.save;
    this.state.shakeScale = clamp(settings.screenShake ?? 1.0, 0, 1.8);
    if (settings.touchControlsMode === 'off') {
      this._usingMouseAim = true;
      this.touchControls?.reset?.();
      this._touchAimTarget = null;
    } else if (settings.touchControlsMode === 'on') {
      this._usingMouseAim = false;
    }
    this._syncTouchBodyClass();
    this.touchControls?.setJoystickMode?.(settings.joystickMode === 'fixed' ? 'fixed' : 'dynamic');
    this.touchControls?.syncVisuals?.(this.state);
  }

  /* -----------------------------------------------------------------------
   * UI Bridge Methods (called directly by UIManager)
   * ----------------------------------------------------------------------- */

  openWeaponSelect(mode = 'adventure') {
    this._unlockAudioOnce();
    this.ui?.showScreen?.('weapon_select', { mode });
  }

  openStele() {
    this._unlockAudioOnce();
    this.ui?.showScreen?.('stele');
  }

  openCodex() {
    this._unlockAudioOnce();
    this.ui?.showScreen?.('codex', { tab: 'enemies' });
  }

  openMap() {
    const run = this.run;
    if (!run) return this.returnToTitle();
    this.setPhase('map');
    this.audio.setBgmMode('menu');
    this.ui?.showScreen?.('map', {
      run,
      actIndex: run.actIndex,
      map: run.actMap,
      currentNodeId: run.currentNodeId,
      reachableIds: run.reachableNodeIds
    });
  }

  startAdventure(weaponId = 'yukibashiri') {
    this._unlockAudioOnce();
    this._lastWeaponId = weaponId;
    this.runManager.startNewRun(weaponId);
  }

  startShura(weaponId = 'yukibashiri') {
    this._unlockAudioOnce();
    this._lastWeaponId = weaponId;
    this.runManager.startNewRun(weaponId, { endless: true });
  }

  selectShuraEdict(edictId) {
    return this.runManager.applyShuraEdict(edictId);
  }

  startDojo(weaponId = 'yukibashiri') {
    this._unlockAudioOnce();
    this._lastWeaponId = weaponId;
    this.runManager.startDojo(weaponId);
  }

  restartRun() {
    this._unlockAudioOnce();
    const wid = this.run?.weaponId || this._lastWeaponId || 'yukibashiri';
    if (this.run?.mode === 'dojo') {
      this.runManager.startDojo(wid);
    } else if (this.run?.startedInShura || (this.run?.shuraDepth || 0) >= 1) {
      this.runManager.startNewRun(wid, { endless: true });
    } else {
      this.runManager.startNewRun(wid);
    }
  }

  returnToTitle() {
    this.runManager.run = null;
    this.state.run = null;
    this.state.player = null;
    this.state.enemies = [];
    this.state.boss = null;
    this.state.projectiles = [];
    this.state.props = [];
    // Also clear hazard/shadow/bossClones on returnToTitle
    this.state.pendingSpawns = [];
    this.state.delayedCuts = [];
    this.state.hazardRings = [];
    this.state.lotusSeals = [];
    this.state.shadowSlashes = [];
    this.state.bossClones = [];
    this.state.telegraphs = [];
    this.state.inkClones = [];
    this.state.inkDomains = [];
    this.state.orbitSwords = [];
    this.state.taijiArrays = [];
    this.state.lotusMarks = [];
    this.state.zoomPunch = 0;
    this.state.shuraDepth = 0;
    this.state.activeEdicts = [];
    this.state.shuraBeacons = [];
    this.state.shuraEdictChoices = [];
    this.state.encounterMeta = null;
    this.state.reinforceGraceSec = 0;
    this.state.reinforceTimer = 0;
    this.state.beaconInterval = 0;
    this.state.shuraBeaconTimer = 0;
    this.state._beaconToggle = 0;
    this.state.themeId = 'act1_sakura';
    this.env.setTheme('act1_sakura');
    this.vfx.resetForRoom('act1_sakura');
    this._demoPlayer = createDemoSwordsman();
    this.setPhase('title');
    this.audio.setBgmMode('menu');
    this.ui?.showScreen?.('title');
  }

  togglePause() {
    if (this.phase === 'paused') {
      this.resume();
      return;
    }
    if (this.phase === 'playing' || this.phase === 'map') {
      this._pausePrevPhase = this.phase;
      this.setPhase('paused');
      this.ui?.showScreen?.('pause', { from: this._pausePrevPhase === 'map' ? 'map' : 'hud' });
    }
  }

  resume() {
    if (this.phase !== 'paused') return;
    const prev = this._pausePrevPhase || 'playing';
    this.setPhase(prev);
    if (prev === 'map') {
      this.openMap();
    } else {
      this.ui?.showScreen?.('hud', { state: this.state });
    }
  }

  selectMapNode(nodeId) {
    return this.runManager.selectMapNode(nodeId);
  }

  pickPerk(perkId) {
    return this.runManager.pickPerk(perkId);
  }

  rerollPerks() {
    return this.runManager.rerollPerks();
  }

  closeDraft() {
    if (this.run?.mode === 'dojo') {
      this.setPhase('playing');
      this.ui?.showScreen?.('hud', { state: this.state });
    } else {
      this.openMap();
    }
  }

  openDojoPerkDraft() {
    this.runManager.openPerkDraft(true);
  }

  resetDojo() {
    this.runManager.resetDojo();
  }

  spawnDojoDummy(kind) {
    return this.runManager.spawnDojoDummy(kind);
  }

  applyTeahouseChoice(choiceId, upgradePerkId) {
    return this.runManager.applyTeahouseChoice(choiceId, upgradePerkId);
  }

  buyShopItem(category, index) {
    return this.runManager.buyShopItem(category, index);
  }

  chooseShrineOption(choiceId) {
    return this.runManager.chooseShrineOption(choiceId);
  }

  advanceNextAct() {
    return this.runManager.advanceNextAct();
  }

  enterShuraEndless() {
    return this.runManager.enterShuraEndless();
  }

  finishRun(victory) {
    return this.runManager.finishRun(victory);
  }

  getBestiaryData() {
    return {
      enemies: ENEMY_CATALOG,
      bosses: BOSS_CATALOG
    };
  }

  /* -----------------------------------------------------------------------
   * Simulation Step (called each RAF frame or deterministically in Node tests)
   * ----------------------------------------------------------------------- */

  _updateCamera(realDt, targetX, targetY) {
    const scale = Math.max(0.1, this.viewScale);
    const halfViewW = (this.viewportW * 0.5) / scale;
    const halfViewH = (this.viewportH * 0.5) / scale;
    const spring = clamp(realDt * 7.5, 0, 1);

    const padX = 48;
    const padTop = 44;
    const isPortraitTouch = this.isTouchModeActive() && this.viewportW < this.viewportH;
    const padBottom = isPortraitTouch ? 116 : 44;

    const arenaSpansX = ARENA.W + padX * 2 > halfViewW * 2;
    const arenaSpansY = ARENA.H + padTop + padBottom > halfViewH * 2;

    let desiredX;
    let minX;
    let maxX;
    if (arenaSpansX) {
      desiredX = targetX;
      minX = halfViewW - padX;
      maxX = ARENA.W + padX - halfViewW;
    } else {
      desiredX = lerp(ARENA.W * 0.5, targetX, 0.24);
      const slackX = Math.max(60, ARENA.W * 0.14 / Math.max(0.8, scale));
      minX = ARENA.W * 0.5 - slackX;
      maxX = ARENA.W * 0.5 + slackX;
    }

    let desiredY;
    let minY;
    let maxY;
    if (arenaSpansY) {
      desiredY = isPortraitTouch ? targetY + 34 : targetY;
      minY = halfViewH - padTop;
      maxY = ARENA.H + padBottom - halfViewH;
    } else {
      desiredY = lerp(ARENA.H * 0.5, targetY, 0.22);
      const slackY = Math.max(40, ARENA.H * 0.14 / Math.max(0.8, scale));
      minY = ARENA.H * 0.5 - slackY;
      maxY = ARENA.H * 0.5 + slackY;
    }

    this.camX = lerp(this.camX, desiredX, spring);
    this.camY = lerp(this.camY, desiredY, spring);
    this.camX = clamp(this.camX, Math.min(minX, maxX), Math.max(minX, maxX));
    this.camY = clamp(this.camY, Math.min(minY, maxY), Math.max(minY, maxY));
  }

  _computeTouchAimAngle(player, moveX, moveY) {
    const st = this.state;
    const stickMag = Math.hypot(moveX || 0, moveY || 0);
    const stickAngle = stickMag > 0.01 ? Math.atan2(moveY, moveX) : null;

    // 0. Explicit touch drag aim takes top precedence
    if (this.touchControls && this.touchControls.manualAimAngle !== null && Number.isFinite(this.touchControls.manualAimAngle)) {
      this._touchAimTarget = null;
      return this.touchControls.manualAimAngle;
    }

    // 1. Priority 1: Parry Assist (telegraphed parryable enemy/boss <= 270px or incoming enemy projectile <= 210px)
    let bestParryTarget = null;
    let bestParryScore = Infinity;

    const checkParryEntity = (ent) => {
      if (!ent || ent.dead || !ent.parryable) return;
      const d = dist(player.x, player.y, ent.x, ent.y);
      if (d <= 270) {
        if (d < bestParryScore) {
          bestParryScore = d;
          bestParryTarget = { x: ent.x, y: ent.y, radius: ent.radius || 26, kind: 'parry' };
        }
      }
    };

    const enemies = Array.isArray(st.enemies) ? st.enemies : [];
    for (let i = 0; i < enemies.length; i++) {
      checkParryEntity(enemies[i]);
    }
    checkParryEntity(st.boss);

    const projectiles = Array.isArray(st.projectiles) ? st.projectiles : [];
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      if (!p || p.dead || p.fromPlayer) continue;
      const d = dist(player.x, player.y, p.x, p.y);
      if (d > 210) continue;
      const vx = p.vx || 0;
      const vy = p.vy || 0;
      const speed = Math.hypot(vx, vy);
      let headingTowardPlayer = true;
      if (speed > 20 && d > 1) {
        const toPx = (player.x - p.x) / d;
        const toPy = (player.y - p.y) / d;
        const dot = (vx / speed) * toPx + (vy / speed) * toPy;
        headingTowardPlayer = dot >= 0.15;
      }
      if (headingTowardPlayer) {
        const score = d + 12; // tiny edge to melee parryable enemy at equal range
        if (score < bestParryScore) {
          bestParryScore = score;
          bestParryTarget = { x: p.x, y: p.y, radius: p.radius || 16, kind: 'projectile' };
        }
      }
    }

    if (bestParryTarget) {
      this._touchAimTarget = bestParryTarget;
      return angleTo(player.x, player.y, bestParryTarget.x, bestParryTarget.y);
    }

    // 2. Priority 2: Combat Target Assist (nearest alive enemy/boss/dummy within 440px, biased toward stick cone)
    let bestTarget = null;
    let bestScore = Infinity;
    const coneLimit = (75 * Math.PI) / 180;

    const considerTarget = (ent, isDummyProp = false) => {
      if (!ent || ent.dead || ent.broken || ent.destroyed) return;
      const d = dist(player.x, player.y, ent.x, ent.y);
      if (d > 440) return;
      const ang = angleTo(player.x, player.y, ent.x, ent.y);
      let score = d + (isDummyProp ? 36 : 0);
      if (stickMag > 0.2 && stickAngle !== null) {
        const ad = Math.abs(angleDiff(stickAngle, ang));
        if (ad <= coneLimit) {
          score = d * (0.45 + 0.55 * (ad / coneLimit)) + (isDummyProp ? 28 : 0);
        } else {
          score = d * 2.4 + 260 + (isDummyProp ? 36 : 0);
        }
      }
      if (score < bestScore) {
        bestScore = score;
        bestTarget = { x: ent.x, y: ent.y, radius: ent.radius || 24, kind: 'target' };
      }
    };

    for (let i = 0; i < enemies.length; i++) {
      considerTarget(enemies[i], false);
    }
    considerTarget(st.boss, false);
    const props = Array.isArray(st.props) ? st.props : [];
    for (let i = 0; i < props.length; i++) {
      if (props[i] && props[i].type === 'dummy') {
        considerTarget(props[i], true);
      }
    }

    if (bestTarget) {
      this._touchAimTarget = bestTarget;
      return angleTo(player.x, player.y, bestTarget.x, bestTarget.y);
    }

    // 3. Priority 3: Stick direction or keep current facing aim
    this._touchAimTarget = null;
    if (stickMag > 0.15 && stickAngle !== null) {
      return stickAngle;
    }
    return Number.isFinite(player.aimAngle) ? player.aimAngle : (player.facing < 0 ? Math.PI : 0);
  }

  _pickShuraBeaconPoint(player, existingBeacons = []) {
    const minX = ARENA.MARGIN + 110;
    const maxX = ARENA.W - ARENA.MARGIN - 110;
    const minY = ARENA.MARGIN + 110;
    const maxY = ARENA.H - ARENA.MARGIN - 110;
    const px = player ? player.x : ARENA.W * 0.5;
    const py = player ? player.y : ARENA.H * 0.5;
    let best = { x: minX + 120, y: minY + 120 };
    let bestScore = -1;
    for (let i = 0; i < 24; i++) {
      const x = Math.round(minX + Math.random() * (maxX - minX));
      const y = Math.round(minY + Math.random() * (maxY - minY));
      const dP = dist(x, y, px, py);
      let minOther = 9999;
      if (Array.isArray(existingBeacons)) {
        for (let j = 0; j < existingBeacons.length; j++) {
          const b = existingBeacons[j];
          if (b && !b.broken && !b.destroyed) {
            minOther = Math.min(minOther, dist(x, y, b.x, b.y));
          }
        }
      }
      if (dP >= 150 && minOther >= 110) {
        return { x, y };
      }
      const score = Math.min(dP, 180) + Math.min(minOther, 140) * 1.2;
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
    return best;
  }

  _updateShakeAndFlashes(realDt) {
    const st = this.state;
    if ((st.shake || 0) > 0) {
      st.shakeMag = Math.min(26, Math.max(st.shakeMag || 0, st.shake));
      st.shake = 0;
    }

    if (st.shakeMag > 0.05) {
      const ang = Math.random() * Math.PI * 2;
      st.shakeX = Math.cos(ang) * st.shakeMag + (st.shakeDirX || 0) * st.shakeMag * 0.45;
      st.shakeY = Math.sin(ang) * st.shakeMag + (st.shakeDirY || 0) * st.shakeMag * 0.45;
      st.shakeMag *= Math.pow(0.0012, realDt);
      st.shakeDirX = (st.shakeDirX || 0) * Math.pow(0.01, realDt);
      st.shakeDirY = (st.shakeDirY || 0) * Math.pow(0.01, realDt);
    } else {
      st.shakeMag = 0;
      st.shakeX = 0;
      st.shakeY = 0;
    }

    if (st.parryFlash > 0) st.parryFlash = Math.max(0, st.parryFlash - realDt * 4.5);
    if (st.hurtFlash > 0) st.hurtFlash = Math.max(0, st.hurtFlash - realDt * 3.8);
    if ((st.zoomPunch || 0) > 0.0005) {
      st.zoomPunch *= Math.pow(0.002, realDt);
    } else {
      st.zoomPunch = 0;
    }
  }

  _updateDemoSwordsman(realDt) {
    const dp = this._demoPlayer;
    if (!dp) return;
    const w = getWeaponById('yukibashiri');
    dp._demoTimer -= realDt;

    // Gentle pacing + occasional demonstration crescent slash or Iai dash
    const dx = dp._demoTargetX - dp.x;
    const dy = dp._demoTargetY - dp.y;
    const d = Math.hypot(dx, dy);
    const isMoving = d > 18;
    if (isMoving) {
      dp.vx = (dx / d) * 115;
      dp.vy = (dy / d) * 115;
      dp.x += dp.vx * realDt;
      dp.y += dp.vy * realDt;
      dp.facing = dp.vx >= 0 ? 1 : -1;
      dp.aimAngle = Math.atan2(dp.vy, dp.vx);
    } else {
      dp.vx = 0;
      dp.vy = 0;
    }

    // Apply demonstration lunge decay
    dp.x += (dp.lungeVx || 0) * realDt;
    dp.y += (dp.lungeVy || 0) * realDt;
    const damp = Math.pow(COMBAT_PHYSICS.LUNGE_DAMPING, realDt);
    dp.lungeVx = (dp.lungeVx || 0) * damp;
    dp.lungeVy = (dp.lungeVy || 0) * damp;
    dp.x = clamp(dp.x, ARENA.MARGIN + 180, ARENA.W - ARENA.MARGIN - 120);
    dp.y = clamp(dp.y, ARENA.MARGIN + 160, ARENA.H - ARENA.MARGIN - 120);

    if (dp.sheatheTimer > 0) dp.sheatheTimer = Math.max(0, dp.sheatheTimer - realDt);
    if (dp.guardGlintTimer > 0) dp.guardGlintTimer = Math.max(0, dp.guardGlintTimer - realDt);
    if (dp.activeSlashTimer > 0) dp.activeSlashTimer = Math.max(0, dp.activeSlashTimer - realDt);

    if (dp._demoTimer <= 0) {
      dp._demoStep = (dp._demoStep + 1) % 4;
      if (dp._demoStep === 1 || dp._demoStep === 2) {
        const isHeavy = dp._demoStep === 2;
        const angle = dp._demoStep === 1 ? -0.45 : Math.PI - 0.35;
        const dir = dp._demoStep === 1 ? 1 : -1;
        dp.facing = Math.cos(angle) >= 0 ? 1 : -1;
        dp.aimAngle = angle;
        dp.activeSlashAngle = angle;
        dp.activeSlashTimer = 0.24;
        dp.lungeVx = Math.cos(angle) * (isHeavy ? 310 : 260);
        dp.lungeVy = Math.sin(angle) * (isHeavy ? 310 : 260);
        this.vfx.spawnSlash({
          x: dp.x,
          y: dp.y,
          angle,
          dir,
          radius: isHeavy ? 132 : 118,
          heavy: isHeavy,
          fillStyle: isHeavy ? w.palette.slashFillHeavy : w.palette.slashFillLight,
          edgeStroke: isHeavy ? w.palette.slashEdgeHeavy : w.palette.slashEdgeLight
        });
        const tipX = dp.x + Math.cos(angle) * (isHeavy ? 72 : 58);
        const tipY = dp.y + Math.sin(angle) * (isHeavy ? 72 : 58);
        this.vfx?.spawnCutLine?.(
          tipX,
          tipY,
          angle + dir * 0.26,
          isHeavy ? 185 : 132,
          isHeavy ? w.palette.iaiColor : '#fffdf7',
          isHeavy ? 5.2 : 3.4
        );
        this.vfx?.spawnHitSparks?.(
          tipX,
          tipY,
          angle,
          isHeavy ? 14 : 8,
          isHeavy ? '#ffd670' : '#dceaf5',
          isHeavy
        );
        this.vfx?.spawnShockwave?.(
          dp.x + Math.cos(angle) * 28,
          dp.y + Math.sin(angle) * 28,
          isHeavy ? 136 : 92,
          isHeavy ? w.palette.iaiColor : w.palette.slashEdgeLight,
          isHeavy ? 2.8 : 1.9
        );
        this.vfx?.applyWindImpulse?.(dp.x, dp.y, angle, isHeavy ? 300 : 240, isHeavy ? 400 : 320);
        this.env?.addWaterRipple?.(dp.x, dp.y, isHeavy ? 1.15 : 0.78);
        dp._demoTimer = 1.45;
      } else if (dp._demoStep === 3) {
        // Graceful demonstration Iai dash blowing cherry petals across courtyard
        const sx = dp.x;
        const sy = dp.y;
        const angle = sx > ARENA.W * 0.65 ? Math.PI + 0.12 : -0.14;
        const ex = clamp(sx + Math.cos(angle) * 270, ARENA.MARGIN + 220, ARENA.W - ARENA.MARGIN - 120);
        const ey = clamp(sy + Math.sin(angle) * 270, ARENA.MARGIN + 180, ARENA.H - ARENA.MARGIN - 140);
        dp.x = ex;
        dp.y = ey;
        dp.facing = Math.cos(angle) >= 0 ? 1 : -1;
        dp.aimAngle = angle;
        dp.sheatheTimer = 0.62;
        dp.guardGlintTimer = 0.52;
        this.vfx.spawnIaiRibbon(sx, sy, ex, ey, w.palette.iaiColor);
        const midX = (sx + ex) * 0.5;
        const midY = (sy + ey) * 0.5;
        const dashLen = Math.hypot(ex - sx, ey - sy);
        this.vfx?.spawnCutLine?.(midX, midY, angle, dashLen * 1.18, '#ffffff', 4.8);
        // Crisp crossed sheathe glint at endpoint
        this.vfx?.spawnCutLine?.(ex + dp.facing * 6, ey - 10, 0.2, 68, '#fff7d6', 3.4);
        this.vfx?.spawnCutLine?.(ex + dp.facing * 6, ey - 10, Math.PI * 0.5 + 0.2, 54, w.palette.iaiColor, 2.8);
        this.vfx?.spawnShockwave?.(ex, ey, 118, w.palette.iaiColor, 2.4);
        this.vfx?.spawnHitSparks?.(ex, ey - 8, angle + Math.PI, 12, '#ffe194', true);
        this.vfx?.applyWindImpulse?.(ex, ey, angle, 320, 420);
        this.env?.addWaterRipple?.(sx, sy, 0.9);
        this.env?.addWaterRipple?.(ex, ey, 1.38);
        for (let k = 0; k < 5; k++) {
          this.vfx.spawnAfterimage(lerp(sx, ex, k / 5), lerp(sy, ey, k / 5), dp.facing, w.palette.iaiColor, 0);
        }
        dp._demoTimer = 2.6;
      } else {
        dp._demoTargetX = ARENA.W * 0.6 + (Math.random() - 0.5) * 240;
        dp._demoTargetY = ARENA.H * 0.52 + (Math.random() - 0.5) * 180;
        dp._demoTimer = 2.2;
      }
    }

    updateProceduralGait(dp, isMoving, realDt, this.timeSec);
  }

  _processLiveCombatHooks() {
    const st = this.state;
    const run = this.run;
    if (!run) return;

    // Track enemy deaths cleanly
    for (let i = st.enemies.length - 1; i >= 0; i--) {
      const e = st.enemies[i];
      if (!e) {
        st.enemies.splice(i, 1);
        continue;
      }
      if (e.dead || (e.hp ?? 0) <= 0) {
        if (!e._killRecorded) {
          this.runManager.recordKill(e);
        }
        st.enemies.splice(i, 1);
      }
    }

    if (st.boss && (st.boss.dead || (st.boss.hp ?? 0) <= 0)) {
      if (!st.boss._killRecorded) {
        this.runManager.recordKill(st.boss);
      }
      st.boss.dead = true;
    }

    // Keep run mirrors synced
    run.combo = st.combo || 0;
    run.comboRank = st.comboRank || 'D';
    run.maxCombo = Math.max(run.maxCombo || 0, st.maxCombo || 0, st.combo || 0);
    st.maxCombo = run.maxCombo;
    st.silver = run.silver;
    st.jadeSouls = this.save?.jadeSouls || 0;
    run.hp = st.player ? st.player.hp : run.hp;
    run.maxHp = st.player ? st.player.maxHp : run.maxHp;
    run.shield = st.player ? (st.player.shield || 0) : run.shield;
    run.boss = st.boss;
  }

  step(realDt) {
    const dtClamped = clamp(realDt || 0.016, 0, 0.05);
    this.timeSec += dtClamped;

    // Always decay camera shake & screen flash timers even during hitstop or pause
    this._updateShakeAndFlashes(dtClamped);

    if (this.phase === 'paused') {
      return;
    }

    this.env.update(dtClamped, this.timeSec);

    if (this.phase !== 'playing') {
      this._updateDemoSwordsman(dtClamped);
      this.vfx.update(dtClamped, dtClamped, false, this.state.themeId);
      this._updateCamera(dtClamped, ARENA.W * 0.5, ARENA.H * 0.5);
      return;
    }

    const st = this.state;
    const run = this.run;
    const player = st.player;

    if (!player || !run) return;

    // Update world pointer coordinate from screen pointer + latest camera
    if (this.input.hasPointer) {
      const worldPt = this._screenToWorld(this.input.pointerScreenX, this.input.pointerScreenY);
      this.input.pointerWorldX = worldPt.x;
      this.input.pointerWorldY = worldPt.y;
      this.input.mouseWorldX = worldPt.x;
      this.input.mouseWorldY = worldPt.y;
    }

    // Track elapsed combat duration
    run.elapsedSec = (run.elapsedSec || 0) + dtClamped;

    // HITSTOP FREEZE: sample inputs into buffer so zero presses drop during freeze frames
    if (st.hitstop > 0) {
      const tc = this.touchControls;
      const attackPressed = this.input.attackPressed || Boolean(tc?.attackPressed);
      const iaiPressed = this.input.iaiPressed || Boolean(tc?.iaiPressed);
      const dashPressed = this.input.dashPressed || Boolean(tc?.dashPressed);
      const attackHeld = this.input.attackHeld || Boolean(tc?.attackHeld);

      if (dashPressed) {
        bufferPlayerAction(player, 'dash');
      } else if (iaiPressed) {
        bufferPlayerAction(player, 'iai');
      } else if (attackPressed) {
        bufferPlayerAction(player, 'slash');
      }
      if (player.isCharging && (player.chargeTimer || 0) >= 0.30 && !attackHeld) {
        bufferPlayerAction(player, 'charge_release');
        player.isCharging = false;
        player.chargeTimer = 0;
      }

      this.input.attackPressed = false;
      this.input.iaiPressed = false;
      this.input.dashPressed = false;
      tc?.consumeEdgeTriggers?.();

      st.hitstop = Math.max(0, st.hitstop - dtClamped);
      this.vfx.update(0, dtClamped, true, st.themeId);
      this._updateCamera(dtClamped, player.x, player.y);
      return;
    }

    // Perfect-dodge bullet time slowmo
    if (st.slowmoTimer > 0) {
      st.slowmoTimer = Math.max(0, st.slowmoTimer - dtClamped);
      st.timeScale = st.slowmoTimer > 0 ? 0.36 : 1.0;
    } else {
      st.timeScale = 1.0;
    }

    const simDt = dtClamped * st.timeScale;

    // Update wave summoning telegraphs
    this.runManager.updatePendingSpawns(simDt);

    // Update player (merge keyboard + touch controls seamlessly)
    const tc = this.touchControls;
    const kbMx = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    const kbMy = (this.input.down ? 1 : 0) - (this.input.up ? 1 : 0);
    const touchMode = this.isTouchModeActive();
    const tcMoveLen = tc ? Math.hypot(tc.moveX || 0, tc.moveY || 0) : 0;
    const moveX = tcMoveLen > 0.01 ? tc.moveX : kbMx;
    const moveY = tcMoveLen > 0.01 ? tc.moveY : kbMy;
    const useTouchAim = touchMode && (this.save?.settings?.touchControlsMode === 'on' || !this._usingMouseAim);

    let playerInput;
    if (useTouchAim) {
      const aimAngle = this._computeTouchAimAngle(player, moveX, moveY);
      playerInput = {
        up: this.input.up,
        down: this.input.down,
        left: this.input.left,
        right: this.input.right,
        moveX,
        moveY,
        aimAngle,
        attackPressed: this.input.attackPressed || Boolean(tc?.attackPressed),
        attackHeld: this.input.attackHeld || Boolean(tc?.attackHeld),
        iaiPressed: this.input.iaiPressed || Boolean(tc?.iaiPressed),
        dashPressed: this.input.dashPressed || Boolean(tc?.dashPressed)
      };
    } else {
      this._touchAimTarget = null;
      if (tc && (tc.attackPressed || tc.attackHeld || tc.iaiPressed || tc.dashPressed || tcMoveLen > 0.01)) {
        playerInput = {
          ...this.input,
          moveX,
          moveY,
          attackPressed: this.input.attackPressed || Boolean(tc.attackPressed),
          attackHeld: this.input.attackHeld || Boolean(tc.attackHeld),
          iaiPressed: this.input.iaiPressed || Boolean(tc.iaiPressed),
          dashPressed: this.input.dashPressed || Boolean(tc.dashPressed)
        };
      } else {
        playerInput = this.input;
      }
    }

    updatePlayer(player, playerInput, st, simDt, this.timeSec);

    // Throttled shallow-water ripple interaction when dashing, slashing, or sprinting
    this._waterRippleTimer = Math.max(0, (this._waterRippleTimer || 0) - dtClamped);
    if (this._waterRippleTimer <= 0) {
      const isDashing = (player.dashTimer || 0) > 0 || (player.iaiDashTimer || 0) > 0;
      const isSlashing = (player.activeSlashTimer || 0) > 0;
      const speedSq = (player.vx || 0) * (player.vx || 0) + (player.vy || 0) * (player.vy || 0);
      const lungeSq = (player.lungeVx || 0) * (player.lungeVx || 0) + (player.lungeVy || 0) * (player.lungeVy || 0);
      if (isDashing || isSlashing || speedSq > 120 * 120 || lungeSq > 140 * 140) {
        this.env?.addWaterRipple?.(player.x, player.y, isDashing ? 1.4 : 0.8);
        this._waterRippleTimer = 0.18;
      }
    }

    // Clear one-shot edge triggers AFTER player reads them
    this.input.attackPressed = false;
    this.input.iaiPressed = false;
    this.input.dashPressed = false;
    tc?.consumeEdgeTriggers?.();

    // Update delayed Iai cross-slashes
    updateDelayedCuts(st, simDt);

    // Update props hit flash decay
    for (let i = 0; i < st.props.length; i++) {
      if (st.props[i].hitFlash > 0) {
        st.props[i].hitFlash = Math.max(0, st.props[i].hitFlash - simDt * 6);
      }
    }

    // Update enemies, boss, projectiles, and combat extras (ink clones, orbit swords, taiji arrays, shura beacons)
    updateEnemies(st, simDt, this.timeSec);
    if (st.boss && !st.boss.dead) {
      updateBoss(st.boss, st, simDt, this.timeSec);
    }
    updateProjectiles(st, simDt, this.timeSec);
    updateCombatExtras(st, simDt, this.timeSec);

    // Interactive Shura Endless dynamics: wave reinforcement pressure & spawnable spirit beacons
    if (
      run.mode !== 'dojo'
      && !run.roomCleared
      && !run.finished
      && (st.shuraDepth || 0) >= 1
      && (run.currentNodeType === 'combat' || run.currentNodeType === 'elite')
    ) {
      if ((st.reinforceGraceSec || 0) > 0 && run.waveIndex + 1 < (run.currentWaves?.length || 0)) {
        const accel = hasShuraEdict(st, 'edict_relentless_tide') ? 1.25 : 1.0;
        st.reinforceTimer = (st.reinforceTimer || 0) + simDt * accel;
        if (st.reinforceTimer >= st.reinforceGraceSec) {
          this.runManager.spawnNextWaveEarly();
        }
      }

      if ((st.beaconInterval || 0) > 0) {
        st.shuraBeaconTimer = (st.shuraBeaconTimer ?? st.beaconInterval) - simDt;
        const maxBeacons = hasShuraEdict(st, 'edict_thunder_altar') ? 3 : 2;
        if (st.shuraBeaconTimer <= 0) {
          const activeCount = Array.isArray(st.shuraBeacons) ? st.shuraBeacons.length : 0;
          if (activeCount < maxBeacons) {
            const pt = this._pickShuraBeaconPoint(player, st.shuraBeacons);
            const preferThunder = hasShuraEdict(st, 'edict_thunder_altar');
            st._beaconToggle = (st._beaconToggle || 0) + 1;
            const kind = preferThunder
              ? (st._beaconToggle % 3 === 0 ? 'sakura' : 'thunder')
              : (st._beaconToggle % 2 === 1 ? 'thunder' : 'sakura');
            spawnShuraBeacon(st, pt.x, pt.y, kind);
            this.vfx.spawnFloatingText(pt.x, pt.y - 68, '灵柱降临·斩破夺势!', '#c49133', 1.18);
          }
          st.shuraBeaconTimer = st.beaconInterval;
        }
      }
    }

    // Update VFX with full wind & particle physics
    this.vfx.update(simDt, dtClamped, false, st.themeId);

    // Process deaths & sync run counters
    this._processLiveCombatHooks();

    // Check player defeat (Paper Doll / Fox Mask revive handled inside damagePlayer)
    if (player.hp <= 0 && !run.finished && run.mode !== 'dojo') {
      this.runManager.finishRun(false);
      return;
    } else if (player.hp <= 0 && run.mode === 'dojo') {
      // Keep player alive cleanly in Dojo practice
      player.hp = player.maxHp;
      this.vfx.spawnFloatingText(player.x, player.y - 34, '道场护体 · 已复原', '#2e8b7d', 1.1);
    }

    // Check wave advancement or room clear
    this.runManager.checkWaveAndRoomProgress();

    // Spring camera toward player
    this._updateCamera(dtClamped, player.x, player.y);

    // Keep touch control rings & charge badges smooth
    this.touchControls?.syncVisuals?.(st);

    // Throttled HUD sync (~30Hz max, UIManager caches DOM writes internally)
    this._hudSyncAccum += dtClamped;
    if (this._hudSyncAccum >= 0.032) {
      this._hudSyncAccum = 0;
      this.ui?.syncHud?.(st);
    }
  }

  /* -----------------------------------------------------------------------
   * Rendering (strict bright daylight Japanese watercolor aesthetic)
   * ----------------------------------------------------------------------- */

  _renderInkDomainField(ctx, field, idx = 0, defaultRadius = 185, defaultMaxT = 4.5) {
    if (!field) return;
    const r = field.radius || defaultRadius;
    const cur = field.timer ?? field.life ?? 1;
    const maxT = Math.max(0.1, field.maxTimer ?? field.maxLife ?? defaultMaxT);
    const lifeRatio = clamp(cur / maxT, 0, 1);
    const fadeIn = clamp((maxT - cur) / 0.25, 0, 1);
    const alpha = lifeRatio * (0.25 + fadeIn * 0.75);
    const pulse = 1 + Math.sin(this.timeSec * 3.1 + idx) * 0.025;
    ctx.save();
    ctx.translate(field.x, field.y);
    ctx.globalAlpha = clamp(0.68 * alpha, 0, 0.75);

    // Diffused sumi-e wash core (high-readability bright daylight rice-paper aesthetic)
    const inkGrad = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r * pulse);
    inkGrad.addColorStop(0, 'rgba(241, 245, 249, 0.28)');
    inkGrad.addColorStop(0.45, 'rgba(51, 65, 85, 0.16)');
    inkGrad.addColorStop(0.84, 'rgba(30, 41, 59, 0.24)');
    inkGrad.addColorStop(1, 'rgba(30, 41, 59, 0)');
    ctx.fillStyle = inkGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Outer counter-rotating brush dashed ring + 6 orbiting ink droplets
    ctx.save();
    ctx.rotate(-this.timeSec * 0.42 + idx * 0.7);
    ctx.strokeStyle = field.color || '#2c3e50';
    ctx.lineWidth = 3.6;
    ctx.setLineDash([22, 10, 8, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#334155';
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI * 2 * k) / 6;
      const dr = r * (0.78 + Math.sin(this.timeSec * 2 + k) * 0.06);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * dr, Math.sin(a) * dr, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Counter-rotating inner yin-yang arc ring
    ctx.save();
    ctx.rotate(this.timeSec * 0.58);
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.62)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -r * 0.28, r * 0.28, -Math.PI * 0.5, Math.PI * 0.5, false);
    ctx.arc(0, r * 0.28, r * 0.28, -Math.PI * 0.5, Math.PI * 0.5, true);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  _renderGroundOverlays(ctx) {
    const st = this.state;

    // 1. Taiji ink arrays on floor (combat.js uses timer / maxTimer)
    if (Array.isArray(st.taijiArrays)) {
      for (let i = 0; i < st.taijiArrays.length; i++) {
        const arr = st.taijiArrays[i];
        if (!arr) continue;
        if (arr.isInkDomain) {
          this._renderInkDomainField(ctx, arr, i, 175, 4);
          continue;
        }
        const r = arr.radius || 175;
        const cur = arr.timer ?? arr.life ?? 1;
        const maxT = Math.max(0.1, arr.maxTimer ?? arr.maxLife ?? 4);
        const alpha = clamp(cur / maxT, 0, 1);
        ctx.save();
        ctx.translate(arr.x, arr.y);
        ctx.rotate(this.timeSec * 0.65);
        ctx.globalAlpha = 0.45 * alpha;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.46)';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 3.2;
        ctx.setLineDash([18, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        // Subtle taiji S-divider
        ctx.beginPath();
        ctx.arc(0, -r * 0.31, r * 0.31, -Math.PI * 0.5, Math.PI * 0.5, false);
        ctx.arc(0, r * 0.31, r * 0.31, -Math.PI * 0.5, Math.PI * 0.5, true);
        ctx.stroke();
        if (arr.enhanced || arr.isDomain || r >= 200) {
          const wash = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r);
          wash.addColorStop(0, 'rgba(51, 65, 85, 0.08)');
          wash.addColorStop(0.75, 'rgba(51, 65, 85, 0.16)');
          wash.addColorStop(1, 'rgba(51, 65, 85, 0)');
          ctx.fillStyle = wash;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.04, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 1b. Ink乾坤 domains (state.inkDomains) — lush diffused daylight sumi-e field
    if (Array.isArray(st.inkDomains)) {
      for (let i = 0; i < st.inkDomains.length; i++) {
        this._renderInkDomainField(ctx, st.inkDomains[i], i, 185, 4.5);
      }
    }

    // 1c. Subtle ground aura under enemies with active soulDrainTimer (non-occluding beneath sprites)
    if (Array.isArray(st.enemies)) {
      for (let i = 0; i < st.enemies.length; i++) {
        const e = st.enemies[i];
        if (!e || e.dead || !((e.soulDrainTimer || 0) > 0)) continue;
        const r = Math.max(38, (e.radius || 24) * 2.2);
        ctx.save();
        ctx.translate(e.x, e.y + 4);
        ctx.globalAlpha = 0.24 + Math.sin(this.timeSec * 7 + i) * 0.06;
        const sg = ctx.createRadialGradient(0, 0, 6, 0, 0, r);
        sg.addColorStop(0, 'rgba(138, 63, 128, 0.22)');
        sg.addColorStop(0.8, 'rgba(100, 48, 104, 0.14)');
        sg.addColorStop(1, 'rgba(100, 48, 104, 0)');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(138, 63, 128, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([7, 5]);
        ctx.lineDashOffset = this.timeSec * 22;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    // 2. Lotus evade blooming marks (player.js & combat.js use state.lotusSeals)
    const seals = Array.isArray(st.lotusSeals) ? st.lotusSeals : (st.lotusMarks || []);
    for (let i = 0; i < seals.length; i++) {
      const m = seals[i];
      const prog = 1 - clamp((m.timer ?? 0) / Math.max(0.05, m.maxTimer ?? 0.5), 0, 1);
      const r = (m.radius || 76) * (0.42 + prog * 0.58);
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(prog * 1.4);
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = 'rgba(232, 114, 152, 0.24)';
      ctx.strokeStyle = '#c94c7a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (let p = 0; p < 6; p++) {
        const a = (Math.PI * 2 * p) / 6;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, r * 0.28, r * 0.12, a, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2b. Monk thunder drums & Suiyu bamboo hazard rings (state.hazardRings)
    if (Array.isArray(st.hazardRings)) {
      for (let i = 0; i < st.hazardRings.length; i++) {
        const hz = st.hazardRings[i];
        const maxT = Math.max(0.05, hz.maxTimer || 1.0);
        const p = clamp(1 - (hz.timer ?? 0) / maxT, 0, 1);
        const r = hz.radius || 76;
        const col = hz.color || '#3b6ea8';

        // Subtle animated sky-indigo dashed tether linking thunder drum to casting monk
        if (hz.kind === 'thunder' && hz.ownerId && Array.isArray(st.enemies)) {
          let owner = null;
          for (let j = 0; j < st.enemies.length; j++) {
            const candidate = st.enemies[j];
            if (candidate && !candidate.dead && candidate.id === hz.ownerId) {
              owner = candidate;
              break;
            }
          }
          if (owner) {
            const sx = owner.x;
            const sy = owner.y - 16;
            const ex = hz.x;
            const ey = hz.y;
            const arcLift = Math.min(72, Math.max(26, Math.hypot(ex - sx, ey - sy) * 0.22));
            const mx = (sx + ex) * 0.5;
            const my = (sy + ey) * 0.5 - arcLift;
            ctx.save();
            ctx.strokeStyle = 'rgba(59, 110, 168, 0.56)';
            ctx.lineWidth = 2.0;
            ctx.setLineDash([7, 6]);
            ctx.lineDashOffset = -this.timeSec * 36;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(mx, my, ex, ey);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }
        }

        ctx.save();
        ctx.translate(hz.x, hz.y);
        ctx.fillStyle = hz.kind === 'thunder' ? 'rgba(59, 110, 168, 0.12)' : 'rgba(63, 150, 113, 0.14)';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        // Inner expanding timing fill ring
        ctx.globalAlpha = 0.28 + p * 0.32;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(0, 0, r * p, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, r * p, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2c. Lancer thrust lines (enemy.thrustLine)
    for (let i = 0; i < st.enemies.length; i++) {
      const e = st.enemies[i];
      const tl = e && !e.dead && e.thrustLine;
      if (!tl) continue;
      const ang = Math.atan2(tl.y2 - tl.y1, tl.x2 - tl.x1);
      const len = Math.hypot(tl.x2 - tl.x1, tl.y2 - tl.y1);
      const p = clamp(tl.progress || 0, 0, 1);
      ctx.save();
      ctx.translate(tl.x1, tl.y1);
      ctx.rotate(ang);
      ctx.fillStyle = `rgba(220, 62, 62, ${0.12 + p * 0.24})`;
      ctx.fillRect(0, -18, len, 36);
      ctx.strokeStyle = p >= COMBAT_PHYSICS.PARRY_WINDOW_MIN ? '#ff2a3c' : '#dc4a4a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len, 0);
      ctx.stroke();
      ctx.restore();
    }

    // 2d. Boss Kyogetsu spatial judgement lines (boss.judgementLines)
    if (st.boss && !st.boss.dead && Array.isArray(st.boss.judgementLines)) {
      for (let i = 0; i < st.boss.judgementLines.length; i++) {
        const ln = st.boss.judgementLines[i];
        const maxT = Math.max(0.05, ln.maxTimer || 0.9);
        const p = clamp(1 - (ln.timer ?? 0) / maxT, 0, 1);
        const len = Math.hypot(ln.x2 - ln.x1, ln.y2 - ln.y1);
        const halfW = (ln.width || 30) * 0.5;
        ctx.save();
        ctx.translate(ln.x1, ln.y1);
        ctx.rotate(ln.angle ?? Math.atan2(ln.y2 - ln.y1, ln.x2 - ln.x1));
        ctx.fillStyle = ln.color || '#d8b268';
        ctx.globalAlpha = 0.16 + p * 0.28;
        ctx.fillRect(0, -halfW, len, halfW * 2);
        ctx.globalAlpha = 0.72 + p * 0.28;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2 + p * 2.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(len, 0);
        ctx.stroke();
        ctx.strokeStyle = ln.color || '#d8b268';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -halfW);
        ctx.lineTo(len, -halfW);
        ctx.moveTo(0, halfW);
        ctx.lineTo(len, halfW);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2e. Swallow Shadow Iai preview trajectories (state.shadowSlashes)
    if (Array.isArray(st.shadowSlashes)) {
      for (let i = 0; i < st.shadowSlashes.length; i++) {
        const ss = st.shadowSlashes[i];
        ctx.save();
        ctx.strokeStyle = ss.color || '#df4c6b';
        ctx.lineWidth = 2.4;
        ctx.globalAlpha = 0.55;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(ss.x1, ss.y1);
        ctx.lineTo(ss.x2, ss.y2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    // 3. Wave summoning telegraph rings
    if (Array.isArray(st.pendingSpawns)) {
      for (let i = 0; i < st.pendingSpawns.length; i++) {
        const sp = st.pendingSpawns[i];
        const maxT = Math.max(0.1, sp.maxTimer || 0.45);
        const p = clamp(1 - sp.timer / maxT, 0, 1);
        const outerR = (sp.radius || 24) * (2.1 - p * 0.95);
        const col = sp.eliteAffix ? '#c93a3a' : '#d96b90';
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.globalAlpha = 0.35 + p * 0.55;
        ctx.fillStyle = sp.eliteAffix ? 'rgba(220, 74, 74, 0.14)' : 'rgba(249, 168, 196, 0.18)';
        ctx.beginPath();
        ctx.arc(0, 0, outerR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, outerR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, sp.radius || 24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4. Enemy & Boss spatial telegraphs (thunder circles, lancer thrusts, Kyogetsu spatial lines)
    if (Array.isArray(st.telegraphs)) {
      for (let i = 0; i < st.telegraphs.length; i++) {
        const tg = st.telegraphs[i];
        const p = clamp(1 - (tg.timer ?? 0) / Math.max(0.05, tg.maxTimer ?? 0.8), 0, 1);
        ctx.save();
        if (tg.kind === 'line') {
          const ang = tg.angle ?? Math.atan2((tg.y2 || tg.y) - tg.y, (tg.x2 || tg.x) - tg.x);
          const len = tg.length ?? Math.hypot((tg.x2 || tg.x) - tg.x, (tg.y2 || tg.y) - tg.y);
          const halfW = (tg.width || 28) * 0.5;
          ctx.translate(tg.x, tg.y);
          ctx.rotate(ang);
          ctx.fillStyle = tg.color ? `${tg.color}` : `rgba(220, 74, 74, ${0.12 + p * 0.2})`;
          ctx.globalAlpha = 0.2 + p * 0.55;
          ctx.fillRect(0, -halfW, len, halfW * 2);
          ctx.strokeStyle = '#dc3c3c';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(len, 0);
          ctx.stroke();
          ctx.fillStyle = '#fff5f5';
          ctx.globalAlpha = 0.85 * p;
          ctx.fillRect(0, -1.5, len, 3);
        } else {
          // Circle telegraph (thunder strike / bomb landing zone)
          const r = tg.radius || 75;
          ctx.translate(tg.x, tg.y);
          ctx.fillStyle = 'rgba(220, 74, 74, 0.12)';
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = tg.color || '#dc4a4a';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
          // Filling inner warning disc
          ctx.fillStyle = 'rgba(220, 74, 74, 0.24)';
          ctx.beginPath();
          ctx.arc(0, 0, r * p, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  _renderCombatExtras(ctx) {
    const st = this.state;

    // Ink clones waiting to replicate slash
    if (Array.isArray(st.inkClones)) {
      for (let i = 0; i < st.inkClones.length; i++) {
        const cl = st.inkClones[i];
        ctx.save();
        ctx.translate(cl.x, cl.y);
        ctx.scale(cl.facing || 1, 1);
        ctx.globalAlpha = 0.42;
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(-16, 16);
        ctx.lineTo(-9, -8);
        ctx.lineTo(9, -8);
        ctx.lineTo(16, 16);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-22, -10);
        ctx.lineTo(0, -24);
        ctx.lineTo(22, -10);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Orbiting miniature ink-jade swords
    if (Array.isArray(st.orbitSwords)) {
      for (let i = 0; i < st.orbitSwords.length; i++) {
        const sw = st.orbitSwords[i];
        ctx.save();
        ctx.translate(sw.x, sw.y);
        ctx.rotate((sw.angle || 0) + Math.PI * 0.5);
        ctx.fillStyle = '#2d4a66';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(18, 0);
        ctx.lineTo(-10, -4.2);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-10, 4.2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Delayed Iai queued cut marks over targeted enemies
    if (Array.isArray(st.delayedCuts)) {
      for (let i = 0; i < st.delayedCuts.length; i++) {
        const dc = st.delayedCuts[i];
        const target = dc.enemy;
        if (!target || target.dead) continue;
        ctx.save();
        ctx.translate(target.x, target.y);
        ctx.rotate(dc.angle || 0);
        ctx.strokeStyle = '#df4c6b';
        ctx.lineWidth = 2.6;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.moveTo(-34, 0);
        ctx.lineTo(34, 0);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Subtle crisp ink reticle at pointer in desktop combat, or soft vermilion lock diamond in touch mode
    const touchForcedOn = this.save?.settings?.touchControlsMode === 'on';
    const showDesktopReticle = this.phase === 'playing' && this.input.hasPointer && !touchForcedOn && (!this.isTouchModeActive() || this._usingMouseAim);
    const showTouchLock = this.phase === 'playing' && this.isTouchModeActive() && (touchForcedOn || !this._usingMouseAim) && this._touchAimTarget;

    if (showDesktopReticle) {
      const rx = this.input.pointerWorldX;
      const ry = this.input.pointerWorldY;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.36)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#dc4a4a';
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (showTouchLock) {
      const tgt = this._touchAimTarget;
      const pulse = 1 + Math.sin(this.timeSec * (tgt.kind === 'parry' ? 14 : 6)) * (tgt.kind === 'parry' ? 0.12 : 0.05);
      const r = Math.max(18, (tgt.radius || 24) + 10) * pulse;
      const isParry = tgt.kind === 'parry' || tgt.kind === 'projectile';
      ctx.save();
      ctx.translate(tgt.x, tgt.y + (tgt.kind === 'projectile' ? 0 : 8));
      ctx.rotate(Math.PI * 0.25);
      ctx.strokeStyle = isParry ? 'rgba(220, 56, 56, 0.78)' : 'rgba(220, 74, 74, 0.48)';
      ctx.lineWidth = isParry ? 2.6 : 1.8;
      ctx.strokeRect(-r * 0.65, -r * 0.65, r * 1.3, r * 1.3);
      if (isParry) {
        ctx.strokeStyle = 'rgba(245, 200, 92, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-r * 0.48, -r * 0.48, r * 0.96, r * 0.96);
      }
      ctx.restore();
    }

    this._renderThreatIndicators(ctx);
  }

  _renderThreatIndicators(ctx) {
    const st = this.state;
    const player = st.player;
    if (this.phase !== 'playing' || !player || player.dead) return;

    const ringR = 68;
    const drawArrow = (ang, color) => {
      ctx.save();
      ctx.translate(player.x + Math.cos(ang) * ringR, player.y + Math.sin(ang) * ringR);
      ctx.rotate(ang);
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.0;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-6, -6.5);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-6, 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    const enemies = Array.isArray(st.enemies) ? st.enemies : [];
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || e.dead || e.type !== 'lancer') continue;
      if (e.state !== 'windup' && e.state !== 'charge') continue;
      const d = dist(player.x, player.y, e.x, e.y);
      if (d <= 270) continue;
      drawArrow(angleTo(player.x, player.y, e.x, e.y), '#dc4a4a');
    }

    const projectiles = Array.isArray(st.projectiles) ? st.projectiles : [];
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      if (!p || p.dead || p.fromPlayer) continue;
      const d = dist(player.x, player.y, p.x, p.y);
      if (d <= 270) continue;
      const vx = p.vx || 0;
      const vy = p.vy || 0;
      const speed = Math.hypot(vx, vy);
      if (speed <= 60) continue;
      const toPx = (player.x - p.x) / d;
      const toPy = (player.y - p.y) / d;
      const dot = (vx / speed) * toPx + (vy / speed) * toPy;
      if (dot <= 0.35) continue;
      if ((d - 90) / speed > 0.65) continue;

      const pKind = p.kind || p.type || '';
      const isReflectable = pKind === 'talisman' || pKind === 'feather' || pKind === 'mirror_shard' || pKind === 'petal';
      drawArrow(angleTo(player.x, player.y, p.x, p.y), isReflectable ? '#3b6ea8' : '#dc4a4a');
    }
  }

  render() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const st = this.state;
    const theme = ACT_THEMES[st.themeId] || ACT_THEMES.act1_sakura;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Bright daylight clear background (never dark/black!)
    ctx.fillStyle = theme.bgBase || '#efe8db';
    ctx.fillRect(0, 0, this.viewportW, this.viewportH);

    // Apply camera transform + directional shake + elastic zoom punch
    const effScale = this._getEffectiveScale();
    ctx.save();
    ctx.translate(this.viewportW * 0.5, this.viewportH * 0.5);
    ctx.scale(effScale, effScale);
    ctx.translate(-this.camX - (st.shakeX || 0), -this.camY - (st.shakeY || 0));

    // 1. Environment daylight courtyard
    this.env.renderBackground(ctx, this.camX, this.camY, this.viewportW / effScale, this.viewportH / effScale, this.timeSec);

    // 2. Ground ink slash marks & grounded petals + shadows
    this.vfx.renderGroundLayer(ctx);

    // 3. World-space floor overlays & telegraphs
    if (this.phase === 'playing' || this.phase === 'paused') {
      this._renderGroundOverlays(ctx);
      drawShuraTethers(ctx, st, this.timeSec);
    }

    // 4. Y-sorted entities (props, enemies, boss, player or title demo swordsman)
    const drawList = [];

    if (this.phase === 'playing' || this.phase === 'paused') {
      for (let i = 0; i < st.props.length; i++) {
        const pr = st.props[i];
        if (!pr.destroyed && !pr.broken) {
          drawList.push({ y: pr.y, fn: () => drawProp(ctx, pr, this.timeSec) });
        }
      }
      for (let i = 0; i < st.enemies.length; i++) {
        const e = st.enemies[i];
        if (e && !e.dead) {
          drawList.push({ y: e.y, fn: () => drawEnemy(ctx, e, this.timeSec) });
        }
      }
      if (Array.isArray(st.bossClones)) {
        for (let i = 0; i < st.bossClones.length; i++) {
          const cl = st.bossClones[i];
          if (cl && !cl.dead) {
            drawList.push({
              y: cl.y,
              fn: () => {
                ctx.save();
                ctx.globalAlpha = 0.58;
                drawBoss(ctx, { ...cl, bossId: 'suiyu', name: '', hp: 1, maxHp: 1 }, this.timeSec);
                ctx.restore();
              }
            });
          }
        }
      }
      if (st.boss && !st.boss.dead) {
        drawList.push({ y: st.boss.y, fn: () => drawBoss(ctx, st.boss, this.timeSec) });
      }
      if (st.player) {
        const pal = st.weapon?.palette || getWeaponById('yukibashiri').palette;
        drawList.push({ y: st.player.y, fn: () => draw2DSwordsman(ctx, st.player, pal, this.timeSec) });
      }
    } else if (this._demoPlayer) {
      const pal = getWeaponById('yukibashiri').palette;
      drawList.push({ y: this._demoPlayer.y, fn: () => draw2DSwordsman(ctx, this._demoPlayer, pal, this.timeSec) });
    }

    drawList.sort((a, b) => a.y - b.y);
    for (let i = 0; i < drawList.length; i++) {
      drawList[i].fn();
    }

    // 5. Shura interactive shrine pillars & projectiles
    if (this.phase === 'playing' || this.phase === 'paused') {
      drawShuraBeacons(ctx, st, this.timeSec);
      for (let i = 0; i < st.projectiles.length; i++) {
        drawProjectile(ctx, st.projectiles[i], this.timeSec);
      }
      this._renderCombatExtras(ctx);
    }

    // 6. Foreground VFX (crescent smears, cut lines, severed halves, sparks, lightning, petals, floating numbers)
    this.vfx.renderForegroundLayer(ctx);

    // 7. Soft corner overhanging sakura branches / bamboo / clouds parallax
    this.env.renderForegroundOverlay(ctx, this.camX, this.camY, this.timeSec);

    ctx.restore();

    // 8. Full-screen impact frame, speed lines, screen-cutting slash glare & feedback flashes
    this.vfx?.renderScreenOverlay?.(ctx, this.viewportW, this.viewportH, this.camX, this.camY, effScale);

    // Crisp screen-space feedback flashes (gold parry glint / soft vermilion hurt vignette)
    if (st.parryFlash > 0.01) {
      ctx.fillStyle = `rgba(255, 246, 200, ${clamp(st.parryFlash * 0.24, 0, 0.28)})`;
      ctx.fillRect(0, 0, this.viewportW, this.viewportH);
    }
    if (st.hurtFlash > 0.01) {
      const grad = ctx.createRadialGradient(
        this.viewportW * 0.5, this.viewportH * 0.5, Math.min(this.viewportW, this.viewportH) * 0.3,
        this.viewportW * 0.5, this.viewportH * 0.5, Math.max(this.viewportW, this.viewportH) * 0.72
      );
      grad.addColorStop(0, 'rgba(220, 74, 74, 0)');
      grad.addColorStop(1, `rgba(216, 62, 62, ${clamp(st.hurtFlash * 0.32, 0, 0.34)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.viewportW, this.viewportH);
    }

    ctx.restore();
  }
}

if (typeof document !== 'undefined') {
  const bootstrap = () => {
    const canvas = document.getElementById('game-canvas');
    const uiRoot = document.getElementById('ui-root');
    if (!canvas || !uiRoot) return;
    const game = new HakujuGame(canvas, uiRoot);
    if (typeof window !== 'undefined') {
      window.__HAKUJU_GAME__ = game;
    }
    game.start();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
}
