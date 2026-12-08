# 移动端菜单与记录详情入口配置

本文用于用户明确要求的移动入口；承载页面先按[移动嵌入指南](mobile-embedded.md)创建并绑定。此处“详情页菜单”指记录详情的操作入口，平台通常以 `detailBtn` 自定义按钮实现，不能与应用选项卡菜单混用。

## 1. 开始前确定目标

记录目标环境/组织、应用代码、页面 API、入口中文名、菜单内部名、目标 CRM 应用、可见简档，以及详情入口的业务对象、记录类型和布局。ID 必须来自查询、候选或创建回执，不照抄其他环境。两个入口可共用同一承载页面；菜单无记录上下文，详情入口应带当前记录。

先读取已安装 `cc-customization-expert-msapi` 对应文档：

```bash
cloudcc doc platform/menu introduction
cloudcc doc platform/menu devguide
cloudcc doc platform/button introduction
cloudcc doc platform/button devguide
cloudcc doc platform/pagelayout introduction
cloudcc doc platform/pagelayout devguide
cloudcc doc platform/mobileSetting introduction
cloudcc doc platform/mobileSetting devguide
```

`cloudcc` 使用安装技能内绝对路径，`/project` 为项目根。先核对 provider；本技能配套 MSAPI 包的低代码变更必须通过 MetadataService 计划、应用和回读。不要因历史 UIAPI 直连可达就绕过 provider。

移动自定义页面地址形如：

```text
__UNI__110007E/#/pages/index/index?pageApi=agent_mobile_host
```

这是当前 Lightning 文档给出的原生容器路由样式，使用前核对目标 App/容器实际标识；不能当作所有 CloudCC 客户端的固定常量。`pageApi` 是已回读的页面 API，PC `lightningPage` 按当前菜单契约使用 `#lightning` 后缀，不要把该后缀重复写进移动 URL。不要在 URL 中放 Token、连接应用 Secret 或测试记录 ID。

## 2. 应用级移动菜单

### 创建和更新

先查询现有菜单，按目标 MetadataService 的 `menus` 契约准备 `mobile-menu.json`。字段须表达页面菜单类型、显示名 `tabName`、内部名 `pname`、PC页面引用 `lightningPage`、移动地址 `mobileurl`、图标，以及明确的应用/简档范围。页面引用在当前Lightning菜单指南中使用 `pageApi#lightning`；以当前服务的规范化和校验结果为准，不直接把Setup界面原始请求当成MetadataService规格。

```bash
cloudcc get menu /project
cloudcc normalize msapi /project menus @mobile-menu.json create
cloudcc validate msapi /project menus @mobile-menu.json create
cloudcc plan msapi /project menus @mobile-menu.json create
# 审阅目标页面、mobileurl、应用关系、简档范围后应用
cloudcc apply msapi /project <planId>
cloudcc changes msapi /project <changeId>
cloudcc get menu /project
```

不能把返回 plan 当成菜单已创建。平台菜单指南仍有历史 `create menu page <path> ...` / `update menu page ...` 位置参数示例，但核对的Strict MSAPI CLI 2.3.30已关闭该旧快捷形式，应使用上面的JSON计划。字段不受当前服务支持时先修正规格或报告缺少能力，不改用UIAPI直连绕开。

已存在页面菜单时，先读当前状态，将原ID与获准变更合并到更新规格，使用同样的normalize/validate/plan流程将操作改为 `update`；保留其他PC配置、图标、关联应用和可见性，不重建同名菜单。

### 配置可见性和应用关系

- 菜单应加入用户指定的 CRM 应用，并在目标简档中为 `show`；同时核对应用和业务对象权限。
- MetadataService 菜单计划未指定应用/简档时，可能默认关联全部应用/全部简档。目标为局部开放时，应在计划输入明确当前契约支持的应用/简档范围，重新生成计划；不要直接应用超出用户范围的默认项。
- 需要调整应用菜单顺序或简档权限时，按 `application`/权限相应文档生成独立计划并回读；不要假定创建菜单自动完成所有展示配置。
- 桌面脚本菜单和移动原生页面菜单可能需要分别配置，不因现有SDK桌面入口可用就断言手机可用。

### 可选：移动一级页面或主页快捷入口

仅在用户要求固定到底部一级页面或主页快捷区时调整移动设置，普通菜单不自动覆盖组织导航：

```bash
cloudcc get mobileSetting /project firstPage
cloudcc candidates mobileSetting /project firstPage
cloudcc update mobileSetting /project firstPage @mobile-first-page.json
# MSAPI应用计划后重新get
```

`firstPage` 的 `selectedItems` 必须恰好4个不重复的合法候选，顺序即展示顺序；替换某一项时保留其他3项。保存可能清理当前菜单运行时记录，不能声称回滚能恢复这部分会话状态。若新菜单不在候选中，先核对菜单类型、发布和可见性，不伪造候选ID。

