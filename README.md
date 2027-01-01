# <img src="public/logo.svg" alt="" width="28"> MagicCabin · 2.0.0-rc.1

一个独立的单房间 Web 文本传输工具。打开地址，输入共享暗号，在另一台设备点击「复制」。沿用魔法小屋的消息卡片、标签、封印和底部输入区。无需账号系统、客户端、外部 CDN 或第三方接口。

**使用边界**　适合本人多设备或相互信任的小组。知道暗号的人都能读取、改标签、删除和清空。封印只防旁观，已登录的浏览器和服务端均能读取正文，没有端到端加密。不要传输私钥、助记词等高敏感内容。临时设备退出无法清理操作系统剪贴板、浏览器扩展或截屏。测试站只用模拟数据。

## 使用

- 新消息默认封印，点「轻点解封」或闭眼图标查看正文，点睁眼图标重新封印。标签使用原色底纹。复制按钮直接复制完整正文，不包含昵称、时间、标签，不改变显示状态。浏览器拒绝写剪贴板时，先点眼睛再手动选取。长文本折叠不影响复制。
- 仅通过标签按钮或点击现有标签设置发送标签。输入区的长标签会省略显示，点开可查看完整内容。正文开头的 #、首尾空格、缩进和换行均保留，浏览器文本框会规范化行结束符。UTF-8 正文最多 32 KiB，昵称、标签最多 20 个字符，空白正文和超长内容直接拒绝。
- 直接粘贴代码即可。展开后自动识别常见 JavaScript、TypeScript、JSON、YAML、Python、Shell、HTML、CSS、SQL 等片段，支持整条消息用三反引号或三波浪号包围并标注语言。保留原文及围栏，默认横向滚动，可点「自动换行」。点消息「更多操作」切换代码或普通文本，仅本次本机页面有效。复制始终取完整原文。
- 桌面 Enter 发送，Shift+Enter 换行。触屏主指针默认回车换行，点纸飞机发送。双箭头可展开或收起输入框，横屏时高度随可用空间调整。输入法选词时不发送。搜索在当前窗口内按昵称、正文或标签匹配，已封印的内容需要展开后才能看到正文高亮。
- 点「发送标签」、消息操作菜单或设置窗口外的空白处即可关闭。发送标签只有点「确定」或回车才生效，点外取消保留原标签和正文草稿。设置中的显示方式即时生效。编辑已有消息的标签、删除、清空和迁移确认窗口需要明确关闭。
- 设置可选择始终封印、新消息预览 5 秒或持续展示新消息。展开长消息不取消预览计时。预览到期时若正在选取文字，取消选区后再封印。历史消息初次载入和切到后台都会封印。可一键全封印。声音与标题未读提醒依赖已打开页面、浏览器音频授权和后台调度，不是系统推送。
- 默认临时会话 30 分钟，个人设备 30 天。刷新时先检查会话，登录仍有效就直接进入小屋。网络异常时可重试，无需重新输入暗号。个人模式在本机记住昵称、标签、通知和显示偏好。消息与草稿不写入网页持久缓存。退出会撤销该会话，个人偏好保留。公用电脑使用临时模式且不要让浏览器保存暗号。
- 发送失败先核对列表，再点「重试原消息」复用请求编号。网络故障时保留草稿和待重试信息，刷新、退出或会话到期会丢失未发送内容。关闭重试提示后重新发送会生成新编号。

## 部署与环境隔离

Node.js 推荐 24，npm 使用仓库锁文件。只有开发工具依赖，没有生产 npm 依赖。使用 Cloudflare Workers，支持 SQLite Durable Objects 的账号即可。不需要手工创建 D1、R2、KV 或 DO 命名空间。

|用途|配置|Worker|命令|
|---|---|---|---|
|本机|默认，本地模拟|仅本机|npm run dev|
|验收|顶层|magiccabin-test|npm run deploy:test|
|正式|production|magiccabin-prod|npm run deploy:prod|

两个环境都绑定自身的 Cabin 类，固定房间 single-room-v1。不同 Worker 使用独立 DO 命名空间、Secret、域名和 Host-only Cookie。不共享其他产品的登录、存储、路由或代码。同账号仍共享平台额度。配置不含账号 ID、生产域名或真实密钥。**环境名不切换账号**，部署必须先选对账号。不要将同一个 Worker 同时交给多个自动发布源。

