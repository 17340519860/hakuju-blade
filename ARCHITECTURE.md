# 白昼残樱 · 断风录 (HAKUJU: Blade of Drifting Petals) — Architecture & Module Contracts

> Single source of truth for all modules. Every engineer MUST obey these exact exports, data structures, and invariants so independently built modules compile, bundle, and play together without friction.

---

## 1. Visual & Game-Feel Iron Rules

1. **Strict Light-Mode Daylight Aesthetic**:
   - Act 1 (**晨雾樱庭**, `act1_sakura`): Warm ivory sandstone `#f4efe6`, pale stone tile mortar `#dfd5c5`, sunlit koi pond `#cbe4e8`, vermilion railings `#d9534f`, drifting cherry petals `#f9a8c4` / `#ffd6e5`.
   - Act 2 (**翠岚竹苑**, `act2_bamboo`): Pale celadon flagstone `#eef4ec`, misty jade shadows `#b8d4c4`, swaying translucent bamboo shadows, drifting emerald bamboo leaves `#67b279`, clear stream stone trough.
   - Act 3 (**云海白玉天坛**, `act3_jade`): Luminous white jade slabs `#f6f8fb`, champagne-gold sundial inlays `#d8b268`, rolling sky-blue & white cloud sea `#cfe6f7` / `#ffffff`, golden sunlight motes & white crane feathers.
   - UI: Apple-style frosted light glass (`rgba(255, 255, 255, 0.74)`, `backdrop-filter: blur(18px)`, subtle light borders `rgba(255,255,255,0.85)`, deep ink text `#1e293b`, muted slate `#475569`, vermilion accent `#dc4a4a`, indigo accent `#3b6ea8`). **NO dark mode or black canvas backgrounds anywhere.**

2. **Five Mandatory Combat Feel Mechanisms**:
   - **Instant Eccentric Crescent Smear**: `dur: 0.135~0.170`s, `halfSpan: 1.24` (normal) / `1.58` (heavy) rad, tip snaps instantly to `endA`, tail catches up via `Math.pow(u, 0.72) * 0.86`, eccentric inner arc closes crescent, bright outer cutting edge.
   - **Step-in Lunge Impulse**: On slash start, apply velocity impulse `260~420 px/s` toward aim angle, dampened via `Math.pow(0.0004, dt)` exponential friction.
   - **Whiff vs Hitstop Contrast**: `0ms` hitstop on whiff; `0.065s` light meat hit, `0.085s` heavy hit, `0.095s` parry clang, multi-target stacking capped at `0.140s`. During `hitstop > 0`, entity simulation pauses, **camera shake and slash-flash timers keep updating**.
   - **Through-Slash & Split-Clip Fracture**: Every melee hit spawns a razor-sharp diagonal cut line across the target and sets `entity.splitOffset` (`7~11px`, decaying over `0.19s`). `drawSplitEntity()` clips upper and lower halves with opposite offsets. Lethal hits launch severed halves apart into ink-petal burst. Ground retains subtle ink slash marks that fade over 8~12s.
   - **Iai Delayed Detonation & Steel Parry**:
     - Iai dash (Right-click / Space): Invulnerable high-speed pierce through enemies, records line-segment hits into `state.delayedCuts` (`timer: 0.22 + order * 0.045`), plays sheathe animation + golden guard glint + `playSheatheClick()`, then detonates staggered X-slashes with pitch-escalating meat cleave audio and stacked hitstop.
     - Parry: Enemies telegraph parryable strikes with a **shrinking crimson ring** (`parryRingProgress` from `0` to `1`). Slashing facing/near the enemy during the active parry window triggers `playParryClang()`, `0.095s` hitstop, golden cross-spark shockwave, heavy posture damage (shattering guard into `2.8s` vulnerable staggered state), and restores Iai charge.
     - Projectile Deflection: Slashing enemy talismans either shatters them or deflects them back (`reflected: true`) to damage enemies.

