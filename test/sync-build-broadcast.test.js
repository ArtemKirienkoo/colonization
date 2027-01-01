'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { registerSyncBuildHandler } = require('../src/main/server/game/handlers/sync-build-handler');

test('building broadcasts contain only server-validated building fields', () => {
    const broadcasts = [];
    const handlers = new Map();
    const roomCode = 'BUILDTEST1';
    const room = {
        code: roomCode,
        status: 'active',
        gamePhase: 'initial-build',
        players: [{ id: 'player-1', color: 'blue' }],
        initialBuildOrder: [{ playerId: 'player-1' }],
        currentInitialBuildIndex: 0,
        initialBuildProgress: new Map([['player-1', { settlements: 1, roads: 0 }]]),
        buildings: new Map(),
        freeRoads: new Map(),
        topology: { edges: new Set(['edge-1']), vertices: new Set() }
    };
    const socket = {
        id: 'player-1',
        on(event, handler) { handlers.set(event, handler); },
        emit() {}
    };

    registerSyncBuildHandler(socket, {
        canPlaceSettlementServer: () => true,
        checkVictory() {},
        emitActionError() {},
        getBuildingsArray: () => [],
        io: {
            to(target) {
                return { emit: (event, payload) => broadcasts.push({ target, event, payload }) };
            }
        },
        isEdgeConnectedServer: () => true,
        isVertexConnectedServer: () => true,
        rooms: new Map([[roomCode, room]]),
        syncBuildingsToRoom() {},
        syncResourcesToRoom() {},
        updateLongestRoad() {}
    });

    handlers.get('sync-build')({
        roomCode,
        type: 'road',
        data: {
            edgeKey: 'edge-1',
            vertexKey: '<img src=x onerror=alert(1)>',
            injectedField: 'attacker-controlled'
        }
    });

    assert.deepEqual(room.buildings.get('edge-1'), {
        playerId: 'player-1',
        color: 'blue',
        type: 'road',
        edgeKey: 'edge-1'
    });
    assert.deepEqual(broadcasts[0].payload.data, {
        playerId: 'player-1',
        color: 'blue',
        edgeKey: 'edge-1'
    });
});
