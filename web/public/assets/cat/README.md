# Cat models

Both files are unmodified downloads (byte-identical to the source, no optimisation pass was needed).
Fetched 2026-12-29 without any login.

## cat.glb — main player model (semi-realistic)

- **Title:** Orange Tabby
- **Author:** vinish.dev
- **Licence:** CC BY 4.0 — attribution REQUIRED
- **Source page:** https://vinish.dev/free-3d-models/cats
- **Direct file:** https://vinish-models.pages.dev/cats/orange-tabby.glb
- **Credit line to show in the game's credits:**
  `"Orange Tabby" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0`
- **sha256:** 938b950708fe72e521524b0760951eefc0a0e032d64cb727931d3ab3e4bf8534
- **Size:** 2.37 MB, 57,767 triangles, 33,363 vertices, 1 skinned mesh (`Orange_Tabby_Body`) with 5 primitives
- **Materials:** Fur, Eye_Gold, Nose_Pink, Whisker, Pad_Pink (uses `KHR_materials_clearcoat`, vertex colours `COLOR_0`)
- **Textures (embedded JPEG):** fur 512², fur_normal 512², eyeGold 256², nose 256², nose_normal 256²
- **Rig:** 32 joints under `Armature` — Root, Hips, Spine, Chest, Neck1, Neck2, Head, Jaw, Tail1–6, Ear_L/R,
  Front_/Hind_ Upper/Lower/Pastern/Paw _L/_R
- **Units / axes:** metres, +Y up, **forward = +Z** (head at z ≈ +0.15, tail at z ≈ −0.22), origin on the ground between the paws
- **Bounding box (bind pose):** 0.197 (X) × 0.329 (Y) × 0.523 (Z) m; min (−0.099, 0, −0.256), max (0.099, 0.329, 0.267)
- **Animations (all in place, no root motion, all loop):**

  | Clip | Duration | Notes |
  | --- | --- | --- |
  | `Idle` | 3.00 s | standing, breathing |
  | `Walk` | 0.96 s | |
  | `Trot` | 0.56 s | |
  | `Run`  | 0.44 s | gallop |
  | `Sit`  | 3.00 s | held sitting pose (no stand→sit transition; cross-fade into it) |
  | `Meow` | 1.50 s | jaw opens |

- **Not included:** jump, lie/sleep, lick. Jump has to be done in code (e.g. Run pose + vertical arc).
- **Look:** realistic proportions and coat, procedurally built; eyes are slightly oversized. Not a photoscan.

### Coat variants (same rig, same 6 clips, same clip names — drop-in swaps or NPC cats)

Same licence and author; credit line uses each model's own name.
`https://vinish-models.pages.dev/cats/<name>.glb` with `<name>` in:
`orange-tabby`, `black-cat`, `siamese`, `british-shorthair`, `sphynx`, `bengal`, `calico`, `tuxedo`, `scottish-fold`
(~57k tris, 1.8–2.4 MB each) and long-haired `persian`, `maine-coon`, `ragdoll` (120–131k tris, 6.3–6.9 MB each).
Only `orange-tabby` is stored here.

## cat-alt.glb — fallback with more clips (stylised, chibi)

- **Title:** animal_cat (from "Cute Pets & Wildlife FREE Sample")
- **Author:** Vuena
- **Licence:** CC0 1.0 (public domain, no attribution needed)
- **Source:** https://github.com/Vuena/free-low-poly-animals-cc0 (file `GLB/animal_cat.glb`; also https://vuena.itch.io/blocky-pets-free)
- **sha256:** 326acc214d5f700940df3313647464a5a74356c96eb412d4c841de0e8cbb1d6e
- **Size:** 0.94 MB. Two skinned meshes sharing one skin: `cat_LOD0` (7,188 tris) and `cat_LOD1` (2,452 tris).
  **Both are visible by default — hide one of them after loading.**
- **Textures (embedded PNG):** albedo 2048², ORM 2048²; one material
- **Rig:** 19 joints — Root, Hips, Spine, Neck, Head, Jaw, Lids, Ear_L/R, Front/Back Upper/LowerLeg_L/R, Tail_1, Tail_2
- **Units / axes:** metres, +Y up, **forward = +Z**, origin on the ground
- **Bounding box (bind pose):** 0.399 (X) × 0.562 (Y) × 0.563 (Z) m — about 1.7× taller than cat.glb and big-headed
- **Animations (30 fps, in place, clips animate translation/rotation/scale):**
  `idle` 2.00 s, `idle_alt` 2.40 s, `walk` 0.80 s, `run` 0.53 s, `jump` 1.33 s (hips rise ~0.31 m in clip),
  `eat` 3.00 s, `sit` 2.00 s, `sleep` 3.00 s, `attack` 1.20 s, `call` 1.60 s (meow), `hit` 0.60 s, `death` 1.33 s

## Trade-off

`cat.glb` looks like a real cat but has only 6 clips. `cat-alt.glb` has 12 clips (jump, sleep, eat) but is a cartoon toy cat
and does not fit a realistic scene. The skeletons differ, so clips cannot be shared between the two without retargeting.
