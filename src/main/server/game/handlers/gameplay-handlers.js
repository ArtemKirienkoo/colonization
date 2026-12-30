const { registerDiceRollHandler } = require('./dice-roll-handler');
const { registerInitialBuildEndTurnHandler } = require('./initial-build-end-turn-handler');
const { registerRegularDiceRollHandler } = require('./regular-dice-roll-handler');
const { registerEndTurnHandler } = require('./end-turn-handler');
const { registerSyncBuildHandler } = require('./sync-build-handler');
const { registerGameActionHandler } = require('./game-action-handler');
const { registerSyncVpHandler } = require('./sync-vp-handler');

function registerGameplayHandlers(socket, dependencies) {
    registerDiceRollHandler(socket, dependencies);
    registerInitialBuildEndTurnHandler(socket, dependencies);
    registerRegularDiceRollHandler(socket, dependencies);
    registerEndTurnHandler(socket, dependencies);
    registerSyncBuildHandler(socket, dependencies);
    registerGameActionHandler(socket, dependencies);
    registerSyncVpHandler(socket, dependencies);
}

module.exports = { registerGameplayHandlers };
