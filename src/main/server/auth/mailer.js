const fs = require('fs');
const path = require('path');
const { storageState } = require('./storage-state');

const SMTP_HOST = process.env.SMTP_HOST || '';

const SMTP_PORT = parseInt(process.env.SMTP_PORT || '587', 10);

const SMTP_USER = process.env.SMTP_USER || '';

const SMTP_PASS = process.env.SMTP_PASS || '';

const MAIL_FROM = process.env.MAIL_FROM || ('Colonization <' + (SMTP_USER || 'noreply@colonization.game') + '>');

const BREVO_API_KEY = process.env.BREVO_API_KEY || '';

let sendResetCodeEmailOverride = null;
function setSendResetCodeEmailOverride(fn) {
    sendResetCodeEmailOverride = typeof fn === 'function' ? fn : null;
}

function parseMailFrom(value) {
    // "Name <email>"
    const m = String(value || '').match(/^([^<]*)<([^>]*)>$/);
    if (m) return { name: m[1].trim() || 'Colonization', email: m[2].trim() };
    return { name: '', email: String(value || '') };
}

function getSmtpTransport() {
    if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
    if (!storageState.smtpTransport) {
        // Ліниве підключення nodemailer: пакет потрібен лише коли SMTP налаштовано
        const nodemailer = require('nodemailer');
        storageState.smtpTransport = nodemailer.createTransport({
            host: SMTP_HOST,
            port: SMTP_PORT,
            secure: SMTP_PORT === 465,
            auth: { user: SMTP_USER, pass: SMTP_PASS },
            // Щоб повільний/недоступний SMTP не підвішував запити гри
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 15000
        });
    }
    return storageState.smtpTransport;
}

