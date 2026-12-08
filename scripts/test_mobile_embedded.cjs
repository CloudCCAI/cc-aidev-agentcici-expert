'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const assets = join(__dirname, '../assets/mobile-embedded/frontend/pagecomponents/agentcici-mobile-host/components');
const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };

async function testLoader() {
  const scripts = [], timers = new Map(), calls = [], sdk = { mountEmbedded() {} };
  let timerId = 0;
  const window = { AgentCiCiApp: { desktop: true } };
  window.AgentCiCiAppFactory = (global, options) => { assert.equal(global, window); calls.push(options); return sdk; };
  const ctx = vm.createContext({ window, URL, Date, Map, Promise, Error,
    document: { baseURI: 'https://crm.example.test/', head: { appendChild(script) { scripts.push(script); } },
      createElement() { return { remove() { this.removed = true; } }; } },
    setTimeout(fn) { timers.set(++timerId, fn); return timerId; }, clearTimeout(id) { timers.delete(id); }
  });
  vm.runInContext(readFileSync(join(assets, 'load-sdk.js'), 'utf8').replace('export default function loadSdk', 'function loadSdk') + '\nglobalThis.load = loadSdk;', ctx);
  const url = 'https://agent.example.test/sdk/app.js?lang=zh#sdk', first = ctx.load(url);
  assert.equal(first, ctx.load(url)); assert.equal(scripts.length, 1);
  const request = new URL(scripts[0].src);
  assert.equal(request.searchParams.get('lang'), 'zh'); assert.ok(Number(request.searchParams.get('_t')) > 0); assert.equal(request.hash, '#sdk');
  scripts[0].onload(); assert.equal(await first, sdk); assert.equal(calls[0].isolated, true); assert.equal(calls[0].sdkUrl, url);
  assert.equal(window.AgentCiCiApp.desktop, true); assert.equal(timers.size, 0); assert.equal(await ctx.load(url), sdk);
  const otherUrl = 'https://uat.example.test/sdk/app.js', other = ctx.load(otherUrl);
  scripts.at(-1).onerror(); await assert.rejects(other, /加载失败/); assert.equal(timers.size, 0);
  const retry = ctx.load(otherUrl); scripts.at(-1).onload(); assert.equal(await retry, sdk);
  const timeout = ctx.load('https://slow.example.test/sdk.js'); [...timers.values()][0](); await assert.rejects(timeout, /超时/); assert.equal(scripts.at(-1).removed, true);
  delete window.AgentCiCiAppFactory;
  const missing = ctx.load('https://old.example.test/sdk.js'); scripts.at(-1).onload(); await assert.rejects(missing, /独立实例/);
  window.AgentCiCiAppFactory = () => ({});
  const unsupported = ctx.load('https://old.example.test/sdk.js'); scripts.at(-1).onload(); await assert.rejects(unsupported, /移动内嵌/);
  await assert.rejects(ctx.load(''), /配置/); await assert.rejects(ctx.load('javascript:alert(1)'), /HTTP/);
}

function hostFixture() {
  const loading = [], mounted = [], events = new Set();
  const target = label => ({ addEventListener(name) { events.add(label + ':' + name); }, removeEventListener(name) { events.delete(label + ':' + name); } });
  const window = Object.assign(target('window'), { innerHeight: 800, visualViewport: Object.assign(target('viewport'), { height: 700, offsetTop: 10 }) });
  const context = vm.createContext({ window, Math, loadSdk() { const request = deferred(); loading.push(request); return request.promise; } });
  const source = readFileSync(join(assets, 'EmbeddedApp.vue'), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1]
    .replace("import loadSdk from './load-sdk';", '').replace('export default', 'globalThis.component =');
  vm.runInContext(source, context);
  const component = context.component;
  const host = Object.assign(component.data(), { appCode: 'fixture-app', sdkUrl: 'https://agent.example.test/sdk.js',
    $refs: { panel: { getBoundingClientRect() { return { top: 30 }; } }, content: { isConnected: true } } });
  for (const [name, fn] of Object.entries(component.methods)) host[name] = fn.bind(host);
  const sdk = { mountEmbedded(options) {
    const ready = deferred(), instance = { ready: ready.promise, destroyed: false, destroy() { this.destroyed = true; } };
    mounted.push({ options, instance, ready }); return instance;
  } };
  return { component, host, window, events, loading, mounted, sdk };
}

