function registerBuildingsSyncHandlers(client) {
    client.onMedalsSynced((data) => {
        console.log('Medals synced:', data);
        if (data && data.largestArmy) {
            largestArmyHolder = data.largestArmy.holderId;
            largestArmyLevel = data.largestArmy.level || 0;
        }
        if (data && data.longestRoad) {
            longestRoadHolder = data.longestRoad.holderId;
            longestRoadLevel = data.longestRoad.level || 0;
        }
        if (data && data.knightCards) {
            gameState.knightCards = new Map(Object.entries(data.knightCards));
        }
        if (data && data.roadLengths) {
            gameState.roadLengths = data.roadLengths;
        }
        if (data && typeof data.armyThreshold === 'number') {
            serverArmyThreshold = data.armyThreshold;
        }
        if (data && typeof data.roadThreshold === 'number') {
            serverRoadThreshold = data.roadThreshold;
        }
        updateBuildStats();
    });

    client.onBuildingSynced((data) => {
        console.log('Building synced:', data);
        handleBuildingSynced(data);
    });
    client.onSyncBuildings((data) => {
        console.log('Sync buildings (full state):', data);
        handleBuildingSynced({ buildings: data.buildings });
    });
}
