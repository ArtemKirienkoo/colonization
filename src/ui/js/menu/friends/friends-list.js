let pendingRemoveNick = null;
;
async function loadFriendsList() {
            const listEl = document.getElementById('friendsList');
            const acc = getAccount();
            if (!acc || !acc.playerId) {
                listEl.innerHTML = '<div class="friend-empty">Друзі доступні лише зареєстрованим гравцям</div>';
                return;
            }
            listEl.innerHTML = '<div class="friend-empty">Завантаження…</div>';
            const res = await authRequest('friends-get', { playerId: acc.playerId });
            if (!res || !res.success) {
                listEl.innerHTML = '<div class="friend-empty">' + escapeHtmlSafe((res && res.error) || 'Помилка завантаження') + '</div>';
                return;
            }

            let html = '';

            // Секція: запити на дружбу (зверху)
            if (res.requests && res.requests.length > 0) {
                html += '<div class="list-section-title">Запити в друзі (' + res.requests.length + ')</div>';
                html += res.requests.map(r =>
                    '<div class="friend-row">' +
                        '<div style="min-width:0;">' +
                            '<div class="friend-nick">' + escapeHtmlSafe(r.nick) + '</div>' +
                        '</div>' +
                        '<div style="display:flex; gap:6px; flex-shrink:0;">' +
                            '<button type="button" class="add-user-btn accept-btn" data-nick="' + escapeHtmlSafe(r.nick) + '">Прийняти</button>' +
                            '<button type="button" class="add-user-btn decline-btn" data-nick="' + escapeHtmlSafe(r.nick) + '">Відхилити</button>' +
                        '</div>' +
                    '</div>'
                ).join('');
            }

            // Секція: мої друзі
            html += '<div class="list-section-title">Мої друзі (' + res.friends.length + ')</div>';
            if (!res.friends.length) {
                html += '<div class="friend-empty">Поки що немає друзів. Натисни «Додати друга»!</div>';
            } else {
                html += res.friends.map(f =>
                    '<div class="friend-row">' +
                        '<div style="min-width:0;">' +
                            '<div style="display:flex; align-items:center; gap:7px;">' +
                                '<span class="status-dot state-' + escapeHtmlSafe(f.state || 'offline') + '" title="' + (f.state === 'ingame' ? 'У грі' : f.state === 'online' ? 'В мережі' : 'Не в мережі') + '"></span>' +
                                '<div class="friend-nick">' + escapeHtmlSafe(f.nick) + '</div>' +
                            '</div>' +
                        '</div>' +
                        '<button type="button" class="add-user-btn decline-btn remove-friend-btn" data-nick="' + escapeHtmlSafe(f.nick) + '">Видалити</button>' +
                    '</div>'
                ).join('');
            }

            listEl.innerHTML = html;

            // Прийняти запит
            listEl.querySelectorAll('.accept-btn').forEach(btn => {
                btn.addEventListener('click', async () => {
                    audioManager.playClickSound();
                    btn.disabled = true;
                    const acc2 = getAccount();
                    const r = await authRequest('friends-accept', { playerId: acc2.playerId, friendNick: btn.getAttribute('data-nick') });
                    await refreshRequestsCount();
                    await loadFriendsList();
                });
            });

            // Відхилити запит
            listEl.querySelectorAll('.decline-btn:not(.remove-friend-btn)').forEach(btn => {
                btn.addEventListener('click', async () => {
                    audioManager.playClickSound();
                    btn.disabled = true;
                    const acc2 = getAccount();
                    await authRequest('friends-decline', { playerId: acc2.playerId, friendNick: btn.getAttribute('data-nick') });
                    await refreshRequestsCount();
                    await loadFriendsList();
                });
            });

            // Видалити з друзів → вікно підтвердження
            listEl.querySelectorAll('.remove-friend-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    audioManager.playClickSound();
                    pendingRemoveNick = btn.getAttribute('data-nick');
                    document.getElementById('removeFriendText').textContent =
                        'Видалити ' + btn.getAttribute('data-nick') + ' із друзів?';
                    document.getElementById('removeFriendModal').style.display = 'flex';
                });
            });
        }
;
document.getElementById('profileFriendsBtn').addEventListener('click', async () => {
            audioManager.playClickSound();
            document.getElementById('friendsModal').style.display = 'flex';
            await loadFriendsList();
        });
;
document.getElementById('backFromFriends').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('friendsModal').style.display = 'none';
        });
;
document.getElementById('cancelRemoveFriendBtn').addEventListener('click', () => {
            audioManager.playClickSound();
            pendingRemoveNick = null;
            document.getElementById('removeFriendModal').style.display = 'none';
        });
;
document.getElementById('confirmRemoveFriendBtn').addEventListener('click', async () => {
            audioManager.playClickSound();
            const acc = getAccount();
            if (acc && acc.playerId && pendingRemoveNick) {
                await authRequest('friends-remove', { playerId: acc.playerId, friendNick: pendingRemoveNick });
            }
            pendingRemoveNick = null;
            document.getElementById('removeFriendModal').style.display = 'none';
            await loadFriendsList();
        });
