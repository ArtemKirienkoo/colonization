const { HEX_DIRECTIONS } = require('./constants');

function createServerTopology(mapData) {
    if (!mapData || !mapData.center || !Array.isArray(mapData.ring1) ||
        !Array.isArray(mapData.ring2) || !Array.isArray(mapData.ring3)) return null;
    const hexes = [mapData.center, ...mapData.ring1, ...mapData.ring2, ...mapData.ring3];
    if (hexes.some(hex => !hex || ![hex.q, hex.r, hex.s].every(Number.isInteger) ||
        hex.q + hex.r + hex.s !== 0)) return null;

    const hexKey = hex => `${hex.q},${hex.r},${hex.s}`;
    const hexKeys = hexes.map(hexKey);
    const hexSet = new Set(hexKeys);
    if (hexSet.size !== hexKeys.length) return null;
    const edges = new Map();
    const vertices = new Map();
    for (const hex of hexes) {
        const centerX = Math.sqrt(3) * hex.q + Math.sqrt(3) / 2 * hex.r;
        const centerY = 1.5 * hex.r;
        const corners = Array.from({ length: 6 }, (_, i) => {
            const angle = Math.PI / 180 * (60 * i - 30);
            return { x: (centerX + Math.cos(angle)) * 40, y: (centerY + Math.sin(angle)) * 40 };
        });

        for (let i = 0; i < 6; i++) {
            const unitX = centerX + Math.cos(Math.PI / 180 * (60 * i - 30));
            const unitY = centerY + Math.sin(Math.PI / 180 * (60 * i - 30));
            const vertexKey = `${Math.round(unitX * 1000)},${Math.round(unitY * 1000)}`;
            if (!vertices.has(vertexKey)) vertices.set(vertexKey, { hexes: [], pos: corners[i] });
            const vertex = vertices.get(vertexKey);
            if (!vertex.hexes.some(adjacent => hexKey(adjacent) === hexKey(hex))) vertex.hexes.push(hex);

            const direction = HEX_DIRECTIONS[(6 - i) % 6];
            const neighbor = { q: hex.q + direction.q, r: hex.r + direction.r, s: hex.s + direction.s };
            if (!hexSet.has(hexKey(neighbor))) continue;
            const neighborKey = hexKey(neighbor);
            const firstKey = hexKey(hex);
            const key = firstKey < neighborKey ? `${firstKey}|${neighborKey}` : `${neighborKey}|${firstKey}`;
            if (!edges.has(key)) {
                edges.set(key, {
                    hex1: hex,
                    hex2: neighbor,
                    cx: (corners[i].x + corners[(i + 1) % 6].x) / 2,
                    cy: (corners[i].y + corners[(i + 1) % 6].y) / 2,
                    va: corners[i],
                    vb: corners[(i + 1) % 6]
                });
            }
        }
    }
    return { edges, vertices };
}

module.exports = { createServerTopology };
