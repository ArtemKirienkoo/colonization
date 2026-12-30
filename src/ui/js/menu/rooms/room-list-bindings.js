document.getElementById('refreshRoomsBtn').addEventListener('click', () => {
            audioManager.playClickSound();
            loadRoomsList();
        });
;
const roomSearchInput = document.getElementById('roomSearchInput');
;
if (roomSearchInput) {
            roomSearchInput.addEventListener('input', () => {
                loadRoomsList();
            });
        }
