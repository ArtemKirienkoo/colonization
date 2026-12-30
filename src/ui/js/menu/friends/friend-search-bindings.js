document.getElementById('openAddFriendBtn').addEventListener('click', async () => {
            audioManager.playClickSound();
            const errEl = document.getElementById('addFriendError');
            errEl.style.color = '';
            errEl.textContent = '';
            document.getElementById('friendIdInput').value = '';
            document.getElementById('addFriendModal').style.display = 'flex';
            await loadRandomUsers();
        });
;
document.getElementById('backFromAddFriend').addEventListener('click', () => {
            audioManager.playClickSound();
            document.getElementById('addFriendModal').style.display = 'none';
            document.getElementById('friendsModal').style.display = 'flex';
            loadFriendsList();
        });
;
document.getElementById('friendIdInput').addEventListener('input', (e) => {
            clearTimeout(idSearchTimer);
            idSearchTimer = setTimeout(() => {
                const q = e.target.value.trim();
                if (!q) { loadRandomUsers(); return; }
                searchUsersById(q);
            }, 300);
        });
