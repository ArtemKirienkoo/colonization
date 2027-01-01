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
    const listeners = new Map();
    const addedClasses = [];
    return {
        hidden: false,
        textContent: '',
        style: {},
        removed: false,
        addedClasses,
        listeners: {},
        classList: {
            add(name) { addedClasses.push(name); },
            removedClasses: [],
            remove(name) { this.removedClasses.push(name); }
        },
        addEventListener(event, callback, options) {
            this.listeners[event] = callback;
            const handlers = listeners.get(event) || [];
            handlers.push({ callback, once: Boolean(options && options.once) });
            listeners.set(event, handlers);
        },
        removeEventListener(event, callback) {
            listeners.set(event, (listeners.get(event) || []).filter(handler => handler.callback !== callback));
        },
        dispatch(event, propertyName) {
            for (const handler of [...(listeners.get(event) || [])]) {
                if (handler.once) this.removeEventListener(event, handler.callback);
                handler.callback({ target: this, propertyName });
            }
        },
        remove() { this.removed = true; }
    };
}

async function runLoadingScreen(serverReady) {
    const loadingScreen = createElement();
    const fill = createElement();
    const percent = createElement();
    const retry = createElement();
    const continueOffline = createElement();
    const body = createElement();
    let timeoutCalls = 0;
    const elements = {
        serverLoadingScreen: loadingScreen,
        serverProgressFill: fill,
        serverLoadingPercent: percent,
        serverLoadingRetry: retry,
        serverLoadingContinue: continueOffline
    };
    const context = {
        Date: { now: () => 1000 },
        URL,
        URLSearchParams,
        window: { location: { search: '' } },
        document: {
            body,
            getElementById: id => elements[id] || null
        },
        getGameServerUrl: () => 'https://game.example',
        fetch: async url => {
            assert.equal(url, 'https://game.example/ready');
            return { ok: serverReady };
        },
        setInterval: () => 1,
        clearInterval() {},
        setTimeout: () => ++timeoutCalls,
        clearTimeout() {},
        console
    };

    vm.runInNewContext(script, context);
    await new Promise(resolve => setImmediate(resolve));
    return { body, fill, loadingScreen, percent, retry, continueOffline, timeoutCalls };
}

test('loading reaches 100% only after a successful readiness response', async () => {
    const ready = await runLoadingScreen(true);
    assert.equal(ready.percent.textContent, '100%');
    assert.equal(ready.timeoutCalls, 1);
    assert.equal(ready.loadingScreen.removed, false);
    ready.fill.dispatch('transitionend', 'width');
    assert.equal(ready.loadingScreen.removed, false);
    assert.ok(ready.loadingScreen.addedClasses.includes('fade-out'));
    ready.loadingScreen.dispatch('transitionend', 'opacity');
    assert.equal(ready.loadingScreen.removed, true);
    assert.ok(ready.body.classList.removedClasses.includes('boot-loading'));
});

test('failed readiness does not report 100% and offers retry or offline play', async () => {
    const failed = await runLoadingScreen(false);
    assert.notEqual(failed.percent.textContent, '100%');
    assert.equal(failed.retry.hidden, false);
    assert.equal(failed.continueOffline.hidden, false);
    failed.continueOffline.listeners.click();
    assert.notEqual(failed.percent.textContent, '100%');
    failed.loadingScreen.dispatch('transitionend', 'opacity');
    assert.equal(failed.loadingScreen.removed, true);
});
