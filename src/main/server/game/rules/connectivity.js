function isMyServerVertex(vertexKey, playerId, room) {
    const building = room.buildings.get(vertexKey);
    return building && building.playerId === playerId;
}

function isEdgeConnectedServer(edgeKey, playerId, room) {
    if (!room.topology) return true;
    const edgeMap = new Map(room.topology.edges);
    const edge = edgeMap.get(edgeKey);
    if (!edge) return false;

    const va = edge.va;
    const vb = edge.vb;
    const vertexMap = new Map(room.topology.vertices);
    let vkA = null, vkB = null;
    for (const [vk, vData] of vertexMap) {
        if (Math.abs(vData.pos.x - va.x) < 0.001 && Math.abs(vData.pos.y - va.y) < 0.001) vkA = vk;
        if (Math.abs(vData.pos.x - vb.x) < 0.001 && Math.abs(vData.pos.y - vb.y) < 0.001) vkB = vk;
    }

    if (vkA && room.buildings.has(vkA) && room.buildings.get(vkA).playerId !== playerId) return false;
    if (vkB && room.buildings.has(vkB) && room.buildings.get(vkB).playerId !== playerId) return false;

    for (const [edgeKey2, building] of room.buildings) {
        if (building.type !== 'road' || building.playerId === playerId) continue;
        const edge2 = edgeMap.get(edgeKey2);
        if (!edge2) continue;

        const round3 = value => Math.round(value * 1000);
        if ((round3(edge2.va.x) === round3(va.x) && round3(edge2.va.y) === round3(va.y)) ||
            (round3(edge2.va.x) === round3(vb.x) && round3(edge2.va.y) === round3(vb.y)) ||
            (round3(edge2.vb.x) === round3(va.x) && round3(edge2.vb.y) === round3(va.y)) ||
            (round3(edge2.vb.x) === round3(vb.x) && round3(edge2.vb.y) === round3(vb.y))) {
            return false;
        }
    }

    if (vkA && isMyServerVertex(vkA, playerId, room)) return true;
    if (vkB && isMyServerVertex(vkB, playerId, room)) return true;

    for (const [edgeKey2, building] of room.buildings) {
        if (building.type !== 'road' || building.playerId !== playerId) continue;
        const edge2 = edgeMap.get(edgeKey2);
        if (!edge2) continue;

        const round3 = value => Math.round(value * 1000);
        if ((round3(edge2.va.x) === round3(va.x) && round3(edge2.va.y) === round3(va.y)) ||
            (round3(edge2.va.x) === round3(vb.x) && round3(edge2.va.y) === round3(vb.y)) ||
            (round3(edge2.vb.x) === round3(va.x) && round3(edge2.vb.y) === round3(va.y)) ||
            (round3(edge2.vb.x) === round3(vb.x) && round3(edge2.vb.y) === round3(vb.y))) {
            return true;
        }
    }
    return false;
}

function isVertexConnectedServer(vertexKey, playerId, room) {
    if (!room.topology) return false;
    const vertex = room.topology.vertices.get(vertexKey);
    if (!vertex || !vertex.pos) return false;
    const round3 = value => Math.round(value * 1000);
    for (const [edgeKey, edge] of room.topology.edges) {
        if (!edge || !edge.va || !edge.vb) continue;
        const touchesVertex = [edge.va, edge.vb].some(point =>
            round3(point.x) === round3(vertex.pos.x) && round3(point.y) === round3(vertex.pos.y)
        );
        if (!touchesVertex) continue;
        const road = room.buildings.get(edgeKey);
        if (road && road.type === 'road' && road.playerId === playerId) return true;
    }
    return false;
}

module.exports = { isMyServerVertex, isEdgeConnectedServer, isVertexConnectedServer };
