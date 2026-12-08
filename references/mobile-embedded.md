# 移动端页面承载与应用嵌入

用户明确要求 CloudCC 移动端嵌入时读取本文；创建菜单或详情入口时继续读[移动入口配置](mobile-entry-configuration.md)。普通桌面 Web 入口保持原有 SDK 流程，不为每个应用自动创建原生页面。

## 1. 架构与能力核对

链路为：移动菜单或详情按钮 → CRM customPage → pagecomponent 薄容器 → 公共 SDK → 本组织 Setup runtime → 已安装版本的 Web 应用。容器只负责加载、上下文交接、可用高度及生命周期；表单、聊天、业务交互仍由独立 Web 实现。移动页面例外不扩展到横纵版 VisualPage/customComponent。

首次可用实现随 AgentCiCi 2.8.90 交付，但 SDK URL 中的 `1.1.0` 不代表服务器一定已具备嵌入能力。目标环境必须实际提供 `AgentCiCiAppFactory`、`mountEmbedded`、可用 runtime、已安装且支持移动布局的 Shadow DOM 应用。当前 `mountEmbedded` 只接受 `shadow-dom`，不要给 iframe 应用套此模板；缺少能力时报告具体依赖，不能在应用任务中自动部署平台。

先核对目标 CRM 与 AgentCiCi 的实际环境、组织和开发凭据，按[开发凭据校验](development-workflow.md#2-配置并验证开发凭据)执行。CRM 高代码及低代码使用已安装的 `cc-customization-expert-msapi`，先运行其 `tools/bin/cloudcc --version`，并逐项读取：

```bash
cloudcc doc platform/customPage introduction
cloudcc doc platform/customPage devguide
cloudcc doc platform/pagecomponent introduction
cloudcc doc platform/pagecomponent devguide
```

本文 `cloudcc` 代表该技能内可执行文件；执行时使用安装路径，`/project` 是应用项目根，不能把技能安装目录作为业务工程。低代码菜单/按钮/布局走 MetadataService；customPage/pagecomponent 是高代码，使用 CLI 的 devconsole/发布通道，不强行套低代码计划，也不直接拼接私有接口。

## 2. 建立组件和页面

应用源文件放 `applications/<appCode>/cloudcc/`；高代码工程在此初始化，CRM 配置/缓存仍共用项目根。工程需要本地配置入口时临时引用根文件，不复制凭据；已有本地配置先核对冲突，操作后移除本次创建的引用。类专用适配脚本不能当作组件创建命令使用。已有组件先读取，保留 CLI 管理的 ID，禁止复制其他组织的 `config.json`。

### 使用完整通用工程模板

[工程模板](../assets/mobile-embedded/package.json)可用于不同AI应用。它没有默认应用代码、固定域名、组织/用户/记录ID或组件物理ID；`mobile-app.config.json` 的两个必填值保持为空，未填写时构建明确失败。目录如下：

```text
cloudcc/
├── package.json                           # 配套依赖和build:embedded命令
├── vue.config.js                          # 配置校验、CSS随JS发布
├── scripts/embedded-entry.js               # 注册Web Component，防止重复注册
└── frontend/pagecomponents/agentcici-mobile-host/
    ├── mobile-app.config.json             # 目标appCode、目标环境sdkUrl
    ├── config.json                        # 由CloudCC CLI生成，模板不携带
    ├── agentcici-mobile-host.vue           # 组件入口及componentInfo
    └── components/
        ├── EmbeddedApp.vue                # 挂载、可用高度和生命周期
        └── load-sdk.js                    # 公共SDK加载/重试/隔离
```

在新建的应用高代码工程目录执行以下步骤。`/installed/agentcici` 表示本技能实际目录：

```bash
cloudcc create pagecomponent agentcici-mobile-host
# 只合并到刚生成的空工程，保留CLI生成的config.json
cp -R /installed/agentcici/assets/mobile-embedded/. .
# 填写frontend/pagecomponents/agentcici-mobile-host/mobile-app.config.json
npm install
npm run build:embedded
cloudcc package pagecomponent agentcici-mobile-host . --dry-run
# 检查包内容和组件身份后，在已授权的目标环境发布
cloudcc publish pagecomponent agentcici-mobile-host
cloudcc get pagecomponent .
```

不要在已有业务工程中整目录覆盖：先pull/核对组件及其`config.json`，逐文件合并组件入口、依赖、构建脚本和现有Vue配置；CLI生成但已不再引用的HelloWorld示例仅在确认属于本次新建工程时清理。模板不带config.json，也不覆盖或改写发布回执中的id。

组件目录内的 `mobile-app.config.json` 是无凭据的应用配置，会随组件依赖源码一起发布，不能放到CLI源码收集范围外：`appCode` 填目标组织已安装应用的实际代码，`sdkUrl` 填目标AgentCiCi服务的完整 `/sdk/agentcici-app@1.1.0.js` 地址。模板不写任何环境域名；不能把运行Key、CRM Token或连接应用Secret加进此文件。

组件入口提供应用代码/SDK地址两个扩展属性输入，允许页面的 `elePropObj.appCode/sdkUrl` 覆盖默认值，用同一通用容器承载不同应用。共用组件时，每个页面显式保存其目标应用和环境，避免修改默认值影响其他页面；目标变化通过key重建承载实例并清理旧请求。业务UI仍在各自Web应用中。

逻辑名 `agentcici-mobile-host` / `component-agentcici-mobile-host` 是模板名称，不是组织物理ID。目标组织已有该组件时先判断复用；需要独立组件时先通过CLI以新名称创建，再同步改目录/入口文件名、入口componentInfo、注册脚本import和package.json的构建名称，保持CLI配置、Vue构建配置的应用配置路径、注册标签和输出名一致；不要借改id覆盖另一个组件。

模板使用当前已验证配套版本Vue/Vue模板编译器2.7.16、vue-custom-element3.3.0和Vue CLI5.0.9；Vue与模板编译器版本必须一致，安装后将业务工程自己的依赖锁文件纳入管理。它是组件库构建工程，不需要独立业务index.html；也不把这些构建依赖复制进AI应用运行包。

`npm run build:embedded` 使用显式 `scripts/embedded-entry.js` 注册入口，输出 `frontend/build/component-agentcici-mobile-host.umd.min.js` 等UMD产物，正好对应CLI默认查找目录。只编译组件Vue文件不足以保证自定义元素已注册；不要省略入口脚本。CLI重新pull后，组件源码与应用配置会恢复，工程级package.json/注册脚本/Vue构建配置仍从此模板合并，不要把CLI源码回读当作完整构建工程回读。CSS由JS注入，浏览器验收只加载发布JS，不额外挂CSS掩盖缺失。CLI不运行Node构建，也不把SDK或应用widget打包进薄容器。

模板加载器按SDK URL去重、动态加时间戳，失败可重试；通过 `factory(window, { isolated: true, sdkUrl })` 保留宿主的桌面SDK。提供的注册脚本从组件入口读取标签名，不在脚本中另存一份组件身份。

组件发布回执确定真实 `componentId`、唯一组件名及版本后，创建页面文件。下面占位符在执行前须替换成回读值：

```json
{
  "pageLabel": "移动应用助手",
  "pageApi": "agent_mobile_host",
  "pageContent": [{
    "name": "<component-unique-name>",
    "comId": "<published-component-id>",
    "embedded": true,
    "propObj": { "appCode": "<target-app-code>", "sdkUrl": "<target-sdk-url>" }
  }],
  "compList": [{
    "id": "<published-component-id>",
    "compUniName": "<component-unique-name>"
  }]
}
```

```bash
cloudcc get customPage . agent_mobile_host
cloudcc create customPage . @mobile-page.json
cloudcc detail customPage . agent_mobile_host
cloudcc bind pagecomponent . agent_mobile_host agentcici-mobile-host --embedded true --dry-run
# 审阅后实际保存并回读
cloudcc bind pagecomponent . agent_mobile_host agentcici-mobile-host --embedded true
cloudcc detail customPage . agent_mobile_host
```

页面存在时改用 `update customPage . agent_mobile_host @mobile-page.json`，保留原 ID 和其他组件/画布数据；不能用最小示例覆盖已有整页。CLI 会处理 `pageContent` 的 wire 字符串化；`compList` 必须是 `{id, compUniName}`。组件重新发布后检查页面引用是否仍指向旧 ID，必要时重新绑定；HTTP 200 或 `result=true` 不能掩盖 devconsole 非成功 `returnCode`。

## 3. 挂载、上下文与应用接口

承载模板执行 `sdk.mountEmbedded({appCode, container, onError})` 并等待 `instance.ready`。SDK 从组织已安装快照读取 `renderConfig.entryUrl`；不得写死 widget 版本、用本机副本兜底或直接指定另一个组织的制品 URL。应用按[Web 开发协议](web-app-development.md)注册 `mount(container, context, bridge)`，返回 `destroy()`；可提供 `updateContext(next)`、`beforeClose()`。请求使用 `bridge.refreshRuntime()` 获取最新运行身份，清理时响应 `bridge.signal`。

SDK 已完成以下读取和规范化，容器不再复制一套认证实现：

| 来源 | 应用取得的信息 | 处理规则 |
| --- | --- | --- |
| `CCUtils.getPlatform()` | `pageContext`、移动用户及服务定位 | 异步等待，不能当同步对象读取 |
| `pageURLOption.recordId`、原生 `recordId` | `pageContext.recordId` | 前者优先；无记录的菜单不填假记录 |
| `platform.pageApi`、`pageURLOption.pageApi` | `pageContext.pageApi` | 可能是承载页面 API，不能当业务对象 API |
| `wgtInitNativeOptions` 与可用的 `CCUser.getUserInfo()` | `currentUser` 的组织、用户、姓名、语言 | 仅提取需要的白名单字段，不传整份原生对象 |
| `CCToken.getToken()`、本组织 runtime | 当前请求鉴权与应用身份 | 每次刷新重新核对，不能缓存另一用户的身份 |
| 调用方明确提供的 `objectName`、`recordId`、`launchContext` | 业务定位与额外启动参数 | 仅在确有来源时传入，不从 pageApi 猜对象 |

`currentUser` 用于显示和请求定位，不是可信授权凭证。容器可以用 `instance.getContext()` 查看已就绪上下文，但不要把完整对象打印到 Console；其中可能包含运行 Key 和 CRM Token。记录 ID 只用于定位；业务查询仍需当前用户授权，可通过自定义类或智能体允许的工具读取。不要在 Web 中从跨域 parent 取 CCDK，也不把整个 CRM Token/原生上下文传给模型。读取页面开关关闭时，由应用移除相应模型业务上下文，不改变必要的服务端鉴权。

## 4. 服务地址与换票

| 用途 | 当前 SDK 解析依据 | 不可混用的地址 |
| --- | --- | --- |
| 组织 runtime | 显式 `setupBase` → `Glod['ccex-setup']` → 原生 `lightningWebUrl` 下的 `/ccdomaingateway/setup` | 原生 API 根不是 Setup 根 |
| OpenAPI 换票 | 移动端优先 `CCToken.getOpenApiToken`（按组织/用户/连接应用隔离），缺失/失败/空结果时以当前登录会话向原生 `BASE_URL` 的 `/api/cauth/convert` 换票 | 不能用 CRM 页面网关代替原生 API 服务 |
| CRM 调用者验证 | `lightningWebUrl` 下的 `/ccdomaingateway`，缺少时读取 `CCConfig.getBaseUrl()` | 不能把换票的 `BASE_URL` 填到 `X-Cloudcc-Base-Url` |
| 智能体运行 API | runtime 的 `context.apiBase` | 已含 `/openapi/v1`，应用只拼相对端点 |

换票参数来自已安装 runtime 的连接应用配置，只在 SDK 内使用；不要向适配器、子 iframe 或模型暴露 Secret，不硬编码 Client ID/Secret。SDK 未取得身份时明确失败，不回退开发者 Token 或标准 Key。`parameters` 返回 200 不能证明聊天的 CRM 调用者链路成功；须按[运行接口](agent-runtime-openapi.md)核验同一鉴权类型的实际受保护请求。聊天 SSE 应同时接受 JSON，以保留非流式错误正文。

## 5. 页面逻辑与移动交互

- `mounted` 挂载，`deactivated` 停止，重新 `activated` 重建，`beforeDestroy` 释放实例和监听。异步加载用代次检查，退出后的迟到结果不能重新挂载。SDK在容器移除、路由或身份变化时销毁；记录变化后重新进入或明确重建，不沿用旧请求。
- 结合 `visualViewport` 与容器顶部计算可用高度。外层 flex 使用 `min-height:0`；消息区独立滚动，输入区不随长回复被撑走。处理软键盘与底部安全区，不能只在固定高的开发页面验收。
- 文件选择、上传大小/类型、归属验证分别检查。若原生文件选择器不接受扩展名过滤，可在移动输入使用 `accept="*/*"` 且不设置 `capture`，仍保留选后与服务端校验；不要把设备界面行为当成浏览器已保证的能力。
- 录音失败先区分宿主权限/设备启动、票据、ASR 连接三阶段。拒绝权限不循环请求；退出取消录音并释放轨道。转写与实时语音通话是不同功能，分别读[转写](voice-input.md)或[语音通话](voice-call.md)。

## 6. 发布、验证和排查

应用 Web 发布、市场上架、CRM 升级、组件发布和页面绑定是不同状态。先确认目标SDK能力与已安装Web可用，再发布容器及配置入口。当前AI应用包并未因此自动支持 customPage/pagecomponent/移动设置资源；目标安装器未声明支持时，用专用CLI单独配置并列明交付步骤，不能往清单中塞未知资源类型。

验收分层记录：

1. 本地模板测试：在技能目录执行 `node scripts/test_mobile_embedded.cjs`，覆盖加载去重/失败重试、隔离 SDK、迟到响应、生命周期和高度变化；该测试使用模拟DOM/SDK，不代表原生设备验收。
2. 实际构建浏览器：只加载发布JS，检查 SDK → runtime → 安装版本widget，当前记录/无记录菜单、长回复滚动、软键盘尺寸、文件选择和退出清理；服务模拟结果单列。已有Chrome与Playwright的开发机可设置 `MOBILE_PROJECT_DIR` 指向按本节生成并构建的临时工程，运行 `node /installed/agentcici/scripts/test_mobile_build.mjs`（必要时通过 `PLAYWRIGHT_MODULE` 指定已安装Playwright模块）；该冒烟使用模拟SDK验证UMD注册、JS样式、应用/环境切换及清理，不调用CRM。
3. 真实环境：组件源码/版本与页面绑定回读、菜单与详情入口可见、runtime安装版本、资源票据下载和当前用户鉴权链路。
4. 真机：分别检查目标Android/iOS宿主中的打开/返回、记录定位、键盘、系统文件库、录音权限。没有设备时列待验，不以模拟视口替代。

| 现象 | 优先核对 |
| --- | --- |
| 白屏/旧界面 | SDK是否为JS而非SPA HTML、组件引用/版本、JS内联CSS、runtime安装版本与实际widget网络地址 |
| 菜单或按钮不可见 | 应用关联、简档可见性、移动布局与实际记录类型分配；见入口指南 |
| 记录错误 | 平台异步结果、两处recordId优先级、pageApi与业务对象的区别、旧实例是否清理 |
| 换票成功但聊天500 | JSON错误正文、CRM页面网关与原生API根、当前用户/组织绑定 |
| 录音或文件库异常 | 原生权限/设备阶段与Web调用分开；不能通过修改服务端鉴权掩盖设备问题 |

调试工具仅按需求临时启用，不打印票据、音频或完整业务上下文；交付时清理临时浮动入口。通用模板不包含Eruda。CLI `verify injectionPage`可辅助检查页面/组件引用，但不要把其iframe专用断言用于Shadow DOM成功判定。
