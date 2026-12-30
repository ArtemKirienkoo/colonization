function escapeHtmlSafe(text) {
            return String(text == null ? '' : text).replace(/[&<>"']/g, ch => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
            }[ch]));
        }
;
async function sendFriendRequest(friendId) {
            const acc = getAccount();
            if (!acc || !acc.playerId) return false;
            const errEl = document.getElementById('addFriendError');
            const res = await authRequest('friends-request', { playerId: acc.playerId, friendId });
            if (!res || !res.success) {
                errEl.style.color = '';
                errEl.textContent = (res && res.error) || 'Помилка надсилання запиту';
                return false;
            }
            errEl.style.color = '#27ae60';
            errEl.textContent = '✓ ' + res.message;
            return true;
        }
;
function candidateRowHtml(u) {
            let actionHtml;
            if (u.status === 'friend') {
                actionHtml = '<span class="friend-added">✓ У друзях</span>';
            } else if (u.status === 'sent') {
                actionHtml = '<span class="friend-added" style="color:#f39c12;">⏳ Запит надіслано</span>';
            } else if (u.status === 'received') {
                actionHtml = '<button type="button" class="add-user-btn accept-btn" data-nick="' + escapeHtmlSafe(u.nick) + '">Прийняти запит</button>';
            } else {
                actionHtml = '<button type="button" class="add-user-btn send-request-btn" data-friend-id="' + escapeHtmlSafe(u.id) + '">Додати</button>';
            }
            return '<div class="friend-row">' +
                    '<div style="min-width:0; flex:1;">' +
                        '<div class="friend-nick">' + escapeHtmlSafe(u.nick) + '</div>' +
                        '<div class="friend-id">' + escapeHtmlSafe(u.id) + '</div>' +
                    '</div>' +
                    actionHtml +
                '</div>';
        }
;
function bindCandidateButtons(listEl) {
            // Надіслати запит на дружбу
            listEl.querySelectorAll('.send-request-btn').forEach(btn => {
                btn.addEventListener('click', async () => {
                    audioManager.playClickSound();
                    btn.disabled = true;
                    const ok = await sendFriendRequest(btn.getAttribute('data-friend-id'));
                    if (ok) {
                        const row = btn.closest('.friend-row');
                        row.innerHTML = row.innerHTML.replace(btn.outerHTML, '<span class="friend-added" style="color:#f39c12;">⏳ Запит надіслано</span>');
                    } else {
                        btn.disabled = false;
                    }
                });
            });
            // Прийняти запит (коли цей гравець надіслав запит мені)
            listEl.querySelectorAll('.accept-btn').forEach(btn => {
                btn.addEventListener('click', async () => {
                    audioManager.playClickSound();
                    btn.disabled = true;
                    const acc = getAccount();
                    const r = await authRequest('friends-accept', { playerId: acc.playerId, friendNick: btn.getAttribute('data-nick') });
                    const row = btn.closest('.friend-row');
                    if (r && r.success) {
                        row.innerHTML = row.innerHTML.replace(btn.outerHTML, '<span class="friend-added">✓ У друзях</span>');
                        await refreshRequestsCount();
                        await loadFriendsList();
                    } else {
                        btn.disabled = false;
                    }
                });
            });
        }
;
async function loadRandomUsers() {
            const listEl = document.getElementById('randomUsersList');
            const acc = getAccount();
            if (!acc || !acc.playerId) {
                listEl.innerHTML = '<div class="friend-empty">Доступно лише зареєстрованим гравцям</div>';
                return;
            }
            listEl.innerHTML = '<div class="friend-empty">Завантаження…</div>';
            const res = await authRequest('users-random', { excludePlayerId: acc.playerId });
            if (!res || !res.success) {
                listEl.innerHTML = '<div class="friend-empty">' + escapeHtmlSafe((res && res.error) || 'Помилка завантаження') + '</div>';
                return;
            }
            if (!res.users.length) {
                listEl.innerHTML = '<div class="list-section-title">Можливо, зацікавлять</div><div class="friend-empty">Інших гравців поки немає</div>';
                return;
            }
            listEl.innerHTML = '<div class="list-section-title">Можливо, зацікавлять</div>' + res.users.map(candidateRowHtml).join('');
            bindCandidateButtons(listEl);
        }
;
let idSearchTimer = null;
;
async function searchUsersById(query) {
            const listEl = document.getElementById('randomUsersList');
            const acc = getAccount();
            if (!acc || !acc.playerId) {
                listEl.innerHTML = '<div class="friend-empty">Доступно лише зареєстрованим гравцям</div>';
                return;
            }
            listEl.innerHTML = '<div class="friend-empty">Пошук…</div>';
            const res = await authRequest('users-search', { excludePlayerId: acc.playerId, query });
            if (!res || !res.success) {
                listEl.innerHTML = '<div class="friend-empty">' + escapeHtmlSafe((res && res.error) || 'Помилка пошуку') + '</div>';
                return;
            }
            if (!res.users.length) {
                listEl.innerHTML = '<div class="list-section-title">Результати пошуку</div><div class="friend-empty">Гравця з таким айді не знайдено</div>';
                return;
            }
            listEl.innerHTML = '<div class="list-section-title">Результати пошуку (' + res.users.length + ')</div>' + res.users.map(candidateRowHtml).join('');
            bindCandidateButtons(listEl);
        }
;
async function refreshRequestsCount() {
            const badgeMenu = document.getElementById('profileBtnFriendsBadge');
            const badgeBtn = document.getElementById('profileFriendsBadge');
            const acc = getAccount();
            if (!acc || !acc.playerId) {
                [badgeMenu, badgeBtn].forEach(b => { if (b) b.style.display = 'none'; });
                return;
            }
            const res = await authRequest('requests-count', { playerId: acc.playerId });
            const count = (res && res.success) ? (res.count || 0) : 0;
            [badgeMenu, badgeBtn].forEach(b => {
                if (!b) return;
                if (count > 0) { b.textContent = count; b.style.display = 'block'; }
                else { b.style.display = 'none'; }
            });
        }