async function sendResetCodeEmail(toEmail, code) {
    if (sendResetCodeEmailOverride) return sendResetCodeEmailOverride(toEmail, code);
    const subject = 'Colonization — код підтвердження';
    const text = 'Ви запросили відновлення пароля в грі Colonization.\n\n'
        + 'Код підтвердження: ' + code + '\n';

    // Читаємо текстури як base64 для вбудування в лист
    // Шукаємо файли в кілька можливих місць (локально і на Render)
    const candidates = [
        path.resolve(__dirname, '..', '..', '..', '..', 'assets'), // src/main/server/auth -> <root>/assets
        path.join(__dirname, '..', '..', 'assets'),          // корень проєкту (корінь git)
        path.join(__dirname, '..', 'assets'),                // src/assets
        path.join(process.cwd(), 'assets'),                  // поточна робоча директорія
        path.join(process.cwd(), '..', 'assets')             // вище за поточну
    ];
    const assetsRoot = candidates.find(d => fs.existsSync(path.join(d, 'textures', 'menu', 'game-title.png'))) || candidates[0];

    const titlePath = path.join(assetsRoot, 'textures', 'menu', 'game-title.png');
    const woodPath = path.join(assetsRoot, 'textures', 'menu', 'ecdd628b-f01f-4f17-89c9-8748d9ff842a.png');
    const ruslanPath = path.join(assetsRoot, 'fonts', 'RuslanDisplay-Regular.ttf');

    console.log('[reset-email] assetsRoot:', assetsRoot);
    console.log('[reset-email] title exists:', fs.existsSync(titlePath));
    console.log('[reset-email] wood exists:', fs.existsSync(woodPath));
    console.log('[reset-email] ruslan exists:', fs.existsSync(ruslanPath));

    let titleBase64 = '', woodBase64 = '', ruslanBase64 = '';
    try { titleBase64 = fs.readFileSync(titlePath).toString('base64'); } catch (_) {}
    try { woodBase64 = fs.readFileSync(woodPath).toString('base64'); } catch (_) {}
    try { ruslanBase64 = fs.readFileSync(ruslanPath).toString('base64'); } catch (_) {}

    const titleSrc = titleBase64 ? 'data:image/png;base64,' + titleBase64 : '';
    const woodSrc = woodBase64 ? 'data:image/png;base64,' + woodBase64 : '';
    const ruslanSrc = ruslanBase64 ? 'data:font/truetype;charset=utf-8;base64,' + ruslanBase64 : '';

    const html = '<!DOCTYPE html><html><head><meta charset="utf-8">'
        + (ruslanSrc ? '<style>@font-face{font-family:"Ruslan Display";src:url("' + ruslanSrc + '") format("truetype");font-weight:400;}</style>' : '')
        + '</head><body style="margin:0;padding:0;background:' + (woodSrc ? 'url("' + woodSrc + '")' : '#5d4037') + ';background-size:cover;font-family:\'Ruslan Display\',Segoe UI,Arial,sans-serif;color:#f7f0dc;text-align:center;">'
        + '<div style="max-width:600px;margin:40px auto;padding:30px;border-radius:16px;box-shadow:0 8px 24px rgba(0,0,0,0.5);">'
        + (titleSrc ? '<img src="' + titleSrc + '" style="width:260px;height:auto;margin-bottom:20px;display:block;margin-left:auto;margin-right:auto;">' : '<h1 style="font-family:\'Ruslan Display\',serif;color:#f39c12;letter-spacing:3px;margin:0 0 14px;">COLONIZATION</h1>')
        + '<p style="margin:0 0 20px;font-size:18px;">Ви запросили відновлення пароля.<br>Ваш код підтвердження:</p>'
        + '<div style="font-size:34px;font-weight:bold;letter-spacing:10px;color:#f1c40f;background:rgba(31,31,61,0.85);display:inline-block;padding:14px 26px;border-radius:12px;border:2px solid rgba(243,156,18,0.6);">' + code + '</div>'
        + '</div></body></html>';

    // --- Пріоритет 1: HTTPS-API Brevo (порт 443, працює з Render free) ---
    if (BREVO_API_KEY) {
        const sender = parseMailFrom(MAIL_FROM);
        const controller = new AbortController();
        const abortTimer = setTimeout(() => controller.abort(), 15000);
        try {
            const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
                method: 'POST',
                headers: {
                    'api-key': BREVO_API_KEY,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    sender: { name: sender.name || 'Colonization', email: sender.email || 'noreply@colonization.game' },
                    to: [{ email: toEmail }],
                    subject,
                    textContent: text,
                    htmlContent: html
                }),
                signal: controller.signal
            });
            clearTimeout(abortTimer);
            if (!resp.ok) {
                const bodyText = await resp.text().catch(() => '');
                throw new Error('Brevo API HTTP ' + resp.status + ': ' + bodyText.slice(0, 300));
            }
            console.log('[reset] Reset email sent via Brevo API to:', toEmail);
            return { sent: true };
        } catch (e) {
            clearTimeout(abortTimer);
            console.error('[reset] Brevo API error:', e.name || '', e.message);
            throw e; // поверне клієнту "Не вдалося надіслати"
        }
    }

    // --- Пріоритет 2: SMTP (nodemailer) ---
    const transport = getSmtpTransport();
    if (!transport) {
        // DEV-режим: жодного провайдера не налаштовано — код у консоль сервера
        console.log('[reset] No mail provider (SMTP/Brevo) configured. Reset code for ' + toEmail + ': ' + code);
        return { sent: false };
    }
    const sendPromise = transport.sendMail({ from: MAIL_FROM, to: toEmail, subject, text, html });
    const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('SMTP timeout')), 15000);
    });
    try {
        await Promise.race([sendPromise, timeoutPromise]);
        console.log('[reset] Reset email sent via SMTP to:', toEmail);
        return { sent: true };
    } catch (e) {
        console.error('[reset] SMTP error:', e.name || '', e.message);
        throw e;
    }
}

module.exports = { parseMailFrom, getSmtpTransport, sendResetCodeEmail, setSendResetCodeEmailOverride };
