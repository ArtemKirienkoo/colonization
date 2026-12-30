canvas.addEventListener('click', (e) => {
    if (isPaused) return;
    
    // Handle robber placement
    if (robberMode) {
        const r = canvas.getBoundingClientRect(), sx = canvas.width/r.width, sy = canvas.height/r.height;
        const mx = (e.clientX - r.left) * sx, my = (e.clientY - r.top) * sy;
        const ox = mapOffset.ox, oy = mapOffset.oy;
        
        // Find clicked hex
        for (const h of allHexes) {
            const p = hexToPixel(h, mapHexSize);
            const cx = p.x + ox, cy = p.y + oy;
            const dist = Math.sqrt((mx - cx) ** 2 + (my - cy) ** 2);
            
            if (dist < mapHexSize * 0.8) {
                const k = hexKey(h);
                const ls = new Set();
                [mapData.center, ...mapData.ring1, ...mapData.ring2].forEach(hex => ls.add(hexKey(hex)));
                
                if (ls.has(k)) {
                    placeRobber(k);
                    return;
                }
            }
        }
        return;
    }
    
    try { console.log('[DEBUG canvas click] buildMode=', buildMode, 'initialPhase=', initialPhase, 'initialPhase.canBuild=', initialPhase.canBuild, 'isMyTurn=', isMyTurn, 'canPerformActions=', canPerformActions, 'myPlayerId=', myPlayerId); }
    catch(e){

    }
    const m = buildMode!=='none'?buildMode:(gameState.roadBuildingMode>0?'road':'none'); 
    if(m==='none') return;
    
    // During initial phase - use per-player limits and free building
    if (initialPhase.active && initialPhase.phase === 'initial-build') {
        if (!canBuildDuringInitialPhase()) {
            showMessage('Зараз не ваш хід!');
            return;
        }
        
        if(m==='road' && hoverEdge) {
            if(gameState.roads.has(hoverEdge) || !isEdgeValidForRoad(hoverEdge)) return;
            if(!isEdgeConnected(hoverEdge)) return;
            if(!canBuildPieceInitial('road')) {
                showMessage('Ліміт доріг!');
                return;
            }
            audioManager.playRoadSound();
            gameState.roads.set(hoverEdge, { 
                color: myPlayerColor,
                playerId: myPlayerId 
            });
            
            // Track per-player buildings
            const myRoads = initialPhaseBuildings.get(myPlayerId) || { settlements: 0, roads: 0 };
            myRoads.roads++;
            initialPhaseBuildings.set(myPlayerId, myRoads);
            
            renderMap(mapData, canvas, mapHexSize);
            updateBuildStats();
            
            if (multiplayerClient && isMultiplayer) {
                multiplayerClient.syncBuild('road', { edgeKey: hoverEdge, color: myPlayerColor });
            }
            
            hoverEdge = null;
            checkInitialPhaseComplete();
        }
        else if(m==='settlement' && hoverVertex) {
            if (!canPlaceSettlement(hoverVertex)) return;
            if (!canBuildPieceInitial('settlement')) {
                showMessage('Ліміт поселень!');
                return;
            }
            audioManager.playSettleSound();
            gameState.settlements.set(hoverVertex, {
                type: 'settlement',
                vk: hoverVertex,
                color: myPlayerColor,
                playerId: myPlayerId
            });
            
            // Track per-player buildings
            const mySettlements = initialPhaseBuildings.get(myPlayerId) || { settlements: 0, roads: 0 };
            mySettlements.settlements++;
            initialPhaseBuildings.set(myPlayerId, mySettlements);
            
            renderMap(mapData, canvas, mapHexSize);
            updateBuildStats();
            
            if (multiplayerClient && isMultiplayer) {
                multiplayerClient.syncBuild('settlement', { vertexKey: hoverVertex, color: myPlayerColor });
            }
            
            hoverVertex = null;
            checkInitialPhaseComplete();
        }
        return;
    }
    
    // Normal building (after initial phase) - check if it's my turn
    if (isMultiplayer && !isMyTurn) {
        showMessage('Зараз не ваш хід!');
        return;
    }
    if (isMultiplayer && !canPerformActions) {
        showMessage('Спочатку киньте кубики!');
        return;
    }
    
    // Normal building (after initial phase)
    if(m==='road' && !gameState.roadBuildingMode && isInitialPhaseComplete() && !hasResourcesForBuilding('road')) {
        showMessage('Недостатньо ресурсів!');
        return;
    }
    
    if(m==='road' && hoverEdge) {
        if(gameState.roads.has(hoverEdge) || !isEdgeValidForRoad(hoverEdge)) return;
        if(!isEdgeConnected(hoverEdge)) return;
        if(!canBuildPiece('road')) {
            showMessage('Ліміт доріг!');
            return;
        }
        audioManager.playRoadSound();
        if(gameState.roadBuildingMode > 0) {
            const builtEdgeKey = hoverEdge;
            gameState.roads.set(builtEdgeKey, { 
                color: myPlayerColor,
                playerId: myPlayerId 
            });
            gameState.roadBuildingMode--;
            if(gameState.roadBuildingMode === 0) {
                gameState.cardInProgress = false;
                setBuildMode('none');
                showMessage('✅ Карта "Дороги" використана!');
            }
            renderMap(mapData, canvas, mapHexSize);
            updateBuildStats();
            checkLongestRoad();
            if (multiplayerClient && isMultiplayer) {
                multiplayerClient.syncBuild('road', { edgeKey: builtEdgeKey, color: myPlayerColor });
            }
        } else {
            if(isInitialPhaseComplete()) deductResources('road');
            gameState.roads.set(hoverEdge, { 
                color: myPlayerColor,
                playerId: myPlayerId 
            });
            renderMap(mapData, canvas, mapHexSize);
            updateBuildStats();
            checkLongestRoad();
            if (multiplayerClient && isMultiplayer) {
                multiplayerClient.syncBuild('road', { edgeKey: hoverEdge, color: myPlayerColor });
            }
        }
        hoverEdge = null;
    }
    else if(m==='settlement' && hoverVertex) {
        if (!canPlaceSettlement(hoverVertex)) return;
        if (!canBuildPiece('settlement')) {
            showMessage('Ліміт поселень!');
            return;
        }
        if (isInitialPhaseComplete()) {
            if (!hasResourcesForBuilding('settlement')) {
                showMessage('Недостатньо ресурсів!');
                return;
            }
            deductResources('settlement');
        }
        audioManager.playSettleSound();
        gameState.settlements.set(hoverVertex, {
            type: 'settlement',
            vk: hoverVertex,
            color: myPlayerColor,
            playerId: myPlayerId
        });
        renderMap(mapData, canvas, mapHexSize);
        updateBuildStats();
        if (multiplayerClient && isMultiplayer) {
            multiplayerClient.syncBuild('settlement', { vertexKey: hoverVertex, color: myPlayerColor });
        }
        hoverVertex = null;
    }
    else if(m==='city' && hoverVertex) {
        const ex = gameState.settlements.get(hoverVertex);
        if (!ex || ex.type !== 'settlement') return;
        if (isMultiplayer && ex.playerId !== myPlayerId) {
            showMessage('Не можна покращити чуже поселення!');
            return;
        }
        if (!canBuildPiece('city')) {
            showMessage('Ліміт міст!');
            return;
        }
        if (!isInitialPhaseComplete()) {
            showMessage('Спочатку: 1 село + 2 дороги');
            return;
        }
        if (!hasResourcesForBuilding('city')) {
            showMessage('Недостатньо ресурсів!');
            return;
        }
        audioManager.playCitySound();
        deductResources('city');
        gameState.settlements.set(hoverVertex, { 
            type: 'city', 
            vk: hoverVertex,
            color: myPlayerColor,
            playerId: myPlayerId
        });
        renderMap(mapData, canvas, mapHexSize);
        updateBuildStats();
        if (multiplayerClient && isMultiplayer) {
            multiplayerClient.syncBuild('city', { vertexKey: hoverVertex, color: myPlayerColor });
        }
        hoverVertex = null;
    }
});
