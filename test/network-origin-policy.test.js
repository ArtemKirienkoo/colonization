'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { isAllowedOrigin } = require('../src/main/server/network/origin-policy');

test('origin policy permits Electron, the hosted game, and private LAN clients', () => {
    assert.equal(isAllowedOrigin(undefined, ''), true);
    assert.equal(isAllowedOrigin('null', ''), true);
    assert.equal(isAllowedOrigin('https://colonization.onrender.com', ''), true);
    assert.equal(isAllowedOrigin('http://localhost:3000', ''), true);
    assert.equal(isAllowedOrigin('http://192.168.1.20:3000', ''), true);
    assert.equal(isAllowedOrigin('http://10.0.0.8:3000', ''), true);
    assert.equal(isAllowedOrigin('http://172.31.0.2:3000', ''), true);
});

test('origin policy rejects arbitrary public sites unless explicitly configured', () => {
    assert.equal(isAllowedOrigin('https://attacker.example', ''), false);
    assert.equal(isAllowedOrigin('https://attacker.example', 'https://attacker.example'), true);
    assert.equal(isAllowedOrigin('not-an-origin', ''), false);
});
