/**
 * Syncs Capacitor Android assets (offline fallback shell + plugins)
 * while keeping flavor-specific capacitor.config.json & strings.xml intact.
 *
 * Usage: node scripts/cap-sync-flavor.js [partner|technician|admin]
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const flavor = (process.argv[2] || 'partner').toLowerCase();
const validFlavors = ['partner', 'technician', 'admin'];
if (!validFlavors.includes(flavor)) {
    console.error(`Invalid flavor "${flavor}". Choose one of: ${validFlavors.join(', ')}`);
    process.exit(1);
}

const root = path.resolve(__dirname, '..');
const publicOffline = path.join(root, 'public', 'offline.html');
const placeholderOffline = path.join(root, 'android-web-placeholder', 'offline.html');
if (fs.existsSync(publicOffline)) {
    fs.copyFileSync(publicOffline, placeholderOffline);
}

const flavorCfgSrc = path.join(root, `capacitor.config.${flavor}.json`);
const flavorAssetsCfg = path.join(root, 'android', 'app', 'src', flavor, 'assets', 'capacitor.config.json');
if (fs.existsSync(flavorCfgSrc)) {
    fs.mkdirSync(path.dirname(flavorAssetsCfg), { recursive: true });
    fs.copyFileSync(flavorCfgSrc, flavorAssetsCfg);
}

const mainCfgPath = path.join(root, 'capacitor.config.json');
const mainAssetsCfgPath = path.join(root, 'android', 'app', 'src', 'main', 'assets', 'capacitor.config.json');
const mainStringsPath = path.join(root, 'android', 'app', 'src', 'main', 'res', 'values', 'strings.xml');
const origMainCfg = fs.existsSync(mainCfgPath) ? fs.readFileSync(mainCfgPath, 'utf8') : null;
const origMainAssetsCfg = fs.existsSync(mainAssetsCfgPath) ? fs.readFileSync(mainAssetsCfgPath, 'utf8') : null;
const origMainStrings = fs.existsSync(mainStringsPath) ? fs.readFileSync(mainStringsPath, 'utf8') : null;

try {
    fs.copyFileSync(flavorCfgSrc, mainCfgPath);
    console.log(`[cap-sync-flavor] Running npx cap sync android for flavor: ${flavor}...`);
    execSync('npx cap sync android', { stdio: 'inherit', cwd: root });
} finally {
    // Restore main config & main assets/strings so flavor overrides remain isolated in src/<flavor>/
    if (origMainCfg !== null) fs.writeFileSync(mainCfgPath, origMainCfg, 'utf8');
    if (origMainAssetsCfg !== null) fs.writeFileSync(mainAssetsCfgPath, origMainAssetsCfg, 'utf8');
    if (origMainStrings !== null) fs.writeFileSync(mainStringsPath, origMainStrings, 'utf8');
}

// Re-sync flavor config into main assets if admin was default
console.log(`[cap-sync-flavor] Done! Build APK with: cd android && ./gradlew assemble${flavor.charAt(0).toUpperCase() + flavor.slice(1)}Debug`);