3. **Arena Coordinate System**:
   - Logical arena playfield: `ARENA_W = 1360`, `ARENA_H = 820` (playable inner margin `MARGIN = 68`).
   - Camera smoothly follows player with gentle spring + parallax offset + directional shake (`shakeX`, `shakeY`), keeping arena comfortably framed on any viewport (`window.innerWidth x window.innerHeight` with `devicePixelRatio` scaling).

---

## 2. Exact File Layout & Module Contracts

> **CRITICAL BUNDLER RULE**: `scripts/build-singlefile.mjs` bundles all `src/**/*.js` files in topological order by stripping `import`/`export` syntax OR wrapping modules cleanly into a single IIFE scope. To guarantee BOTH native browser ES Modules (`index.html`) AND single-file bundling (`dist/hakuju-blade.html`) work 100% cleanly:
> - Use standard static ES module `import { ... } from './...'` and named `export function / export class / export const` ONLY (no dynamic `import()`, no `export default`, no circular imports, no duplicate top-level identifier names across different files unless prefixed or scoped cleanly — note the bundler will wrap each module in its own closure factory `__modules["src/..."]`, so module-local names are safe, while named exports must match this doc!).

### 2.1 `src/core/constants.js`
Exports:
- `ARENA`: `{ W: 1360, H: 820, MARGIN: 68 }`
- `COMBAT_PHYSICS`:
  ```js
  export const COMBAT_PHYSICS = {
    SLASH_DUR_LIGHT: 0.145,
    SLASH_DUR_HEAVY: 0.168,
    SLASH_HALF_SPAN_LIGHT: 1.24,
    SLASH_HALF_SPAN_HEAVY: 1.58,
    TAIL_POWER: 0.72,
    LUNGE_SPEED_LIGHT: 300,
    LUNGE_SPEED_HEAVY: 390,
    LUNGE_DAMPING: 0.0004,
    HITSTOP_LIGHT: 0.065,
    HITSTOP_HEAVY: 0.085,
    HITSTOP_PARRY: 0.095,
    HITSTOP_IAI_POP: 0.055,
    HITSTOP_CAP: 0.140,
    SPLIT_OFFSET_LIGHT: 8.5,
    SPLIT_OFFSET_HEAVY: 11.0,
    SPLIT_DECAY_DUR: 0.19,
    IAI_SHEATHE_DELAY: 0.22,
    IAI_STAGGER_STEP: 0.045,
    IAI_HIT_RADIUS_PAD: 34,
    INPUT_BUFFER_SEC: 0.13,
    COMBO_RESET_SEC: 0.62,
    PARRY_WINDOW_MIN: 0.56,   // red ring progress >= 0.56 (shrinks to 1.0)
    PARRY_WINDOW_MAX: 1.04,
    POSTURE_BREAK_STUN: 2.8
  };
  ```
- `ACT_THEMES`: Map keyed by `'act1_sakura' | 'act2_bamboo' | 'act3_jade'` with full palette, Chinese name, subtitle, particle type (`'petal' | 'bamboo' | 'feather'`), water/cloud colors.
- `SCHOOL_META`: Metadata for 6 perk schools (`wind`, `iai`, `thunder`, `crimson`, `ink`, `heavy`) with `{ id, name, color, bgTint, badge, resonance2, resonance3 }`.
- `RARITY_META`: Metadata for `'common' | 'rare' | 'legendary'` with `{ name, color, border }`.
- `SPRITE_ASSETS`:
  ```js
  export const SPRITE_ASSETS = {
    playerBodyPng: null,
    katanaPng: null,
    enemies: {
      ronin: null,
      talisman: null,
      samurai: null,
      ninja: null,
      parasol: null,
      monk: null,
      lancer: null,
      bomber: null
    },
    bosses: {
      fujiwara: null,
      suiyu: null,
      kyogetsu: null
    },
    loadFromFile(slotKey, fileOrUrl) { ... } // helper allowing runtime drop-in transparent PNG!
  };
  ```

