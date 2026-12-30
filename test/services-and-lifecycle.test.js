'use strict';

// Перевірка ігрових сервісів, lifecycle кімнат, очищення matchmakingGames
// через roomCloseHooks та безпечного require composition root (без listen).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { createGameServices } = require('../src/main/server/game/game-services');
const gameRules = require('../src/main/server/game/game-rules');
const mapGen = require('../src/main/server/game/map-generation');
const { createLargestArmyService } = require('../src/main/server/game/services/largest-army');
const { createLongestRoadService } = require('../src/main/server/game/services/longest-road');
const { createRoomLifecycleServices } = require('../src/main/server/rooms/room-lifecycle');
const { createRoomClosingServices } = require('../src/main/server/rooms/lifecycle/room-closing');
const { createMatchmakingService } = require('../src/main/server/matchmaking/matchmaking-service');
const { createRejoinToken } = require('../src/main/server/auth/auth-crypto');

function fakeIo(emitted) {
    return {
        to(room) { return { emit(ev, p) { emitted.push({ room, ev, p }); } }; },
        emit(ev, p) { emitted.push({ room: null, ev, p }); },
        sockets: { sockets: new Map() }
    };
}
const wait = ms => new Promise(r => setTimeout(r, ms));

test('largest army medal: threshold take and steal escalation', () => {
    const calls = [];
    const svc = createLargestArmyService({
        services: {
            broadcastMedals: (room, code) => calls.push(['broadcast', code]),
            checkVictory: (code) => calls.push(['victory', code])
        },
        getAvailableKnightCount: (room, pid) => room.__knights[pid] || 0,
        ARMY_BASE_THRESHOLD: 3
    });
    const room = { players: [{ id: 'p1' }, { id: 'p2' }], __knights: { p1: 3, p2: 0 } };
    svc.updateLargestArmy(room, 'CODE1');
    assert.equal(room.largestArmy.holderId, 'p1');
    assert.equal(room.largestArmy.level, 0);

    room.__knights = { p1: 3, p2: 5 };
    svc.updateLargestArmy(room, 'CODE1');
    assert.equal(room.largestArmy.holderId, 'p2');
    assert.equal(room.largestArmy.level, 1);
    assert.ok(calls.some(c => c[0] === 'broadcast' && c[1] === 'CODE1'));
    assert.ok(calls.some(c => c[0] === 'victory' && c[1] === 'CODE1'));
});

test('longest road medal: threshold take and longer-road steal', () => {
    const svc = createLongestRoadService({
        services: { broadcastMedals() {}, checkVictory() {} },
        computeLongestRoadServer: (room, pid) => room.__roads[pid] || 0,
        ROAD_BASE_THRESHOLD: 5
    });
    const room = { players: [{ id: 'p1' }, { id: 'p2' }], __roads: { p1: 5, p2: 0 } };
    svc.updateLongestRoad(room, 'R');
    assert.equal(room.longestRoad.holderId, 'p1');

    room.__roads = { p1: 5, p2: 7 };
    svc.updateLongestRoad(room, 'R');
    assert.equal(room.longestRoad.holderId, 'p2');
    assert.equal(room.longestRoad.level, 1);
});

test('createGameServices wires all 13 facade functions with real rules/map deps', () => {
    const emitted = [];
    const io = fakeIo(emitted);
    const services = createGameServices({
        ...gameRules,
        ...mapGen,
        io,
        getRoomsList: () => []
    });
    const expected = [
        'createDevCardDeck', 'getBuildingsArray', 'syncBuildingsToRoom', 'syncResourcesToRoom',
        'syncDevCardsToSocket', 'syncDevCardsPrivately', 'emitActionError', 'checkDiceRollsComplete',
        'updateLargestArmy', 'updateLongestRoad', 'broadcastMedals', 'checkVictory', 'resetRoomForRestart'
    ];
    for (const name of expected) {
        assert.equal(typeof services[name], 'function', name + ' should be a function');
    }
});

test('room lifecycle facade exposes 9 services', () => {
    const disconnectTimers = new Map();
    const rooms = new Map();
    const hooks = new Set();
    const io = fakeIo([]);
    const lc = createRoomLifecycleServices({
        DISCONNECT_GRACE_MS: 60000,
        createRejoinToken,
        disconnectTimers,
        getRoomsList: () => [],
        io,
        rooms,
        roomCloseHooks: hooks
    });
    for (const name of ['issueRejoinToken', 'normalizeDisplayName', 'clearDisconnectTimer',
        'clearAllDisconnectTimersForRoom', 'hasPendingDisconnectTimers', 'closeRoomAutomatically',
        'scheduleDisconnectTimeout', 'remapPlayerIdEverywhere', 'pruneGhostPlayerEntries']) {
        assert.equal(typeof lc[name], 'function', name);
    }
});

