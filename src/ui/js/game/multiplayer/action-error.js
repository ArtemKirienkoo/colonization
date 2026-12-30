function applyServerActionError(data) {
   if (data && data.playerResources) {
       gameState.resourceCards = { ...data.playerResources };
       updateResourceCardsDisplay();
   }
   if (data && Array.isArray(data.devCardHand)) {
       gameState.devHand = data.devCardHand;
       updateDevHandDisplay();
   }
   if (data && data.robber && gameState.robber) {
       gameState.robber.hexKey = data.robber.hexKey;
       gameState.robber.placedBy = data.robber.placedBy;
       gameState.robber.color = data.robber.color;
       if (mapData && canvas) renderMap(mapData, canvas, mapHexSize);
   }
   showMessage((data && data.message) || 'Помилка дії');
}
