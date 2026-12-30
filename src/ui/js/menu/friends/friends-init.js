setInterval(refreshRequestsCount, 15000);
;
refreshRequestsCount();
;
updateProfileUI();
;
(async () => {
            const acc = getAccount();
            if (!acc || !acc.playerId) return;
            try {
                const res = await authRequest('auth-validate', {});
                // Скидаємо кеш ТІЛЬКИ якщо сервер явно відповів, що акаунт не існує.
                // Таймаут/помилка мережі (res.valid === undefined) не розлогують гравця.
                if (res.valid === false) {
                    setAccount(null);
                    updateProfileUI('');
                } else if (res.valid === true && res.nick) {
                    // Синхронізуємо нік/email/кубки з сервера, якщо змінилися (у іншій сесії)
                    setAccount({
                        playerId: acc.playerId,
                        nick: res.nick,
                        login: res.login || acc.login,
                        cups: (typeof res.cups === 'number') ? res.cups : (acc.cups ?? 0),
                        email: (res.email !== undefined) ? res.email : (acc.email || ''),
                        sessionToken: acc.sessionToken
                    });
                    updateProfileUI();
                }
            } catch (e) {
                console.warn('Не вдалося перевірити акаунт на сервері:', e);
            }
        })();
