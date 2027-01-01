'use strict';

const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const port = Number.parseInt(process.env.PORT, 10) || 3000;
const server = spawn(process.execPath, ['src/main/server/index.js'], {
    cwd: projectRoot,
    env: { ...process.env, PORT: String(port) },
    stdio: 'inherit'
});

let electron = null;
let shuttingDown = false;
let readinessTimer = null;
let readinessTimeout = null;

function stopServer(exitCode) {
    if (shuttingDown) return;
    shuttingDown = true;
    if (readinessTimer) clearInterval(readinessTimer);
    if (readinessTimeout) clearTimeout(readinessTimeout);
    process.exitCode = exitCode;
    if (server.exitCode === null) server.kill();
    if (electron && electron.exitCode === null) electron.kill();
}

function startElectron() {
    if (shuttingDown) return;
    try {
        electron = spawn(require('electron'), ['.', '--use-http-server'], {
            cwd: projectRoot,
            env: { ...process.env, PORT: String(port) },
            stdio: 'inherit'
        });
    } catch (error) {
        console.error('[start:host] Failed to start Electron:', error.message);
        stopServer(1);
        return;
    }
    electron.once('error', error => {
        console.error('[start:host] Electron process failed:', error.message);
        stopServer(1);
    });
    electron.once('exit', code => stopServer(code === null ? 1 : code));
}

function isServerReady() {
    if (server.exitCode !== null || shuttingDown) {
        stopServer(1);
        return;
    }
    const request = http.get({ hostname: '127.0.0.1', port, path: '/health', timeout: 1000 }, response => {
        response.resume();
        if (response.statusCode === 200) {
            clearInterval(readinessTimer);
            readinessTimer = null;
            clearTimeout(readinessTimeout);
            readinessTimeout = null;
            startElectron();
        }
    });
    request.on('timeout', () => request.destroy());
    request.on('error', () => {});
}

server.once('error', error => {
    console.error('[start:host] Server process failed:', error.message);
    stopServer(1);
});
server.once('exit', code => {
    if (!shuttingDown) {
        console.error('[start:host] Server exited unexpectedly.');
        stopServer(code === null ? 1 : code);
        if (electron && electron.exitCode === null) electron.kill();
    }
});

process.once('SIGINT', () => stopServer(0));
process.once('SIGTERM', () => stopServer(0));

readinessTimer = setInterval(isServerReady, 250);
readinessTimeout = setTimeout(() => {
    console.error(`[start:host] Server did not become ready on port ${port}.`);
    stopServer(1);
}, 20000);
