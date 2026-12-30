function registerPlayerHandlers(client) {
    client.onPlayerJoined((data) => {
        console.log('Player joined:', data);
        updatePlayersList(data.players);
        updateTurnOrderPanel();
    });
    client.onPlayerLeft((data) => {
        console.log('Player left:', data);
        updatePlayersList(data.players);
        updateTurnOrderPanel();
    });
    client.onGameStarted((data) => {
        console.log('Game started with map seed:', data);
        if (data && data.mapSeed) {
            sessionStorage.setItem('multiplayerMap', JSON.stringify(data.mapSeed));
            applyMapToClient(data.mapSeed);
        }
    });
    client.onStartDicePhase((data) => {
        console.log('Отримано start-dice-phase:', data, ' myPlayerId=', myPlayerId, ' initialPhase=', initialPhase);
        startDicePhase(data);
    });
    client.onPlayerDiceRolled((data) => {
        console.log('Player rolled:', data, ' myPlayerId=', myPlayerId, ' diceRolls=', initialPhase.diceRolls);
        onPlayerDiceRolled(data);
    });
}
