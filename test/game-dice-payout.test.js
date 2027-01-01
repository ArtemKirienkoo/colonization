'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { registerRegularDiceRollHandler } = require('../src/main/server/game/handlers/regular-dice-roll-handler');
const { registerEndTurnHandler } = require('../src/main/server/game/handlers/end-turn-handler');

function createSocket(id, emitted) {
    const handlers = new Map();
    return {
        id,
        on(event, handler) { handlers.set(event, handler); },
        emit(event, data) { emitted.push({ target: id, event, data }); },
        trigger(event, data) { handlers.get(event)(data); }
    };
}

test('resources are paid before a player can end the dice-roll turn', () => {
    const emitted = [];
    const io = {
        to(target) {
            return { emit: (event, data) => emitted.push({ target, event, data }) };
        }
    };
    const hexKey = '0,0,0';
    const room = {
        code: 'PAYOUT1',
        status: 'active',
        gamePhase: 'regular-turn',
        players: [{ id: 'player-1' }],
        turnOrder: ['player-1'],
        currentTurnIndex: 0,
        turnState: {
            diceRolled: false,
            actionsLocked: false,
            robberMovePending: false
        },
        buildings: new Map([['vertex-1', {
            type: 'settlement',
            playerId: 'player-1',
            vertexKey: 'vertex-1'
        }]]),
        topology: {
            vertices: new Map([['vertex-1', { hexes: [{ q: 0, r: 0, s: 0 }] }]])
        },
        gameState: {
            numbers: { [hexKey]: 8 },
            resources: { [hexKey]: 'stone' }
        },
        playerResources: new Map([['player-1', {
            wood: 0, brick: 0, geese: 0, water: 0, stone: 0
        }]])
    };
    const rooms = new Map([[room.code, room]]);
    const rollSocket = createSocket('player-1', emitted);
    const endTurnSocket = createSocket('player-1', emitted);
    const originalSetTimeout = global.setTimeout;
    let payout;

    try {
        global.setTimeout = (callback, delay) => {
            assert.equal(delay, 2200);
            payout = callback;
            return 1;
        };

        registerRegularDiceRollHandler(rollSocket, {
            checkVictory() {},
            crypto: { randomInt: () => 4 },
            io,
            rooms,
            syncBuildingsToRoom() {},
            syncResourcesToRoom() {}
        });
        registerEndTurnHandler(endTurnSocket, {
            getBuildingsArray: () => [],
            io,
            rooms,
            syncBuildingsToRoom() {}
        });

        rollSocket.trigger('regular-dice-roll', {
            roomCode: room.code,
            playerId: 'player-1'
        });

        assert.equal(room.playerResources.get('player-1').stone, 0);
        assert.equal(room.turnState.resourcePayoutPending, true);

        endTurnSocket.trigger('end-turn', {
            roomCode: room.code,
            playerId: 'player-1'
        });
        assert.equal(room.currentTurnIndex, 0);
        assert.ok(emitted.some(event => event.event === 'action-error'));

        payout();
        assert.equal(room.playerResources.get('player-1').stone, 1);
        assert.equal(room.turnState.resourcePayoutPending, false);
        assert.equal(room.turnState.actionsLocked, false);
    } finally {
        global.setTimeout = originalSetTimeout;
    }
});
