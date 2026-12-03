const cfg = require('./config');

App({
  globalData: {
    useCloud: cfg.useCloud,
    cloudEnv: cfg.cloudEnv,
    cloudService: cfg.cloudService,
    apiBase: cfg.localApiBase,
    fileBase: cfg.useCloud ? '' : cfg.localFileBase,
    token: '',
    user: null,
    updatesPetId: '',
    updatesPetName: ''
  },
  onLaunch() {
    if (cfg.useCloud && wx.cloud) {
      wx.cloud.init({ env: cfg.cloudEnv, traceUser: true });
      this.cloudLogin();
    } else {
      this.devLogin('U100028');
    }
  },
  cloudLogin() {
    return new Promise((resolve, reject) => {
      wx.cloud.callContainer({
        config: { env: cfg.cloudEnv },
        path: '/api/auth/wx-login',
        method: 'POST',
        header: {
          'X-WX-SERVICE': cfg.cloudService,
          'content-type': 'application/json'
        },
        data: {},
        success: (res) => {
          if (res.statusCode === 200) {
            this.globalData.token = res.data.token;
            this.globalData.user = res.data.user;
            resolve(res.data);
          } else reject(res.data);
        },
        fail: reject
      });
    });
  },
  devLogin(userId) {
    return new Promise((resolve, reject) => {
      wx.request({
        url: `${this.globalData.apiBase}/auth/wx-login`,
        method: 'POST',
        data: { userId },
        success: (res) => {
          if (res.statusCode === 200) {
            this.globalData.token = res.data.token;
            this.globalData.user = res.data.user;
            resolve(res.data);
          } else reject(res.data);
        },
        fail: reject
      });
    });
  }
});
