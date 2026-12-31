'use strict';

// Керує серверними ботами: для кожної кімнати з hasBot створює fake-socket
// (той самий набір handler-ів, що й у людини) і розмірено виконує рішення
// BotBrain через єдиний unref-інтервал.

const { decide } = require('./bot-ai');

const TICK_MS = 550;
const MAX_ACTIONS_PER_SEGMENT = 18;

class BotSocket {
    constructor(id) {
        this.id = id;
        this.connected = true;
        this._handlers = new Map();
    }
    on(event, cb) {
        if (!this._handlers.has(event)) this._handlers.set(event, new Set());
        this._handlers.get(event).add(cb);
        return this;
    }
    once(event, cb) {
        const wrapped = (payload) => { this.off(event, wrapped); cb(payload); };
        return this.on(event, wrapped);
    }
    off(event, cb) {
        this._handlers.get(event)?.delete(cb);
        return this;
    }
    emit() { /* приватні події боту не потрібні: він читає room напряму */ }
    join() { }
    leave() { }
    disconnect() { }
    dispatch(event, payload) {
        const set = this._handlers.get(event);
        if (!set) return;
        for (const cb of [...set]) {
            try {
                cb(payload);
            } catch (err) {
                console.error('[bot-director] handler error on', event, ':', err && err.message);
            }
        }
    }
}

function segmentSignature(room, botId) {
    const p = room.initialBuildProgress?.get(botId);
    return [
        room.gamePhase,
        room.currentTurnIndex,
        room.currentInitialBuildIndex,
        room.turnNumber,
        room.turnState?.diceRolled ? 1 : 0,
        room.turnState?.robberMovePending ? 1 : 0,
        room.pendingKnightCards?.has(botId) ? 1 : 0,
        p ? `${p.settlements}:${p.roads}` : '-'
    ].join('|');
}

function createBotDirector({ rooms, registerHandlers }) {
    const runtime = new Map(); // roomCode -> { socket, botId, nextAt, sig, actions, stuckUntil }

    function attach(room) {
        const botId = room.botPlayerId;
        if (!botId) return null;
        const socket = new BotSocket(botId);
        try {
            registerHandlers(socket);
        } catch (err) {
            console.error('[bot-director] failed to register handlers for', room.code, err);
            return null;
        }
        const rt = { socket, botId, nextAt: Date.now() + 1400, sig: null, actions: 0, stuckUntil: 0, lastPhase: room.gamePhase, initialBuildHoldUntil: 0, diceAnimUntil: 0 };
        runtime.set(room.code, rt);
        return rt;
    }

    function forceEndTurn(room, rt) {
        try {
            if (room.gamePhase === 'initial-build') {
                rt.socket.dispatch('initial-build-end-turn', { roomCode: room.code, playerId: rt.botId });
            } else if (room.gamePhase === 'regular-turn') {
                rt.socket.dispatch('end-turn', { roomCode: room.code, playerId: rt.botId });
            }
        } catch (_) { /* noop */ }
    }

    function tick() {
        const now = Date.now();
        for (const [code, room] of rooms) {
            if (!room.hasBot || !room.botPlayerId) continue;
            if (room.status === 'game-over' || room.winnerId) continue;

            let rt = runtime.get(code);
            if (!rt) rt = attach(room);
            if (!rt) continue;

            // Прибираємо рантайми видалених кімнат
            if (!rooms.has(code)) { runtime.delete(code); continue; }

            if (now < (rt.stuckUntil || 0) || now < rt.nextAt || now < (rt.diceAnimUntil || 0)) continue;

            // Клієнт тримає вікно початкових кубиків із 5-секундним відліком
            // після initial-build-start. Не будуємо раніше, ніж воно закриється,
            // інакше бот (якщо ходить першим) розставляє села поверх вікна.
            if (room.gamePhase !== rt.lastPhase) {
                rt.lastPhase = room.gamePhase;
                if (room.gamePhase === 'initial-build') {
                    rt.initialBuildHoldUntil = now + 5600;
                    rt.nextAt = Math.max(rt.nextAt, rt.initialBuildHoldUntil);
                }
            }
            if (room.gamePhase === 'initial-build' && now < (rt.initialBuildHoldUntil || 0)) continue;

            const sig = segmentSignature(room, rt.botId);
            if (sig !== rt.sig) { rt.sig = sig; rt.actions = 0; }

            let action = null;
            try {
                action = decide(room, rt.botId);
            } catch (err) {
                console.error('[bot-director] decide error in', code, ':', err && err.stack);
                rt.nextAt = now + 1200;
                continue;
            }

            if (!action) {
                rt.nextAt = now + 500;
                continue;
            }

            if (rt.actions >= MAX_ACTIONS_PER_SEGMENT) {
                // Захист від зациклення: примусово завершуємо сегмент і беремо паузу.
                forceEndTurn(room, rt);
                rt.actions = 0;
                rt.stuckUntil = now + 2500;
                rt.nextAt = now + 2500;
                continue;
            }

            try {
                rt.socket.dispatch(action.event, action.payload);
                rt.actions++;
            } catch (err) {
                console.error('[bot-director] dispatch error', action.event, err && err.message);
            }
            // Після кидка кубиків даємо гравцю дочекатись 3D-анімації (до ~3 с)
            // та вікна отриманих ресурсів, перш ніж бот почне дію/передасть хід.
            if (action.event === 'regular-dice-roll') {
                rt.diceAnimUntil = now + 3200;
                rt.nextAt = Math.max(rt.nextAt, rt.diceAnimUntil);
            }
            // Людський темп: 650–1300 мс між діями, щоб гравець усе бачив.
            rt.nextAt = Math.max(rt.nextAt, now + 650 + Math.random() * 650);
        }

        // Очищення рантаймів для кімнат, яких уже немає
        for (const code of runtime.keys()) {
            if (!rooms.has(code)) runtime.delete(code);
        }
    }

    const timer = setInterval(tick, TICK_MS);
    if (typeof timer.unref === 'function') timer.unref();

    return {
        tick,
        stop() { clearInterval(timer); runtime.clear(); },
        getBotSocket(code) { return runtime.get(code)?.socket || null; }
    };
}

module.exports = { createBotDirector, BotSocket };
