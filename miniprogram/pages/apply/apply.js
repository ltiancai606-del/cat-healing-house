const { request } = require('../../utils/request');

const ADOPTION_SECTIONS = [
  {
    heading: '一、基本领养条件',
    items: [
      '1. 申请人须年满 18 周岁，具备独立稳定的经济来源与固定住所，能为宠物提供长期、科学的饮食与医疗照护。',
      '2. 需征得全部同住人（家人或室友）同意；租住房屋须确认房东及物业允许饲养宠物。',
      '3. 领养猫咪须在接猫前完成居家封窗；领养狗狗须承诺外出全程规范牵引、及时清理排泄物并办理合规犬证。'
    ]
  },
  {
    heading: '二、审核、签约与交接流程',
    items: [
      '1. 小程序提交领养意向后，工作人员将在 1–3 个工作日内通过电话或微信与您线下沟通，必要时安排到馆面谈。',
      '2. 审核通过后，双方在线下签署正式《领养协议》并完成交接。本馆坚持无偿领养，不收取买卖费用。'
    ]
  },
  {
    heading: '三、第一年按月视频回访',
    items: [
      '1. 自实际领养日起一年内（共 12 期），领养人须每月在小程序内现场拍摄并上传 10 秒人宠同框视频，供救助馆了解宠物的生活环境与健康状况。',
      '2. 回访视频仅支持现场录制，不接受相册上传；日常发布的“近况手记”不能替代月度视频回访。'
    ]
  },
  {
    heading: '四、不离不弃与退养约定',
    items: [
      '1. 领养即是一份郑重的生命承诺，严禁私自转送、遗弃、倒卖或虐待宠物。',
      '2. 如遇重大变故确无法继续饲养，请第一时间联系救助馆协商办理退养手续，切勿自行弃养。'
    ]
  }
];

const PRIVACY_SECTIONS = [
  {
    heading: '一、我们收集的信息',
    items: [
      '1. 为完成领养资格评估、线下联系及领养后回访，我们将收集您在领养意向表中主动填写的：真实姓名、领养人昵称、性别、联系电话、微信号（选填）、居住城市及区县、工作与居住情况、养宠经历、日常照护安排，以及领养后提交的月度回访视频与近况图文。'
    ]
  },
  {
    heading: '二、信息使用目的',
    items: [
      '1. 上述资料仅用于领养审核评估、工作人员线下联络沟通、领养协议建档归档及一年期宠物健康回访核实，绝不用于任何商业营销或与领养无关的用途。'
    ]
  },
  {
    heading: '三、公开展示与保密边界',
    items: [
      '1. 公开信息：仅在确认领养后，在对应宠物档案中公开展示您的「领养人昵称」与「领养日期」；您发布的普通近况仅在您主动选择“申请公开”并经审核后对外展示，且可随时申请撤回。',
      '2. 严格保密：您的真实姓名、联系电话、微信号、申请表详细内容、领养协议原件及月度回访视频均严格保密，仅您本人与猫的治愈馆授权工作人员可查看，不向无关第三方公开、出售或共享。'
    ]
  },
  {
    heading: '四、您的权利',
    items: [
      '1. 您可在小程序“我的”页面查看本人的申请、领养及协议归档情况；如需更正个人信息、撤回未完成申请或咨询隐私问题，可随时联系救助馆工作人员协助处理。'
    ]
  }
];

Page({
  data: {
    petId: '', petName: '', checks: [],
    selectedSex: '',
    hasOwnHouse: '否',
    housingOptions: ['自有住房', '租住（请在照护安排中说明是否允许养宠）', '与家人同住'],
    housingType: '自有住房',
    consentOptions: ['同意', '尚未沟通', '独居，不适用'],
    roommateConsent: '同意',
    noticeVisible: false,
    noticeTitle: '',
    noticeSections: [],
    successVisible: false
  },
  onLoad(opts) { this.setData({ petId: opts.petId, petName: opts.petName }); },
  onSexChange(e) { this.setData({ selectedSex: e.detail.value }); },
  onHouseChange(e) { this.setData({ hasOwnHouse: ['是', '否'][e.detail.value] }); },
  onHousingChange(e) { this.setData({ housingType: this.data.housingOptions[e.detail.value] }); },
  onConsentChange(e) { this.setData({ roommateConsent: this.data.consentOptions[e.detail.value] }); },
  onCheckChange(e) { this.setData({ checks: e.detail.value }); },
  showNotice(e) {
    const isAdoption = e.currentTarget.dataset.type === 'adoption';
    this.setData({
      noticeVisible: true,
      noticeTitle: isAdoption ? '猫的治愈馆 · 领养须知' : '隐私与信息使用说明',
      noticeSections: isAdoption ? ADOPTION_SECTIONS : PRIVACY_SECTIONS
    });
  },
  closeNotice() {
    this.setData({ noticeVisible: false });
  },
  goMineAfterSubmit() {
    this.setData({ successVisible: false });
    wx.switchTab({ url: '/pages/mine/mine' });
  },
  async onSubmit(e) {
    const v = e.detail.value;
    if (!v.realName || !v.adopterNickname || !v.sex || !v.phone || !v.cityDistrict || !v.workInfo || !v.dailyCarePlan || !v.reason) {
      return wx.showToast({ title: '请完整填写必填项并选择性别', icon: 'none' });
    }
    if (!this.data.checks.includes('visit') || !this.data.checks.includes('notice')) {
      return wx.showToast({ title: '请先勾选回访承诺与领养须知', icon: 'none' });
    }
    await request('/applications', 'POST', {
      ...v,
      petId: this.data.petId,
      hasOwnHouse: this.data.hasOwnHouse,
      housingType: this.data.housingType,
      roommateConsent: this.data.roommateConsent,
      acceptVideoVisit: true
    });
    this.setData({ successVisible: true });
  }
});