### 2.2 `src/core/math.js`
Exports:
- `clamp(v, min, max)`
- `lerp(a, b, t)`
- `dist(x1, y1, x2, y2)`
- `distSq(x1, y1, x2, y2)`
- `angleTo(x1, y1, x2, y2)`
- `normalizeAngle(a)`
- `angleDiff(a, b)` (shortest signed difference in `[-PI, PI]`)
- `rand(min, max)`
- `randInt(min, max)`
- `pick(arr)`
- `shuffle(arr)`
- `pointToSegmentDist(px, py, x1, y1, x2, y2)` -> `{ dist, proj, nearX, nearY }`
- `sectorHitTest(ox, oy, aimAngle, halfSpan, radius, tx, ty, tr)` -> `boolean`
- `createRng(seed)` (optional seeded rng helper)

### 2.3 `src/core/audio.js`
Exports:
- `class KatanaAudioEngine`:
  - Preserves ALL 4 exact core synthesized methods from reference spec:
    - `init()`
    - `playWhoosh(comboStep = 0)`
    - `playMeatCleave(isHeavy = false, multiHitIndex = 0)`
    - `playParryClang()`
    - `playSheatheClick()`
  - Plus extended procedural Web Audio effects (all zero external files):
    - `playIaiDash()` (sharp silk-ripping wind burst + high harmonic)
    - `playIaiDetonate(order = 0)` (crisp rising cross-blade pop + sub thump)
    - `playDeflectTalisman()` (crystalline chime + paper snap)
    - `playThunderStrike()` (crackle + rolling lowpass thunder)
    - `playSwordWave()` (resonant whistling blade arc)
    - `playPlayerHit()` (dull wooden impact + muffled thud)
    - `playGuardBreak()` (shattering chime + resonant gong)
    - `playBossPhase()` (deep taiko drum + koto glissando)
    - `playUiClick()`, `playCardSelect()`, `playCoin()`, `playHeal()`, `playShrineChime()`
  - Procedural Pentatonic Japanese BGM Synthesizer:
    - `setBgmMode(mode)` where `mode` is `'menu' | 'combat' | 'boss' | 'calm' | 'off'`
    - `setMasterVolume(vol)` / `setBgmVolume(vol)` / `toggleMute()` / `isMuted()`
    - Uses Hirajoshi / Yo pentatonic scale with plucked koto + soft shakuhachi-like filtered sine pad + subtle taiko pulse during combat/boss, cleanly throttled via Web Audio scheduler so it never glitches or leaks nodes.

### 2.4 `src/core/storage.js`
Exports:
- `META_UPGRADES`: Array of 6 permanent Sword Heart Stele (剑心碑) upgrades:
  - `vitality` (气血本源, max 5, +15 maxHP/lv)
  - `edge` (淬刃锻锋, max 5, +8% dmg/lv)
  - `iai_flow` (明镜止水, max 4, +12% Iai recharge/lv)
  - `silver_pouch` (行囊纹银, max 4, +35 starting silver/lv)
  - `parry_grace` (心眼修为, max 3, +8% parry window & +12% posture dmg/lv)
  - `paper_doll` (替身纸人, max 1, 1x death-defy revive with 45% HP & shockwave per run)
- `loadSave()` -> returns sanitized save object:
  ```js
  {
    jadeSouls: 0,
    upgrades: { vitality: 0, edge: 0, iai_flow: 0, silver_pouch: 0, parry_grace: 0, paper_doll: 0 },
    unlockedWeapons: ['yukibashiri', 'hotarumaru', 'murasame'], // 'mumei' unlocked via Act 1 clear or 120 jadeSouls
    discoveredPerks: [],
    discoveredRelics: [],
    defeatedEnemies: {}, // { enemyType: count }
    stats: { runs: 0, clears: 0, bestWave: 0, bestCombo: 0, totalKills: 0, totalParries: 0, bestShuraDepth: 0 },
    settings: { muted: false, masterVol: 0.75, bgmVol: 0.45, screenShake: 1.0, showHints: true }
  }
  ```
