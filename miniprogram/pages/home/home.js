const { request } = require('../../utils/request');
Page({
  data: { bannerText: '', pets: [], kind: '全部', status: '全部', search: '', fileBase: getApp().globalData.fileBase },
  onShow() { this.loadData(); },
  async loadData() {
    const cfg = await request('/config');
    const q = `?kind=${encodeURIComponent(this.data.kind)}&status=${encodeURIComponent(this.data.status)}&search=${encodeURIComponent(this.data.search)}`;
    const pets = await request(`/pets${q}`);
    this.setData({ bannerText: cfg.bannerText, pets });
  },
  onSearch(e) { this.setData({ search: e.detail.value }, () => this.loadData()); },
  setKind(e) { this.setData({ kind: e.currentTarget.dataset.val }, () => this.loadData()); },
  setStatus(e) {
    const arr = ['全部', '待领养', '已领养'];
    this.setData({ status: arr[e.detail.value] }, () => this.loadData());
  },
  goDetail(e) { wx.navigateTo({ url: `/pages/detail/detail?id=${e.currentTarget.dataset.id}` }); }
});
