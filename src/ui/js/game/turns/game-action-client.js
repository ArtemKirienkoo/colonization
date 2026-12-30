function sendGameAction(action, data) {
    if (multiplayerClient && isMultiplayer) {
        multiplayerClient.sendGameAction(action, data);
    }
}
;
function getMyPlayerId() {
    if (multiplayerClient && multiplayerClient.socket && multiplayerClient.socket.id) {
        return multiplayerClient.socket.id;
    }
    return null;
}
