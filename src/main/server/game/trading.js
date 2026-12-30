function getBestTradeRatioServer(room, playerId, resource) {
    let hasAnyPort = false;
    let hasResourcePort = false;
    const ocean = room.gameState && room.gameState.ocean;
    if (!ocean || !room.topology || !room.topology.vertices) return 4;

    for (const [hexKey, port] of Object.entries(ocean)) {
        if (!port || (port.type !== 'port3' && port.type !== 'port2')) continue;
        const [q, r, s] = hexKey.split(',').map(Number);
        if (![q, r, s].every(Number.isFinite) || !Array.isArray(port.portCorners)) continue;
        const centerX = Math.sqrt(3) * q + Math.sqrt(3) / 2 * r;
        const centerY = 1.5 * r;

        for (const cornerIndex of port.portCorners) {
            if (!Number.isInteger(cornerIndex) || cornerIndex < 0 || cornerIndex > 5) continue;
            const angle = Math.PI / 180 * (60 * cornerIndex - 30);
            const vertexKey = Math.round((centerX + Math.cos(angle)) * 1000) + ',' +
                Math.round((centerY + Math.sin(angle)) * 1000);
            const building = room.buildings.get(vertexKey);
            if (!building || building.playerId !== playerId ||
                (building.type !== 'settlement' && building.type !== 'city')) continue;

            if (port.type === 'port3') hasAnyPort = true;
            if (port.type === 'port2' && port.resource === resource) hasResourcePort = true;
        }
    }

    if (hasResourcePort) return 2;
    return hasAnyPort ? 3 : 4;
}

module.exports = { getBestTradeRatioServer };
