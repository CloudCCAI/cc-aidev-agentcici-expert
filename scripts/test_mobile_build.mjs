import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const project = process.env.MOBILE_PROJECT_DIR;
if (!project) throw new Error('请设置 MOBILE_PROJECT_DIR，指向已通过 build:embedded 构建的临时测试工程。');
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const config = JSON.parse(await readFile(join(project, 'frontend/pagecomponents/agentcici-mobile-host/mobile-app.config.json'), 'utf8'));
const bundle = await readFile(join(project, 'frontend/build/component-agentcici-mobile-host.umd.min.js'), 'utf8');
const vue = await readFile(require.resolve('vue/dist/vue.runtime.min.js', { paths: [project] }), 'utf8');
const primary = new URL(config.sdkUrl), secondary = new URL('https://secondary.example.test/sdk/app.js');
const profile = await mkdtemp(join(tmpdir(), 'agentcici-mobile-build-'));
const browser = await chromium.launchPersistentContext(profile, { channel: 'chrome', headless: true, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.href === 'https://mobile-template.example.test/') return route.fulfill({ contentType: 'text/html', body: '<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}</style><script>window.mounts=[];window.destroyed=[];window.AgentCiCiApp={desktopMarker:true};</script><component-agentcici-mobile-host></component-agentcici-mobile-host><script src="/vue.js"></script><script src="/bundle.js"></script>' });
    if (url.href === 'https://mobile-template.example.test/vue.js') return route.fulfill({ contentType: 'text/javascript', body: vue });
    if (url.href === 'https://mobile-template.example.test/bundle.js') return route.fulfill({ contentType: 'text/javascript', body: bundle });
    if ([primary, secondary].some(expected => expected.origin === url.origin && expected.pathname === url.pathname)) return route.fulfill({ contentType: 'text/javascript', body: `window.AgentCiCiAppFactory=function(global,options){
      if(!options.isolated)throw new Error('SDK must be isolated');
      return {mountEmbedded:function(input){
        window.mounts.push(input.appCode);input.container.textContent='Loaded '+input.appCode;
        return {ready:Promise.resolve(),destroy:function(){window.destroyed.push(input.appCode);input.container.textContent='';}};
      }};
    };` });
    return route.abort();
  });
  await page.goto('https://mobile-template.example.test/');
  await page.getByText('Loaded ' + config.appCode, { exact: true }).waitFor();
  assert.equal(await page.locator('.embedded-app').evaluate(node => getComputedStyle(node).display), 'flex', 'published JS must include component CSS');
  assert.deepEqual(await page.evaluate(() => mounts), [config.appCode]);
  assert.equal(await page.evaluate(() => AgentCiCiApp.desktopMarker), true);
  await page.addScriptTag({ url: 'https://mobile-template.example.test/bundle.js' });
  assert.deepEqual(await page.evaluate(() => mounts), [config.appCode], 'bundle reload must not duplicate mount or registration');
  await page.evaluate(sdkUrl => { document.querySelector('component-agentcici-mobile-host').elePropObj = { appCode: 'fixture-secondary', sdkUrl }; }, secondary.href);
  await page.getByText('Loaded fixture-secondary', { exact: true }).waitFor();
  assert.deepEqual(await page.evaluate(() => destroyed), [config.appCode], 'application switch must destroy previous instance');
  assert.deepEqual(await page.evaluate(() => mounts), [config.appCode, 'fixture-secondary']);
  await page.evaluate(() => document.querySelector('component-agentcici-mobile-host').__vue_custom_element__.$destroy());
  assert.deepEqual(await page.evaluate(() => destroyed), [config.appCode, 'fixture-secondary']);
  assert.deepEqual(errors, []);
  console.log('PASS built UMD in persistent Chrome: custom element registration, JS-only CSS, desktop SDK preserved, duplicate script, different application/environment override and instance cleanup; mocked SDK, no CRM calls.');
} finally { await browser.close(); await rm(profile, { recursive: true, force: true }); }
