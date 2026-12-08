import Vue from 'vue';
import VueCustomElement from 'vue-custom-element';
import MobileHost from '../frontend/pagecomponents/agentcici-mobile-host/agentcici-mobile-host.vue';

Vue.use(VueCustomElement);
const component = MobileHost.data().componentInfo.component;
if (!window.customElements.get(component)) {
  Vue.customElement(component, MobileHost, { destroyTimeout: 1200000 });
}
