# 单智能体运行 OpenAPI 教程

## 独立语音电话（仅适用于已部署 TASK-free-call 的平台）

语音 SDK 的 transport 按轮 POST 到 `${apiBase}/chat-messages/free-call`，使用与普通对话相同的运行身份、CRM 鉴权和流式事件。平台配置 `cici.openapi.free-call-agents` 为允许的组织 ID/智能体 ID 组合，多项以英文逗号分隔，默认关闭。需要 chat 和 audio 权限。

传 query、user、responseMode=streaming，首轮省略 conversationId，接收 task_started 返回的 conversation_id 后仅在本通使用。结束丢弃 ID。平台照常保存消息，模型只接收本通最近 20 条历史及本轮输入，跳过导师提示、知识、技能、工具和跨会话记忆。不可带文件、知识库 ID 或技能。旧平台或未启用时停止通话，不回退到普通对话。

## 与管理 OpenAPI 的区别

运行 OpenAPI 用于让外部应用与一个已发布智能体对话、维护会话和上传文件。它使用该智能体自己的 Agent API Key：`Authorization: Bearer <AGENTCICI_API_KEY>`。开发者管理 Token 不能调用运行 API，Agent API Key 也不能管理平台资产。

Agent API Key 可由有权限的开发者通过[管理命令](agents.md#运行-api-key-管理)创建和撤销，也可由组织管理员在智能体详情的“开放 API 文档/密钥管理”中创建、限制来源并管理生命周期。

## apiBase 与请求路径

- `apiBase` 是完整运行 API 基地址，包含 `/openapi/v1`。生产嵌入模式直接使用宿主 runtime 返回的 `context.apiBase`。
- 本地测试在未提交的本地配置中提供完整 `apiBase`，例如 `http://127.0.0.1:8080/openapi/v1`；curl 示例中的 `AGENTCICI_API_BASE` 使用同样的完整地址。这与管理脚本使用的平台根地址 `AGENTCICI_BASE_URL` 不同。
- 业务请求代码不得包含 `/openapi/v1` 字面量、前缀常量或补齐逻辑；只去掉 `apiBase` 末尾的斜杠，再拼接相对端点。HTTP 端点不得提取 origin 或使用根路径覆盖 `apiBase` 已有路径；语音 WebSocket 按服务端返回的 `websocketPath` 解析，见[实时语音输入](voice-input.md)。

以下 `standard` 请求示例用于说明 URL 拼接。CRM 内嵌应用采用默认选型时，请求体按下文携带 `cloudccContext`。

```js
const apiBase = context.apiBase.replace(/\/$/, '');
const response = await fetch(`${apiBase}/chat-messages`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${context.apiKey}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({ user: context.user, query, responseMode: 'blocking' })
});
```

验收时确认本地配置包含前缀，最终请求地址中的前缀恰好出现一次；带或不带末尾斜杠的 `apiBase` 都得到相同端点。源码与构建产物中的运行请求代码不得硬编码该前缀；本地配置缺失时修正配置，不在请求代码中兜底补齐。

## 快速调用

以下 curl 示例使用 `standard` Key，适用于已明确无需当前 CRM 用户会话的调用。

```bash
curl -X POST "${AGENTCICI_API_BASE%/}/chat-messages" \
  -H "Authorization: Bearer $AGENTCICI_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: order-question-001" \
  -d '{"user":"customer-001","query":"我的订单到哪里了？","responseMode":"blocking"}'
```

- `user` 是调用方稳定用户标识。
- `query` 是本轮问题。
- `responseMode` 使用 `blocking` 获取 JSON，或 `streaming` 获取 SSE。
- 后续轮次传回 `conversationId`；有副作用的请求应设置稳定的 `Idempotency-Key`。

### 并发额度与重试

租户运行并发额度暂时用尽时，阻塞调用返回 HTTP 429／`runtime_concurrency_exceeded` 和 `Retry-After`；已经建立 HTTP 200 SSE 的流式调用通过 `error` 事件返回同一错误码。错误详情中的 `retryable=true` 和 `retryAfterMs` 表示可以有界退避；调用方等待建议时间后重试，最多两次，并继续复用原幂等键。不要把该错误显示为百炼、模型或工具 502，也不要无间隔并发重放。HTTP 500、502 和无证据工具失败不适用此退避规则，应按各自错误码诊断。

阻塞回答使用任一已绑定联网搜索且取得结构化来源时，响应 `data.runtime.webSources` 返回本轮模型实际可见来源账本的 URL、标题和域名，供严格 JSON 输出或应用自己的来源区域使用。该账本只证明搜索上游返回了结构化来源，不等于网页正文已经通过对应抓取工具核验。`managed_web_*` 与 `structured_web_*` 是独立供应方式；运行端不得在失败时替调用方静默切换。

需要严格隔离工具时，在请求体增加服务端执行的 `toolPolicy`，不要只在 query 或提示词中描述限制：

```json
{
  "toolPolicy": {
    "allowedTools": ["managed_web_search"],
    "forbiddenTools": ["managed_web_extract"],
    "requiredTool": "managed_web_search",
    "executionMode": "TOOL_ONLY",
    "maxToolCalls": 1,
    "maxProviderSearchCalls": 3,
    "maxProviderFetchCalls": 0,
    "totalTimeoutMs": 45000
  }
}
```

`allowedTools` 会收窄本轮工具目录，因此 `tool_load` 也不能加载禁止工具。`requiredTool` 未实际执行时，平台拒绝模型直接答案；`TOOL_ONLY` 会缓冲最终输出。阻塞响应的 `data.researchResult` 独立返回来源账本、质量状态、平台调用计数和实际生效策略，不依赖模型把工具结果重新整理进答案。

## 运行端点

以下路径均相对于 `apiBase`，表中的开头斜杠仅用于与基地址拼接。

| 能力 | 方法与相对路径 |
|---|---|
| 参数信息 | `GET /parameters` |
| 发送消息 | `POST /chat-messages` |
| 确定性来源发现 | `POST /web/discover` |
| 确定性批量网页读取 | `POST /web/fetch` |
| 停止流式任务 | `POST /chat-messages/{taskId}/stop` |
| 会话列表 | `GET /conversations` |
| 消息列表 | `GET /messages` |
| 会话改名 | `POST /conversations/{conversationId}/name` |
| 删除会话 | `DELETE /conversations/{conversationId}` |
| 消息反馈 | `POST /messages/{messageId}/feedbacks` |
| 推荐问题 | `GET /messages/{messageId}/suggested` |
| 上传文件 | `POST /files/upload` |
| 导入远程文件 | `POST /files/import` |
| 提交录音转写 | `POST /audio/transcriptions` |
| 查询转写任务 | `GET /audio/transcriptions/{taskId}` |
| 申请语音凭证 | `POST /voice-sessions?scene=voice-asr` |

`POST /web/discover` 只返回搜索候选，不抓取正文；请求可包含 `query`、`context`、`maxResults`（1–50）、`maxSearchRequests`（1–5）和 `totalTimeoutMs`。`maxResults` 是多次搜索合并、去重后的最终 `sources` 返回上限；当内部候选池更大时，可选诊断 `candidatePoolSize` 给出截断前数量，`returnedSourcesTruncated=true`。需要多次搜索时，服务端根据当前缺少的一手来源、反向材料、独立域名或候选数量选择下一查询；`queryAttempts` 只披露顺序、用途、是否成功和新增候选数，不返回完整查询文本，`searchStopReason` 说明达到发现门槛、查询/时间预算耗尽、无可用补搜或连续无新增等停止原因。一手来源由上游明确类型或平台审计过的官方域名保守识别，只表示发布主体身份，不表示正文事实或材料冲突已经核验。`providerUsage.platformSearchRequests` 是平台实际发出的供应商请求数；百炼按请求次数计费时，`billingBasis=PLATFORM_REQUEST`、`billableRequestCount` 等于该请求数且 `billingCountComplete=true`，即使 Token usage 缺失也成立；其他供应商没有已确认计费契约时不会套用此口径。`context` 可为字符串或 JSON 对象，对象会序列化为结构化搜索背景；它不得包含密钥、Token等秘密，序列化后最多8000字符，数组、数字等其他类型返回400。

`POST /web/fetch` 接受 `urls`（1–8个）、`concurrency`（1–4）、`timeoutPerUrlMs`、`maxContentCharsPerUrl` 与 `totalTimeoutMs`，只做严格公共 HTTP/HTTPS 读取，不调用模型或发现新 URL。支持 HTML、纯文本和可提取正文的 PDF；扫描型 PDF 不做 OCR，正文不足时返回 `BODY_UNAVAILABLE`。结果逐 URL 返回最终地址、跳转链、HTTP状态、内容类型、首字节和总耗时、正文/哈希或明确失败阶段；每个去重后的 URL 只出现在 `sources` 或 `failedSources` 之一，并在各自数组中保持输入顺序。整轮截止时取消未完成子任务并保留截止前已经完成的结果。失败项的 `retryable` 仅表示重新发起一次新请求可能有意义：408、425、429、500、502、503、504 及网络/首字节/正文超时为 `true`，确定的 404、内容类型或正文问题、取消为 `false`；接口本身不自动重试。两者使用运行 Key 的 `chat` scope、分钟/日调用额度，并要求智能体当前分别绑定 `managed_web_search` 或 `managed_web_extract`。

上传接口返回文件 `id` 后，在 `chat-messages.files[].upload_file_id` 中引用。文件类型、大小、模型能力或解析失败都应作为明确错误处理，不要静默忽略附件。

## 发布与凭据相互独立

开启 API 渠道即可满足发布入口条件，不要求先创建 Key。未发布的智能体也可创建 Key，开发者管理接口仍检查智能体存在及 OPENAPI 权限。创建 Key 不会自动发布或开启渠道；实际调用仍需要满足运行端的鉴权、发布及渠道条件。

## 运行 Key 选型与排查

新应用在 `application.json` 显式声明 `agent.keyType`，让联调和安装使用同一类型。

| 场景 | `agent.keyType` | `chat-messages` 请求 |
| --- | --- | --- |
| CRM 内嵌应用接入智能体，默认选型 | `cloudcc` | 使用同一宿主 runtime 的 `apiKey`、`apiBase`、`user` 和 `cloudccContext` |
| 已明确智能体无需当前 CRM 用户会话，例如独立应用的普通对话，或 CRM 内嵌应用中仅由 Web 独立访问 CRM、智能体只做文本处理 | `standard` | 省略整个 `cloudccContext` |

`cloudcc` 请求体携带 `cloudccContext: { accessToken, baseUrl, readPageInfo: false }`，其中 Token 和网关来自当前 CRM 用户会话，`user` 使用宿主给出的当前 CRM 用户标识。服务端验证 Token、网关与 Key 所属租户的 CRM 组织关系，再将该会话用于本次工具调用。Token 只用于鉴权，禁止放进模型 query、metadata、URL 或日志，也不要借用管理凭据或其他用户的 Token。

自 AgentCiCi `2.8.117` 起，CRM 页面网关支持客户自定义域名，不再要求 `.cloudcc.cn` 后缀。`baseUrl` 仍取自宿主 SDK 的当前 CRM 网关，使用 HTTPS、默认或443端口及 `/ccdomaingateway`、`/ccdomaingateway/apisvc` 或 `/lightningapi` 路径；不携带用户名密码、查询参数或 hash。原有组织 `.apis.cloudcc.cn` API 根地址保持兼容；自定义域名不能以任意根路径代替网关路径。本机/IP目标继续拒绝，localhost 开发例外不用于运行用户身份验证。放开域名不跳过当前用户 Token 验证、组织归属及目录权限校验。

**遇到 `cloudcc_context_not_allowed`（HTTP 400）或提示 `cloudccContext is only allowed for cloudcc API keys` 时**，服务端实际解析到了 `standard` Key，同时请求携带了 CRM 上下文。按调用场景排查：

1. 已明确智能体无需当前 CRM 用户会话时，保留 `standard`，构造请求时省略整个 `cloudccContext`。宿主可能为 Web 直调自定义类提供 CRM 上下文，不能把宿主对象整体合并进智能体请求。
2. CRM 内嵌应用采用默认选型时，核对源清单 `agent.keyType`、发布包 `installationManifest.agentRuntime.keyType` 和已安装应用的 `context.keyType` 都为 `cloudcc`。旧安装仍使用 `standard` 时，通过安装或升级流程生成对应类型的运行 Key，再从 CRM 入口重新打开。检查实际请求是否使用本次宿主返回的 Key，排除本地测试 Key、旧缓存或环境错配。修改客户端的 `keyType` 字符串不会改变服务端凭据类型。
3. 本地联调检查测试凭据的 `credential.keyType`，与目标调用链一致。目标 CRM 验收至少跑一次实际对话，涉及 CRM MCP 时核对工具确实以当前用户执行。诊断记录只保留类型、环境、请求 ID 和错误码，省略 Key 与 Token。

0.3.0智能分析前端还要求blocking响应metadata.runtime.toolCallCount提供本轮服务端工具执行计数；缺失时不展示ready数据。此计数表示执行过工具，不代替具体工具成功、权限和数据完整性验收。

## 实时语音输入

应用需要麦克风转文字时，读取[语音接入指南](voice-input.md)，按宿主身份刷新、audio权限、短期凭证与WebSocket握手接入；指南包含音频格式、转写拼接、停止清理和接入验收。语音只产生文字，发送智能体继续使用本教程的chat-messages。

持续语音问答、平台播报和插话优先使用[通用持续通话SDK](voice-call.md)，由SDK组合ASR、chat-messages与voice-speech；对照其中的权限、会话、停止和合成契约，不把转写自动当成一次聊天。

## 异步文件转写

适用于已部署异步转写接口和配套迁移的版本。旧版只有实时语音凭证时，先确认目标环境的运行 API 版本与 file-asr 模型配置。导入已有音视频无需按实时速率推流。运行 Key 要有 audio 权限。以下 headers 是当前运行身份的请求头，包含 Authorization，CRM Key 每次还要带最新 X-Cloudcc-Access-Token 和 X-Cloudcc-Base-Url。上传时由浏览器设置 multipart 边界。

```js
async function submitRecording(context, headers, file, requestKey) {
  const body = new FormData();
  body.append("file", file);
  const base = context.apiBase.replace(/\/$/, "");
  const uploadHeaders = new Headers(headers);
  uploadHeaders.delete("Content-Type");
  uploadHeaders.set("Idempotency-Key", requestKey);
  const response = await fetch(base + "/audio/transcriptions", {
    method: "POST", headers: uploadHeaders, body
  });
  if (!response.ok) throw new Error("上传失败 " + response.status);
  return response.json();
}

async function readRecording(context, headers, taskId) {
  const base = context.apiBase.replace(/\/$/, "");
  const response = await fetch(base + "/audio/transcriptions/" + encodeURIComponent(taskId), { headers });
  if (!response.ok) throw new Error("查询失败 " + response.status);
  return response.json();
}
```

- 单文件最多 200 MiB（209715200 字节），上传网关请求体上限建议至少 210 MiB，支持 mp3、wav、m4a、mp4 等。提交前为本次上传生成并保存随机请求键（最多 128 字符），网络重试沿用原键。同键不同内容返回 409。
- HTTP 202 返回 taskId 和 status。保存 taskId 到业务记录，重开时复用同一运行凭据和调用身份查询。非 CRM Key 按执行成员隔离，应用服务端还须校验最终用户对业务记录的权限。
- QUEUED 和 PROCESSING 每 5–10 秒查询一次，429 退避，离开页面停止轮询。SUCCEEDED 读取 transcript 的 text、speakerId、speakerName、startMs 和 endMs，毫秒时间可为空。FAILED 展示 error.code 和 error.message 并停止查询。新任务从受理起最多处理 3 小时（含排队），终态保留 24 小时，找不到、无权查看或已过期返回 404。模型支持的录音时长及语种由目标环境决定。
