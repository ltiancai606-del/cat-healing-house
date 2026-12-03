<template>
  <div v-if="!user" class="login-box">
    <div class="eyebrow">THE SHELTER NOTEBOOK</div>
    <h2 style="margin:8px 0 18px">猫的治愈馆 · 管理后台登录</h2>
    <form @submit.prevent="doLogin">
      <label class="field">后台登录账号
        <input v-model="loginForm.loginAccount" required placeholder="演示账号：lin" />
      </label>
      <label class="field">密码
        <input v-model="loginForm.password" type="password" required placeholder="演示密码：admin1234" />
      </label>
      <button class="btn primary" style="width:100%;margin-top:12px">登录工作台</button>
    </form>
  </div>

  <div v-else class="desktop">
    <div class="dash">
      <aside class="dashnav">
        <div style="margin-bottom:24px">
          <strong style="font-size:20px;font-family:KaiTi,serif">猫的治愈馆</strong>
          <div class="eyebrow">管理手账</div>
        </div>
        <button v-for="m in menus" :key="m.key" :class="{ active: page === m.key }" @click="switchPage(m.key)">
          {{ m.label }}
        </button>

      </aside>

      <section class="dashmain">
        <div class="between" style="margin-bottom:18px">
          <div>
            <div class="eyebrow">THE SHELTER NOTEBOOK</div>
            <h1>{{ pageTitle }}</h1>
          </div>
          <div class="row" style="gap:14px">
            <small class="label" style="margin:0">管理人员 · {{ user.nickname }}</small>
            <button class="btn" @click="logout">退出登录</button>
          </div>
        </div>

        <!-- 1. 工作台 -->
        <div v-if="page === 'overview'">
          <div class="fiveStats">
            <button class="stat" @click="jumpFromStat('available')"><small>待领养宠物</small><b>{{ pad(overview.stats.availablePets) }}</b><span class="label">查看对应记录</span></button>
            <button class="stat" @click="jumpFromStat('adopted')"><small>已领养宠物</small><b>{{ pad(overview.stats.adoptedPets) }}</b><span class="label">查看对应记录</span></button>
            <button class="stat" @click="jumpFromStat('applications')"><small>待审核申请</small><b>{{ pad(overview.stats.pendingApplications) }}</b><span class="label">查看对应记录</span></button>
            <button class="stat" @click="jumpFromStat('reviews')"><small>待审核视频</small><b>{{ pad(overview.stats.pendingVideos) }}</b><span class="label">查看对应记录</span></button>
            <button class="stat" @click="jumpFromStat('overdue')"><small>逾期未提交</small><b>{{ pad(overview.stats.overdueVideos) }}</b><span class="label">查看对应记录</span></button>
          </div>
          <div class="workbenchColumns">
            <section class="panel wb-box">
              <div class="between" style="margin-bottom:10px"><h3>待办手记</h3><small class="label">时间倒序 · {{ overview.todos.length }} 条</small></div>
              <div class="wb-scroll">
                <button v-for="(t, idx) in overview.todos" :key="idx" class="todoitem" @click="openTodo(t)">
                  <div><strong>{{ t.title }}</strong><p class="label">{{ t.sub }}</p></div>
                  <small class="label">{{ t.time }}</small>
                </button>
                <p v-if="!overview.todos.length" class="label" style="text-align:center;padding:30px 0">当前没有待处理事项。</p>
              </div>
            </section>
            <aside class="panel wb-box">
              <div class="between" style="margin-bottom:10px"><h3>馆内小记</h3><span class="badge">{{ overview.diary.length }} 条动态</span></div>
              <div class="wb-scroll">
                <article v-for="d in overview.diary" :key="d.id" class="diaryentry">
                  <small class="label">{{ d.time }}</small>
                  <h4 style="margin:3px 0;font-weight:500">{{ d.title }}</h4>
                  <p class="label">{{ d.detail }}</p>
                  <span class="diarykind">{{ d.kind }}</span>
                </article>
              </div>
            </aside>
          </div>
        </div>

        <!-- 2. 宠物档案 -->
        <div v-if="page === 'pets'">
          <div v-if="petSubView === 'list'">
            <form class="filters" @submit.prevent="loadPets">
              <label class="field">宠物姓名
                <input v-model="petQuery.name" placeholder="输入宠物名字或编号" />
              </label>
              <label class="field">种类
                <select v-model="petQuery.kind" @change="loadPets">
                  <option value="">全部种类</option>
                  <option value="cat">猫</option>
                  <option value="dog">狗</option>
                </select>
              </label>
              <label class="field">领养状态
                <select v-model="petQuery.status" @change="loadPets">
                  <option value="">全部状态</option>
                  <option value="待领养">待领养</option>
                  <option value="已领养">已领养</option>
                </select>
              </label>
              <label class="field">领养协议
                <select v-model="petQuery.hasAgreement" @change="loadPets">
                  <option value="">全部</option>
                  <option value="yes">已上传</option>
                  <option value="no">未上传</option>
                </select>
              </label>
              <button class="btn primary">查询</button>
              <button type="button" class="btn" @click="resetPetQuery">重置</button>
            </form>
            <div class="between" style="margin:8px 0 14px">
              <span class="label">共 {{ pets.length }} 只宠物（导出为 ZIP 压缩包：含多 Sheet 档案表格及全部宠物图片）</span>
              <button class="btn primary" @click="toggleExportMode">{{ exportMode ? '取消选择' : '全部导出' }}</button>
            </div>
            <div v-if="exportMode" class="panel between">
              <label><input type="checkbox" :checked="selectedPetIds.length === pets.length && pets.length > 0" @change="toggleSelectAllPets" /> 全选当前结果</label>
              <span>已选 {{ selectedPetIds.length }} 只</span>
              <button class="btn primary" @click="exportPets(selectedPetIds)">确认并导出压缩包</button>
            </div>
            <table>
              <thead>
                <tr>
                  <th v-if="exportMode">选择</th>
                  <th>宠物图片</th>
                  <th>编号 / 名字</th>
                  <th>种类</th>
                  <th>品种</th>
                  <th>领养状态</th>
                  <th>领养协议</th>
                  <th>公开情况</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in pagedPets" :key="p.id">
                  <td v-if="exportMode"><input type="checkbox" :value="p.id" v-model="selectedPetIds" /></td>
                  <td>
                    <img
                      v-if="p.coverUrl || (p.photos && p.photos.length)"
                      :src="p.coverUrl || p.photos[0]"
                      :alt="p.name"
                      class="pet-table-thumb"
                      @click="previewPetPhoto(p.coverUrl || p.photos[0], p.name)"
                    />
                    <div v-else class="pet-table-thumb-empty">暂无图</div>
                  </td>
                  <td>{{ p.petCode }} / {{ p.name }}</td>
                  <td>{{ p.kind === 'cat' ? '猫' : '狗' }}</td>
                  <td>{{ p.breed || '—' }}</td>
                  <td>{{ p.adoptionStatus }}</td>
                  <td>
                    <span v-if="p.agreements && p.agreements.length" class="badge">已上传 {{ p.agreements.length }} 份</span>
                    <span v-else class="label">未上传</span>
                  </td>
                  <td>{{ p.visibility }}</td>
                  <td>
                    <div class="actionbuttons">
                      <button class="btn" @click="openPetPreview(p)">预览</button>
                      <button class="btn" @click="openPetEdit(p)">编辑档案</button>
                      <button class="btn" @click="togglePetVisibility(p)">{{ p.visibility === '已发布' ? '下架' : '重新发布' }}</button>
                      <button class="btn" @click="exportPets([p.id])">导出</button>
                    </div>
                  </td>
                </tr>
                <tr v-if="!pets.length">
                  <td :colspan="exportMode ? 9 : 8" style="text-align:center;padding:28px" class="label">没有符合筛选条件的宠物档案。</td>
                </tr>
              </tbody>
            </table>
            <div class="pagination-bar">
              <div class="pagination-info">
                <span>本页 <strong>{{ pagedPets.length }}</strong> 条，共 <strong>{{ pets.length }}</strong> 条</span>
                <label>每页
                  <select class="pagination-size" v-model.number="petPageSize" @change="petPage = 1">
                    <option :value="5">5 条</option>
                    <option :value="10">10 条</option>
                    <option :value="20">20 条</option>
                    <option :value="50">50 条</option>
                  </select>
                </label>
              </div>
              <div class="pagination-controls">
                <button class="btn" :disabled="petPage <= 1" @click="petPage--">上一页</button>
                <span class="pagination-page-num">第 {{ petPage }} / {{ petTotalPages }} 页</span>
                <button class="btn" :disabled="petPage >= petTotalPages" @click="petPage++">下一页</button>
              </div>
            </div>
          </div>

          <div v-else-if="petSubView === 'preview' && activePet">
            <div class="between">
              <button class="btn" @click="petSubView = 'list'">返回宠物档案列表</button>
              <button class="btn primary" @click="openPetEdit(activePet)">编辑宠物档案</button>
            </div>
            <div class="banner-preview">♥ {{ bannerText }}</div>
            <div class="panel">
              <div class="between">
                <div>
                  <h2>{{ activePet.name }} <small class="label">{{ activePet.petCode }} / 档案预览</small></h2>
                  <p class="label">{{ activePet.kind === 'cat' ? '猫' : '狗' }} · 品种：{{ activePet.breed || '未填写' }} · {{ activePet.sex }} · {{ activePet.age }} · {{ activePet.adoptionStatus }} · {{ activePet.visibility }}</p>
                </div>
                <div class="row" style="gap:8px">
                  <span class="label" style="margin:0">宠物状态：</span>
                  <button
                    class="btn"
                    :class="{ primary: activePet.adoptionStatus === '待领养' }"
                    :disabled="activePet.adoptionStatus === '待领养'"
                    @click="changePetStatus(activePet, '待领养')"
                  >设为待领养</button>
                  <button
                    class="btn"
                    :class="{ primary: activePet.adoptionStatus === '已领养' }"
                    :disabled="activePet.adoptionStatus === '已领养'"
                    @click="changePetStatus(activePet, '已领养')"
                  >设为已领养</button>
                </div>
              </div>
              <p style="margin-top:10px"><strong>性格介绍：</strong>{{ activePet.desc }}</p>
              <p style="margin-top:6px"><strong>健康情况：</strong>{{ activePet.health }}</p>
              <p style="margin-top:6px"><strong>疫苗 / 驱虫 / 绝育：</strong>{{ activePet.care }}</p>
              <p style="margin-top:6px"><strong>救助经历：</strong>{{ activePet.story || '—' }}</p>
              <p style="margin-top:6px"><strong>领养要求：</strong>{{ activePet.requirements }}</p>
              <div style="margin-top:14px;padding-top:12px;border-top:1px solid #e0dfd6">
                <strong>宠物图片（{{ getPetPhotos(activePet).length }} 张）：</strong>
                <div v-if="getPetPhotos(activePet).length" class="pet-photo-gallery">
                  <div v-for="(imgUrl, idx) in getPetPhotos(activePet)" :key="imgUrl + idx" class="pet-photo-card">
                    <span v-if="imgUrl === (activePet.coverUrl || getPetPhotos(activePet)[0])" class="pet-photo-cover-tag">封面</span>
                    <img :src="imgUrl" :alt="activePet.name + '图片' + (idx + 1)" @click="previewPetPhoto(imgUrl, `${activePet.name}图片${idx + 1}`)" />
                  </div>
                </div>
                <p v-else class="label">暂未上传宠物图片，可点击右上角「编辑宠物档案」补充上传。</p>
              </div>
            </div>

            <div class="panel">
              <div class="between" style="margin-bottom:10px">
                <div>
                  <h3>领养协议（与领养申请实时同步）</h3>
                  <p class="label">同一只宠物仅可被领养一次；管理员可在宠物档案或领养申请任意一处上传、预览或删除协议。</p>
                </div>
                <span class="badge">{{ (activePet.agreements && activePet.agreements.length) ? `已上传 ${activePet.agreements.length} 份` : '未上传协议' }}</span>
              </div>
              <input type="file" accept=".pdf,.jpg,.jpeg,.png" @change="uploadPetAgreement" style="margin:6px 0 12px" />
              <div v-if="activePet.agreements && activePet.agreements.length">
                <div v-for="f in activePet.agreements" :key="f.id" class="between" style="padding:10px 12px;border:1px solid #d5d3c9;border-radius:6px;margin-bottom:8px;background:#faf9f5">
                  <div>
                    <strong>📄 {{ f.name }}</strong>
                    <div class="label" style="margin:2px 0 0">版本 v{{ f.version }} · 上传人：{{ f.uploadedBy }} · {{ f.uploadedAt }}</div>
                  </div>
                  <div class="actionbuttons">
                    <button class="btn" @click="previewAgreementFile(f)">预览协议</button>
                    <button class="btn" @click="deletePetAgreement(activePet.id, f.id)">删除</button>
                  </div>
                </div>
              </div>
              <p v-else class="label">当前尚未上传领养协议。</p>
            </div>
            <div class="panel">
              <div class="between" style="margin-bottom:12px">
                <h3>近况与领养记录</h3>
                <small class="label">按时间倒序</small>
              </div>
              <article v-for="t in (activePet.timeline || [])" :key="t.id" class="timelineEntry">
                <small class="label">{{ t.time }}</small>
                <h4 style="margin:3px 0;font-weight:500">{{ t.kind }} <small class="label">· {{ t.by }}</small></h4>
                <p v-if="t.text">{{ t.text }}</p>
                <div v-if="getTimelineImages(t).length" class="timeline-media-grid">
                  <img
                    v-for="img in getTimelineImages(t)"
                    :key="img.url"
                    :src="img.url"
                    :alt="img.name || '近况照片'"
                    class="timeline-photo-thumb"
                    @click="previewImageUrl = img.url"
                  />
                </div>
                <div v-for="vid in getTimelineVideos(t)" :key="vid.url" class="timeline-video-card">
                  <div class="between" style="margin-bottom:6px">
                    <small class="label" style="margin:0">{{ vid.name || '近况视频' }}</small>
                    <span class="badge">▶ 视频</span>
                  </div>
                  <video controls playsinline preload="metadata" :src="vid.url"></video>
                </div>
              </article>
              <p v-if="!(activePet.timeline && activePet.timeline.length)" class="label">暂无近况记录。</p>
            </div>
          </div>

          <div v-else-if="petSubView === 'edit' && activePet">
            <button class="btn" @click="petSubView = 'list'">返回宠物档案列表</button>
            <form class="panel" style="max-width:620px" @submit.prevent="savePetEdit">
              <h3 style="margin-bottom:12px">编辑 {{ activePet.name }} 的档案</h3>
              <label class="field">名字 *<input v-model="editPetForm.name" required /></label>
              <label class="field">种类<select v-model="editPetForm.kind"><option value="cat">猫</option><option value="dog">狗</option></select></label>
              <label class="field">品种<input v-model="editPetForm.breed" placeholder="例如：中华田园狸花猫 / 橘猫 / 柯基犬" /></label>
              <label class="field">性别<input v-model="editPetForm.sex" /></label>
              <label class="field">年龄<input v-model="editPetForm.age" /></label>
              <label class="field">性格介绍<textarea v-model="editPetForm.desc"></textarea></label>
              <label class="field">健康情况<textarea v-model="editPetForm.health"></textarea></label>
              <label class="field">疫苗/驱虫/绝育<textarea v-model="editPetForm.care"></textarea></label>
              <label class="field">救助经历<textarea v-model="editPetForm.story"></textarea></label>
              <label class="field">领养要求<textarea v-model="editPetForm.requirements"></textarea></label>
                            <div class="field">
                <span>宠物图片（可上传多张，支持设为封面或删除）</span>
                <div style="margin-top:8px">
                  <input type="file" accept=".jpg,.jpeg,.png,.webp" multiple @change="uploadEditPetPhotos" />
                </div>
                <div v-if="editPetForm.photos && editPetForm.photos.length" class="pet-photo-gallery">
                  <div v-for="(imgUrl, idx) in editPetForm.photos" :key="imgUrl + idx" class="pet-photo-card">
                    <span v-if="imgUrl === editPetForm.coverUrl" class="pet-photo-cover-tag">封面</span>
                    <img :src="imgUrl" :alt="'宠物图片' + (idx + 1)" @click="previewPetPhoto(imgUrl, `宠物图片${idx + 1}`)" />
                    <div class="pet-photo-actions">
                      <button type="button" class="btn" :disabled="imgUrl === editPetForm.coverUrl" @click="setEditPetCover(imgUrl)">设封面</button>
                      <button type="button" class="btn" @click="removeEditPetPhoto(idx)">删除</button>
                    </div>
                  </div>
                </div>
                <p v-else class="label">暂无图片，请选择本地图片上传。</p>
              </div>
              <label class="field">宠物状态（待领养 / 已领养）
                <select v-model="editPetForm.adoptionStatus">
                  <option value="待领养">待领养</option>
                  <option value="已领养">已领养</option>
                </select>
              </label>
              <p class="label">说明：已领养宠物若存在原领养协议，须先在档案预览或申请详情中删除原协议后才可改为待领养。</p>
              <button class="btn primary">保存档案</button>
            </form>
          </div>
        </div>

        <!-- 3. 领养申请 -->
        <div v-if="page === 'requests'">
          <div v-if="!activeApp">
            <div class="filters">
              <label class="field">申请状态
                <select v-model="appStatusFilter" @change="loadApps">
                  <option value="">全部</option>
                  <option>待审核</option><option>沟通中</option><option>已通过</option><option>未通过</option><option>已完成</option>
                </select>
              </label>
            </div>
            <table>
              <thead>
                <tr><th>用户ID</th><th>OpenID</th><th>昵称</th><th>电话</th><th>性别</th><th>宠物</th><th>状态</th><th>操作</th></tr>
              </thead>
              <tbody>
                <tr v-for="a in pagedApps" :key="a.id">
                  <td>{{ a.userId }}</td><td>{{ a.userOpenid }}</td><td>{{ a.adopterNickname }}</td>
                  <td>{{ a.phone }}</td><td>{{ a.sex }}</td><td>{{ a.petName }}</td><td>{{ a.status }}</td>
                  <td>
                    <div class="actionbuttons">
                      <button class="btn" @click="openAppDetail(a, 'top')">详情</button>
                      <button class="btn" @click="openAppDetail(a, 'agreement')">上传协议</button>
                      <button class="btn" @click="openAppDetail(a, 'audit')">审核</button>
                      <button class="btn" @click="openAppDetail(a, 'notes')">备注</button>
                    </div>
                  </td>
                </tr>
                <tr v-if="!applications.length">
                  <td colspan="8" style="text-align:center;padding:28px" class="label">暂无符合条件的领养申请。</td>
                </tr>
              </tbody>
            </table>
            <div class="pagination-bar">
              <div class="pagination-info">
                <span>本页 <strong>{{ pagedApps.length }}</strong> 条，共 <strong>{{ applications.length }}</strong> 条</span>
                <label>每页
                  <select class="pagination-size" v-model.number="appPageSize" @change="appPage = 1">
                    <option :value="5">5 条</option>
                    <option :value="10">10 条</option>
                    <option :value="20">20 条</option>
                    <option :value="50">50 条</option>
                  </select>
                </label>
              </div>
              <div class="pagination-controls">
                <button class="btn" :disabled="appPage <= 1" @click="appPage--">上一页</button>
                <span class="pagination-page-num">第 {{ appPage }} / {{ appTotalPages }} 页</span>
                <button class="btn" :disabled="appPage >= appTotalPages" @click="appPage++">下一页</button>
              </div>
            </div>
          </div>

          <div v-else>
            <button class="btn" @click="activeApp = null; loadApps()">返回申请列表</button>
            <div class="between" style="margin:16px 0">
              <h2>{{ activeApp.petName }}的领养申请</h2>
              <span class="badge">{{ activeApp.status }}</span>
            </div>
            <div class="dashcols">
              <div class="panel">
                <h3>申请人完整资料（18项字段）</h3>
                <p class="label">用户ID：{{ activeApp.userId }} / OpenID：{{ activeApp.userOpenid }}</p>
                <table>
                  <tbody>
                    <tr><td>意向宠物</td><td>{{ activeApp.petName }}</td></tr>
                    <tr><td>真实姓名</td><td>{{ activeApp.realName }}</td></tr>
                    <tr><td>领养人昵称</td><td>{{ activeApp.adopterNickname }}</td></tr>
                    <tr><td>性别</td><td>{{ activeApp.sex }}</td></tr>
                    <tr><td>联系电话</td><td>{{ activeApp.phone }}</td></tr>
                    <tr><td>微信号</td><td>{{ activeApp.wechat || '未填写' }}</td></tr>
                    <tr><td>居住城市及区县</td><td>{{ activeApp.cityDistrict }}</td></tr>
                    <tr><td>工作情况与地点</td><td>{{ activeApp.workInfo }}</td></tr>
                    <tr><td>是否有自有房产</td><td>{{ activeApp.hasOwnHouse }}</td></tr>
                    <tr><td>当前居住形式</td><td>{{ activeApp.housingType }}</td></tr>
                    <tr><td>租住是否允许养宠</td><td>{{ activeApp.landlordAllowsPet || '—' }}</td></tr>
                    <tr><td>同住人员是否同意</td><td>{{ activeApp.roommateConsent }}</td></tr>
                    <tr><td>猫狗饲养经历</td><td>{{ activeApp.petExperience }}</td></tr>
                    <tr><td>当前宠物情况</td><td>{{ activeApp.currentPets }}</td></tr>
                    <tr><td>日常照护安排</td><td>{{ activeApp.dailyCarePlan }}</td></tr>
                    <tr><td>领养原因</td><td>{{ activeApp.reason }}</td></tr>
                    <tr><td>接受按月视频回访</td><td>{{ activeApp.acceptVideoVisit ? '已同意每月现场10秒人宠同框' : '未同意' }}</td></tr>
                    <tr><td>其他说明</td><td>{{ activeApp.extraNote || '未填写' }}</td></tr>
                  </tbody>
                </table>
              </div>
              <div>
                <div id="sec-agreement" class="panel">
                  <h3>领养协议（与宠物档案实时同步，可先上传或后补）</h3>
                  <input type="file" accept=".pdf,.jpg,.jpeg,.png" @change="uploadAgreement" style="margin:10px 0" />
                  <div v-for="f in activeApp.agreements" :key="f.id" class="between" style="padding:8px 10px;border:1px solid #d5d3c9;border-radius:6px;margin-bottom:8px;background:#faf9f5">
                    <div>
                      <div style="font-size:13px">📄 {{ f.name }}</div>
                      <small class="label">v{{ f.version }} · {{ f.uploadedAt }}</small>
                    </div>
                    <div class="actionbuttons">
                      <button class="btn" @click="previewAgreementFile(f)">预览协议</button>
                      <button class="btn" @click="deleteAppAgreement(activeApp.id, f.id)">删除</button>
                    </div>
                  </div>
                  <p v-if="!activeApp.agreements.length" class="label">暂未上传，不影响审核通过。</p>
                </div>
                <div id="sec-audit" class="panel">
                  <h3>审核处理</h3>
                  <label class="field">审核意见<textarea ref="auditInputRef" v-model="auditReason" placeholder="拒绝时必填原因"></textarea></label>
                  <div class="actionbuttons">
                    <button class="btn" :disabled="activeApp.status === '已完成'" @click="auditApp(false)">拒绝申请</button>
                    <button class="btn primary" :disabled="activeApp.status === '已完成'" @click="auditApp(true)">通过申请</button>
                  </div>
                </div>
                <div v-if="activeApp.status === '已通过'" class="panel">
                  <h3>实际交接完成后</h3>
                  <label class="field">实际领养日期<input type="date" v-model="adoptionDate" /></label>
                  <button class="btn primary" @click="confirmAdoption">确认交接并启动12期回访</button>
                </div>
              </div>
            </div>
            <div id="sec-notes" class="panel">
              <h3>内部备注（仅管理人员可见）</h3>
              <label class="field"><textarea ref="noteInputRef" v-model="newNoteText" placeholder="记录沟通情况，自动记录北京时间"></textarea></label>
              <button class="btn primary" @click="addAppNote">保存备注</button>
              <div v-for="n in activeApp.notes" :key="n.id" class="panel" style="margin-top:10px">
                <small class="label">{{ n.time }} · {{ n.by }}</small>
                <p style="white-space:pre-wrap">{{ n.text }}</p>
              </div>
            </div>
          </div>
        </div>

        <!-- 4. 视频回访（含12期日历） -->
        <div v-if="page === 'reviews'">
          <div v-if="!visitCalendar">
            <form class="filters" @submit.prevent="queryVisits">
              <label class="field">提交开始日期<input type="date" v-model="visitQuery.from" /></label>
              <label class="field">提交结束日期<input type="date" v-model="visitQuery.to" /></label>
              <label class="field">宠物姓名<input v-model="visitQuery.petName" placeholder="输入宠物姓名" /></label>
              <label class="field">状态
                <select v-model="visitQuery.status">
                  <option value="">全部状态</option>
                  <option>待提交</option><option>待审核</option><option>已通过</option><option>已退回</option><option>逾期未提交</option>
                </select>
              </label>
              <button class="btn primary">查询</button>
              <button type="button" class="btn" @click="resetVisitQuery">重置</button>
            </form>
            <p class="label">时间按视频提交日期查询（北京时间），共 {{ visits.length }} 条</p>
            <table>
              <thead>
                <tr><th>宠物</th><th>领养人</th><th>周期</th><th>提交日期</th><th>状态</th><th>操作</th></tr>
              </thead>
              <tbody>
                <tr v-for="v in pagedVisits" :key="v.id">
                  <td>{{ v.petName }}</td><td>{{ v.adopterName }}</td><td>{{ v.periodLabel }}</td>
                  <td>{{ v.submittedDate || '—' }}</td><td>{{ v.status }}</td>
                  <td><button class="btn" @click="openVisitCalendar(v.adoptionId)">查看视频详情</button></td>
                </tr>
                <tr v-if="!visits.length">
                  <td colspan="6" style="text-align:center;padding:28px" class="label">没有符合筛选条件的回访记录。</td>
                </tr>
              </tbody>
            </table>
            <div class="pagination-bar">
              <div class="pagination-info">
                <span>本页 <strong>{{ pagedVisits.length }}</strong> 条，共 <strong>{{ visits.length }}</strong> 条</span>
                <label>每页
                  <select class="pagination-size" v-model.number="visitPageSize" @change="visitPage = 1">
                    <option :value="5">5 条</option>
                    <option :value="10">10 条</option>
                    <option :value="20">20 条</option>
                    <option :value="50">50 条</option>
                  </select>
                </label>
              </div>
              <div class="pagination-controls">
                <button class="btn" :disabled="visitPage <= 1" @click="visitPage--">上一页</button>
                <span class="pagination-page-num">第 {{ visitPage }} / {{ visitTotalPages }} 页</span>
                <button class="btn" :disabled="visitPage >= visitTotalPages" @click="visitPage++">下一页</button>
              </div>
            </div>
          </div>

          <div v-else>
            <div class="between">
              <button class="btn" @click="visitCalendar = null; loadVisits()">返回回访列表（保留筛选）</button>
              <span class="badge">当前月：第{{ visitCalendar.currentPeriodNum }}期</span>
            </div>
            <h2 style="margin:14px 0 6px">{{ visitCalendar.petName }} · 12期月度视频回访</h2>
            <p class="label">领养人：{{ visitCalendar.adoption.adopterNickname }} / 领养日期：{{ visitCalendar.adoption.adoptionDate }}</p>
            <div class="panel">
              <h3>12期回访日历（默认显示当前月及上传状态）</h3>
              <div class="admin-calendar-grid">
                <button
                  v-for="t in visitCalendar.tasks"
                  :key="t.id"
                  class="cal-cell"
                  :class="{ 'is-current': t.periodNum === visitCalendar.currentPeriodNum, 'is-selected': t.periodNum === selectedPeriodNum }"
                  @click="selectedPeriodNum = t.periodNum"
                >
                  <div class="between" style="width:100%">
                    <strong>第{{ t.periodNum }}期</strong>
                    <span v-if="t.periodNum === visitCalendar.currentPeriodNum" class="cal-nowtag">当前月</span>
                  </div>
                  <span class="label" style="margin:0;font-size:11px">{{ t.startDate.slice(5) }}~{{ t.endDate.slice(5) }}</span>
                  <span class="cal-status">{{ t.status }}</span>
                </button>
              </div>
            </div>

            <div v-if="selectedPeriodTask" class="panel">
              <div class="between">
                <h3>第{{ selectedPeriodTask.periodNum }}期（{{ selectedPeriodTask.startDate }} 至 {{ selectedPeriodTask.endDate }}）</h3>
                <span class="badge">{{ selectedPeriodTask.status }}</span>
              </div>
              <div v-if="selectedPeriodTask.submissions.length" class="dashcols" style="margin-top:14px">
                <div>
                  <p class="label">最近提交时间：{{ latestSub.submittedAt }}</p>
                  <video v-if="latestSub.videoUrl" controls :src="latestSub.videoUrl" style="width:100%;max-height:320px;border-radius:8px"></video>
                  <div v-else class="panel" style="text-align:center;padding:40px 10px">10秒人宠同框回访视频（演示占位）</div>
                </div>
                <div>
                  <div v-if="selectedPeriodTask.status === '待审核'">
                    <label class="field">审核意见<textarea v-model="videoAuditReason" placeholder="退回重拍时必填原因"></textarea></label>
                    <div class="actionbuttons">
                      <button class="btn" @click="auditVideo(false)">退回重拍</button>
                      <button class="btn primary" @click="auditVideo(true)">审核通过</button>
                    </div>
                  </div>
                  <div v-else>
                    <p><strong>审核状态：</strong>{{ selectedPeriodTask.status }}</p>
                    <p class="label">审核意见：{{ latestSub.reason || '无' }}</p>
                  </div>
                  <div v-if="historicalSubs.length" style="margin-top:16px;padding-top:12px;border-top:1px solid #d5d3c9">
                    <p class="label">历史提交记录（已退回重拍）</p>
                    <p v-for="h in historicalSubs" :key="h.id" class="label">{{ h.submittedAt }} · {{ h.status }} · 原因：{{ h.reason }}</p>
                  </div>
                </div>
              </div>
              <p v-else class="label" style="margin-top:12px">当前状态：{{ selectedPeriodTask.status }}（尚无上传视频，不提供审核通过或退回按钮）。</p>
            </div>
          </div>
        </div>

        <!-- 5. 系统设置（上下堆叠布局） -->
        <div v-if="page === 'settings'">
          <section class="panel">
            <h3>管理账号</h3>
            <p class="label">登录账号只读。重置密码与撤销管理权限分别操作。</p>
            <table>
              <thead><tr><th>用户ID / 昵称</th><th>登录账号</th><th>操作</th></tr></thead>
              <tbody>
                <tr v-for="m in managers" :key="m.id">
                  <td>{{ m.id }} / {{ m.nickname }}</td>
                  <td>{{ m.loginAccount }}</td>
                  <td>
                    <div class="actionbuttons">
                      <button class="btn" @click="openResetModal(m)">重置密码</button>
                      <button class="btn" @click="revokeTarget = m">撤销管理权限</button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
            <h3 style="margin-top:20px">新增管理账号</h3>
            <form class="row" style="margin-top:10px" @submit.prevent="findUserById">
              <input v-model="searchUid" placeholder="输入用户ID，如 U100002" style="padding:8px 10px;border:1px solid #bbb;border-radius:6px" />
              <button class="btn">查找并核对用户</button>
            </form>
            <div v-if="foundUser" class="panel">
              <p>{{ foundUser.nickname }}（ID: {{ foundUser.id }} / OpenID: {{ foundUser.openid }}）</p>
              <div class="row" style="margin-top:10px">
                <input v-model="grantForm.loginAccount" placeholder="设置登录账号" style="padding:8px;border:1px solid #bbb;border-radius:6px" />
                <input v-model="grantForm.password" type="password" placeholder="设置密码(至少8位)" style="padding:8px;border:1px solid #bbb;border-radius:6px" />
                <button class="btn primary" @click="grantManager">授予管理权限</button>
              </div>
            </div>
          </section>

          <section class="panel">
            <h3>小程序置顶文案</h3>
            <label class="field">首页及详情横幅文案<input v-model="bannerText" /></label>
            <button class="btn primary" @click="saveBanner">保存并同步小程序</button>
          </section>
        </div>
      </section>
    </div>
  </div>

  <!-- 重置密码独立弹窗 -->
  <div v-if="resetTarget" class="dialogback">
    <div class="dialog">
      <button class="dialogclose" aria-label="关闭弹窗" @click="resetTarget = null">×</button>
      <h3>重置密码</h3>
      <p class="label" style="margin-top:10px">登录账号（只读）：<strong>{{ resetTarget.loginAccount }}</strong></p>
      <label class="field">新密码（至少8位）<input v-model="newPassword" type="password" /></label>
      <div class="between" style="margin-top:16px">
        <button class="btn" @click="resetTarget = null">取消</button>
        <button class="btn primary" @click="doResetPassword">确认重置</button>
      </div>
    </div>
  </div>

  <!-- 撤销管理权限独立弹窗 -->
  <div v-if="revokeTarget" class="dialogback">
    <div class="dialog">
      <button class="dialogclose" aria-label="关闭弹窗" @click="revokeTarget = null">×</button>
      <h3>撤销管理权限</h3>
      <p style="margin:14px 0">确认撤销 {{ revokeTarget.nickname }}（{{ revokeTarget.loginAccount }}）的管理权限？</p>
      <p class="label">撤权后小程序与网页后台管理权限立即失效，普通用户资料与历史业务记录保留。</p>
      <div class="between" style="margin-top:16px">
        <button class="btn" @click="revokeTarget = null">取消</button>
        <button class="btn primary" @click="doRevokeManager">确认撤销</button>
      </div>
    </div>
  </div>

  <!-- 图片 / 领养协议预览弹窗 -->
  <div v-if="previewImageUrl" class="dialogback" @click.self="closeFilePreview">
    <div class="dialog" style="max-width:740px">
      <button class="dialogclose" aria-label="关闭预览" @click="closeFilePreview">×</button>
      <h3 style="margin-bottom:14px">{{ previewTitle || '文件预览' }}</h3>
      <iframe v-if="isPreviewPdf" :src="previewImageUrl" style="width:100%;height:70vh;border:1px solid #ccc;border-radius:6px"></iframe>
      <img v-else :src="previewImageUrl" alt="文件预览" style="width:100%;max-height:72vh;object-fit:contain;border-radius:6px" />
    </div>
  </div>

  <!-- 通用自用确认 / 提示弹窗（替代浏览器原生 alert / confirm） -->
  <div v-if="confirmDialog" class="dialogback" @click.self="resolveConfirmDialog(false)">
    <div class="dialog" role="dialog" aria-modal="true" :aria-label="confirmDialog.title">
      <button class="dialogclose" aria-label="关闭弹窗" @click="resolveConfirmDialog(false)">×</button>
      <h3>{{ confirmDialog.title }}</h3>
      <p class="dialog-msg">{{ confirmDialog.message }}</p>
      <div class="between" style="margin-top:18px" v-if="confirmDialog.showCancel">
        <button class="btn" @click="resolveConfirmDialog(false)">{{ confirmDialog.cancelText || '取消' }}</button>
        <button class="btn primary" @click="resolveConfirmDialog(true)">{{ confirmDialog.confirmText || '确认' }}</button>
      </div>
      <div style="text-align:right;margin-top:18px" v-else>
        <button class="btn primary" @click="resolveConfirmDialog(true)">{{ confirmDialog.confirmText || '我知道了' }}</button>
      </div>
    </div>
  </div>

  <div v-if="toastMsg" class="toast">{{ toastMsg }}</div>
