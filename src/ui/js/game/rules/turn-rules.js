function isInitialPhaseComplete() {
    if (isMultiplayer) {
        // У мультиплеєрі перевіряємо свої будівлі через gameState
        let mySettlements = 0, myRoads = 0;
        for (const [, bld] of gameState.settlements) {
            if (bld.playerId === myPlayerId) mySettlements++;
        }
        for (const [, roadData] of gameState.roads) {
            if (roadData.playerId === myPlayerId) myRoads++;
        }
        
        // Якщо ми в фазі початкового будівництва
        if (initialPhase.active && initialPhase.phase === 'initial-build') {
            return mySettlements >= INITIAL_SETTLEMENT_LIMIT && myRoads >= INITIAL_ROAD_LIMIT;
        }
        return true;
    } else {
        // Стара логіка для одиночної гри (без змін)
        if (!initialPhase.active || initialPhase.phase === 'complete' || initialPhase.phase === 'none') return true;
        if (initialPhase.phase === 'initial-build') {
            const myBuildings = initialPhaseBuildings.get(myPlayerId) || { settlements: 0, roads: 0 };
            return myBuildings.settlements >= INITIAL_SETTLEMENT_LIMIT && myBuildings.roads >= INITIAL_ROAD_LIMIT;
        }
        return false;
    }
}
;
function canBuildDuringInitialPhase() {
    return initialPhase.active && initialPhase.phase === 'initial-build' && initialPhase.canBuild === true;
}
;
function canBuildPieceInitial(type) {
    const myBuildings = initialPhaseBuildings.get(myPlayerId) || { settlements: 0, roads: 0 };
    switch (type) {
        case 'road': return myBuildings.roads < INITIAL_ROAD_LIMIT;
        case 'settlement': return myBuildings.settlements < INITIAL_SETTLEMENT_LIMIT;
        default: return false;
    }
}
;
function canRollDice() {
    // Під час фази кидання кубиків (початкова) - дозволяємо через overlay
    if (initialPhase.active && initialPhase.phase === 'dice-roll') {
        return true;
    }
    // Під час початкового будівництва - забороняємо
    if (initialPhase.active && initialPhase.phase === 'initial-build') {
        return false;
    }
    // Звичайна гра (regular-turn)
    if (isMultiplayer) {
        // В мультиплеєрі тільки якщо мій хід і ще не кидав
        return !isRolling && isMyTurn && !hasRolledThisTurn && 
               gameState.roadBuildingMode === 0 && !gameState.cardInProgress;
    }
    // Одиночна гра
    return !isRolling && isInitialPhaseComplete() && 
           gameState.roadBuildingMode === 0 && !gameState.cardInProgress;
}
;
function collectResources(diceTotal, forPlayerId){
    const c=[];
    if(!mapData)return c;
    const targetId = forPlayerId || (isMultiplayer ? myPlayerId : null);
    for(const[vk,b]of gameState.settlements){
        if(targetId && b.playerId !== targetId) continue;
        const v=vertexGeom.get(vk);
        if(!v)continue;
        const m=b.type==='city'?2:1;
        for(const h of v.hexes){
            const hk=hexKey(h),n=mapData.numbers.get(hk),rt=mapData.resources.get(hk);
            // Skip if robber is on this hex
            if(gameState.robber.hexKey === hk) continue;
            if(n===diceTotal&&rt&&rt!=='desert'){
                for(let i=0;i<m;i++){
                    gameState.resourceCards[rt]++;
                    c.push({type:rt,icon:RESOURCES[rt].icon,name:RESOURCES[rt].name});
                }
            }
        }
    }
    return c;
}
;
function canPerformMultiplayerActions(){
    if(!isMultiplayer) return true;
    if(robberMode || gameState.cardInProgress || gameState.roadBuildingMode > 0) return false;
    if(initialPhase.active && initialPhase.phase === 'dice-roll') return false;
    if(initialPhase.active && initialPhase.phase === 'initial-build') return false;
    return isMyTurn && canPerformActions;
}
