const test = require('node:test');
const assert = require('node:assert/strict');
const {
    isValidRoomCode,
    isValidMaxPlayers,
    isAllowedPlayerColor,
    isRoomPlayer,
    areAllMatchmakingPlayersReady
} = require('../src/main/server/rooms/room-security');
const { createRoomState } = require('../src/main/server/rooms/room-state');

test('room codes must use the generated twelve-character alphabet', () => {
    assert.equal(isValidRoomCode('AB234567CDEF'), true);
    assert.equal(isValidRoomCode('AB234567CDE'), false);
    assert.equal(isValidRoomCode('ABO4567CDEFG'), false);
    assert.equal(isValidRoomCode('ab234567cdef'), false);
});

test('room capacity and player colors are limited to supported values', () => {
    assert.equal(isValidMaxPlayers(2), true);
    assert.equal(isValidMaxPlayers(4), true);
    assert.equal(isValidMaxPlayers(1), false);
    assert.equal(isValidMaxPlayers(5), false);
    assert.equal(isValidMaxPlayers('4'), false);
    assert.equal(isAllowedPlayerColor('blue'), true);
    assert.equal(isAllowedPlayerColor('url(javascript:alert(1))'), false);
});

test('readiness only counts actual room players, not arbitrary socket IDs', () => {
    const room = {
        players: [{ id: 'player-1' }, { id: 'player-2' }],
        matchmakingReady: new Set(['player-1', 'outsider'])
    };

    assert.equal(isRoomPlayer(room, 'player-1'), true);
    assert.equal(isRoomPlayer(room, 'outsider'), false);
    assert.equal(areAllMatchmakingPlayersReady(room), false);

    room.matchmakingReady.add('player-2');
    assert.equal(areAllMatchmakingPlayersReady(room), true);
});

test('room factory creates isolated server-owned state for each room', () => {
    const options = {
        code: 'AB234567CDEF',
        name: 'Test room',
        host: 'player-1',
        maxPlayers: 2,
        players: [{ id: 'player-1' }],
        gameState: {}
    };
    const first = createRoomState(options);
    const second = createRoomState({ ...options, code: 'BC234567DEFG' });

    assert.equal(first.status, 'waiting');
    assert.equal(first.gameStarted, false);
    assert.notEqual(first.buildings, second.buildings);
    assert.notEqual(first.playerResources, second.playerResources);
    assert.notEqual(first.matchmakingReady, second.matchmakingReady);
});
