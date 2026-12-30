function checkLargestArmy() {
    // In multiplayer, the server is authoritative for medal ownership.
    // The server broadcasts medals-synced which updates largestArmyHolder/Level.
    // This client-side function is only used for single-player mode.
    if (isMultiplayer) return;
    
    const myKnights = countKnights();
    const threshold = getLargestArmyThreshold();
    
    if (myKnights >= threshold) {
        if (largestArmyHolder !== myPlayerId) {
            // Escalation: when a new player takes the medal, the threshold increases
            // so the next steal requires +1 more knight
            if (largestArmyHolder !== null) {
                largestArmyLevel++;
            }
            largestArmyHolder = myPlayerId;
            showMessage('⚔️ Ви отримали найбільше військо! +2 ПО');
            updateBuildStats();
        }
    } else {
        if (largestArmyHolder === myPlayerId) {
            largestArmyHolder = null;
            showMessage('⚔️ Найбільше військо втрачено');
            updateBuildStats();
        }
    }
}
;
function getLongestRoadThreshold() {
    // Escalation: after the medal is stolen N times, everyone needs 5 + N roads to hold it.
    return LONGEST_ROAD_THRESHOLD + longestRoadLevel;
}
;
function hasLongestRoad() { 
    if (longestRoadHolder !== myPlayerId) return false;
    return computeLongestRoadLength() >= getLongestRoadThreshold(); 
}
;
function checkLongestRoad() {
    // In multiplayer, the server is authoritative for medal ownership.
    // The server broadcasts medals-synced which updates longestRoadHolder/Level.
    // This client-side function is only used for single-player mode.
    if (isMultiplayer) return;
    
    const myRoadLength = computeLongestRoadLength();
    const threshold = getLongestRoadThreshold();
    
    if (myRoadLength >= threshold) {
        if (longestRoadHolder !== myPlayerId) {
            // Escalation: when a new player takes the medal, the threshold increases
            // so the next steal requires +1 more road
            if (longestRoadHolder !== null) {
                longestRoadLevel++;
            }
            longestRoadHolder = myPlayerId;
            showMessage('🛤️ Ви отримали найдовшу дорогу! +2 ПО');
            updateBuildStats();
        }
    } else {
        if (longestRoadHolder === myPlayerId) {
            longestRoadHolder = null;
            showMessage('🛤️ Найдовша дорога втрачена');
            updateBuildStats();
        }
    }
}
;
function computeLongestRoadLength() {
    if (!gameState.roads || gameState.roads.size === 0 || !edgeGeom || !edgeGeom.edges) return 0;
    const getCoordKey = (pos) => `${Math.round(pos.x * 1000)},${Math.round(pos.y * 1000)}`;
    
    // ALL settlements (own and opponent) act as SEPARATORS that BREAK the road.
    // The longest road is the longest CONTIGUOUS SEGMENT between settlements.
    // A segment can start at a settlement (or a dead end) and end at a settlement
    // (or a dead end), but it can NEVER pass THROUGH a settlement.
    const separatorKeys = new Set(); // All settlement positions (own + opponent)
    for (const [vk, bld] of gameState.settlements) {
        const vert = vertexGeom.get(vk);
        if (!vert || !vert.pos) continue;
        separatorKeys.add(getCoordKey(vert.pos));
    }
    
    // Build graph of MY roads only: nodeKey -> [{ nextKey, edgeKey }]
    const roadGraph = new Map();
    for (const [ek, roadData] of gameState.roads) {
        if (!roadData || roadData.playerId !== myPlayerId) continue;
        const edge = edgeGeom.edges.get(ek);
        if (!edge) continue;
        const keyA = getCoordKey(edge.va);
        const keyB = getCoordKey(edge.vb);
        if (!roadGraph.has(keyA)) roadGraph.set(keyA, []);
        if (!roadGraph.has(keyB)) roadGraph.set(keyB, []);
        roadGraph.get(keyA).push({ nextKey: keyB, edgeKey: ek });
        roadGraph.get(keyB).push({ nextKey: keyA, edgeKey: ek });
    }
    if (roadGraph.size === 0) return 0;
    
    // DFS: find the longest simple path that does NOT pass through settlements.
    // When we reach a settlement node, the road INTO it is counted as the segment
    // end (+1), but we cannot continue past it.
    let best = 0;
    const visitedNodes = new Set();
    
    function dfs(nodeKey, length) {
        if (length > best) best = length;
        const neighbors = roadGraph.get(nodeKey) || [];
        for (const nb of neighbors) {
            if (visitedNodes.has(nb.nextKey)) continue;
            if (separatorKeys.has(nb.nextKey)) {
                // Reached a settlement - this is the END of the segment.
                // Count the road that leads into it, and do NOT go through it.
                if (length + 1 > best) best = length + 1;
                continue;
            }
            visitedNodes.add(nb.nextKey);
            dfs(nb.nextKey, length + 1);
            visitedNodes.delete(nb.nextKey);
        }
    }
    
    // Start DFS from EVERY node in the graph. Starting from each node (including
    // settlement nodes) ensures every possible segment is measured correctly.
    for (const [nodeKey] of roadGraph) {
        visitedNodes.add(nodeKey);
        dfs(nodeKey, 0);
        visitedNodes.delete(nodeKey);
    }
    
    return best;
}