</template>

<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted } from 'vue';
import { request, setToken, getToken } from './api';

const menus = [
  { key: 'overview', label: '工作台' },
  { key: 'pets', label: '宠物档案' },
  { key: 'requests', label: '领养申请' },
  { key: 'reviews', label: '视频回访' },
  { key: 'settings', label: '系统设置' }
];

const user = ref(null);
const loginForm = ref({ loginAccount: 'lin', password: '' });
const page = ref('overview');
const toastMsg = ref('');

const overview = ref({ stats: {}, todos: [], diary: [] });
const pets = ref([]);
const petQuery = ref({ name: '', kind: '', status: '', hasAgreement: '' });
const petSubView = ref('list');
const activePet = ref(null);
const editPetForm = ref({});
const exportMode = ref(false);
const selectedPetIds = ref([]);

const applications = ref([]);
const appStatusFilter = ref('');
const activeApp = ref(null);
const auditReason = ref('');
const adoptionDate = ref('');
const newNoteText = ref('');
const auditInputRef = ref(null);
const noteInputRef = ref(null);

const visits = ref([]);
const visitQuery = ref({ from: '', to: '', petName: '', status: '' });
const visitCalendar = ref(null);
const selectedPeriodNum = ref(1);
const videoAuditReason = ref('');

