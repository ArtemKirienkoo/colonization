/*
 * Клієнтський version-gate.
 * Не редагує multiplayer-client.js (він збережений побайтово): обгортає
 * глобальний io, щоб додати версію клієнта в handshake.auth, і показує
 * блокувальне повідомлення, якщо сервер вимагає оновити клієнт.
 */
(function () {
    'use strict';
    var CLIENT_VERSION = '1.0.0';
    window.CLIENT_VERSION = CLIENT_VERSION;

    function showForceUpdate(message) {
        try {
            if (document.getElementById('forceUpdateOverlay')) return;
            var box = document.createElement('div');
            box.id = 'forceUpdateOverlay';
            box.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;' +
                'align-items:center;justify-content:center;background:rgba(8,8,16,0.94);' +
                'padding:24px;font-family:Forum,Georgia,serif;';
            var card = document.createElement('div');
            card.style.cssText = 'max-width:520px;text-align:center;color:#f3e6c8;' +
                'border:2px solid #c9a24b;border-radius:16px;padding:36px 28px;' +
                'background:linear-gradient(160deg,#20203a,#14142a);box-shadow:0 18px 60px rgba(0,0,0,.6);';
            var title = document.createElement('h2');
            title.textContent = 'Потрібне оновлення';
            title.style.cssText = 'margin:0 0 14px;color:#e8c877;font-size:28px;';
            var text = document.createElement('p');
            text.textContent = message || 'Ця версія гри застаріла. Завантажте, будь ласка, новий інсталятор або оновіть сторінку.';
            text.style.cssText = 'margin:0 0 22px;line-height:1.5;font-size:17px;';
            var btn = document.createElement('button');
            btn.textContent = 'Оновити';
            btn.style.cssText = 'cursor:pointer;border:0;border-radius:10px;padding:12px 28px;' +
                'font-size:17px;color:#1a1408;background:linear-gradient(#f0d28a,#c9a24b);font-weight:bold;';
            btn.addEventListener('click', function () {
                try { window.location.reload(); } catch (e) {}
            });
            card.appendChild(title);
            card.appendChild(text);
            card.appendChild(btn);
            box.appendChild(card);
            function mount() { document.body ? document.body.appendChild(box) : document.documentElement.appendChild(box); }
            if (document.body) mount();
            else document.addEventListener('DOMContentLoaded', mount);
        } catch (e) { /* найгірший випадок — просто перезавантаження за подією */ }
    }
    window.__showForceUpdate = showForceUpdate;

    function attachGate(socket) {
        if (!socket || socket.__versionGateAttached) return socket;
        socket.__versionGateAttached = true;
        socket.on('force-update', function (data) {
            var msg = (data && data.message) || '';
            showForceUpdate(msg);
            try {
                if (socket.io && socket.io.opts) socket.io.opts.reconnection = false;
                socket.disconnect();
            } catch (e) {}
        });
        socket.on('update-available', function () { /* м’яке сповіщення: нічого не блокуємо */ });
        return socket;
    }

    function wrapIo() {
        var realIo = window.io;
        if (!realIo || realIo.__versionWrapped) return;
        var wrapped = function (url, options) {
            options = options || {};
            options.auth = Object.assign({}, options.auth, { clientVersion: CLIENT_VERSION });
            var socket = realIo(url, options);
            return attachGate(socket);
        };
        try { Object.assign(wrapped, realIo); } catch (e) {}
        try { wrapped.prototype = realIo.prototype; } catch (e) {}
        wrapped.__versionWrapped = true;
        window.io = wrapped;
    }

    if (window.io) wrapIo();
    else window.addEventListener('load', wrapIo);
    // socket-loader document.write може визначити io пізніше за цей скрипт —
    // додатково перевіряємо появи.
    var tries = 0;
    var timer = setInterval(function () {
        if (window.io) { wrapIo(); clearInterval(timer); }
        else if (++tries > 100) clearInterval(timer);
    }, 50);
})();
