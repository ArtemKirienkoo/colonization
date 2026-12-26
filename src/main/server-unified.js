// Multiplayer Server for Colonization - Unified Version
// Supports both local and cloud deployment
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: [
            "https://colonization.onrender.com",
            "http://localhost:3000"
        ],
        methods: ["GET", "POST"]
    },
    pingInterval: 15000, // Send ping every 15s to keep connection alive
    pingTimeout: 30000,  // Consider connection dead after 30s without pong
    transports: ['websocket', 'polling']
});

// ===== RATE LIMITING для сокет-подій =====
// Обмежуємо кількість подій з одного сокета за короткий інтервал,
// щоб запобігти спаму та DoS-атакам на ігрову логіку.
const RATE_LIMIT_WINDOW_MS = 1000;   // 1 секунда вікно
const RATE_LIMIT_MAX_EVENTS = 30;    // максимум 30 подій на сокет за секунду
const rateLimitData = new Map(); // socketId -> { events: number[], resetAt: number }

function checkRateLimit(socketId) {
    const now = Date.now();
    let entry = rateLimitData.get(socketId);
    if (!entry || now > entry.resetAt) {
        entry = { events: [], resetAt: now + RATE_LIMIT_WINDOW_MS };
        rateLimitData.set(socketId, entry);
    }
    // Прибираємо події за межами вікна
    entry.events = entry.events.filter(t => now - t < RATE_LIMIT_WINDOW_MS);
    entry.events.push(now);
    if (entry.events.length > RATE_LIMIT_MAX_EVENTS) {
        return false; // перевищено ліміт
    }
    return true; // все в нормі
}

io.use((socket, next) => {
    const originalOn = socket.on.bind(socket);
    socket.on = (event, handler) => {
        if (typeof event === 'string' && event !== 'connect' && event !== 'disconnect' && event !== 'error' && event !== 'new_listener' && event !== 'remove_listener') {
            const wrappedHandler = (...args) => {
                if (!checkRateLimit(socket.id)) {
                    console.warn('[RATE LIMIT] Socket', socket.id, 'перевищив ліміт для події:', event);
                    return; // ігноруємо вхідну подію
                }
                return handler(...args);
            };
            return originalOn(event, wrappedHandler);
        }
        return originalOn(event, handler);
    };
    next();
});

// Serve static files — UI і ТЕПЕР ТАКОЖ assets — в ОБОХ режимах (локально і хмара).
// Раніше ассети роздавались лише локально: у браузері на Render усі текстури/звуки
// (.png/.mp3 під '../..\/assets/...') віддавали 404, бо корінь статики = src/ui,
// а папка assets/ лежить на рівень вище. Тепер /assets/* обслуговується сервером,
// тож браузерна версія бачить гекси, фішки (включно з новими розбійниками), карти й чує звуки.
// Electron-застосунок це не стосується — він вантажить файли з диска (loadFile).
const isCloud = process.env.CLOUD === 'true';
app.use(express.static(path.join(__dirname, '..', 'ui')));
app.use('/assets', express.static(path.join(__dirname, '..', '..', 'assets')));

// Store active rooms
const rooms = new Map();
const accountSessions = new Map(); // SHA-256 session token -> account id
const REJOIN_TOKEN_BYTES = 32;

function createRejoinToken() {
    return crypto.randomBytes(REJOIN_TOKEN_BYTES).toString('hex');
}

function resolveRejoinToken(room, token) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || !(room.rejoinTokens instanceof Map)) return null;
    const supplied = Buffer.from(token, 'hex');
    for (const [playerId, storedToken] of room.rejoinTokens) {
        if (typeof storedToken !== 'string' || storedToken.length !== token.length) continue;
        if (crypto.timingSafeEqual(supplied, Buffer.from(storedToken, 'hex'))) return playerId;
    }
    return null;
}

function issueRejoinToken(room, playerId, socket) {
    const token = createRejoinToken();
    if (!(room.rejoinTokens instanceof Map)) room.rejoinTokens = new Map();
    room.rejoinTokens.set(playerId, token);
    socket.emit('rejoin-credential', { roomCode: room.code, token });
}

function normalizeDisplayName(value, fallback, maxLength) {
    const name = typeof value === 'string'
        ? value.replace(/[<>\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLength)
        : '';
    return name || fallback;
}

// ===== MATCHMAKING QUEUE =====
// Queue of players waiting for a quick match (1v1)
// Each entry: { socketId, playerName, avatar, joinedAt }
const matchmakingQueue = [];

// Active matchmaking games (roomCode -> { player1Id, player2Id })
const matchmakingGames = new Map();

// Remove a player from the matchmaking queue
function removeFromMatchmakingQueue(socketId) {
    const index = matchmakingQueue.findIndex(p => p.socketId === socketId);
    if (index !== -1) {
        matchmakingQueue.splice(index, 1);
    }
}

// Знайти незавершену катку, прив'язану до цього гравця:
//   1) точний збіг за сокетом (гравець досі у кімнаті);
//   2) збіг за іменем серед ВІДКЛЮЧЕНИХ гравців (новий сокет після
//      перезапуску гри/вкладки — sessionStorage втратив код кімнати).
// ВАЖЛИВО: пошук за іменем вмикається ЛИШЕ для явного find-active-room
// (свідома перевірка у splash перед пошуком). У join-matchmaking він
// ВИМКНЕНИЙ: інакше застаріла кімната з таким самим ніком назавжди
// блокувала б новий пошук (гравця кидало в мертву катку замість черги).
function findActiveRoomForPlayer(socketId, playerName, allowNameLookup) {
    for (const room of rooms.values()) {
        if (room.status === 'game-over') continue;
        // Матчмейкінг-кімната ще у handshake (гра не стартувала) — теж АКТИВНА:
        // без цього гравець із «вислої» навігації ставав у чергу вдруге, а перша
        // кімната залишалася висіти до страхувального таймера handshake.
        if (!room.gamePhase && !room.isMatchmaking) continue;
        if (room.players.some(p => p.id === socketId)) return room;
    }
    if (allowNameLookup && playerName) {
        for (const room of rooms.values()) {
            if (room.status === 'game-over' || !room.gamePhase) continue;
            const mine = room.players.find(p =>
                p.id !== socketId &&
                // відключений (помічений при дисконекті) АБО мертвий сокет
                // (навігація/перезапуск клієнта, коли disconnect було проігноровано
                //  у матчмейкінг-handshake і мітка не ставилась)
                (p.disconnected === true || !io.sockets.sockets.has(p.id)) &&
                p.name === playerName
            );
            if (mine) return room;
        }
    }
    return null;
}

// Create a game for two matched players
function createMatchmakingGame(player1, player2) {
    player1.playerName = normalizeDisplayName(player1.playerName, 'Гравець', 32);
    player2.playerName = normalizeDisplayName(player2.playerName, 'Гравець', 32);
    const roomCode = generateRoomCode();

    const room = {
        code: roomCode,
        name: 'Швидка гра',
        host: player1.socketId, // First player is host
        maxPlayers: 2,
        players: [
            {
                id: player1.socketId,
                name: player1.playerName,
                isHost: true,
                color: 'red', // First player gets red
                avatar: player1.avatar
            },
            {
                id: player2.socketId,
                name: player2.playerName,
                isHost: false,
                color: 'blue', // Second player gets blue
                avatar: player2.avatar
            }
        ],
        gameState: generateServerMap(),
        gameStarted: false,
        rejoinTokens: new Map(),
        createdAt: Date.now(),
        status: 'in-game', // Immediately in-game
        gamePhase: 'dice-roll',
        diceRolls: new Map(),
        initialBuildOrder: [],
        currentInitialBuildIndex: 0,
        initialBuildRoundComplete: false,
        turnOrder: [],
        currentTurnIndex: 0,
        turnState: { diceRolled: false, actionsLocked: true, robberMovePending: false, roadsCardUsed: false },
        freeRoads: new Map(),
        turnNumber: 0,
        buildings: new Map(),
        topology: null,
        robber: { hexKey: null, placedBy: null },
        devCardHands: new Map(),
        knightCards: new Map(),
        largestArmy: { holderId: null, level: 0 },
        longestRoad: { holderId: null, level: 0 },
        winnerId: null,
        restartReady: new Set(),
        restarting: false,
        restartBlocked: false,
        playerVP: new Map(),
        playerResources: new Map(),
        isMatchmaking: true, // Flag to identify matchmaking games
        matchmakingReady: new Set(), // Track which players are ready
        matchmakingHandshakeDone: false // Стає true після того, як обидва гравці успішно підключились (rejoin)
    };
    room.topology = createServerTopology(room.gameState);
    room.rejoinTokens.set(player1.socketId, createRejoinToken());
    room.rejoinTokens.set(player2.socketId, createRejoinToken());

    rooms.set(roomCode, room);

    // Make both players join the room
    const socket1 = io.sockets.sockets.get(player1.socketId);
    const socket2 = io.sockets.sockets.get(player2.socketId);

    if (socket1) socket1.join(roomCode);
    if (socket2) socket2.join(roomCode);

    // Store matchmaking game info
    matchmakingGames.set(roomCode, {
        player1Id: player1.socketId,
        player2Id: player2.socketId
    });

    // Страхувальний таймер handshake: якщо за 2 хвилини жоден із гравців так і
    // не підключився до кімнати (rejoin) — закриваємо її. Раніше клієнт-хост мав
    // 15-секундний fallback, який стартував гру БЕЗ суперника, що ще підключався:
    // в одного вже була фаза кубиків, а інший стояв у вікні «Підключення».
    // Тепер гра стартує ЛИШЕ коли обидва ready, а «завислу» кімнату прибирає
    // цей серверний таймер (клієнти отримають room-closed і повернуться у меню).
    room.handshakeTimer = setTimeout(() => {
        const current = rooms.get(roomCode);
        if (!current || current.matchmakingHandshakeDone || current.status === 'game-over') return;
        console.log('[matchmaking] Handshake timeout, closing room', roomCode);
        closeRoomAutomatically(roomCode, 'Суперник не підключився до гри');
        matchmakingGames.delete(roomCode);
    }, 2 * 60 * 1000);

    console.log('[matchmaking] Game created:', roomCode, 'Players:', player1.playerName, '(red)', 'vs', player2.playerName, '(blue)');

    // Notify both players about the match
    const matchData = {
        roomCode,
        roomName: room.name,
        players: room.players,
        mapSeed: null // Will be set by host
    };

    if (socket1) {
        socket1.emit('matchmaking-found', {
            ...matchData,
            yourColor: 'red',
            rejoinToken: room.rejoinTokens.get(player1.socketId),
            opponent: { name: player2.playerName, color: 'blue', avatar: player2.avatar }
        });
    }
    if (socket2) {
        socket2.emit('matchmaking-found', {
            ...matchData,
            yourColor: 'blue',
            rejoinToken: room.rejoinTokens.get(player2.socketId),
            opponent: { name: player1.playerName, color: 'red', avatar: player1.avatar }
        });
    }
}

// ===== AUTO-CLEANUP: таймери відключення та прибиральник мертвих кімнат =====
// Якщо гравець відключився під час гри (збій мережі / закрив гру), у нього є
// 1 хвилина, щоб повернутися через rejoin-room. Якщо не повернувся:
//   - звичайний гравець -> катка автоматично завершується (кімната закривається);
//   - хозяїн -> кімната автоматично зникає.
// Явний вихід хозяїна кнопкою "Вийти" (leave-room) закриває кімнату миттєво.
// Тривалість таймера на повернення: 60 секунд за замовчуванням. Раніше було 3 хвилини.
// Можна перевизначити через env (наприклад, для тестів: DISCONNECT_GRACE_MS=3000).
const DISCONNECT_GRACE_MS = parseInt(process.env.DISCONNECT_GRACE_MS, 10) > 0
    ? parseInt(process.env.DISCONNECT_GRACE_MS, 10)
    : 60 * 1000;
const disconnectTimers = new Map(); // `${roomCode}:${socketId}` -> { timer, player }

function clearDisconnectTimer(roomCode, socketId) {
    const key = roomCode + ':' + socketId;
    const entry = disconnectTimers.get(key);
    if (entry) {
        clearTimeout(entry.timer);
        disconnectTimers.delete(key);
    }
}

function clearAllDisconnectTimersForRoom(roomCode) {
    const prefix = roomCode + ':';
    for (const [key, entry] of disconnectTimers) {
        if (key.startsWith(prefix)) {
            clearTimeout(entry.timer);
            disconnectTimers.delete(key);
        }
    }
}

function hasPendingDisconnectTimers(roomCode) {
    const prefix = roomCode + ':';
    for (const key of disconnectTimers.keys()) {
        if (key.startsWith(prefix)) return true;
    }
    return false;
}

// Закрити кімнату автоматично: повідомити всіх, видалити кімнату, оновити список
function closeRoomAutomatically(roomCode, message) {
    const room = rooms.get(roomCode);
    if (!room) return;
    console.log('[server] Auto-closing room ' + roomCode + ': ' + message);
    io.to(roomCode).emit('room-closed', { message });
    rooms.delete(roomCode);
    clearAllDisconnectTimersForRoom(roomCode);
    io.emit('rooms-list', getRoomsList());
}

// Запустити 1-хвилинний таймер на повернення для гравця, що відключився
function scheduleDisconnectTimeout(room, player, socketId) {
    const key = room.code + ':' + socketId;
    if (disconnectTimers.has(key)) return;
    const isHostLeaver = room.host === socketId;
    const graceSeconds = Math.round(DISCONNECT_GRACE_MS / 1000);
    const timer = setTimeout(() => {
        disconnectTimers.delete(key);
        const current = rooms.get(room.code);
        if (!current) return;
        // Перевіряємо, чи гравець досі відключений (не повернувся)
        const stillDisconnected = current.players.some(p => p.id === socketId && p.disconnected === true);
        if (!stillDisconnected) return; // повернувся – нічого не робимо

        if (current.status === 'game-over') {
            closeRoomAutomatically(room.code, 'Кімнату закрито: гравці покинули гру');
            return;
        }
        // Знаходимо гравців, які залишились у кімнаті (не відключені і не той, хто вийшов)
        const activePlayers = current.players.filter(p => p.id !== socketId && !p.disconnected);

        if (activePlayers.length === 1) {
            // 1v1 – перемагає той, хто залишився
            const winner = activePlayers[0];
            current.winnerId = winner.id;
            current.status = 'game-over';

            io.to(current.code).emit('game-over', {
                winnerId: winner.id,
                message: `Гравець ${winner.name} переміг, оскільки суперник не повернувся`,
                players: current.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
            });

            // Зупиняємо всі таймери для цієї кімнати
            clearAllDisconnectTimersForRoom(current.code);
            console.log(`[server] Game over by timeout: ${winner.name} wins (opponent ${player.name} disconnected)`);
        } else if (activePlayers.length > 1) {
            // Якщо більше 2 гравців – просто видаляємо відключеного гравця з кімнати
            const idx = current.players.findIndex(p => p.id === socketId);
            if (idx !== -1) {
                current.players.splice(idx, 1);
                io.to(current.code).emit('player-left', { playerId: socketId, players: current.players });
            }
            if (current.players.length === 0) {
                rooms.delete(current.code);
                clearAllDisconnectTimersForRoom(current.code);
            }
        } else {
            // Немає активних гравців – закриваємо кімнату
            closeRoomAutomatically(room.code, 'Кімнату закрито: усі гравці вийшли');
        }
    }, DISCONNECT_GRACE_MS);
    disconnectTimers.set(key, { timer, player });
}

// Перемістити ВСІ сліди гравця зі старого id на новий (reconnect / навігація між сторінками).
// Важливо: без цього залишаються "привиди" у devCardHands / knightCards / playerResources /
// playerVP, через які sync-и надсилають дані неіснуючого гравця.
function remapPlayerIdEverywhere(room, oldPlayerId, newPlayerId) {
    if (!oldPlayerId || oldPlayerId === newPlayerId) return;

    if (room.host === oldPlayerId) room.host = newPlayerId;
    const playerIndex = room.players.findIndex(p => p.id === oldPlayerId);
    if (playerIndex !== -1) {
        room.players[playerIndex].id = newPlayerId;
        room.players[playerIndex].disconnected = false;
    }

    if (Array.isArray(room.turnOrder)) {
        room.turnOrder = room.turnOrder.map(pid => pid === oldPlayerId ? newPlayerId : pid);
    }

    if (Array.isArray(room.initialBuildOrder)) {
        room.initialBuildOrder = room.initialBuildOrder.map(item =>
            item && item.playerId === oldPlayerId ? { ...item, playerId: newPlayerId } : item
        );
    }

    if (room.diceRolls instanceof Map && room.diceRolls.has(oldPlayerId)) {
        const roll = room.diceRolls.get(oldPlayerId);
        room.diceRolls.delete(oldPlayerId);
        room.diceRolls.set(newPlayerId, roll);
    }

    if (room.initialBuildProgress instanceof Map && room.initialBuildProgress.has(oldPlayerId)) {
        const progress = room.initialBuildProgress.get(oldPlayerId);
        room.initialBuildProgress.delete(oldPlayerId);
        room.initialBuildProgress.set(newPlayerId, progress);
    }

    if (room.buildings instanceof Map) {
        for (const [key, building] of room.buildings.entries()) {
            if (building && building.playerId === oldPlayerId) {
                room.buildings.set(key, { ...building, playerId: newPlayerId });
            }
        }
    }

    if (room.devCardHands instanceof Map && room.devCardHands.has(oldPlayerId)) {
        const hand = room.devCardHands.get(oldPlayerId);
        room.devCardHands.delete(oldPlayerId);
        room.devCardHands.set(newPlayerId, hand);
    }

    if (room.knightCards instanceof Map && room.knightCards.has(oldPlayerId)) {
        const cnt = room.knightCards.get(oldPlayerId);
        room.knightCards.delete(oldPlayerId);
        room.knightCards.set(newPlayerId, cnt);
    }

    if (room.playerResources instanceof Map && room.playerResources.has(oldPlayerId)) {
        const res = room.playerResources.get(oldPlayerId);
        room.playerResources.delete(oldPlayerId);
        room.playerResources.set(newPlayerId, res);
    }

    if (room.playerVP instanceof Map && room.playerVP.has(oldPlayerId)) {
        const vp = room.playerVP.get(oldPlayerId);
        room.playerVP.delete(oldPlayerId);
        room.playerVP.set(newPlayerId, vp);
    }
    if (room.rejoinTokens instanceof Map && room.rejoinTokens.has(oldPlayerId)) {
        room.rejoinTokens.delete(oldPlayerId);
    }

    // Розбійник: placedBy бере участь у виробництві — ресурси пограбованого
    // гекса йдуть саме тому, хто поставив розбійника. Без ремапу після rejoin
    // placedBy залишався на СТАРОМУ socket-id, якого вже немає серед актуальних
    // гравців => у циклі виробництва resourceGains.has(placedBy) = false, і
    // ресурс пограбованого гекса тихо зникав («розбійник не працює: хто поставив
    // фігурку — ресурс не отримав»).
    if (room.robber && room.robber.placedBy === oldPlayerId) {
        room.robber.placedBy = newPlayerId;
    }
}

// Прибрати записи "привидів" — ключі, що не відповідають жодному гравцю кімнати
function pruneGhostPlayerEntries(room) {
    const ids = new Set(room.players.map(p => p.id));
    for (const mapName of ['devCardHands', 'knightCards', 'playerResources', 'playerVP']) {
        const m = room[mapName];
        if (!(m instanceof Map)) continue;
        for (const key of Array.from(m.keys())) {
            if (!ids.has(key)) m.delete(key);
        }
    }
    if (Array.isArray(room.turnOrder)) {
        room.turnOrder = room.turnOrder.filter(pid => ids.has(pid));
    }
}

// Страховка: раз на 30 с підчищаемо кімнати, де ВСІ гравці відключилися, але
// з якоїсь причини таймери не спрацювали (наприклад, подія disconnect загубилася).
// Кімнати з активними таймерами очікування не чіпаємо — вони закриються самі.
const ROOM_REAPER_INTERVAL_MS = 30 * 1000;
setInterval(() => {
    rooms.forEach((room, code) => {
        const everyoneGone = room.players.length === 0 || room.players.every(p => p.disconnected);
        if (everyoneGone && !hasPendingDisconnectTimers(code)) {
            closeRoomAutomatically(code, 'Кімнату закрито: гравців немає в мережі');
        }
    });
}, ROOM_REAPER_INTERVAL_MS);

// ===== ACCOUNTS DB (проста JSON-файлова база даних акаунтів) =====
// Зберігається у файлі accounts.json у корені проєкту.
// Сервер працює постійно, тому реєстрація/вхід доступні будь-коли.
// Акаунти зберігаються виключно в MongoDB Atlas (змінна MONGODB_URI).
// Локальний JSON-файл accounts.json більше не використовується.

// Унікальний ID гравця для акаунта
function generateAccountId() {
    return 'p_' + crypto.randomBytes(8).toString('hex');
}
// ===== ХЕШУВАННЯ ПАРОЛІВ (scrypt) =====
// Паролі НІКОЛИ не зберігаються у відкритому вигляді. Замість цього зберігається
// рядок формату "scrypt$<salt-hex>$<hash-hex>". Для кожного пароля генерується
// власна випадкова сіль, тому однакові паролі дають різні хеші.
const SCRYPT_KEYLEN = 64; // довжина похідного ключа в байтах

// Чи збережений пароль вже є scrypt-хешем (а не легасі-відкритим текстом)
function isHashedPassword(stored) {
    return typeof stored === 'string' && stored.startsWith('scrypt$');
}

// Хешує пароль: випадкова сіль + scrypt (памʼяттєстійка KDF, розрахована саме на паролі)
function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN).toString('hex');
    return 'scrypt$' + salt + '$' + hash;
}

// Перевіряє введений проти збереженого. Підтримує і легасі-паролі у відкритому
// вигляді (щоб старі акаунти могли увійти до міграції), і scrypt-хеші.
// Порівняння хешів — через timingSafeEqual (захист від timing-атак).
function verifyPassword(password, stored) {
    if (typeof stored !== 'string') return false;
    if (!isHashedPassword(stored)) {
        // Легасі: пароль ще збережений відкритим текстом (до міграції)
        return stored === String(password);
    }
    try {
        const parts = stored.split('$');
        if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
        const [, salt, expectedHex] = parts;
        const expected = Buffer.from(expectedHex, 'hex');
        const actual = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN);
        return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
    } catch (e) {
        console.error('[auth] Password verification error:', e.message);
        return false;
    }
}