const managers = ref([]);
const bannerText = ref('');
const searchUid = ref('');
const foundUser = ref(null);
const grantForm = ref({ loginAccount: '', password: '' });
const resetTarget = ref(null);
const revokeTarget = ref(null);
const newPassword = ref('');
const petPage = ref(1);
const petPageSize = ref(10);
const appPage = ref(1);
const appPageSize = ref(10);
const visitPage = ref(1);
const visitPageSize = ref(10);

const petTotalPages = computed(() => Math.max(1, Math.ceil(pets.value.length / petPageSize.value)));
const pagedPets = computed(() => {
  const start = (petPage.value - 1) * petPageSize.value;
  return pets.value.slice(start, start + petPageSize.value);
});

const appTotalPages = computed(() => Math.max(1, Math.ceil(applications.value.length / appPageSize.value)));
const pagedApps = computed(() => {
  const start = (appPage.value - 1) * appPageSize.value;
  return applications.value.slice(start, start + appPageSize.value);
});

const visitTotalPages = computed(() => Math.max(1, Math.ceil(visits.value.length / visitPageSize.value)));
const pagedVisits = computed(() => {
  const start = (visitPage.value - 1) * visitPageSize.value;
  return visits.value.slice(start, start + visitPageSize.value);
});

const confirmDialog = ref(null);
function showConfirm(message, title = '操作确认', confirmText = '确认', cancelText = '取消') {
  return new Promise((resolve) => {
    confirmDialog.value = { title, message, showCancel: true, confirmText, cancelText, resolve };
  });
}
function showAlert(message, title = '提示', confirmText = '我知道了') {
  return new Promise((resolve) => {
    confirmDialog.value = { title, message, showCancel: false, confirmText, cancelText: '', resolve };
  });
}
function resolveConfirmDialog(ok) {
  if (!confirmDialog.value) return;
  const done = confirmDialog.value.resolve;
  confirmDialog.value = null;
  if (done) done(ok);
}

