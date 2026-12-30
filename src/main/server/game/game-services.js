// Фасад ігрових сервісів кімнати: збирає 13 сервісів зі спільним реєстром (services) для cross-викликів.
const { createDevCardDeckService } = require('./services/dev-card-deck');
const { createBuildingSyncServices } = require('./services/building-sync');
const { createResourceSyncService } = require('./services/resource-sync');
const { createDevCardSyncServices } = require('./services/dev-card-sync');
const { createActionErrorService } = require('./services/action-error');
const { createDiceCompletionService } = require('./services/dice-completion');
const { createLargestArmyService } = require('./services/largest-army');
const { createLongestRoadService } = require('./services/longest-road');
const { createMedalBroadcastService } = require('./services/medal-broadcast');
const { createVictoryService } = require('./services/victory');
const { createRestartService } = require('./services/restart');

function createGameServices(dependencies) {
    const services = {};
    const deps = { ...dependencies, services };
    Object.assign(
        services,
        createDevCardDeckService(deps),
        createBuildingSyncServices(deps),
        createResourceSyncService(deps),
        createDevCardSyncServices(deps),
        createActionErrorService(deps),
        createDiceCompletionService(deps),
        createLargestArmyService(deps),
        createLongestRoadService(deps),
        createMedalBroadcastService(deps),
        createVictoryService(deps),
        createRestartService(deps)
    );
    return services;
}

module.exports = { createGameServices };
