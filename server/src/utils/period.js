/**
 * 12期月度回访周期算法（统一北京时间）
 * 第 n 个边界为原始领养日期增加 n 个日历月；当月无对应日期时取月末。
 * 每期自本期边界日 00:00 开始，到下一边界日 00:00 前结束（即前一天）。
 * 每个边界均按原始日期计算，不使用上期月末递推。
 */
function addCalendarMonths(year, monthIndex, day, monthsToAdd) {
  const totalMonths = monthIndex + monthsToAdd;
  const targetYear = year + Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;
  const lastDayOfMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfMonth);
  return new Date(Date.UTC(targetYear, targetMonth, clampedDay));
}

function fmtDate(d) {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function generate12Periods(adoptionDateStr, adoptionId, petId, userId, adopterName, todayStr) {
  const [y, m, d] = adoptionDateStr.split('-').map(Number);
  const tasks = [];
  for (let i = 0; i < 12; i++) {
    const start = addCalendarMonths(y, m - 1, d, i);
    const nextStart = addCalendarMonths(y, m - 1, d, i + 1);
    const end = new Date(nextStart.getTime() - 86400000);
    const startDate = fmtDate(start);
    const endDate = fmtDate(end);

    let status = '未开始';
    if (todayStr > endDate) {
      status = '逾期未提交';
    } else if (todayStr >= startDate && todayStr <= endDate) {
      status = '待提交';
    }

    tasks.push({
      id: `VT-${adoptionId}-P${String(i + 1).padStart(2, '0')}`,
      adoptionId,
      petId,
      userId,
      adopterName,
      periodNum: i + 1,
      periodLabel: `第${i + 1}期`,
      startDate,
      endDate,
      status,
      overdueFlag: status === '逾期未提交',
      submissions: []
    });
  }
  return tasks;
}

module.exports = { generate12Periods, addCalendarMonths, fmtDate };