- `saveData(data)`
- `getUpgradeCost(upgradeId, currentLevel)` -> number
- `buyMetaUpgrade(save, upgradeId)` -> `{ ok, save, reason }`
- `refundMetaUpgrades(save)` -> `{ save, refunded }`
- `unlockWeaponWithSouls(save, weaponId)` -> `{ ok, save, reason }`
- `getMetaBonuses(save)` -> `{ maxHpBonus, dmgMult, iaiRechargeMult, startSilver, parryWindowBonus, postureDmgMult, revives }`

### 2.5 `src/data/weapons.js`
Exports:
- `WEAPONS`: Array of 4 weapons, each with:
  ```js
  {
    id: 'yukibashiri' | 'hotarumaru' | 'murasame' | 'mumei',
    name, title, styleTag, description, unlockHint, unlockCost,
    stats: {
      baseDamage, slashRadius, attackCooldown, lungeMult,
      comboCount, heavyStepIndex, critChance, critMult,
      iaiMaxCharges, iaiCooldown, iaiDistance, iaiDamageMult,
      iaiMultiDash, // 2 for murasame
      chargeIai,    // true for mumei (builds Sword Intent stacks)
      postureDmgMult, moveSpeed
    },
    palette: {
      bladeColor, guardColor, sheathColor, haoriColor, haoriAccent, scarfColor,
      slashFillLight, slashEdgeLight, slashFillHeavy, slashEdgeHeavy, iaiColor
    }
  }
  ```
- `getWeaponById(id)`

### 2.6 `src/data/perks.js`
Exports:
- `PERKS`: Array of **24** distinct game-changing perks (4 per school across `wind`, `iai`, `thunder`, `crimson`, `ink`, `heavy`), each:
  ```js
  {
    id, name, school, rarity, maxLevel: 3,
    summary, // concise impact text
    levelText(lv), // exact effect at lv 1..3
    iconGlyph // clean traditional kanji/symbol e.g. '风', '樱', '雷', '镜', '墨', '岩' (NO emoji!)
  }
  ```
  Required IDs (so `combat.js` can bind every single one):
  - Wind: `zanshin_wave`, `wind_pressure`, `swallow_combo`, `wind_barrier`
  - Iai: `blood_sakura_iai`, `swallow_shadow_iai`, `still_water`, `homing_petals`
  - Thunder: `thunder_parry`, `mirror_deflect`, `minds_eye`, `quake_counter`
  - Crimson: `crimson_mark`, `execute_rift`, `dew_blade`, `lotus_evade`
  - Ink: `ink_clone`, `orbit_swords`, `iai_talismans`, `taiji_array`
  - Heavy: `rock_breaker`, `unyielding_stance`, `wall_slam`, `musou_momentum`
- `RELICS`: Array of **12** relics (`{ id, name, rarity, cost, iconGlyph, summary, detail }`):
  - `wind_chime`, `old_tassel`, `jade_gourd`, `silver_comb`, `iron_tsuba`, `white_feather`, `crimson_lacquer`, `inkstone`, `bamboo_flute`, `fox_mask`, `golden_fan`, `mirror_shard`
- `getPerkById(id)`, `getRelicById(id)`
- `rollPerkChoices(runState, count = 3, guaranteedRare = false)` -> returns array of `{ perk, nextLevel, isUpgrade }`
- `getSchoolCounts(runState)` -> `{ wind: n, iai: n, ... }`
- `getActiveResonances(runState)` -> array of `{ school, tier: 2|3, name, description }`

