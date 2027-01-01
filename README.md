# <img src="public/logo.svg" width="28" alt=""> MagicCabin

在手机和电脑之间传文字、链接和代码。两端打开同一个网址，输入共享暗号，一端发送，另一端就能复制。无需安装客户端。

- **直接复制**　消息默认封印，复制时无需展开，保留原文的缩进和换行。
- **查找片段**　按标签筛选，或搜索正文和昵称。代码支持语法高亮。
- **未读提醒**　手机和电脑各自记录未读。个人设备刷新后保留进度，临时模式刷新即重置。

> **隐私提示**　知道暗号的人都能查看、删除和清空消息。封印只遮挡屏幕上的正文，消息没有端到端加密。

## 本地运行

推荐 Node.js 24。在项目根目录的 `.dev.vars` 中设置 `CHAT_PASSWORD`，仅使用本地测试暗号。

```sh
npm ci
npm run dev
```

用两个浏览器打开终端显示的本地地址，登录后试发一段代码。运行 `npm run check` 可在本地构建并测试。

## 部署到 Cloudflare

使用 Cloudflare Workers 和 SQLite Durable Objects。首次部署自动创建存储。两种发布方式任选其一，无需再连接 Workers Builds。

| 环境 | Worker | 本地发布命令 |
| --- | --- | --- |
| `test` | `magiccabin-test` | `npm run deploy:test` |
| `production` | `magiccabin-prod` | `npm run deploy:prod` |

**首次部署后**，在对应 Worker 的 Settings → Variables and Secrets 中添加 Secret `CHAT_PASSWORD`。两个站点使用不同暗号。设置前 API 返回 503。

<details>
<summary>GitHub Actions · 手动发布</summary>

1. 在仓库 Settings → Environments 创建 `test` 和 `production`，都只允许 `main` 部署。正式环境建议启用人工审批。
2. 在每个环境的 **Environment secrets** 中分别添加 `CLOUDFLARE_ACCOUNT_ID` 和 `CLOUDFLARE_API_TOKEN`。用 [Edit Cloudflare Workers](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) 创建令牌，每枚只授权对应账号。不要设置同名仓库级密钥。
3. 打开 Actions → [Deploy MagicCabin](https://github.com/fnyn1224/MagicCabin/actions/workflows/deploy.yml) → Run workflow。选 `main` 和目标环境，默认 `test`。选 `production` 还需勾选正式发布确认。

[工作流](.github/workflows/deploy.yml)先测试再发布同一提交。推送、合并不会触发它。小屋暗号只放在 Cloudflare。

</details>

<details>
<summary>本地 Wrangler · 手动发布</summary>

在项目根目录运行 `npm ci` 和 `npm run check:prod` 完成测试和构建预演。用 Bash 登录并选择账号。

```bash
npx wrangler login
read -r -p 'Cloudflare Account ID: ' CLOUDFLARE_ACCOUNT_ID
export CLOUDFLARE_ACCOUNT_ID
npx wrangler whoami --account "${CLOUDFLARE_ACCOUNT_ID:?未指定账号}"
```

核对账号和 Worker 名，再执行表中对应命令。**发布命令只选环境，不切换账号。**

</details>

发布后检查 `/api/session` 的 `stage` 是否与目标环境一致。需要回退时，在 Worker 的 Deployments 中选择兼容版本。回退代码不会恢复已删除的消息。

## 工作原理

[Worker](index.js) 提供网页和 API。每个站点只有一个房间，由 [Cabin](src/cabin.js) 管理会话，消息存入 [SQLite](src/store.js)。WebSocket 只推送版本号，[浏览器](public/app.js) 发现版本变化后再拉取消息。

单条正文上限 **32 KiB**，默认保留最近 **100 条**。可在 [wrangler.toml](wrangler.toml) 中调整对应环境的 `MAX_MESSAGES`（1–500）。超出上限时会删除最早的消息。

[MIT 许可证](LICENSE)
