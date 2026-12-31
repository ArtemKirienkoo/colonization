// Multiplayer Server for Colonization — composition root.
// Підтримує локальне та хмарне розгортання. Збірка залежностей тут; логіка — у доменних підпапках.
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const { createServerTopology, generateServerMap } = require('./game/map-generation');
const { createMatchmakingService } = require('./matchmaking/matchmaking-service');
const { createGameServices } = require('./game/game-services');
const { createRoomLifecycleServices } = require('./rooms/room-lifecycle');
const { createAccountServices } = require('./auth/account-services');
const {
    ACCOUNT_SESSION_TTL_MS,
    MAX_ACCOUNT_SESSIONS,
    createRejoinToken,
    resolveRejoinToken,
    generateAccountId,
    isHashedPassword,
    hashPassword,
    verifyPassword,
    hashAccountSession
} = require('./auth/auth-crypto');
const {
    RESOURCE_TYPES,
    ARMY_BASE_THRESHOLD,
    ROAD_BASE_THRESHOLD,
    isEdgeConnectedServer,
    canPlaceSettlementServer,
    isVertexConnectedServer,
    isPlayersRegularTurn,
    computeLongestRoadServer,
    getAvailableKnightCount,
    getPublicVictoryPointsForRoom,
    computeVictoryPointsServer
} = require('./game/game-rules');
const { getBestTradeRatioServer } = require('./game/trading');
const {
    generateUniqueRoomCode,
    isValidRoomCode,
    isValidMaxPlayers,
    isAllowedPlayerColor,
    isRoomPlayer,
    areAllMatchmakingPlayersReady
} = require('./rooms/room-security');
const { createRoomState } = require('./rooms/room-state');
const { createSocketServer } = require('./network/socket-server');
const { createSocketRateLimiter } = require('./network/socket-rate-limit');
const { createSocketState } = require('./network/socket-state');
const { createServerStart } = require('./network/server-start');
const { registerConnectionHandlers } = require('./network/connection-handlers');
const { registerRoomAndGameHandlers } = require('./network/socket-registrars');
const { registerSocketMiddleware } = require('./network/socket-middleware');
const { registerConnectionGuard } = require('./network/connection-guard');
const { registerVersionGuard } = require('./network/version-guard');
const { registerProcessGuard } = require('./network/process-guard');
const { registerGracefulShutdown } = require('./network/graceful-shutdown');
const { startRoomReaper } = require('./rooms/room-reaper');

registerProcessGuard();

const { server, io, isCloud } = createSocketServer();
const rateLimiter = createSocketRateLimiter();
const { checkRateLimit } = rateLimiter;
const { rooms, presenceBySocket, socketsByPlayer, disconnectTimers, getRoomsList } = createSocketState();
const roomCloseHooks = new Set();

// Коалесценція глобальних розсилок rooms-list: багато хендлерів викликають
// io.emit('rooms-list', getRoomsList()) — об'єднуємо їх у не більше ніж ~4/с,
// завжди відправляючи свіжий список (аргумент окремого виклику ігнорується).
(function installRoomsListCoalescer() {
    const originalEmit = io.emit.bind(io);
    let scheduled = false;
    io.emit = function patchedEmit(event, ...args) {
        if (event === 'rooms-list') {
            if (scheduled) return true;
            scheduled = true;
            const timer = setTimeout(() => {
                scheduled = false;
                try { originalEmit('rooms-list', getRoomsList()); } catch (_) { /* noop */ }
            }, 250);
            if (typeof timer.unref === 'function') timer.unref();
            return true;
        }
        return originalEmit(event, ...args);
    };
})();

registerConnectionGuard(io);
registerVersionGuard(io);
registerSocketMiddleware(io, { checkRateLimit });

const DISCONNECT_GRACE_MS = parseInt(process.env.DISCONNECT_GRACE_MS, 10) > 0
    ? parseInt(process.env.DISCONNECT_GRACE_MS, 10)
    : 60 * 1000;

const { issueRejoinToken, normalizeDisplayName, clearDisconnectTimer, clearAllDisconnectTimersForRoom, hasPendingDisconnectTimers, closeRoomAutomatically, scheduleDisconnectTimeout, remapPlayerIdEverywhere, pruneGhostPlayerEntries } = createRoomLifecycleServices({
        DISCONNECT_GRACE_MS,
        createRejoinToken,
        disconnectTimers,
        getRoomsList,
        io,
        rooms,
        roomCloseHooks
    });

