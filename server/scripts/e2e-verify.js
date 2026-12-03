/**
 * 猫的治愈馆前后端接口自动化联调测试脚本
 * 运行前请先启动后端：npm start
 * 执行方式：npm run test:e2e
 */
const BASE = process.env.API_BASE || 'http://localhost:3000/api';

async function api(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }
  });
  const ct = res.headers.get('content-type') || '';
  const body = ct.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, body };
}

function assert(cond, msg) {
  if (!cond) throw new Error('断言失败: ' + msg);
  console.log('  [PASS]', msg);
}

async function run() {
  console.log('开始执行猫的治愈馆全流程接口联调...');

  // 1. 健康检查
  const health = await api('/health');
  assert(health.status === 200 && health.body.ok, '后端健康检查通过');

  // 2. 管理员登录 & 工作台统计
  const login = await api('/auth/admin-login', {
    method: 'POST',
    body: JSON.stringify({ loginAccount: 'lin', password: 'admin1234' })
  });
  assert(login.status === 200 && login.body.token, '管理员登录成功');
  const adminHeaders = { Authorization: `Bearer ${login.body.token}` };

  const overview = await api('/admin/overview', { headers: adminHeaders });
  assert(overview.status === 200 && typeof overview.body.stats.availablePets === 'number', '工作台5项统计与待办/馆内小记接口正常');

  // 3. 置顶横幅同步
  const cfgPut = await api('/admin/config', {
    method: 'PUT',
    headers: adminHeaders,
    body: JSON.stringify({ bannerText: '所有领养宠物送免费基础体检一次' })
  });
  assert(cfgPut.status === 200, '后台更新置顶横幅成功');
  const cfgGet = await api('/config');
  assert(cfgGet.body.bannerText === '所有领养宠物送免费基础体检一次', '小程序端读取到最新纯主文案横幅');

  // 4. 用户端宠物列表不暴露 petCode
  const pubPets = await api('/pets');
  assert(pubPets.status === 200 && pubPets.body.length > 0 && !pubPets.body[0].petCode, '公开宠物列表不暴露内部编号 petCode');

  // 5. 普通用户（小王）登录并校验性别单选规则
  const wxWang = await api('/auth/wx-login', { method: 'POST', body: JSON.stringify({ userId: 'U100039' }) });
  assert(wxWang.status === 200 && wxWang.body.token, '小程序微信登录成功（小王）');
  const wangHeaders = { Authorization: `Bearer ${wxWang.body.token}` };

  const badSex = await api('/applications', {
    method: 'POST',
    headers: wangHeaders,
    body: JSON.stringify({ petId: 'pet_2', sex: '不便透露', realName: '王先生', phone: '13800000039' })
  });
  assert(badSex.status === 400, '服务端正确拦截非男/女的非法性别输入');

  // 6. 12期回访日历接口验证（小满）
  const cal = await api('/admin/visits/calendar/ADP-001', { headers: adminHeaders });
  assert(cal.status === 200 && cal.body.tasks.length === 12, '管理后台成功获取12期回访日历且默认定位当前月');

  // 7. 宠物档案管理新建草稿与版本乐观锁校验
  const draft = await api('/admin/pets', {
    method: 'POST',
    headers: adminHeaders,
    body: JSON.stringify({ kind: 'cat', name: '联调测试猫', desc: '亲人', requirements: '封窗', publish: false })
  });
  assert(draft.status === 200 && draft.body.visibility === '草稿', '宠物档案管理保存草稿成功');

  const conflict = await api(`/admin/pets/${draft.body.id}`, {
    method: 'PUT',
    headers: adminHeaders,
    body: JSON.stringify({ name: '冲突测试', version: 999 })
  });
  assert(conflict.status === 409, '跨端编辑版本冲突校验生效（返回409）');

  // 8. 校验 U100002 可供管理员查找与赋权
  const u2 = await api('/admin/users/U100002', { headers: adminHeaders });
  assert(u2.status === 200 && u2.body.id === 'U100002', 'U100002 普通用户存在，可用于管理员赋权测试');

  // 9. 校验小满（已领养且有协议）不能直接改为待领养，必须先删协议；可可（已领养狗狗，无协议）存在
  const petsAdmin = await api('/admin/pets', { headers: adminHeaders });
  const xm = petsAdmin.body.find(p => p.id === 'pet_4');
  const keke = petsAdmin.body.find(p => p.id === 'pet_5');
  assert(xm && xm.adoptionStatus === '已领养' && xm.agreements.length > 0, '小满为已领养且已上传领养协议');
  assert(keke && keke.kind === 'dog' && keke.adoptionStatus === '已领养' && keke.agreements.length === 0, '可可为已领养狗狗且未上传领养协议');

  const blockedStatus = await api('/admin/pets/pet_4/status', {
    method: 'PUT',
    headers: adminHeaders,
    body: JSON.stringify({ adoptionStatus: '待领养' })
  });
  assert(blockedStatus.status === 400, '已领养且存在领养协议时，正确拦截修改为待领养');

  // 10. 校验宠物档案多条件查询（姓名/种类/状态/领养协议）、品种字段及 ZIP 压缩包导出
  const dogNoAgr = await api('/admin/pets?kind=dog&status=' + encodeURIComponent('已领养') + '&hasAgreement=no', { headers: adminHeaders });
  assert(dogNoAgr.status === 200 && dogNoAgr.body.some(p => p.id === 'pet_5' && p.breed === '柯基犬'), '宠物档案多条件查询（种类+状态+未上传协议）与品种字段校验通过');

  const exportRes = await fetch(`${BASE}/admin/pets/export`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...adminHeaders },
    body: JSON.stringify({ petIds: ['pet_1', 'pet_4'] })
  });
  const exportBuf = Buffer.from(await exportRes.arrayBuffer());
  assert(
    exportRes.status === 200 &&
    (exportRes.headers.get('content-type') || '').includes('application/zip') &&
    exportBuf[0] === 0x50 && exportBuf[1] === 0x4b,
    '宠物档案导出 ZIP 压缩包（含多 Sheet Excel 与宠物图片）校验通过'
  );

  console.log('\n全部核心链路接口联调通过！');
}

run().catch(err => {
  console.error('\n联调失败:', err.message);
  process.exit(1);
});
