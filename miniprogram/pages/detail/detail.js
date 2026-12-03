const { request } = require('../../utils/request');

function decorateTimeline(list, fileBase) {
  return (list || []).map(item => {
    const files = item.files || [];
    const images = [];
    const videos = [];
    files.forEach(f => {
      const fullUrl = (f.url || '').startsWith('http') ? f.url : fileBase + (f.url || '');
      if ((f.mimetype || '').startsWith('video') || /\.(mp4|mov|webm)$/i.test(f.url || '')) {
        videos.push({ ...f, fullUrl });
      } else if (f.url) {
        images.push({ ...f, fullUrl });
      }
    });
    return { ...item, images, imageUrls: images.map(i => i.fullUrl), videos };
  });
}

Page({
  data: { pet: null, bannerText: '', fileBase: getApp().globalData.fileBase },
  async onLoad(opts) {
    const fileBase = getApp().globalData.fileBase;
    const [cfg, pet] = await Promise.all([request('/config'), request(`/pets/${opts.id}`)]);
    pet.timeline = decorateTimeline(pet.timeline, fileBase);
    this.setData({ bannerText: cfg.bannerText, pet });
  },
  previewPhoto(e) {
    const { urls, current } = e.currentTarget.dataset;
    wx.previewImage({ urls, current });
  },
  goApply() {
    wx.navigateTo({ url: `/pages/apply/apply?petId=${this.data.pet.id}&petName=${this.data.pet.name}` });
  },
  goAllUpdates() {
    const app = getApp();
    app.globalData.updatesPetId = this.data.pet.id;
    app.globalData.updatesPetName = this.data.pet.name;
    wx.switchTab({ url: '/pages/updates/updates' });
  }
});
