/**
 * 小程序运行环境配置
 * - 本地开发联调：保持 useCloud: false，直连 http://localhost:3000
 * - 上线微信云托管：将 useCloud 改为 true，并填入云托管控制台的「环境ID」与「服务名称」
 */
module.exports = {
  useCloud: false,
  cloudEnv: 'prod-xxxxxxxx',          // 替换为你的微信云托管环境 ID
  cloudService: 'cat-healing-house',  // 替换为你的微信云托管服务名称
  localApiBase: 'http://localhost:3000/api',
  localFileBase: 'http://localhost:3000'
};
