let authSocket = null;
;
function getAuthSocket() {
            if (authSocket && authSocket.connected) return authSocket;
            const serverUrl = sessionStorage.getItem('serverUrl') || 'https://colonization.onrender.com';
            authSocket = io(serverUrl, { transports: ['websocket', 'polling'] });
            // Повідомляємо сервер, що акаунт в мережі (для статусів у списку друзів)
            authSocket.on('connect', () => {
                const acc = getAccount();
                if (acc && acc.playerId) {
                    authSocket.emit('presence-online', { sessionToken: acc.sessionToken });
                    refreshRequestsCount();
                }
            });
            // Push-повідомлення від сервера про зміни у списку друзів (оновлюємо список одразу для обох сторін)
            authSocket.on('friends-accepted', async (data) => {
                console.log('[friends] Accepted push:', data);
                try { await loadFriendsList(); await refreshRequestsCount(); } catch (_) {}
            });
            authSocket.on('friends-declined', async (data) => {
                console.log('[friends] Declined push:', data);
                try { await loadFriendsList(); await refreshRequestsCount(); } catch (_) {}
            });
            authSocket.on('friends-removed', async (data) => {
                console.log('[friends] Removed push:', data);
                try { await loadFriendsList(); await refreshRequestsCount(); } catch (_) {}
            });
            return authSocket;
        }
;
function waitForAuthSocket(maxWaitMs) {
            return new Promise((resolve) => {
                const s = getAuthSocket();
                if (s.connected) { resolve(s); return; }
                let settled = false;
                const onConnect = () => { if (!settled) { settled = true; cleanup(); resolve(s); } };
                const onError = () => { /* чекаємо далі до таймауту */ };
                const cleanup = () => {
                    s.off('connect', onConnect);
                    s.off('connect_error', onError);
                    clearTimeout(timer);
                };
                const timer = setTimeout(() => { if (!settled) { settled = true; cleanup(); resolve(null); } }, maxWaitMs);
                s.on('connect', onConnect);
                s.on('connect_error', onError);
            });
        }
;
async function authRequest(event, payload) {
            // До 40 с чекаємо зʼєднання (вистачає на холодний старт Render),
            // потім до 20 с чекаємо відповідь на сам запит
            const s = await waitForAuthSocket(40000);
            if (!s) {
                return { success: false, error: 'Сервер не відповідає. Перевірте інтернет і спробуйте ще раз.' };
            }
            return new Promise((resolve) => {
                const resultEvent = event + '-result';
                const account = getAccount();
                const requestPayload = account && account.sessionToken
                    ? Object.assign({}, payload, { sessionToken: account.sessionToken })
                    : payload;
                const handler = (data) => { s.off(resultEvent, handler); clearTimeout(t); resolve(data); };
                const t = setTimeout(() => {
                    s.off(resultEvent, handler);
                    resolve({ success: false, error: 'Сервер не відповідає. Спробуйте ще раз.' });
                }, 20000);
                s.on(resultEvent, handler);
                s.emit(event, requestPayload);
            });
        }