const previewImageUrl = ref('');
const previewTitle = ref('');
const isPreviewPdf = computed(() => /\.pdf($|\?)/i.test(previewImageUrl.value));
function closeFilePreview() { previewImageUrl.value = ''; previewTitle.value = ''; }
function previewAgreementFile(f) {
  if (!f || !f.url) return toast('该协议暂无可预览的附件文件');
  previewTitle.value = `领养协议预览 · ${f.name}`;
  previewImageUrl.value = f.url;
}

function isVideoFile(f) {
  return (f.mimetype || '').startsWith('video') || /\.(mp4|mov|webm)$/i.test(f.url || '');
}
function getTimelineImages(t) {
  return (t.files || []).filter(f => f.url && !isVideoFile(f));
}
function getTimelineVideos(t) {
  return (t.files || []).filter(f => f.url && isVideoFile(f));
}

const pageTitle = computed(() => (menus.find(m => m.key === page.value) || {}).label || '');
const selectedPeriodTask = computed(() => visitCalendar.value?.tasks.find(t => t.periodNum === selectedPeriodNum.value));
const latestSub = computed(() => {
  const subs = selectedPeriodTask.value?.submissions || [];
  return subs[subs.length - 1] || {};
});
const historicalSubs = computed(() => {
  const subs = selectedPeriodTask.value?.submissions || [];
  return subs.filter(s => s.historical);
});

