'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const script = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'ui', 'js', 'shared', 'multiplayer-client.js'),
    'utf8'
);

function createSocket(active) {
    const listeners = new Map();
    return {
        active,
        id: 'test-socket',
        disconnected: false,
        on(event, callback) {
            const handlers = listeners.get(event) || [];
            handlers.push(callback);
            listeners.set(event, handlers);
            return this;
        },
        onAny() {},
        disconnect() {
            this.disconnected = true;
        },
        trigger(event, value) {
            for (const callback of listeners.get(event) || []) callback(value);
        }
    };
}

function createClient(socket) {
    const context = {
        io: () => socket,
        window: {},
        sessionStorage: {
            getItem() { return null; },
            setItem() {}
        },
        console: { log() {}, warn() {}, error() {} },
        setTimeout,
        clearTimeout
    };
    vm.runInNewContext(script, context);
    const MultiplayerClient = vm.runInContext('MultiplayerClient', context);
    return new MultiplayerClient();
}

test('transient connection errors allow Socket.IO retries to connect', async () => {
    const socket = createSocket(true);
    const client = createClient(socket);

    const connection = client.connect('https://game.example');
    socket.trigger('connect_error', new Error('websocket error'));

    assert.equal(socket.disconnected, false);
    socket.trigger('connect');
    await connection;
    assert.equal(client.connected, true);
});

test('non-retriable connection errors reject immediately', async () => {
    const socket = createSocket(false);
    const client = createClient(socket);

    const connection = client.connect('https://game.example');
    socket.trigger('connect_error', new Error('unauthorized'));

    await assert.rejects(connection, /unauthorized/);
    assert.equal(socket.disconnected, true);
});
