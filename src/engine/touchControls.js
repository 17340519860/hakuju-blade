/**
 * HAKUJU: Blade of Drifting Petals
 * Multi-touch dynamic/fixed virtual thumbstick & combat action controls for mobile browsers
 * (iOS Safari & Android Chrome, portrait & landscape).
 *
 * Completely SSR / Node-headless safe and zero external dependencies.
 */

import { clamp } from '../core/math.js';

const STICK_MAX_RADIUS = 52;
const STICK_FOLLOW_RADIUS = 56;
const STICK_DEADZONE = 0.12;
const STICK_MAX_EDGE_MARGIN = 34;
const STICK_DEFAULT_RADIUS = 52;
const STICK_ZONE_RATIO = 0.52;
const BUTTON_AIM_DRAG_MIN = 18;
const CANVAS_AIM_DRAG_MIN = 14;
const RING_RADIUS = 28;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function safeVibrate(ms) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch (_err) {
    // Ignore silently when vibration API is blocked or unavailable (e.g. iOS Safari)
  }
}

function isFreeOrExecIaiAvailable(player, state) {
  if (!player) return false;
  const multiDash = player.weapon?.stats?.iaiMultiDash || 1;
  const chainReady = multiDash >= 2 && (player.iaiChainWindow || 0) > 0 && (player.iaiChainCount || 0) < multiDash;
  if (chainReady) return true;
  const enemies = Array.isArray(state?.enemies) ? state.enemies : [];
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e || e.dead) continue;
    if (((e.postureBrokenTimer || 0) > 0 || e.postureBroken) && Math.hypot(e.x - player.x, e.y - player.y) <= 200) {
      return true;
    }
  }
  const boss = state?.boss;
  if (boss && !boss.dead && ((boss.postureBrokenTimer || 0) > 0 || boss.postureBroken) && Math.hypot(boss.x - player.x, boss.y - player.y) <= 200) {
    return true;
  }
  return false;
}

function createRingSvg() {
  const tpl = document.createElement('template');
  tpl.innerHTML = `<svg class="hk-touch-ring-svg" viewBox="0 0 64 64" aria-hidden="true"><circle class="hk-touch-ring-bg" cx="32" cy="32" r="${RING_RADIUS}"></circle><circle class="hk-touch-ring-progress" cx="32" cy="32" r="${RING_RADIUS}" style="stroke-dasharray:${RING_CIRCUMFERENCE.toFixed(2)};stroke-dashoffset:0"></circle></svg>`;
  const svg = tpl.content.firstElementChild;
  const progress = svg.querySelector('.hk-touch-ring-progress');
  return { svg, progress };
}

function normalizeJoystickMode(mode) {
  return mode === 'fixed' ? 'fixed' : 'dynamic';
}

export class TouchControls {
  constructor(game, mountEl = null) {
    this.game = game || null;
    this.moveX = 0;
    this.moveY = 0;
    this.attackHeld = false;
    this.attackPressed = false;
    this.iaiPressed = false;
    this.dashPressed = false;
    this.manualAimAngle = null;
    this.joystickMode = normalizeJoystickMode(this.game?.save?.settings?.joystickMode);

    this._destroyed = false;
    this._mounted = false;
    this._createdRoot = false;
    this._root = null;
    this._safeProbe = null;
    this._stickZone = null;
    this._stickBase = null;
    this._stickKnob = null;
    this._slashBtn = null;
    this._slashAimEl = null;
    this._iaiBtn = null;
    this._iaiBadge = null;
    this._iaiRingProgress = null;
    this._iaiAimEl = null;
    this._dashBtn = null;
    this._dashRingProgress = null;

    // Independent multi-touch pointer tracking
    this._stickPointerId = null;
    this._stickCenterX = 0;
    this._stickCenterY = 0;

    this._slashPointers = new Map(); // pointerId -> { cx, cy, aimAngle }
    this._iaiPointerId = null;
    this._iaiCenter = { cx: 0, cy: 0 };
    this._iaiAimAngle = null;
    this._dashPointerId = null;

    this._canvasAimPointerId = null;
    this._canvasAimStartX = 0;
    this._canvasAimStartY = 0;
    this._canvasAimAngle = null;

    this._dashMaxCd = 0.68;
    this._prevDashCd = 0;
    this._orientationTimer = null;

    this._safeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
    this._vvCache = { w: '', h: '', top: '', left: '' };

    // Visual DOM write cache to avoid redundant style mutations
    this._visCache = {
      visible: null,
      joystickMode: null,
      iaiCharges: null,
      iaiDisabled: null,
      iaiChainReady: null,
      iaiDashOffset: null,
      dashDisabled: null,
      dashDashOffset: null
    };

    if (typeof document === 'undefined') {
      return;
    }

    this._mount(mountEl);
    this._syncVisualViewport();
    this._refreshSafeInsets();
    this._applyJoystickModeClass();
    this._bindEvents();
    this.syncVisuals(this.game?.state || null);
  }

