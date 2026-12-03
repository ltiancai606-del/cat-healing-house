const { request } = require('../../utils/request');

function decorateTask(t, fileBase) {
  const subs = t.submissions || [];
  const latest = subs.length ? subs[subs.length - 1] : null;
  let statusText = t.status;
  let statusCls = 'st-future';
  let badgeCls = 'status-processing';

  if (t.status === '已通过') {
    statusText = '审核通过';
    statusCls = 'st-pass';
    badgeCls = 'status-available';
  } else if (t.status === '已退回') {
    statusText = '审核不通过';
    statusCls = 'st-reject';
    badgeCls = 'status-adopted';
  } else if (t.status === '待审核') {
    statusText = '审核中';
    statusCls = 'st-pending';
    badgeCls = 'status-processing';
  } else if (t.status === '待提交' || t.status === '逾期未提交') {
    statusCls = 'st-todo';
    badgeCls = 'status-adopted';
  }

  let latestSub = null;
  if (latest) {
    const rawUrl = latest.videoUrl || '';
    const fullVideoUrl = rawUrl.startsWith('http') ? rawUrl : (rawUrl ? fileBase + rawUrl : '');
    latestSub = { ...latest, fullVideoUrl };
  }

  return { ...t, statusText, statusCls, badgeCls, latestSub };
}

Page({
  data: { tasks: [], selectedTask: null, petName: '' },
  async onShow() {
    const fileBase = getApp().globalData.fileBase;
    const raw = await request('/my/visits');
    const tasks = raw.map(t => decorateTask(t, fileBase));
    let curId = this.data.selectedTask ? this.data.selectedTask.id : '';
    let selectedTask = tasks.find(t => t.id === curId)
      || tasks.find(t => t.status === '已退回')
      || tasks.find(t => t.status === '待提交')
      || tasks[0]
      || null;
    this.setData({
      tasks,
      selectedTask,
      petName: tasks[0] ? tasks[0].petName : ''
    });
  },
  selectPeriod(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const task = this.data.tasks[idx];
    if (task) this.setData({ selectedTask: task });
  },
  goCapture() {
    const t = this.data.selectedTask;
    if (!t) return;
    if (!['待提交', '已退回', '逾期未提交'].includes(t.status)) {
      return wx.showToast({ title: `当前状态：${t.statusText}`, icon: 'none' });
    }
    wx.navigateTo({ url: `/pages/capture/capture?taskId=${t.id}` });
  }
});
