# 猫的治愈馆 · 微信云托管（WeChat CloudRun）上线部署指南

本项目已内置多阶段 `Dockerfile`、MySQL 自动初始化适配层、云存储受控换链接口与小程序 `wx.cloud.callContainer` 切换开关，按以下 5 步即可完成线上部署。

---

## 第一步：在微信公众平台开通云托管与基础资源

1. 登录 [微信公众平台](https://mp.weixin.qq.com/)（使用正式小程序账号）→ 左侧菜单 **开发管理 → 微信云托管** → 创建新环境（如 `prod-xxxxxxxx`，新环境含 3 个月免费额度）。
2. 在云托管控制台左侧分别开通：
   * **数据库（MySQL 8.0）**：规格选最小（0.25 核 0.5G），务必开启 **「无访问自动暂停」**（大幅省钱）。
   * **对象存储（COS）**：记录存储桶，默认同环境小程序可直接调用 `wx.cloud.uploadFile`。

---

## 第二步：从 Git 仓库一键部署后端与网页管理后台

1. 确保本地最新代码（含根目录 `Dockerfile`）已推送到你的 GitHub / Gitee 仓库。
2. 在微信云托管控制台 → **服务管理 → 新建服务**（服务名称建议填 `cat-healing-house`）。
3. 部署方式选择 **「代码仓库部署」**，绑定你的 Git 仓库与 `main` 分支，Dockerfile 路径保持默认 `./Dockerfile`，目标端口填 **`80`**。
4. 在 **「服务设置 → 环境变量」** 中配置以下 4 项（切勿写进代码）：
   * `JWT_SECRET`：自定义 32 位以上随机字符串
   * `INIT_ADMIN_ACCOUNT`：首个管理员登录账号（如 `lin`）
   * `INIT_ADMIN_PASSWORD`：首个管理员强密码（至少 8 位）
   * `WX_CLOUD_ENV`：你的云托管环境 ID（如 `prod-xxxxxxxx`）
   > 注：`MYSQL_ADDRESS`、`MYSQL_USERNAME`、`MYSQL_PASSWORD` 通常在绑定数据库时由云托管自动注入；若未自动注入，在「数据库 → 连接信息」中复制内网地址手动填入即可。
5. 在 **「扩缩容配置」** 中将 **最小副本数设为 `0`**（无请求自动休眠，冷启动约 2~4 秒，月均费用可控制在 15~40 元）。
6. 点击「发布」，等待构建完成。访问云托管分配的公网 HTTPS 域名即可直接打开 **网页管理后台**，访问 `https://你的域名/api/health` 看到 `"mode": "cloudrun-mysql"` 即说明 MySQL 连接成功。

---

## 第三步：切换小程序为云托管正式模式

打开 `miniprogram/config.js`，仅需修改 3 行配置：

```js
module.exports = {
  useCloud: true,                     // 改为 true 启用微信云托管
  cloudEnv: 'prod-xxxxxxxx',          // 替换为你的云托管环境 ID
  cloudService: 'cat-healing-house',  // 替换为你的云托管服务名称
  localApiBase: 'http://localhost:3000/api',
  localFileBase: 'http://localhost:3000'
};
```

同时打开 `miniprogram/project.config.json`，将 `"appid"` 替换为你的正式小程序 AppID。

启用 `useCloud: true` 后：
* 小程序自动通过 `wx.cloud.callContainer` 走内网加密通道直连云托管（**无需配置服务器合法域名**）。
* 登录自动读取微信侧可信 `x-wx-openid`，不再使用本地测试账号。
* 小程序「我的」页面底部的开发测试身份切换区自动隐藏。

---

## 第四步：在微信开发者工具真机调试与提审

1. 用微信开发者工具重新编译 `miniprogram/`，点击「真机调试」验证：
   * 首次登录自动在「我的」生成个人唯一 `用户ID`（如 `U100044`）。
   * 管理员在网页后台「系统设置」输入该 `用户ID` 授予管理权限后，手机端刷新「我的」立即出现「宠物档案管理」入口。
   * 测试 `<camera>` 10 秒现场录制上传、近况图片/视频上传与播放。
2. 确认无误后点击开发者工具右上角 **「上传」**，到微信公众平台提交审核发布。

---

## 第五步：费用安全与备份建议

1. 在云托管控制台 **费用中心** 设置每日账单提醒与余额预警。
2. 在 **数据库 → 备份管理** 中开启自动每日备份，并至少做一次恢复验证。