### 本地与验证

在本仓库根目录运行。仅本地调试需要私有的 .dev.vars，在本机编辑器中添加 CHAT_PASSWORD，禁止提交。不要复用线上暗号。

```sh
npm ci
npm run check
npm audit
npm run dev
```

check 先检查浏览器脚本，再运行 Wrangler dry-run 和 Node 测试。测试使用独立的内存 SQLite、Miniflare/workerd、模拟 KV 与随机测试 Secret，不调用远程房间。dev 使用本地 Wrangler 存储。在 localhost 打开终端给出的地址；局域网普通 HTTP 不适合验证 Secure Cookie 和剪贴板。

可选的浏览器回归覆盖鼠标和触屏、嵌套确认、预览回封、同步重连、横竖屏切换、长标签和代码换行。先运行 `npm run check` 生成最新构建，准备 `playwright-core`（验证版本 1.62.1）及对应浏览器。默认使用 Chromium，可将 `CHROME_PATH` 指向本机可执行文件。以下为 POSIX 终端示例。

```sh
node --test tests/browser.cjs
MC_BROWSER=firefox node --test tests/browser.cjs
MC_BROWSER=webkit node --test tests/browser.cjs
```

浏览器测试在本地 HTTPS Miniflare 上使用随机暗号，只在隔离测试上下文中允许本机自签名证书。无需线上账号，不在默认部署流程内。视口和触控模拟覆盖页面布局，真机软键盘、系统剪贴板及安全区仍需设备验收。

### 在另一个 Cloudflare 账号首次正式部署

在已通过验收的提交根目录执行。下面以 Wrangler 交互式登录为例。如果已配置正式账号专用部署凭据，跳过 login。不要把令牌写入仓库。

```sh
npm ci
npm run check
npx wrangler login
npx wrangler whoami
```

核对目标账号，确认 magiccabin-prod 未被其他服务占用。多账号时在当前终端将 CLOUDFLARE_ACCOUNT_ID 设为正式账号 ID。先检查 dry-run 的环境和绑定，再执行后两条写操作。首次部署后直到 Secret 设置成功，API 返回 503。最后一步在交互提示中输入独立强暗号。

```sh
npx wrangler deploy --env production --dry-run
npm run deploy:prod
npx wrangler secret put CHAT_PASSWORD --env production
```

后续更新同一环境无需重复设置密码；改密使旧 Cookie 不能再读取或写入内容。测试站设置暗号用对应测试账号的 Worker 设置 → Variables and Secrets，类型 Secret，名称 CHAT_PASSWORD。也可使用 `npx wrangler secret put CHAT_PASSWORD --env=""`。不要把密码放进 vars 或命令行参数。

**GitHub 集成可选**　在正式账号创建或连接 Workers Builds，选择此仓库已验收的发布分支，根目录为仓库根。生产分支指定为发布分支，关闭其他分支自动部署。构建命令 `npm run check`，部署命令 `npm run deploy:prod`。目标 Worker 名必须匹配 production 的 name。将 CHAT_PASSWORD 配到运行时 Secret，不要作为构建变量。初次先手工验收，通过后再开启自动发布。默认命令不指向生产。

### 从旧版 KV 迁移（可选，仅同账号）

新安装直接跳过。默认不读取任何旧库。旧版为 CHAT_KV 的 msgs 数组，不兼容早期试验包的 DO 表。

1. 在旧服务停写后做私有备份，等 KV 缓存收敛，独立核对记录数量、ID、时间和顺序。先在隔离环境用脱敏数据演练。新房间必须从未写入；哪怕清空过也不允许重新导入。旧库为空则跳过迁移。
2. 仅在私有部署配置副本为相应环境临时添加 KV 绑定 LEGACY 指向旧命名空间，例如正式环境的 `[[env.production.kv_namespaces]]` 下设置 `binding = "LEGACY"` 与旧库 id。给目标 Worker 设置独立随机 Secret `MIGRATION_SECRET`。用临时配置部署，避免自动构建覆盖绑定。绑定存在、尚未导入时禁止正常写入。
3. 登录目标房间，在设置中选择「导入旧 KV 记录」，输入一次性迁移密钥。服务端只读 msgs，在事务中按原顺序写入，逐字段比对 ID、昵称、正文、标签和时间。重复 ID、空记录、超限或校验失败均回滚，不截断。核对备份、导入条数和样本后移除 LEGACY 和 MIGRATION_SECRET，恢复常规配置。若旧版密码曾写入公开仓库，必须轮换。
4. 保留旧服务只读及其私有备份直至验收。导入校验只能证明读到的快照一致，无法识别尚未传播的旧写入。跨账号不能直接绑定旧 KV，本项目没有自动跨账号搬运数据的功能。新环境接收写入后禁止直接切回旧 KV，先停写并核对新增数据。

