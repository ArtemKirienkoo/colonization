'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createSocketServer } = require('../src/main/server/network/socket-server');
const { storageState } = require('../src/main/server/auth/storage-state');

test('readiness endpoints expose status to the Electron file origin and reflect configured Mongo failure', async () => {
    const previousMongoUri = process.env.MONGODB_URI;
    const previousAccountsCollection = storageState.accountsCollection;
    const { server, io } = createSocketServer();
    process.env.MONGODB_URI = 'mongodb://configured-but-unavailable';
    storageState.accountsCollection = null;

    try {
        await new Promise((resolve, reject) => {
            server.once('error', reject);
            server.listen(0, '127.0.0.1', resolve);
        });
        const baseUrl = `http://127.0.0.1:${server.address().port}`;

        const health = await fetch(`${baseUrl}/health`, { headers: { Origin: 'null' } });
        assert.equal(health.status, 200);
        assert.equal(health.headers.get('access-control-allow-origin'), '*');

        const ready = await fetch(`${baseUrl}/ready`, { headers: { Origin: 'null' } });
        assert.equal(ready.status, 503);
        assert.equal(ready.headers.get('access-control-allow-origin'), '*');
        assert.deepEqual(await ready.json(), { status: 'not-ready', mongo: 'down' });
    } finally {
        storageState.accountsCollection = previousAccountsCollection;
        if (previousMongoUri === undefined) delete process.env.MONGODB_URI;
        else process.env.MONGODB_URI = previousMongoUri;
        await new Promise(resolve => io.close(resolve));
    }
});
