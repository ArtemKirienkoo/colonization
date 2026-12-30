function escapeRoomName(value) {
    return String(value || '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}
;
function loadRoomsList() {
            const roomsList = document.getElementById('roomsList');
            const searchInput = document.getElementById('roomSearchInput');
            const searchTerm = searchInput ? searchInput.value.toLowerCase().trim() : '';
            
            mpClient.getRoomsList().then(rooms => {
                // Filter rooms by search term
                let filteredRooms = rooms;
                if (searchTerm) {
                    filteredRooms = rooms.filter(room => 
                        room.name.toLowerCase().includes(searchTerm)
                    );
                }
                
                if (filteredRooms.length === 0) {
                    const message = searchTerm ? 
                        'Кімнати з такою назвою не знайдені' : 
                        'Немає активних кімнат';
                    roomsList.innerHTML = `<div style="color: #666; text-align: center; padding: 20px;">${message}</div>`;
                } else {
                    roomsList.innerHTML = filteredRooms.map(room => {
                        const isInGame = room.status === 'in-game';
                        const statusText = isInGame ? 'У грі' : 'Очікування';
                        const statusColor = isInGame ? '#e74c3c' : '#27ae60';
                        const opacity = isInGame ? '0.5' : '1';
                        
                        return `
                        <div class="room-item" data-code="${room.code}" data-status="${room.status || 'waiting'}" style="padding: 10px; background: rgba(255,255,255,${isInGame ? '0.03' : '0.05'}); border-radius: 6px; margin-bottom: 8px; cursor: ${isInGame ? 'not-allowed' : 'pointer'}; border: 1px solid ${isInGame ? 'rgba(231,76,60,0.3)' : 'rgba(243,156,18,0.2)'}; opacity: ${opacity};">
                            <div style="font-weight: bold; color: ${isInGame ? '#666' : '#f39c12'};">${escapeRoomName(room.name)}</div>
                            <div style="font-size: 0.85em; color: #aaa;">Гравці: ${room.players}/${room.maxPlayers}</div>
                            <div style="font-size: 0.75em; color: ${statusColor}; margin-top: 2px;">● ${statusText}</div>
                        </div>
                    `;
                    }).join('');
                    
                    // Add click handlers to room items (only for waiting rooms)
                    document.querySelectorAll('.room-item').forEach(item => {
                        item.addEventListener('click', () => {
                            const status = item.getAttribute('data-status');
                            if (status === 'in-game') {
                                showMessage('Гра вже розпочата! Не можна приєднатися.');
                                return;
                            }
                            // Show join room modal without auto-filling the code
                            document.getElementById('multiplayerLobbyModal').style.display = 'none';
                            document.getElementById('joinRoomModal').style.display = 'flex';
                        });
                    });
                }
            }).catch(err => {
                roomsList.innerHTML = '<div style="color: #e74c3c; text-align: center; padding: 20px;">Помилка з\'єднання з сервером</div>';
                console.error('Failed to load rooms:', err);
            });
        }
