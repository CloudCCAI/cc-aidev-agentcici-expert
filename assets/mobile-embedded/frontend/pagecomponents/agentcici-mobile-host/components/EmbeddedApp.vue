<template>
  <section ref="panel" class="embedded-app" :style="{ height: panelHeight + 'px' }">
    <div v-if="status" class="embedded-status" role="status">
      {{ status }} <button v-if="failed" type="button" @click="start">重试</button>
    </div>
    <div ref="content" class="embedded-content"></div>
  </section>
</template>

<script>
import loadSdk from './load-sdk';

export default {
  props: {
    appCode: { type: String, required: true },
    sdkUrl: { type: String, required: true }
  },
  data() {
    return { panelHeight: 600, status: '正在加载应用…', failed: false };
  },
  mounted() {
    this._generation = 0;
    window.addEventListener('resize', this.resize);
    window.visualViewport?.addEventListener('resize', this.resize);
    window.visualViewport?.addEventListener('scroll', this.resize);
    this.resize();
    this.start();
  },
  activated() {
    if (this._inactiveHost) { this._inactiveHost = false; this.resize(); this.start(); }
  },
  deactivated() {
    this._inactiveHost = true;
    this.stop();
  },
  beforeDestroy() {
    this.stop();
    window.removeEventListener('resize', this.resize);
    window.visualViewport?.removeEventListener('resize', this.resize);
    window.visualViewport?.removeEventListener('scroll', this.resize);
  },
  methods: {
    resize() {
      if (!this.$refs.panel) return;
      const viewport = window.visualViewport;
      const bottom = viewport ? viewport.height + viewport.offsetTop : window.innerHeight;
      this.panelHeight = Math.max(180, Math.floor(bottom - this.$refs.panel.getBoundingClientRect().top - 8));
    },
    stop() {
      this._generation += 1;
      this._instance?.destroy();
      this._instance = null;
    },
    async start() {
      this.stop();
      const generation = this._generation;
      this.status = '正在加载应用…';
      this.failed = false;
      try {
        const sdk = await loadSdk(this.sdkUrl);
        if (generation !== this._generation) return;
        const instance = sdk.mountEmbedded({
          appCode: this.appCode,
          container: this.$refs.content,
          onError: error => {
            if (generation === this._generation) { this.status = error.message; this.failed = true; }
          }
        });
        this._instance = instance;
        await instance.ready;
        if (generation !== this._generation) return;
        this.status = '';
      } catch (error) {
        if (generation === this._generation) { this.status = error.message; this.failed = true; }
      }
    }
  }
};
</script>

<style scoped>
.embedded-app { display:flex; flex-direction:column; min-height:180px; min-width:0; overflow:hidden; background:#fff; color:#393939; font:14px sans-serif; }
.embedded-content { flex:1; min-height:0; min-width:0; overflow:hidden; }
.embedded-status { flex:none; padding:12px; overflow-wrap:anywhere; }
button { padding:6px 10px; border:1px solid #e1e1e1; border-radius:4px; background:#fff; color:#2d6cfc; font:inherit; }
</style>
