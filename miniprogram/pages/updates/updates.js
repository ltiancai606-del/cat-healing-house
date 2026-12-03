const { request, uploadFile } = require('../../utils/request');

function decorateUpdates(list, fileBase) {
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

/**
 * 计算按最近更新近况时间倒序排列的宠物列表（用于“全部伙伴”旁边的最近4个宠物快捷按钮）
 * 优先按公开近况最新时间倒序；不足4只时按宠物档案 updatedAt 倒序补齐。
 */
function getRecentUpdatedPets(pets, updates, limit = 4) {
  const petMap = new Map(pets.map(p => [p.id, p]));
  const result = [];
  const seen = new Set();

  // updates 已按 time 倒序排列，按首次出现顺序提取最近更新的宠物
  for (const u of updates) {
    if (!seen.has(u.petId) && petMap.has(u.petId)) {
      seen.add(u.petId);
      result.push(petMap.get(u.petId));
      if (result.length >= limit) return result;
    }
  }

  // 若有公开近况的宠物不足 4 只，按档案更新时间倒序补齐
  const rest = pets
    .filter(p => !seen.has(p.id))
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  for (const p of rest) {
    result.push(p);
    if (result.length >= limit) break;
  }
  return result;
}

Page({
  data: {
    pets: [], filteredPets: [], petNames: [],
    allUpdates: [], displayUpdates: [],
    petId: 'all', searchKw: '', sectionLabel: '全部伙伴 · 全部近况',
    showForm: false, selectedPetId: '', selectedPetName: '',
    noteText: '', visOptions: ['仅管理人员可见', '申请公开（待审核）'], noteVis: '仅管理人员可见',
    noteFiles: []
  },
  async onShow() {
    const app = getApp();
    if (app.globalData.updatesPetId || app.globalData.updatesPetName) {
      this.setData({
        petId: app.globalData.updatesPetId || 'all',
        searchKw: app.globalData.updatesPetName || ''
      });
      app.globalData.updatesPetId = '';
      app.globalData.updatesPetName = '';
    }
    const [pets, updates] = await Promise.all([request('/pets'), request('/updates?petId=all')]);
    const decorated = decorateUpdates(updates, app.globalData.fileBase);
    this.setData({
      pets,
      petNames: pets.map(p => p.name),
      allUpdates: decorated
    }, () => this.applyFilters());
  },
  applyFilters() {
    const kw = (this.data.searchKw || '').trim();
    const recentFour = getRecentUpdatedPets(this.data.pets, this.data.allUpdates, 4);

    // 无搜索词时，全部伙伴旁仅展示按时间倒序最近更新的 4 个宠物按钮；有搜索词时展示匹配的宠物
    let filteredPets = kw
      ? this.data.pets.filter(p => p.name.includes(kw))
      : recentFour;

    // 若当前已选中某只宠物且不在前4个里，将其前置显示方便查看选中态
    if (this.data.petId !== 'all' && !filteredPets.some(p => p.id === this.data.petId)) {
      const target = this.data.pets.find(p => p.id === this.data.petId);
      if (target) filteredPets = [target, ...filteredPets.slice(0, 3)];
    }

    const matchedIds = new Set(this.data.pets.filter(p => !kw || p.name.includes(kw)).map(p => p.id));
    const displayUpdates = this.data.allUpdates.filter(u => {
      if (this.data.petId !== 'all') return u.petId === this.data.petId;
      if (!kw) return true;
      return matchedIds.has(u.petId) || (u.petName || '').includes(kw);
    });

    let sectionLabel = '全部伙伴 · 全部近况';
    if (this.data.petId !== 'all') {
      const p = this.data.pets.find(x => x.id === this.data.petId);
      sectionLabel = `${p ? p.name : (kw || '')} · 全部近况`;
    } else if (kw) {
      sectionLabel = `搜索「${kw}」的近况`;
    }
    this.setData({ filteredPets, displayUpdates, sectionLabel });
  },
  onSearchInput(e) {
    const val = e.detail.value;
    this.setData({ searchKw: val, petId: 'all' }, () => this.applyFilters());
  },
  clearSearch() {
    this.setData({ searchKw: '', petId: 'all' }, () => this.applyFilters());
  },
  setFilter(e) {
    const id = e.currentTarget.dataset.id;
    if (id === 'all') {
      // 点击“全部伙伴”同时清空搜索词，恢复展示最近更新的 4 个宠物与全部近况
      this.setData({ petId: 'all', searchKw: '' }, () => this.applyFilters());
    } else {
      const p = this.data.pets.find(x => x.id === id);
      this.setData({ petId: id, searchKw: p ? p.name : '' }, () => this.applyFilters());
    }
  },
  previewPhoto(e) {
    const { urls, current } = e.currentTarget.dataset;
    wx.previewImage({ urls, current });
  },
  toggleForm() { this.setData({ showForm: !this.data.showForm }); },
  onPickPet(e) {
    const p = this.data.pets[e.detail.value];
    if (p) this.setData({ selectedPetId: p.id, selectedPetName: p.name });
  },
  onPickVis(e) { this.setData({ noteVis: this.data.visOptions[e.detail.value] }); },
  onNoteInput(e) { this.setData({ noteText: e.detail.value }); },
  chooseNoteMedia() {
    wx.chooseMedia({
      count: 6, mediaType: ['mix'], sourceType: ['album', 'camera'],
      success: async (res) => {
        wx.showLoading({ title: '上传中…' });
        const uploaded = [];
        for (const f of res.tempFiles) {
          const r = await uploadFile(f.tempFilePath);
          uploaded.push(r);
        }
        wx.hideLoading();
        this.setData({ noteFiles: uploaded });
      }
    });
  },
  async submitNote() {
    if (!this.data.selectedPetId) return wx.showToast({ title: '请选择宠物', icon: 'none' });
    await request('/updates', 'POST', {
      petId: this.data.selectedPetId,
      text: this.data.noteText,
      visibility: this.data.noteVis,
      files: this.data.noteFiles
    });
    wx.showToast({ title: '近况已提交', icon: 'success' });
    this.setData({ showForm: false, noteText: '', noteFiles: [] });
    this.onShow();
  }
});