  _mount(mountEl) {
    let root = mountEl || document.getElementById('touch-controls-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'touch-controls-root';
      document.body.appendChild(root);
      this._createdRoot = true;
    }

    root.classList.add('hk-touch-layer');
    root.setAttribute('aria-label', '触控操作层');
    root.innerHTML = '';

    // Zero-cost probe to read resolved env(safe-area-inset-*) pixel values on iOS/Android
    const safeProbe = document.createElement('div');
    safeProbe.className = 'hk-touch-safe-probe';
    safeProbe.setAttribute('aria-hidden', 'true');

    // Full left-half dynamic/fixed virtual thumbstick zone
    const stickZone = document.createElement('div');
    stickZone.className = 'hk-touch-stick-zone';
    stickZone.setAttribute('aria-label', '移动摇杆');

    const stickBase = document.createElement('div');
    stickBase.className = 'hk-stick-base';

    const stickKnob = document.createElement('div');
    stickKnob.className = 'hk-stick-knob';

    stickBase.appendChild(stickKnob);
    stickZone.appendChild(stickBase);

    // Right action cluster (Slash / Iai / Dash)
    const actions = document.createElement('div');
    actions.className = 'hk-touch-actions';

    // 1. Slash primary button
    const slashBtn = document.createElement('button');
    slashBtn.type = 'button';
    slashBtn.className = 'hk-touch-btn hk-touch-btn-slash';
    slashBtn.setAttribute('data-touch-btn', 'slash');
    slashBtn.setAttribute('aria-label', '斩击');

    const slashAim = document.createElement('span');
    slashAim.className = 'hk-touch-aim-indicator';
    slashAim.setAttribute('aria-hidden', 'true');

    const slashLabel = document.createElement('span');
    slashLabel.className = 'hk-touch-btn-label';
    slashLabel.textContent = '斩';

    const slashSub = document.createElement('span');
    slashSub.className = 'hk-touch-btn-sub';
    slashSub.textContent = '斩/蓄';

    slashBtn.appendChild(slashAim);
    slashBtn.appendChild(slashLabel);
    slashBtn.appendChild(slashSub);

    // 2. Iai button with charge badge and radial cooldown ring
    const iaiBtn = document.createElement('button');
    iaiBtn.type = 'button';
    iaiBtn.className = 'hk-touch-btn hk-touch-btn-iai';
    iaiBtn.setAttribute('data-touch-btn', 'iai');
    iaiBtn.setAttribute('aria-label', '居合');

    const iaiRing = createRingSvg();

    const iaiAim = document.createElement('span');
    iaiAim.className = 'hk-touch-aim-indicator';
    iaiAim.setAttribute('aria-hidden', 'true');

    const iaiLabel = document.createElement('span');
    iaiLabel.className = 'hk-touch-btn-label';
    iaiLabel.textContent = '居合';

    const iaiBadge = document.createElement('span');
    iaiBadge.className = 'hk-touch-btn-badge';
    iaiBadge.textContent = '0';

    iaiBtn.appendChild(iaiRing.svg);
    iaiBtn.appendChild(iaiAim);
    iaiBtn.appendChild(iaiLabel);
    iaiBtn.appendChild(iaiBadge);

    // 3. Dash button with radial cooldown ring
    const dashBtn = document.createElement('button');
    dashBtn.type = 'button';
    dashBtn.className = 'hk-touch-btn hk-touch-btn-dash';
    dashBtn.setAttribute('data-touch-btn', 'dash');
    dashBtn.setAttribute('aria-label', '疾步');

    const dashRing = createRingSvg();

    const dashLabel = document.createElement('span');
    dashLabel.className = 'hk-touch-btn-label';
    dashLabel.textContent = '疾步';

    dashBtn.appendChild(dashRing.svg);
    dashBtn.appendChild(dashLabel);

    actions.appendChild(slashBtn);
    actions.appendChild(iaiBtn);
    actions.appendChild(dashBtn);

    root.appendChild(safeProbe);
    root.appendChild(stickZone);
    root.appendChild(actions);

    this._root = root;
    this._safeProbe = safeProbe;
    this._stickZone = stickZone;
    this._stickBase = stickBase;
    this._stickKnob = stickKnob;
    this._slashBtn = slashBtn;
    this._slashAimEl = slashAim;
    this._iaiBtn = iaiBtn;
    this._iaiBadge = iaiBadge;
    this._iaiRingProgress = iaiRing.progress;
    this._iaiAimEl = iaiAim;
    this._dashBtn = dashBtn;
    this._dashRingProgress = dashRing.progress;
    this._mounted = true;
  }

