'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createSocketState } = require('../src/main/server/network/socket-state');

test('public room list excludes private bot matches', () => {
    const { rooms, getRoomsList } = createSocketState();

    rooms.set('PUBLIC1', {
        code: 'PUBLIC1',
        name: 'Public room',
        players: [{ id: 'human-1' }],
        maxPlayers: 4,
        status: 'waiting'
    });
    rooms.set('BOTROOM', {
        code: 'BOTROOM',
        name: 'Гра з ботом',
        players: [{ id: 'human-2' }, { id: 'bot-1' }],
        maxPlayers: 2,
        status: 'waiting',
        hasBot: true
    });

    assert.deepEqual(getRoomsList(), [{
        code: 'PUBLIC1',
        name: 'Public room',
        players: 1,
        maxPlayers: 4,
        status: 'waiting'
    }]);
});
