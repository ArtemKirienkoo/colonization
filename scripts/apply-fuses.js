const { flipFuses, FuseVersion, FuseV1Options } = require('@electron/fuses');
const path = require('path');
const fs = require('fs');

async function applyFuses() {
  // Шлях до збитого .exe файлу (перевірте назву вихідної папки в dist)
  // Зазвичай electron-builder створює dist/win-unpacked/Colonization.exe або схожу структуру
  const unpackedDir = path.join(__dirname, '../dist/win-unpacked');

  if (!fs.existsSync(unpackedDir)) {
    console.error('❌ Не знайдено розпаковану папи білду в dist/win-unpacked. Зробіть спочатку build:dir');
    process.exit(1);
  }

  // Шукаємо .exe файл в цій папці
  const files = fs.readdirSync(unpackedDir);
  const exeFile = files.find(f => f.endsWith('.exe'));

  if (!exeFile) {
    console.error('❌ Не знайдено .exe файл у директорії win-unpacked');
    process.exit(1);
  }

  const exePath = path.join(unpackedDir, exeFile);
  console.log(`🔒 Застосування Electron Fuses до: ${exePath}`);

  try {
    await flipFuses(exePath, {
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    });
    console.log('✅ Електронні запобіжники (Fuses) успішно застосовані!');
  } catch (error) {
    console.error('❌ Помилка при застосуванні fuses:', error);
    process.exit(1);
  }
}

applyFuses();
