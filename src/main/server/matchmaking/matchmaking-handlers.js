const { registerMatchmakingQueueHandlers } = require('./handlers/queue-handlers');
const { registerMatchmakingNewOpponentHandler } = require('./handlers/new-opponent-handler');
const { registerMatchmakingExitHandler } = require('./handlers/matchmaking-exit-handler');
const { registerMatchmakingPlayerReadyHandler } = require('./handlers/player-ready-handler');
const { registerMatchmakingStartGameHandler } = require('./handlers/matchmaking-start-game-handler');

function registerMatchmakingHandlers(socket, dependencies) {
    registerMatchmakingQueueHandlers(socket, dependencies);
    registerMatchmakingNewOpponentHandler(socket, dependencies);
    registerMatchmakingExitHandler(socket, dependencies);
    registerMatchmakingPlayerReadyHandler(socket, dependencies);
    registerMatchmakingStartGameHandler(socket, dependencies);
}

module.exports = { registerMatchmakingHandlers };
