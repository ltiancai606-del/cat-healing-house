const { request, uploadFile } = require('../../utils/request');
Page({
  data: { photos: [], publishFlag: true },
  setPublishFlag(e) { this.setData({ publishFlag: e.currentTarget.dataset.publish === '1' }); },
  choosePhoto() {
    wx.chooseMedia({
      count: 6, mediaType: ['image'], sourceType: ['album', 'camera'],
      success: async (res) => {
        wx.showLoading({ title: '上传照片中…' });
        const urls = [];
        for (const f of res.tempFiles) {
          const r = await uploadFile(f.tempFilePath);
          urls.push(r.url);
        }
        wx.hideLoading();
        this.setData({ photos: urls });
      }
    });
  },
  async onFormSubmit(e) {
    const v = e.detail.value;
    if (!this.data.photos.length) return wx.showToast({ title: '请先添加至少一张照片', icon: 'none' });
    await request('/admin/pets', 'POST', {
      ...v,
      photos: this.data.photos,
      coverUrl: this.data.photos[0],
      publish: this.data.publishFlag
    });
    wx.showToast({ title: this.data.publishFlag ? '档案已发布' : '草稿已保存', icon: 'success' });
    setTimeout(() => wx.navigateBack(), 1000);
  }
});
