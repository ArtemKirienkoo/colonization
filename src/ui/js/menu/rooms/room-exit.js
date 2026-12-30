window.__exitMultiplayer = () => {
            try {
                if (mpClient && currentRoomCode) {
                    mpClient.leaveRoom();
                    mpClient.disconnect();
                }
            } catch (e) {
                console.warn('__exitMultiplayer failed:', e);
            }
        };
;
document.getElementById('exitRoomBtn').addEventListener('click', () => {
            audioManager.playClickSound();
            // Leave room and disconnect from server
            if (mpClient && currentRoomCode) {
                mpClient.leaveRoom();
                mpClient.disconnect();
                currentRoomCode = null;
                isHost = false;
            }
            document.getElementById('roomCreatedModal').style.display = 'none';
            // Return to main menu (not lobby)
            // Note: we don't call loadRoomsList() here because we disconnected from server
        });
