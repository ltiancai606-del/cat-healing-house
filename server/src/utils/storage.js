/**
 * 微信云托管对象存储（COS）与本地文件统一适配层
 * - 本地开发：返回 /uploads/... 相对路径
 * - 微信云托管：前端通过 wx.cloud.uploadFile 上传至云存储获得 cloud://... fileID；
 *   对于私有受控文件（领养协议、月度回访视频），服务端鉴权后调用云托管内网免鉴权接口
 *   http://api.weixin.qq.com/tcb/batchdownloadfile 换取短时有效临时下载/播放链接。
 */

function isCloudFileId(url) {
  return typeof url === 'string' && url.startsWith('cloud://');
}

async function resolveCloudTempUrls(fileIds = [], maxAgeSec = 1800) {
  const uniqueIds = [...new Set(fileIds.filter(isCloudFileId))];
  const map = {};
  if (!uniqueIds.length) return map;

  const env = process.env.WX_CLOUD_ENV || '';
  if (!env) {
    // 未配置云环境时原样返回，避免本地报错
    uniqueIds.forEach(id => { map[id] = id; });
    return map;
  }

  try {
    const resp = await fetch('http://api.weixin.qq.com/tcb/batchdownloadfile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        env,
        file_list: uniqueIds.map(fileid => ({ fileid, max_age: maxAgeSec }))
      })
    });
    const data = await resp.json();
    if (data && Array.isArray(data.file_list)) {
      data.file_list.forEach(item => {
        if (item.fileid && item.download_url) {
          map[item.fileid] = item.download_url;
        }
      });
    }
  } catch (err) {
    console.error('[storage] 换取云存储临时链接失败:', err.message);
  }
  return map;
}

module.exports = { isCloudFileId, resolveCloudTempUrls };
