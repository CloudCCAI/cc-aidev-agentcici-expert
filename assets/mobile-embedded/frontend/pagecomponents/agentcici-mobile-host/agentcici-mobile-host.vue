<template>
  <embedded-app :key="appCode + '|' + sdkUrl" :app-code="appCode" :sdk-url="sdkUrl" />
</template>

<script>
import EmbeddedApp from './components/EmbeddedApp.vue';
import appConfig from './mobile-app.config.json';

export default {
  components: { EmbeddedApp },
  props: {
    elePropObj: { type: Object, default: () => ({}) }
  },
  data() {
    return {
      componentInfo: {
        component: 'component-agentcici-mobile-host',
        compName: '移动应用容器',
        compDesc: '通过公共 SDK 加载已安装的 AI 应用',
        loadModel: 'lazy'
      },
      propObj: { id: '', appCode: '', sdkUrl: '' },
      propOption: {
        appCode: { lable: '应用代码', type: 'input' },
        sdkUrl: { lable: 'SDK 地址', type: 'input' }
      }
    };
  },
  computed: {
    appCode() { return this.elePropObj.appCode || appConfig.appCode; },
    sdkUrl() { return this.elePropObj.sdkUrl || appConfig.sdkUrl; }
  }
};
</script>

<style scoped>
</style>