function toast(msg) {
  toastMsg.value = msg;
  setTimeout(() => { toastMsg.value = ''; }, 3000);
}
function pad(n) { return String(n || 0).padStart(2, '0'); }

function onKeydown(e) {
  if (e.key === 'Escape') {
    resetTarget.value = null;
    revokeTarget.value = null;
    previewImageUrl.value = '';
    if (confirmDialog.value) resolveConfirmDialog(false);
  }
}

async function doLogin() {
  try {
    const res = await request('/auth/admin-login', { method: 'POST', body: JSON.stringify(loginForm.value) });
    setToken(res.token);
    user.value = res.user;
    await switchPage('overview');
  } catch (e) { toast(e.message); }
}

function logout() {
  setToken('');
  user.value = null;
}

async function switchPage(k) {
  page.value = k;
  petSubView.value = 'list';
  activeApp.value = null;
  visitCalendar.value = null;
  if (k === 'overview') await loadOverview();
  if (k === 'pets') { petPage.value = 1; await loadPets(); }
  if (k === 'requests') { appPage.value = 1; await loadApps(); }
  if (k === 'reviews') { visitPage.value = 1; await loadVisits(); }
  if (k === 'settings') await loadSettings();
}

async function loadOverview() { overview.value = await request('/admin/overview'); }
async function loadPets() {
  const params = new URLSearchParams();
  Object.entries(petQuery.value).forEach(([k, v]) => { if (v && String(v).trim()) params.set(k, String(v).trim()); });
  const qs = params.toString();
  pets.value = await request(`/admin/pets${qs ? '?' + qs : ''}`);
  if (petPage.value > petTotalPages.value) petPage.value = petTotalPages.value;
}
function resetPetQuery() {
  petQuery.value = { name: '', kind: '', status: '', hasAgreement: '' };
  petPage.value = 1;
  loadPets();
}
async function loadApps() {
  const q = appStatusFilter.value ? `?status=${encodeURIComponent(appStatusFilter.value)}` : '';
  applications.value = await request(`/admin/applications${q}`);
  if (appPage.value > appTotalPages.value) appPage.value = appTotalPages.value;
}
async function loadVisits() {
  const params = new URLSearchParams();
  Object.entries(visitQuery.value).forEach(([k, v]) => { if (v) params.set(k, v); });
  visits.value = await request(`/admin/visits?${params.toString()}`);
  if (visitPage.value > visitTotalPages.value) visitPage.value = visitTotalPages.value;
}
async function loadSettings() {
  managers.value = await request('/admin/managers');
  const cfg = await request('/config');
  bannerText.value = cfg.bannerText;
}

