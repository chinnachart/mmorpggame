// Prints the base monster table (before difficulty scaling), items and spawn places as JSON.
// Used by tools/monsters_xlsx.py; run with DIFFICULTY=1 and MOB_POWER=1 so the values are the base ones.
process.env.DIFFICULTY = '1';
process.env.MOB_POWER = '1'; // also leave out the owner's ×2 monster power: the sheet holds base values
const { MOBS, ITEMS } = await import('../server/data.js');
const { buildMaps, buildRuins } = await import('../server/maps.js');
const maps = Object.values(buildMaps());
maps.push(buildRuins('x'));
const where = {};
for (const m of maps) for (const sp of m.spawns || []) {
  (where[sp.type] ||= []).push({ map: m.name, count: sp.count, event: sp.event || '' });
}
const items = Object.fromEntries(Object.entries(ITEMS).map(([id, it]) => [id, { name: it.name, type: it.type, price: it.price || 0 }]));
console.log(JSON.stringify({ mobs: MOBS, items, where }));
