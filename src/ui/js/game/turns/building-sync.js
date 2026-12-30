function handleBuildingSynced(data) {
    console.log('handleBuildingSynced called with:', data);
    
    // Server is the source of truth - update ALL buildings from server state
    // The server already validates building placement, so we trust its state
    if (data.buildings && Array.isArray(data.buildings)) {
        // Clear existing buildings and rebuild from server state
        gameState.roads.clear();
        gameState.settlements.clear();
        
        // Також оновлюємо initialPhaseBuildings з даних сервера
        if (initialPhase.active && initialPhase.phase === 'initial-build') {
            initialPhaseBuildings = new Map();
            for (const p of initialPhase.buildOrder) {
                initialPhaseBuildings.set(p.playerId, { settlements: 0, roads: 0 });
            }
        }
        
        data.buildings.forEach(bld => {
            if (bld.type === 'road' && (bld.edgeKey || bld.key)) {
                const edgeKey = bld.edgeKey || bld.key;
                gameState.roads.set(edgeKey, {
                    color: bld.color,
                    playerId: bld.playerId
                });
                // Оновлюємо initialPhaseBuildings
                if (initialPhase.active && initialPhase.phase === 'initial-build') {
                    if (!initialPhaseBuildings.has(bld.playerId)) {
                        initialPhaseBuildings.set(bld.playerId, { settlements: 0, roads: 0 });
                    }
                    const progress = initialPhaseBuildings.get(bld.playerId);
                    progress.roads++;
                }
            } else if (bld.type === 'settlement' && (bld.vertexKey || bld.key)) {
                const vertexKey = bld.vertexKey || bld.key;
                gameState.settlements.set(vertexKey, {
                    type: 'settlement',
                    vk: vertexKey,
                    color: bld.color,
                    playerId: bld.playerId
                });
                // Оновлюємо initialPhaseBuildings
                if (initialPhase.active && initialPhase.phase === 'initial-build') {
                    if (!initialPhaseBuildings.has(bld.playerId)) {
                        initialPhaseBuildings.set(bld.playerId, { settlements: 0, roads: 0 });
                    }
                    const progress = initialPhaseBuildings.get(bld.playerId);
                    progress.settlements++;
                }
            } else if (bld.type === 'city' && (bld.vertexKey || bld.key)) {
                const vertexKey = bld.vertexKey || bld.key;
                gameState.settlements.set(vertexKey, {
                    type: 'city',
                    vk: vertexKey,
                    color: bld.color,
                    playerId: bld.playerId
                });
            }
        });
        
        console.log('Updated buildings from server. Roads:', gameState.roads.size, 'Settlements:', gameState.settlements.size);
    } else if (data.data) {
        // Fallback: process individual building update (for backward compatibility)
        const bldData = data.data;
        
        if (data.type === 'road' && bldData.edgeKey) {
            gameState.roads.set(bldData.edgeKey, {
                color: bldData.color,
                playerId: bldData.playerId
            });
            if (initialPhase.active && initialPhase.phase === 'initial-build') {
                if (!initialPhaseBuildings.has(bldData.playerId)) {
                    initialPhaseBuildings.set(bldData.playerId, { settlements: 0, roads: 0 });
                }
                const progress = initialPhaseBuildings.get(bldData.playerId);
                progress.roads++;
            }
        } else if (data.type === 'settlement' && bldData.vertexKey) {
            gameState.settlements.set(bldData.vertexKey, {
                type: 'settlement',
                vk: bldData.vertexKey,
                color: bldData.color,
                playerId: bldData.playerId
            });
            if (initialPhase.active && initialPhase.phase === 'initial-build') {
                if (!initialPhaseBuildings.has(bldData.playerId)) {
                    initialPhaseBuildings.set(bldData.playerId, { settlements: 0, roads: 0 });
                }
                const progress = initialPhaseBuildings.get(bldData.playerId);
                progress.settlements++;
            }
        } else if (data.type === 'city' && bldData.vertexKey) {
            gameState.settlements.set(bldData.vertexKey, {
                type: 'city',
                vk: bldData.vertexKey,
                color: bldData.color,
                playerId: bldData.playerId
            });
        }
    }
    
    // After updating buildings, check if current player needs the "Продовжити" button
    if (initialPhase.active && initialPhase.phase === 'initial-build' && initialPhase.canBuild) {
        checkInitialPhaseComplete();
    }
    
    renderMap(mapData, canvas, mapHexSize);
    updateBuildStats();
    checkLongestRoad();
}