function jumpFromStat(type) {
  if (type === 'available' || type === 'adopted') {
    petQuery.value = { name: '', kind: '', status: type === 'available' ? '待领养' : '已领养', hasAgreement: '' };
    switchPage('pets');
  } else if (type === 'applications') {
    appStatusFilter.value = '待审核';
    switchPage('requests');
  } else {
    visitQuery.value = { from: '', to: '', petName: '', status: type === 'reviews' ? '待审核' : '逾期未提交' };
    switchPage('reviews');
  }
}

async function openTodo(t) {
  if (t.type === 'application') {
    await switchPage('requests');
    activeApp.value = applications.value.find(a => a.id === t.refId) || null;
  } else {
    await switchPage('reviews');
    await openVisitCalendar(t.refId);
  }
}

async function openPetPreview(p) {
  const [detail, cfg] = await Promise.all([request(`/admin/pets/${p.id}`), request('/config')]);
  activePet.value = detail;
  bannerText.value = cfg.bannerText;
  petSubView.value = 'preview';
}
function getPetPhotos(p) {
  if (!p) return [];
  const list = [];
  if (p.coverUrl) list.push(p.coverUrl);
  (Array.isArray(p.photos) ? p.photos : []).forEach(u => { if (u && !list.includes(u)) list.push(u); });
  return list;
}
function previewPetPhoto(url, title) {
  if (!url) return;
  previewTitle.value = title || '宠物照片预览';
  previewImageUrl.value = url;
}
function openPetEdit(p) {
  activePet.value = p;
  const photos = getPetPhotos(p);
  editPetForm.value = { ...p, breed: p.breed || '', photos, coverUrl: p.coverUrl || photos[0] || '' };
  petSubView.value = 'edit';
}
async function uploadEditPetPhotos(e) {
  const files = Array.from(e.target.files || []);
  e.target.value = '';
  if (!files.length) return;
  try {
    for (const file of files) {
      const fd = new FormData();
      fd.append('file', file);
      const up = await request('/upload', { method: 'POST', body: fd });
      if (!editPetForm.value.photos) editPetForm.value.photos = [];
      editPetForm.value.photos.push(up.url);
      if (!editPetForm.value.coverUrl) editPetForm.value.coverUrl = up.url;
    }
    toast(`已上传 ${files.length} 张图片，记得点击「保存档案」生效`);
  } catch (err) { toast(err.message); }
}
function setEditPetCover(url) {
  editPetForm.value.coverUrl = url;
}
function removeEditPetPhoto(idx) {
  const removed = editPetForm.value.photos.splice(idx, 1)[0];
  if (editPetForm.value.coverUrl === removed) {
    editPetForm.value.coverUrl = editPetForm.value.photos[0] || '';
  }
}
async function savePetEdit() {
  try {
    const statusChanged = editPetForm.value.adoptionStatus && editPetForm.value.adoptionStatus !== activePet.value.adoptionStatus;
    if (statusChanged) {
      await request(`/admin/pets/${activePet.value.id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ adoptionStatus: editPetForm.value.adoptionStatus })
      });
    }
    const { version, ...rest } = editPetForm.value;
    const payload = statusChanged ? rest : editPetForm.value;
    const updated = await request(`/admin/pets/${activePet.value.id}`, { method: 'PUT', body: JSON.stringify(payload) });
    await openPetPreview(updated);
    await loadPets();
    toast('档案已保存并同步');
  } catch (e) { toast(e.message); }
}

async function changePetStatus(pet, nextStatus) {
  if (pet.adoptionStatus === nextStatus) return;
  if (pet.adoptionStatus === '已领养' && nextStatus === '待领养') {
    if (pet.agreements && pet.agreements.length > 0) {
      await showAlert('该宠物存在已上传的原领养协议，请先删除原领养协议后再修改为「待领养」状态。', '无法修改状态');
      return;
    }
    if (!(await showConfirm(`确认将「${pet.name}」的状态从「已领养」修改为「待领养」？`, '修改宠物状态'))) return;
  } else if (nextStatus === '已领养') {
    if (!(await showConfirm(`确认将「${pet.name}」的状态修改为「已领养」？\n同一只宠物仅可被领养一次。`, '修改宠物状态'))) return;
  }
  try {
    await request(`/admin/pets/${pet.id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ adoptionStatus: nextStatus })
    });
    await openPetPreview(pet);
    await loadPets();
    toast(`宠物状态已修改为「${nextStatus}」`);
  } catch (e) { toast(e.message); }
}

