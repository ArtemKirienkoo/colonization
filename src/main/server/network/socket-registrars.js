// Реєстрація доменних обробників кімнат, гри, адміністрування та матчмейкінгу
// у фіксованому порядку оригінального connection-хендлера.
const { registerRoomLobbyHandlers } = require('../rooms/handlers/room-lobby-handlers');
const { registerRoomSessionHandlers } = require('../rooms/handlers/room-session-handlers');
const { registerRoomSetupHandlers } = require('../rooms/handlers/room-setup-handlers');
const { registerGameplayHandlers } = require('../game/handlers/gameplay-handlers');
const { registerRoomAdminHandlers } = require('../rooms/handlers/room-admin-handlers');
const { registerMatchmakingHandlers } = require('../matchmaking/matchmaking-handlers');

function registerRoomAndGameHandlers(socket, ctx) {
    const { DISCONNECT_GRACE_MS, RESOURCE_TYPES, areAllMatchmakingPlayersReady, canPlaceSettlementServer, checkDiceRollsComplete, checkVictory, clearAllDisconnectTimersForRoom, clearDisconnectTimer, createDevCardDeck, createMatchmakingGame, createRejoinToken, createRoomState, createServerTopology, crypto, emitActionError, findActiveRoomForPlayer, generateServerMap, generateUniqueRoomCode, getBestTradeRatioServer, getBuildingsArray, getPublicVictoryPointsForRoom, getRoomsList, io, isAllowedPlayerColor, isEdgeConnectedServer, isPlayersRegularTurn, isRoomPlayer, isValidMaxPlayers, isValidRoomCode, isVertexConnectedServer, issueRejoinToken, matchmakingGames, matchmakingQueue, normalizeDisplayName, pruneGhostPlayerEntries, remapPlayerIdEverywhere, removeFromMatchmakingQueue, resetRoomForRestart, resolveRejoinToken, rooms, scheduleDisconnectTimeout, syncBuildingsToRoom, syncDevCardsPrivately, syncDevCardsToSocket, syncResourcesToRoom, updateLargestArmy, updateLongestRoad } = ctx;

registerRoomLobbyHandlers(socket, {
            io,
            rooms,
            getRoomsList,
            normalizeDisplayName,
            generateUniqueRoomCode,
            isValidMaxPlayers,
            isAllowedPlayerColor,
            isValidRoomCode,
            createRoomState,
            generateServerMap,
            createServerTopology,
            createRejoinToken
        });

        // === ROOM SESSION HANDLERS ===
        registerRoomSessionHandlers(socket, {
            DISCONNECT_GRACE_MS,
            clearDisconnectTimer,
            getBuildingsArray,
            getPublicVictoryPointsForRoom,
            io,
            isValidRoomCode,
            issueRejoinToken,
            pruneGhostPlayerEntries,
            remapPlayerIdEverywhere,
            resolveRejoinToken,
            rooms,
            syncDevCardsToSocket
        });

        // === ROOM SETUP HANDLERS ===
        registerRoomSetupHandlers(socket, {
            createDevCardDeck,
            createServerTopology,
            generateServerMap,
            getRoomsList,
            io,
            isAllowedPlayerColor,
            isRoomPlayer,
            isValidRoomCode,
            rooms
        });

        // === GAMEPLAY HANDLERS ===
        registerGameplayHandlers(socket, {
            RESOURCE_TYPES,
            canPlaceSettlementServer,
            checkDiceRollsComplete,
            checkVictory,
            crypto,
            emitActionError,
            getBestTradeRatioServer,
            getBuildingsArray,
            io,
            isEdgeConnectedServer,
            isPlayersRegularTurn,
            isVertexConnectedServer,
            rooms,
            syncBuildingsToRoom,
            syncDevCardsPrivately,
            syncResourcesToRoom,
            updateLargestArmy,
            updateLongestRoad
        });

        // === ROOM ADMIN HANDLERS ===
        registerRoomAdminHandlers(socket, {
            DISCONNECT_GRACE_MS,
            clearAllDisconnectTimersForRoom,
            getRoomsList,
            io,
            isRoomPlayer,
            resetRoomForRestart,
            rooms,
            scheduleDisconnectTimeout
        });

        // === MATCHMAKING HANDLERS ===
        registerMatchmakingHandlers(socket, {
            io,
            rooms,
            getRoomsList,
            matchmakingQueue,
            matchmakingGames,
            removeFromMatchmakingQueue,
            findActiveRoomForPlayer,
            createMatchmakingGame,
            normalizeDisplayName,
            resolveRejoinToken,
            isRoomPlayer,
            areAllMatchmakingPlayersReady,
            generateServerMap,
            createServerTopology,
            getBuildingsArray,
            createDevCardDeck,
            clearAllDisconnectTimersForRoom,
            checkDiceRollsComplete
        });
}

module.exports = { registerRoomAndGameHandlers };
