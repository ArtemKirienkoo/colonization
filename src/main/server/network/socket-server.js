'use strict';
// Ініціалізація Express + HTTP + Socket.IO сервера: CORS, безпечні HTTP-заголовки,
// health-check (/health) та роздача статики UI й assets у локальному й хмарному режимах.

const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const { storageState } = require('../auth/storage-state');
const { isAllowedOrigin } = require('./origin-policy');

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
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
        res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
        res.setHeader('X-DNS-Prefetch-Control', 'off');
        next();
    });

const server = http.createServer(app);

const io = socketIo(server, {
        cors: {
            origin: (origin, callback) => {
                if (isAllowedOrigin(origin)) {
                    callback(null, true);
                    return;
                }
                callback(new Error('Origin not allowed'));
            },
            methods: ['GET', 'POST']
        },
        allowRequest: (request, callback) => {
            const origin = request.headers.origin;
            callback(null, isAllowedOrigin(origin));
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
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'no-store');
        res.json({ status: 'ok' });
    });

    // Readiness: на відміну від /health, враховує доступність Mongo.
    // Якщо Mongo не налаштована (локальний режим без MONGODB_URI) — ready.
    app.get('/ready', async (req, res) => {
        const col = storageState.accountsCollection;
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'no-store');
        if (!col) {
            if (process.env.MONGODB_URI) {
                return res.status(503).json({ status: 'not-ready', mongo: 'down' });
            }
            return res.json({ status: 'ready', mongo: 'disabled' });
        }
        let timeoutId;
        try {
            await Promise.race([
                col.estimatedDocumentCount(),
                new Promise((_, reject) => {
                    timeoutId = setTimeout(() => reject(new Error('mongo timeout')), 2500);
                })
            ]);
            return res.json({ status: 'ready', mongo: 'up' });
        } catch (e) {
            return res.status(503).json({ status: 'not-ready', mongo: 'down' });
        } finally {
            clearTimeout(timeoutId);
        }
    });

    // HTML і модульні JS не мають content-hash у назвах — забороняємо жорстке
    // кешування, щоб після деплою клієнт одразу отримував свіжий код (ETag
    // усе одно дозволяє дешевий 304 для незміненого).
    app.use((req, res, next) => {
        if (req.path.endsWith('.html') || req.path.startsWith('/js/')) {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        }
        next();
    });
    app.use(express.static(path.join(projectRoot, 'src', 'ui')));
    app.use('/assets', express.static(path.join(projectRoot, 'assets'), {
        setHeaders: (res) => res.setHeader('Cache-Control', 'public, max-age=86400')
    }));

return { app, server, io, isCloud };
}

module.exports = { createSocketServer };