  _syncVisualViewport() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const docStyle = document.documentElement?.style;
    if (!docStyle) return;

    const vv = window.visualViewport;
    const rawW = vv && Number.isFinite(vv.width) && vv.width > 0 ? vv.width : window.innerWidth;
    const rawH = vv && Number.isFinite(vv.height) && vv.height > 0 ? vv.height : window.innerHeight;
    const rawTop = vv && Number.isFinite(vv.offsetTop) ? vv.offsetTop : 0;
    const rawLeft = vv && Number.isFinite(vv.offsetLeft) ? vv.offsetLeft : 0;

    const w = `${Math.max(1, Math.round(rawW))}px`;
    const h = `${Math.max(1, Math.round(rawH))}px`;
    const top = `${Math.round(rawTop)}px`;
    const left = `${Math.round(rawLeft)}px`;

    if (this._vvCache.w !== w) {
      this._vvCache.w = w;
      docStyle.setProperty('--vv-w', w);
    }
    if (this._vvCache.h !== h) {
      this._vvCache.h = h;
      docStyle.setProperty('--vv-h', h);
    }
    if (this._vvCache.top !== top) {
      this._vvCache.top = top;
      docStyle.setProperty('--vv-top', top);
    }
    if (this._vvCache.left !== left) {
      this._vvCache.left = left;
      docStyle.setProperty('--vv-left', left);
    }
  }

  _refreshSafeInsets() {
    if (
      !this._safeProbe ||
      typeof window === 'undefined' ||
      typeof window.getComputedStyle !== 'function'
    ) {
      this._safeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
      return this._safeInsets;
    }
    try {
      const cs = window.getComputedStyle(this._safeProbe);
      this._safeInsets = {
        top: Math.max(0, parseFloat(cs.paddingTop) || 0),
        right: Math.max(0, parseFloat(cs.paddingRight) || 0),
        bottom: Math.max(0, parseFloat(cs.paddingBottom) || 0),
        left: Math.max(0, parseFloat(cs.paddingLeft) || 0)
      };
    } catch (_err) {
      this._safeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
    }
    return this._safeInsets;
  }

  _getStickRadius() {
    if (this._stickBase && this._stickBase.offsetWidth > 0) {
      return this._stickBase.offsetWidth * 0.5;
    }
    return STICK_DEFAULT_RADIUS;
  }

  _applyJoystickModeClass() {
    if (!this._root) return;
    if (this._visCache.joystickMode === this.joystickMode) return;
    this._visCache.joystickMode = this.joystickMode;
    this._root.classList.toggle('is-fixed-stick', this.joystickMode === 'fixed');
    this._root.setAttribute('data-joystick-mode', this.joystickMode);
  }

  setJoystickMode(mode) {
    const next = normalizeJoystickMode(mode);
    if (this.joystickMode === next) {
      this._applyJoystickModeClass();
      return;
    }
    this.joystickMode = next;
    this._applyJoystickModeClass();

    if (!this._mounted) return;
    if (this._stickPointerId !== null && this._stickBase && this._stickZone) {
      if (next === 'fixed') {
        this._clearStickBasePosition();
        const rect = this._stickBase.getBoundingClientRect();
        this._stickCenterX = rect.left + rect.width * 0.5;
        this._stickCenterY = rect.top + rect.height * 0.5;
      } else {
        const zoneRect = this._stickZone.getBoundingClientRect();
        const center = this._clampStickCenter(this._stickCenterX, this._stickCenterY, zoneRect);
        this._stickCenterX = center.x;
        this._stickCenterY = center.y;
        this._positionStickBase(center.x, center.y, zoneRect);
      }
    } else {
      this._clearStickBasePosition();
    }
  }

  onViewportResize() {
    if (!this._mounted || this._destroyed) return;
    this._syncVisualViewport();
    this._refreshSafeInsets();

    if (this._stickPointerId !== null && this._stickZone && this._stickBase) {
      const zoneRect = this._stickZone.getBoundingClientRect();
      if (this.joystickMode === 'fixed') {
        this._clearStickBasePosition();
        const baseRect = this._stickBase.getBoundingClientRect();
        this._stickCenterX = baseRect.left + baseRect.width * 0.5;
        this._stickCenterY = baseRect.top + baseRect.height * 0.5;
      } else {
        const center = this._clampStickCenter(this._stickCenterX, this._stickCenterY, zoneRect);
        this._stickCenterX = center.x;
        this._stickCenterY = center.y;
        this._positionStickBase(center.x, center.y, zoneRect);
      }
    }

    if (this._slashPointers.size > 0 && this._slashBtn) {
      const rect = this._slashBtn.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      for (const info of this._slashPointers.values()) {
        info.cx = cx;
        info.cy = cy;
      }
    }

    if (this._iaiPointerId !== null && this._iaiBtn) {
      const rect = this._iaiBtn.getBoundingClientRect();
      this._iaiCenter = {
        cx: rect.left + rect.width * 0.5,
        cy: rect.top + rect.height * 0.5
      };
    }
  }

  _notifyTouchUsed(e) {
    if (!this.game) return;
    if (e && (e.pointerType === 'touch' || e.pointerType === 'pen')) {
      this.game._markTouchDetected?.();
    } else if (this.game.isTouchModeActive?.()) {
      this.game._markTouchDetected?.();
    }
    this.game._unlockAudioOnce?.();
  }

  _isGameplayTouchActive() {
    return Boolean(this.game && this.game.phase === 'playing' && this.game.isTouchModeActive?.());
  }

  _recomputeManualAim() {
    // Prefer latest active slash drag, then iai drag, then empty right-canvas drag
    for (const info of this._slashPointers.values()) {
      if (info.aimAngle !== null && Number.isFinite(info.aimAngle)) {
        this.manualAimAngle = info.aimAngle;
        return;
      }
    }
    if (this._iaiAimAngle !== null && Number.isFinite(this._iaiAimAngle)) {
      this.manualAimAngle = this._iaiAimAngle;
      return;
    }
    if (this._canvasAimAngle !== null && Number.isFinite(this._canvasAimAngle)) {
      this.manualAimAngle = this._canvasAimAngle;
      return;
    }
    this.manualAimAngle = null;
  }

  _updateAimIndicator(el, angle) {
    if (!el) return;
    if (angle === null || !Number.isFinite(angle)) {
      el.classList.remove('is-aiming');
      el.style.transform = '';
      return;
    }
    el.classList.add('is-aiming');
    // CSS triangle points up (-PI/2), so offset by +PI/2 to match atan2(dy, dx)
    el.style.transform = `rotate(${(angle + Math.PI * 0.5).toFixed(4)}rad)`;
  }

  _clampStickCenter(clientX, clientY, zoneRect) {
    const stickRadius = this._getStickRadius();
    const edgeMargin = Math.min(stickRadius * 0.65, STICK_MAX_EDGE_MARGIN);
    const insets = this._safeInsets;
    const minX = zoneRect.left + edgeMargin + insets.left;
    const maxX = zoneRect.right - edgeMargin;
    const minY = zoneRect.top + edgeMargin + insets.top;
    const maxY = zoneRect.bottom - edgeMargin - insets.bottom;
    return {
      x: clamp(clientX, minX, Math.max(minX, maxX)),
      y: clamp(clientY, minY, Math.max(minY, maxY))
    };
  }

  _positionStickBase(centerX, centerY, zoneRect) {
    if (!this._stickBase) return;
    const localX = centerX - zoneRect.left;
    const localY = centerY - zoneRect.top;
    this._stickBase.style.left = `${localX.toFixed(1)}px`;
    this._stickBase.style.top = `${localY.toFixed(1)}px`;
    this._stickBase.style.right = 'auto';
    this._stickBase.style.bottom = 'auto';
    this._stickBase.style.transform = 'translate3d(-50%, -50%, 0)';
  }

  _clearStickBasePosition() {
    if (!this._stickBase) return;
    this._stickBase.style.left = '';
    this._stickBase.style.top = '';
    this._stickBase.style.right = '';
    this._stickBase.style.bottom = '';
    this._stickBase.style.transform = '';
  }

  _updateStickFromPointer(clientX, clientY) {
    if (!this._stickZone || !this._stickBase || !this._stickKnob) return;
    let dx = clientX - this._stickCenterX;
    let dy = clientY - this._stickCenterY;
    let d = Math.hypot(dx, dy);

    // Floating follow behavior in dynamic mode when thumb pulls past STICK_FOLLOW_RADIUS
    if (this.joystickMode === 'dynamic' && d > STICK_FOLLOW_RADIUS) {
      const zoneRect = this._stickZone.getBoundingClientRect();
      const pull = d - STICK_FOLLOW_RADIUS;
      const nx = dx / d;
      const ny = dy / d;
      const nextCenter = this._clampStickCenter(
        this._stickCenterX + nx * pull,
        this._stickCenterY + ny * pull,
        zoneRect
      );
      this._stickCenterX = nextCenter.x;
      this._stickCenterY = nextCenter.y;
      this._positionStickBase(this._stickCenterX, this._stickCenterY, zoneRect);
      dx = clientX - this._stickCenterX;
      dy = clientY - this._stickCenterY;
      d = Math.hypot(dx, dy);
    }

    const clampedDist = Math.min(d, STICK_MAX_RADIUS);
    const nx = d > 0.0001 ? dx / d : 0;
    const ny = d > 0.0001 ? dy / d : 0;
    const knobX = nx * clampedDist;
    const knobY = ny * clampedDist;

    this._stickKnob.style.transform = `translate3d(${knobX.toFixed(1)}px, ${knobY.toFixed(1)}px, 0)`;

    const rawMag = clamp(d / STICK_MAX_RADIUS, 0, 1);
    if (rawMag <= STICK_DEADZONE) {
      this.moveX = 0;
      this.moveY = 0;
    } else {
      const scaledMag = (rawMag - STICK_DEADZONE) / (1 - STICK_DEADZONE);
      this.moveX = nx * scaledMag;
      this.moveY = ny * scaledMag;
    }
  }

  _releaseStick() {
    this._stickPointerId = null;
    this.moveX = 0;
    this.moveY = 0;
    if (this._stickBase) {
      this._stickBase.classList.remove('is-active');
      this._clearStickBasePosition();
    }
    if (this._stickZone) {
      this._stickZone.classList.remove('is-active');
    }
    if (this._stickKnob) {
      this._stickKnob.style.transform = '';
    }
  }

  _bindEvents() {
    if (!this._mounted) return;

    this._onContextMenu = (e) => e.preventDefault();

    // Prevent iOS Safari double-tap zoom, pinch zoom, and rubber-band scrolling on touch controls
    this._onRootTouchGuard = (e) => {
      if (this._isGameplayTouchActive() && e.cancelable) {
        e.preventDefault();
      }
    };

    this._onGestureGuard = (e) => {
      if (e.cancelable) {
        e.preventDefault();
      }
    };

    this._onViewportResize = () => {
      this.onViewportResize();
    };

    this._onOrientationChange = () => {
      this.onViewportResize();
      if (typeof window !== 'undefined') {
        if (this._orientationTimer !== null) {
          window.clearTimeout(this._orientationTimer);
        }
        this._orientationTimer = window.setTimeout(() => {
          this._orientationTimer = null;
          this.onViewportResize();
        }, 120);
      }
    };

    this._onStickDown = (e) => {
      if (!this._isGameplayTouchActive()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (this._stickPointerId !== null) return;
      e.preventDefault();
      this._notifyTouchUsed(e);

      this._stickPointerId = e.pointerId;
      try {
        this._stickZone.setPointerCapture(e.pointerId);
      } catch (_err) {
        // Safe fallback if browser rejects pointer capture; window listeners still track pointerId
      }

      this._stickZone.classList.add('is-active');
      this._stickBase.classList.add('is-active');

      if (this.joystickMode === 'fixed') {
        this._clearStickBasePosition();
        const baseRect = this._stickBase.getBoundingClientRect();
        this._stickCenterX = baseRect.left + baseRect.width * 0.5;
        this._stickCenterY = baseRect.top + baseRect.height * 0.5;
      } else {
        const zoneRect = this._stickZone.getBoundingClientRect();
        const center = this._clampStickCenter(e.clientX, e.clientY, zoneRect);
        this._stickCenterX = center.x;
        this._stickCenterY = center.y;
        this._positionStickBase(center.x, center.y, zoneRect);
      }
      this._updateStickFromPointer(e.clientX, e.clientY);
    };

    this._onStickMove = (e) => {
      if (e.pointerId !== this._stickPointerId) return;
      e.preventDefault();
      this._updateStickFromPointer(e.clientX, e.clientY);
    };

    this._onStickUp = (e) => {
      if (e.pointerId !== this._stickPointerId) return;
      this._releaseStick();
    };

    this._onSlashDown = (e) => {
      if (!this._isGameplayTouchActive()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      this._notifyTouchUsed(e);

      try {
        this._slashBtn.setPointerCapture(e.pointerId);
      } catch (_err) {
        // Ignore; window listeners still track pointerId
      }

      const rect = this._slashBtn.getBoundingClientRect();
      this._slashPointers.set(e.pointerId, {
        cx: rect.left + rect.width * 0.5,
        cy: rect.top + rect.height * 0.5,
        aimAngle: null
      });
      this._slashBtn.classList.add('is-pressed');
      this.attackPressed = true;
      this.attackHeld = true;
      safeVibrate(10);
    };

    this._onSlashMove = (e) => {
      const info = this._slashPointers.get(e.pointerId);
      if (!info) return;
      e.preventDefault();
      const dx = e.clientX - info.cx;
      const dy = e.clientY - info.cy;
      if (Math.hypot(dx, dy) >= BUTTON_AIM_DRAG_MIN) {
        info.aimAngle = Math.atan2(dy, dx);
        this._updateAimIndicator(this._slashAimEl, info.aimAngle);
      } else {
        info.aimAngle = null;
        this._updateAimIndicator(this._slashAimEl, null);
      }
      this._recomputeManualAim();
    };

    this._onSlashUp = (e) => {
      if (!this._slashPointers.has(e.pointerId)) return;
      this._slashPointers.delete(e.pointerId);
      if (this._slashPointers.size === 0) {
        this.attackHeld = false;
        this._slashBtn?.classList.remove('is-pressed');
        this._updateAimIndicator(this._slashAimEl, null);
      } else {
        let activeAngle = null;
        for (const info of this._slashPointers.values()) {
          if (info.aimAngle !== null) {
            activeAngle = info.aimAngle;
            break;
          }
        }
        this._updateAimIndicator(this._slashAimEl, activeAngle);
      }
      this._recomputeManualAim();
    };

    this._onIaiDown = (e) => {
      if (!this._isGameplayTouchActive()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      this._notifyTouchUsed(e);

      if (this._iaiPointerId === null) {
        this._iaiPointerId = e.pointerId;
        try {
          this._iaiBtn.setPointerCapture(e.pointerId);
        } catch (_err) {
          // Ignore; window listeners still track pointerId
        }
      }

      const rect = this._iaiBtn.getBoundingClientRect();
      this._iaiCenter = {
        cx: rect.left + rect.width * 0.5,
        cy: rect.top + rect.height * 0.5
      };
      this._iaiBtn.classList.add('is-pressed');

      const st = this.game?.state;
      const player = st?.player;
      const hasFreeOrExec = isFreeOrExecIaiAvailable(player, st);
      const hasCharge = !player || (player.iaiCharges || 0) > 0 || hasFreeOrExec;
      if (hasCharge) {
        // Zero-lag instant cast on pointerdown for responsive counters
        this.iaiPressed = true;
        safeVibrate(18);
      } else {
        safeVibrate(5);
      }
    };

    this._onIaiMove = (e) => {
      if (e.pointerId !== this._iaiPointerId) return;
      e.preventDefault();
      const dx = e.clientX - this._iaiCenter.cx;
      const dy = e.clientY - this._iaiCenter.cy;
      if (Math.hypot(dx, dy) >= BUTTON_AIM_DRAG_MIN) {
        this._iaiAimAngle = Math.atan2(dy, dx);
        this._updateAimIndicator(this._iaiAimEl, this._iaiAimAngle);
      } else {
        this._iaiAimAngle = null;
        this._updateAimIndicator(this._iaiAimEl, null);
      }
      this._recomputeManualAim();
    };

    this._onIaiUp = (e) => {
      if (e.pointerId !== this._iaiPointerId) return;
      this._iaiPointerId = null;
      this._iaiAimAngle = null;
      this._iaiBtn?.classList.remove('is-pressed');
      this._updateAimIndicator(this._iaiAimEl, null);
      this._recomputeManualAim();
    };

    this._onDashDown = (e) => {
      if (!this._isGameplayTouchActive()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      this._notifyTouchUsed(e);

      if (this._dashPointerId === null) {
        this._dashPointerId = e.pointerId;
        try {
          this._dashBtn.setPointerCapture(e.pointerId);
        } catch (_err) {
          // Ignore; window listeners still track pointerId
        }
      }

      this._dashBtn.classList.add('is-pressed');
      // Always signal dashPressed so player.js input buffer can catch near-ready dash taps
      this.dashPressed = true;
      const dashCd = this.game?.state?.player?.dashCd || 0;
      safeVibrate(dashCd <= 0 ? 12 : 5);
    };

    this._onDashUp = (e) => {
      if (e.pointerId !== this._dashPointerId) return;
      this._dashPointerId = null;
      this._dashBtn?.classList.remove('is-pressed');
    };

    // Empty right-side canvas drag-to-aim support
    this._onCanvasPointerDown = (e) => {
      if (!this._isGameplayTouchActive()) return;
      if (e.pointerType === 'mouse') return;
      if (this._canvasAimPointerId !== null) return;
      this._notifyTouchUsed(e);
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const splitX = this._stickZone ? this._stickZone.getBoundingClientRect().right : vw * STICK_ZONE_RATIO;
      if (e.clientX < splitX) return;
      this._canvasAimPointerId = e.pointerId;
      this._canvasAimStartX = e.clientX;
      this._canvasAimStartY = e.clientY;
      this._canvasAimAngle = null;
    };

    this._onCanvasPointerMove = (e) => {
      if (e.pointerId !== this._canvasAimPointerId) return;
      const dx = e.clientX - this._canvasAimStartX;
      const dy = e.clientY - this._canvasAimStartY;
      if (Math.hypot(dx, dy) >= CANVAS_AIM_DRAG_MIN) {
        this._canvasAimAngle = Math.atan2(dy, dx);
        this._recomputeManualAim();
      }
    };

    this._onCanvasPointerUp = (e) => {
      if (e.pointerId !== this._canvasAimPointerId) return;
      this._canvasAimPointerId = null;
      this._canvasAimAngle = null;
      this._recomputeManualAim();
    };

    this._onWindowBlur = () => {
      this.reset();
    };

    this._onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        this.reset();
      }
    };

    this._onWindowPointerMove = (e) => {
      if (e.pointerId === this._stickPointerId) {
        this._onStickMove(e);
      } else if (this._slashPointers.has(e.pointerId)) {
        this._onSlashMove(e);
      } else if (e.pointerId === this._iaiPointerId) {
        this._onIaiMove(e);
      } else if (e.pointerId === this._canvasAimPointerId) {
        this._onCanvasPointerMove(e);
      }
    };

    this._onWindowPointerUp = (e) => {
      if (e.pointerId === this._stickPointerId) this._onStickUp(e);
      if (this._slashPointers.has(e.pointerId)) this._onSlashUp(e);
      if (e.pointerId === this._iaiPointerId) this._onIaiUp(e);
      if (e.pointerId === this._dashPointerId) this._onDashUp(e);
      if (e.pointerId === this._canvasAimPointerId) this._onCanvasPointerUp(e);
    };

    this._root.addEventListener('contextmenu', this._onContextMenu);
    this._root.addEventListener('touchstart', this._onRootTouchGuard, { passive: false });
    this._root.addEventListener('touchmove', this._onRootTouchGuard, { passive: false });
    this._root.addEventListener('touchend', this._onRootTouchGuard, { passive: false });

    // Rely strictly on window pointerup/pointercancel/blur/visibilitychange (never lostpointercapture)
    this._stickZone.addEventListener('pointerdown', this._onStickDown);
    this._slashBtn.addEventListener('pointerdown', this._onSlashDown);
    this._iaiBtn.addEventListener('pointerdown', this._onIaiDown);
    this._dashBtn.addEventListener('pointerdown', this._onDashDown);

    if (this.game?.canvas) {
      this.game.canvas.addEventListener('pointerdown', this._onCanvasPointerDown);
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('pointermove', this._onWindowPointerMove, { passive: false });
      window.addEventListener('pointerup', this._onWindowPointerUp);
      window.addEventListener('pointercancel', this._onWindowPointerUp);
      window.addEventListener('blur', this._onWindowBlur);
      window.addEventListener('resize', this._onViewportResize);
      window.addEventListener('orientationchange', this._onOrientationChange);
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', this._onViewportResize);
        window.visualViewport.addEventListener('scroll', this._onViewportResize);
      }
    }
    document.addEventListener('visibilitychange', this._onVisibilityChange);
    document.addEventListener('gesturestart', this._onGestureGuard, { passive: false });
    document.addEventListener('gesturechange', this._onGestureGuard, { passive: false });
  }

  consumeEdgeTriggers() {
    this.attackPressed = false;
    this.iaiPressed = false;
    this.dashPressed = false;
  }

  isActive() {
    return (
      this._stickPointerId !== null ||
      this._slashPointers.size > 0 ||
      this._iaiPointerId !== null ||
      this._dashPointerId !== null ||
      this._canvasAimPointerId !== null
    );
  }

  syncVisuals(state) {
    if (!this._mounted || this._destroyed || !this._root) return;

    const configuredMode = normalizeJoystickMode(this.game?.save?.settings?.joystickMode);
    if (configuredMode !== this.joystickMode) {
      this.setJoystickMode(configuredMode);
    }

    const visible = Boolean(this.game && this.game.phase === 'playing' && this.game.isTouchModeActive?.());
    if (this._visCache.visible !== visible) {
      this._visCache.visible = visible;
      this._root.classList.toggle('is-visible', visible);
      if (visible) {
        this._syncVisualViewport();
        this._refreshSafeInsets();
      } else {
        this.reset();
      }
    }

    const player = state?.player || this.game?.state?.player || null;
    if (!player) return;

    // Iai button charge badge, disabled state, chain/exec highlight, and cooldown ring
    const charges = Math.max(0, Math.floor(player.iaiCharges ?? 0));
    const maxCharges = Math.max(1, Math.floor(player.iaiMaxCharges ?? 1));
    const chainReady = isFreeOrExecIaiAvailable(player, state || this.game?.state);
    const iaiDisabled = charges <= 0 && !chainReady;

    let iaiProgress = 1;
    if (charges < maxCharges) {
      const cdMax = Math.max(0.1, player.iaiMaxCooldown || player.iaiCooldown || 4.8);
      const cdCur = clamp(player.iaiCooldownTimer || 0, 0, cdMax);
      iaiProgress = clamp(1 - cdCur / cdMax, 0, 1);
    }
    const iaiDashOffset = (RING_CIRCUMFERENCE * (1 - iaiProgress)).toFixed(1);

    if (this._visCache.iaiCharges !== charges && this._iaiBadge) {
      this._visCache.iaiCharges = charges;
      this._iaiBadge.textContent = String(charges);
    }
    if (this._visCache.iaiDisabled !== iaiDisabled && this._iaiBtn) {
      this._visCache.iaiDisabled = iaiDisabled;
      this._iaiBtn.classList.toggle('is-disabled', iaiDisabled);
    }
    if (this._visCache.iaiChainReady !== chainReady && this._iaiBtn) {
      this._visCache.iaiChainReady = chainReady;
      this._iaiBtn.classList.toggle('is-chain-ready', chainReady);
    }
    if (this._visCache.iaiDashOffset !== iaiDashOffset && this._iaiRingProgress) {
      this._visCache.iaiDashOffset = iaiDashOffset;
      this._iaiRingProgress.style.strokeDashoffset = iaiDashOffset;
    }

    // Dash button disabled state and cooldown ring
    const dashCd = Math.max(0, player.dashCd || 0);
    if ((this._prevDashCd <= 0 && dashCd > 0) || dashCd > this._dashMaxCd) {
      this._dashMaxCd = Math.max(0.1, dashCd);
    } else if (dashCd <= 0) {
      this._dashMaxCd = 0.68;
    }
    this._prevDashCd = dashCd;
    const dashDisabled = dashCd > 0;
    const dashProgress = dashDisabled ? clamp(1 - dashCd / Math.max(0.1, this._dashMaxCd), 0, 1) : 1;
    const dashDashOffset = (RING_CIRCUMFERENCE * (1 - dashProgress)).toFixed(1);

    if (this._visCache.dashDisabled !== dashDisabled && this._dashBtn) {
      this._visCache.dashDisabled = dashDisabled;
      this._dashBtn.classList.toggle('is-disabled', dashDisabled);
    }
    if (this._visCache.dashDashOffset !== dashDashOffset && this._dashRingProgress) {
      this._visCache.dashDashOffset = dashDashOffset;
      this._dashRingProgress.style.strokeDashoffset = dashDashOffset;
    }
  }

  reset() {
    this._releaseStick();

    this._slashPointers.clear();
    this.attackHeld = false;
    this.attackPressed = false;
    this._slashBtn?.classList.remove('is-pressed');
    this._updateAimIndicator(this._slashAimEl, null);

    this._iaiPointerId = null;
    this._iaiAimAngle = null;
    this.iaiPressed = false;
    this._iaiBtn?.classList.remove('is-pressed');
    this._updateAimIndicator(this._iaiAimEl, null);

    this._dashPointerId = null;
    this.dashPressed = false;
    this._dashBtn?.classList.remove('is-pressed');

    this._canvasAimPointerId = null;
    this._canvasAimAngle = null;
    this.manualAimAngle = null;
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this.reset();

    if (typeof window !== 'undefined' && this._orientationTimer !== null) {
      window.clearTimeout(this._orientationTimer);
      this._orientationTimer = null;
    }

    if (!this._mounted) return;
    this._mounted = false;

    this._root?.removeEventListener('contextmenu', this._onContextMenu);
    this._root?.removeEventListener('touchstart', this._onRootTouchGuard);
    this._root?.removeEventListener('touchmove', this._onRootTouchGuard);
    this._root?.removeEventListener('touchend', this._onRootTouchGuard);

    this._stickZone?.removeEventListener('pointerdown', this._onStickDown);
    this._slashBtn?.removeEventListener('pointerdown', this._onSlashDown);
    this._iaiBtn?.removeEventListener('pointerdown', this._onIaiDown);
    this._dashBtn?.removeEventListener('pointerdown', this._onDashDown);

    if (this.game?.canvas) {
      this.game.canvas.removeEventListener('pointerdown', this._onCanvasPointerDown);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointermove', this._onWindowPointerMove);
      window.removeEventListener('pointerup', this._onWindowPointerUp);
      window.removeEventListener('pointercancel', this._onWindowPointerUp);
      window.removeEventListener('blur', this._onWindowBlur);
      window.removeEventListener('resize', this._onViewportResize);
      window.removeEventListener('orientationchange', this._onOrientationChange);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', this._onViewportResize);
        window.visualViewport.removeEventListener('scroll', this._onViewportResize);
      }
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._onVisibilityChange);
      document.removeEventListener('gesturestart', this._onGestureGuard);
      document.removeEventListener('gesturechange', this._onGestureGuard);
    }

    if (this._root) {
      this._root.classList.remove('is-visible', 'is-fixed-stick');
      this._root.removeAttribute('data-joystick-mode');
      if (this._createdRoot && this._root.parentNode) {
        this._root.parentNode.removeChild(this._root);
      } else {
        this._root.innerHTML = '';
      }
    }
  }
}
