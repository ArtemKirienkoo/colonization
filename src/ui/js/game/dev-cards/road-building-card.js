function activateRoadBuilding(index){
    const card=gameState.devHand[index];
    if(card.used)return;
    
    // Check if player has at least 2 free road slots (from the 15 limit)
    const myRoads = countBuildings().roads;
    if (myRoads + 2 > MAX_ROADS) {
        showMessage('❌ Недостатньо вільних слотів для доріг! Потрібно мінімум 2 вільні слоти.');
        return;
    }
    
    card.used=true;
    gameState.cardInProgress=true;
    gameState.roadBuildingMode=2;
    buildMode='road';
    document.querySelectorAll('.build-btn').forEach(b=>b.classList.remove('active'));
    updateAllUI(); // Update UI immediately to show card as "used"
    
    // Sync roads card activation to server so it stays used after turn passes
    if (multiplayerClient && isMultiplayer) {
        multiplayerClient.sendGameAction('activate-roads', { cardId: card.id });
    }
}
