document.getElementById('exitBtn').addEventListener('click', () => {
            audioManager.playClickSound();
            // Основний шлях — IPC у головний процес. Fallback: window.close()
            // теж закриває BrowserWindow, якщо preload раптом недоступний.
            if (window.electronAPI && typeof window.electronAPI.closeGame === 'function') {
                window.electronAPI.closeGame();
            } else {
                try { window.close(); } catch (_) {}
            }
        });
;
document.getElementById('backFromLobby').addEventListener('click', () => {
            audioManager.playClickSound();
            // Disconnect from server when leaving lobby
            if (mpClient) {
                mpClient.disconnect();
                mpClient = null;
            }
            document.getElementById('multiplayerLobbyModal').style.display = 'none';
        });