// Одноразова міграція локального JSON-сховища: відкриті паролі -> scrypt-хеші




// Генератор випадкового ніка для нового акаунта.
// При реєстрації гравець вводить ТІЛЬКИ логін і пароль; нік генерується сам,
// а гравець може змінити його згодом через вікно профілю (auth-change-nick).
async function generateRandomNick() {
    const letters = 'abcdefghijklmnopqrstuvwxyz';
    const digits = '0123456789';
    // Ніки унікальні (вони є ключем у списках друзів), тому перевіряємо зайнятість
    for (let attempt = 0; attempt < 20; attempt++) {
        let nick = '';
        const letterCount = 6 + Math.floor(Math.random() * 3);
        for (let i = 0; i < letterCount; i++) {
            nick += letters[Math.floor(Math.random() * letters.length)];
        }
        const digitCount = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < digitCount; i++) {
            nick += digits[Math.floor(Math.random() * digits.length)];
        }
        if (!(await accountsCollection?.findOne({ nick }))) return nick;
    }
    return 'player' + Date.now().toString(36);
}

// ===== MONGODB ATLAS (постійне хмарне сховище акаунтів) =====
// Акаунти зберігаються виключно в MongoDB Atlas (змінна MONGODB_URI).
const MONGODB_URI = process.env.MONGODB_URI || '';
let accountsCollection = null; // колекція MongoDB, якщо підключено

async function initAccountsStorage() {
    if (!MONGODB_URI) return;
    try {
        const { MongoClient } = require('mongodb');
        const client = new MongoClient(MONGODB_URI);
        await client.connect();
        accountsCollection = client.db('colonization').collection('accounts');
        console.log('[auth] Connected to MongoDB Atlas - accounts are stored PERMANENTLY');
        // Одноразова конвертація старих масивів друзів/запитів (айді) у ніки
        const all = await accountsCollection.find({}).toArray();
        for (const account of all) {
            if (account && account.id && Array.isArray(account.sessionTokens)) {
                for (const tokenHash of account.sessionTokens) {
                    if (typeof tokenHash === 'string' && /^[a-f0-9]{64}$/.test(tokenHash)) {
                        accountSessions.set(tokenHash, account.id);
                    }
                }
            }
        }
        const idToNick = new Map();
        all.forEach(a => { if (a && a.id && a.nick) idToNick.set(a.id, a.nick); });
        for (const a of all) {
            const conv = (arr) => (Array.isArray(arr) ? arr : []).map(v => idToNick.get(v) || v);
            const f = conv(a.friends);
            const r = conv(a.requests);
            if (JSON.stringify(f) !== JSON.stringify(a.friends) || JSON.stringify(r) !== JSON.stringify(a.requests)) {
                await accountsCollection.updateOne({ id: a.id }, { $set: { friends: f, requests: r } });
                console.log('[friends] Migrated to nicks:', a.login);
            }
        }
        // Одноразова міграція БД: паролі у відкритому вигляді -> scrypt-хеші
        for (const a of all) {
            if (
                a && typeof a.password === 'string' &&
                a.password.length > 0 && !isHashedPassword(a.password)
            ) {
                await accountsCollection.updateOne({ id: a.id }, { $set: { password: hashPassword(a.password) } });
                console.log('[auth] Hashed legacy plaintext password for:', a.login);
            }
        }
        // Унікальний індекс: email (потрібен для відновлення пароля). Sparse — бо поле є не в всіх.
        try { await accountsCollection.createIndex({ email: 1 }, { unique: true, sparse: true }); } catch (_) {}
    } catch (e) {
        console.error('[auth] MongoDB connection FAILED, falling back to local JSON:', e.message);
        accountsCollection = null;
    }
}

initAccountsStorage();

// ===== SMTP (надсилання листів) — використовується для відновлення пароля =====
// Налаштування через env-змінні на Render (підходить будь-який SMTP-провайдер:
// Brevo, SendGrid, Gmail з app-password тощо). Якщо не налаштовано — сервер
// працює у DEV-режимі: код відновлення пишеться в консоль сервера.
const SMTP_HOST = process.env.SMTP_HOST || '';
const SMTP_PORT = parseInt(process.env.SMTP_PORT || '587', 10);
const SMTP_USER = process.env.SMTP_USER || '';
const SMTP_PASS = process.env.SMTP_PASS || '';
const MAIL_FROM = process.env.MAIL_FROM || ('Colonization <' + (SMTP_USER || 'noreply@colonization.game') + '>');
// Рекомендований спосіб для Render free: надсилання через HTTPS-API Brevo (порт 443,
// який Render гарантовано дозволяє). SMTP-порти (587/465) на free-тарифі Render можуть
// блокуватися (звідси "Connection timeout"). BREVO_API_KEY береться в Brevo:
// SMTP & API -> API Keys -> Generate new API key (v3).
const BREVO_API_KEY = process.env.BREVO_API_KEY || '';

function parseMailFrom(value) {
    // "Name <email>"
    const m = String(value || '').match(/^([^<]*)<([^>]*)>$/);
    if (m) return { name: m[1].trim() || 'Colonization', email: m[2].trim() };
    return { name: '', email: String(value || '') };
}

// ===== ВІДНОВЛЕННЯ ПАРОЛЯ: одноразові коди й токени =====
// passwordResets: email -> { codeHash (sha256), expiresAt, attempts, lastSentAt, login }
// resetTokens: одноразовий токен (видається після правильного коду) -> { email, expiresAt }
const passwordResets = new Map();
const resetTokens = new Map();
const RESET_CODE_TTL_MS = 10 * 60 * 1000;      // код живе 10 хвилин
const RESET_RESEND_COOLDOWN_MS = 60 * 1000;    // повторна відправка не частіше ніж раз на хвилину
const RESET_MAX_ATTEMPTS = 5;                  // максимум спроб вводу коду
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;     // токен на зміну пароля живе 15 хвилин

function normalizeEmail(v) {
    return String(v || '').trim().toLowerCase();
}

function isValidEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || ''));
}

function generateResetCode() {
    // 6-значний числовий код
    return String(crypto.randomInt(100000, 1000000));
}

function hashResetCode(code) {
    // Код зберігаємо лише як хеш: навіть витік памʼяті не дає готових кодів
    return crypto.createHash('sha256').update('colonization-reset:' + String(code)).digest('hex');
}

function safeEqualStr(a, b) {
    const ba = Buffer.from(String(a));
    const bb = Buffer.from(String(b));
    return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

let smtpTransport = null;
function getSmtpTransport() {
    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
    if (!smtpTransport) {
        // Ліниве підключення nodemailer: пакет потрібен лише коли SMTP налаштовано
        const nodemailer = require('nodemailer');
        smtpTransport = nodemailer.createTransport({
            host: SMTP_HOST,
            port: SMTP_PORT,
            secure: SMTP_PORT === 465,
            auth: { user: SMTP_USER, pass: SMTP_PASS },
            // Щоб повільний/недоступний SMTP не підвішував запити гри
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 15000
        });
    }
    return smtpTransport;
}

async function sendResetCodeEmail(toEmail, code) {
    const subject = 'Colonization — код підтвердження';
    const text = 'Ви запросили відновлення пароля в грі Colonization.\n\n'
        + 'Код підтвердження: ' + code + '\n';

    // Читаємо текстури як base64 для вбудування в лист
    // Шукаємо файли в кілька можливих місць (локально і на Render)
    const candidates = [
        path.join(__dirname, '..', '..', 'assets'),          // корень проєкту (корінь git)
        path.join(__dirname, '..', 'assets'),                // src/assets
        path.join(process.cwd(), 'assets'),                  // поточна робоча директорія
        path.join(process.cwd(), '..', 'assets')             // вище за поточну
    ];
    const assetsRoot = candidates.find(d => fs.existsSync(path.join(d, 'textures', 'menu', 'game-title.png'))) || candidates[0];

    const titlePath = path.join(assetsRoot, 'textures', 'menu', 'game-title.png');
    const woodPath = path.join(assetsRoot, 'textures', 'menu', 'ecdd628b-f01f-4f17-89c9-8748d9ff842a.png');
    const ruslanPath = path.join(assetsRoot, 'fonts', 'RuslanDisplay-Regular.ttf');

    console.log('[reset-email] assetsRoot:', assetsRoot);
    console.log('[reset-email] title exists:', fs.existsSync(titlePath));
    console.log('[reset-email] wood exists:', fs.existsSync(woodPath));
    console.log('[reset-email] ruslan exists:', fs.existsSync(ruslanPath));

    let titleBase64 = '', woodBase64 = '', ruslanBase64 = '';
    try { titleBase64 = fs.readFileSync(titlePath).toString('base64'); } catch (_) {}
    try { woodBase64 = fs.readFileSync(woodPath).toString('base64'); } catch (_) {}
    try { ruslanBase64 = fs.readFileSync(ruslanPath).toString('base64'); } catch (_) {}

    const titleSrc = titleBase64 ? 'data:image/png;base64,' + titleBase64 : '';
    const woodSrc = woodBase64 ? 'data:image/png;base64,' + woodBase64 : '';
    const ruslanSrc = ruslanBase64 ? 'data:font/truetype;charset=utf-8;base64,' + ruslanBase64 : '';

    const html = '<!DOCTYPE html><html><head><meta charset="utf-8">'
        + (ruslanSrc ? '<style>@font-face{font-family:"Ruslan Display";src:url("' + ruslanSrc + '") format("truetype");font-weight:400;}</style>' : '')
        + '</head><body style="margin:0;padding:0;background:' + (woodSrc ? 'url("' + woodSrc + '")' : '#5d4037') + ';background-size:cover;font-family:\'Ruslan Display\',Segoe UI,Arial,sans-serif;color:#f7f0dc;text-align:center;">'
        + '<div style="max-width:600px;margin:40px auto;padding:30px;border-radius:16px;box-shadow:0 8px 24px rgba(0,0,0,0.5);">'
        + (titleSrc ? '<img src="' + titleSrc + '" style="width:260px;height:auto;margin-bottom:20px;display:block;margin-left:auto;margin-right:auto;">' : '<h1 style="font-family:\'Ruslan Display\',serif;color:#f39c12;letter-spacing:3px;margin:0 0 14px;">COLONIZATION</h1>')
        + '<p style="margin:0 0 20px;font-size:18px;">Ви запросили відновлення пароля.<br>Ваш код підтвердження:</p>'
        + '<div style="font-size:34px;font-weight:bold;letter-spacing:10px;color:#f1c40f;background:rgba(31,31,61,0.85);display:inline-block;padding:14px 26px;border-radius:12px;border:2px solid rgba(243,156,18,0.6);">' + code + '</div>'
        + '</div></body></html>';

    // --- Пріоритет 1: HTTPS-API Brevo (порт 443, працює з Render free) ---
    if (BREVO_API_KEY) {
        const sender = parseMailFrom(MAIL_FROM);
        const controller = new AbortController();
        const abortTimer = setTimeout(() => controller.abort(), 15000);
        try {
            const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
                method: 'POST',
                headers: {
                    'api-key': BREVO_API_KEY,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    sender: { name: sender.name || 'Colonization', email: sender.email || 'noreply@colonization.game' },
                    to: [{ email: toEmail }],
                    subject,
                    textContent: text,
                    htmlContent: html
                }),
                signal: controller.signal
            });
            clearTimeout(abortTimer);
            if (!resp.ok) {
                const bodyText = await resp.text().catch(() => '');
                throw new Error('Brevo API HTTP ' + resp.status + ': ' + bodyText.slice(0, 300));
            }
            console.log('[reset] Reset email sent via Brevo API to:', toEmail);
            return { sent: true };
        } catch (e) {
            clearTimeout(abortTimer);
            console.error('[reset] Brevo API error:', e.name || '', e.message);
            throw e; // поверне клієнту "Не вдалося надіслати"
        }
    }

    // --- Пріоритет 2: SMTP (nodemailer) ---
    const transport = getSmtpTransport();
    if (!transport) {
        // DEV-режим: жодного провайдера не налаштовано — код у консоль сервера
        console.log('[reset] No mail provider (SMTP/Brevo) configured. Reset code for ' + toEmail + ': ' + code);
        return { sent: false };
    }
    const sendPromise = transport.sendMail({ from: MAIL_FROM, to: toEmail, subject, text, html });
    const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('SMTP timeout')), 15000);
    });
    try {
        await Promise.race([sendPromise, timeoutPromise]);
        console.log('[reset] Reset email sent via SMTP to:', toEmail);
        return { sent: true };
    } catch (e) {
        console.error('[reset] SMTP error:', e.name || '', e.message);
        throw e;
    }
}

// Періодичне прибирання протермінованих кодів/токенів (щоб Map не ріс безмежно)
setInterval(() => {
    const now = Date.now();
    for (const [k, v] of passwordResets) if (now > v.expiresAt) passwordResets.delete(k);
    for (const [k, v] of resetTokens) if (now > v.expiresAt) resetTokens.delete(k);
}, 5 * 60 * 1000).unref();

// Пошук акаунта за email (MongoDB Atlas)
async function findAccountByEmail(email) {
    const norm = String(email || '').toLowerCase();
    if (!norm) return null;
    if (!accountsCollection) return null;
    return accountsCollection.findOne({ email: norm });
}
function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
}

// Create dev card deck (same composition as client-side)
function createDevCardDeck() {
    const deck = [];
    for (let i = 0; i < 14; i++) deck.push({ type: 'knight', id: 'knight_' + i });
    for (let i = 0; i < 2; i++) deck.push({ type: 'plenty', id: 'plenty_' + i });
    for (let i = 0; i < 2; i++) deck.push({ type: 'monopoly', id: 'monopoly_' + i });
    for (let i = 0; i < 2; i++) deck.push({ type: 'roads', id: 'roads_' + i });
    deck.push({ type: 'vp_market', id: 'vp_market' },
        { type: 'vp_library', id: 'vp_library' },
        { type: 'vp_cathedral', id: 'vp_cathedral' },
        { type: 'vp_townhall', id: 'vp_townhall' },
        { type: 'vp_university', id: 'vp_university' });
    
    // Shuffle deck
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    
    return deck;
}

// ===== PRESENCE (хто зараз в мережі / у грі) =====
const presenceBySocket = new Map(); // socketId -> { playerId, inGame }
const socketsByPlayer = new Map();  // playerId -> Set<socketId>

function hashAccountSession(sessionToken) {
    return crypto.createHash('sha256').update(sessionToken).digest('hex');
}

async function createAccountSession(accountId) {
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashAccountSession(sessionToken);
    const result = await accountsCollection.updateOne(
        { id: accountId },
        { $addToSet: { sessionTokens: tokenHash } }
    );
    if (!result.matchedCount) throw new Error('Account not found while creating session');
    accountSessions.set(tokenHash, accountId);
    return sessionToken;
}

function getAuthenticatedAccountId(socket, sessionToken) {
    if (typeof sessionToken !== 'string' || !/^[a-f0-9]{64}$/.test(sessionToken)) return null;
    const accountId = accountSessions.get(hashAccountSession(sessionToken));
    if (!accountId) return null;
    socket.data.accountId = accountId;
    return accountId;
}

// ===== FRIENDS: робота з ніками =====
// Друзі та запити зберігаються в БД як НІКИ (а не айді), тому:
// 1) ніки унікальні (генератор + перевірка при зміні ніка);
// 2) при зміні ніка він оновлюється у списках друзів/запитів інших гравців;
// 3) для статусу онлайн нік резолвиться назад в акаунт.
async function findAccountByNick(nick) {
    if (!accountsCollection) return null;
    return accountsCollection.findOne({ nick });
}
async function friendOnlineState(friendNick) {
    const acc = await findAccountByNick(friendNick);
    if (!acc || !acc.id) return 'offline';
    const set = socketsByPlayer.get(acc.id);
    if (!set || !set.size) return 'offline';
    for (const sid of set) {
        const info = presenceBySocket.get(sid);
        if (info && info.inGame) return 'ingame';
    }
    return 'online';
}

// ===== HELPER FUNCTIONS FOR SERVER-SIDE VALIDATION =====
// Check if vertex (settlement/city) belongs to player
function isMyServerVertex(vertexKey, playerId, room) {
    const bld = room.buildings.get(vertexKey);
    return bld && bld.playerId === playerId;
}

// Check if edge is connected to player's existing network (own settlements or roads)
function isEdgeConnectedServer(edgeKey, playerId, room) {
    if (!room.topology) return true;
    const edgeMap = new Map(room.topology.edges);
    const edge = edgeMap.get(edgeKey);
    if (!edge) return false;
    
    const va = edge.va;
    const vb = edge.vb;

    // ========== ДОДАЙТЕ ЦЕЙ БЛОК ==========
    // Знаходимо ключі вершин за їх координатами
    const vertexMap = new Map(room.topology.vertices);
    // Знаходимо ключі вершин за їх координатами з допуском 0.001
    let vkA = null, vkB = null;
    for (const [vk, vData] of vertexMap) {
        if (Math.abs(vData.pos.x - va.x) < 0.001 && Math.abs(vData.pos.y - va.y) < 0.001) vkA = vk;
        if (Math.abs(vData.pos.x - vb.x) < 0.001 && Math.abs(vData.pos.y - vb.y) < 0.001) vkB = vk;
    }
    // ======================================

    // Cannot place a road on an edge that borders an OPPONENT settlement
    if (vkA && room.buildings.has(vkA) && room.buildings.get(vkA).playerId !== playerId) return false;
    if (vkB && room.buildings.has(vkB) && room.buildings.get(vkB).playerId !== playerId) return false;

    // NEW: Cannot place a road on an edge that is adjacent to an OPPONENT's road
    for (const [ek2, bld] of room.buildings) {
        if (bld.type !== 'road' || bld.playerId === playerId) continue;
        const edge2 = edgeMap.get(ek2);
        if (!edge2) continue;
        
        const round3 = (n) => Math.round(n * 1000);
        if ((round3(edge2.va.x) === round3(va.x) && round3(edge2.va.y) === round3(va.y)) ||
            (round3(edge2.va.x) === round3(vb.x) && round3(edge2.va.y) === round3(vb.y)) ||
            (round3(edge2.vb.x) === round3(va.x) && round3(edge2.vb.y) === round3(va.y)) ||
            (round3(edge2.vb.x) === round3(vb.x) && round3(edge2.vb.y) === round3(vb.y))) {
            return false;
        }
    }

    if (vkA && isMyServerVertex(vkA, playerId, room)) return true;
    if (vkB && isMyServerVertex(vkB, playerId, room)) return true;
    
    for (const [ek2, bld] of room.buildings) {
        if (bld.type !== 'road' || bld.playerId !== playerId) continue;
        const edge2 = edgeMap.get(ek2);
        if (!edge2) continue;
        
        // Use rounding to avoid floating point precision issues
        const round3 = (n) => Math.round(n * 1000);
        if ((round3(edge2.va.x) === round3(va.x) && round3(edge2.va.y) === round3(va.y)) ||
            (round3(edge2.va.x) === round3(vb.x) && round3(edge2.va.y) === round3(vb.y)) ||
            (round3(edge2.vb.x) === round3(va.x) && round3(edge2.vb.y) === round3(va.y)) ||
            (round3(edge2.vb.x) === round3(vb.x) && round3(edge2.vb.y) === round3(vb.y))) {
            return true;
        }
    }
    return false;
}

// Check if settlement can be placed (not within 2 edges of OTHER players' buildings)
function canPlaceSettlementServer(vertexKey, playerId, room) {
    if (!room.topology) return true;
    const vertexMap = new Map(room.topology.vertices);
    const vData = vertexMap.get(vertexKey);
    if (!vData) return false;

    const neighborKeys = [];
    const edgeMap = new Map(room.topology.edges);
    for (const [ek, edge] of edgeMap) {
        // ===== ДОДАЙТЕ ЦІ ДВА РЯДКИ =====
        if (!edge.va || !edge.vb) continue; // Пропускаємо ребро, якщо немає координат
        // ==================================

        // Use rounding to avoid floating point precision issues
        const round3 = (n) => Math.round(n * 1000);
        if ((round3(edge.va.x) === round3(vData.pos.x) && round3(edge.va.y) === round3(vData.pos.y)) ||
            (round3(edge.vb.x) === round3(vData.pos.x) && round3(edge.vb.y) === round3(vData.pos.y))) {
            const target = (round3(edge.va.x) === round3(vData.pos.x) && round3(edge.va.y) === round3(vData.pos.y)) ? edge.vb : edge.va;
            for (const [vk2, v2] of vertexMap) {
                if (round3(v2.pos.x) === round3(target.x) && round3(v2.pos.y) === round3(target.y)) neighborKeys.push(vk2);
            }
        }
    }

    for (const [vk2, bld] of room.buildings) {
        if (bld.type === 'settlement' || bld.type === 'city') {
            if (vk2 === vertexKey) return false;
            if (neighborKeys.includes(vk2)) {
                return false;
            }
        }
    }
    // Check if vertex is already occupied by ANY player
    if (room.buildings.has(vertexKey)) return false;
    return true;
}

function isVertexConnectedServer(vertexKey, playerId, room) {
    if (!room.topology) return false;
    const vertex = room.topology.vertices.get(vertexKey);
    if (!vertex || !vertex.pos) return false;
    const round3 = value => Math.round(value * 1000);
    for (const [edgeKey, edge] of room.topology.edges) {
        if (!edge || !edge.va || !edge.vb) continue;
        const touchesVertex = [edge.va, edge.vb].some(point =>
            round3(point.x) === round3(vertex.pos.x) && round3(point.y) === round3(vertex.pos.y)
        );
        if (!touchesVertex) continue;
        const road = room.buildings.get(edgeKey);
        if (road && road.type === 'road' && road.playerId === playerId) return true;
    }
    return false;
}
// ===== END HELPER FUNCTIONS =====