async function uploadPetAgreement(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const fd = new FormData();
    fd.append('file', file);
    const up = await request('/upload', { method: 'POST', body: fd });
    const res = await request(`/admin/pets/${activePet.value.id}/agreements`, {
      method: 'POST',
      body: JSON.stringify({ name: up.name, url: up.url, mimetype: up.mimetype })
    });
    activePet.value.agreements = res.agreements;
    toast('领养协议已上传并同步至领养申请');
    if (activePet.value.adoptionStatus === '待领养') {
      if (await showConfirm('领养协议已上传，是否将该宠物状态自动变为「已领养」？', '状态变更确认', '自动变为已领养', '暂不修改')) {
        await request(`/admin/pets/${activePet.value.id}/status`, {
          method: 'PUT',
          body: JSON.stringify({ adoptionStatus: '已领养' })
        });
        toast('宠物状态已自动变更为「已领养」');
      }
    }
    await openPetPreview(activePet.value);
    await loadPets();
  } catch (err) { toast(err.message); }
}

async function deletePetAgreement(petId, agrId) {
  if (!(await showConfirm('确认删除该领养协议？\n删除后宠物档案与领养申请中的协议记录将同步移除。', '删除领养协议', '确认删除'))) return;
  try {
    const res = await request(`/admin/pets/${petId}/agreements/${agrId}`, { method: 'DELETE' });
    activePet.value.agreements = res.agreements;
    await loadPets();
    toast('领养协议已删除');
  } catch (err) { toast(err.message); }
}
async function togglePetVisibility(p) {
  const next = p.visibility === '已发布' ? '下架' : '已发布';
  if (next === '下架') {
    const tips = [];
    if (p.hasPendingApp) tips.push('有领养意向申请');
    if (p.hasAdoption) tips.push('已有领养人');
    const warn = tips.length ? `该宠物${tips.join('且')}，确认下架？` : `确认下架「${p.name}」？`;
    if (!(await showConfirm(`${warn}\n下架仅隐藏公开档案，不终止已有申请、领养关系或视频回访。`, '确认下架', '确认下架'))) return;
  }
  try {
    await request(`/admin/pets/${p.id}/visibility`, { method: 'POST', body: JSON.stringify({ visibility: next }) });
    await loadPets();
    toast(`已${next}`);
  } catch (e) { toast(e.message); }
}
function toggleExportMode() { exportMode.value = !exportMode.value; selectedPetIds.value = []; }
function toggleSelectAllPets(e) { selectedPetIds.value = e.target.checked ? pets.value.map(p => p.id) : []; }
async function exportPets(ids) {
  if (!ids.length) return toast('请至少选择一只宠物');
  try {
    const blob = await request('/admin/pets/export', { method: 'POST', body: JSON.stringify({ petIds: ids }) });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = '猫的治愈馆_宠物档案.zip'; a.click();
    URL.revokeObjectURL(url);
    toast('导出成功');
  } catch (e) { toast(e.message); }
}