### 2.7 `src/data/events.js`
Exports:
- `SHRINE_EVENTS`: Array of **8** rich White Fox Shrine encounters (`{ id, title, subtitle, narrative, choices: [{ id, label, preview, canSelect(run), apply(run) -> resultText }] }`)
- `TEAHOUSE_OPTIONS`: Array of 3 resting actions (`drink_tea`, `hone_blade`, `meditate_iai`)
- `generateShopInventory(runState)` -> returns `{ perks: [...], relics: [...], healItem: { name, cost, healPct } }`
- `pickRandomEvent(usedEventIds)`

### 2.8 `src/data/stages.js`
Exports:
- `ACTS`: Array of 3 acts (`act1_sakura`, `act2_bamboo`, `act3_jade`), each containing `{ index, id, name, subtitle, bossId, bossName, bossTitle }`.
- `generateActMap(actIndex)` -> generates a 5-column branching node graph (Column 0: start combat; Column 1: 2 branches combat/elite/shrine; Column 2: 2-3 branches teahouse/shop/combat/shrine; Column 3: 2 branches elite/shop/teahouse; Column 4: Act Boss). Each node:
  ```js
  { id, col, row, type: 'combat' | 'elite' | 'teahouse' | 'shop' | 'shrine' | 'boss', label, nextIds: [...], cleared: false }
  ```
- `getEncounterConfig(actIndex, col, nodeType, shuraDepth = 0)` -> returns `{ waves: [[{ type, count, eliteAffix? }, ...], ...], props: [{ type: 'lantern' | 'sake_jar' | 'rock', x, y }, ...], rewardSilver, rewardJade }`.

### 2.9 `src/render/vfx.js`
Exports:
- `drawCrescentSmear(ctx, sl, fillStyle, edgeStroke)` (100% faithful to reference eccentric dual-circle spec + optional glow rim)
- `class VfxManager`:
  - Manages: `slashes[]`, `cutLines[]`, `groundMarks[]`, `particles[]`, `ambientParticles[]`, `lightningBolts[]`, `shockwaves[]`, `floatingTexts[]`, `afterimages[]`, `severedHalves[]`, `swordWaves[]`, `inkTalismans[]`
  - Methods:
    - `resetForRoom(themeId)`
    - `spawnSlash(opts)` (`{ x, y, angle, dir, radius, heavy, fillStyle, edgeStroke, dur }`)
    - `spawnCutLine(x, y, angle, length, color, width)`
    - `spawnGroundMark(x, y, angle, length, alpha)`
    - `spawnHitSparks(x, y, angle, count, color, isHeavy)`
    - `spawnParryBurst(x, y)` (big golden cross flare + expanding shockwave ring + metallic sparks)
    - `spawnShockwave(x, y, maxRadius, color, lineWidth)`
    - `spawnLightning(x1, y1, x2, y2, color)`
    - `spawnAfterimage(x, y, facing, color, bobY)`
    - `spawnIaiRibbon(x1, y1, x2, y2, color)`
    - `spawnSeveredKill(x, y, angle, radius, color, accentColor)` (two halves sliding apart along cut angle + ink/petal burst!)
    - `spawnFloatingText(x, y, text, color, scale)`
    - `applyWindImpulse(x, y, angle, radius, force)` (physically blows ambient petals/leaves/feathers & dust around slashes and Iai dashes!)
    - `update(dt, realDt, hitstopActive, themeId)` (`realDt` continues updating camera-feel flashes/sparks subtly during hitstop)
    - `renderGroundLayer(ctx)` (ground ink marks + shadows)
    - `renderForegroundLayer(ctx)` (slashes, cut lines, severed halves, sparks, lightning, shockwaves, ambient wind particles, floating damage/parry numbers)

