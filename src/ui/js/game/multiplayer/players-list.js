function updatePlayersList(players) {
    console.log('Updating players list:', players);
    // Update the multiplayer client's players list
    if (multiplayerClient && players) {
        multiplayerClient.players = players;
    }
}
