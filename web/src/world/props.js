// Mobilier, murs de cloture, reseau aerien, enseignes, lieux emblematiques et cimetiere paysager.
// Chaque famille est construite dans son propre fichier (./props/) ; la geometrie statique est fusionnee
// par materiau et par dalle, les modeles glb sont instancies.
import { createKit } from './props/kit.js';
import { createSigns } from './props/signs.js';
import { buildWalls } from './props/walls.js';
import { buildFurniture, buildYards } from './props/furniture.js';
import { buildPower } from './props/power.js';
import { buildCemetery } from './props/cemetery.js';
import { buildLife } from './props/life.js';
import { buildSuper5 } from './props/super5.js';
import { buildChurch } from './props/church.js';

export async function init(ctx) {
  ctx.step?.('mobilier');
  const kit = await createKit(ctx);
  const signs = createSigns(kit);
  const out = {}, report = { counts: out };
  const run = (name, fn) => { try { return fn(); } catch (e) { console.error('[props] ' + name, e); return null; } };

  run('eglise', () => buildChurch(kit, out));
  report.cemetery = run('cimetiere', () => buildCemetery(kit, signs, out));
  run('mobilier', () => buildFurniture(kit, signs, out));
  report.walls = run('murs', () => buildWalls(kit, ctx));
  run('reseau', () => buildPower(kit, ctx, out));
  run('cours', () => buildYards(kit, ctx, out));
  run('super5', () => buildSuper5(kit, out));
  report.life = run('vie', () => buildLife(kit, ctx, out));
  report.signs = signs.done();

  const { group, stats } = await kit.finalize(ctx.scene);
  report.stats = stats;
  report.occupied = kit.cleared;          // vegetation.js : rien ne pousse dans les bassins ni sur les escaliers
  ctx.props = report;
  return { group, report };
}
