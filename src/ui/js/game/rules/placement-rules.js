function countBuildings() { 
    let s = 0, c = 0, r = 0; 
    for (const [, bld] of gameState.settlements) { 
        if (bld.playerId === myPlayerId) {
            if (bld.type === 'city') c++; 
            else s++; 
        }
    }
    for (const [, roadData] of gameState.roads) {
        if (roadData.playerId === myPlayerId) {
            r++;
        }
    }
    return { settlements: s, cities: c, roads: r }; 
}
;
function canBuildPiece(t) { 
    const c = countBuildings(); 
    switch(t) { 
        case 'road': return c.roads < MAX_ROADS; 
        case 'settlement': return c.settlements < MAX_SETTLEMENTS; 
        case 'city': return c.cities < MAX_CITIES; 
        default: return false; 
    } 
}
;
function canPlaceSettlement(vk) {
    if (gameState.settlements.has(vk)) return false; if (!isVertexOnLand(vk)) return false;
    
    // Build the full vertex graph for distance checking (based on hex topology, not roads)
    // This ensures the "2 edges apart" rule works correctly even when no roads are built
    const fullGraph = buildFullVertexGraph();
    
    // During initial phase, only check distance from MY settlements
    if (initialPhase.active && initialPhase.phase === 'initial-build') {
        const mySettlements = new Set();
        for (const [svk, bld] of gameState.settlements) {
            if (bld.playerId === myPlayerId) {
                mySettlements.add(svk);
            }
        }
        
        // If I have no settlements yet, I can build anywhere (first settlement)
        // BUT still can't build on opponent's road
        if (mySettlements.size === 0) {
            if(isVertexOnOpponentRoad(vk)) return false;
            return true;
        }
        
        // Check distance from my existing settlements using full vertex graph
        for (const existingVk of mySettlements) {
            const len = roadPathLength(existingVk, vk, fullGraph);
            if (len >= 0 && len < 2) return false;
        }
        if(isVertexOnOpponentRoad(vk)) return false;
        return true;
    }
    
    // Regular gameplay: check distance from MY OWN settlements only (uses full hex topology, not roads)
    // Rule: settlements of DIFFERENT players CAN be adjacent (1 edge apart) — do NOT change
    // Rule: settlements of the SAME player must be at least 2 edges apart
    let hasMySettlement = false;
    for (const [evk, bld] of gameState.settlements) { 
        if (bld.playerId !== myPlayerId) continue; // Skip other players' settlements (they CAN be 1 edge apart)
        hasMySettlement = true;
        const len = roadPathLength(evk, vk, fullGraph); 
        if (len >= 0 && len < 2) return false; // Own settlement too close (0 or 1 edge) — block
    }
    if (!hasMySettlement) return true;
    if(isVertexOnOpponentRoad(vk)) return false;
    
    // Also check that the vertex is connected to MY road network (can't build isolated settlements)
    const p2v = new Map();
    for (const [vk2, vert] of vertexGeom) { 
        const pk = Math.round(vert.pos.x*1000)+','+Math.round(vert.pos.y*1000); 
        p2v.set(pk, vk2); 
    }
    const vert = vertexGeom.get(vk);
    if (!vert) return false;
    const vkPos = Math.round(vert.pos.x*1000)+','+Math.round(vert.pos.y*1000);
    // Check if any of MY roads connect to this vertex
    for (const [ek, roadData] of gameState.roads) {
        if (roadData.playerId !== myPlayerId) continue;
        const edge = edgeGeom.edges.get(ek);
        if (!edge) continue;
        const eva = Math.round(edge.va.x*1000)+','+Math.round(edge.va.y*1000);
        const evb = Math.round(edge.vb.x*1000)+','+Math.round(edge.vb.y*1000);
        if (vkPos === eva || vkPos === evb) return true;
    }
    return false;
}
;
function hasResourcesForBuilding(t) { 
    const c = gameState.resourceCards; 
    switch(t) { 
        case 'road': return c.wood>=1&&c.brick>=1; 
        case 'settlement': return c.wood>=1&&c.brick>=1&&c.geese>=1&&c.water>=1; 
        case 'city': return c.stone>=3&&c.water>=2;
        default: return false; 
    } }
;
function deductResources(t) { 
    const c = gameState.resourceCards; 
    switch(t) { 
        case 'road': c.wood--;
            c.brick--;
        break; 
        case 'settlement': c.wood--;
            c.brick--;
            c.geese--;
            c.water--;
        break; 
        case 'city': c.stone-=3;
            c.water-=2;
        break; 
    } 
    updateResourceCardsDisplay();
    updateDevHandDisplay(); 
    syncResourcesToServer(); 
}
;
function syncResourcesToServer() {
    // ЗАБЛОКОВАНО: клієнт не надсилає свої ресурси на сервер.
    // Сервер сам веде авторитетний рахунок ресурсів і розсилає resources-synced.
    // Клієнт отримує оновлені ресурси з сервера, а не диктує їх.
    console.warn('[syncResourcesToServer] Blocked — server is authoritative for resources');
}
;
function isVertexOnOpponentRoad(vk){
    const vert=vertexGeom.get(vk);if(!vert)return false;
    const vkPos=Math.round(vert.pos.x*1000)+','+Math.round(vert.pos.y*1000);
    for(const[ek,roadData] of gameState.roads){
        if(roadData.playerId===myPlayerId) continue;
        const edge=edgeGeom.edges.get(ek);if(!edge) continue;
        const eva=Math.round(edge.va.x*1000)+','+Math.round(edge.va.y*1000);
        const evb=Math.round(edge.vb.x*1000)+','+Math.round(edge.vb.y*1000);
        if(vkPos===eva||vkPos===evb) return true;
    }
    return false;
}
