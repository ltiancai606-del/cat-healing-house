const express = require('express');
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const ExcelJS = require('exceljs');
const JSZip = require('jszip');
const { initDB, getDB, saveDB, USE_MYSQL } = require('./db');
const { isCloudFileId, resolveCloudTempUrls } = require('./utils/storage');
const {
  hashPassword, verifyPassword, signToken, verifyToken,
  nowBeijing, todayBeijing, csvSafe
} = require('./utils/auth');
const { generate12Periods } = require('./utils/period');

const app = express();
const PORT = process.env.PORT || (process.env.MYSQL_ADDRESS ? 80 : 3000);

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

const storage = multer.diskStorage({
  destination: path.join(__dirname, '../uploads'),
  filename: (_, file, cb) => {
    const ext = path.extname(file.originalname || '') || '.bin';
    cb(null, `${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 30 * 1024 * 1024 } });

function authOptional(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const payload = verifyToken(token);
  if (payload) {
    const db = getDB();
    const user = db.users.find(u => u.id === payload.uid && u.sessionVersion === payload.sv);
    if (user) req.user = user;
  }
  next();
}

function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: '请先登录' });
  next();
}

function requireManager(req, res, next) {
  if (!req.user || !req.user.isManager) {
    return res.status(403).json({ error: '无管理权限或权限已失效' });
  }
  next();
}

function addDiary(db, title, detail, kind) {
  db.diary.unshift({
    id: 'D-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    time: nowBeijing(),
    title,
    detail,
    kind
  });
}


// 统一协议同步辅助函数：保证同一只宠物的档案、有效领养关系、关联申请中的领养协议完全一致
function getPetAgreements(db, petId) {
  const pet = db.pets.find(p => p.id === petId);
  if (!pet) return [];
  if (!Array.isArray(pet.agreements)) {
    const adp = db.adoptions.find(a => a.petId === petId && a.status === '有效');
    pet.agreements = adp && Array.isArray(adp.agreements) ? [...adp.agreements] : [];
  }
  return pet.agreements;
}

function syncPetAgreements(db, petId, agreementsList) {
  const pet = db.pets.find(p => p.id === petId);
  const cloned = agreementsList.map(x => ({ ...x }));
  if (pet) pet.agreements = cloned.map(x => ({ ...x }));
  db.adoptions.forEach(a => {
    if (a.petId === petId && a.status === '有效') {
      a.agreements = cloned.map(x => ({ ...x }));
    }
  });
  db.applications.forEach(a => {
    if (a.petId === petId && ['待审核', '沟通中', '已通过', '已完成'].includes(a.status)) {
      a.agreements = cloned.map(x => ({ ...x }));
    }
  });
  return cloned;
}

function addLog(db, actor, action, target, detail = '') {
  db.logs.unshift({
    id: 'LOG-' + Date.now(),
    time: nowBeijing(),
    actor: actor ? `${actor.id}/${actor.nickname}` : 'system',
    action,
    target,
    detail
  });
}

app.use(authOptional);

// 健康检查
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, mode: USE_MYSQL ? 'cloudrun-mysql' : 'local-json', time: nowBeijing() });
});

// ================== 1. 认证与身份 ==================
app.post('/api/auth/wx-login', (req, res) => {
  const db = getDB();
  const wxOpenid = req.headers['x-wx-openid'] || '';
  const wxAppid = req.headers['x-wx-appid'] || '';
  const isProd = process.env.NODE_ENV === 'production';
  const { userId, openid, nickname } = req.body || {};

  let user = null;
  if (wxOpenid) {
    // 微信云托管正式通道：按 AppID + OpenID 组合唯一匹配
    user = db.users.find(u => u.openid === wxOpenid && (!u.appid || !wxAppid || u.appid === wxAppid));
  } else if (!isProd) {
    // 仅非生产环境允许开发测试身份切换
    user = userId ? db.users.find(u => u.id === userId) : db.users.find(u => u.openid === openid);
  } else {
    return res.status(401).json({ error: '缺少微信身份凭证（请通过微信小程序云托管通道访问）' });
  }

  if (!user) {
    const nextNum = 100040 + db.users.length;
    user = {
      id: `U${nextNum}`,
      appid: wxAppid,
      openid: wxOpenid || openid || `wx_openid_${nextNum}`,
      nickname: nickname || '新朋友',
      phone: '',
      sex: '女',
      isManager: false,
      loginAccount: '',
      passwordHash: '',
      sessionVersion: 1
    };
    db.users.push(user);
    saveDB();
  }
  const token = signToken({ uid: user.id, sv: user.sessionVersion });
  res.json({
    token,
    user: { id: user.id, nickname: user.nickname, isManager: user.isManager }
  });
});

// 私有云存储文件受控换链（领养协议、月度回访视频等非公开媒体，须经鉴权后返回短时临时链接）
app.post('/api/media/temp-urls', requireUser, async (req, res) => {
  const fileIds = Array.isArray(req.body.fileIds) ? req.body.fileIds : [];
  const db = getDB();
  const allowed = [];
  for (const fid of fileIds) {
    if (!isCloudFileId(fid)) continue;
    if (req.user.isManager) {
      allowed.push(fid);
      continue;
    }
    // 普通用户仅可换取本人回访视频、本人领养协议或公开宠物/公开近况媒体
    const isOwnVisit = db.visitTasks.some(t => t.userId === req.user.id && (t.submissions || []).some(s => s.videoUrl === fid));
    const isOwnAgreement = db.adoptions.some(a => a.userId === req.user.id && (a.agreements || []).some(g => g.url === fid));
    const isPublicPet = db.pets.some(p => p.visibility === '已发布' && (p.coverUrl === fid || (p.photos || []).includes(fid)));
    const isPublicUpdate = db.updates.some(u => u.visibility === '已公开' && (u.files || []).some(f => f.url === fid));
    if (isOwnVisit || isOwnAgreement || isPublicPet || isPublicUpdate) {
      allowed.push(fid);
    }
  }
  const urls = await resolveCloudTempUrls(allowed, 1800);
  res.json({ urls });
});

app.post('/api/auth/admin-login', (req, res) => {
  const db = getDB();
  const { loginAccount, password } = req.body || {};
  const user = db.users.find(u => u.isManager && u.loginAccount === loginAccount);
  if (!user || !verifyPassword(password || '', user.passwordHash)) {
    return res.status(401).json({ error: '账号或密码错误' });
  }
  const token = signToken({ uid: user.id, sv: user.sessionVersion });
  res.json({
    token,
    user: { id: user.id, nickname: user.nickname, loginAccount: user.loginAccount, isManager: true }
  });
});

app.get('/api/auth/me', requireUser, (req, res) => {
  const db = getDB();
  const u = req.user;
  const myAdoptions = db.adoptions
    .filter(a => a.userId === u.id && a.status === '有效')
    .map(a => ({
      ...a,
      petName: (db.pets.find(p => p.id === a.petId) || {}).name || ''
    }));
  const myApps = db.applications.filter(a => a.userId === u.id);
  const myTasks = db.visitTasks.filter(t => t.userId === u.id);
  const activeTask = myTasks.find(t => ['待提交', '已退回', '逾期未提交', '待审核'].includes(t.status)) || null;
  res.json({
    id: u.id,
    nickname: u.nickname,
    isManager: u.isManager,
    adoptions: myAdoptions,
    applicationCount: myApps.length,
    activeTask
  });
});

// 公共配置（小程序置顶横幅纯主文案）
app.get('/api/config', (_req, res) => {
  const db = getDB();
  res.json({ bannerText: db.config.bannerText });
});

// 通用文件上传（宠物照片、协议、近况媒体、回访视频）
app.post('/api/upload', requireUser, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: '未收到文件' });
  res.json({
    name: req.file.originalname,
    url: `/uploads/${req.file.filename}`,
    mimetype: req.file.mimetype
  });
});

// ================== 2. 宠物档案（用户端 & 管理端） ==================
app.get('/api/pets', (req, res) => {
  const db = getDB();
  const { kind, status, search } = req.query;
  let list = db.pets.filter(p => p.visibility === '已发布');
  if (kind && kind !== '全部') list = list.filter(p => p.kind === (kind === '猫咪' || kind === 'cat' ? 'cat' : 'dog'));
  if (status && status !== '全部') list = list.filter(p => p.adoptionStatus === status);
  if (search) list = list.filter(p => p.name.includes(search));
  // 严格排除 petCode 内部编号
  res.json(list.map(({ petCode, agreements, ...pub }) => pub));
});

app.get('/api/pets/:id', (req, res) => {
  const db = getDB();
  const pet = db.pets.find(p => p.id === req.params.id && p.visibility === '已发布');
  if (!pet) return res.status(404).json({ error: '宠物档案不存在或已下架' });
  const { petCode, agreements, ...pub } = pet;
  const adoption = db.adoptions.find(a => a.petId === pet.id && a.status === '有效');
  const timeline = db.updates
    .filter(u => u.petId === pet.id && u.visibility === '已公开')
    .sort((a, b) => b.time.localeCompare(a.time));
  res.json({
    ...pub,
    adoption: adoption ? { adopterNickname: adoption.adopterNickname, adoptionDate: adoption.adoptionDate } : null,
    timeline
  });
});

app.get('/api/admin/pets', requireManager, (req, res) => {
  const db = getDB();
  const { name, kind, status, hasAgreement } = req.query;
  let list = db.pets.map(p => {
    const hasPendingApp = db.applications.some(a => a.petId === p.id && ['待审核', '沟通中', '已通过'].includes(a.status));
    const hasAdoption = db.adoptions.some(a => a.petId === p.id && a.status === '有效');
    const agreements = getPetAgreements(db, p.id);
    return { ...p, breed: p.breed || '', hasPendingApp, hasAdoption, agreements };
  });
  if (name && name.trim()) {
    const kw = name.trim();
    list = list.filter(p => (p.name || '').includes(kw) || (p.petCode || '').includes(kw));
  }
  if (kind) {
    const k = (kind === '猫' || kind === 'cat') ? 'cat' : (kind === '狗' || kind === 'dog') ? 'dog' : '';
    if (k) list = list.filter(p => p.kind === k);
  }
  if (status) {
    list = list.filter(p => p.adoptionStatus === status && (status !== '待领养' || p.visibility === '已发布'));
  }
  if (hasAgreement === 'yes') {
    list = list.filter(p => p.agreements.length > 0);
  } else if (hasAgreement === 'no') {
    list = list.filter(p => p.agreements.length === 0);
  }
  res.json(list);
});

app.get('/api/admin/pets/:id', requireManager, (req, res) => {
  const db = getDB();
  const pet = db.pets.find(p => p.id === req.params.id);
  if (!pet) return res.status(404).json({ error: '宠物不存在' });
  const adoption = db.adoptions.find(a => a.petId === pet.id && a.status === '有效');
  const timeline = db.updates
    .filter(u => u.petId === pet.id)
    .sort((a, b) => b.time.localeCompare(a.time));
  res.json({
    ...pet,
    agreements: getPetAgreements(db, pet.id),
    adoption: adoption ? { id: adoption.id, adopterNickname: adoption.adopterNickname, adoptionDate: adoption.adoptionDate } : null,
    timeline
  });
});

app.post('/api/admin/pets', requireManager, (req, res) => {
  const db = getDB();
  const b = req.body || {};
  const isPublish = !!b.publish;
  if (!b.kind) return res.status(400).json({ error: '请选择种类（猫/狗）' });
  if (isPublish && (!b.name || !b.desc || !b.requirements)) {
    return res.status(400).json({ error: '发布前请补齐名字、性格健康和领养要求' });
  }
  const nextNum = db.pets.length + 1;
  const pet = {
    id: 'pet_' + Date.now(),
    petCode: `PET-${String(nextNum).padStart(3, '0')}`,
    name: b.name || `未命名-${nextNum}`,
    kind: b.kind === '狗' || b.kind === 'dog' ? 'dog' : 'cat',
    breed: (b.breed || '').trim(),
    sex: b.sex || '未知',
    age: b.age || '未知',
    desc: b.desc || '',
    health: b.health || '待检查',
    care: b.care || '未知',
    story: b.story || '',
    requirements: b.requirements || '',
    adoptionStatus: '待领养',
    visibility: isPublish ? '已发布' : '草稿',
    coverUrl: b.coverUrl || (Array.isArray(b.photos) && b.photos[0]) || '',
    photos: Array.isArray(b.photos) ? b.photos : [],
    agreements: [],
    version: 1,
    createdBy: req.user.id,
    updatedAt: nowBeijing()
  };
  db.pets.unshift(pet);
  if (isPublish) {
    addDiary(db, `${pet.name}的档案已发布`, `${req.user.nickname}新增了一位等待领养的伙伴`, '发布');
  }
  addLog(db, req.user, isPublish ? 'publish_pet' : 'save_pet_draft', pet.petCode);
  saveDB();
  res.json(pet);
});

app.put('/api/admin/pets/:id', requireManager, (req, res) => {
  const db = getDB();
  const pet = db.pets.find(p => p.id === req.params.id);
  if (!pet) return res.status(404).json({ error: '宠物不存在' });
  const b = req.body || {};
  if (b.version !== undefined && Number(b.version) !== pet.version) {
    return res.status(409).json({ error: '档案已被他人更新，请刷新后重试' });
  }
  ['name', 'kind', 'breed', 'sex', 'age', 'desc', 'health', 'care', 'story', 'requirements', 'coverUrl', 'photos'].forEach(k => {
    if (b[k] !== undefined) pet[k] = b[k];
  });
  pet.version += 1;
  pet.updatedAt = nowBeijing();
  addDiary(db, `${pet.name}的宠物档案已更新`, `${req.user.nickname}更新了档案资料`, '档案');
  addLog(db, req.user, 'update_pet', pet.petCode, `v${pet.version}`);
  saveDB();
  res.json(pet);
});

app.post('/api/admin/pets/:id/visibility', requireManager, (req, res) => {
  const db = getDB();
  const pet = db.pets.find(p => p.id === req.params.id);
  if (!pet) return res.status(404).json({ error: '宠物不存在' });
  const target = req.body.visibility === '已发布' ? '已发布' : '下架';
  if (target === '已发布' && (!pet.name || !pet.desc || !pet.requirements)) {
    return res.status(400).json({ error: '重新发布前请先补齐必填档案资料' });
  }
  pet.visibility = target;
  pet.updatedAt = nowBeijing();
  addLog(db, req.user, 'pet_visibility', pet.petCode, target);
  saveDB();
  res.json(pet);
});

// 管理端：手动修改宠物状态（待领养 / 已领养）
// 规则：已领养 -> 待领养 时，若存在原领养协议，必须先删除原领养协议后才可操作
app.put('/api/admin/pets/:id/status', requireManager, (req, res) => {
  const db = getDB();
  const pet = db.pets.find(p => p.id === req.params.id);
  if (!pet) return res.status(404).json({ error: '宠物不存在' });
  const nextStatus = req.body.adoptionStatus;
  if (!['待领养', '已领养'].includes(nextStatus)) {
    return res.status(400).json({ error: '宠物状态仅支持「待领养」或「已领养」' });
  }
  if (pet.adoptionStatus === nextStatus) {
    return res.json({ ...pet, agreements: getPetAgreements(db, pet.id) });
  }

  if (pet.adoptionStatus === '已领养' && nextStatus === '待领养') {
    const agreements = getPetAgreements(db, pet.id);
    if (agreements.length > 0) {
      return res.status(400).json({ error: '该宠物存在原领养协议，请先删除领养协议后再修改为待领养状态' });
    }
    pet.adoptionStatus = '待领养';
    // 终止该宠物原有效领养关系与未完成回访任务
    db.adoptions.forEach(a => {
      if (a.petId === pet.id && a.status === '有效') {
        a.status = '已退养';
        a.terminatedAt = nowBeijing();
        a.terminateReason = '管理员在宠物档案中将状态修改为待领养';
      }
    });
    db.visitTasks.forEach(t => {
      if (t.petId === pet.id && ['未开始', '待提交', '已退回', '逾期未提交'].includes(t.status)) {
        t.status = '已终止';
      }
    });
    addDiary(db, `${pet.name}状态已修改为待领养`, `${req.user.nickname}在宠物档案中解除原领养状态`, '档案');
    addLog(db, req.user, 'pet_status_available', pet.petCode);
  } else if (nextStatus === '已领养') {
    pet.adoptionStatus = '已领养';
    const existingAdp = db.adoptions.find(a => a.petId === pet.id && a.status === '有效');
    if (!existingAdp) {
      const adoptionDate = req.body.adoptionDate || todayBeijing();
      const adpId = 'ADP-' + Date.now();
      db.adoptions.push({
        id: adpId,
        petId: pet.id,
        userId: req.body.userId || req.user.id,
        adopterNickname: req.body.adopterNickname || '线下领养人',
        adoptionDate,
        status: '有效',
        agreements: [...getPetAgreements(db, pet.id)],
        createdAt: nowBeijing()
      });
    }
    // 同一只宠物仅可被领养：自动关闭该宠物其余未完成申请
    db.applications.forEach(other => {
      if (other.petId === pet.id && ['待审核', '沟通中', '已通过'].includes(other.status)) {
        other.status = '已关闭';
        other.auditReason = '宠物已设为已领养状态';
      }
    });
    addDiary(db, `${pet.name}状态已修改为已领养`, `${req.user.nickname}更新了领养状态`, '领养');
    addLog(db, req.user, 'pet_status_adopted', pet.petCode);
  }

  pet.version += 1;
  pet.updatedAt = nowBeijing();
  saveDB();
  res.json({ ...pet, agreements: getPetAgreements(db, pet.id) });
});

// 管理端：从宠物档案上传领养协议（自动与领养申请同步一致）
app.post('/api/admin/pets/:id/agreements', requireManager, (req, res) => {
  const db = getDB();
  const pet = db.pets.find(p => p.id === req.params.id);
  if (!pet) return res.status(404).json({ error: '宠物不存在' });
  const current = getPetAgreements(db, pet.id);
  const file = {
    id: 'AGR-' + Date.now(),
    name: req.body.name || '领养协议.pdf',
    url: req.body.url || '',
    mimetype: req.body.mimetype || '',
    uploadedBy: req.user.nickname,
    uploadedAt: nowBeijing(),
    version: current.length + 1
  };
  const updated = syncPetAgreements(db, pet.id, [...current, file]);
  addDiary(db, `${pet.name}已上传领养协议`, `${req.user.nickname}上传了 ${file.name}`, '档案');
  addLog(db, req.user, 'upload_pet_agreement', pet.petCode, file.name);
  saveDB();
  res.json({ petId: pet.id, adoptionStatus: pet.adoptionStatus, agreements: updated });
});

// 管理端：从宠物档案删除领养协议（自动与领养申请同步删除）
app.delete('/api/admin/pets/:id/agreements/:agrId', requireManager, (req, res) => {
  const db = getDB();
  const pet = db.pets.find(p => p.id === req.params.id);
  if (!pet) return res.status(404).json({ error: '宠物不存在' });
  const current = getPetAgreements(db, pet.id);
  const nextList = current.filter(a => a.id !== req.params.agrId);
  if (nextList.length === current.length) return res.status(404).json({ error: '协议记录不存在' });
  const updated = syncPetAgreements(db, pet.id, nextList);
  addLog(db, req.user, 'delete_pet_agreement', pet.petCode, req.params.agrId);
  saveDB();
  res.json({ petId: pet.id, adoptionStatus: pet.adoptionStatus, agreements: updated });
});


function sanitizeExcelSheetName(raw, usedSet) {
  let clean = String(raw || '宠物档案').replace(/[\\/?*\[\]:]/g, '_').slice(0, 28);
  let name = clean;
  let seq = 2;
  while (usedSet.has(name)) {
    name = `${clean.slice(0, 25)}_${seq++}`;
  }
  usedSet.add(name);
  return name;
}

function safeCell(val) {
  const s = String(val ?? '');
  return /^[=+\-@]/.test(s) ? `'${s}` : s;
}

async function readImageBuffer(url) {
  if (!url) return null;
  if (url.startsWith('/uploads/')) {
    const filePath = path.join(__dirname, '..', url);
    if (fs.existsSync(filePath)) return fs.readFileSync(filePath);
    return null;
  }
  if (/^https?:\/\//i.test(url)) {
    try {
      const resp = await fetch(url);
      if (resp.ok) return Buffer.from(await resp.arrayBuffer());
    } catch (_e) {}
  }
  return null;
}

app.post('/api/admin/pets/export', requireManager, async (req, res) => {
  try {
    const db = getDB();
    const ids = Array.isArray(req.body.petIds) ? req.body.petIds : [];
    const rows = db.pets.filter(p => ids.includes(p.id));
    if (!rows.length) return res.status(400).json({ error: '请至少选择一只宠物' });

    const zip = new JSZip();
    const workbook = new ExcelJS.Workbook();
    workbook.creator = '猫的治愈馆';
    workbook.created = new Date();

    const usedSheetNames = new Set(['宠物档案总表']);

    // Sheet 1：宠物档案总表
    const summarySheet = workbook.addWorksheet('宠物档案总表');
    summarySheet.columns = [
      { header: '宠物编号', key: 'petCode', width: 14 },
      { header: '名字', key: 'name', width: 14 },
      { header: '种类', key: 'kind', width: 10 },
      { header: '品种', key: 'breed', width: 18 },
      { header: '性别', key: 'sex', width: 10 },
      { header: '年龄', key: 'age', width: 12 },
      { header: '领养状态', key: 'adoptionStatus', width: 12 },
      { header: '领养协议', key: 'agreementStatus', width: 14 },
      { header: '公开情况', key: 'visibility', width: 12 },
      { header: '图片数量', key: 'photoCount', width: 10 },
      { header: '性格介绍', key: 'desc', width: 30 },
      { header: '领养要求', key: 'requirements', width: 32 }
    ];
    summarySheet.getRow(1).font = { bold: true };

    for (const p of rows) {
      const agreements = getPetAgreements(db, p.id);
      const adoption = db.adoptions.find(a => a.petId === p.id && a.status === '有效');
      // 合并 coverUrl 与 photos 去重，保留封面为第1张
      const photoUrls = [];
      if (p.coverUrl) photoUrls.push(p.coverUrl);
      (Array.isArray(p.photos) ? p.photos : []).forEach(u => {
        if (u && !photoUrls.includes(u)) photoUrls.push(u);
      });

      const exportedPhotoPaths = [];
      const safePetName = String(p.name || '未命名').replace(/[\\/:*?"<>|]/g, '_');
      for (let idx = 0; idx < photoUrls.length; idx++) {
        const buf = await readImageBuffer(photoUrls[idx]);
        if (buf) {
          const zipPhotoPath = `${p.petCode}/${safePetName}图片${idx + 1}.jpg`;
          zip.file(zipPhotoPath, buf);
          exportedPhotoPaths.push(zipPhotoPath);
        }
      }

      summarySheet.addRow({
        petCode: safeCell(p.petCode),
        name: safeCell(p.name),
        kind: p.kind === 'cat' ? '猫' : '狗',
        breed: safeCell(p.breed || '未填写'),
        sex: safeCell(p.sex),
        age: safeCell(p.age),
        adoptionStatus: safeCell(p.adoptionStatus),
        agreementStatus: agreements.length ? `已上传(${agreements.length}份)` : '未上传',
        visibility: safeCell(p.visibility),
        photoCount: exportedPhotoPaths.length,
        desc: safeCell(p.desc),
        requirements: safeCell(p.requirements)
      });

      // Sheet 2+：单只宠物完整档案信息
      const sheetName = sanitizeExcelSheetName(`${p.petCode}_${p.name || '未命名'}`, usedSheetNames);
      const detailSheet = workbook.addWorksheet(sheetName);
      detailSheet.columns = [
        { header: '档案项目', key: 'field', width: 22 },
        { header: '档案内容', key: 'value', width: 64 }
      ];
      detailSheet.getRow(1).font = { bold: true };

      const detailRows = [
        ['宠物编号', p.petCode],
        ['名字', p.name],
        ['种类', p.kind === 'cat' ? '猫' : '狗'],
        ['品种', p.breed || '未填写'],
        ['性别', p.sex || '未知'],
        ['年龄', p.age || '未知'],
        ['领养状态', p.adoptionStatus],
        ['公开情况', p.visibility],
        ['性格介绍', p.desc || '—'],
        ['健康情况', p.health || '—'],
        ['疫苗 / 驱虫 / 绝育', p.care || '—'],
        ['救助经历', p.story || '—'],
        ['领养要求', p.requirements || '—'],
        ['领养人昵称', adoption ? adoption.adopterNickname : '未领养'],
        ['实际领养日期', adoption ? adoption.adoptionDate : '—'],
        ['领养协议', agreements.length ? agreements.map(a => `${a.name} (v${a.version}, ${a.uploadedAt})`).join('；') : '未上传'],
        ['宠物图片清单', exportedPhotoPaths.length ? exportedPhotoPaths.join('；') : '无图片'],
        ['最近更新时间', p.updatedAt || '—']
      ];
      detailRows.forEach(([field, value]) => {
        detailSheet.addRow({ field, value: safeCell(value) });
      });
    }

    const xlsxBuf = await workbook.xlsx.writeBuffer();
    zip.file('猫的治愈馆_宠物档案.xlsx', Buffer.from(xlsxBuf));

    const zipBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    addLog(db, req.user, 'export_pets_zip', `${rows.length}只`);
    saveDB();

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="pets_export.zip"');
    res.send(zipBuf);
  } catch (err) {
    console.error('[export] 导出失败:', err);
    res.status(500).json({ error: '导出压缩包失败：' + err.message });
  }
});

// ================== 3. 领养申请、协议与交接确认 ==================
app.post('/api/applications', requireUser, (req, res) => {
  const db = getDB();
  const b = req.body || {};
  const pet = db.pets.find(p => p.id === b.petId && p.visibility === '已发布' && p.adoptionStatus === '待领养');
  if (!pet) return res.status(400).json({ error: '该宠物当前不可申请领养' });
  if (!['男', '女'].includes(b.sex)) return res.status(400).json({ error: '申请人性别仅支持选择男或女' });
  const dup = db.applications.find(a =>
    a.userId === req.user.id && a.petId === b.petId && ['待审核', '沟通中', '已通过'].includes(a.status)
  );
  if (dup) return res.status(400).json({ error: '您对该宠物已有处理中的申请' });

  const appRecord = {
    id: 'APP-' + Date.now(),
    petId: b.petId,
    userId: req.user.id,
    realName: b.realName || '',
    adopterNickname: b.adopterNickname || req.user.nickname,
    sex: b.sex,
    phone: b.phone || '',
    wechat: b.wechat || '',
    cityDistrict: b.cityDistrict || '',
    workInfo: b.workInfo || '',
    hasOwnHouse: b.hasOwnHouse || '',
    housingType: b.housingType || '',
    landlordAllowsPet: b.landlordAllowsPet || '',
    roommateConsent: b.roommateConsent || '',
    petExperience: b.petExperience || '',
    currentPets: b.currentPets || '',
    dailyCarePlan: b.dailyCarePlan || '',
    reason: b.reason || '',
    acceptVideoVisit: !!b.acceptVideoVisit,
    extraNote: b.extraNote || '',
    status: '待审核',
    auditReason: '',
    agreements: [],
    notes: [],
    createdAt: nowBeijing()
  };
  db.applications.unshift(appRecord);
  saveDB();
  res.json(appRecord);
});

app.get('/api/my/applications', requireUser, (req, res) => {
  const db = getDB();
  const list = db.applications
    .filter(a => a.userId === req.user.id)
    .map(({ notes, ...pub }) => ({
      ...pub,
      petName: (db.pets.find(p => p.id === pub.petId) || {}).name || ''
    }));
  res.json(list);
});

app.post('/api/applications/:id/withdraw', requireUser, (req, res) => {
  const db = getDB();
  const appRec = db.applications.find(a => a.id === req.params.id && a.userId === req.user.id);
  if (!appRec) return res.status(404).json({ error: '申请不存在' });
  if (!['待审核', '沟通中', '已通过'].includes(appRec.status)) {
    return res.status(400).json({ error: '当前状态不可撤回' });
  }
  const wasPassed = appRec.status === '已通过';
  appRec.status = '已撤回';
  if (wasPassed) {
    const pet = db.pets.find(p => p.id === appRec.petId);
    if (pet && pet.adoptionStatus === '领养办理中') pet.adoptionStatus = '待领养';
  }
  saveDB();
  res.json(appRec);
});

app.get('/api/my/agreements', requireUser, (req, res) => {
  const db = getDB();
  const list = db.adoptions
    .filter(a => a.userId === req.user.id)
    .map(a => ({
      adoptionId: a.id,
      petId: a.petId,
      petName: (db.pets.find(p => p.id === a.petId) || {}).name || '',
      adopterNickname: a.adopterNickname,
      adoptionDate: a.adoptionDate,
      agreements: a.agreements
    }));
  res.json(list);
});

app.get('/api/admin/applications', requireManager, (req, res) => {
  const db = getDB();
  const { status } = req.query;
  let list = db.applications;
  if (status) list = list.filter(a => a.status === status);
  res.json(list.map(a => {
    const u = db.users.find(x => x.id === a.userId) || {};
    const p = db.pets.find(x => x.id === a.petId) || {};
    const agreements = getPetAgreements(db, a.petId);
    return {
      ...a,
      agreements,
      userOpenid: u.openid || '',
      userNickname: u.nickname || '',
      petName: p.name || '',
      petAdoptionStatus: p.adoptionStatus || '待领养'
    };
  }));
});

app.post('/api/admin/applications/:id/audit', requireManager, (req, res) => {
  const db = getDB();
  const appRec = db.applications.find(a => a.id === req.params.id);
  if (!appRec) return res.status(404).json({ error: '申请不存在' });
  const { pass, reason } = req.body || {};
  if (!pass && !(reason || '').trim()) return res.status(400).json({ error: '拒绝申请必须填写原因' });
  const pet = db.pets.find(p => p.id === appRec.petId);
  if (pass && pet && pet.adoptionStatus === '已领养') {
    return res.status(409).json({ error: '该宠物已被领养，同一只宠物仅可被领养一次' });
  }
  appRec.status = pass ? '已通过' : '未通过';
  appRec.auditReason = reason || '';
  // 待领养宠物通过领养申请后保持待领养，填写实际交接日期并确认交接后才变为已领养
  addDiary(db, `${pet ? pet.name : ''}的领养申请已${pass ? '通过' : '拒绝'}`, `申请人：${appRec.adopterNickname}`, '申请');
  addLog(db, req.user, pass ? 'approve_app' : 'reject_app', appRec.id, reason || '');
  saveDB();
  res.json({ ...appRec, agreements: getPetAgreements(db, appRec.petId), petAdoptionStatus: pet ? pet.adoptionStatus : '待领养' });
});

app.post('/api/admin/applications/:id/agreements', requireManager, (req, res) => {
  const db = getDB();
  const appRec = db.applications.find(a => a.id === req.params.id);
  if (!appRec) return res.status(404).json({ error: '申请不存在' });
  const current = getPetAgreements(db, appRec.petId);
  const file = {
    id: 'AGR-' + Date.now(),
    name: req.body.name || '领养协议.pdf',
    url: req.body.url || '',
    mimetype: req.body.mimetype || '',
    uploadedBy: req.user.nickname,
    uploadedAt: nowBeijing(),
    version: current.length + 1
  };
  const updated = syncPetAgreements(db, appRec.petId, [...current, file]);
  const pet = db.pets.find(p => p.id === appRec.petId);
  addLog(db, req.user, 'upload_agreement', appRec.id, file.name);
  saveDB();
  res.json({ ...appRec, agreements: updated, petAdoptionStatus: pet ? pet.adoptionStatus : '待领养' });
});

app.delete('/api/admin/applications/:id/agreements/:agrId', requireManager, (req, res) => {
  const db = getDB();
  const appRec = db.applications.find(a => a.id === req.params.id);
  if (!appRec) return res.status(404).json({ error: '申请不存在' });
  const current = getPetAgreements(db, appRec.petId);
  const nextList = current.filter(a => a.id !== req.params.agrId);
  if (nextList.length === current.length) return res.status(404).json({ error: '协议记录不存在' });
  const updated = syncPetAgreements(db, appRec.petId, nextList);
  const pet = db.pets.find(p => p.id === appRec.petId);
  addLog(db, req.user, 'delete_agreement', appRec.id, req.params.agrId);
  saveDB();
  res.json({ ...appRec, agreements: updated, petAdoptionStatus: pet ? pet.adoptionStatus : '待领养' });
});

app.post('/api/admin/applications/:id/notes', requireManager, (req, res) => {
  const db = getDB();
  const appRec = db.applications.find(a => a.id === req.params.id);
  if (!appRec) return res.status(404).json({ error: '申请不存在' });
  const text = (req.body.text || '').trim();
  if (!text) return res.status(400).json({ error: '备注内容不能为空' });
  const note = { id: 'N-' + Date.now(), text, time: nowBeijing(), by: `管理人员 · ${req.user.nickname}` };
  appRec.notes.unshift(note);
  saveDB();
  res.json(note);
});

app.post('/api/admin/applications/:id/confirm-adoption', requireManager, (req, res) => {
  const db = getDB();
  const appRec = db.applications.find(a => a.id === req.params.id);
  if (!appRec) return res.status(404).json({ error: '申请不存在' });
  const adoptionDate = req.body.adoptionDate;
  if (!adoptionDate) return res.status(400).json({ error: '请选择实际领养日期' });
  if (adoptionDate > todayBeijing()) return res.status(400).json({ error: '实际领养日期不可为未来日期' });

  const petCheck = db.pets.find(p => p.id === appRec.petId);
  const existing = db.adoptions.find(a => a.petId === appRec.petId && a.status === '有效');
  if (existing || (petCheck && petCheck.adoptionStatus === '已领养')) {
    return res.status(409).json({ error: '该宠物已被领养，同一只宠物仅可被领养一次' });
  }

  const adoptionId = 'ADP-' + Date.now();
  const adoption = {
    id: adoptionId,
    petId: appRec.petId,
    userId: appRec.userId,
    adopterNickname: appRec.adopterNickname,
    adoptionDate,
    status: '有效',
    agreements: [...getPetAgreements(db, appRec.petId)],
    createdAt: nowBeijing()
  };
  db.adoptions.push(adoption);
  appRec.status = '已完成';

  const pet = db.pets.find(p => p.id === appRec.petId);
  if (pet) pet.adoptionStatus = '已领养';

  db.applications.forEach(other => {
    if (other.id !== appRec.id && other.petId === appRec.petId && ['待审核', '沟通中', '已通过'].includes(other.status)) {
      other.status = '已关闭';
      other.auditReason = '宠物已由其他领养人领养';
    }
  });

  const tasks = generate12Periods(adoptionDate, adoptionId, appRec.petId, appRec.userId, appRec.adopterNickname, todayBeijing());
  db.visitTasks.push(...tasks);

  db.updates.unshift({
    id: 'UPD-' + Date.now(),
    petId: appRec.petId,
    time: nowBeijing().slice(0, 16),
    kind: '领养记录',
    by: req.user.nickname,
    text: `${pet ? pet.name : ''}由${appRec.adopterNickname}正式领养，完成线下交接。领养日期：${adoptionDate}，开启第一年按月视频回访。`,
    visibility: '已公开',
    files: []
  });
  addDiary(db, `${pet ? pet.name : ''}完成领养交接`, `领养人${appRec.adopterNickname}，已建立一年12期回访计划`, '领养');
  addLog(db, req.user, 'confirm_adoption', adoptionId, `${appRec.petId} -> ${appRec.userId}`);
  saveDB();
  res.json({ adoption, tasksCount: tasks.length });
});

// ================== 4. 月度视频回访（12期日历与审核） ==================
app.get('/api/my/visits', requireUser, (req, res) => {
  const db = getDB();
  const tasks = db.visitTasks
    .filter(t => t.userId === req.user.id)
    .map(t => ({ ...t, petName: (db.pets.find(p => p.id === t.petId) || {}).name || '' }));
  res.json(tasks);
});

app.post('/api/visits/:taskId/capture-session', requireUser, (req, res) => {
  const db = getDB();
  const task = db.visitTasks.find(t => t.id === req.params.taskId && t.userId === req.user.id);
  if (!task) return res.status(404).json({ error: '回访任务不存在' });
  if (!['待提交', '已退回', '逾期未提交'].includes(task.status)) {
    return res.status(400).json({ error: '当前任务状态不可提交' });
  }
  const sessionId = 'CS-' + crypto.randomBytes(8).toString('hex');
  db.captureSessions[sessionId] = { taskId: task.id, userId: req.user.id, expiresAt: Date.now() + 10 * 60 * 1000 };
  saveDB();
  res.json({ sessionId, expiresInSec: 600 });
});

app.post('/api/visits/:taskId/submit', requireUser, (req, res) => {
  const db = getDB();
  const task = db.visitTasks.find(t => t.id === req.params.taskId && t.userId === req.user.id);
  if (!task) return res.status(404).json({ error: '回访任务不存在' });
  const { sessionId, videoUrl } = req.body || {};
  const sess = db.captureSessions[sessionId];
  if (!sess || sess.taskId !== task.id || sess.expiresAt < Date.now()) {
    return res.status(400).json({ error: '拍摄会话已过期，请重新现场录制' });
  }
  task.submissions.forEach(s => { s.historical = true; });
  task.submissions.push({
    id: 'SUB-' + Date.now(),
    submittedAt: nowBeijing(),
    videoUrl: videoUrl || '',
    status: '待审核',
    reason: '',
    historical: false
  });
  task.status = '待审核';
  delete db.captureSessions[sessionId];
  saveDB();
  res.json(task);
});

app.get('/api/admin/visits', requireManager, (req, res) => {
  const db = getDB();
  const { from, to, petName, status } = req.query;
  let list = db.visitTasks.map(t => {
    const pet = db.pets.find(p => p.id === t.petId) || {};
    const latest = [...t.submissions].reverse()[0] || null;
    const submittedDate = latest ? latest.submittedAt.slice(0, 10) : '';
    return { ...t, petName: pet.name || '', submittedDate, latestSubmission: latest };
  });
  if (from) list = list.filter(t => t.submittedDate && t.submittedDate >= from);
  if (to) list = list.filter(t => t.submittedDate && t.submittedDate <= to);
  if (petName) list = list.filter(t => t.petName.includes(petName));
  if (status) list = list.filter(t => t.status === status);
  res.json(list);
});

app.get('/api/admin/visits/calendar/:adoptionId', requireManager, (req, res) => {
  const db = getDB();
  const adoption = db.adoptions.find(a => a.id === req.params.adoptionId);
  if (!adoption) return res.status(404).json({ error: '领养关系不存在' });
  const pet = db.pets.find(p => p.id === adoption.petId) || {};
  const tasks = db.visitTasks
    .filter(t => t.adoptionId === adoption.id)
    .sort((a, b) => a.periodNum - b.periodNum);
  const today = todayBeijing();
  const currentTask = tasks.find(t => today >= t.startDate && today <= t.endDate) || tasks[1] || tasks[0];
  res.json({
    adoption,
    petName: pet.name || '',
    currentPeriodNum: currentTask ? currentTask.periodNum : 1,
    tasks
  });
});

app.post('/api/admin/visits/:taskId/audit', requireManager, (req, res) => {
  const db = getDB();
  const task = db.visitTasks.find(t => t.id === req.params.taskId);
  if (!task) return res.status(404).json({ error: '回访任务不存在' });
  const latest = [...task.submissions].reverse()[0];
  if (!latest) return res.status(400).json({ error: '尚无视频可审核' });
  const { pass, reason } = req.body || {};
  if (!pass && !(reason || '').trim()) return res.status(400).json({ error: '退回重拍必须填写原因' });
  latest.status = pass ? '已通过' : '已退回';
  latest.reason = reason || '';
  task.status = latest.status;
  const pet = db.pets.find(p => p.id === task.petId);
  addDiary(db, `${pet ? pet.name : ''}的视频回访已${pass ? '通过' : '退回'}`, `${task.adopterName} · ${task.periodLabel}`, '回访');
  addLog(db, req.user, pass ? 'approve_video' : 'reject_video', task.id, reason || '');
  saveDB();
  res.json(task);
});

// ================== 5. 近况手记 ==================
app.get('/api/updates', (req, res) => {
  const db = getDB();
  const { petId } = req.query;
  let list = db.updates.filter(u => u.visibility === '已公开');
  if (petId && petId !== 'all') list = list.filter(u => u.petId === petId);
  list.sort((a, b) => b.time.localeCompare(a.time));
  res.json(list.map(u => ({ ...u, petName: (db.pets.find(p => p.id === u.petId) || {}).name || '' })));
});

app.post('/api/updates', requireUser, (req, res) => {
  const db = getDB();
  const { petId, text, visibility, files } = req.body || {};
  if (!petId) return res.status(400).json({ error: '请选择宠物' });
  const pet = db.pets.find(p => p.id === petId);
  if (!pet) return res.status(404).json({ error: '宠物不存在' });
  if (pet.adoptionStatus === '已领养') {
    const isOwner = db.adoptions.some(a => a.petId === petId && a.userId === req.user.id && a.status === '有效');
    if (!isOwner && !req.user.isManager) {
      return res.status(403).json({ error: '仅可为馆内未领养宠物或本人已领养宠物记录近况' });
    }
  }
  if (!(text || '').trim() && !(files && files.length)) {
    return res.status(400).json({ error: '请填写近况文字或添加照片/视频' });
  }
  const rec = {
    id: 'UPD-' + Date.now(),
    petId,
    time: nowBeijing().slice(0, 16),
    kind: req.user.isManager ? '馆内手记' : '近况',
    by: req.user.nickname,
    text: text || '',
    visibility: visibility === '申请公开（待审核）' ? '待审核' : '仅管理人员可见',
    files: Array.isArray(files) ? files : []
  };
  db.updates.unshift(rec);
  saveDB();
  res.json(rec);
});

// ================== 6. 工作台与系统设置 ==================
app.get('/api/admin/overview', requireManager, (_req, res) => {
  const db = getDB();
  const stats = {
    availablePets: db.pets.filter(p => p.adoptionStatus === '待领养' && p.visibility === '已发布').length,
    adoptedPets: db.pets.filter(p => p.adoptionStatus === '已领养').length,
    pendingApplications: db.applications.filter(a => a.status === '待审核').length,
    pendingVideos: db.visitTasks.filter(t => t.status === '待审核').length,
    overdueVideos: db.visitTasks.filter(t => t.status === '逾期未提交').length
  };
  const todos = [];
  db.applications.filter(a => a.status === '待审核').forEach(a => {
    const p = db.pets.find(x => x.id === a.petId) || {};
    todos.push({
      type: 'application',
      refId: a.id,
      time: a.createdAt,
      title: `${p.name || ''}（${p.kind === 'dog' ? '狗狗' : '猫咪'}）领养申请待处理`,
      sub: `申请人：${a.adopterNickname}`
    });
  });
  db.visitTasks.filter(t => ['待审核', '逾期未提交'].includes(t.status)).forEach(t => {
    const p = db.pets.find(x => x.id === t.petId) || {};
    const latest = [...t.submissions].reverse()[0];
    todos.push({
      type: 'visit',
      refId: t.adoptionId,
      periodNum: t.periodNum,
      time: latest ? latest.submittedAt : `${t.endDate} 23:59:59`,
      title: `${p.name || ''}（${p.kind === 'dog' ? '狗狗' : '猫咪'}）${t.status === '待审核' ? '回访视频待审核' : '回访逾期未提交'}`,
      sub: `${t.adopterName} · ${t.periodLabel}`
    });
  });
  todos.sort((a, b) => b.time.localeCompare(a.time));
  const diary = [...db.diary].sort((a, b) => b.time.localeCompare(a.time));
  res.json({ stats, todos, diary });
});

app.put('/api/admin/config', requireManager, (req, res) => {
  const db = getDB();
  const text = (req.body.bannerText || '').trim();
  if (!text) return res.status(400).json({ error: '请输入横幅文案' });
  db.config.bannerText = text;
  addDiary(db, '小程序置顶文案已更新', `${req.user.nickname}更新了首页与详情横幅`, '配置');
  addLog(db, req.user, 'update_banner', text);
  saveDB();
  res.json(db.config);
});

app.get('/api/admin/managers', requireManager, (_req, res) => {
  const db = getDB();
  res.json(db.users.filter(u => u.isManager).map(u => ({
    id: u.id, nickname: u.nickname, openid: u.openid, loginAccount: u.loginAccount
  })));
});

app.get('/api/admin/users/:uid', requireManager, (req, res) => {
  const db = getDB();
  const u = db.users.find(x => x.id === req.params.uid);
  if (!u) return res.status(404).json({ error: '未找到该用户ID' });
  res.json({ id: u.id, nickname: u.nickname, openid: u.openid, isManager: u.isManager, loginAccount: u.loginAccount });
});

app.post('/api/admin/managers/grant', requireManager, (req, res) => {
  const db = getDB();
  const { userId, loginAccount, password } = req.body || {};
  const u = db.users.find(x => x.id === userId);
  if (!u) return res.status(404).json({ error: '用户不存在' });
  if (!loginAccount || (password || '').length < 8) return res.status(400).json({ error: '请填写登录账号及至少8位密码' });
  if (db.users.some(x => x.id !== u.id && x.loginAccount === loginAccount)) {
    return res.status(400).json({ error: '该登录账号已存在' });
  }
  u.isManager = true;
  u.loginAccount = loginAccount;
  u.passwordHash = hashPassword(password);
  u.sessionVersion += 1;
  addLog(db, req.user, 'grant_manager', u.id, loginAccount);
  saveDB();
  res.json({ ok: true });
});

app.post('/api/admin/managers/:uid/reset-password', requireManager, (req, res) => {
  const db = getDB();
  const u = db.users.find(x => x.id === req.params.uid && x.isManager);
  if (!u) return res.status(404).json({ error: '管理账号不存在' });
  if ((req.body.password || '').length < 8) return res.status(400).json({ error: '新密码至少8位' });
  u.passwordHash = hashPassword(req.body.password);
  u.sessionVersion += 1;
  addLog(db, req.user, 'reset_password', u.id);
  saveDB();
  res.json({ ok: true });
});

app.post('/api/admin/managers/:uid/revoke', requireManager, (req, res) => {
  const db = getDB();
  const managers = db.users.filter(x => x.isManager);
  if (managers.length <= 1) return res.status(400).json({ error: '系统至少保留一个有效管理账号' });
  const u = db.users.find(x => x.id === req.params.uid && x.isManager);
  if (!u) return res.status(404).json({ error: '管理账号不存在' });
  u.isManager = false;
  u.loginAccount = '';
  u.passwordHash = '';
  u.sessionVersion += 1;
  addLog(db, req.user, 'revoke_manager', u.id);
  saveDB();
  res.json({ ok: true });
});

// 生产环境：同一容器直接托管网页管理后台静态资源（admin-web/dist）
const adminDist = path.join(__dirname, '../../admin-web/dist');
if (fs.existsSync(adminDist)) {
  app.use(express.static(adminDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    res.sendFile(path.join(adminDist, 'index.html'));
  });
}

initDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`猫的治愈馆后端服务已启动: http://localhost:${PORT} (模式: ${USE_MYSQL ? '微信云托管 MySQL' : '本地 JSON'})`);
    });
  })
  .catch((err) => {
    console.error('数据库初始化失败，服务启动终止:', err);
    process.exit(1);
  });
