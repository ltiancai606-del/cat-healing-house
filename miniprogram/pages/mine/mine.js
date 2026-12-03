const { request } = require('../../utils/request');

Page({
  data: {
    me: null,
    showDevSwitch: !getApp().globalData.useCloud,
    appsModalVisible: false,
    myAppsList: [],
    emptyAdoptionVisible: false,
    agreementsModalVisible: false,
    myAgreementsList: []
  },
  async onShow() { this.loadMe(); },
  async loadMe() {
    const me = await request('/auth/me');
    this.setData({ me });
  },
  copyUid() { wx.setClipboardData({ data: this.data.me.id }); },
  closeModals() {
    this.setData({
      appsModalVisible: false,
      emptyAdoptionVisible: false,
      agreementsModalVisible: false
    });
  },
  async viewMyApps() {
    const list = await request('/my/applications');
    this.setData({ myAppsList: list, appsModalVisible: true });
  },
  viewMyAdoptions() {
    if (!this.data.me.adoptions.length) {
      return this.setData({ emptyAdoptionVisible: true });
    }
    wx.navigateTo({ url: `/pages/detail/detail?id=${this.data.me.adoptions[0].petId}` });
  },
  async viewMyAgreements() {
    const fileBase = getApp().globalData.fileBase;
    const raw = await request('/my/agreements');
    const list = raw.map(item => ({
      ...item,
      agreements: (item.agreements || []).map(f => ({
        ...f,
        fullUrl: (f.url || '').startsWith('http') ? f.url : (f.url ? fileBase + f.url : '')
      }))
    }));
    this.setData({ myAgreementsList: list, agreementsModalVisible: true });
  },
  previewAgreement(e) {
    const { url, name } = e.currentTarget.dataset;
    if (!url) {
      return wx.showToast({ title: '该协议暂无可预览文件', icon: 'none' });
    }
    if (/\.pdf($|\?)/i.test(url) || /\.pdf$/i.test(name || '')) {
      wx.downloadFile({
        url,
        success: (res) => {
          wx.openDocument({ filePath: res.tempFilePath, showMenu: true });
        },
        fail: () => wx.showToast({ title: '协议文件打开失败', icon: 'none' })
      });
      return;
    }
    wx.previewImage({ urls: [url], current: url });
  },
  goHome() { wx.switchTab({ url: '/pages/home/home' }); },
  goHomeFromModal() {
    this.closeModals();
    wx.switchTab({ url: '/pages/home/home' });
  },
  goUpdates() { wx.switchTab({ url: '/pages/updates/updates' }); },
  goVisit() { wx.navigateTo({ url: '/pages/visit/visit' }); },
  goStaff() { wx.navigateTo({ url: '/pages/staff/staff' }); },
  async switchDevUser(e) {
    await getApp().devLogin(e.currentTarget.dataset.uid);
    await this.loadMe();
    wx.showToast({ title: '身份已切换', icon: 'none' });
  }
});
