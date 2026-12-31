'use strict';
// Ініціалізація Express + HTTP + Socket.IO сервера: CORS, безпечні HTTP-заголовки,
// health-check (/health) та роздача статики UI й assets у локальному й хмарному режимах.

const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

function createSocketServer() {
const app = express();
app.disable('x-powered-by');

// CSP для HTTP-версії (Electron file:// отримує той самий базовий полісі через
// <meta> у HTML). frame-ancestors доступний лише в заголовку.
const CONTENT_SECURITY_POLICY = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'self' data: blob:",
    "connect-src 'self' http: https: ws: wss:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
].join('; ');

app.use((req, res, next) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('Referrer-Policy', 'no-referrer');
        res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
        res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
        next();
    });

const server = http.createServer(app);

const io = socketIo(server, {
        cors: {
            origin: true,
            methods: ['GET', 'POST']
        },
        pingInterval: 15000, // Send ping every 15s to keep connection alive
        pingTimeout: 30000,  // Consider connection dead after 30s without pong
        maxHttpBufferSize: 64 * 1024,
        transports: ['websocket', 'polling']
    });

    // Serve static files — UI і assets — в ОБОХ режимах (локально і хмара).
    const isCloud = process.env.CLOUD === 'true';
    const projectRoot = path.resolve(__dirname, '..', '..', '..', '..');

    // Health-check endpoint for monitoring (before static handlers)
    app.get('/health', (req, res) => {
        res.json({ status: 'ok' });
    });

    app.use(express.static(path.join(projectRoot, 'src', 'ui')));
    app.use('/assets', express.static(path.join(projectRoot, 'assets')));

return { app, server, io, isCloud };
}

module.exports = { createSocketServer };
