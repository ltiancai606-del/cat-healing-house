const fs = require('fs');
const path = require('path');
const { hashPassword } = require('./utils/auth');
const { generate12Periods } = require('./utils/period');

const DATA_DIR = path.join(__dirname, '../data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const CURRENT_SEED_VERSION = 6;

const USE_MYSQL = !!process.env.MYSQL_ADDRESS;
let mysqlPool = null;
let state = null;
let saveQueue = Promise.resolve();

function buildDemoVisitTasks() {
  const tasks = generate12Periods('2026-09-15', 'ADP-001', 'pet_4', 'U100001', '小周', '2026-12-01');
  tasks.forEach((t, idx) => {
    t.overdueFlag = false;
    t.submissions = [];
    if (idx === 0) {
      t.status = '已通过';
      t.submissions = [{
        id: 'SUB-DEMO-1',
        submittedAt: '2026-10-10 18:15:00',
        videoUrl: '/uploads/demo-visit-10s.mp4',
        status: '已通过',
        reason: '人宠同框清晰，小满精神和饮食状态都很好，审核通过。',
        historical: false
      }];
    } else if (idx === 1) {
      t.status = '已退回';
      t.submissions = [{
        id: 'SUB-DEMO-2',
        submittedAt: '2026-11-12 19:00:00',
        videoUrl: '/uploads/demo-visit-10s.mp4',
        status: '已退回',
        reason: '视频光线偏暗且未完整拍到领养人与小满同框，请重新现场拍摄10秒视频提交。',
        historical: false
      }];
    } else if (idx === 2) {
      t.status = '待审核';
      t.submissions = [{
        id: 'SUB-DEMO-3',
        submittedAt: '2026-12-01 14:20:00',
        videoUrl: '/uploads/demo-visit-10s.mp4',
        status: '待审核',
        reason: '',
        historical: false
      }];
    } else {
      t.status = '未开始';
    }
  });
  return tasks;
}

function buildDemoUpdates() {
  return [
    {
      id: 'UPD-1', petId: 'pet_4', time: '2026-11-30 17:40', kind: '近况', by: '小周',
      text: '小满已经习惯新家的生活，吃饭和精神状态都很好。今天又在窗边晒了一下午太阳。',
      visibility: '已公开',
      files: [
        { name: '午后窗台晒太阳.png', url: '/uploads/demo-cat-sun.png', mimetype: 'image/png' },
        { name: '干饭后打盹.png', url: '/uploads/demo-cat-nap.png', mimetype: 'image/png' }
      ]
    },
    {
      id: 'UPD-2', petId: 'pet_4', time: '2026-11-08 10:15', kind: '近况', by: '小周',
      text: '第一次主动趴在我身边睡觉，开始愿意用逗猫棒一起玩了。',
      visibility: '已公开',
      files: [
        { name: '逗猫棒日常视频.mp4', url: '/uploads/demo-visit-10s.mp4', mimetype: 'video/mp4' }
      ]
    },
    {
      id: 'UPD-3', petId: 'pet_4', time: '2026-10-18 20:10', kind: '近况', by: '小周',
      text: '到家的第三天，已经正常吃饭、喝水和使用猫砂盆，继续给它安静的适应空间。',
      visibility: '已公开',
      files: []
    },
    {
      id: 'UPD-4', petId: 'pet_4', time: '2026-09-15 10:00', kind: '领养记录', by: '小林',
      text: '小满由小周正式领养，完成线下交接。领养日期：2026年09月15日，开启第一年按月视频回访。',
      visibility: '已公开',
      files: []
    },
    {
      id: 'UPD-5', petId: 'pet_1', time: '2026-11-28 16:20', kind: '馆内手记', by: '小林',
      text: '今天第一次主动蹭了蹭工作人员的手，还呼噜了好一会儿，胆子比刚来时大了不少。',
      visibility: '已公开',
      files: [
        { name: '芝麻晒太阳.png', url: '/uploads/demo-cat-sun.png', mimetype: 'image/png' },
        { name: '芝麻午休.png', url: '/uploads/demo-cat-nap.png', mimetype: 'image/png' }
      ]
    },
    {
      id: 'UPD-6', petId: 'pet_1', time: '2026-11-18 11:05', kind: '馆内手记', by: '小林',
      text: '完成疫苗加强针和常规体检，医生说体重很标准，胃口也非常好。',
      visibility: '已公开',
      files: [
        { name: '芝麻互动小视频.mp4', url: '/uploads/demo-visit-10s.mp4', mimetype: 'video/mp4' }
      ]
    },
    {
      id: 'UPD-7', petId: 'pet_1', time: '2026-11-02 09:40', kind: '入馆建档', by: '小林',
      text: '芝麻来到猫的治愈馆，刚开始有点慢热，喜欢躲在猫爬架最高层观察大家。',
      visibility: '已公开',
      files: []
    },
    {
      id: 'UPD-8', petId: 'pet_2', time: '2026-11-29 14:15', kind: '馆内手记', by: '小林',
      text: '是个超级粘人的小糯米团，只要坐下来就会立刻跳到腿上踩奶。',
      visibility: '已公开',
      files: [
        { name: '年糕踩奶.png', url: '/uploads/demo-cat-nap.png', mimetype: 'image/png' }
      ]
    },
    {
      id: 'UPD-9', petId: 'pet_3', time: '2026-11-26 17:30', kind: '馆内手记', by: '小林',
      text: '今天下午出门散步特别开心，遇到其他狗狗也很友好，不爆冲不乱叫。',
      visibility: '已公开',
      files: [
        { name: '阿福草坪散步.png', url: '/uploads/demo-dog-walk.png', mimetype: 'image/png' },
        { name: '阿福散步视频.mp4', url: '/uploads/demo-visit-10s.mp4', mimetype: 'video/mp4' }
      ]
    },
    {
      id: 'UPD-10', petId: 'pet_5', time: '2026-11-25 18:05', kind: '近况', by: '小陈',
      text: '可可到新家后适应得特别快，每天晚饭后都要叼着牵引绳提醒我去楼下散步。',
      visibility: '已公开',
      files: [
        { name: '可可散步留影.png', url: '/uploads/demo-dog-walk.png', mimetype: 'image/png' }
      ]
    },
    {
      id: 'UPD-11', petId: 'pet_5', time: '2026-11-20 11:00', kind: '领养记录', by: '小林',
      text: '可可由小陈正式领养，完成线下交接。领养日期：2026年11月20日（领养协议待补传）。',
      visibility: '已公开',
      files: []
    }
  ];
}

function createXiaoManAgreement() {
  return {
    id: 'AGR-001',
    name: '小满_领养协议_20260915.png',
    url: '/uploads/demo-agreement-xiaoman.png',
    mimetype: 'image/png',
    uploadedBy: '小林',
    uploadedAt: '2026-09-15 10:05:00',
    version: 1
  };
}

function createKekeSeedObjects() {
  const petKeke = {
    id: 'pet_5', petCode: 'PET-005', name: '可可', kind: 'dog', breed: '柯基犬', sex: '女孩', age: '1岁半',
    desc: '爱笑的元气小狗，见人就摇尾巴', health: '目前状态良好', care: '疫苗已完成，已驱虫，已绝育',
    story: '馆内救助档案', requirements: '外出规范牵引，稳定照护，接受第一年按月视频回访。',
    adoptionStatus: '已领养', visibility: '已发布', coverUrl: '/uploads/demo-pet-keke-1.jpg', photos: ['/uploads/demo-pet-keke-1.jpg'],
    agreements: [],
    version: 1, createdBy: 'U100028', updatedAt: '2026-11-20 11:00:00'
  };
  const adpKeke = {
    id: 'ADP-002', petId: 'pet_5', userId: 'U100002', adopterNickname: '小陈',
    adoptionDate: '2026-11-20', status: '有效',
    agreements: [],
    createdAt: '2026-11-20 11:00:00'
  };
  const appKeke = {
    id: 'APP-003', petId: 'pet_5', userId: 'U100002', realName: '陈先生', adopterNickname: '小陈',
    sex: '男', phone: '13800000002', wechat: 'chen_wx', cityDistrict: '杭州 · 拱墅区',
    workInfo: '产品经理 / 拱墅区', hasOwnHouse: '是', housingType: '自有住房', landlordAllowsPet: '不适用',
    roommateConsent: '同意', petExperience: '三年养狗经验', currentPets: '无',
    dailyCarePlan: '早晚各遛狗一次，家人共同照护', reason: '想给可可一个温暖稳定的家', acceptVideoVisit: true,
    extraNote: '协议纸质件已签，待扫描补传', status: '已完成', auditReason: '已完成交接，协议待补传',
    agreements: [],
    notes: [{ id: 'N-2', text: '线下交接顺利，协议纸质版已签，待管理员拍照上传。', time: '2026-11-20 11:05:00', by: '管理人员 · 小林' }],
    createdAt: '2026-11-16 15:30:00'
  };
  return { petKeke, adpKeke, appKeke };
}

function createSeedData() {
  const initAccount = process.env.INIT_ADMIN_ACCOUNT || 'lin';
  const initPassword = process.env.INIT_ADMIN_PASSWORD || 'admin1234';
  const defaultPw = hashPassword(initPassword);

  const users = [
    {
      id: 'U100001', appid: '', openid: 'wx_openid_001', nickname: '小周',
      phone: '13800000001', sex: '女', isManager: false, loginAccount: '', passwordHash: '', sessionVersion: 1
    },
    {
      id: 'U100002', appid: '', openid: 'wx_openid_002', nickname: '小陈',
      phone: '13800000002', sex: '男', isManager: false, loginAccount: '', passwordHash: '', sessionVersion: 1
    },
    {
      id: 'U100028', appid: '', openid: 'wx_openid_028', nickname: '小林',
      phone: '13800000028', sex: '女', isManager: true, loginAccount: initAccount, passwordHash: defaultPw, sessionVersion: 1
    },
    {
      id: 'U100039', appid: '', openid: 'wx_openid_039', nickname: '小王',
      phone: '13800000039', sex: '男', isManager: false, loginAccount: '', passwordHash: '', sessionVersion: 1
    }
  ];

  const xmAgr = createXiaoManAgreement();
  const { petKeke, adpKeke, appKeke } = createKekeSeedObjects();

  const pets = [
    {
      id: 'pet_1', petCode: 'PET-001', name: '芝麻', kind: 'cat', breed: '中华田园狸花猫', sex: '女孩', age: '1岁',
      desc: '慢热，但会偷偷靠近你', health: '目前状态良好', care: '疫苗已完成，已驱虫，已绝育',
      story: '馆内救助档案', requirements: '希望你有稳定的照护安排，得到家人的支持，愿意用耐心陪它适应新生活。',
      adoptionStatus: '待领养', visibility: '已发布', coverUrl: '/uploads/demo-pet-zhima-1.jpg', photos: ['/uploads/demo-pet-zhima-1.jpg', '/uploads/demo-pet-zhima-2.jpg'], agreements: [], version: 1,
      createdBy: 'U100028', updatedAt: '2026-12-01 09:30:00'
    },
    {
      id: 'pet_2', petCode: 'PET-002', name: '年糕', kind: 'cat', breed: '橘白田园猫', sex: '男孩', age: '8个月',
      desc: '一颗爱撒娇的小糯米团', health: '目前状态良好', care: '疫苗已完成，已驱虫，已绝育',
      story: '馆内救助档案', requirements: '居家封窗，稳定照护，接受第一年按月视频回访。',
      adoptionStatus: '待领养', visibility: '已发布', coverUrl: '/uploads/demo-pet-niangao-1.jpg', photos: ['/uploads/demo-pet-niangao-1.jpg'], agreements: [], version: 1,
      createdBy: 'U100028', updatedAt: '2026-11-29 14:15:00'
    },
    {
      id: 'pet_3', petCode: 'PET-003', name: '阿福', kind: 'dog', breed: '中华田园犬', sex: '男孩', age: '2岁',
      desc: '散步，是每天最开心的事', health: '目前状态良好', care: '疫苗已完成，已驱虫，已绝育',
      story: '馆内救助档案', requirements: '外出规范牵引，有稳定遛狗时间，家人同意。',
      adoptionStatus: '待领养', visibility: '已发布', coverUrl: '/uploads/demo-pet-afu-1.jpg', photos: ['/uploads/demo-pet-afu-1.jpg'], agreements: [], version: 1,
      createdBy: 'U100028', updatedAt: '2026-11-26 17:30:00'
    },
    {
      id: 'pet_4', petCode: 'PET-004', name: '小满', kind: 'cat', breed: '三花田园猫', sex: '女孩', age: '1岁半',
      desc: '已经拥有自己的小窗台', health: '目前状态良好', care: '疫苗已完成，已驱虫，已绝育',
      story: '馆内救助档案', requirements: '稳定照护，家人同意，接受回访。',
      adoptionStatus: '已领养', visibility: '已发布', coverUrl: '/uploads/demo-pet-xiaoman-1.jpg', photos: ['/uploads/demo-pet-xiaoman-1.jpg', '/uploads/demo-pet-xiaoman-2.jpg'], agreements: [{ ...xmAgr }], version: 2,
      createdBy: 'U100028', updatedAt: '2026-09-15 10:00:00'
    },
    petKeke
  ];

  const adoptions = [
    {
      id: 'ADP-001', petId: 'pet_4', userId: 'U100001', adopterNickname: '小周',
      adoptionDate: '2026-09-15', status: '有效',
      agreements: [{ ...xmAgr }],
      createdAt: '2026-09-15 10:00:00'
    },
    adpKeke
  ];

  const applications = [
    {
      id: 'APP-001', petId: 'pet_4', userId: 'U100001', realName: '周女士', adopterNickname: '小周',
      sex: '女', phone: '13800000001', wechat: 'zhou_wx', cityDistrict: '杭州 · 西湖区',
      workInfo: '设计师 / 西湖区', hasOwnHouse: '否', housingType: '租住', landlordAllowsPet: '允许',
      roommateConsent: '同意', petExperience: '两年养猫经验', currentPets: '无',
      dailyCarePlan: '早晚陪伴，出差由家人照顾', reason: '愿意提供稳定的家', acceptVideoVisit: true,
      extraNote: '周末可到馆面谈', status: '已完成', auditReason: '沟通顺利，已完成交接',
      agreements: [{ ...xmAgr }],
      notes: [{ id: 'N-1', text: '到馆面谈，互动很好，已线下签约交接。', time: '2026-09-15 09:50:00', by: '管理人员 · 小林' }],
      createdAt: '2026-09-12 10:00:00'
    },
    {
      id: 'APP-002', petId: 'pet_1', userId: 'U100039', realName: '王先生', adopterNickname: '小王',
      sex: '男', phone: '13800000039', wechat: 'wang_wx', cityDistrict: '杭州 · 滨江区',
      workInfo: '软件工程师 / 滨江区', hasOwnHouse: '是', housingType: '自有住房', landlordAllowsPet: '不适用',
      roommateConsent: '独居，不适用', petExperience: '无', currentPets: '无',
      dailyCarePlan: '居家办公为主，已提前做好封窗', reason: '很喜欢芝麻安静的性格', acceptVideoVisit: true,
      extraNote: '随时可电话联系', status: '待审核', auditReason: '', agreements: [], notes: [],
      createdAt: '2026-12-01 11:20:00'
    },
    appKeke
  ];

  const visitTasks = buildDemoVisitTasks();
  const updates = buildDemoUpdates();
  const diary = [
    { id: 'D-1', time: '2026-12-01 14:20:00', title: '小满第3期回访视频已提交', detail: '领养人小周上传了10秒现场视频，待审核', kind: '回访' },
    { id: 'D-2', time: '2026-12-01 09:30:00', title: '芝麻的宠物档案已更新', detail: '小林补充了健康情况和生活照片', kind: '档案' },
    { id: 'D-3', time: '2026-11-30 17:40:00', title: '小满的近况已公开', detail: '小周分享了小满在新家的生活照片', kind: '近况' },
    { id: 'D-4', time: '2026-11-20 11:00:00', title: '可可完成领养交接', detail: '领养人小陈，领养协议待补传', kind: '领养' },
    { id: 'D-5', time: '2026-09-15 10:00:00', title: '小满完成领养交接', detail: '领养人小周，已上传领养协议并建立12期回访计划', kind: '领养' }
  ];
  const config = { bannerText: '所有领养宠物送 xx 免费体检一次' };

  return {
    seedVersion: CURRENT_SEED_VERSION,
    users, pets, adoptions, applications, visitTasks, updates, diary, config, logs: [], captureSessions: {}
  };
}

function upgradeDataIfNeeded(data) {
  let dirty = false;
  if (!data.users.some(u => u.id === 'U100002')) {
    data.users.push({
      id: 'U100002', appid: '', openid: 'wx_openid_002', nickname: '小陈',
      phone: '13800000002', sex: '男', isManager: false,
      loginAccount: '', passwordHash: '', sessionVersion: 1
    });
    dirty = true;
  }

  // 确保每只宠物都有 agreements 字段，且与有效领养关系同步
  (data.pets || []).forEach(p => {
    if (!Array.isArray(p.agreements)) {
      const adp = (data.adoptions || []).find(a => a.petId === p.id && a.status === '有效');
      p.agreements = adp && Array.isArray(adp.agreements) ? [...adp.agreements] : [];
      dirty = true;
    }
  });


  // 确保每只宠物都有 breed 与 photos 字段，并自动为演示宠物补齐品种与图片
  const demoBreedPhotoMap = {
    pet_1: { breed: '中华田园狸花猫', coverUrl: '/uploads/demo-pet-zhima-1.jpg', photos: ['/uploads/demo-pet-zhima-1.jpg', '/uploads/demo-pet-zhima-2.jpg'] },
    pet_2: { breed: '橘白田园猫', coverUrl: '/uploads/demo-pet-niangao-1.jpg', photos: ['/uploads/demo-pet-niangao-1.jpg'] },
    pet_3: { breed: '中华田园犬', coverUrl: '/uploads/demo-pet-afu-1.jpg', photos: ['/uploads/demo-pet-afu-1.jpg'] },
    pet_4: { breed: '三花田园猫', coverUrl: '/uploads/demo-pet-xiaoman-1.jpg', photos: ['/uploads/demo-pet-xiaoman-1.jpg', '/uploads/demo-pet-xiaoman-2.jpg'] },
    pet_5: { breed: '柯基犬', coverUrl: '/uploads/demo-pet-keke-1.jpg', photos: ['/uploads/demo-pet-keke-1.jpg'] }
  };
  (data.pets || []).forEach(p => {
    const preset = demoBreedPhotoMap[p.id];
    if (p.breed === undefined) {
      p.breed = preset ? preset.breed : '';
      dirty = true;
    } else if (!p.breed && preset && (data.seedVersion || 0) < CURRENT_SEED_VERSION) {
      p.breed = preset.breed;
      dirty = true;
    }
    if (!Array.isArray(p.photos)) {
      p.photos = p.coverUrl ? [p.coverUrl] : [];
      dirty = true;
    }
    if (preset && (!p.coverUrl || !p.photos.length)) {
      p.coverUrl = preset.coverUrl;
      p.photos = [...preset.photos];
      dirty = true;
    }
  });

  if ((data.seedVersion || 0) < CURRENT_SEED_VERSION) {
    const nonDemoTasks = (data.visitTasks || []).filter(t => t.adoptionId !== 'ADP-001');
    data.visitTasks = [...buildDemoVisitTasks(), ...nonDemoTasks];

    // 小满：已领养 + 真实可预览协议图
    const xmAgr = createXiaoManAgreement();
    const adp1 = (data.adoptions || []).find(a => a.id === 'ADP-001');
    if (adp1) {
      adp1.adoptionDate = '2026-09-15';
      adp1.agreements = [{ ...xmAgr }];
    }
    const pet4 = (data.pets || []).find(p => p.id === 'pet_4');
    if (pet4) {
      pet4.adoptionStatus = '已领养';
      pet4.agreements = [{ ...xmAgr }];
    }
    const app1 = (data.applications || []).find(a => a.id === 'APP-001');
    if (app1) app1.agreements = [{ ...xmAgr }];

    // 新增可可：已领养狗狗 + 未上传领养协议
    const { petKeke, adpKeke, appKeke } = createKekeSeedObjects();
    if (!(data.pets || []).some(p => p.id === 'pet_5')) {
      data.pets.push(petKeke);
    }
    if (!(data.adoptions || []).some(a => a.id === 'ADP-002')) {
      data.adoptions.push(adpKeke);
    }
    if (!(data.applications || []).some(a => a.id === 'APP-003')) {
      data.applications.push(appKeke);
    }

    const demoUpdates = buildDemoUpdates();
    const demoIds = new Set(demoUpdates.map(u => u.id));
    const userUpdates = (data.updates || []).filter(u => !demoIds.has(u.id));
    data.updates = [...userUpdates, ...demoUpdates];
    data.seedVersion = CURRENT_SEED_VERSION;
    dirty = true;
  }
  return dirty;
}

async function initDB() {
  if (USE_MYSQL) {
    const mysql = require('mysql2/promise');
    const [host, portStr] = process.env.MYSQL_ADDRESS.split(':');
    const database = process.env.MYSQL_DATABASE || 'cat_healing_house';
    const user = process.env.MYSQL_USERNAME || 'root';
    const password = process.env.MYSQL_PASSWORD || '';

    const bootConn = await mysql.createConnection({ host, port: Number(portStr || 3306), user, password });
    await bootConn.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await bootConn.end();

    mysqlPool = mysql.createPool({
      host, port: Number(portStr || 3306), user, password, database,
      waitForConnections: true, connectionLimit: 5, queueLimit: 0
    });

    await mysqlPool.query(`
      CREATE TABLE IF NOT EXISTS \`cloud_state_store\` (
        \`state_key\` VARCHAR(64) NOT NULL,
        \`payload_json\` LONGTEXT NOT NULL,
        \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`state_key\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    const [rows] = await mysqlPool.query('SELECT payload_json FROM cloud_state_store WHERE state_key = ?', ['main']);
    if (!rows.length) {
      state = createSeedData();
      await mysqlPool.query(
        'INSERT INTO cloud_state_store (state_key, payload_json) VALUES (?, ?)',
        ['main', JSON.stringify(state)]
      );
      console.log('[DB] 微信云托管 MySQL 初始化种子数据完成');
    } else {
      state = JSON.parse(rows[0].payload_json);
      if (upgradeDataIfNeeded(state)) {
        await mysqlPool.query(
          'UPDATE cloud_state_store SET payload_json = ? WHERE state_key = ?',
          [JSON.stringify(state), 'main']
        );
      }
      console.log('[DB] 已连接微信云托管 MySQL 数据库');
    }
    return state;
  }

  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    state = createSeedData();
    fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf8');
  } else {
    state = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if (upgradeDataIfNeeded(state)) {
      fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf8');
    }
  }
  console.log('[DB] 本地开发模式：使用 server/data/db.json');
  return state;
}

function saveDB() {
  if (USE_MYSQL && mysqlPool) {
    const payload = JSON.stringify(state);
    saveQueue = saveQueue
      .then(() => mysqlPool.query(
        'INSERT INTO cloud_state_store (state_key, payload_json) VALUES (?, ?) ON DUPLICATE KEY UPDATE payload_json = VALUES(payload_json)',
        ['main', payload]
      ))
      .catch(err => console.error('[DB] MySQL 写入失败:', err.message));
    return saveQueue;
  }
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf8');
  return Promise.resolve();
}

function getDB() {
  return state;
}

module.exports = { initDB, getDB, saveDB, USE_MYSQL };
