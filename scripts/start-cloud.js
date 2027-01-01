'use strict';

const { spawn } = require('child_process');
const path = require('path');

const server = spawn(process.execPath, ['src/main/server/index.js'], {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, CLOUD: 'true' },
    stdio: 'inherit'
});

server.once('error', error => {
    console.error('[start:cloud] Server process failed:', error.message);
    process.exitCode = 1;
});
server.once('exit', (code, signal) => {
    process.exitCode = code === null ? (signal ? 1 : 0) : code;
});

for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
        if (server.exitCode === null) server.kill(signal);
    });
}
