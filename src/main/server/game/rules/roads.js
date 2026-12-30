function computeLongestRoadServer(room, playerId) {
    if (!room.buildings || !room.topology || !room.topology.edges || !room.topology.vertices) return 0;
    const edgeMap = new Map(room.topology.edges);
    const vertexMap = new Map(room.topology.vertices);
    const getCoordKey = pos => `${Math.round(pos.x * 1000)},${Math.round(pos.y * 1000)}`;

    const separatorKeys = new Set();
    for (const [vertexKey, building] of room.buildings) {
        if (building.type !== 'settlement' && building.type !== 'city') continue;
        const vertexData = vertexMap.get(vertexKey);
        if (vertexData && vertexData.pos) separatorKeys.add(getCoordKey(vertexData.pos));
    }

    const roadGraph = new Map();
    for (const [edgeKey, building] of room.buildings) {
        if (building.type !== 'road' || building.playerId !== playerId) continue;
        const edge = edgeMap.get(edgeKey);
        if (!edge || !edge.va || !edge.vb) continue;
        const keyA = getCoordKey(edge.va), keyB = getCoordKey(edge.vb);
        if (!roadGraph.has(keyA)) roadGraph.set(keyA, []);
        if (!roadGraph.has(keyB)) roadGraph.set(keyB, []);
        roadGraph.get(keyA).push({ nextKey: keyB });
        roadGraph.get(keyB).push({ nextKey: keyA });
    }
    if (roadGraph.size === 0) return 0;

    let best = 0;
    const visited = new Set();
    function dfs(nodeKey, length) {
        if (length > best) best = length;
        for (const neighbor of roadGraph.get(nodeKey) || []) {
            if (visited.has(neighbor.nextKey)) continue;
            if (separatorKeys.has(neighbor.nextKey)) {
                if (length + 1 > best) best = length + 1;
                continue;
            }
            visited.add(neighbor.nextKey);
            dfs(neighbor.nextKey, length + 1);
            visited.delete(neighbor.nextKey);
        }
    }
    for (const [nodeKey] of roadGraph) {
        visited.add(nodeKey);
        dfs(nodeKey, 0);
        visited.delete(nodeKey);
    }
    return best;
}

module.exports = { computeLongestRoadServer };
