const appConfig = require('./frontend/pagecomponents/agentcici-mobile-host/mobile-app.config.json');

if (typeof appConfig.appCode !== 'string' || !appConfig.appCode.trim()) {
  throw new Error('请在 mobile-app.config.json 填写目标应用的 appCode。');
}
let sdkUrl;
try { sdkUrl = new URL(appConfig.sdkUrl); } catch (_) {
  throw new Error('请在 mobile-app.config.json 填写目标环境的完整 SDK 地址。');
}
if (!['https:', 'http:'].includes(sdkUrl.protocol)) {
  throw new Error('SDK 地址必须使用 HTTP 或 HTTPS。');
}

module.exports = { css: { extract: false } };