test('closeRoomAutomatically deletes room, clears handshake timer and runs hooks', async () => {
    const emitted = [];
    const io = fakeIo(emitted);
    const rooms = new Map();
    const disconnectTimers = new Map();
    const hooks = new Set();
    const hookCodes = [];
    hooks.add(code => hookCodes.push(code));

    const closing = createRoomClosingServices({
        DISCONNECT_GRACE_MS: 60000,
        disconnectTimers,
        getRoomsList: () => [],
        io,
        rooms,
        roomCloseHooks: hooks,
        clearAllDisconnectTimersForRoom(code) {
            const prefix = code + ':';
            for (const [k, e] of [...disconnectTimers]) if (k.startsWith(prefix)) { clearTimeout(e.timer); disconnectTimers.delete(k); }
        }
    });

    let handshakeFired = false;
    const room = {
        code: 'CLOSE1',
        status: 'waiting',
        players: [],
        handshakeTimer: setTimeout(() => { handshakeFired = true; }, 30)
    };
    rooms.set('CLOSE1', room);

    closing.closeRoomAutomatically('CLOSE1', 'unit test');
    assert.equal(rooms.has('CLOSE1'), false);
    assert.deepEqual(hookCodes, ['CLOSE1']);
    assert.ok(emitted.some(e => e.ev === 'room-closed' && e.room === 'CLOSE1'));
    assert.ok(emitted.some(e => e.ev === 'rooms-list' && e.room === null));
    await wait(70);
    assert.equal(handshakeFired, false, 'handshake timer must be cleared');
});

test('scheduleDisconnectTimeout ends 1v1 game when leaver does not return', async () => {
    const emitted = [];
    const io = fakeIo(emitted);
    const rooms = new Map();
    const disconnectTimers = new Map();
    const closing = createRoomClosingServices({
        DISCONNECT_GRACE_MS: 30,
        disconnectTimers,
        getRoomsList: () => [],
        io,
        rooms,
        roomCloseHooks: new Set(),
        clearAllDisconnectTimersForRoom(code) {
            const prefix = code + ':';
            for (const [k, e] of [...disconnectTimers]) if (k.startsWith(prefix)) { clearTimeout(e.timer); disconnectTimers.delete(k); }
        }
    });
    const room = {
        code: 'DISC1', host: 's1', status: 'waiting',
        players: [
            { id: 's1', name: 'Leaver', disconnected: true },
            { id: 's2', name: 'Stayer', disconnected: false }
        ]
    };
    rooms.set('DISC1', room);
    closing.scheduleDisconnectTimeout(room, { name: 'Leaver' }, 's1');
    assert.equal(disconnectTimers.has('DISC1:s1'), true);
    await wait(110);
    assert.equal(room.status, 'game-over');
    assert.equal(room.winnerId, 's2');
    assert.ok(emitted.some(e => e.ev === 'game-over' && e.room === 'DISC1'));
    assert.equal(disconnectTimers.has('DISC1:s1'), false);
});

test('matchmaking game registers and is removed by roomCloseHook on close', () => {
    const emitted = [];
    const io = fakeIo(emitted);
    const rooms = new Map();
    const hooks = new Set();
    const closing = createRoomClosingServices({
        DISCONNECT_GRACE_MS: 60000,
        disconnectTimers: new Map(),
        getRoomsList: () => [],
        io,
        rooms,
        roomCloseHooks: hooks,
        clearAllDisconnectTimersForRoom() {}
    });
    const mm = createMatchmakingService({
        io,
        rooms,
        generateRoomCode: () => 'MMCODE1',
        generateServerMap: mapGen.generateServerMap,
        createServerTopology: mapGen.createServerTopology,
        createRejoinToken,
        normalizeDisplayName: (v, f, max) => String(v || f).slice(0, max),
        closeRoomAutomatically: closing.closeRoomAutomatically,
        roomCloseHooks: hooks
    });

    mm.createMatchmakingGame(
        { socketId: 'pa', playerName: 'Alice', avatar: null },
        { socketId: 'pb', playerName: 'Bob', avatar: null }
    );
    assert.equal(rooms.has('MMCODE1'), true);
    assert.equal(mm.matchmakingGames.has('MMCODE1'), true);
    const room = rooms.get('MMCODE1');
    assert.ok(room.handshakeTimer, 'matchmaking handshake timer set');

    closing.closeRoomAutomatically('MMCODE1', 'test cleanup');
    assert.equal(rooms.has('MMCODE1'), false);
    assert.equal(mm.matchmakingGames.has('MMCODE1'), false, 'hook must delete matchmakingGames entry (leak fix)');
});

test('requiring server index.js does not listen and exports the public facade', () => {
    const root = path.resolve(__dirname, '..');
    const entry = path.join(root, 'src', 'main', 'server', 'index.js');
    const code = `const x = require(${JSON.stringify(entry)});
        console.log('RESULT ' + JSON.stringify({
            listening: !!(x.server && x.server.listening),
            keys: Object.keys(x).sort()
        }));`;
    const out = execFileSync(process.execPath, ['-e', code], {
        cwd: root,
        encoding: 'utf8',
        timeout: 20000,
        env: { ...process.env, CLOUD: 'true', MONGODB_URI: '', PORT: '3199' }
    });
    const line = out.split(/\r?\n/).find(l => l.startsWith('RESULT '));
    assert.ok(line, 'child should print RESULT, got: ' + out);
    const info = JSON.parse(line.slice('RESULT '.length));
    assert.equal(info.listening, false, 'server must not listen on require');
    for (const k of ['io', 'rooms', 'startServer', 'getRoomsList', 'getPublicIp', 'getLocalIp', 'server']) {
        assert.ok(info.keys.includes(k), 'missing export ' + k);
    }
});