### 2.10 `src/render/sprites.js`
Exports:
- `drawSplitEntity(ctx, entity, drawBodyFn)` (exact clip() upper/lower offset implementation from reference spec, rotated along `entity.splitAngle || 0` for extra crispness!)
- `updateProceduralGait(player, isMoving, dt, timeSec)` (sinusoidal bobbing, tilt, squash/stretch recovery, 4-segment inertial scarf/ribbon physics)
- `draw2DSwordsman(ctx, player, weaponPalette, timeSec)` (refined multi-layer 2D samurai/ronin with conical kasa hat or headband, haori coat with crest & hem sway, inertial scarf, separate waist scabbard, independent hovering katana + guard glint during sheathe, golden/crimson aura on high combo or Still Water buff, + `SPRITE_ASSETS` PNG override support)
- `drawEnemy(ctx, enemy, timeSec)` (distinct handcrafted 2D vector art for all 8 enemy types + elite aura badge + posture bar + HP bar + **shrinking red parry telegraph ring** + `drawSplitEntity` wrapper + `SPRITE_ASSETS` PNG override)
- `drawBoss(ctx, boss, timeSec)` (grand detailed 2D vector art for `fujiwara`, `suiyu`, `kyogetsu` with phase-2 visual transformation, capes/parasols/orbiting blades, shrinking red parry ring, `drawSplitEntity` wrapper + `SPRITE_ASSETS` PNG override)
- `drawProjectile(ctx, proj, timeSec)` (fluttering paper talisman, shuriken, crescent sword wave, boss feather/blade)
- `drawProp(ctx, prop, timeSec)` (stone lantern, explosive sake jar with red seal, mossy boulder, wooden training dummy in Dojo)

### 2.11 `src/render/environment.js`
Exports:
- `class EnvironmentRenderer`:
  - `setTheme(themeId)`
  - `update(dt, timeSec)` (updates koi fish swimming, pond ripples, swaying bamboo shadow phase, scrolling cloud-sea layers)
  - `renderBackground(ctx, camX, camY, viewportW, viewportH, timeSec)` (draws layered parallax ground, textured stone/jade tiles, koi pond / bamboo shadows / cloud sea, decorative border railings, subtle directional morning sunlight rays — ALL bright, crisp, daylight!)
  - `renderForegroundOverlay(ctx, camX, camY, timeSec)` (subtle corner overhanging sakura branch / bamboo canopy silhouettes at ultra-low opacity for depth parallax)

### 2.12 `src/gameplay/player.js`
Exports:
- `createPlayer(weapon, metaBonuses)` -> player entity object with all required state (`x, y, vx, vy, hp, maxHp, shield, facing, aimAngle, bobY, tilt, sx, sy, scarfNodes, comboStep, comboTimer, comboSide, attackCd, activeSlashAngle, activeSlashTimer, lungeVx, lungeVy, iaiCharges, iaiMaxCharges, iaiCooldownTimer, iaiDashTimer, iaiStartX, iaiStartY, iaiEndX, iaiEndY, sheatheTimer, guardGlintTimer, dashCd, dashTimer, invulnTimer, inputBuffer, swordIntent, stillWaterTimer, mindsEyeTimer, invincibleFlash, hitFlash, revivesLeft`).
- `updatePlayer(player, input, state, dt, timeSec)` (handles movement, dash-evade with perfect-dodge bullet time trigger, buffered attack execution, lunge impulse + `0.0004^dt` friction, Iai dash execution + queue registration, sheathe glint & click, gait & scarf updates).

### 2.13 `src/gameplay/enemies.js`
Exports:
- `ENEMY_CATALOG`: Metadata & lore for all 8 enemy types (for Bestiary UI & spawning).
- `spawnEnemy(type, x, y, actScale, eliteAffix = null)` -> full enemy entity with `{ id, type, name, x, y, vx, vy, radius, hp, maxHp, posture, maxPosture, postureBrokenTimer, speed, damage, facing, state, stateTimer, attackCd, parryWindowActive, parryRingProgress, parryable, sx, sy, splitOffset, splitAngle, hitFlash, crimsonMarks, stunnedTimer, eliteAffix, bobPhase, dead }`.
- `updateEnemies(state, dt, timeSec)` (all 8 enemy AI behaviors, telegraph red ring progression, talisman/shuriken firing, prop collision / wall slam detection, knockback damping, posture regeneration).
- `updateProjectiles(state, dt, timeSec)` (enemy talismans, reflected homing talismans, player crescent waves, homing sakura petals, orbit swords).

