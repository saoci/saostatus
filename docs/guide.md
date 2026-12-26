# SaoStatus 使用指南

[返回项目首页](../README.md) · [在线演示](https://z.qwq.gs/) · [主题设置](../komari-theme.json)

## 安装

1. 打开仓库的 **Releases → 最新版本 → Assets**，下载 `SaoStatus-v版本号.zip`。若还没有正式版本，可以[手动构建](#github-releases-自动发布)或在本地运行 `npm run package`。保留整个 ZIP，根目录应直接包含 `komari-theme.json`、`preview.png` 和 `dist/`。
2. 在 Komari 管理后台的主题管理中上传 ZIP，选择并启用 SaoStatus。确认可以正常进入原有的 `/admin` 页面。
3. 在 **SaoStatus 设置** 中调整标题、展示节点、探测任务、刷新间隔和显示项目。用未登录的浏览器窗口检查公开内容，再展开一行，点「详情 ↗」进入详情页并刷新。
4. 要切回旧主题，在后台重新选择原来的主题即可。本项目没有修改服务端、管理后台和终端页面。

仅针对站点根路径部署。反向代理应将首页、详情路径、`/assets/` 和 `/api/` 交给同一个 Komari 站点。安装包是前端主题，不含监控服务端与 Agent。

## 设置背景图片

打开 **Komari 后台 → SaoStatus 设置 → 页面背景**。在「背景图片地址」粘贴可公开访问的 HTTPS 图片直链，或填写已由本站提供的路径，例如 `/images/wallpaper.webp`。保存后刷新首页即可看到效果。此设置通过地址引用图片，电脑上的文件需先放在访客能访问的地方。

| 设置 | 默认值 | 效果 |
| --- | --- | --- |
| 背景图片地址 | 留空 | 首页和详情页共用。图片居中铺满屏幕，超出部分裁切。留空或加载失败时使用原有点阵背景。 |
| 背景图片不透明度 | 100% | 可设 0 到 100。数值越小图片越淡，设为 0 可保留地址并暂停加载。 |
| 终端底色不透明度 | 93% | 可设 75 到 100。只影响窗口底色，文字和图表保持清晰。设为 100 时仅在窗口外显示背景。 |

背景地址属于公开设置。推荐使用本站托管的图片，避免使用包含密钥或临时访问令牌的链接。使用外站图片时，访客浏览器会直接向图片站点发送请求。

## 使用监控面板

[浅色首页](../preview.png) · [深色首页](images/terminal-dark.png) · [手机首页](images/terminal-mobile.png) · [资源详情](images/terminal-detail.png) · [手机详情](images/terminal-detail-mobile.png) · [网络延迟](images/terminal-ping-dark.png) · [手机网络详情](images/terminal-ping-mobile.png)

- 首页沿用站点名称。桌面每个节点一行，窄屏分两行。右上角可选浅色、深色或跟随系统，以及简体中文、繁体中文或英语。本机偏好优先于托管配置的默认值。
- 在搜索框输入名称、系统、标签、分组或地区，也可按 `/` 聚焦。分组、地区、状态和排序可叠加，顶部概览始终统计所选展示范围内的全部节点。节点和任务选择器留空表示全部。
- 点击一行展开或收起，同一时间只展开一个节点。桌面在探测线路右侧显示到期日、金额、计费周期和流量。手机在探测线路下方显示到期和金额。桌面点「详情 ↗」或手机点行尾箭头打开资源详情，点击探测色带直达 `/instance/:uuid#ping`。

### 资源与延迟

- 详情页的 `neofetch` 展示系统、容量、运行时长和账单。手机点「更多」展开内核、架构、Swap、负载和上报时间。`resources --watch` 默认展开近 24 小时 CPU 曲线，点任一指标行切换，再点一次收起。行获得焦点后，按上下方向键可切换指标。每条小趋势按自身区间均值的最高点缩放，双行的上、下两组分别对应左侧名称。峰值按接口返回的采样点计算。
- 在 `ping --watch` 中，点线路名可切换显示，拖动时间滑块缩放，勾选 P95 调整纵轴。图表获得焦点后，左右方向键查看采样点。时间范围有 1 小时、6 小时、24 小时和 7 天，实际可查时长由后端保留策略决定。
- 首页色带覆盖最近一小时。绿色为低于 100 ms，橙色代表至少 100 ms 或存在部分丢包，红色代表至少 250 ms 或全部丢包，灰色代表缺少样本。详情的上报条统计 60 个时间段内是否存在 CPU 样本，不能用于推算在线率。
- 上下行速率按字节每秒显示。10 分钟趋势按 10 秒分段，先平均每个节点的采样，再累加各节点。流量配额根据后台选择的双向、仅上行、仅下行、取大或取小计算，周期以 Agent 或服务端提供的数据为准。

### 账单与外观

- 默认显示到期提醒，保留服务端的日期。没有到期时间或到期日距今约 100 年以上时按长期处理。从 1.1.0 开始，首次安装默认向访客显示价格和计费周期。更新前若已关闭费用显示，需在「SaoStatus 设置」里开启「显示金额和计费周期」。金额保留原币种，零或缺失显示「—」，负数显示「免费」。点击顶部 `status` 可查看扩展统计。按计费天数估算月均费用，剩余价值按价格乘剩余天数再除以周期天数估算。汇总默认保留原币种，手动填写美元、欧元兑人民币汇率后才折算。无实际到期日的节点不计剩余价值。
- 地球和字符背景默认关闭。地球按地区中心点标记，支持拖动和方向键旋转，在不支持 WebGL 时仅展示地区计数。位置数据随主题分发，不按 IP 查询。

### 快捷键与命令

- 键盘可用 `↑`、`↓` 移动焦点，`→` 展开，`←` 或 `Esc` 收起，空格切换展开状态，回车打开详情。`s` 打开筛选和排序，`g` 选择分组，手机端点筛选图标即可使用相同功能。
- 命令栏输入 `help` 查看命令，`ls` 列出编号，`info 1` 打开第一个节点，`ping 1` 查看探测结果。该输入框只处理预设的页面操作，没有远程执行能力。

## 公开数据与隐私

主题使用同源 `GET /api/public` 及 `POST /api/rpc2`。调用的方法限于 `common:getNodes`、`common:getNodesLatestStatus`、`public:getPublicPingTasks`、`public:queryMetrics` 和 `public:getPingMetricStats`。实时状态默认每 3 秒刷新，带宽历史每 30 秒刷新，节点和图表历史每分钟刷新。切到后台时暂停轮询，失败时逐步延长重试间隔。正式构建不包含演示数据。

主题设置和面向访客的响应内容都可能被浏览器读取。隐藏价格、过滤节点或关闭管理链接只改变页面展示。需要保密的内容应在服务端限制可见范围。请勿把管理密钥写入主题、设置、前端环境变量或网址。

## GitHub Releases 自动发布

项目只使用一个 [Release 工作流](../.github/workflows/release.yml)。普通分支推送不会触发构建。

- **正式发布**　推送 `v主版号.次版号.修订号` 标签后，工作流会核对版本，运行测试、类型检查、构建和 ZIP 校验。通过后会创建 GitHub Release，自动生成更新说明，附上主题 ZIP 和同名的 `.zip.sha256` 校验文件。
- **手动验证**　工作流进入默认分支后，在 **Actions → Release → Run workflow** 选择分支。成功后从本次运行的 **Artifacts** 下载 ZIP 和校验文件。分支构建不会发布正式版。

首次发布前，将源码、`package-lock.json` 和整个 `.github/` 目录一起提交并推送到 GitHub。工作流使用 GitHub 自带的 `GITHUB_TOKEN`，需要仓库允许 Actions 写入 Release，无需个人访问令牌或 Komari 密钥。确认当前提交是要发布的版本，远程仓库名为 `origin`。以当前版本 `1.3.1` 为例，在项目根目录执行以下命令。

```sh
git tag v1.3.1
git push origin v1.3.1
```

下载两个附件后，可以在同一目录执行 `shasum -a 256 -c SaoStatus-v1.3.1.zip.sha256` 验证安装包。

后续发布时，把 `komari-theme.json` 的 `version` 改成新版本，例如 `1.3.2`，运行 `npm version 1.3.2 --no-git-tag-version` 同步 `package.json` 和 `package-lock.json`。提交并推送这些改动后，再推送对应的新标签 `v1.3.2`。版本不一致会阻止发布，已有的正式版不会被覆盖。

## 开发与打包

使用 Node.js 24 和 npm。默认演示模式只使用本地样例。通过 Vite 访问，不能直接双击项目根目录的 `index.html`。

```sh
npm ci
npm run demo
```

如需使用真实公开数据，将下面的示例域名换成目标站点源地址。预览代理只转发上述查询，丢弃浏览器的 Cookie 和认证头。该变量只影响本机预览，不写入构建产物。若上游当前使用其他主题，预览使用 SaoStatus 默认设置，避免误用同名参数。

```sh
KOMARI_ORIGIN=https://monitor.example.org npm run dev
npm run package
KOMARI_ORIGIN=https://monitor.example.org npm run preview
```

`npm run package` 依次运行单元测试、类型检查、生产构建和压缩包校验，生成 `release/SaoStatus-v1.3.1.zip`。`npm test`、`npm run check` 和 `npm run build` 可单独运行。

## 参考与许可

- [Komari 主题规范](https://www.komari.wiki/dev/theme)、[托管配置](https://www.komari.wiki/dev/managed-config)、[公开 API](https://www.komari.wiki/dev/api)。
- 页面由 Preact 和原生 CSS 实现。使用 ECharts、zrender、COBE 和 Phenomenon。字体为 JetBrains Mono，详见[字体许可](../fonts/OFL.txt)。
- 地区坐标摘自 [world-countries](https://github.com/mledoze/countries)，按 ODbL 1.0 分发。安装包的 `licenses/` 内包含提取后的坐标数据和第三方许可。
