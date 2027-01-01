'use strict';

const CLOUD_ORIGIN = 'https://colonization.onrender.com';

function isPrivateIpv4(hostname) {
    const octets = hostname.split('.').map(Number);
    if (octets.length !== 4 || octets.some(value => !Number.isInteger(value) || value < 0 || value > 255)) {
        return false;
    }

    return octets[0] === 10 ||
        (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
        (octets[0] === 192 && octets[1] === 168);
}

function isAllowedOrigin(origin, configuredOrigins = process.env.ALLOWED_ORIGINS || '') {
    if (!origin || origin === 'null') return true;

    const configured = configuredOrigins
        .split(',')
        .map(value => value.trim())
        .filter(Boolean);
    if (configured.includes(origin) || origin === CLOUD_ORIGIN) return true;

    let url;
    try {
        url = new URL(origin);
    } catch (_) {
        return false;
    }

    if (url.origin !== origin) return false;
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return true;
    return url.protocol === 'http:' && isPrivateIpv4(url.hostname);
}

module.exports = { isAllowedOrigin };