主页快捷使用 `homepageShortcuts`，必须同时传 `hidden` 和恰好4个 `selectedItems`，同样先 `get/candidates`。本集成不要求开启离线缓存，不自动修改签到、水印或扫描配置。

## 3. 记录详情页菜单或按钮

### 创建入口资源

先查询实际对象和已有按钮；以下 JSON 中物理ID、PC目标和移动路由必须替换为当前环境的值，省略新按钮ID由平台生成：

```json
{
  "objId": "<queried-object-id>",
  "label": "移动助手",
  "name": "open_mobile_agent",
  "category": "CustomButton",
  "btnType": "detailBtn",
  "event": "lightning-url",
  "behavior": "self",
  "functionCode": "<verified-pc-page-or-url>",
  "mobileurl": "<verified-mobile-url>"
}
```

```bash
cloudcc get button /project <object-prefix>
cloudcc plan msapi /project button @mobile-detail-button.json create
cloudcc apply msapi /project <planId>
cloudcc changes msapi /project <changeId>
cloudcc get button /project <object-prefix>
```

不要为了移动入口覆盖既有按钮的PC脚本；需要PC不同展示时明确约定PC目标，或创建独立移动入口并按布局控制可见。`lightning-script` 的移动代码使用 `h5FunctionCode`；`lightning` 是PC脚本模板类型，不能只写PC `functionCode` 就宣称支持移动端。

### 分配到移动详情布局

创建按钮后还须配置目标对象实际使用的移动布局。先按当前用户简档、记录类型及动态布局规则确认命中的布局，再读取其移动子布局。当前文档使用 PC 根布局ID定位移动子布局，不拿移动子记录ID猜保存参数：

```bash
cloudcc get pagelayout /project <object-prefix>
cloudcc detail pagelayout /project mobile <object-id-or-api> <pc-root-layout-id>
```

目标CLI/MetadataService若已公开移动按钮分配能力，按其真实候选和布局契约生成变更，保留既有标准/自定义按钮、排序和数量设置，应用后回读。当前核对的CLI 2.3.30文档明确移动 `sections` 保存，未给出完整的移动按钮分配 MSAPI 写契约；不能据此编造 `update mobileButtons`、把PC `buttons[]` 当作移动分配，或直调内部 `saveButtonLayout`。

此边界下的完整人工步骤：进入 Setup 的目标对象页面布局，选择实际命中的**移动布局**，将刚创建的自定义按钮加入展示区，按需求调整顺序及可展示数量并保存；再核对当前记录类型/简档的布局分配。只有按钮创建/查询成功时，应把“移动布局分配”记为待完成。用户已授权且后台具备操作条件时可通过UI完成，否则提供精确对象、布局、按钮回执和待配项目。

## 4. 当前记录传递

详情入口打开承载页面后，由 SDK 异步读取 `CCUtils.getPlatform()`，优先取 `pageURLOption.recordId`，缺少时取 `wgtInitNativeOptions.recordId`。先实际核对目标客户端是否自动传入；缺失时按该客户端文档补导航参数，不猜 `{recordId}`/`${recordId}` 等占位语法，不写死测试记录。

应用在 `context.pageContext.recordId` 接收定位，明确的业务对象用 SDK 的 `objectName`/启动参数传递；承载 `pageApi` 不是业务对象。仅有记录ID不足以授权查询，后端继续按当前CRM用户验证。

切换A/B记录、从菜单打开无记录页、返回后再次打开均应验证；无记录场景不要残留上次记录。关闭“读取页面信息”后不向模型发送记录业务上下文，CRM调用者鉴权仍保持。

## 5. 配置验收与交接

交付记录至少包括：目标组织、应用代码及已安装版本、组件唯一名/版本、页面API/回读引用、菜单回执/移动URL/应用与简档关系、详情按钮回执/对象/命中布局，以及计划和变更ID。记录保存在应用docs，不把实际租户ID、Token或客户记录塞进通用模板。

分别报告以下状态：

1. 菜单、按钮资源已创建且配置回读一致。
2. 应用关联、简档可见性、移动布局分配已完成；一级页面配置仅在需求范围内调整。
3. 手机上入口可见，点击后按组织runtime加载安装版本Web，无白屏。
4. 普通菜单无陈旧记录，详情入口取得当前记录；退出/重进/切换记录不串上下文。
5. 键盘、长消息滚动、附件和录音按实际应用功能验收。

需要撤回时，优先恢复本次变更前的配置或按MetadataService变更回滚；不要删除原有菜单、页面或客户数据。当前指南提供完整操作路径和工具边界，本轮技能维护不代表已经替任一CRM组织执行这些配置。
