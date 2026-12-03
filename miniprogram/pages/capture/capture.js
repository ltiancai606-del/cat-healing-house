const { request, uploadFile } = require('../../utils/request');
Page({
  data: { taskId: '', sessionId: '', seconds: 0, recording: false, videoPath: '' },
  async onLoad(opts) {
    this.setData({ taskId: opts.taskId });
    const sess = await request(`/visits/${opts.taskId}/capture-session`, 'POST');
    this.setData({ sessionId: sess.sessionId });
    this.ctx = wx.createCameraContext();
  },
  onUnload() { if (this.timer) clearInterval(this.timer); },
  startRecord() {
    this.setData({ recording: true, seconds: 0, videoPath: '' });
    this.ctx.startRecord({
      timeout: 10,
      timeoutCallback: (res) => {
        clearInterval(this.timer);
        this.setData({ recording: false, seconds: 10, videoPath: res.tempVideoPath });
      }
    });
    this.timer = setInterval(() => {
      if (this.data.seconds < 10) this.setData({ seconds: this.data.seconds + 1 });
    }, 1000);
  },
  async submitVideo() {
    wx.showLoading({ title: '上传视频中…' });
    try {
      const up = await uploadFile(this.data.videoPath);
      await request(`/visits/${this.data.taskId}/submit`, 'POST', {
        sessionId: this.data.sessionId,
        videoUrl: up.url
      });
      wx.hideLoading();
      wx.showToast({ title: '已提交待审核', icon: 'success' });
      setTimeout(() => wx.navigateBack(), 1000);
    } catch (e) {
      wx.hideLoading();
      wx.showToast({ title: '上传失败，请重试', icon: 'none' });
    }
  }
});
