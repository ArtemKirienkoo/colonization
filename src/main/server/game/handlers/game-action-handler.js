// Диспетчер події game-action: преамбула + маршрутизація до доменних обробників дій.
const { handleEndTurnAction, handleBuildAction } = require('./actions/turn-actions');
const { handlePlaceRobberAction, handleStealResourceAction } = require('./actions/robber-actions');
const { handleActivateKnightAction, handleActivateRoadsAction, handleActivatePlentyAction, handleCancelDevCardAction } = require('./actions/dev-card-actions');
const { handleMonopolyAction } = require('./actions/monopoly-action');
const { handleSyncResourcesAction, handleBankTradeAction } = require('./actions/trade-actions');
const { handleBuyDevCardAction } = require('./actions/buy-dev-card-action');

function registerGameActionHandler(socket, dependencies) {
    const { RESOURCE_TYPES, checkVictory, crypto, emitActionError, getBestTradeRatioServer, io, isPlayersRegularTurn, rooms, syncDevCardsPrivately, syncResourcesToRoom, updateLargestArmy } = dependencies;

    socket.on('game-action', (data) => {
if (!data || typeof data !== 'object') return;
        const { roomCode, action, payload } = data;
        const room = rooms.get(roomCode);
        if (!room || room.status === 'game-over') return;
        if (!room.players.some(p => p.id === socket.id)) return;

        const requireCurrentTurnAfterRoll = () => {
            if (!isPlayersRegularTurn(room, socket.id)) {
                emitActionError(socket, room, 'Зараз не ваш хід!');
                return false;
            }
            if (!room.turnState || !room.turnState.diceRolled || room.turnState.actionsLocked ||
                room.turnState.robberMovePending ||
                (room.pendingKnightCards && room.pendingKnightCards.has(socket.id))) {
                emitActionError(socket, room, 'Спочатку киньте кубики та розмістіть розбійника!');
                return false;
            }
            return true;
        };

        const actionCtx = {
            socket,
            data,
            roomCode,
            action,
            payload,
            room,
            requireCurrentTurnAfterRoll,
            rooms,
            isPlayersRegularTurn,
            emitActionError,
            updateLargestArmy,
            syncDevCardsPrivately,
            RESOURCE_TYPES,
            crypto,
            io,
            syncResourcesToRoom,
            getBestTradeRatioServer,
            checkVictory
        };

        if (action === 'end-turn') {
            handleEndTurnAction(actionCtx);
        } else if (action === 'build') {
            handleBuildAction(actionCtx);
        } else if (action === 'place-robber') {
            handlePlaceRobberAction(actionCtx);
        } else if (action === 'activate-knight') {
            handleActivateKnightAction(actionCtx);
        } else if (action === 'activate-roads') {
            handleActivateRoadsAction(actionCtx);
        } else if (action === 'activate-plenty') {
            handleActivatePlentyAction(actionCtx);
        } else if (action === 'sync-resources') {
            handleSyncResourcesAction(actionCtx);
        } else if (action === 'monopoly') {
            handleMonopolyAction(actionCtx);
        } else if (action === 'bank-trade') {
            handleBankTradeAction(actionCtx);
        } else if (action === 'steal-resource') {
            handleStealResourceAction(actionCtx);
        } else if (action === 'cancel-dev-card') {
            handleCancelDevCardAction(actionCtx);
        } else if (action === 'buy-dev-card') {
            handleBuyDevCardAction(actionCtx);
        }
    });
}

module.exports = { registerGameActionHandler };
