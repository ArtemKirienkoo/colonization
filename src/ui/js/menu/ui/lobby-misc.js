document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                // Check roomCreatedModal first (special handling)
                const roomModal = document.getElementById('roomCreatedModal');
                if (roomModal && roomModal.style.display === 'flex') {
                    audioManager.playClickSound();
                    if (mpClient && currentRoomCode) {
                        mpClient.leaveRoom();
                        mpClient.disconnect();
                        currentRoomCode = null;
                        isHost = false;
                    }
                    roomModal.style.display = 'none';
                    return;
                }
                
                // Check other modals
                const modals = ['gameModeModal', 'multiplayerLobbyModal', 'joinRoomModal', 'settingsModal', 'volumeModal', 'bindEmailModal', 'avatarModal'];
                modals.forEach(modalId => {
                    const modal = document.getElementById(modalId);
                    if (modal && modal.style.display === 'flex') {
                        audioManager.playClickSound();
                        modal.style.display = 'none';
                        return;
                    }
                });
            }
        });
;
document.addEventListener('click', (e) => {
            const modals = ['gameModeModal', 'multiplayerLobbyModal', 'createRoomModal', 'settingsModal', 'volumeModal', 'bindEmailModal', 'avatarModal'];
            modals.forEach(modalId => {
                const modal = document.getElementById(modalId);
                if (modal && e.target === modal) {
                    audioManager.playClickSound();
                    modal.style.display = 'none';
                }
            });
            // For roomCreatedModal and joinRoomModal, don't close on backdrop click
            // to prevent accidental leaving from room
        });
