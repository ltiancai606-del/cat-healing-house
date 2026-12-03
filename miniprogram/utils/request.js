const app = getApp();

function request(path, method = 'GET', data = {}) {
  return new Promise((resolve, reject) => {
    const authHeader = app.globalData.token ? { Authorization: `Bearer ${app.globalData.token}` } : {};

    if (app.globalData.useCloud && wx.cloud) {
      wx.cloud.callContainer({
        config: { env: app.globalData.cloudEnv },
        path: `/api${path}`,
        method,
        data,
        header: {
          'X-WX-SERVICE': app.globalData.cloudService,
          'content-type': 'application/json',
          ...authHeader
        },
        success: (res) => {
          if (res.statusCode >= 200 && res.statusCode < 300) resolve(res.data);
          else {
            wx.showToast({ title: (res.data && res.data.error) || '请求失败', icon: 'none' });
            reject(res.data);
          }
        },
        fail: (err) => {
          wx.showToast({ title: '云服务唤醒或网络异常，请重试', icon: 'none' });
          reject(err);
        }
      });
      return;
    }

    wx.request({
      url: `${app.globalData.apiBase}${path}`,
      method,
      data,
      header: {
        'Content-Type': 'application/json',
        ...authHeader
      },
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) resolve(res.data);
        else {
          wx.showToast({ title: (res.data && res.data.error) || '请求失败', icon: 'none' });
          reject(res.data);
        }
      },
      fail: (err) => {
        wx.showToast({ title: '网络异常', icon: 'none' });
        reject(err);
      }
    });
  });
}

function uploadFile(filePath, category = 'public/updates') {
  return new Promise((resolve, reject) => {
    if (app.globalData.useCloud && wx.cloud) {
      const extMatch = filePath.match(/(\.[a-zA-Z0-9]+)$/);
      const ext = extMatch ? extMatch[1] : '.bin';
      const cloudPath = `${category}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
      wx.cloud.uploadFile({
        cloudPath,
        filePath,
        config: { env: app.globalData.cloudEnv },
        success: (res) => {
          resolve({
            name: cloudPath.split('/').pop(),
            url: res.fileID,
            mimetype: /\.(mp4|mov|webm)$/i.test(ext) ? 'video/mp4' : 'image/jpeg'
          });
        },
        fail: reject
      });
      return;
    }

    wx.uploadFile({
      url: `${app.globalData.apiBase}/upload`,
      filePath,
      name: 'file',
      header: {
        Authorization: app.globalData.token ? `Bearer ${app.globalData.token}` : ''
      },
      success: (res) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(JSON.parse(res.data));
        } else reject(res.data);
      },
      fail: reject
    });
  });
}

module.exports = { request, uploadFile };