// Helper: get buildings array for sending to clients
function getBuildingsArray(room) {
    return Array.from(room.buildings.entries()).map(([key, val]) => ({key, ...val}));
}

// Helper: sync buildings to all players in room
function syncBuildingsToRoom(roomCode, room) {
    const buildingsData = getBuildingsArray(room);
    io.to(roomCode).emit('sync-buildings', { buildings: buildingsData });
    return buildingsData;
}

const RESOURCE_TYPES = ['wood', 'brick', 'geese', 'water', 'stone'];
const HEX_DIRECTIONS = [
    { q: 0, r: -1, s: 1 },
    { q: -1, r: 0, s: 1 },
    { q: -1, r: 1, s: 0 },
    { q: 0, r: 1, s: -1 },
    { q: 1, r: 0, s: -1 },
    { q: 1, r: -1, s: 0 }
];

function createServerTopology(mapData) {
    if (!mapData || !mapData.center || !Array.isArray(mapData.ring1) ||
        !Array.isArray(mapData.ring2) || !Array.isArray(mapData.ring3)) return null;
    const hexes = [mapData.center, ...mapData.ring1, ...mapData.ring2, ...mapData.ring3];
    if (hexes.some(hex => !hex || ![hex.q, hex.r, hex.s].every(Number.isInteger) ||
        hex.q + hex.r + hex.s !== 0)) return null;

    const hexKey = hex => `${hex.q},${hex.r},${hex.s}`;
    const hexKeys = hexes.map(hexKey);
    const hexSet = new Set(hexKeys);
    if (hexSet.size !== hexKeys.length) return null;
    const edges = new Map();
    const vertices = new Map();
    for (const hex of hexes) {
        const centerX = Math.sqrt(3) * hex.q + Math.sqrt(3) / 2 * hex.r;
        const centerY = 1.5 * hex.r;
        const corners = Array.from({ length: 6 }, (_, i) => {
            const angle = Math.PI / 180 * (60 * i - 30);
            return { x: (centerX + Math.cos(angle)) * 40, y: (centerY + Math.sin(angle)) * 40 };
        });

        for (let i = 0; i < 6; i++) {
            const unitX = centerX + Math.cos(Math.PI / 180 * (60 * i - 30));
            const unitY = centerY + Math.sin(Math.PI / 180 * (60 * i - 30));
            const vertexKey = `${Math.round(unitX * 1000)},${Math.round(unitY * 1000)}`;
            if (!vertices.has(vertexKey)) vertices.set(vertexKey, { hexes: [], pos: corners[i] });
            const vertex = vertices.get(vertexKey);
            if (!vertex.hexes.some(adjacent => hexKey(adjacent) === hexKey(hex))) vertex.hexes.push(hex);

            const direction = HEX_DIRECTIONS[(6 - i) % 6];
            const neighbor = { q: hex.q + direction.q, r: hex.r + direction.r, s: hex.s + direction.s };
            if (!hexSet.has(hexKey(neighbor))) continue;
            const neighborKey = hexKey(neighbor);
            const firstKey = hexKey(hex);
            const key = firstKey < neighborKey ? `${firstKey}|${neighborKey}` : `${neighborKey}|${firstKey}`;
            if (!edges.has(key)) {
                edges.set(key, {
                    hex1: hex,
                    hex2: neighbor,
                    cx: (corners[i].x + corners[(i + 1) % 6].x) / 2,
                    cy: (corners[i].y + corners[(i + 1) % 6].y) / 2,
                    va: corners[i],
                    vb: corners[(i + 1) % 6]
                });
            }
        }
    }
    return { edges, vertices };
}

