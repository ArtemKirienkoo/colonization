function registerSyncVpHandler(socket, dependencies) {

socket.on('sync-vp', () => {
        console.warn('[sync-vp] Ignored client VP sync — server calculates VP authoritatively');
    });
}

module.exports = { registerSyncVpHandler };
