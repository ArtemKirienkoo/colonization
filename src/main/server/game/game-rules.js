// Фасад ігрових правил сервера (реекспорт доменних модулів правил).
const { RESOURCE_TYPES, ARMY_BASE_THRESHOLD, ROAD_BASE_THRESHOLD } = require('./rules/constants');
const { isMyServerVertex, isEdgeConnectedServer, isVertexConnectedServer } = require('./rules/connectivity');
const { canPlaceSettlementServer } = require('./rules/placement');
const { isPlayersRegularTurn } = require('./rules/turns');
const { computeLongestRoadServer } = require('./rules/roads');
const { getAvailableKnightCount } = require('./rules/knights');
const { computePublicVictoryPointsServer, getPublicVictoryPointsForRoom, computeVictoryPointsServer } = require('./rules/victory-points');

module.exports = {
    RESOURCE_TYPES,
    ARMY_BASE_THRESHOLD,
    ROAD_BASE_THRESHOLD,
    isMyServerVertex,
    isEdgeConnectedServer,
    canPlaceSettlementServer,
    isVertexConnectedServer,
    isPlayersRegularTurn,
    computeLongestRoadServer,
    getAvailableKnightCount,
    computePublicVictoryPointsServer,
    getPublicVictoryPointsForRoom,
    computeVictoryPointsServer
};
