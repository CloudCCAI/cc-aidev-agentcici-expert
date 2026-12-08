const loading = new Map();

export default function loadSdk(sdkUrl) {
  if (!sdkUrl) return Promise.reject(new Error('请配置目标环境的 SDK 地址。'));
  const url = new URL(sdkUrl, document.baseURI);
  if (!['https:', 'http:'].includes(url.protocol)) return Promise.reject(new Error('SDK 地址必须使用 HTTP 或 HTTPS。'));
  const key = url.href;
  if (!loading.has(key)) {
    const pending = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const fail = message => { clearTimeout(timer); script.remove(); reject(new Error(message)); };
      const timer = setTimeout(() => fail('SDK 加载超时，请重试。'), 20000);
      url.searchParams.set('_t', Date.now());
      script.src = url.href;
      script.async = true;
      script.onload = () => {
        clearTimeout(timer);
        script.remove();
        try {
          if (typeof window.AgentCiCiAppFactory !== 'function') throw new Error('目标 SDK 不支持独立实例。');
          const sdk = window.AgentCiCiAppFactory(window, { isolated: true, sdkUrl: key });
          if (typeof sdk.mountEmbedded !== 'function') throw new Error('目标 SDK 不支持移动内嵌。');
          resolve(sdk);
        } catch (error) { reject(error); }
      };
      script.onerror = () => fail('SDK 加载失败，请检查网络后重试。');
      document.head.appendChild(script);
    }).catch(error => { loading.delete(key); throw error; });
    loading.set(key, pending);
  }
  return loading.get(key);
}
