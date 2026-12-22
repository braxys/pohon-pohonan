# Smooth Trunk, Varied Solid Dial Floor, and 3D Orbiting Gifts Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refine Gesture 1 trunk emergence smoothness, add varied non-solid-full textured sectors to the rotating circular dial floor, and upgrade Gesture 4 gifts into 3D shaded boxes orbiting around the tree in sync with the dial.

**Architecture:** All visual updates live inside `D:\Projects\pohon\app.js` using the existing ASCII Z-buffer (`plotCell`, `flushZBuffer`) with explicit Z-layer separation (`floor [-1.80..-1.30]` < `ripple [-1.28..-1.20]` < `back gifts [-1.15..0]` < `tree/trunk [0..0.82]` < `reindeer [0.88]` < `front gifts [0..1.15]`). Reindeer renders before gifts so the reindeer halo only clears tree cells.

**Tech Stack:** Vanilla JavaScript (ES Modules), HTML5 2D Canvas, ASCII Z-buffer renderer.

---

### Task 1: Smooth Gesture 1 Trunk Growth (`populateTrunk`)

**Files:**
- Modify: `D:\Projects\pohon\app.js` (`populateTrunk`)

- [ ] **Step 1: Update `populateTrunk` with eased height, tip-row fade, and bark depth**
  - Wait for `state.seedProgress >= 1`.
  - Ease Gesture 1 growth `g1 = easeOutCubic(clamp((state.groundProgress - 0.08) / 0.77, 0, 1))` for `2` base rows, plus smooth extension `+2` rows via `treeExt = easeOutCubic(clamp(state.treeProgress / 0.25, 0, 1))`.
  - Compute per-row `rowFrac = clamp(exactRows - r, 0, 1)`, fading alpha and morphing glyph (`·` -> `:` -> `|`/`#`) on the emerging tip row.

### Task 2: Varied Solid Sectors on Dial Floor & Z-Depth Shift (`populateGroundRings`)

**Files:**
- Modify: `D:\Projects\pohon\app.js` (`populateGroundRings`)

- [ ] **Step 1: Shift floor dial and ripple Z-depth to `[-1.80, -1.20]`**
  - Keep floor dial in `[-1.80, -1.30]` and snow ripple wave in `[-1.28, -1.20]` so back-orbiting 3D gifts (`[-1.15, 0)`) always render above the floor and behind the tree.
- [ ] **Step 2: Add 3 concentric varied solid arc-sector bands (`DIAL_SOLID_BANDS`)**
  - Band A (`r` `0.65..0.75`, `spin: 0.16`, 4 sectors), Band B (`r` `0.48..0.57`, `spin: -0.22`, 3 sectors), Band C (`r` `0.28..0.39`, `spin: 0.30`, 6 sectors).
  - Leave ~55–65% open between sectors; fill active sectors with textured ASCII (`#`, `=`, `+`, `:`) using `RING_LUT` / `RIPPLE_LUT` and depth shading.

### Task 3: 3D Orbiting Gifts (`GIFT_SPECS`, `populateGifts`, `animate`, `populateReindeer`)

**Files:**
- Modify: `D:\Projects\pohon\app.js` (`GIFT_SPECS`, `populateGifts`, `populateReindeer`, `animate`)
- Modify: `D:\Projects\pohon\index.html` (cache-busting `?v=20261222e`)

- [ ] **Step 1: Spread `GIFT_SPECS` angles around full `2 * Math.PI` circle with `d` (box depth)**
- [ ] **Step 2: Render `populateReindeer` before `populateGifts` in `animate` and keep reindeer at `z = 0.88`**
- [ ] **Step 3: Rewrite `populateGifts` as 3D shaded boxes orbiting at `g.angle + state.time * 0.16`**
  - Align orbit ellipse `(rx = gridCols * 0.44, ry = gridRows * 0.145)` with the dial floor.
  - Project visible vertical faces (`nz > 0.05`) with key-light shading (`box` vs `shade`), top lid parallelogram (`#`/`=`), cross-ribbons, and top bow `* o *`.
  - Compute continuous `baseZ = sinA * 1.15` so gifts smoothly pass behind the tree (`< 0`) and in front of tree/reindeer (`> 0.88`).
- [ ] **Step 4: Verify syntax, tree rotation, multi-viewport screenshots (Gesture 1, floor sectors, Gesture 4 3D orbiting gifts at t0/t1), and 60 FPS, then sync to Downloads**
