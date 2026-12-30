function isEdgeValidForRoad(ek){
    const e=edgeGeom.edges.get(ek);
    if(!e)return false;const ls=new Set();
    if(mapData)[mapData.center,...mapData.ring1,...mapData.ring2].forEach(h=>ls.add(hexKey(h)));
    return ls.has(hexKey(e.hex1))||ls.has(hexKey(e.hex2));
}
;
function isEdgeBorderingOpponentSettlement(ek){
    const e=edgeGeom.edges.get(ek);
    if(!e)return false;
    const p2v=new Map();
    for(const[vk,vert]of vertexGeom){
        const pk=Math.round(vert.pos.x*1000)+','+Math.round(vert.pos.y*1000);p2v.set(pk,vk);
    }
    const va=Math.round(e.va.x*1000)+','+Math.round(e.va.y*1000),vb=Math.round(e.vb.x*1000)+','+Math.round(e.vb.y*1000),a=p2v.get(va),b=p2v.get(vb);
    // If either endpoint of this edge has an OPPONENT settlement, the road cannot be placed here
    if (a && gameState.settlements.has(a) && gameState.settlements.get(a).playerId !== myPlayerId) return true;
    if (b && gameState.settlements.has(b) && gameState.settlements.get(b).playerId !== myPlayerId) return true;
    return false;
}
;
function isEdgeConnected(ek){
    const e=edgeGeom.edges.get(ek);
    if(!e)return false;const p2v=new Map();
    for(const[vk,vert]of vertexGeom){
        const pk=Math.round(vert.pos.x*1000)+','+Math.round(vert.pos.y*1000);p2v.set(pk,vk);
    }
    const va=Math.round(e.va.x*1000)+','+Math.round(e.va.y*1000),vb=Math.round(e.vb.x*1000)+','+Math.round(e.vb.y*1000),a=p2v.get(va),b=p2v.get(vb);
    
    // Cannot place a road on an edge that borders an OPPONENT settlement
    if (isEdgeBorderingOpponentSettlement(ek)) return false;
    
    // NEW: Cannot place a road on an edge that is adjacent to an OPPONENT's road
    for (const [ek2, roadData] of gameState.roads) {
        if (roadData.playerId === myPlayerId) continue;
        const e2 = edgeGeom.edges.get(ek2);
        if (!e2) continue;
        const e2va = Math.round(e2.va.x*1000)+','+Math.round(e2.va.y*1000);
        const e2vb = Math.round(e2.vb.x*1000)+','+Math.round(e2.vb.y*1000);
        if (va === e2va || va === e2vb || vb === e2va || vb === e2vb) {
            return false;
        }
    }
    
    // NEW: Cannot place a road between two of MY OWN settlements that are 1 edge apart
    // (this would block the "1 edge without road" settlement rule)
    if (a && b && gameState.settlements.has(a) && gameState.settlements.has(b) &&
        gameState.settlements.get(a).playerId === myPlayerId &&
        gameState.settlements.get(b).playerId === myPlayerId) {
        return false;
    }
    
    // During initial phase, only check connection to MY settlements
    if (initialPhase.active && initialPhase.phase === 'initial-build') {
        if ((a && gameState.settlements.has(a) && gameState.settlements.get(a).playerId === myPlayerId) || 
            (b && gameState.settlements.has(b) && gameState.settlements.get(b).playerId === myPlayerId)) return true;
        // Check connection to MY roads only
        for (const [ek2, roadData] of gameState.roads) {
            if (ek2 === ek) continue;
            const e2 = edgeGeom.edges.get(ek2);
            if (!e2) continue;
            const e2va = Math.round(e2.va.x*1000)+','+Math.round(e2.va.y*1000);
            const e2vb = Math.round(e2.vb.x*1000)+','+Math.round(e2.vb.y*1000);
            if (va === e2va || va === e2vb || vb === e2va || vb === e2vb) {
                // Only count if it's my road
                if (roadData.playerId === myPlayerId) return true;
            }
        }
        return false;
    }
    
    // Regular gameplay: check MY settlements and MY roads ONLY!
    if((a&&gameState.settlements.has(a)&&gameState.settlements.get(a).playerId===myPlayerId)||(b&&gameState.settlements.has(b)&&gameState.settlements.get(b).playerId===myPlayerId))return true;
    for(const [ek2,roadData]of gameState.roads){
        if(ek2===ek)continue;
        if(roadData.playerId!==myPlayerId)continue;
        const e2=edgeGeom.edges.get(ek2);
        if(!e2)continue;
        const e2va=Math.round(e2.va.x*1000)+','+Math.round(e2.va.y*1000),e2vb=Math.round(e2.vb.x*1000)+','+Math.round(e2.vb.y*1000);
        if(va===e2va||va===e2vb||vb===e2va||vb===e2vb)return true;
    }
    return false;
}
;
function buildFullVertexGraph() {
    // Build a graph of ALL possible connections between adjacent vertices on land hexes
    // (not just placed roads) — used for distance checking during initial phase
    const graph = new Map(), p2v = new Map();
    for (const [vk, vert] of vertexGeom) { 
        const pk = Math.round(vert.pos.x*1000)+','+Math.round(vert.pos.y*1000); 
        p2v.set(pk, vk); 
    }
    const landHexes = new Set();
    if (mapData) [mapData.center,...mapData.ring1,...mapData.ring2].forEach(h => landHexes.add(hexKey(h)));
    for (const [ek, edge] of edgeGeom.edges) {
        // Only consider edges on land hexes
        if (!landHexes.has(hexKey(edge.hex1)) && !landHexes.has(hexKey(edge.hex2))) continue;
        const va = Math.round(edge.va.x*1000)+','+Math.round(edge.va.y*1000);
        const vb = Math.round(edge.vb.x*1000)+','+Math.round(edge.vb.y*1000);
        const a = p2v.get(va), b = p2v.get(vb); if (!a||!b) continue;
        if (!graph.has(a)) graph.set(a, new Set());
        if (!graph.has(b)) graph.set(b, new Set());
        graph.get(a).add(b); graph.get(b).add(a);
    }
    return graph;
}
;
function roadPathLength(f, t, graph) {
    if (f===t) return 0; 
    const visited = new Set([f]), q = [{ vk:f, dist:0 }];
    while (q.length > 0) { 
        const { vk, dist } = q.shift(); 
        const n = graph.get(vk); 
        if (!n) continue; 
        for (const x of n) { 
            if (x===t) return dist+1; 
            if (!visited.has(x)) { 
                visited.add(x); 
                q.push({ vk:x, dist:dist+1 }); 
            } 
        }
    }
    return -1;
}
;
function isVertexOnLand(vk) {
    const vert = vertexGeom.get(vk); 
    if (!vert) return false;
    const ls = new Set(); 
    if (mapData) [mapData.center,...mapData.ring1,...mapData.ring2].forEach(h => ls.add(hexKey(h)));
    return vert.hexes.some(h => ls.has(hexKey(h)));
}