async function openAppDetail(a, section) {
  activeApp.value = a;
  auditReason.value = a.auditReason || '';
  await nextTick();
  if (section === 'agreement') document.getElementById('sec-agreement')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  if (section === 'audit') {
    document.getElementById('sec-audit')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    auditInputRef.value?.focus();
  }
  if (section === 'notes') {
    document.getElementById('sec-notes')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    noteInputRef.value?.focus();
  }
}

async function uploadAgreement(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const fd = new FormData();
    fd.append('file', file);
    const up = await request('/upload', { method: 'POST', body: fd });
    const updated = await request(`/admin/applications/${activeApp.value.id}/agreements`, {
      method: 'POST', body: JSON.stringify({ name: up.name, url: up.url, mimetype: up.mimetype })
    });
    activeApp.value = { ...activeApp.value, ...updated };
    toast('协议已上传并同步至宠物档案');
    if (activeApp.value.petAdoptionStatus === '待领养') {
      if (await showConfirm('领养协议已上传，是否将该宠物状态自动变为「已领养」？', '状态变更确认', '自动变为已领养', '暂不修改')) {
        await request(`/admin/pets/${activeApp.value.petId}/status`, {
          method: 'PUT',
          body: JSON.stringify({ adoptionStatus: '已领养', userId: activeApp.value.userId, adopterNickname: activeApp.value.adopterNickname })
        });
        activeApp.value.petAdoptionStatus = '已领养';
        toast('宠物状态已自动变更为「已领养」');
      }
    }
  } catch (err) { toast(err.message); }
}

async function deleteAppAgreement(appId, agrId) {
  if (!(await showConfirm('确认删除该领养协议？\n删除后宠物档案与领养申请中的协议记录将同步移除。', '删除领养协议', '确认删除'))) return;
  try {
    const updated = await request(`/admin/applications/${appId}/agreements/${agrId}`, { method: 'DELETE' });
    activeApp.value = { ...activeApp.value, ...updated };
    toast('领养协议已删除');
  } catch (err) { toast(err.message); }
}
async function auditApp(pass) {
  try {
    activeApp.value = await request(`/admin/applications/${activeApp.value.id}/audit`, {
      method: 'POST', body: JSON.stringify({ pass, reason: auditReason.value })
    });
    toast(pass ? '已通过申请' : '已拒绝申请');
  } catch (e) { toast(e.message); }
}
async function confirmAdoption() {
  try {
    await request(`/admin/applications/${activeApp.value.id}/confirm-adoption`, {
      method: 'POST', body: JSON.stringify({ adoptionDate: adoptionDate.value })
    });
    toast('已确认交接并生成12期回访任务');
    activeApp.value = null;
    await loadApps();
  } catch (e) { toast(e.message); }
}
async function addAppNote() {
  if (!newNoteText.value.trim()) return toast('请填写备注内容');
  const note = await request(`/admin/applications/${activeApp.value.id}/notes`, {
    method: 'POST', body: JSON.stringify({ text: newNoteText.value })
  });
  activeApp.value.notes.unshift(note);
  newNoteText.value = '';
  toast('备注已保存');
}

function queryVisits() {
  visitPage.value = 1;
  if (visitQuery.value.from && visitQuery.value.to && visitQuery.value.from > visitQuery.value.to) {
    return toast('开始日期不能晚于结束日期');
  }
  loadVisits();
}
function resetVisitQuery() { visitQuery.value = { from: '', to: '', petName: '', status: '' }; visitPage.value = 1; loadVisits(); }
async function openVisitCalendar(adoptionId) {
  visitCalendar.value = await request(`/admin/visits/calendar/${adoptionId}`);
  selectedPeriodNum.value = visitCalendar.value.currentPeriodNum;
  videoAuditReason.value = '';
}
async function auditVideo(pass) {
  try {
    await request(`/admin/visits/${selectedPeriodTask.value.id}/audit`, {
      method: 'POST', body: JSON.stringify({ pass, reason: videoAuditReason.value })
    });
    toast(pass ? '审核通过，已同步日历与列表' : '已退回重拍，已同步日历与列表');
    await openVisitCalendar(visitCalendar.value.adoption.id);
  } catch (e) { toast(e.message); }
}

async function saveBanner() {
  try {
    await request('/admin/config', { method: 'PUT', body: JSON.stringify({ bannerText: bannerText.value }) });
    toast('文案已保存并同步小程序');
  } catch (e) { toast(e.message); }
}
async function findUserById() {
  try { foundUser.value = await request(`/admin/users/${searchUid.value.trim()}`); }
  catch (e) { foundUser.value = null; toast(e.message); }
}
async function grantManager() {
  try {
    await request('/admin/managers/grant', { method: 'POST', body: JSON.stringify({ userId: foundUser.value.id, ...grantForm.value }) });
    foundUser.value = null; grantForm.value = { loginAccount: '', password: '' };
    await loadSettings();
    toast('已授予管理权限');
  } catch (e) { toast(e.message); }
}
function openResetModal(m) { resetTarget.value = m; newPassword.value = ''; }
async function doResetPassword() {
  try {
    await request(`/admin/managers/${resetTarget.value.id}/reset-password`, { method: 'POST', body: JSON.stringify({ password: newPassword.value }) });
    resetTarget.value = null;
    toast('密码已重置，旧会话已失效');
  } catch (e) { toast(e.message); }
}
async function doRevokeManager() {
  try {
    await request(`/admin/managers/${revokeTarget.value.id}/revoke`, { method: 'POST' });
    revokeTarget.value = null;
    await loadSettings();
    toast('已撤销管理权限');
  } catch (e) { toast(e.message); }
}

onMounted(async () => {
  window.addEventListener('keydown', onKeydown);
  if (getToken()) {
    try {
      const me = await request('/auth/me');
      if (me.isManager) { user.value = me; await switchPage('overview'); }
    } catch { setToken(''); }
  }
});
onUnmounted(() => window.removeEventListener('keydown', onKeydown));
</script>