function shuffleServerValues(values) {
    const shuffled = values.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = crypto.randomInt(i + 1);
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

function generateServerHexRing(radius) {
    if (radius === 0) return [{ q: 0, r: 0, s: 0 }];
    const directions = [
        { q: 0, r: -1, s: 1 }, { q: -1, r: 0, s: 1 },
        { q: -1, r: 1, s: 0 }, { q: 0, r: 1, s: -1 },
        { q: 1, r: 0, s: -1 }, { q: 1, r: -1, s: 0 }
    ];
    const hexes = [];
    let current = { q: radius, r: 0, s: -radius };
    for (const direction of directions) {
        for (let step = 0; step < radius; step++) {
            hexes.push({ ...current });
            current = {
                q: current.q + direction.q,
                r: current.r + direction.r,
                s: current.s + direction.s
            };
        }
    }
    return hexes;
}

function generateServerMap() {
    const center = { q: 0, r: 0, s: 0 };
    const ring1 = generateServerHexRing(1);
    const ring2 = generateServerHexRing(2);
    const ring3 = generateServerHexRing(3);
    const land = [...ring1, ...ring2];
    const hexKey = hex => `${hex.q},${hex.r},${hex.s}`;
    const landKeys = new Set(land.map(hexKey));
    const neighbors = hex => HEX_DIRECTIONS.map(direction => ({
        q: hex.q + direction.q,
        r: hex.r + direction.r,
        s: hex.s + direction.s
    }));
    const orderedLand = land.slice().sort((a, b) =>
        neighbors(b).filter(hex => landKeys.has(hexKey(hex))).length -
        neighbors(a).filter(hex => landKeys.has(hexKey(hex))).length
    );

    const resources = { [hexKey(center)]: 'desert' };
    const resourceCounts = { wood: 4, brick: 3, geese: 4, water: 4, stone: 3 };
    const assignedResources = new Map();
    function placeResources(index) {
        if (index === orderedLand.length) return true;
        const hex = orderedLand[index];
        const key = hexKey(hex);
        const adjacentResources = neighbors(hex).map(hexKey).map(adjacent => assignedResources.get(adjacent));
        for (const resource of shuffleServerValues(Object.keys(resourceCounts))) {
            if (resourceCounts[resource] === 0 || adjacentResources.includes(resource)) continue;
            resourceCounts[resource]--;
            assignedResources.set(key, resource);
            if (placeResources(index + 1)) return true;
            assignedResources.delete(key);
            resourceCounts[resource]++;
        }
        return false;
    }
    if (!placeResources(0)) throw new Error('Unable to generate a legal resource distribution');
    for (const [key, resource] of assignedResources) resources[key] = resource;

    const numberCounts = { 2: 1, 3: 2, 4: 2, 5: 2, 6: 2, 8: 2, 9: 2, 10: 2, 11: 2, 12: 1 };
    const assignedNumbers = new Map();
    const usedResourceNumbers = new Set();
    function placeNumbers(index) {
        if (index === orderedLand.length) return true;
        const hex = orderedLand[index];
        const key = hexKey(hex);
        const resource = assignedResources.get(key);
        const adjacentNumbers = neighbors(hex).map(hexKey).map(adjacent => assignedNumbers.get(adjacent));
        for (const number of shuffleServerValues(Object.keys(numberCounts).map(Number))) {
            const pair = `${number}:${resource}`;
            if (numberCounts[number] === 0 || adjacentNumbers.includes(number) || usedResourceNumbers.has(pair)) continue;
            numberCounts[number]--;
            assignedNumbers.set(key, number);
            usedResourceNumbers.add(pair);
            if (placeNumbers(index + 1)) return true;
            assignedNumbers.delete(key);
            usedResourceNumbers.delete(pair);
            numberCounts[number]++;
        }
        return false;
    }
    if (!placeNumbers(0)) throw new Error('Unable to generate a legal number distribution');
    const numbers = Object.fromEntries(assignedNumbers);

    const ocean = {};
    const offset = crypto.randomInt(ring3.length);
    const orderedOcean = ring3.map((_, index) => ring3[(index + offset) % ring3.length]);
    const portCount = Math.ceil(orderedOcean.length / 2);
    const portResources = shuffleServerValues(['wood', 'brick', 'geese', 'water', 'stone']);
    let resourcePortIndex = 0;
    let placedPortCount = 0;
    for (let index = 0; index < orderedOcean.length; index++) {
        const hex = orderedOcean[index];
        const key = hexKey(hex);
        if (index % 2 !== 0) {
            ocean[key] = { type: 'ocean', resource: null, landEdges: [], portCorners: null };
            continue;
        }
        const adjacentLandEdges = neighbors(hex)
            .map((neighbor, neighborIndex) => landKeys.has(hexKey(neighbor)) ? (6 - neighborIndex) % 6 : -1)
            .filter(edge => edge !== -1);
        const touchesLand = Array.from({ length: 6 }, (_, corner) =>
            adjacentLandEdges.includes((corner + 5) % 6) || adjacentLandEdges.includes(corner)
        );
        let portCorners = null;
        for (let corner = 0; corner < 6; corner++) {
            const nextCorner = (corner + 1) % 6;
            if (touchesLand[corner] && touchesLand[nextCorner]) {
                portCorners = [corner, nextCorner];
                break;
            }
        }
        if (!portCorners) {
            ocean[key] = { type: 'ocean', resource: null, landEdges: [], portCorners: null };
            continue;
        }
        let type = placedPortCount % 2 === 0 ? 'port3' : 'port2';
        if (placedPortCount === portCount - 1) type = 'port2';
        const resource = type === 'port2' ? portResources[resourcePortIndex++ % portResources.length] : null;
        ocean[key] = { type, resource, landEdges: adjacentLandEdges, portCorners };
        placedPortCount++;
    }

    return { center, ring1, ring2, ring3, resources, numbers, ocean };
}

function syncResourcesToRoom(roomCode, room) {
    const resources = {};
    for (const [playerId, playerResources] of room.playerResources || []) {
        resources[playerId] = { ...playerResources };
    }
    io.to(roomCode).emit('resources-synced', { resources });
}

function syncDevCardsToSocket(socket, room) {
    const hand = room.devCardHands && room.devCardHands.get(socket.id);
    socket.emit('sync-dev-cards', {
        devCardHands: { [socket.id]: Array.isArray(hand) ? hand : [] }
    });
}

function syncDevCardsPrivately(room) {
    for (const player of room.players) {
        const socket = io.sockets.sockets.get(player.id);
        if (socket) syncDevCardsToSocket(socket, room);
    }
}

function emitActionError(socket, room, message) {
    const playerResources = room.playerResources && room.playerResources.get(socket.id);
    const devCardHand = room.devCardHands && room.devCardHands.get(socket.id);
    socket.emit('action-error', {
        message,
        playerResources: playerResources ? { ...playerResources } : null,
        devCardHand: Array.isArray(devCardHand) ? devCardHand : null,
        robber: room.robber || null
    });
}

function getBestTradeRatioServer(room, playerId, resource) {
    let hasAnyPort = false;
    let hasResourcePort = false;
    const ocean = room.gameState && room.gameState.ocean;
    if (!ocean || !room.topology || !room.topology.vertices) return 4;

    for (const [hexKey, port] of Object.entries(ocean)) {
        if (!port || (port.type !== 'port3' && port.type !== 'port2')) continue;
        const [q, r, s] = hexKey.split(',').map(Number);
        if (![q, r, s].every(Number.isFinite) || !Array.isArray(port.portCorners)) continue;
        const centerX = Math.sqrt(3) * q + Math.sqrt(3) / 2 * r;
        const centerY = 1.5 * r;

        for (const cornerIndex of port.portCorners) {
            if (!Number.isInteger(cornerIndex) || cornerIndex < 0 || cornerIndex > 5) continue;
            const angle = Math.PI / 180 * (60 * cornerIndex - 30);
            const vertexKey = Math.round((centerX + Math.cos(angle)) * 1000) + ',' +
                Math.round((centerY + Math.sin(angle)) * 1000);
            const building = room.buildings.get(vertexKey);
            if (!building || building.playerId !== playerId ||
                (building.type !== 'settlement' && building.type !== 'city')) continue;

            if (port.type === 'port3') hasAnyPort = true;
            if (port.type === 'port2' && port.resource === resource) hasResourcePort = true;
        }
    }

    if (hasResourcePort) return 2;
    return hasAnyPort ? 3 : 4;
}

function isPlayersRegularTurn(room, playerId) {
    return room.gamePhase === 'regular-turn' &&
        room.turnOrder[room.currentTurnIndex] === playerId;
}

// ===== Перехід у початкове будівництво (спільний для 'dice-roll' і 'matchmaking-start-game') =====
// Викликається, коли ВСІ гравці кинули кубики. Містить обробку нічиєї (перекидання)
// і сам перехід: initialBuildOrder/progress + розилка initial-build-start/your-turn/waiting.
// ВАЖЛИВО: викликати ЛИШЕ коли room.gameState вже встановлено (карта від хозяїна):
// гейт у обробнику 'dice-roll' тримає фазу до приходу matchmaking-start-game, інакше
// клієнти почнуть будувати без карти, а пізній matchmaking-start-game стер би їхні
// будівлі (room.buildings = new Map()) — "зниклі поселення" на старті катки.
function checkDiceRollsComplete(roomCode, room) {
    // Calculate build order (highest to lowest)
    const rolls = Array.from(room.diceRolls.entries()).map(([playerId, total]) => ({
        playerId,
        total
    }));
    rolls.sort((a, b) => b.total - a.total);

    // In case of tie, re-roll is needed
    const totals = rolls.map(r => r.total);
    const uniqueTotals = new Set(totals);
    if (uniqueTotals.size < rolls.length) {
        const tiedPlayers = [];
        for (let i = 0; i < rolls.length; i++) {
            for (let j = i + 1; j < rolls.length; j++) {
                if (rolls[i].total === rolls[j].total) {
                    if (!tiedPlayers.includes(rolls[i].playerId)) tiedPlayers.push(rolls[i].playerId);
                    if (!tiedPlayers.includes(rolls[j].playerId)) tiedPlayers.push(rolls[j].playerId);
                }
            }
        }

        // Clear only tied players' rolls
        for (const pid of tiedPlayers) {
            room.diceRolls.delete(pid);
        }

        io.to(roomCode).emit('dice-tie', {
            players: tiedPlayers,
            message: 'Нічия! Перекиньте кубики'
        });
        return;
    }

    room.initialBuildOrder = rolls;
    room.turnOrder = rolls.map(r => r.playerId); // Same order for regular turns
    room.gamePhase = 'initial-build';
    room.currentInitialBuildIndex = 0;
    room.initialBuildRoundComplete = false;

    // Track each player's built items during initial phase
    room.initialBuildProgress = new Map(); // playerId -> {settlements: number, roads: number}
    for (const p of room.players) {
        room.initialBuildProgress.set(p.id, { settlements: 0, roads: 0 });
    }

    // Notify the first player to build
    const firstPlayerId = rolls[0].playerId;
    io.to(roomCode).emit('initial-build-start', {
        order: rolls,
        currentPlayerId: firstPlayerId,
        round: 0
    });

    // Tell the first player it's their turn
    io.to(firstPlayerId).emit('initial-build-your-turn', {
        playerId: firstPlayerId,
        order: rolls
    });

    // Tell others they're waiting
    for (let i = 1; i < rolls.length; i++) {
        const pid = rolls[i].playerId;
        io.to(pid).emit('initial-build-waiting', {
            currentPlayerId: firstPlayerId,
            yourPosition: i,
            order: rolls
        });
    }
}

// ===== MEDALS (LARGEST ARMY / LONGEST ROAD) - SERVER-SIDE AUTHORITATIVE =====
const ARMY_BASE_THRESHOLD = 3;
const ROAD_BASE_THRESHOLD = 5;

// Compute a player's longest contiguous road on the server (mirrors client logic)
function computeLongestRoadServer(room, playerId) {
    if (!room.buildings || !room.topology || !room.topology.edges || !room.topology.vertices) return 0;
    const edgeMap = new Map(room.topology.edges);
    const vertexMap = new Map(room.topology.vertices);
    const getCoordKey = (pos) => `${Math.round(pos.x * 1000)},${Math.round(pos.y * 1000)}`;

    // All settlements/cities break roads
    const separatorKeys = new Set();
    for (const [vk, bld] of room.buildings) {
        if (bld.type !== 'settlement' && bld.type !== 'city') continue;
        const vData = vertexMap.get(vk);
        if (vData && vData.pos) separatorKeys.add(getCoordKey(vData.pos));
    }

    // Build graph of this player's roads only
    const roadGraph = new Map();
    for (const [ek, bld] of room.buildings) {
        if (bld.type !== 'road' || bld.playerId !== playerId) continue;
        const edge = edgeMap.get(ek);
        if (!edge || !edge.va || !edge.vb) continue;
        const keyA = getCoordKey(edge.va), keyB = getCoordKey(edge.vb);
        if (!roadGraph.has(keyA)) roadGraph.set(keyA, []);
        if (!roadGraph.has(keyB)) roadGraph.set(keyB, []);
        roadGraph.get(keyA).push({ nextKey: keyB });
        roadGraph.get(keyB).push({ nextKey: keyA });
    }
    if (roadGraph.size === 0) return 0;

    let best = 0;
    const visited = new Set();
    function dfs(nodeKey, length) {
        if (length > best) best = length;
        for (const nb of roadGraph.get(nodeKey) || []) {
            if (visited.has(nb.nextKey)) continue;
            if (separatorKeys.has(nb.nextKey)) {
                if (length + 1 > best) best = length + 1;
                continue;
            }
            visited.add(nb.nextKey);
            dfs(nb.nextKey, length + 1);
            visited.delete(nb.nextKey);
        }
    }
    for (const [nodeKey] of roadGraph) {
        visited.add(nodeKey);
        dfs(nodeKey, 0);
        visited.delete(nodeKey);
    }
    return best;
}

// Helper: count available (unused) knight cards in a player's hand
function getAvailableKnightCount(room, playerId) {
    const hand = room.devCardHands.get(playerId) || [];
    return hand.filter(c => c.type === 'knight' && !c.used).length;
}

// Recompute and persist the largest army medal (with escalation), broadcast to room
function updateLargestArmy(room, roomCode) {
    if (!room.largestArmy) room.largestArmy = { holderId: null, level: 0 };
    const entry = room.largestArmy;

    // Compute available (unused) knight counts from dev card hands
    const knightCounts = {};
    for (const p of room.players) {
        knightCounts[p.id] = getAvailableKnightCount(room, p.id);
    }

    // If a holder exists, check whether they still hold enough knights
    if (entry.holderId !== null) {
        const holderCount = knightCounts[entry.holderId] || 0;
        const holderMinThreshold = ARMY_BASE_THRESHOLD + entry.level;
        if (holderCount < holderMinThreshold) {
            // Holder no longer meets the minimum -> release the medal
            entry.holderId = null;
        }
    }

    if (entry.holderId === null) {
        // No holder: first one to reach the base threshold takes the medal
        let bestId = null, bestCount = 0;
        for (const [pid, count] of Object.entries(knightCounts)) {
            if (count >= ARMY_BASE_THRESHOLD && count > bestCount) {
                bestId = pid;
                bestCount = count;
            }
        }
        if (bestId) {
            entry.holderId = bestId;
            entry.level = 0;
        }
    } else {
        // Holder exists: to steal, a challenger must have MORE knights than the holder
        const holderCount = knightCounts[entry.holderId] || 0;
        let bestId = null, bestCount = 0;
        for (const [pid, count] of Object.entries(knightCounts)) {
            if (pid !== entry.holderId && count > holderCount && count > bestCount) {
                bestId = pid;
                bestCount = count;
            }
        }
        if (bestId) {
            // Someone steals the medal -> escalate
            entry.level++;
            entry.holderId = bestId;
        }
    }

    broadcastMedals(room, roomCode);

    // Check for victory after medal changes (largest army gives +2 VP)
    checkVictory(roomCode, room);
}

// Recompute and persist the longest road medal (with escalation), broadcast to room
function updateLongestRoad(room, roomCode) {
    if (!room.longestRoad) room.longestRoad = { holderId: null, level: 0 };
    const entry = room.longestRoad;

    // Compute each player's longest road
    const roadLengths = {};
    for (const p of room.players) {
        roadLengths[p.id] = computeLongestRoadServer(room, p.id);
    }

    // If a holder exists, check whether they still hold the required minimum
    if (entry.holderId !== null) {
        const holderLen = roadLengths[entry.holderId] || 0;
        const holderMinThreshold = ROAD_BASE_THRESHOLD + entry.level;
        if (holderLen < holderMinThreshold) {
            // Holder no longer meets the minimum -> release the medal
            entry.holderId = null;
        }
    }

    if (entry.holderId === null) {
        // No holder: first one to reach the base threshold takes the medal
        let bestId = null, bestLen = 0;
        for (const [pid, len] of Object.entries(roadLengths)) {
            if (len >= ROAD_BASE_THRESHOLD && len > bestLen) {
                bestId = pid;
                bestLen = len;
            }
        }
        if (bestId) {
            entry.holderId = bestId;
            entry.level = 0;
        }
    } else {
        // Holder exists: to steal, a challenger must have a LONGER road than the holder
        const holderLen = roadLengths[entry.holderId] || 0;
        let bestId = null, bestLen = 0;
        for (const [pid, len] of Object.entries(roadLengths)) {
            if (pid !== entry.holderId && len > holderLen && len > bestLen) {
                bestId = pid;
                bestLen = len;
            }
        }
        if (bestId) {
            // Someone steals the medal -> escalate
            entry.level++;
            entry.holderId = bestId;
        }
    }

    broadcastMedals(room, roomCode);

    // Check for victory after medal changes (longest road gives +2 VP)
    checkVictory(roomCode, room);
}

// Broadcast the authoritative medal state to all players in the room
function broadcastMedals(room, roomCode) {
    const medals = {
        largestArmy: room.largestArmy || { holderId: null, level: 0 },
        longestRoad: room.longestRoad || { holderId: null, level: 0 }
    };
    // Send authoritative AVAILABLE (unused) knight counts for ALL players so the client can
    // display the correct threshold and who currently holds the medal
    const knightCardsData = {};
    if (room.devCardHands) {
        for (const [pid, hand] of room.devCardHands) {
            knightCardsData[pid] = hand.filter(c => c.type === 'knight' && !c.used).length;
        }
    }
    medals.knightCards = knightCardsData;

    // Send authoritative road lengths for ALL players
    const roadLengthsData = {};
    for (const p of room.players) {
        roadLengthsData[p.id] = computeLongestRoadServer(room, p.id);
    }
    medals.roadLengths = roadLengthsData;

    // Thresholds for VISUAL display: how many a challenger needs to steal the medal
    const armyHolderId = medals.largestArmy.holderId;
    const armyHolderCount = armyHolderId ? (knightCardsData[armyHolderId] || 0) : 0;
    medals.armyThreshold = armyHolderId ? armyHolderCount + 1 : ARMY_BASE_THRESHOLD;

    const roadHolderId = medals.longestRoad.holderId;
    const roadHolderCount = roadHolderId ? (roadLengthsData[roadHolderId] || 0) : 0;
    medals.roadThreshold = roadHolderId ? roadHolderCount + 1 : ROAD_BASE_THRESHOLD;

    io.to(roomCode).emit('medals-synced', medals);
}

function computePublicVictoryPointsServer(room, playerId) {
    let vp = 0;

    if (room.buildings) {
        for (const [, bld] of room.buildings) {
            if (bld.playerId !== playerId) continue;
            if (bld.type === 'settlement') vp += 1;
            else if (bld.type === 'city') vp += 2;
        }
    }

    if (room.largestArmy && room.largestArmy.holderId === playerId) vp += 2;
    if (room.longestRoad && room.longestRoad.holderId === playerId) vp += 2;
    return vp;
}

function getPublicVictoryPointsForRoom(room) {
    const publicVP = {};
    for (const player of room.players) {
        publicVP[player.id] = computePublicVictoryPointsServer(room, player.id);
    }
    return publicVP;
}

function computeVictoryPointsServer(room, playerId) {
    let vp = computePublicVictoryPointsServer(room, playerId);
    if (room.devCardHands) {
        const hand = room.devCardHands.get(playerId) || [];
        for (const card of hand) {
            if (card && card.type && card.type.startsWith('vp_') && !card.used) {
                vp += 1;
            }
        }
    }

    return vp;
}

// NEW: Check if any player has reached 10 victory points
function checkVictory(roomCode, room) {
    if (room.status === 'game-over') return;
    if (!room.playerVP) room.playerVP = new Map();
    for (const p of room.players) {
        room.playerVP.set(p.id, computeVictoryPointsServer(room, p.id));
    }

    const publicVP = getPublicVictoryPointsForRoom(room);
    for (const p of room.players) {
        io.to(p.id).emit('vp-synced', {
            playerId: p.id,
            vp: room.playerVP.get(p.id) || 0,
            playerVP: publicVP
        });
    }

    for (const p of room.players) {
        if ((room.playerVP.get(p.id) || 0) >= 10) {
            // Player has reached 10 VP and wins the game
            room.winnerId = p.id;
            room.status = 'game-over';
            
            // Broadcast victory to all players in the room
            io.to(roomCode).emit('game-over', {
                winnerId: p.id,
                message: `Гравець ${p.name} переміг!`,
                players: room.players.map(pl => ({ id: pl.id, name: pl.name, color: pl.color }))
            });
            
            // Stop the game - no more turns
            return;
        }
    }
}

// Reset room for a new game (restart)
function resetRoomForRestart(roomCode, room) {
    // If a player left during game-over, restart is blocked
    if (room.restartBlocked) {
        console.log('[server] Restart blocked: a player left during game-over');
        return;
    }
    
    // Reset all game state
    room.status = 'in-game';
    room.gameStarted = true;
    room.gameState = generateServerMap();
    room.topology = createServerTopology(room.gameState);
    room.gamePhase = 'dice-roll';
    room.diceRolls = new Map();
    room.initialBuildOrder = [];
    room.currentInitialBuildIndex = 0;
    room.initialBuildRoundComplete = false;
    room.turnOrder = [];
    room.currentTurnIndex = 0;
    room.turnState = {
        diceRolled: false,
        actionsLocked: true,
        robberMovePending: false,
        roadsCardUsed: false
    };
    room.freeRoads = new Map();
    room.turnNumber = 0;
    room.buildings = new Map();
    room.robber = { hexKey: null, placedBy: null };
    room.devCardHands = new Map();
    room.knightCards = new Map();
    room.largestArmy = { holderId: null, level: 0 };
    room.longestRoad = { holderId: null, level: 0 };
    room.winnerId = null;
    room.restartReady = new Set();
    room.restarting = false;
    room.playerVP = new Map();
    room.playerResources = new Map();
    room.pendingKnightCards = new Map();
    // Initialize player resources for all players
    for (const p of room.players) {
        room.playerResources.set(p.id, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
        room.devCardHands.set(p.id, []);
        room.knightCards.set(p.id, 0);
        room.playerVP.set(p.id, 0);
    }
    
    // Initialize dev card deck
    room.devCardDeck = createDevCardDeck();
    // NOTE: No cards are dealt at game start - players must BUY dev cards
    // with resources (geese + water + stone) during the game.
    
    // Find desert hex for robber initial position
    let desertHexKey = '0,0,0';
    if (room.gameState && room.gameState.resources) {
        for (const [key, res] of Object.entries(room.gameState.resources)) {
            if (res === 'desert') {
                desertHexKey = key;
                break;
            }
        }
    }
    room.robber = { hexKey: desertHexKey, placedBy: null };
    
    // Notify all players that restart is happening
    io.to(roomCode).emit('restart-started', {
        message: 'Гра перезапускається!',
        players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
    });
    
    // Send new game state
    io.to(roomCode).emit('game-started', { mapSeed: room.gameState || {} });
    io.to(roomCode).emit('start-dice-phase', {
        players: room.players.map(p => ({ id: p.id, name: p.name }))
    });
    
    // Sync the robber position (desert hex) to ALL clients so the robber
    // token appears on the new board after restart. Must be sent AFTER
    // 'game-started' so clients already render the new map.
    io.to(roomCode).emit('robber-synced', { robber: room.robber });
    
    // Update room list
    io.emit('rooms-list', getRoomsList());
}

// Socket.IO connection handling
io.on('connection', (socket) => {
    console.log('Player connected:', socket.id);
    
    // Global error handler for this socket
    socket.on('error', (error) => {
        console.error('Socket error for', socket.id, ':', error);
    });

    // ===== AUTH: РЕЄСТРАЦІЯ АКАУНТА =====
    socket.on('auth-register', async ({ login, password, email }) => {
        login = String(login || '').trim();
        password = String(password || '');
        const emailNorm = String(email || '').trim().toLowerCase();
        if (emailNorm && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
            socket.emit('auth-register-result', { success: false, error: 'Введіть коректний email або лишіть поле порожнім' });
            return;
        }
        if (!login || !password) {
            socket.emit('auth-register-result', { success: false, error: 'Введіть логін і пароль!' });
            return;
        }
        if (login.length > 20) {
            socket.emit('auth-register-result', { success: false, error: 'Логін занадто довгий (макс. 20 символів)' });
            return;
        }
        const account = {
            id: generateAccountId(),
            login: login,
            nick: await generateRandomNick(),
            password: hashPassword(password),
            cups: 0,
            email: emailNorm || '',
            friends: [],
            requests: []
        };
        if (accountsCollection) {
            try {
                const exists = await accountsCollection.findOne({ login: login });
                if (exists) {
                    socket.emit('auth-register-result', { success: false, error: 'Такий логін вже занятий!' });
                    return;
                }
                if (emailNorm) {
                    const emailTaken = await accountsCollection.findOne({ email: emailNorm });
                    if (emailTaken) {
                        socket.emit('auth-register-result', { success: false, error: 'Цей email вже використовується!' });
                        return;
                    }
                }
                await accountsCollection.insertOne(account);
                const sessionToken = await createAccountSession(account.id);
                console.log('[auth] Register (Atlas):', login, '->', account.id);
                socket.emit('auth-register-result', {
                    success: true,
                    playerId: account.id,
                    nick: account.nick,
                    login: account.login,
                    cups: 0,
                    email: account.email || '',
                    sessionToken
                });
            } catch (e) {
                console.error('[auth] Register error:', e.message);
                socket.emit('auth-register-result', { success: false, error: 'Помилка бази даних' });
            }
            return;
        }
    });

    // ===== AUTH: ВХІД (ЛОГІН) =====
    socket.on('auth-login', async ({ login, password }) => {
        login = String(login || '').trim();
        password = String(password || '');
        if (!login || !password) {
            socket.emit('auth-login-result', { success: false, error: 'Введіть логін і пароль!' });
            return;
        }
        if (accountsCollection) {
            try {
                const account = await accountsCollection.findOne({ login: login });
                if (!account) {
                    socket.emit('auth-login-result', { success: false, error: 'Такого акаунта не існує' });
                    return;
                }
                if (!verifyPassword(password, account.password)) {
                    socket.emit('auth-login-result', { success: false, error: 'Невірний пароль!' });
                    return;
                }
                if (!isHashedPassword(account.password)) {
                    try {
                        await accountsCollection.updateOne({ id: account.id }, { $set: { password: hashPassword(password) } });
                    } catch (_) { }
                }
                const sessionToken = await createAccountSession(account.id);
                console.log('[auth] Login (Atlas):', account.login, '->', account.id);
                socket.emit('auth-login-result', {
                    success: true,
                    playerId: account.id,
                    nick: account.nick,
                    login: account.login,
                    cups: account.cups || 0,
                    email: account.email || '',
                    sessionToken
                });
            } catch (e) {
                console.error('[auth] Login error:', e.message);
                socket.emit('auth-login-result', { success: false, error: 'Помилка бази даних' });
            }
            return;
        }
    });

    socket.on('auth-validate', async ({ sessionToken } = {}) => {
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        if (!playerId || !accountsCollection) {
            socket.emit('auth-validate-result', { valid: false });
            return;
        }
        try {
            const account = await accountsCollection.findOne({ id: playerId });
            if (!account) {
                accountSessions.delete(hashAccountSession(sessionToken));
                socket.emit('auth-validate-result', { valid: false });
                return;
            }
            socket.emit('auth-validate-result', {
                valid: true,
                playerId: account.id,
                nick: account.nick,
                login: account.login,
                cups: account.cups || 0,
                email: account.email || ''
            });
        } catch (error) {
            console.error('[auth] Validate error:', error.message);
            socket.emit('auth-validate-result', { valid: undefined });
        }
    });

    // ===== PRESENCE: акаунт в мережі (клієнт надсилає при кожному конекті) =====
    socket.on('presence-online', ({ sessionToken, inGame } = {}) => {
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        if (!playerId) return;
        presenceBySocket.set(socket.id, { playerId, inGame: !!inGame });
        if (!socketsByPlayer.has(playerId)) socketsByPlayer.set(playerId, new Set());
        socketsByPlayer.get(playerId).add(socket.id);
    });

    socket.on('disconnect', (reason) => {
        console.log('Player disconnected:', socket.id, 'Reason:', reason);
        const pidInfo = presenceBySocket.get(socket.id);
        if (pidInfo) {
            presenceBySocket.delete(socket.id);
            const set = socketsByPlayer.get(pidInfo.playerId);
            if (set) {
                set.delete(socket.id);
                if (!set.size) socketsByPlayer.delete(pidInfo.playerId);
            }
        }
    });

    // ===== AUTH: ПРИВ'ЯЗКА EMAIL ДО АКАУНТА (кнопка в профілі) =====
    // Email потрібен, щоб гравець міг відновити пароль через код з листа.
    socket.on('account-bind-email', async ({ sessionToken, email } = {}) => {
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        const norm = normalizeEmail(email);

        if (!playerId) {
            socket.emit('account-bind-email-result', { success: false, error: 'Акаунт не знайдено' });
            return;
        }
        if (!isValidEmail(norm)) {
            socket.emit('account-bind-email-result', { success: false, error: 'Введіть коректний email' });
            return;
        }

        if (accountsCollection) {
            try {
                const acc = await accountsCollection.findOne({ id: playerId });
                if (!acc) {
                    socket.emit('account-bind-email-result', { success: false, error: 'Акаунт не знайдено' });
                    return;
                }
                const taken = await accountsCollection.findOne({ email: norm });
                if (taken && taken.id !== playerId) {
                    socket.emit('account-bind-email-result', { success: false, error: 'Цей email вже привʼязаний до іншого акаунта' });
                    return;
                }
                await accountsCollection.updateOne({ id: playerId }, { $set: { email: norm } });
                console.log('[auth] Email bound (Atlas):', acc.login, '->', norm);
                socket.emit('account-bind-email-result', { success: true, email: norm });
            } catch (e) {
                console.error('[auth] Bind email error:', e.message);
                socket.emit('account-bind-email-result', { success: false, error: 'Помилка бази даних' });
            }
            return;
        }

    });
    // ===== FRIENDS: СПИСОК ДРУЗІВ =====
    socket.on('friends-get', async ({ sessionToken } = {}) => {
        const playerId = getAuthenticatedAccountId(socket, sessionToken);

        if (!playerId) {
            socket.emit('friends-get-result', { success: false, error: 'Не вказано айді гравця' });
            return;
        }

        // ===== MongoDB Atlas =====
        if (accountsCollection) {
            try {
                const me = await accountsCollection.findOne({ id: playerId });
                if (!me) {
                    socket.emit('friends-get-result', { success: false, error: 'Акаунт не знайдено' });
                    return;
                }
                // У БД зберігаються НІКИ друзів/запитів
                const friendNicks = Array.isArray(me.friends) ? me.friends : [];
                const reqNicks = Array.isArray(me.requests) ? me.requests : [];
                const friends = await Promise.all(friendNicks.map(async n => ({ nick: n, state: await friendOnlineState(n) })));
                const requests = reqNicks.map(n => ({ nick: n }));
                socket.emit('friends-get-result', { success: true, friends, requests });
            } catch (e) {
                console.error('[friends] Get error:', e.message);
                socket.emit('friends-get-result', { success: false, error: 'Помилка бази даних' });
            }
            return;
        }
    });

    // ===== FRIENDS: НАДСИЛАННЯ ЗАПИТУ НА ДРУЖБУ =====
    socket.on('friends-request', async ({ sessionToken, friendId } = {}) => {
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        friendId = String(friendId || '').trim();

        if (!playerId || !friendId) {
            socket.emit('friends-request-result', { success: false, error: 'Введіть айді гравця!' });
            return;
        }
        if (playerId === friendId) {
            socket.emit('friends-request-result', { success: false, error: 'Не можна додати в друзі самого себе!' });
            return;
        }

        // ===== MongoDB Atlas =====
        if (accountsCollection) {
            try {
                const me = await accountsCollection.findOne({ id: playerId });
                if (!me) {
                    socket.emit('friends-request-result', { success: false, error: 'Акаунт не знайдено' });
                    return;
                }
                const fr = await accountsCollection.findOne({ id: friendId });
                if (!fr) {
                    socket.emit('friends-request-result', { success: false, error: 'Гравця з таким айді не знайдено' });
                    return;
                }
                const mine = Array.isArray(me.friends) ? me.friends : [];
                if (mine.includes(fr.nick)) {
                    socket.emit('friends-request-result', { success: false, error: 'Цей гравець вже у твоїх друзях' });
                    return;
                }
                const frRequests = Array.isArray(fr.requests) ? fr.requests : [];
                if (frRequests.includes(me.nick)) {
                    socket.emit('friends-request-result', { success: false, error: 'Запит цьому гравцю вже надіслано' });
                    return;
                }
                const myRequests = Array.isArray(me.requests) ? me.requests : [];
                if (myRequests.includes(fr.nick)) {
                    socket.emit('friends-request-result', { success: false, error: 'Цей гравець уже надіслав тобі запит — прийми його у розділі «Друзі»' });
                    return;
                }
                // У запити отримувача пишемо МІЙ НІК
                await accountsCollection.updateOne({ id: friendId }, { $addToSet: { requests: me.nick } });
                console.log('[friends] Request sent (Atlas):', me.login, '->', fr.nick);
                socket.emit('friends-request-result', { success: true, message: 'Запит надіслано!', friend: { id: fr.id, nick: fr.nick } });
            } catch (e) {
                console.error('[friends] Request error:', e.message);
                socket.emit('friends-request-result', { success: false, error: 'Помилка бази даних' });

            }
        }
    });

    // ===== FRIENDS: ПРИЙНЯТИ ЗАПИТ (взаємна дружба) =====
    socket.on('friends-accept', async ({ sessionToken, friendNick } = {}) => {
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        friendNick = String(friendNick || '').trim();
        if (!playerId || !friendNick) {
            socket.emit('friends-accept-result', { success: false, error: 'Немає даних запиту' });
            return;
        }

        // ===== MongoDB Atlas =====
        if (accountsCollection) {
            try {
                const me = await accountsCollection.findOne({ id: playerId });
                const myRequests = (me && Array.isArray(me.requests)) ? me.requests : [];
                if (!me || !myRequests.includes(friendNick)) {
                    socket.emit('friends-accept-result', { success: false, error: 'Запит не знайдено' });
                    return;
                }
                const fr = await accountsCollection.findOne({ nick: friendNick });
                if (!fr) {
                    socket.emit('friends-accept-result', { success: false, error: 'Акаунт гравця не знайдено' });
                    return;
                }
                await accountsCollection.updateOne({ id: playerId }, { $pull: { requests: friendNick }, $addToSet: { friends: friendNick } });
                await accountsCollection.updateOne({ id: friendNick }, { $addToSet: { friends: me.nick } });
                console.log('[friends] Accepted (Atlas):', me.login, '<->', fr.nick);
                socket.emit('friends-accept-result', { success: true, friend: { nick: fr.nick } });
                // Push-повідомлення відправнику запиту, щоб його список оновився одразу
                try {
                    const senderSockets = socketsByPlayer.get(fr.id);
                    if (senderSockets && senderSockets.size) {
                        for (const sid of senderSockets) {
                            io.to(sid).emit('friends-accepted', {
                                friend: { nick: me.nick },
                                message: me.nick + ' прийняв твій запит на дружбу!'
                            });
                        }
                    }
                } catch (_) {}
            } catch (e) {
                console.error('[friends] Accept error:', e.message);
                socket.emit('friends-accept-result', { success: false, error: 'Помилка бази даних' });

            }
        }
    });

    // ===== FRIENDS: ВІДХИЛИТИ ЗАПИТ =====
    socket.on('friends-decline', async ({ sessionToken, friendNick } = {}) => {
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        friendNick = String(friendNick || '').trim();
        if (!playerId || !friendNick) {
            socket.emit('friends-decline-result', { success: false, error: 'Немає даних запиту' });
            return;
        }
        // ===== MongoDB Atlas =====
        if (accountsCollection) {
            try {
                await accountsCollection.updateOne({ id: playerId }, { $pull: { requests: friendNick } });
                socket.emit('friends-decline-result', { success: true });
                // Push-повідомлення відправнику запиту про відхилення
                try {
                    const senderAcc = await accountsCollection.findOne({ nick: friendNick });
                    const senderSockets = senderAcc ? socketsByPlayer.get(senderAcc.id) : null;
                    if (senderSockets && senderSockets.size) {
                        for (const sid of senderSockets) {
                            io.to(sid).emit('friends-declined', {
                                friend: { nick: me.nick },
                                message: me.nick + ' відхилив твій запит на дружбу.'
                            });
                        }
                    }
                } catch (_) {}
            } catch (e) {
                console.error('[friends] Decline error:', e.message);
                socket.emit('friends-decline-result', { success: false, error: 'Помилка бази даних' });

            }
        }
    });

    // ===== FRIENDS: ВИДАЛИТИ ІЗ ДРУЗІВ (взаємно, в обох гравців) =====
    socket.on('friends-remove', async ({ sessionToken, friendNick } = {}) => {
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        friendNick = String(friendNick || '').trim();
        if (!playerId || !friendNick) {
            socket.emit('friends-remove-result', { success: false, error: 'Немає даних' });
            return;
        }
        // ===== MongoDB Atlas =====
        if (accountsCollection) {
            try {
                const me = await accountsCollection.findOne({ id: playerId });
                if (!me) {
                    socket.emit('friends-remove-result', { success: false, error: 'Акаунт не знайдено' });
                    return;
                }
                const mine = Array.isArray(me.friends) ? me.friends : [];
                if (!mine.includes(friendNick)) {
                    socket.emit('friends-remove-result', { success: false, error: 'Цього гравця немає у твоїх друзях' });
                    return;
                }
                await accountsCollection.updateOne({ id: playerId }, { $pull: { friends: friendNick } });
                await accountsCollection.updateOne({ nick: friendNick }, { $pull: { friends: me.nick } });
                console.log('[friends] Removed (Atlas):', me.login, '-/->', friendNick);
                socket.emit('friends-remove-result', { success: true });
                // Push-повідомлення обом сторонам про видалення з друзів
                try {
                    const meSockets = socketsByPlayer.get(playerId);
                    const frAcc = await accountsCollection.findOne({ nick: friendNick });
                    const frSockets = frAcc ? socketsByPlayer.get(frAcc.id) : null;
                    const notify = (sids) => { if (sids && sids.size) for (const sid of sids) io.to(sid).emit('friends-removed', { friend: { nick: friendNick } }); };
                    notify(meSockets);
                    notify(frSockets);
                } catch (_) {}
            } catch (e) {
                console.error('[friends] Remove error:', e.message);
                socket.emit('friends-remove-result', { success: false, error: 'Помилка бази даних' });

            }
        }
    });

    // ===== FRIENDS: КІЛЬКІСТЬ ЗАПИТІВ (для червоного бейджа) =====
    socket.on('requests-count', async ({ sessionToken } = {}) => {
        const playerId = getAuthenticatedAccountId(socket, sessionToken);
        if (!playerId) {
            socket.emit('requests-count-result', { success: false, error: 'Потрібно увійти в акаунт' });
            return;
        }
        // ===== MongoDB Atlas =====
        if (accountsCollection) {
            try {
                const me = await accountsCollection.findOne({ id: playerId }, { projection: { _id: 0, requests: 1 } });
                const count = (me && Array.isArray(me.requests)) ? me.requests.length : 0;
                socket.emit('requests-count-result', { success: true, count });
            } catch (e) {
                socket.emit('requests-count-result', { success: false, error: 'Помилка бази даних' });
            }
        }
    });

    // ===== USERS: ПОШУК ГРАВЦЯ ЗА АЙДІ (живий пошук у вікні додавання) =====
    socket.on('users-search', async ({ sessionToken, query } = {}) => {
        const excludePlayerId = getAuthenticatedAccountId(socket, sessionToken);
        if (!excludePlayerId) {
            socket.emit('users-search-result', { success: false, error: 'Потрібно увійти в акаунт' });
            return;
        }
        const q = String(query || '').trim().toLowerCase();
        const LIMIT = 8;

        if (!q || q.length < 2) {
            socket.emit('users-search-result', { success: true, users: [] });
            return;
        }

        // ===== MongoDB Atlas =====
        if (accountsCollection) {
            try {
                const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                // Пошук СТРОГО за айді (префікс, щоб працював живий пошук під час вводу)
                const matchStage = { id: { $ne: excludePlayerId, $regex: '^' + escaped, $options: 'i' } };
                const me = await accountsCollection.findOne({ id: excludePlayerId });
                const myNick = me ? me.nick : '';
                const myFriends = new Set((me && Array.isArray(me.friends)) ? me.friends : []);
                const myRequests = new Set((me && Array.isArray(me.requests)) ? me.requests : []);
                const docs = await accountsCollection.aggregate([
                    { $match: matchStage },
                    { $limit: LIMIT },
                    { $project: { _id: 0, id: 1, nick: 1, requests: 1 } }
                ]).toArray();
                // Точний збіг айді — першим у списку
                docs.sort((a, b) => (a.id.toLowerCase() === q ? 0 : 1) - (b.id.toLowerCase() === q ? 0 : 1));
                const users = docs.map(d => {
                    let status = 'none';
                    if (myFriends.has(d.nick)) status = 'friend';
                    else if (Array.isArray(d.requests) && d.requests.includes(myNick)) status = 'sent';
                    else if (myRequests.has(d.nick)) status = 'received';
                    return { id: d.id, nick: d.nick, status };
                });
                socket.emit('users-search-result', { success: true, users });
            } catch (e) {
                console.error('[users] Search error:', e.message);
                socket.emit('users-search-result', { success: false, error: 'Помилка бази даних' });
            }
        }
    });

    // ===== USERS: ВИПАДКОВИЙ СПИСОК РЕАЛЬНИХ АКАУНТІВ (для додавання в друзі) =====
    socket.on('users-random', async ({ sessionToken } = {}) => {
        const excludePlayerId = getAuthenticatedAccountId(socket, sessionToken);
        if (!excludePlayerId) {
            socket.emit('users-random-result', { success: false, error: 'Потрібно увійти в акаунт' });
            return;
        }
        const LIMIT = 12;
        const statusOf = (me, acc) => {
            const myFriends = (me && Array.isArray(me.friends)) ? me.friends : [];
            const myRequests = (me && Array.isArray(me.requests)) ? me.requests : [];
            const myNick = me ? me.nick : '';
            if (myFriends.includes(acc.nick)) return 'friend';
            if (Array.isArray(acc.requests) && acc.requests.includes(myNick)) return 'sent';
            if (myRequests.includes(acc.nick)) return 'received';
            return 'none';
        };

        // ===== MongoDB Atlas =====
        if (accountsCollection) {
            try {
                const matchStage = excludePlayerId ? { id: { $ne: excludePlayerId } } : {};
                const me = await accountsCollection.findOne({ id: excludePlayerId });
                const docs = await accountsCollection.aggregate([
                    { $match: matchStage },
                    { $sample: { size: LIMIT } }
                ]).toArray();
                const users = docs.map(d => ({ id: d.id, nick: d.nick, status: statusOf(me, d) }));
                socket.emit('users-random-result', { success: true, users });
            } catch (e) {
                console.error('[users] Random error:', e.message);
                socket.emit('users-random-result', { success: false, error: 'Помилка бази даних' });
            }
        }
    });

    // Create room
    socket.on('create-room', ({ roomName, playerName, maxPlayers, color, avatar }) => {
        roomName = normalizeDisplayName(roomName, 'Кімната', 40);
        playerName = normalizeDisplayName(playerName, 'Гравець', 32);
        // Check if room name already exists
        const existingRoom = Array.from(rooms.values()).find(room => 
            room.name.toLowerCase() === roomName.toLowerCase()
        );
        
        if (existingRoom) {
            socket.emit('create-room-error', { 
                message: 'Кімната з такою назвою вже існує!' 
            });
            return;
        }
        
        const roomCode = generateRoomCode();
        const defaultColors = ['red', 'blue', 'yellow', 'green'];
        
        const room = {
            code: roomCode,
            name: roomName,
            host: socket.id,
            maxPlayers: maxPlayers || 4,
            players: [{
                id: socket.id,
                name: playerName,
                isHost: true,
                color: color || defaultColors[0],
                avatar: (Number.isInteger(avatar) && avatar >= 0 && avatar <= 19) ? avatar : 0
            }],
            gameState: generateServerMap(),
            gameStarted: false,
            rejoinTokens: new Map(),
            createdAt: Date.now(),
            status: 'waiting', // 'waiting' or 'in-game'
            gamePhase: null, // 'dice-roll', 'initial-build', 'regular-turn'
            diceRolls: new Map(), // playerId -> total
            initialBuildOrder: [], // sorted array of {playerId, total}
            currentInitialBuildIndex: 0,
            initialBuildRoundComplete: false,
            turnOrder: [], // order of players for regular turns (same as dice roll order)
            currentTurnIndex: 0,
            turnState: {
                diceRolled: false, // has current player rolled?
                actionsLocked: true, // locked until dice rolled
                robberMovePending: false,
                roadsCardUsed: false
            },
            buildings: new Map(), // edgeKey/vertexKey -> {playerId, color, type}
            topology: null, // Cloud version topology support
            // ===== NEW: Robber and Dev Card state =====
            robber: { hexKey: null, placedBy: null }, // {hexKey: 'q,r,s', placedBy: playerId}
            devCardHands: new Map(), // playerId -> array of dev cards
            knightCards: new Map(), // playerId -> count of active knights
            largestArmy: { holderId: null, level: 0 }, // who holds largest army medal + escalation level
            longestRoad: { holderId: null, level: 0 }, // who holds longest road medal + escalation level
            winnerId: null, // player who reached 10 VP (game over)
            restartReady: new Set(), // player IDs who clicked "Play Again"
            restarting: false, // true while restarting (waiting for new map)
            restartBlocked: false, // true if a player left during game-over (restart disabled)
            playerVP: new Map(), // playerId -> current victory points (computed on server)
            freeRoads: new Map(),
            turnNumber: 0
        };
        room.topology = createServerTopology(room.gameState);
        room.rejoinTokens.set(socket.id, createRejoinToken());
        
        rooms.set(roomCode, room);
        socket.join(roomCode);
        
        socket.emit('room-created', {
            roomCode,
            roomName: room.name,
            maxPlayers: room.maxPlayers,
            players: room.players,
            rejoinToken: room.rejoinTokens.get(socket.id)
        });
        
        // Notify all clients about room list update
        io.emit('rooms-list', getRoomsList());
    });

    // Join room
    socket.on('join-room', ({ roomCode, playerName, color, avatar }) => {
        playerName = normalizeDisplayName(playerName, 'Гравець', 32);
        const room = rooms.get(roomCode);
        
        if (!room) {
            socket.emit('join-error', { message: 'Кімната не знайдена' });
            return;
        }
        
        // Don't allow joining in-game rooms
        if (room.status === 'in-game') {
            socket.emit('join-error', { message: 'Гра вже розпочата! Не можна приєднатися.' });
            return;
        }
        
        if (room.players.length >= room.maxPlayers) {
            socket.emit('join-error', { message: 'Кімната заповнена' });
            return;
        }
        
        const defaultColors = ['red', 'blue', 'yellow', 'green'];
        const usedColors = new Set(room.players.map(p => p.color).filter(c => c));
        
        let assignedColor = color;
        if (!assignedColor || usedColors.has(assignedColor)) {
            assignedColor = defaultColors.find(c => !usedColors.has(c)) || defaultColors[room.players.length];
        }
        
        room.players.push({
            id: socket.id,
            name: playerName,
            isHost: false,
            color: assignedColor,
            avatar: (Number.isInteger(avatar) && avatar >= 0 && avatar <= 19) ? avatar : 0
        });
        if (!(room.rejoinTokens instanceof Map)) room.rejoinTokens = new Map();
        room.rejoinTokens.set(socket.id, createRejoinToken());
        
        socket.join(roomCode);
        
        // Notify all players in room about new player (including full player list with socket IDs)
        io.to(roomCode).emit('player-joined', {
            player: { id: socket.id, name: playerName || 'Гравець', color: assignedColor },
            players: room.players
        });
        
        socket.emit('room-joined', {
            roomCode,
            roomName: room.name,
            players: room.players,
            rejoinToken: room.rejoinTokens.get(socket.id)
        });
        
        // Update room list
        io.emit('rooms-list', getRoomsList());
    });

    // Rejoin room after page navigation
    socket.on('rejoin-room', ({ roomCode, rejoinToken }) => {
        console.log('[server] rejoin-room', { roomCode, socketId: socket.id });
        const room = rooms.get(roomCode);
        if (!room) {
            socket.emit('room-not-found', { roomCode });
            return;
        }

        const oldPlayerId = resolveRejoinToken(room, rejoinToken);
        const existingPlayer = oldPlayerId && room.players.find(player => player.id === oldPlayerId);
        if (!existingPlayer) {
            socket.emit('room-not-found', { roomCode, reason: 'invalid-rejoin-credential' });
            return;
        }
        const previousId = oldPlayerId;
        remapPlayerIdEverywhere(room, oldPlayerId, socket.id);
        const rejoinedPlayer = room.players.find(player => player.id === socket.id);
        if (!rejoinedPlayer) {
            socket.emit('room-not-found', { roomCode, reason: 'invalid-rejoin-credential' });
            return;
        }
        issueRejoinToken(room, socket.id, socket);

        // Приєднуємо сокет до socket-кімнати ЯКМОГА РАНІШЕ: всі далі йдуть
        // broadcast'и (player-returned, game-state-sync тощо) шлються через
        // io.to(roomCode), і без раннього join сам rejoiner не отримував
        // ВЛАСНІ події (клієнт лишався без підтвердження повернення).
        socket.join(roomCode);

        // Гравець повернувся — скасовуємо таймери очікування повернення.
        // Ключ таймера — server-side id запису на момент відключення.
        clearDisconnectTimer(roomCode, oldPlayerId);
        if (previousId) clearDisconnectTimer(roomCode, previousId);
        clearDisconnectTimer(roomCode, socket.id);
        io.to(roomCode).emit('player-returned', {
            playerId: socket.id,
            previousId: previousId,
            playerName: rejoinedPlayer.name || null,
            roomCode: roomCode
        });

        // Прибираємо "привиди" — ключі зі старих id, що лишились від попередніх підключень
        pruneGhostPlayerEntries(room);

        // У матчмейкінгу: позначаємо, що гравець успішно пройшов handshake
        // (ВСІ ПІДКЛЮЧЕНІ гравці мають завершити rejoin, перш ніж ми почнемо реагувати на дисконекти.
        //  Відключені гравці не враховуються — інакше handshake ніколи не завершиться,
        //  якщо один із гравців ще не повернувся після навігації splash -> index)
        if (room.isMatchmaking && !room.matchmakingHandshakeDone) {
            room.matchmakingReady.add('__rejoin_done_' + socket.id);
            const doneKey = (id) => '__rejoin_done_' + id;
            const connectedPlayers = room.players.filter(p => !p.disconnected);
            const allRejoined = connectedPlayers.length > 0 && connectedPlayers.every(p => room.matchmakingReady.has(doneKey(p.id)));
            if (allRejoined) {
                room.matchmakingHandshakeDone = true;
                // Обидва успішно у кімнаті — страховий таймер handshake більше не потрібен
                if (room.handshakeTimer) { clearTimeout(room.handshakeTimer); room.handshakeTimer = null; }
                console.log('[server] Matchmaking handshake complete for room', roomCode, 'connected:', connectedPlayers.length, 'total:', room.players.length);
            }
        }

        // Навігаційний grace закінчується, щойно ВСІ гравці повернулись у катку:
        // якщо ніхто не позначений disconnected, «відключення» далі — лише справжні.
        if (room.navigationGraceUntil && !room.players.some(p => p.disconnected)) {
            room.navigationGraceUntil = 0;
        }

        // Синхронізація дисконнекту суперника: broadcast 'player-disconnected'
        // міг прилетіти ДО того, як цей сокет взагалі з'явився у кімнаті
        // (навігація splash -> index), і гравець його не побачив — через це
        // таймер очікування суперника не запускався одразу. Якщо суперник
        // зараз відключений — повідомляємо щойно підключеного гравця особисто.
        // У навігаційному вікні (перші ~20 с після старту) «відключений»
        // суперник найімовірніше просто ще переїжджає splash -> index, тож
        // фальшиве сповіщення не шлемо (при справжньому зникненні кімнату
        // закриє 1-хвилинний grace-таймер).
        const inNavigationGrace = !!(room.navigationGraceUntil && Date.now() < room.navigationGraceUntil);
        const goneOpponent = room.players.find(p => p.id !== socket.id && p.disconnected === true);
        if (goneOpponent && room.status !== 'game-over' && !inNavigationGrace) {
            socket.emit('player-disconnected', {
                playerId: goneOpponent.id,
                playerName: goneOpponent.name,
                graceSeconds: Math.round(DISCONNECT_GRACE_MS / 1000)
            });
        }

        // 4) Останній засіб — створити новий запис (гравця, якого раніше в кімнаті
        //    не було взагалі). Використовуємо передане ім'я, а не дефолтне.
        console.log('[server] rejoin-room: authenticated player returned', { roomCode, socketId: socket.id });

        // If every player is connected again, allow restart once more
        // (restart gets blocked when someone disconnects during game-over)
        if (!room.players.some(p => p.disconnected)) {
            room.restartBlocked = false;
        }

        // Страховка: той самий сокет не повинен мати більше одного запису в кімнаті

        const socksHere = room.players.filter(p => p.id === socket.id);
        if (socksHere.length > 1) {
            // Лишаємо перше входження, решту прибираємо
            const removed = [];
            for (let i = socksHere.length - 1; i >= 1; i--) {
                const idx = room.players.indexOf(socksHere[i]);
                room.players.splice(idx, 1);
                removed.push(idx);
            }
            console.log('[server] rejoin-room: pruned duplicate player entries for socket', socket.id, 'removed', removed.length);
        }

        // Always send map and buildings (but never "resume" a finished game)
        if (room.gameState && room.status !== 'game-over') socket.emit('game-started', { mapSeed: room.gameState });
        if (room.buildings) {
            socket.emit('sync-buildings', { buildings: getBuildingsArray(room) });
        }
        
        // Send current robber state
        if (room.robber) {
            socket.emit('robber-synced', { robber: room.robber });
        }

        // Broadcast updated players list to the WHOLE room so other clients
        // (e.g., players already sitting in the lobby) see the returning player
        // as connected again with the SAME player entry (no duplicates)
        io.to(roomCode).emit('player-joined', {
            player: room.players.find(p => p.id === socket.id) || null,
            players: room.players
        });

        // If the previous game has ended, do NOT send resume-game events.
        // Players returning to the room lobby simply ignore this event, while
        // a client still sitting on the game page re-shows the victory overlay.
        if (room.status === 'game-over') {
            socket.emit('game-over', {
                winnerId: room.winnerId,
                message: 'Game over',
                players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
            });
            return;
        }

        // Ресурси и ПО гравця (Issue #6): без цього після rejoin клієнт знову
        // стартував з порожніми лічильниками, хоч сервер тримав актуальні значення.
        if (room.playerResources instanceof Map) {
            const resData = {};
            for (const [pid, res] of room.playerResources) {
                if (pid) resData[pid] = res;
            }
            socket.emit('resources-synced', { resources: resData, source: 'rejoin' });
        }
        if (room.playerVP instanceof Map && room.playerVP.size > 0) {
            socket.emit('vp-synced', {
                playerId: socket.id,
                vp: room.playerVP.get(socket.id) || 0,
                playerVP: getPublicVictoryPointsForRoom(room)
            });
        }

        // Send game state based on current phase
        if (room.gamePhase === 'dice-roll') {
            const diceRolls = Array.from(room.diceRolls.entries()).map(([playerId, total]) => ({ playerId, total }));
            const playersList = room.players.map(p => ({ id: p.id, name: p.name }));
            // Emit start-dice-phase (primary event)
            socket.emit('start-dice-phase', {
                players: playersList,
                diceRolls
            });
            // Also emit game-state-sync as a fallback (in case start-dice-phase was missed)
            socket.emit('game-state-sync', {
                gamePhase: room.gamePhase,
                players: playersList,
                diceRolls: diceRolls
            });
        } else if (room.gamePhase === 'initial-build') {
            const currentPlayerId = room.initialBuildOrder[room.currentInitialBuildIndex]?.playerId;
            
            // Send state sync
            socket.emit('game-state-sync', {
                gamePhase: room.gamePhase,
                currentPlayerId: currentPlayerId,
                initialBuildOrder: room.initialBuildOrder,
                currentIndex: room.currentInitialBuildIndex,
                // Список гравців для панелі черги ходів після rejoin (ніки/кольори)
                players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar })),
                buildings: getBuildingsArray(room)
            });

            // Explicitly send turn events
            if (currentPlayerId === socket.id) {
                socket.emit('initial-build-your-turn', {
                    playerId: socket.id,
                    order: room.initialBuildOrder
                });
            } else if (currentPlayerId) {
                const yourPosition = room.initialBuildOrder.findIndex(p => p.playerId === socket.id);
                socket.emit('initial-build-waiting', {
                    currentPlayerId: currentPlayerId,
                    yourPosition: yourPosition,
                    order: room.initialBuildOrder
                });
            }
        } else if (room.gamePhase === 'regular-turn') {
            const currentPlayerId = room.turnOrder[room.currentTurnIndex];
            socket.emit('game-state-sync', {
                gamePhase: room.gamePhase,
                currentTurnPlayerId: currentPlayerId,
                turnOrder: room.turnOrder,
                buildings: getBuildingsArray(room)
            });
            if (currentPlayerId === socket.id) {
                socket.emit('your-turn', {
                    playerId: currentPlayerId,
                    mustRollDice: !room.turnState.diceRolled
                });
            } else {
                socket.emit('waiting-for-turn', {
                    currentPlayerId: currentPlayerId,
                    yourPosition: room.turnOrder.indexOf(socket.id)
                });
            }
        }
    });

    // Client can explicitly request current game state (fallback if events were missed)
    socket.on('request-game-state', ({ roomCode, rejoinToken }) => {
        console.log('[server] request-game-state', { roomCode, socketId: socket.id });
        const room = rooms.get(roomCode);
        if (!room) return;

        let player = room.players.find(p => p.id === socket.id);
        const previousId = player ? socket.id : resolveRejoinToken(room, rejoinToken);
        if (!player && previousId) {
            player = room.players.find(entry => entry.id === previousId);
            if (player) {
                remapPlayerIdEverywhere(room, previousId, socket.id);
                player = room.players.find(entry => entry.id === socket.id);
                clearDisconnectTimer(roomCode, previousId);
                socket.join(roomCode);
            }
        }
        if (!player) {
            console.warn('[server] request-game-state: invalid rejoin credential', { roomCode, socketId: socket.id });
            return;
        }
        issueRejoinToken(room, socket.id, socket);

        // If the previous game has ended, report the final result instead of
        // resume-game events (clients in the room lobby ignore this event)
        if (room.status === 'game-over') {
            socket.emit('game-over', {
                winnerId: room.winnerId,
                message: 'Game over',
                players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
            });
            return;
        }

        // Send map and buildings always
        if (room.gameState) socket.emit('game-started', { mapSeed: room.gameState });
        if (room.buildings) {
            socket.emit('sync-buildings', { buildings: getBuildingsArray(room) });
        }
        
        // Send current robber state
        if (room.robber) {
            socket.emit('robber-synced', { robber: room.robber });
        }
        
        syncDevCardsToSocket(socket, room);

        // Ресурси и ПО (Issue #6): клієнт надсилає request-game-state ДВІЧІ при кожному
        // rejoin (одразу + через 2 с). Якщо resources-synced/vp-synced з rejoin-room
        // було втрачено (race, рання гілка return, перезапуск сокета) — повернення
        // лишалось з НУЛЬОВИМИ лічильниками («у гравця пропали всі ресурси»).
        // Повторюємо повний синк тут: події ідемпотентні (повна серверна правда).
        if (room.playerResources instanceof Map && room.playerResources.size > 0) {
            const resSyncData = {};
            for (const [pid, res] of room.playerResources) {
                if (pid) resSyncData[pid] = res;
            }
            socket.emit('resources-synced', { resources: resSyncData, source: 'request-game-state' });
        }
        if (room.playerVP instanceof Map && room.playerVP.size > 0) {
            socket.emit('vp-synced', {
                playerId: socket.id,
                vp: room.playerVP.get(socket.id) || 0,
                playerVP: getPublicVictoryPointsForRoom(room)
            });
        }

        if (room.gamePhase === 'dice-roll') {
            const diceRolls = Array.from(room.diceRolls.entries()).map(([playerId, total]) => ({ playerId, total }));
            const playersList = room.players.map(p => ({ id: p.id, name: p.name }));
            // Emit start-dice-phase (primary event)
            socket.emit('start-dice-phase', {
                players: playersList,
                diceRolls
            });
            // Also emit game-state-sync as a fallback (in case start-dice-phase was missed)
            socket.emit('game-state-sync', {
                gamePhase: room.gamePhase,
                players: playersList,
                diceRolls: diceRolls
            });
        } else if (room.gamePhase === 'initial-build') {
            const currentPlayerId = room.initialBuildOrder[room.currentInitialBuildIndex]?.playerId;
            socket.emit('game-state-sync', {
                gamePhase: room.gamePhase,
                currentPlayerId: currentPlayerId,
                initialBuildOrder: room.initialBuildOrder,
                currentIndex: room.currentInitialBuildIndex,
                // Список гравців для панелі черги ходів після rejoin (ніки/кольори)
                players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar })),
                buildings: getBuildingsArray(room)
            });

            if (currentPlayerId === socket.id) {
                socket.emit('initial-build-your-turn', {
                    playerId: socket.id,
                    order: room.initialBuildOrder
                });
            } else if (currentPlayerId) {
                const yourPosition = room.initialBuildOrder.findIndex(p => p.playerId === socket.id);
                socket.emit('initial-build-waiting', {
                    currentPlayerId: currentPlayerId,
                    yourPosition: yourPosition,
                    order: room.initialBuildOrder
                });
            }
        } else if (room.gamePhase === 'regular-turn') {
            const currentPlayerId = room.turnOrder[room.currentTurnIndex];
            socket.emit('game-state-sync', {
                gamePhase: room.gamePhase,
                currentTurnPlayerId: currentPlayerId,
                turnOrder: room.turnOrder,
                buildings: getBuildingsArray(room)
            });
            if (currentPlayerId === socket.id) {
                socket.emit('your-turn', {
                    playerId: currentPlayerId,
                    mustRollDice: !room.turnState.diceRolled
                });
            } else {
                socket.emit('waiting-for-turn', {
                    currentPlayerId: currentPlayerId,
                    yourPosition: room.turnOrder.indexOf(socket.id)
                });
            }
        }
    });

    // Change player color
    socket.on('change-color', ({ roomCode, playerId, color }) => {
        const room = rooms.get(roomCode);
        if (!room) return;

        const player = room.players.find(p => p.id === playerId);
        if (!player) return;

        const usedColors = new Set(room.players.filter(p => p.id !== playerId).map(p => p.color).filter(c => c));
        if (usedColors.has(color)) {
            socket.emit('color-change-failed', { playerId, color, message: 'Цей колір вже зайнятий' });
            return;
        }

        player.color = color;

        io.to(roomCode).emit('color-changed', {
            playerId,
            color,
            players: room.players
        });
    });

    // Get rooms list
    socket.on('get-rooms', () => {
        socket.emit('rooms-list', getRoomsList());
    });

    // The client cannot replace the server-generated map.
    socket.on('store-map', ({ roomCode } = {}) => {
        const room = rooms.get(roomCode);
        if (room && room.host === socket.id &&
            (room.status === 'waiting' || room.status === 'game-over')) {
            if (!room.gameState) room.gameState = generateServerMap();
            room.topology = createServerTopology(room.gameState);
        }
    });

    // Rebuild topology from the server's board data; never trust client geometry.
    socket.on('store-topology', ({ roomCode }) => {
        const room = rooms.get(roomCode);
        if (room && room.host === socket.id) {
            room.topology = createServerTopology(room.gameState);
        }
    });

    // Start game
    socket.on('start-game', ({ roomCode }) => {
        const room = rooms.get(roomCode);
        if (room && room.host === socket.id) {
            if (room.gameStarted) return;
            if (!room.topology) room.topology = createServerTopology(room.gameState);
            if (!room.topology) {
                socket.emit('action-error', { message: 'Не вдалося підготувати ігрове поле.' });
                return;
            }
            // Mark room as in-game
            room.status = 'in-game';
            room.gameStarted = true;
            
            // Initialize game phase
            room.gamePhase = 'dice-roll';
            room.diceRolls = new Map();
            room.initialBuildOrder = [];
            room.currentInitialBuildIndex = 0;
            room.initialBuildRoundComplete = false;
            room.buildings = new Map();

            // Навігаційне вікно: клієнти ЗАРАЗ переїдуть зі splash на index
            // (старі splash-сокети при цьому помруть). Без цього вікна сервер
            // трактував їх як справжні дисконнекти і розсиляв фальшиві
            // «Гравець X відключився» на фазі кубиків.
            // Вікно зникне і раніше 20 с: у rejoin-room grace обнуляється,
            // щойно ВСІ гравці повернулись в катку (інакше реальний вихід
            // на фазі кубиків лишався без сповіщення).
            room.navigationGraceUntil = Date.now() + 20000;

            
            // Reset leftover per-game state from a previous game
            // (e.g., when a new game is started from the room lobby after game-over)
            room.turnOrder = [];
            room.currentTurnIndex = 0;
            room.turnState = {
                diceRolled: false,
                actionsLocked: true,
                robberMovePending: false,
                roadsCardUsed: false
            };
            room.freeRoads = new Map();
            room.turnNumber = 0;
            room.largestArmy = { holderId: null, level: 0 };
            room.longestRoad = { holderId: null, level: 0 };
            room.winnerId = null;
            room.restartReady = new Set();
            room.restarting = false;
            room.restartBlocked = false;
            room.playerVP = new Map();
            
            // Initialize robber on desert hex (desert is always at center 0,0,0 in generateMap)
            let desertHexKey = '0,0,0';
            if (room.gameState && room.gameState.resources) {
                for (const [key, res] of Object.entries(room.gameState.resources)) {
                    if (res === 'desert') {
                        desertHexKey = key;
                        break;
                    }
                }
            }
            room.robber = { hexKey: desertHexKey, placedBy: null };
            room.devCardHands = new Map();
            room.knightCards = new Map();
            room.playerResources = new Map();
            
            // Initialize dev card deck (shared among all players)
            room.devCardDeck = createDevCardDeck();
            
            // Initialize dev card hands for all players
            for (const p of room.players) {
                room.devCardHands.set(p.id, []);
                room.knightCards.set(p.id, 0);
                room.playerResources.set(p.id, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
            }
            // NOTE: No cards are dealt at game start - players must BUY dev cards
            // with resources (geese + water + stone) during the game.
            
            // Send map seed for synchronization
            const mapSeed = room.gameState || {
                center: {q:0,r:0,s:0},
                ring1: [],
                ring2: [],
                ring3: [],
                resources: {},
                numbers: {}
            };
            
            // Notify all players to start dice phase
            io.to(roomCode).emit('game-started', { mapSeed });
            io.to(roomCode).emit('start-dice-phase', { 
                players: room.players.map(p => ({ id: p.id, name: p.name }))
            });
            
            // Update room list for all clients
            io.emit('rooms-list', getRoomsList());
        }
    });

    // Handle dice roll during initial phase (2 dice, sum 2-12)
    socket.on('dice-roll', ({ roomCode, playerId }) => {
        const room = rooms.get(roomCode);
        if (!room || room.status === 'game-over' || room.gamePhase !== 'dice-roll') return;
        
        // Кидати може лише РЕАЛЬНИЙ учасник кімнати і лише від свого імені:
        // кидок «примари» ламав лічильник («Очікування гравців... (2/3)»),
        // порядок початкового будівництва і блокував старт катки.
        if (playerId !== socket.id) return;
        if (!room.players.some(p => p.id === socket.id)) return;
        
        // Сервер генерує випадкові кубики — клієнт не може підробити результат
        // початкового кидка для визначення черги ходу
        const die1 = crypto.randomInt(1, 7);
        const die2 = crypto.randomInt(1, 7);
        const total = die1 + die2;
        
        // Store the dice roll
        if (room.diceRolls.has(playerId)) {
            socket.emit('action-error', { message: 'Ви вже кинули кубик!' });
            return;
        }
        room.diceRolls.set(playerId, total);
        
        // Broadcast to all players
        io.to(roomCode).emit('player-dice-rolled', { 
            playerId, 
            total,
            die1,
            die2,
            rollsCount: room.diceRolls.size,
            totalPlayers: room.players.length
        });
        
        // Check if all players have rolled
        if (room.diceRolls.size === room.players.length) {
            // ВАЖЛИВО (гейт): чекаємо карту від хозяїна (matchmaking-start-game), перш ніж
            // починати початкове будівництво. Без карти клієнти будують "у повітря"
            // (у них ще своя локально згенерована дошка), а пізній matchmaking-start-game
            // стер би вже поставлені будівлі (room.buildings = new Map()) — звідси
            // "зниклі поселення" і "Ви повинні побудувати 1 село та 2 дороги".
            if (!room.gameState) {
                console.log('[dice-roll] всі кинули, але карта ще не надійшла — чекаємо matchmaking-start-game');
                return;
            }
            checkDiceRollsComplete(roomCode, room);
        }
    });
    
    // Handle initial build - player ends their turn (1 settlement + 2 roads per player, one by one)
    socket.on('initial-build-end-turn', ({ roomCode, playerId }) => {
        const room = rooms.get(roomCode);
        if (!room || room.status === 'game-over' || room.gamePhase !== 'initial-build') return;
        if (playerId !== socket.id || !room.players.some(p => p.id === socket.id)) return;
        
        // Verify it's this player's turn
        const currentPlayerId = room.initialBuildOrder[room.currentInitialBuildIndex]?.playerId;
        if (currentPlayerId !== playerId) {
            socket.emit('action-error', { message: 'Зараз не ваш хід!' });
            return;
        }
        
        // Use SERVER-SIDE progress instead of trusting client data
        const progress = room.initialBuildProgress.get(playerId) || { settlements: 0, roads: 0 };
        
        // Validate that the player has built the required items (using server data)
        if (progress.settlements < 1 || progress.roads < 2) {
            socket.emit('action-error', { message: 'Ви повинні побудувати 1 село та 2 дороги!' });
            return;
        }
        
        // Move to next player
        room.currentInitialBuildIndex++;
        
        // Check if all players have built
        if (room.currentInitialBuildIndex >= room.initialBuildOrder.length) {
            // All players finished! Start regular turns
            room.gamePhase = 'regular-turn';
            room.currentTurnIndex = 0;
            
            // Reset turn state
            room.turnState = {
                diceRolled: false,
                actionsLocked: true,
                robberMovePending: false,
                roadsCardUsed: false
            };
            room.freeRoads = new Map();
            room.turnNumber = 0;
            
            // Sync buildings to ALL players before starting regular game
            syncBuildingsToRoom(roomCode, room);
            
            // Notify all players that regular gameplay starts
            const firstPlayerId = room.turnOrder[0];
            io.to(roomCode).emit('regular-game-start', {
                turnOrder: room.turnOrder,
                firstPlayerId: firstPlayerId
            });
            
            // Notify the first player it's their turn
            io.to(firstPlayerId).emit('your-turn', {
                playerId: firstPlayerId,
                mustRollDice: true
            });
            
            // Notify others they're waiting
            for (let i = 1; i < room.turnOrder.length; i++) {
                const pid = room.turnOrder[i];
                io.to(pid).emit('waiting-for-turn', {
                    currentPlayerId: firstPlayerId,
                    yourPosition: i
                });
            }
        } else {
            // Notify next player to build
            const nextPlayerId = room.initialBuildOrder[room.currentInitialBuildIndex].playerId;
            
            // Send all current buildings so all players can see them
            const buildingsData = getBuildingsArray(room);
            
            // Tell next player it's their turn (with buildings data)
            io.to(nextPlayerId).emit('initial-build-your-turn', {
                playerId: nextPlayerId,
                order: room.initialBuildOrder,
                buildings: buildingsData
            });
            
            // Update build phase overlay for remaining players
            io.to(roomCode).emit('initial-build-next-player', {
                currentPlayerId: nextPlayerId,
                currentIndex: room.currentInitialBuildIndex,
                order: room.initialBuildOrder,
                buildings: buildingsData
            });
            
            // Tell the ended player they're done (with buildings for sync)
            io.to(playerId).emit('initial-build-your-done', {
                nextPlayerId: nextPlayerId,
                buildings: buildingsData
            });
            
            // Broadcast buildings to ALL players so everyone sees them visually
            syncBuildingsToRoom(roomCode, room);
            
            // Tell all waiting players about update
            for (let i = room.currentInitialBuildIndex + 1; i < room.initialBuildOrder.length; i++) {
                const pid = room.initialBuildOrder[i].playerId;
                io.to(pid).emit('initial-build-waiting', {
                    currentPlayerId: nextPlayerId,
                    yourPosition: i - room.currentInitialBuildIndex,
                    order: room.initialBuildOrder
                });
            }
        }
    });

    // Handle regular dice roll request — сервер генерує кубики сам,
    // клієнт не може підробити значення (захист від хаків типу «завжди 6 і 6»)
    socket.on('regular-dice-roll', ({ roomCode, playerId }) => {
        const room = rooms.get(roomCode);
        if (!room || room.status === 'game-over' || room.gamePhase !== 'regular-turn') return;
        
        // Лише реальний учасник кімнати і лише від свого імені
        if (playerId !== socket.id) return;
        if (!room.players.some(p => p.id === socket.id)) return;
        
        // Verify it's this player's turn
        const currentPlayerId = room.turnOrder[room.currentTurnIndex];
        if (currentPlayerId !== playerId) {
            socket.emit('action-error', { message: 'Зараз не ваш хід!' });
            return;
        }
        
        // Check if already rolled
        if (room.turnState.diceRolled) {
            socket.emit('action-error', { message: 'Ви вже кинули кубик!' });
            return;
        }
        
        // Сервер генерує випадкові кубики — клієнт не надсилає die1/die2
        const die1 = crypto.randomInt(1, 7);
        const die2 = crypto.randomInt(1, 7);
        const total = die1 + die2;
        
        // Mark that dice has been rolled
        room.turnState.diceRolled = true;
        room.turnState.actionsLocked = false;
        room.turnState.lastRoll = total;
        room.turnState.robberMovePending = total === 7;
        
        // Broadcast dice result to ALL players (for resource collection)
        io.to(roomCode).emit('regular-dice-rolled', {
            playerId,
            total,
            die1,
            die2,
            canActNow: true // only the roller can act
        });
        
        // ===== SERVER-SIDE RESOURCE COLLECTION =====
        // Initialize player resources if needed
        if (!room.playerResources) {
            room.playerResources = new Map();
        }
        for (const p of room.players) {
            if (!room.playerResources.has(p.id)) {
                room.playerResources.set(p.id, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
            }
        }
        
        // Collect resources for each player based on their buildings
        const resourceGains = new Map(); // playerId -> {resource: count}
        for (const p of room.players) {
            resourceGains.set(p.id, {});
        }
        
        // Get robber hex key
        const robberHexKey = room.robber?.hexKey || null;
        
        // A roll of seven moves the robber instead of producing resources.
        if (total !== 7) for (const [buildingKey, building] of room.buildings) {
            if (building.type !== 'settlement' && building.type !== 'city') continue;
            
            const vertexKey = building.vertexKey || building.key;
            if (!vertexKey) continue;
            
            // Find adjacent hexes for this vertex
            const vertexData = room.topology?.vertices?.get(vertexKey);
            if (!vertexData || !vertexData.hexes) continue;
            
            const multiplier = building.type === 'city' ? 2 : 1;
            
            // Check each adjacent hex
            for (const hex of vertexData.hexes) {
                const hexKeyStr = hex.q + ',' + hex.r + ',' + hex.s;
                const hexNumber = room.gameState?.numbers?.[hexKeyStr];
                const hexResource = room.gameState?.resources?.[hexKeyStr];
                
                // Skip if number doesn't match dice total
                if (hexNumber !== total) continue;
                
                // Skip desert
                if (!hexResource || hexResource === 'desert') continue;
                
                // Check if robber is on this hex
                if (robberHexKey !== hexKeyStr) {
                    // Normal resource collection
                    const playerId = building.playerId;
                    if (resourceGains.has(playerId)) {
                        resourceGains.get(playerId)[hexResource] = (resourceGains.get(playerId)[hexResource] || 0) + multiplier;
                    }
                }
            }
        }
        
        // Apply resource gains to player resources
        const resourceUpdates = {};
        for (const [playerId, gains] of resourceGains) {
            const playerRes = room.playerResources.get(playerId);
            if (!playerRes) continue;
            
            let totalGained = 0;
            for (const [resource, count] of Object.entries(gains)) {
                playerRes[resource] += count;
                totalGained += count;
            }
            
            if (totalGained > 0) {
                resourceUpdates[playerId] = { ...playerRes };
            }
        }
        
        // Send resource collection data to all players
        io.to(roomCode).emit('collect-resources', {
            diceTotal: total,
            resourceUpdates: resourceUpdates,
            robberHexKey: robberHexKey
        });

        // Авторитетний ПОВНИЙ синк ресурсів після виробництва. Клієнт жорстко
        // виставляє лічильники за серверною правдою — це лікує десинк
        // «попап «Отримано ресурси!» показується, а лічильники не змінюються»,
        // який виникав, коли локальна модель розходилась із server truth
        // (phantom-нарахування, rejoin, застарілі sync-resources від клієнта).
        const syncedResources = {};
        for (const [pid, res] of room.playerResources) {
            syncedResources[pid] = res;
        }
        io.to(roomCode).emit('resources-synced', { resources: syncedResources });
        
        // Check for victory (player reached 10 VP) after resource collection
        checkVictory(roomCode, room);
        
        // Sync buildings after dice roll (in case robber moved, etc.)
        syncBuildingsToRoom(roomCode, room);
    });

    // Handle end turn
    socket.on('end-turn', ({ roomCode, playerId }) => {
        try {
            const room = rooms.get(roomCode);
            if (!room || room.status === 'game-over' || room.gamePhase !== 'regular-turn') return;
            if (playerId !== socket.id || !room.players.some(p => p.id === socket.id)) return;
            
            // Verify it's this player's turn
            const currentPlayerId = room.turnOrder[room.currentTurnIndex];
            if (currentPlayerId !== playerId) {
                socket.emit('action-error', { message: 'Зараз не ваш хід!' });
                return;
            }
            if (!room.turnState.diceRolled || room.turnState.robberMovePending ||
                (room.pendingKnightCards && room.pendingKnightCards.has(socket.id))) {
                socket.emit('action-error', { message: 'Спочатку завершіть кидок і розмістіть розбійника!' });
                return;
            }
            if (room.freeRoads) room.freeRoads.set(socket.id, 0);
            
            // Reset turn state
            room.turnState = {
                diceRolled: false,
                actionsLocked: true,
                robberMovePending: false,
                roadsCardUsed: false
            };
            room.turnNumber = (room.turnNumber || 0) + 1;
            
            // Move to next player
            room.currentTurnIndex = (room.currentTurnIndex + 1) % room.turnOrder.length;
            
            // Sync buildings to ALL players before notifying next turn
            syncBuildingsToRoom(roomCode, room);
            
            // Notify the player who ended their turn
            io.to(playerId).emit('turn-ended', {
                nextPlayerId: room.turnOrder[room.currentTurnIndex]
            });
            
            // Notify the next player it's their turn
            const nextPlayerId = room.turnOrder[room.currentTurnIndex];
            io.to(nextPlayerId).emit('your-turn', {
                playerId: nextPlayerId,
                mustRollDice: true
            });
            
            // Notify others who is playing now
            for (let i = 0; i < room.turnOrder.length; i++) {
                const pid = room.turnOrder[i];
                if (pid !== nextPlayerId && pid !== playerId) {
                    io.to(pid).emit('waiting-for-turn', {
                        currentPlayerId: nextPlayerId,
                        yourPosition: i
                    });
                }
            }
            
            // Broadcast game-state-sync to ALL players in the room as a fallback
            // This ensures that even if your-turn event is lost (e.g., sent to old socket ID),
            // the next player will still receive the game state and know it's their turn
            io.to(roomCode).emit('game-state-sync', {
                gamePhase: room.gamePhase,
                currentTurnPlayerId: nextPlayerId,
                turnOrder: room.turnOrder,
                buildings: getBuildingsArray(room)
            });
        } catch (error) {
            console.error('Error in end-turn handler:', error);
            socket.emit('action-error', { message: 'Помилка завершення ходу' });
        }
    });

    // Sync a building action to all players (with validation)
    socket.on('sync-build', ({ roomCode, type, data }) => {
        const room = rooms.get(roomCode);
        if (!room || room.status === 'game-over') return;
        
        const player = room.players.find(p => p.id === socket.id);
        if (!player) return;
        const rejectBuild = message => {
            emitActionError(socket, room, message);
            socket.emit('sync-buildings', { buildings: getBuildingsArray(room) });
        };
        if (!data || !['road', 'settlement', 'city'].includes(type)) {
            rejectBuild('Невірна дія будівництва!');
            return;
        }

        const key = type === 'road' ? data.edgeKey : data.vertexKey;
        if (typeof key !== 'string' || !key) {
            rejectBuild('Невірне місце будівництва!');
            return;
        }
        if (!room.topology ||
            (type === 'road' && !room.topology.edges.has(key)) ||
            (type !== 'road' && !room.topology.vertices.has(key))) {
            rejectBuild('Сервер не має перевіреної топології поля.');
            return;
        }
        if (room.gamePhase === 'initial-build' && type === 'city') {
            rejectBuild('Під час початкового будівництва міста не будуються.');
            return;
        }
        
        // VALIDATION: будівництво можливе лише у фазах initial-build/regular-turn.
        // У фазі dice-roll (зокрема, поки чекаємо карту від хозяїна — гейт переходу
        // в initial-build) будувати заборонено, інакше такі будівлі стер би пізній
        // matchmaking-start-game.
        if (room.gamePhase !== 'initial-build' && room.gamePhase !== 'regular-turn') {
            rejectBuild('Спочатку киньте кубики!');
            return;
        }

        // VALIDATION: For cities, check if it's the player's own settlement first
        if (type === 'city') {
            const existing = room.buildings.get(key);
            if (!existing || existing.playerId !== socket.id || existing.type !== 'settlement') {
                rejectBuild('Не можна покращити це місто!');
                return;
            }
        }
        // VALIDATION: Check if building spot is already taken (for non-city buildings)
        else if (room.buildings.has(key)) {
            rejectBuild('Це місце вже зайняте!');
            return;
        }
        
        // VALIDATION: During initial build, only current builder can place
        if (room.gamePhase === 'initial-build') {
            const currentBuilderId = room.initialBuildOrder[room.currentInitialBuildIndex]?.playerId;
            if (currentBuilderId !== socket.id) {
                rejectBuild('Зараз не ваш хід!');
                return;
            }
        }
        // VALIDATION: During regular turn phase, check if it's this player's turn
        if (room.gamePhase === 'regular-turn') {
            const currentPlayerId = room.turnOrder[room.currentTurnIndex];
            if (currentPlayerId !== socket.id) {
                rejectBuild('Зараз не ваш хід!');
                return;
            }
        }
        
        // Check if dice has been rolled (only during regular turn, not initial-build)
        if (room.gamePhase === 'regular-turn' && room.turnState &&
            (room.turnState.actionsLocked || room.turnState.robberMovePending ||
                (room.pendingKnightCards && room.pendingKnightCards.has(socket.id)))) {
            rejectBuild('Спочатку киньте кубики!');
            return;
        }
        
        // VALIDATION: During initial build, check limits
        if (room.gamePhase === 'initial-build') {
            const progress = room.initialBuildProgress.get(socket.id) || { settlements: 0, roads: 0 };
            if (type === 'settlement' && progress.settlements >= 1) {
                rejectBuild('Ви вже побудували 1 поселення під час початкового будівництва!');
                return;
            }
            if (type === 'road' && progress.roads >= 2) {
                rejectBuild('Ви вже побудували 2 дороги під час початкового будівництва!');
                return;
            }
        }
        
        // SERVER-SIDE VALIDATION: Check topology rules
        if (room.topology) {
            if (type === 'road') {
                if (!room.topology.edges.has(key)) {
                    rejectBuild('Невірне місце для дороги!');
                    return;
                }
                const progress = room.initialBuildProgress.get(socket.id) || { settlements: 0, roads: 0 };
                if (room.gamePhase === 'initial-build' && progress.settlements < 1) {
                    rejectBuild('Спочатку побудуйте початкове поселення!');
                    return;
                }
                if (!isEdgeConnectedServer(key, socket.id, room)) {
                    rejectBuild('Дорога не з\'єднана з вашою мережею!');
                    return;
                }
            } else if (type === 'settlement') {
                if (!room.topology.vertices.has(key)) {
                    rejectBuild('Невірне місце для поселення!');
                    return;
                }
                // Don't build if too close to other settlements
                try {
                    if (!canPlaceSettlementServer(key, socket.id, room)) {
                        rejectBuild('Не можна будувати поселення тут (відстань або чужі дороги)!');
                        return;
                    }
                    if (room.gamePhase === 'regular-turn' &&
                        !isVertexConnectedServer(key, socket.id, room)) {
                        rejectBuild('Поселення має бути з\'єднане з вашою дорогою!');
                        return;
                    }
                } catch (e) {
                    console.error('Помилка у canPlaceSettlementServer:', e);
                    rejectBuild('Помилка перевірки поселення!');
                    return;
                }
            } else if (type === 'city') {
                if (!room.topology.vertices.has(key)) {
                    rejectBuild('Невірне місце для міста!');
                    return;
                }
                // City can only be built on own settlement
                const existing = room.buildings.get(key);
                if (!existing || existing.playerId !== socket.id || existing.type !== 'settlement') {
                    rejectBuild('Не можна покращити це місто!');
                    return;
                }
            }
        }

        const pieceCounts = { road: 0, settlement: 0, city: 0 };
        for (const building of room.buildings.values()) {
            if (building.playerId === socket.id && pieceCounts[building.type] !== undefined) {
                pieceCounts[building.type]++;
            }
        }
        if ((type === 'road' && pieceCounts.road >= 15) ||
            (type === 'settlement' && pieceCounts.settlement >= 5) ||
            (type === 'city' && pieceCounts.city >= 4)) {
            rejectBuild('Немає вільних фігур для будівництва!');
            return;
        }
        
        // ===== СЕРВЕР СПИСУЄ РЕСУРСИ ЗА БУДІВНИЦТВО (авторитетно) =====
        // Клієнт більше не може просто не списати реси чи надісати хибну кількість.
        const BUILD_COSTS = {
            road: { wood: 1, brick: 1 },
            settlement: { wood: 1, brick: 1, geese: 1, water: 1 },
            city: { stone: 3, water: 2 }
        };
        const isInitialPlacement = room.gamePhase === 'initial-build';
        if (!room.freeRoads) room.freeRoads = new Map();
        const playerFreeRoads = room.freeRoads && room.freeRoads.get(socket.id) || 0;
        const isFreeRoad = type === 'road' && playerFreeRoads > 0;
        const cost = BUILD_COSTS[type];
        if (cost && !isInitialPlacement && !isFreeRoad) {
            if (!room.playerResources) room.playerResources = new Map();
            let playerRes = room.playerResources.get(socket.id);
            if (!playerRes) {
                playerRes = { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 };
                room.playerResources.set(socket.id, playerRes);
            }
            // Перевіряємо чи вистачає ресурсів
            for (const [res, amount] of Object.entries(cost)) {
                if ((playerRes[res] || 0) < amount) {
                    rejectBuild('Недостатньо ресурсів для будівництва!');
                    return;
                }
            }
            // Списуємо ресурси
            for (const [res, amount] of Object.entries(cost)) {
                playerRes[res] -= amount;
            }
            room.playerResources.set(socket.id, playerRes);
            // Розсилаємо оновлені реси всім (авторитетний стан)
            syncResourcesToRoom(roomCode, room);
        }

        // Store building with player info for validation
        room.buildings.set(key, {
            playerId: socket.id,
            color: player.color,
            type: type,
            edgeKey: data.edgeKey,
            vertexKey: data.vertexKey
        });
        if (isFreeRoad) {
            room.freeRoads.set(socket.id, playerFreeRoads - 1);
        }

        // Update initial build progress
        if (room.gamePhase === 'initial-build') {
            const progress = room.initialBuildProgress.get(socket.id) || { settlements: 0, roads: 0 };
            if (type === 'settlement') progress.settlements++;
            if (type === 'road') progress.roads++;
            room.initialBuildProgress.set(socket.id, progress);
        }
        
        // Broadcast to all players in room (including sender for confirmation)
        io.to(roomCode).emit('building-synced', {
            type,
            data: {
                ...data,
                playerId: socket.id,
                color: player.color
            },
            buildings: getBuildingsArray(room)
        });
        
        // Also sync buildings to ALL players so everyone sees the update
        syncBuildingsToRoom(roomCode, room);
        
        // Recompute the longest road medal (with escalation) whenever ANY building is placed,
        // because a new settlement/city can break the holder's longest road.
        // Например: if the holder builds a settlement in the middle of their longest road,
        // the road segments get split and the medal must be recalculated.
        updateLongestRoad(room, roomCode);

        // Check for victory after any building is placed (e.g. building a city to reach 10 VP)
        checkVictory(roomCode, room);
    });

    // Handle game actions
    socket.on('game-action', (data) => {
        if (!data || typeof data !== 'object') return;
        const { roomCode, action, payload } = data;
        const room = rooms.get(roomCode);
        if (!room || room.status === 'game-over') return;
        if (!room.players.some(p => p.id === socket.id)) return;

        const requireCurrentTurnAfterRoll = () => {
            if (!isPlayersRegularTurn(room, socket.id)) {
                emitActionError(socket, room, 'Зараз не ваш хід!');
                return false;
            }
            if (!room.turnState || !room.turnState.diceRolled || room.turnState.actionsLocked ||
                room.turnState.robberMovePending ||
                (room.pendingKnightCards && room.pendingKnightCards.has(socket.id))) {
                emitActionError(socket, room, 'Спочатку киньте кубики та розмістіть розбійника!');
                return false;
            }
            return true;
        };

        if (action === 'end-turn') {
            emitActionError(socket, room, 'Використовуйте запит завершення ходу.');
        } 
        else if (action === 'build') {
            emitActionError(socket, room, 'Використовуйте перевірений запит будівництва.');
        }
        else if (action === 'place-robber') {
            if (!payload || typeof payload.hexKey !== 'string' || !room.topology ||
                !room.topology.vertices || !room.gameState || !room.gameState.resources) {
                emitActionError(socket, room, 'Невірне місце для розбійника!');
                return;
            }

            const isKnightMove = !!(room.pendingKnightCards && room.pendingKnightCards.has(socket.id));
            const canMoveFromSeven = isPlayersRegularTurn(room, socket.id) &&
                room.turnState && room.turnState.robberMovePending;
            const resourcesOnBoard = room.gameState.resources;
            const targetResource = resourcesOnBoard[payload.hexKey];
            if ((!isKnightMove && !canMoveFromSeven) ||
                !Object.prototype.hasOwnProperty.call(resourcesOnBoard, payload.hexKey) ||
                payload.hexKey === room.robber?.hexKey ||
                (!isKnightMove && targetResource === 'desert') ||
                (isKnightMove && targetResource !== 'desert')) {
                emitActionError(socket, room, 'Розбійника зараз не можна розмістити тут!');
                return;
            }

            const adjacentBuildings = [];
            for (const [vertexKey, vertex] of room.topology.vertices) {
                if (!vertex || !Array.isArray(vertex.hexes)) continue;
                const touchesTarget = vertex.hexes.some(hex =>
                    hex && `${hex.q},${hex.r},${hex.s}` === payload.hexKey
                );
                if (!touchesTarget) continue;
                const building = room.buildings.get(vertexKey);
                if (building && (building.type === 'settlement' || building.type === 'city')) {
                    adjacentBuildings.push(building);
                }
            }

            if (!isKnightMove &&
                !adjacentBuildings.some(building => building.playerId !== socket.id)) {
                emitActionError(socket, room, 'Оберіть гекс із поселенням суперника!');
                return;
            }

            const robberPlayer = room.players.find(p => p.id === socket.id);
            room.robber = {
                hexKey: payload.hexKey,
                placedBy: socket.id,
                color: targetResource === 'desert' ? 'purple' : robberPlayer.color
            };

            if (isKnightMove) {
                room.pendingKnightCards.delete(socket.id);
                room.knightCards.set(socket.id, (room.knightCards.get(socket.id) || 0) + 1);
                updateLargestArmy(room, roomCode);
                syncDevCardsPrivately(room);
            } else {
                room.turnState.robberMovePending = false;
            }

            const victimIds = new Set(
                adjacentBuildings
                    .filter(building => building.playerId !== socket.id)
                    .map(building => building.playerId)
            );
            if (!room.playerResources) room.playerResources = new Map();
            if (!room.playerResources.has(socket.id)) {
                room.playerResources.set(socket.id, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
            }
            for (const victimId of victimIds) {
                if (!room.playerResources.has(victimId)) {
                    room.playerResources.set(victimId, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
                }

                const fromResources = room.playerResources.get(victimId);
                const toResources = room.playerResources.get(socket.id);
                const totalResources = RESOURCE_TYPES.reduce((sum, type) => sum + (fromResources[type] || 0), 0);
                const availableResources = RESOURCE_TYPES.filter(type => fromResources[type] > 0);
                const stolenResource = totalResources >= 7 && availableResources.length
                    ? availableResources[crypto.randomInt(availableResources.length)]
                    : null;

                if (stolenResource) {
                    fromResources[stolenResource]--;
                    toResources[stolenResource]++;
                }
                io.to(roomCode).emit('resource-stolen', {
                    fromPlayerId: victimId,
                    toPlayerId: socket.id,
                    resource: stolenResource,
                    success: stolenResource !== null,
                    hasEnoughCards: totalResources >= 7,
                    playerId: socket.id
                });
            }

            io.to(roomCode).emit('game-state-update', {
                type: 'robber-placed',
                robber: room.robber,
                gameState: room.gameState
            });
            io.to(roomCode).emit('robber-synced', { robber: room.robber });
            syncResourcesToRoom(roomCode, room);
        }
        else if (action === 'activate-knight') {
            if (!requireCurrentTurnAfterRoll()) return;
            const playerHand = room.devCardHands.get(socket.id) || [];
            const knightCard = playerHand.find(c =>
                c.type === 'knight' && !c.used && (!payload?.cardId || c.id === payload.cardId)
            );
            const robberHexKey = room.robber && room.robber.hexKey;
            const robberOnOwnTerritory = robberHexKey && Array.from(room.buildings.entries()).some(([key, building]) => {
                if (building.playerId !== socket.id ||
                    (building.type !== 'settlement' && building.type !== 'city')) return false;
                const vertex = room.topology?.vertices?.get(key);
                return vertex && Array.isArray(vertex.hexes) &&
                    vertex.hexes.some(hex => hex && `${hex.q},${hex.r},${hex.s}` === robberHexKey);
            });
            if (!knightCard || !robberOnOwnTerritory) {
                emitActionError(socket, room, 'Немає доступної карти лицаря або розбійник не на вашій території!');
                return;
            }
            knightCard.used = true;
            if (!room.pendingKnightCards) room.pendingKnightCards = new Map();
            room.pendingKnightCards.set(socket.id, knightCard);
            io.to(roomCode).emit('game-state-update', {
                type: 'knight-activated',
                playerId: socket.id,
                cardId: knightCard.id,
                gameState: room.gameState
            });
            io.to(roomCode).emit('knight-activated', { playerId: socket.id, cardId: knightCard.id });
            syncDevCardsPrivately(room);
        }
        else if (action === 'activate-roads') {
            if (!requireCurrentTurnAfterRoll()) return;
            if (room.turnState.roadsCardUsed) {
                emitActionError(socket, room, 'Карту доріг уже використано цього ходу!');
                return;
            }
            const playerHand = room.devCardHands.get(socket.id) || [];
            const roadsCard = playerHand.find(c =>
                c.type === 'roads' && !c.used && (!payload?.cardId || c.id === payload.cardId)
            );
            const roadCount = Array.from(room.buildings.values()).filter(b =>
                b.playerId === socket.id && b.type === 'road'
            ).length;
            if (!roadsCard || roadCount > 13) {
                emitActionError(socket, room, 'Немає доступної карти або місця для двох доріг!');
                return;
            }
            roadsCard.used = true;
            room.turnState.roadsCardUsed = true;
            if (!room.freeRoads) room.freeRoads = new Map();
            room.freeRoads.set(socket.id, 2);
            io.to(roomCode).emit('game-state-update', {
                type: 'roads-activated',
                playerId: socket.id,
                cardId: roadsCard.id,
                gameState: room.gameState
            });
            io.to(roomCode).emit('roads-activated', { playerId: socket.id, cardId: roadsCard.id });
            syncDevCardsPrivately(room);
        }
        else if (action === 'activate-plenty') {
            if (!requireCurrentTurnAfterRoll()) return;
            const selectedResources = payload && payload.resources;
            if (!Array.isArray(selectedResources) || selectedResources.length !== 2 ||
                selectedResources.some(resource => !RESOURCE_TYPES.includes(resource))) {
                emitActionError(socket, room, 'Для року достатку потрібно вибрати рівно два ресурси!');
                return;
            }
            const playerHand = room.devCardHands.get(socket.id) || [];
            const plentyCard = playerHand.find(c => c.type === 'plenty' && !c.used);
            if (!plentyCard) {
                emitActionError(socket, room, 'Немає невикористаної карти року достатку!');
                return;
            }
            if (!room.playerResources) room.playerResources = new Map();
            const playerRes = room.playerResources.get(socket.id) ||
                { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 };
            plentyCard.used = true;
            for (const resource of selectedResources) playerRes[resource]++;
            room.playerResources.set(socket.id, playerRes);
            syncResourcesToRoom(roomCode, room);
            io.to(roomCode).emit('game-state-update', {
                type: 'plenty-activated',
                playerId: socket.id,
                gameState: room.gameState
            });
            io.to(roomCode).emit('plenty-activated', { playerId: socket.id });
            syncDevCardsPrivately(room);
        }
        else if (action === 'sync-resources') {
            // ЗАБЛОКОВАНО: клієнт не може диктувати серверу кількість своїх ресурсів.
            // Сервер сам веде room.playerResources як авторитетне джерело правди.
            // Клієнт отримує оновлені реси через resources-synced від сервера.
            console.warn('[sync-resources] Ignored client resource sync — server is authoritative');
        }
        else if (action === 'monopoly') {
            if (!requireCurrentTurnAfterRoll()) return;
            const resource = payload && payload.resource;
            if (!RESOURCE_TYPES.includes(resource)) {
                emitActionError(socket, room, 'Невірний тип ресурсу!');
                return;
            }
            const monoPlayerHand = room.devCardHands.get(socket.id) || [];
            const monoCard = monoPlayerHand.find(c => c.type === 'monopoly' && !c.used);
            if (!monoCard) {
                emitActionError(socket, room, 'Немає невикористаної карти монополії!');
                return;
            }

            if (!room.playerResources) {
                room.playerResources = new Map();
            }
            if (!room.playerResources.has(socket.id)) {
                room.playerResources.set(socket.id, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
            }
            const myResources = room.playerResources.get(socket.id);
            monoCard.used = true;
            let totalStolen = 0;
            const stolenFrom = {};
            for (const player of room.players) {
                if (player.id === socket.id) continue;
                if (!room.playerResources.has(player.id)) {
                    room.playerResources.set(player.id, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
                }
                const playerRes = room.playerResources.get(player.id);
                const stolenCount = playerRes[resource] || 0;
                if (stolenCount > 0) {
                    playerRes[resource] -= stolenCount;
                    myResources[resource] += stolenCount;
                    totalStolen += stolenCount;
                    stolenFrom[player.id] = stolenCount;
                }
            }
            io.to(roomCode).emit('game-state-update', {
                type: 'monopoly-completed',
                playerId: socket.id,
                resource: resource,
                stolenCount: totalStolen,
                stolenFrom: stolenFrom,
                myResources: myResources
            });
            io.to(roomCode).emit('monopoly-completed', {
                playerId: socket.id,
                resource: resource,
                stolenCount: totalStolen,
                stolenFrom: stolenFrom,
                myResources: myResources
            });
            syncResourcesToRoom(roomCode, room);
            syncDevCardsPrivately(room);
        }
        else if (action === 'bank-trade') {
            if (!requireCurrentTurnAfterRoll()) return;
            const { fromResource, toResource } = payload || {};
            if (!RESOURCE_TYPES.includes(fromResource) || !RESOURCE_TYPES.includes(toResource) ||
                fromResource === toResource) {
                emitActionError(socket, room, 'Невірно обрано ресурси для обміну!');
                return;
            }
            const ratio = getBestTradeRatioServer(room, socket.id, fromResource);
            const playerRes = room.playerResources && room.playerResources.get(socket.id);
            if (!playerRes || (playerRes[fromResource] || 0) < ratio) {
                emitActionError(socket, room, 'Недостатньо ресурсів для обміну!');
                return;
            }
            playerRes[fromResource] -= ratio;
            playerRes[toResource] = (playerRes[toResource] || 0) + 1;
            syncResourcesToRoom(roomCode, room);
            socket.emit('bank-trade-completed', { fromResource, toResource, ratio });
        }
        else if (action === 'steal-resource') {
            emitActionError(socket, room, 'Крадіжка виконується лише сервером під час переміщення розбійника.');
        }
        else if (action === 'cancel-dev-card') {
            // A card is committed only together with its server-side effect;
            // client cancellation before activation must not roll back prior use.
        }
        else if (action === 'buy-dev-card') {
            if (!requireCurrentTurnAfterRoll()) return;
            const playerId = socket.id;
            if (!room.devCardHands) room.devCardHands = new Map();
            if (!room.devCardHands.has(playerId)) {
                room.devCardHands.set(playerId, []);
            }
            const playerRes = room.playerResources?.get(playerId);
            if (!playerRes || playerRes.stone < 1 || playerRes.geese < 1 || playerRes.water < 1) {
                emitActionError(socket, room, 'Недостатньо ресурсів для покупки карти!');
                return;
            }
            
            // Check if deck has cards
            if (!room.devCardDeck || room.devCardDeck.length === 0) {
                emitActionError(socket, room, 'Колода карт розвитку порожня!');
                return;
            }
            
            // Deduct resources
            playerRes.stone--;
            playerRes.geese--;
            playerRes.water--;
            syncResourcesToRoom(roomCode, room);
            
            // Draw card from deck
            const card = room.devCardDeck.pop();
            card.used = false;
            card.ownerId = playerId;
            
            // Add to player's hand
            room.devCardHands.get(playerId).push(card);
            
            // Broadcast to all players
            io.to(roomCode).emit('game-state-update', {
                type: 'dev-card-purchased',
                playerId: playerId,
                remainingDeckCount: room.devCardDeck.length
            });
            socket.emit('dev-card-purchased', {
                playerId: playerId,
                card: card,
                remainingDeckCount: room.devCardDeck.length,
                playerResources: playerRes
            });
            syncDevCardsPrivately(room);

            // Recompute the largest army medal (with escalation) and broadcast,
            // so the client gets updated UNUSED knight counts for army tracking.
            updateLargestArmy(room, roomCode);

            // Check for victory after buying a dev card (VP cards give +1 VP)
            checkVictory(roomCode, room);
        }
    });

    // Sync victory points from client — ЗАБЛОКОВАНО.
    // Сервер сам рахує ОП і розсилає vp-synced. Клієнт не може підробити свої очки.
    socket.on('sync-vp', ({ roomCode, playerId, vp }) => {
        console.warn('[sync-vp] Ignored client VP sync — server calculates VP authoritatively');
    });

    // Player votes to restart the game
    socket.on('restart-vote', ({ roomCode }) => {
        const room = rooms.get(roomCode);
        if (!room) return;
        
        // Check if game is over
        if (room.status !== 'game-over') return;
        
        // If restart is blocked (player left), don't accept votes
        if (room.restartBlocked) {
            socket.emit('action-error', { message: 'Рестарт заблоковано: гравець вийшов з гри' });
            return;
        }
        
        // Add player to restart ready set
        room.restartReady.add(socket.id);
        
        // Broadcast updated restart votes to all players
        io.to(roomCode).emit('restart-votes-updated', {
            readyCount: room.restartReady.size,
            totalPlayers: room.players.length,
            readyPlayers: Array.from(room.restartReady),
            players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
        });
        
        // Check if all players voted to restart
        if (room.restartReady.size >= room.players.length) {
            // All players ready - restart the game
            resetRoomForRestart(roomCode, room);
        }
    });

    // Leave room explicitly
    socket.on('leave-room', ({ roomCode }) => {
        const room = rooms.get(roomCode);
        if (room) {
            const playerIndex = room.players.findIndex(p => p.id === socket.id);
            if (playerIndex !== -1) {
                const wasHost = room.host === socket.id;
                const gameInProgress = !!room.gamePhase && room.status !== 'game-over';

                // Хозяїн вийшов з кімнати ДО початку гри (лобі) — кімната зникає автоматично.
                // У матчмейкінгу ПІД ЧАС катки хозяїн рівноцінний звичайному гравцю:
                // у нього є 1 хвилина на повернення, а таймер у суперника запускається
                // ЗРАЗУ (а не після якоїсь дії або миттєвого закриття кімнати).
                if (wasHost && !(room.isMatchmaking && gameInProgress)) {
                    io.to(roomCode).emit('room-closed', {
                        message: 'Хозяїн вийшов з кімнати'
                    });
                    rooms.delete(roomCode);
                    clearAllDisconnectTimersForRoom(roomCode);
                } else if (gameInProgress) {
                    // Гра триває: гравець, що вийшов, має 1 хвилину, щоб повернутися
                    // через rejoin-room. Якщо не повернеться — катку буде завершено
                    // автоматично (кімната закриється).
                    const leaver = room.players[playerIndex];
                    leaver.disconnected = true;
                    io.to(roomCode).emit('player-disconnected', {
                        playerId: socket.id,
                        playerName: leaver.name,
                        graceSeconds: Math.round(DISCONNECT_GRACE_MS / 1000)
                    });
                    scheduleDisconnectTimeout(room, leaver, socket.id);
                } else {
                    const leftPlayerName = (room.players[playerIndex] && room.players[playerIndex].name) || 'Гравець ' + socket.id.slice(0, 4);
                    room.players.splice(playerIndex, 1);

                    // If a player leaves during the restart voting phase (game over),
                    // remove them from the ready set so the vote count stays correct.
                    if (room.restartReady && room.restartReady.has(socket.id)) {
                        room.restartReady.delete(socket.id);
                    }

                    io.to(roomCode).emit('player-left', {
                        playerId: socket.id,
                        players: room.players
                    });

                    // If the game is over and a player left, block restart and notify all players
                    if (room.status === 'game-over' && room.players.length > 0) {
                        room.restartBlocked = true;

                        io.to(roomCode).emit('game-over-blocked', {
                            message: 'Гравець ' + leftPlayerName + ' вийшов з гри. Рестарт неможливий.',
                            leftPlayerId: socket.id,
                            leftPlayerName: leftPlayerName,
                            readyPlayers: Array.from(room.restartReady || []),
                            players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
                        });
                    }

                    // If room is empty, delete it
                    if (room.players.length === 0) {
                        rooms.delete(roomCode);
                        clearAllDisconnectTimersForRoom(roomCode);
                    }
                }

                // Update room list
                io.emit('rooms-list', getRoomsList());
            }
        }
    });

    // ===== MATCHMAKING HANDLERS =====

    // Join matchmaking queue
    socket.on('join-matchmaking', ({ playerName, avatar } = {}) => {
        playerName = normalizeDisplayName(playerName, 'Гравець', 32);
        console.log('[matchmaking] Player joining queue:', socket.id, playerName);

        // Гравець уже сидить у незавершеній катці САМЕ ЦИМ сокетом (двійний
        // клік тощо) — не ставимо його у чергу, а повертаємо прямо у катку.
        // Пошук за іменем тут СВІДОМО вимкнений (3-й аргумент false):
        // застаріла кімната з таким самим ніком не повинна блокувати новий пошук.
        const activeRoom = findActiveRoomForPlayer(socket.id, playerName, false);
        if (activeRoom) {
            const me = activeRoom.players.find(p => p.id === socket.id);
            console.log('[matchmaking] Player has an active room, returning:', activeRoom.code);
            socket.emit('active-room-found', {
                roomCode: activeRoom.code,
                isMatchmaking: !!activeRoom.isMatchmaking,
                isHost: activeRoom.host === socket.id || !!(me && me.isHost === true),
                color: (me && me.color) || null,
                gamePhase: activeRoom.gamePhase || null
            });
            return;
        }

        // Remove from queue if already there
        removeFromMatchmakingQueue(socket.id);

        // Add to queue
        matchmakingQueue.push({
            socketId: socket.id,
            playerName,
            avatar: (Number.isInteger(avatar) && avatar >= 0 && avatar <= 19) ? avatar : 0,
            joinedAt: Date.now()
        });

        console.log('[matchmaking] Queue size:', matchmakingQueue.length);

        // Notify player they're in queue
        socket.emit('matchmaking-queued', {
            message: 'Пошук противника...',
            queueSize: matchmakingQueue.length
        });

        // Try to find a match
        if (matchmakingQueue.length >= 2) {
            const player1 = matchmakingQueue.shift();
            const player2 = matchmakingQueue.shift();
            createMatchmakingGame(player1, player2);
        }
    });

    // Leave matchmaking queue
    socket.on('leave-matchmaking', () => {
        console.log('[matchmaking] Player leaving queue:', socket.id);
        removeFromMatchmakingQueue(socket.id);
        socket.emit('matchmaking-left', { message: 'Пошук скасовано' });
    });

    // Перевірка «чи є у мене незавершена катка» перед стартом нового пошуку.
    // Splash викликає це при вході в режим: якщо гравець був підключений у катку,
    // яка ще не завершилась — клієнт одразу кидає його назад у неї (rejoin).
    socket.on('find-active-room', ({ playerName }) => {
        // allowNameLookup = true: явна перевірка у splash — шукаємо і за сокетом,
        // і за іменем серед відключених (повернення після перезапуску гри)
        const room = findActiveRoomForPlayer(socket.id, playerName, true);
        if (room) {
            const me = room.players.find(p => p.id === socket.id)
                || room.players.find(p => p.disconnected === true && p.name === playerName);
            console.log('[matchmaking] Active room found for player:', room.code, 'player:', playerName);
            socket.emit('active-room-found', {
                roomCode: room.code,
                isMatchmaking: !!room.isMatchmaking,
                isHost: room.host === socket.id || !!(me && me.isHost === true),
                color: (me && me.color) || null,
                gamePhase: room.gamePhase || null
            });
        } else {
            socket.emit('no-active-room', { playerName: playerName || null });
        }
    });

    // «Новий суперник»: гравець виходить з поточної матчмейкінг-кімнати (після закінчення катки)
    // і знову стає у чергу пошуку. Суперник отримує сповіщення matchmaking-opponent-left.
    socket.on('matchmaking-new-opponent', ({ roomCode }) => {
        const room = rooms.get(roomCode);
        if (!room || !room.isMatchmaking) return;

        const idx = room.players.findIndex(p => p.id === socket.id);
        if (idx === -1) return;
        const [leaver] = room.players.splice(idx, 1);
        socket.leave(roomCode);

        // Повідомляємо суперника, що гравець пішов шукати нового опонента
        if (room.players.length > 0) {
            io.to(roomCode).emit('matchmaking-opponent-left', {
                leftPlayerId: leaver.id,
                leftPlayerName: leaver.name || 'Гравець ' + leaver.id.slice(0, 4),
                players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
            });
        } else {
            rooms.delete(roomCode);
            matchmakingGames.delete(roomCode);
            clearAllDisconnectTimersForRoom(roomCode);
        }

        // Знову в чергу пошуку (портрет/нік беремо з запису кімнати, а не з акаунта)
        removeFromMatchmakingQueue(socket.id);
        matchmakingQueue.push({
            socketId: socket.id,
            playerName: leaver.name || 'Гравець',
            avatar: (Number.isInteger(leaver.avatar) && leaver.avatar >= 0 && leaver.avatar <= 19) ? leaver.avatar : 0,
            joinedAt: Date.now()
        });
        console.log('[matchmaking] Player requeued for new opponent:', socket.id, leaver.name, 'Queue size:', matchmakingQueue.length);
        socket.emit('matchmaking-queued', { message: 'Пошук нового суперника...', queueSize: matchmakingQueue.length });

        // Спробувати одразу зіставити з кимось, хто вже очікує
        if (matchmakingQueue.length >= 2) {
            const p1 = matchmakingQueue.shift();
            const p2 = matchmakingQueue.shift();
            createMatchmakingGame(p1, p2);
        }
    });

    // «Вийти» з матчмейкінг-кімнати після катки: просто вихід, назад у чергу не повертається
    socket.on('matchmaking-exit', ({ roomCode }) => {
        const room = rooms.get(roomCode);
        if (!room || !room.isMatchmaking) return;

        const idx = room.players.findIndex(p => p.id === socket.id);
        if (idx === -1) return;
        const [leaver] = room.players.splice(idx, 1);
        socket.leave(roomCode);

        if (room.players.length > 0) {
            io.to(roomCode).emit('matchmaking-opponent-left', {
                leftPlayerId: leaver.id,
                leftPlayerName: leaver.name || 'Гравець ' + leaver.id.slice(0, 4),
                players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
            });
        } else {
            rooms.delete(roomCode);
            matchmakingGames.delete(roomCode);
            clearAllDisconnectTimersForRoom(roomCode);
        }
        io.emit('rooms-list', getRoomsList());
    });

    // Handle matchmaking player ready (both players must be ready before host starts)
    socket.on('matchmaking-player-ready', ({ roomCode }) => {
        const room = rooms.get(roomCode);
        if (!room) return;

        // Mark player as ready
        if (!room.matchmakingReady) {
            room.matchmakingReady = new Set();
        }
        room.matchmakingReady.add(socket.id);

        console.log('[matchmaking] Player ready:', socket.id, 'Ready count:', room.matchmakingReady.size, 'Total players:', room.players.length);

        // Notify other player that this player is ready
        socket.to(roomCode).emit('matchmaking-player-ready', {
            playerId: socket.id,
            readyCount: room.matchmakingReady.size,
            totalPlayers: room.players.length
        });

        // If all players are ready, tell the HOST it can start.
        // Умова `socket.id === room.host` тут була помилковою: 'matchmaking-can-start'
        // надсилався ЛИШЕ якщо останнім готовність підтвердив сам хазяїн. Якщо
        // хазяїн підтвердив першим — can-start не прилетів узагалі, і гра стартувала
        // лише через 15-секундний клієнтський fallback, що знову влучало в гонку
        // з фазою кубиків (друге "запізніле" вікно кубиків).
        if (room.matchmakingReady.size >= room.players.length) {
            io.to(room.host).emit('matchmaking-can-start', { roomCode });
        }
    });

    // The host may request the transition, but the board always comes from the server.
    socket.on('matchmaking-start-game', ({ roomCode } = {}) => {
        const room = rooms.get(roomCode);
        if (!room || room.host !== socket.id) return;

        // IDEМПОТЕНТНІСТЬ: якщо гра вже ініціалізована, повторний виклик (подвійний
        // matchmaking-can-start, 15-с фолбек клієнта після втраченого can-start)
        // НЕ має стирати стан. Раніше повторний виклик проходив далі:
        // room.buildings = new Map() стирав УСІ будівлі, поставлені під час
        // початкового будівництва ("поселення не відображаються", "Ви повинні
        // побудувати 1 село та 2 дороги"), а повторний game-started підміняв
        // карту гравцям посеред катки. Тепер лише надсилаємо актуальний стан.
        if (room.gameStarted) {
            console.log('[matchmaking] start-game повторно — надсилаю актуальний стан без скидання');
            socket.emit('game-started', { mapSeed: room.gameState });
            socket.emit('sync-buildings', { buildings: getBuildingsArray(room) });
            return;
        }

        if (!room.gameState) room.gameState = generateServerMap();
        room.topology = createServerTopology(room.gameState);
        if (!room.topology) {
            socket.emit('action-error', { message: 'Не вдалося перевірити ігрове поле.' });
            room.gameState = null;
            return;
        }

        // Initialize game state
        room.status = 'in-game';
        room.gameStarted = true;
        // ВАЖЛИВО: фазу кубиків (gamePhase/diceRolls/initialBuild*/turn*) НЕ скидаємо!
        // Кімната матчмейкінгу створюється одразу у фазі 'dice-roll' (createMatchmakingGame),
        // тож гравці можуть встигнути КИНУТИ КУБИКИ ДО цього обробника — він летить
        // через ~2-3 с після показу вікна (навігація 2 с + matchmaking-player-ready 1 с).
        // Скидання тут стирало вже зроблені кидки і повторно розсилало 'start-dice-phase':
        // саме звідси "друге вікно кубиків" і тупік, коли вікно не закривається.
        room.buildings = new Map();
        room.largestArmy = { holderId: null, level: 0 };
        room.longestRoad = { holderId: null, level: 0 };
        room.winnerId = null;
        room.restartReady = new Set();
        room.restarting = false;
        room.restartBlocked = false;
        room.playerVP = new Map();
        room.playerResources = new Map();
        room.freeRoads = new Map();
        room.turnNumber = 0;
        room.pendingKnightCards = new Map();

        // Initialize robber on desert hex
        let desertHexKey = '0,0,0';
        if (room.gameState && room.gameState.resources) {
            for (const [key, res] of Object.entries(room.gameState.resources)) {
                if (res === 'desert') {
                    desertHexKey = key;
                    break;
                }
            }
        }
        room.robber = { hexKey: desertHexKey, placedBy: null };
        room.devCardHands = new Map();
        room.knightCards = new Map();

        // Initialize dev card deck
        room.devCardDeck = createDevCardDeck();

        // Initialize player resources and dev card hands
        for (const p of room.players) {
            room.devCardHands.set(p.id, []);
            room.knightCards.set(p.id, 0);
            room.playerResources.set(p.id, { wood: 0, brick: 0, geese: 0, water: 0, stone: 0 });
            room.playerVP.set(p.id, 0);
        }

        console.log('[matchmaking] Game starting:', roomCode);

        // Навігаційне вікно в МАТЧМЕЙКІНЗІ НЕ потрібне: усі вже реджойнулись
        // (matchmakingHandshakeDone) ДО старту катки, ніхто не переїжджає
        // splash -> index. Grace=0, інакше справжній вихід в перші 20 с фази
        // кубиків залишався БЕЗ сповіщення «Гравець відключився» + відліку.
        room.navigationGraceUntil = 0;

        // Send game-started event first (for map deserialization)
        io.to(roomCode).emit('game-started', { mapSeed: room.gameState || {} });

        // Notify both players to start the game
        io.to(roomCode).emit('matchmaking-game-started', {
            roomCode,
            mapSeed: room.gameState,
            players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
        });

        // Start dice phase — ЛИШЕ якщо фаза кубиків ще триває.
        // Якщо обидва встигли кинути до цього моменту, фаза вже 'initial-build':
        // повторна подія не потрібна (клієнти вже будують) і раніше саме вона
        // заново відкривала вікно кубиків. Додаємо актуальні diceRolls, щоб
        // пізно підключений клієнт бачив уже зроблені кидки.
        if (room.gamePhase === 'dice-roll') {
            // Якщо ВСІ вже встигли кинути, поки карта летіла — гейт у 'dice-roll'
            // чекав саме на цю карту: одразу починаємо початкове будівництво.
            if (room.diceRolls.size >= room.players.length) {
                console.log('[matchmaking] карта надійшла після того, як всі кинули — стартую initial-build');
                checkDiceRollsComplete(roomCode, room);
            } else {
                io.to(roomCode).emit('start-dice-phase', {
                    players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color })),
                    diceRolls: Array.from(room.diceRolls.entries()).map(([playerId, total]) => ({ playerId, total }))
                });
            }
        }
    });

    // Disconnect
    socket.on('disconnect', () => {
        console.log('Player disconnected:', socket.id);

        // Remove from matchmaking queue if waiting
        removeFromMatchmakingQueue(socket.id);

        // Remove player from rooms
        rooms.forEach((room, code) => {
            const playerIndex = room.players.findIndex(p => p.id === socket.id);
            if (playerIndex === -1) return;
            const player = room.players[playerIndex];

            // МАТЧМЕЙКІНГ: доки обидва гравці не завершили початковий handshake (rejoin),
            // ігноруємо дисконект — це нормальна навігація splash -> index
            if (room.isMatchmaking && !room.matchmakingHandshakeDone) {
                console.log('[server] Matchmaking: ignoring disconnect during handshake', { roomCode: code, socketId: socket.id });
                return;
            }

            // НАВІГАЦІЙНЕ ВІКНО (кімнатні ігри): у перші ~20 с після старту катки
            // splash-сокети помирають при переході splash -> index. Це НЕ
            // дисконнект — гравець повернеться через rejoin-room за секунди.
            // Фальшиві «Гравець X відключився»/«Хазяїн відключився» не шлемо,
            // але позначку disconnected і таймер повернення лишаємо: якщо гравець
            // справді зник — кімната закриється звичайним 1-хвилинним grace.
            const inNavigationGrace = !!(room.navigationGraceUntil && Date.now() < room.navigationGraceUntil);

            // If host disconnects
            if (room.host === socket.id) {
                if (room.gamePhase) {
                    // Гра вже почалась: хозяїн має 1 хвилину, щоб повернутися
                    // через rejoin-room. Якщо не повернеться — кімната зникне автоматично.
                    // Якщо хазяїн щойно вийшов кнопкою (leave-room вже позначив його
                    // відключеним і запустив таймер) — НЕ дублюємо сповіщення:
                    // повторний 'host-disconnected' перезапускав оверлей у суперника
                    // з нуля і (без playerId у payload) ламав очищення таймера при
                    // поверненні — суперник дивився на відлік до самого кінця.
                    const hostAlreadyMarked = !!player.disconnected;
                    player.disconnected = true;
                    if (!hostAlreadyMarked && !inNavigationGrace) {
                        socket.to(code).emit('host-disconnected', {
                            playerId: socket.id,
                            playerName: player.name,
                            message: 'Хозяїн тимчасово відключився. Якщо не повернеться за 1 хвилину — кімнату буде закрито.',
                            graceSeconds: Math.round(DISCONNECT_GRACE_MS / 1000)
                        });
                    }
                    scheduleDisconnectTimeout(room, player, socket.id);
                } else {
                    // Гра не почалась — закриваємо кімнату одразу
                    io.to(code).emit('room-closed', {
                        message: 'Хозяїн вийшов з кімнати'
                    });
                    rooms.delete(code);
                    clearAllDisconnectTimersForRoom(code);
                }

                // If the game is over and the HOST leaves, block restart and notify
                // the remaining players (same as for a regular leaver) so their
                // votes list shows the X mark next to the host.
                // NOTE: this must live OUTSIDE the gamePhase if/else above because
                // the host branch returns early and would otherwise skip the
                // game-over-blocked broadcast entirely.
                if (room.gamePhase && room.status === 'game-over') {
                    room.restartBlocked = true;
                    io.to(code).emit('game-over-blocked', {
                        leftPlayerId: socket.id,
                        readyPlayers: Array.from(room.restartReady || []),
                        players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
                    });
                }
                return;
            }

            if (!room.gamePhase) {
                // Гра ще не почалась — прибираємо гравця з кімнати одразу
                room.players.splice(playerIndex, 1);
                if (room.players.length === 0) {
                    rooms.delete(code);
                    clearAllDisconnectTimersForRoom(code);
                    return;
                }
                io.to(code).emit('player-left', {
                    playerId: socket.id,
                    players: room.players
                });
            } else {
                // Гра почалась — даємо гравцю 1 хвилину, щоб повернутися
                // через rejoin-room. Якщо не повернеться — катку буде завершено
                // автоматично (кімната закриється, всі повернуться в лобі).
                const wasAlreadyMarked = !!player.disconnected;
                player.disconnected = true;
                if (!wasAlreadyMarked && !inNavigationGrace) {
                    socket.to(code).emit('player-disconnected', {
                        playerId: socket.id,
                        playerName: player.name,
                        graceSeconds: Math.round(DISCONNECT_GRACE_MS / 1000)
                    });
                }
                scheduleDisconnectTimeout(room, player, socket.id);

                // If the game is over and a player disconnects, block restart
                if (room.status === 'game-over') {
                    room.restartBlocked = true;
                    const leftPlayerName = player.name || 'Гравець ' + socket.id.slice(0, 4);
                    io.to(code).emit('game-over-blocked', {
                        message: 'Гравець ' + leftPlayerName + ' відключився. Рестарт неможливий.',
                        leftPlayerId: socket.id,
                        leftPlayerName: leftPlayerName,
                        readyPlayers: Array.from(room.restartReady || []),
                        players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color }))
                    });
                }

                // NOTE: кімнату НЕ видаляємо навіть якщо відключились усі —
                // у кожного є 1 хвилина, щоб повернутися. Якщо ніхто не повернеться,
                // таймери очікування (або прибиральник кімнат) закриють її автоматично.
            }
        });

        // Update room list
        io.emit('rooms-list', getRoomsList());
    });
});