### 2.14 `src/gameplay/bosses.js`
Exports:
- `BOSS_CATALOG`: Metadata & lore for `fujiwara`, `suiyu`, `kyogetsu`.
- `spawnBoss(bossId, actScale)` -> boss entity with phase tracking (`phase: 1 | 2`), pattern queue, posture bar, multi-hit parry chain support, phase-2 transition invulnerability & arena spectacle.
- `updateBoss(boss, state, dt, timeSec)` (distinct rich multi-pattern boss fights for all 3 bosses including Fujiwara phantom slashes, Suiyu 3-parasol illusion dance, Kyogetsu 3-beat Sekiro parry combo & spatial judgement lines).

### 2.15 `src/gameplay/combat.js`
Exports:
- `queueIaiDelayedCuts(startX, startY, endX, endY, angle, enemies, delayedCuts)` (faithful to reference segment projection + `0.22 + order * 0.045` stagger)
- `performPlayerSlash(state, isHeavyOverride = false)` (computes 3-hit/4-hit combo, applies step-in lunge, spawns 1-frame crescent smear, blows wind particles, checks projectile deflection/shatter, checks parry window FIRST for Sekiro clang, checks enemy & boss & prop hits, applies 0ms whiff vs stacked meat hitstop, through-slash & split offset, and triggers all relevant perk/relic hooks)
- `performPlayerIai(state)` (invulnerable dash through arena, ribbon trail, wind vortex, queues delayed cuts, triggers Iai perks like `swallow_shadow_iai`, `iai_talismans`, `still_water`, `homing_petals`)
- `updateDelayedCuts(state, dt)` (detonates staggered X-slashes after sheathe delay, triggers `blood_sakura_iai` 100% recharge on kill!)
- `damageEnemy(state, enemy, rawDmg, opts)` (centralized damage pipeline: crit, posture, crimson marks, execute threshold, ink clone, life leech, severed kill animation, combo increment)
- `damagePlayer(state, rawDmg, sourceX, sourceY)` (handles invuln, perfect dodge, `unyielding_stance`, shield absorption, paper doll revive, red-ink hurt feedback)
- `triggerParrySuccess(state, attacker)` (clang audio, 95ms hitstop, parry burst, posture shatter, `thunder_parry`, `minds_eye`, `quake_counter`, Iai charge refund)
- `updateCombatExtras(state, dt, timeSec)` (ink clones, orbit swords, ink talismans, taiji array, wind barrier, slowmo timer, combo decay & rank computation)

### 2.16 `src/engine/runManager.js`
Exports:
- `createRunState(weaponId, save, mode = 'adventure')` (`mode`: `'adventure' | 'dojo'`)
- `class RunManager`:
  - Coordinates the full Roguelite flow:
    - `startNewRun(weaponId)` / `startDojo(weaponId)`
    - `selectMapNode(nodeId)` -> transitions to `'combat' | 'elite' | 'teahouse' | 'shop' | 'shrine' | 'boss'`
    - `onRoomCleared()` -> awards silver/jade, opens perk draft or boss relic+act transition or victory/shura choice
    - `pickPerk(perkId)` / `rerollPerks()`
    - `applyTeahouseChoice(choiceId, upgradePerkId?)`
    - `buyShopItem(category, index)`
    - `chooseShrineOption(choiceId)`
    - `advanceNextAct()` / `enterShuraEndless()`
    - `spawnDojoDummy(kind)` (for Dojo practice: `'wooden' | 'parry_samurai' | 'talisman_shooter' | 'wave_test'`, plus instant perk testing!)
    - `recordKill(enemy)` / `finishRun(victory)` (persists jade souls, discoveries, stats into `storage.js`)

