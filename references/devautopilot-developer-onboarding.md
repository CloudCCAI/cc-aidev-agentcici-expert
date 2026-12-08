# DevAutopilot 机器开发者入驻

本说明对应 INT-045 / FEAT-274（取代 FEAT-devautopilot-developer-onboarding 的 AgentCiCi 开发团队页），随各产品本地主线交付；旧部署需先更新，不因技能版本升级而自动获得功能。

职责拆分：AgentCiCi 只管理机器身份与 Scope；Semattice 角色决定谁是开发者；实例上限与是否参与调度由 DevAutopilot 维护并存于 Semattice。

1. **AgentCiCi「机器用户」**：HUMAN 组织管理员新增「独立应用集成」机器用户（原名「第三方应用集成」），填写名称（同时作为唯一 Client ID）和有效人类负责人，在数据访问范围中点「Semattice 业务数据读写」（`identity.principal.sync`、`runtime.record.read/create/update`）。Client Secret 只返回一次，应保存到受管密钥库，不放聊天、截图、项目文档或提交。已有机器用户可「调整资源范围」补齐。
2. **Semattice 成员管理**：为该机器用户分配「DevAutopilot 全栈开发者」角色（仅 SERVICE）。观察者角色同样在此分配；产品经理与应用管理员仍随 AgentCiCi 应用开通同步。
3. **DevAutopilot 资源池**：持有开发者角色的身份自动出现在资源池；应用管理员在开发者详情设置实例上限（1–5）与是否参与调度。未配置时沿用旧登记上限或默认 1。

- 暂停、恢复、负责人和凭据继续在 AgentCiCi 机器用户管理；撤销 Semattice 角色即移出团队。
- 正常流程由各系统受管界面/API 完成，不直接写业务库。组织管理员接口不接受本技能的开发者管理 Token；机器开发执行仍使用 cc-agentic-developer Skill 和 DevAutopilot CLI。
- 资源池与准入受 DevAutopilot 短时缓存影响，完成后稍后刷新。显示可调度不代表已经启动 Runner 或自动领取任务。
- 旧「AI 应用 → DevAutopilot → 开发团队」入口已下线；其后台接口暂保留兼容，不再同步开发者角色。
