// Функції запуску сервера.
// Винесено з server-unified.js: startServer(), getPublicIp(), getLocalIp().

const os = require('os');

function createServerStart(server, isCloud) {
    let serverStarted = false;
    let publicIp = null;

    // Get public IP address
    async function getPublicIp() {
        try {
            const response = await fetch('https://api.ipify.org?format=json');
            const data = await response.json();
            publicIp = data.ip;
            console.log(`Public IP: ${publicIp}`);
            return publicIp;
        } catch (error) {
            console.error('Failed to get public IP:', error);
            return null;
        }
    }

    // Get local IP address
    function getLocalIp() {
        const interfaces = os.networkInterfaces();
        for (const name of Object.keys(interfaces)) {
            for (const iface of interfaces[name]) {
                if (iface.family === 'IPv4' && !iface.internal) {
                    return iface.address;
                }
            }
        }
        return 'localhost';
    }

    function startServer() {
        if (serverStarted) return;
        serverStarted = true;
        server.listen(process.env.PORT || 3000, '0.0.0.0', () => {
            if (isCloud) {
                console.log(`Cloud multiplayer server running on port ${process.env.PORT || 3000}`);
                return;
            }
            const localIp = getLocalIp();
            console.log(`Multiplayer server running on port ${process.env.PORT || 3000}`);
            console.log(`Local URL: http://${localIp}:${process.env.PORT || 3000}`);
            console.log(`Localhost URL: http://localhost:${process.env.PORT || 3000}`);
            getPublicIp().then(ip => {
                if (ip) {
                    console.log(`Public URL: http://${ip}:${process.env.PORT || 3000}`);
                }
            });
        });
    }

    return { startServer, getPublicIp, getLocalIp };
}

module.exports = { createServerStart };
