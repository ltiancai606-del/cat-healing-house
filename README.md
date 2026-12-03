# 猫的治愈馆（Cat Healing House）—— 猫狗领养系统全栈工程（V3.0 微信云托管版）

严格对齐铅笔手绘交互原型与《猫的治愈馆需求规格说明书 V3.0》构建，同时支持 **本地 PowerShell 零配置运行** 与 **微信云托管（WeChat CloudRun + MySQL + 对象存储）一键上线**。

## 目录结构
- **`server/`**：Node.js + Express 统一后端（自动识别 `MYSQL_ADDRESS` 切换 MySQL / 本地 JSON；生产模式自动托管 `admin-web/dist`）
- **`admin-web/`**：Vue 3 + Vite 网页管理后台（低彩度铅笔手绘纸张风格、右上角退出登录、12 期视频回访日历、图文视频时间轴预览）
- **`miniprogram/`**：微信小程序原生工程（铅笔手绘双态 Tab 图标、楷体手账设计、最近更新 4 只宠物快捷筛选、12 期平安日历全周期查原视频与重拍、`miniprogram/config.js` 一键切换云托管）
- **`Dockerfile`**：多阶段容器构建文件（直接对接微信云托管代码仓库部署）
- **`docs/猫的治愈馆_需求规格说明书_V3.0.md`**：最新完整需求规格说明书
- **`DEPLOY_CLOUDRUN.md`**：微信云托管保姆级上线部署步骤

## 本地快速启动（PowerShell）
1. **后端（端口 3000）**：`cd server && npm install && npm start`（默认管理员 `lin` / `admin1234`）
2. **接口联调**：`cd server && npm run test:e2e`
3. **网页后台（端口 5173）**：`cd admin-web && npm install && npm run dev`
4. **微信小程序**：微信开发者工具导入 `miniprogram/`，勾选「不校验合法域名」。

## 线上部署（微信云托管）
详见根目录 **`DEPLOY_CLOUDRUN.md`**。
