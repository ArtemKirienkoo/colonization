function canPlaceSettlementServer(vertexKey, playerId, room) {
    if (!room.topology) return true;
    const vertexMap = new Map(room.topology.vertices);
    const vertexData = vertexMap.get(vertexKey);
    if (!vertexData) return false;

    const neighborKeys = [];
    const edgeMap = new Map(room.topology.edges);
    for (const edge of edgeMap.values()) {
        if (!edge.va || !edge.vb) continue;
        const round3 = value => Math.round(value * 1000);
        if ((round3(edge.va.x) === round3(vertexData.pos.x) && round3(edge.va.y) === round3(vertexData.pos.y)) ||
            (round3(edge.vb.x) === round3(vertexData.pos.x) && round3(edge.vb.y) === round3(vertexData.pos.y))) {
            const target = (round3(edge.va.x) === round3(vertexData.pos.x) && round3(edge.va.y) === round3(vertexData.pos.y))
                ? edge.vb
                : edge.va;
            for (const [neighborKey, neighbor] of vertexMap) {
                if (round3(neighbor.pos.x) === round3(target.x) && round3(neighbor.pos.y) === round3(target.y)) {
                    neighborKeys.push(neighborKey);
                }
            }
        }
    }

    for (const [buildingKey, building] of room.buildings) {
        if (building.type === 'settlement' || building.type === 'city') {
            if (buildingKey === vertexKey || neighborKeys.includes(buildingKey)) return false;
        }
    }
    return !room.buildings.has(vertexKey);
}

module.exports = { canPlaceSettlementServer };
