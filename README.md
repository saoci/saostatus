<h1 align="center">SaoStatus</h1>

<p align="center">Komari 终端风格主题，一行看清一台服务器。</p>

<p align="center">
  <a href="https://z.qwq.gs/"><strong>在线演示 ↗</strong></a>
  &nbsp; · &nbsp; <a href="#快速安装">快速安装</a>
  &nbsp; · &nbsp; <a href="docs/guide.md">使用指南</a>
</p>

![Safari 窗口中的 SaoStatus 首页，展示八台服务器的资源占用、上下行速率和延迟](docs/images/safari.png)

<p align="center">
  <sub>
    <a href="preview.png">浅色首页</a>
    &nbsp; · &nbsp; <a href="docs/images/terminal-mobile.png">手机视图</a>
    &nbsp; · &nbsp; <a href="docs/images/terminal-detail.png">资源曲线</a>
    &nbsp; · &nbsp; <a href="docs/images/terminal-ping-dark.png">延迟与丢包</a>
  </sub>
</p>

## 快速安装

适用于部署在站点根路径的 Komari 1.7.0。

1. 在仓库的 **Releases → Assets** 下载 `SaoStatus-v*.zip`，保留原始压缩包。
2. 打开 **Komari 后台 → 主题管理**，上传 ZIP 并启用 **SaoStatus**。
3. 在 **SaoStatus 设置** 中选择公开节点、探测线路和[背景图片](docs/guide.md#设置背景图片)。

## 常用操作

- **查找节点**　按 <kbd>/</kbd> 搜索，用 <kbd>↑</kbd> <kbd>↓</kbd> 选择，按 <kbd>Enter</kbd> 打开详情。
- **查看线路**　点击节点行展开探测记录、流量和账单，点击色带查看延迟与丢包曲线。
- **使用命令栏**　输入 `help` 查看命令，输入 `history 1` 查看第一台服务器的资源曲线。

---

[本地开发](docs/guide.md#开发与打包) · [自动发布](docs/guide.md#github-releases-自动发布) · [数据与隐私](docs/guide.md#公开数据与隐私) · [第三方许可](docs/guide.md#参考与许可)
