function registerMultiplayerHandlers(client) {
    registerPlayerHandlers(client);
    registerInitialBuildHandlers(client);
    registerGameLoopHandlers(client);
    registerDiceResourceHandlers(client);
    registerDevCardsRobberHandlers(client);
    registerBuildingsSyncHandlers(client);
    registerGameStateSyncHandlers(client);
    registerGameOverDisconnectHandlers(client);
    registerDisconnectHandlers(client);
}