### 2.17 `src/engine/game.js`
Exports:
- `class HakujuGame`:
  - Initializes Canvas 2D (DPR aware), `KatanaAudioEngine`, `EnvironmentRenderer`, `VfxManager`, `RunManager`, `UIManager`, keyboard/mouse input listeners (including input buffering & pointer aim in world space).
  - Runs `requestAnimationFrame` loop with clamped `dt` (max `0.05s`), time-scale (perfect-dodge slowmo), hitstop freeze (keeping camera shake & flash alive!), camera spring follow, and live animated title background!
  - Exposes `window.__HAKUJU_GAME__` debug/test handle for automated verification.

### 2.18 `src/ui/styles.css` & `src/ui/uiManager.js` & `index.html`
- `src/ui/styles.css`: Complete Apple frosted light-glass design system (clean sans + serif headings with system CJK fallback stack `'Noto Serif SC', 'Songti SC', 'SimSun', serif` and `'PingFang SC', 'Microsoft YaHei', sans-serif`, ZERO dark themes, smooth transitions, combo rank stamps, perk card rarity shimmers, branching SVG/HTML node map).
- `src/ui/uiManager.js`: Exports `class UIManager`:
  - Renders and manages all UI overlays driven by `game` / `runManager`:
    1. **Title Screen**: Live sakura courtyard behind frosted glass card; Play, Dojo Practice, Sword Heart Stele, Bestiary, Controls/PNG Asset Loader.
    2. **Weapon Selection Modal**: 4 selectable katanas with stat bars, color previews, unlock button for `mumei`.
    3. **Branching Act Map Overlay**: Interactive visual path across 5 columns with clear icons (剑/鬼/茶/锻/狐/首) and clickable reachable nodes.
    4. **In-Game Light-Glass HUD**: HP + White Jade Shield, Iai Charge Orbs, Silver & Jade Soul counters, Active Perks & Relics bar with hover tooltips, Combo Counter & Dynamic Rank Seal (`D`~`SSS 剑圣`), Boss HP & Posture Bar at top center, Dojo quick-spawn bar when in Dojo mode, Pause/Mute/Restart buttons.
    5. **3-Choice Perk Draft Modal**: School badges, Resonance progress indicator, Lv.1→2→3 upgrade preview, Silver Reroll button, `1/2/3` keyboard shortcuts.
    6. **Teahouse / Forge Shop / White Fox Shrine Modals**: Rich interactive panels.
    7. **Sword Heart Stele (Meta-Progression)**: Buy upgrades with Jade Souls + free Reset/Refund.
    8. **Bestiary & Codex Modal**: Tabs for Enemies/Bosses (with defeat counts & tips), 24 Perks, 12 Relics.
    9. **Pause / Settings / Custom PNG Loader Modal**: Volume sliders, shake intensity, drop-in local PNG loader hooked directly to `SPRITE_ASSETS`.
    10. **Victory / Shura Endless Choice / Defeat Summary Modal**: Run stats, build summary, Jade Souls earned, One-Click Restart or Enter Shura Endless.

---

## 3. Verification & Build Scripts

- `scripts/build-singlefile.mjs`: Bundles `index.html`, `src/ui/styles.css`, and every `src/**/*.js` into a standalone zero-dependency `dist/hakuju-blade.html` that runs identically via `file://` double-click or HTTP server.
- `scripts/verify-logic.mjs`: Imports core/data/gameplay modules in Node.js (with lightweight Canvas/DOM stubs), runs deterministic assertions over:
  - All 4 weapons, 24 perks, 12 relics, 8 shrine events, 3 acts map generation
  - Crescent smear math, hitstop stacking & cap (`<= 0.140s`), whiff `0ms` hitstop
  - Iai delayed cut queue timing (`0.22 + order * 0.045`) and Blood Sakura recharge on kill
  - Parry window detection & posture break
  - Projectile deflection & mirror_deflect multiplier
  - Boss spawning & phase transitions for all 3 bosses
  - Single-file bundle integrity check