async function testHost() {
  const f = hostFixture(); f.component.mounted.call(f.host);
  assert.equal(f.host.panelHeight, 672); assert.equal(f.events.size, 3);
  f.loading[0].resolve(f.sdk); await flush();
  assert.equal(f.mounted[0].options.appCode, 'fixture-app'); assert.equal(f.mounted[0].options.container, f.host.$refs.content);
  f.mounted[0].ready.resolve(); await flush(); assert.equal(f.host.status, '');
  f.window.visualViewport.height = 450; f.host.resize(); assert.equal(f.host.panelHeight, 422);
  f.component.deactivated.call(f.host); assert.equal(f.mounted[0].instance.destroyed, true);
  f.component.activated.call(f.host); assert.equal(f.loading.length, 2);
  f.component.beforeDestroy.call(f.host); assert.equal(f.events.size, 0);
  f.loading[1].resolve(f.sdk); await flush(); assert.equal(f.mounted.length, 1, 'late response cannot mount after exit');
  const g = hostFixture(); g.component.mounted.call(g.host); const latest = g.host.start();
  g.loading[0].resolve(g.sdk); await flush(); assert.equal(g.mounted.length, 0, 'superseded request cannot mount');
  g.loading[1].resolve(g.sdk); await flush(); g.mounted[0].ready.reject(new Error('runtime unavailable')); await latest;
  assert.equal(g.host.failed, true); assert.equal(g.host.status, 'runtime unavailable');
  const retry = g.host.start(); assert.equal(g.mounted[0].instance.destroyed, true);
  g.loading[2].resolve(g.sdk); await flush(); g.mounted[1].ready.resolve(); await retry;
  assert.equal(g.host.status, ''); assert.equal(g.host.failed, false);
  g.mounted[0].options.onError(new Error('stale error')); assert.equal(g.host.status, '');
  g.component.beforeDestroy.call(g.host); assert.equal(g.mounted[1].instance.destroyed, true); assert.equal(g.events.size, 0);
}

function testBuildConfiguration() {
  const root = join(__dirname, '../assets/mobile-embedded');
  const source = readFileSync(join(root, 'vue.config.js'), 'utf8');
  const check = appConfig => {
    const context = vm.createContext({ require() { return appConfig; }, module: { exports: {} }, URL, Error });
    vm.runInContext(source, context); return context.module.exports;
  };
  assert.throws(() => check({ appCode: '', sdkUrl: '' }), /appCode/);
  assert.throws(() => check({ appCode: 'fixture-app', sdkUrl: '' }), /完整 SDK/);
  assert.throws(() => check({ appCode: 'fixture-app', sdkUrl: 'javascript:alert(1)' }), /HTTP/);
  assert.equal(check({ appCode: 'fixture-app', sdkUrl: 'https://agent.example.test/sdk/app.js' }).css.extract, false);
}

function testRegistration() {
  const root = join(__dirname, '../assets/mobile-embedded');
  const file = join(root, 'frontend/pagecomponents/agentcici-mobile-host/agentcici-mobile-host.vue');
  const source = readFileSync(file, 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1]
    .replace(/^import .*;$/gm, '').replace('export default', 'globalThis.component =');
  const context = vm.createContext({ EmbeddedApp: {}, appConfig: { appCode: 'fixture-alpha', sdkUrl: 'https://alpha.example.test/sdk.js' } });
  vm.runInContext(source, context);
  const host = context.component, registrations = new Map();
  assert.equal(host.computed.appCode.call({ elePropObj: {} }), 'fixture-alpha');
  assert.equal(host.computed.appCode.call({ elePropObj: { appCode: 'fixture-beta' } }), 'fixture-beta');
  assert.equal(host.computed.sdkUrl.call({ elePropObj: { sdkUrl: 'https://beta.example.test/sdk.js' } }), 'https://beta.example.test/sdk.js');
  let registered = 0;
  const Vue = { use() {}, customElement(name, component, options) {
    assert.equal(name, host.data().componentInfo.component); assert.equal(component, host);
    assert.equal(options.destroyTimeout, 1200000); registered++; registrations.set(name, component);
  } };
  const scope = vm.createContext({ Vue, VueCustomElement: {}, MobileHost: host, window: { customElements: { get(name) { return registrations.get(name); } } } });
  const entry = readFileSync(join(root, 'scripts/embedded-entry.js'), 'utf8').replace(/^import .*;$/gm, '');
  vm.runInContext('(() => {' + entry + '})();', scope);
  vm.runInContext('(() => {' + entry + '})();', scope);
  assert.equal(registered, 1, 'reloading bundle must not register the same custom element twice');
}

(async () => {
  await testLoader(); await testHost(); testBuildConfiguration(); testRegistration();
  console.log('PASS mobile template: SDK URL/cache/isolation/failure/timeout/retry, viewport, readiness, stale results/errors, activation/cleanup, application overrides and duplicate Web Component registration (mocked DOM/SDK).');
})().catch(error => { console.error(error); process.exitCode = 1; });