// Get simplified rooms list for clients
function getRoomsList() {
    return Array.from(rooms.values()).map(room => ({
        code: room.code,
        name: room.name,
        players: room.players.length,
        maxPlayers: room.maxPlayers,
        status: room.status || 'waiting' // 'waiting' or 'in-game'
    }));
}

// ===== LOCAL SERVER FUNCTIONS =====
let serverStarted = false;
let publicIp = null;

// Get public IP address
async function getPublicIp() {
    try {
        const response = await fetch('https://api.ipify.org?format=json');
        const data = await response.json();
        publicIp = data.ip;
        console.log(`Public IP: ${publicIp}`);
        return publicIp;
    } catch (error) {
        console.error('Failed to get public IP:', error);
        return null;
    }
}

// Get local IP address
function getLocalIp() {
    const interfaces = require('os').networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                return iface.address;
            }
        }
    }
    return 'localhost';
}

function startServer() {
    if (serverStarted) return;
    serverStarted = true;
    server.listen(process.env.PORT || 3000, '0.0.0.0', () => {
        const localIp = getLocalIp();
        console.log(`Multiplayer server running on port ${process.env.PORT || 3000}`);
        console.log(`Local URL: http://${localIp}:${process.env.PORT || 3000}`);
        console.log(`Localhost URL: http://localhost:${process.env.PORT || 3000}`);
        getPublicIp().then(ip => {
            if (ip) {
                console.log(`Public URL: http://${ip}:${process.env.PORT || 3000}`);
            }
        });
    });
}

// Auto-start based on environment
if (!isCloud && require.main === module) {
    startServer();
} else if (isCloud) {
    // Cloud mode - server already listening
    console.log(`Cloud multiplayer server running on port ${process.env.PORT || 3000}`);
}

module.exports = { io, rooms, startServer, getPublicIp, getLocalIp, getRoomsList };