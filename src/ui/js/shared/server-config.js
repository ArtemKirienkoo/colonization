(function initializeServerConfig(global) {
    const productionServerUrl = 'https://colonization.onrender.com';

    global.getGameServerUrl = function getGameServerUrl() {
        const selectedUrl = sessionStorage.getItem('serverUrl');
        if (selectedUrl) return selectedUrl;

        const { protocol, origin } = global.location;
        return protocol === 'http:' || protocol === 'https:'
            ? origin
            : productionServerUrl;
    };
})(window);