const {
    matchmakingQueue,
    matchmakingGames,
    removeFromMatchmakingQueue,
    findActiveRoomForPlayer,
    createMatchmakingGame
} = createMatchmakingService({
        io,
        rooms,
        generateRoomCode: () => generateUniqueRoomCode(rooms),
        generateServerMap,
        createServerTopology,
        createRejoinToken,
        normalizeDisplayName,
        closeRoomAutomatically,
        roomCloseHooks
    });

startRoomReaper({ rooms, hasPendingDisconnectTimers, closeRoomAutomatically });

const accountServices = createAccountServices({ ACCOUNT_SESSION_TTL_MS, MAX_ACCOUNT_SESSIONS, crypto, fs, hashAccountSession, hashPassword, isHashedPassword, path, presenceBySocket, socketsByPlayer });

const { createDevCardDeck, getBuildingsArray, syncBuildingsToRoom, syncResourcesToRoom, syncDevCardsToSocket, syncDevCardsPrivately, emitActionError, checkDiceRollsComplete, updateLargestArmy, updateLongestRoad, broadcastMedals, checkVictory, resetRoomForRestart } = createGameServices({ ARMY_BASE_THRESHOLD, ROAD_BASE_THRESHOLD, computeLongestRoadServer, computeVictoryPointsServer, createServerTopology, crypto, generateServerMap, getAvailableKnightCount, getPublicVictoryPointsForRoom, getRoomsList, io });

const botCtx = {
    rateLimitData: rateLimiter.getRateLimitData(),
    rooms,
    presenceBySocket,
    socketsByPlayer,
    disconnectTimers,
    getRoomsList,
    checkRateLimit,
    accountServices,
    DISCONNECT_GRACE_MS,
    clearDisconnectTimer,
    getBuildingsArray,
    getPublicVictoryPointsForRoom,
    issueRejoinToken,
    pruneGhostPlayerEntries,
    remapPlayerIdEverywhere,
    resolveRejoinToken,
    syncDevCardsToSocket,
    createDevCardDeck,
    createServerTopology,
    generateServerMap,
    normalizeDisplayName,
    generateUniqueRoomCode,
    isValidMaxPlayers,
    isAllowedPlayerColor,
    isValidRoomCode,
    createRoomState,
    createRejoinToken,
    RESOURCE_TYPES,
    canPlaceSettlementServer,
    checkDiceRollsComplete,
    checkVictory,
    crypto,
    emitActionError,
    getBestTradeRatioServer,
    isEdgeConnectedServer,
    isPlayersRegularTurn,
    isVertexConnectedServer,
    syncBuildingsToRoom,
    syncDevCardsPrivately,
    syncResourcesToRoom,
    updateLargestArmy,
    updateLongestRoad,
    clearAllDisconnectTimersForRoom,
    resetRoomForRestart,
    scheduleDisconnectTimeout,
    matchmakingQueue,
    matchmakingGames,
    removeFromMatchmakingQueue,
    findActiveRoomForPlayer,
    createMatchmakingGame,
    areAllMatchmakingPlayersReady,
    isRoomPlayer,
    generateAccountId,
    hashPassword,
    verifyPassword,
    isHashedPassword,
    hashAccountSession
};

registerConnectionHandlers(io, botCtx);

// Серверний ШІ-опонент для кімнат з hasBot (кнопка «Грати з ботом»).
const { createBotDirector } = require('./bot/bot-director');
const botDirector = createBotDirector({
    rooms,
    registerHandlers: (botSocket) => registerRoomAndGameHandlers(botSocket, { ...botCtx, io })
});

const { startServer, getPublicIp, getLocalIp } = createServerStart(server, isCloud);

// Auto-start based on environment (graceful shutdown лише для standalone CLI-процесу)
if (require.main === module) {
    registerGracefulShutdown({ io, server, rooms, disconnectTimers, roomCloseHooks });
    startServer();
}

module.exports = { io, rooms, startServer, getPublicIp, getLocalIp, getRoomsList, server, botCtx, botDirector };
