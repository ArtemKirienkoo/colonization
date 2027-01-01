'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const script = fs.readFileSync(
    path.join(__dirname, '..', 'src', 'ui', 'js', 'menu', 'bootstrap', 'loading-screen.js'),
    'utf8'
);

function createElement() {
    return {
        hidden: false,
        textContent: '',
        style: {},
        classList: { add() {}, remove() {} },
        listeners: {},
        addEventListener(event, callback) { this.listeners[event] = callback; },
        remove() {}
    };
}

async function runLoadingScreen(serverReady) {
    const loadingScreen = createElement();
    const fill = createElement();
    const percent = createElement();
    const message = createElement();
    const retry = createElement();
    const continueOffline = createElement();
    const elements = {
        serverLoadingScreen: loadingScreen,
        serverProgressFill: fill,
        serverLoadingPercent: percent,
        serverLoadingMessage: message,
        serverLoadingRetry: retry,
        serverLoadingContinue: continueOffline
    };
    const context = {
        URL,
        URLSearchParams,
        window: { location: { search: '' } },
        document: {
            body: { classList: { remove() {} } },
            getElementById: id => elements[id] || null
        },
        getGameServerUrl: () => 'https://game.example',
        fetch: async url => {
            assert.equal(url, 'https://game.example/ready');
            return { ok: serverReady };
        },
        setInterval: () => 1,
        clearInterval() {},
        setTimeout: () => 1,
        clearTimeout() {},
        console
    };

    vm.runInNewContext(script, context);
    await new Promise(resolve => setImmediate(resolve));
    return { percent, message, retry, continueOffline };
}

test('loading reaches 100% only after a successful readiness response', async () => {
    const ready = await runLoadingScreen(true);
    assert.equal(ready.percent.textContent, '100%');
    assert.equal(ready.message.textContent, 'Сервер готовий');
});

test('failed readiness does not report 100% and offers retry or offline play', async () => {
    const failed = await runLoadingScreen(false);
    assert.notEqual(failed.percent.textContent, '100%');
    assert.equal(failed.retry.hidden, false);
    assert.equal(failed.continueOffline.hidden, false);
    failed.continueOffline.listeners.click();
    assert.notEqual(failed.percent.textContent, '100%');
    assert.equal(failed.message.textContent, 'Запущено офлайн');
});