## 架构与同步协议

```mermaid
flowchart LR
    A[浏览器] -->|同源 HTTP| B[Worker]
    B -->|会话和消息请求| C[Cabin DO]
    C -->|同步事务| D[(内置 SQLite)]
    C -->|可休眠 WebSocket 版本通知| A
    C -. 一次性只读 .-> E[可选 LEGACY KV]
```

- index.js 提供静态内容、安全响应头、方法和同源检查。build.js 将 public 中的页面、星轨 M 图标、微尘封印背景、样式和脚本编译进同一个 Worker 模块，不需要额外静态站点或 ASSETS 绑定。src/assets.generated.js 和 dist 都是构建产物。
- src/cabin.js 处理鉴权、短期会话和可休眠连接。使用随机 256 位 Cookie，Secure、HttpOnly、SameSite=Strict，服务端存放与环境和当前暗号关联的摘要。每个来源地址摘要在 5 分钟窗口内连续失败 8 次后限流。会话过期后无法再读写；推送只包含版本号，旧连接可能在下次通知或重连前保持打开。客户端发送 ping，DO 自动响应，无常驻服务端心跳定时器。
- src/store.js 管理消息、房间版本、迁移标记和重试凭据。消息按插入序号排序，默认保留最近 100 条，可通过对应环境 MAX_MESSAGES 设置 1–500。降低上限会在后续发送时删除更早记录，变更前先备份。清空只移除消息，不回退版本和去重记录。去重凭据不含正文，有效 24 小时，后续发送时清理。登录时清理到期会话与限流计数。
- public/code.js 在浏览器端识别代码并做基础着色。识别采用启发式规则，短片段可能误判。只创建文本节点和样式标记，不运行代码、不渲染用户 HTML、不加载远端高亮服务。单条最多着色 1600 个片段、标记 1000 处搜索命中，剩余文本完整保留。
- public/app.js 按消息 ID 更新节点。初次连接、重连、恢复前台、手动刷新和收到新版通知都会校验版本。版本未变时仅返回版本号，有变化时取有限快照。断线按指数退避重连，连续失败 3 次后前台约每 20 秒兜底。后台不启动定时拉取。写入成功表示服务端已接收，不代表另一设备已读。

|API|方法|契约|
|---|---|---|
|/api/login、/api/logout|POST|password、personal；退出传空对象|
|/api/session|GET|会话剩余毫秒、环境、设备模式|
|/api/messages?since=版本|GET|rev 及可选 messages，最新在前|
|/api/stream|WebSocket|连接时和变更时发送 rev，支持 ping/pong|
|/api/send|POST|clientMessageId、nick、text、tag。相同编号仅用于相同操作重试|
|/api/update-tag|POST|id、previous、tag。旧标签冲突返回 409|
|/api/delete、/api/clear|POST|分别传 id、确认时的 rev。清空冲突返回 409|
|/api/migrate|POST|需有效登录、临时绑定和独立 secret|

POST 使用同源 JSON，登录态由 Cookie 提供。失败会返回 error。旧版 Authorization 直传暗号的调用需同步升级。

## 验收与回退

1. 手机和电脑分别登录测试站，双向发送带缩进、空行和特殊字符的样本。锁定时直接复制并粘贴比对，测试拒绝剪贴板权限、中文输入法、切后台封印和长消息折叠。
2. 断网再恢复，验证改标签、单删、重试和多端同步。只在没有其他用户数据的测试房间验证清空冲突。退出或改密后旧会话应无法读取正文。
3. 上线前核对 Worker 名、账号、域名、绑定和迁移标签 mc-v1。保留上一个已验证提交。普通代码回退用相同 Worker、相同类名与绑定重新部署兼容提交；涉及 DO 迁移或数据结构变更需另行核对数据恢复点。不要删除 DO 类、重置迁移或用旧 KV 直接覆盖新库。

许可证见 [LICENSE](LICENSE)。
