const storage = require('../../utils/storage.js')
const planner = require('../../utils/planner.js')

// 与 pages/detail/detail.js 的 SPEED 保持一致（发布前都改回 1）
const SPEED = 1

const SUBJ_EMOJI = { '语文': '📖', '数学': '🔢', '英语': '🔤', '科学': '🔬', '其他': '📝', '活动': '⏱' }
const SUBJ_KEY = { '语文': 'chinese', '数学': 'math', '英语': 'english', '科学': 'science', '其他': 'other', '活动': 'activity' }

function pad2(n) { return n < 10 ? '0' + n : '' + n }
function fmt(sec) {
  const m = Math.floor(sec / 60), s = sec % 60
  return pad2(m) + ':' + pad2(s)
}
function fmtDuration(mins) {
  if (!mins || mins <= 0) return '0 分钟'
  if (mins < 60) return mins + ' 分钟'
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m === 0 ? h + ' 小时' : h + ' 小时 ' + m + ' 分钟'
}

function workMinutesOf(hw) {
  return (hw.pomodoroPlan || []).filter(s => s.type === 'work').reduce((sum, s) => sum + s.minutes, 0)
}
function doneWorkMinutesOf(hw) {
  return (hw.pomodoroPlan || []).filter(s => s.type === 'work' && s.done).reduce((sum, s) => sum + s.minutes, 0)
}

function enrich(hw, today, active) {
  const works = (hw.pomodoroPlan || []).filter(s => s.type === 'work')
  const doneWorks = works.filter(s => s.done).length
  const totalWorks = works.length
  const progress = totalWorks ? Math.round(doneWorks / totalWorks * 100) : 0
  const diff = planner.dayDiff(today, hw.deadline)
  const overdue = diff < 0 && hw.status !== 'done'
  const dueToday = diff === 0 && hw.status !== 'done'
  const daysLeftLabel = diff > 0 ? '还有 ' + diff + ' 天' : (diff === 0 ? '今日截止' : '已逾期')

  let stateLabel = ''
  let stateClass = ''
  if (hw.status === 'done') {
    let mins = hw.actualMinutes
    if (mins == null) mins = doneWorkMinutesOf(hw)
    const dur = fmtDuration(mins)
    if (mins > 0) {
      stateLabel = '✅ 用时 ' + dur
    } else if (hw.earlyFinishReason) {
      stateLabel = '✅ ' + hw.earlyFinishReason
    } else {
      stateLabel = '✅ 已完成'
    }
    stateClass = 'state-done'
  } else if (hw.status === 'pending_review') {
    stateLabel = '⏳ 番茄都跑完了，等你确认'
    stateClass = 'state-pending-review'
  } else if (active && active.hwId === hw.id) {
    if (active.status === 'running') {
      const remaining = Math.max(0, Math.ceil((active.endsAt - Date.now()) * SPEED / 1000))
      stateLabel = '⏱ 进行中 ' + fmt(remaining)
      stateClass = 'state-running'
    } else {
      stateLabel = '⏸ 暂停 ' + fmt(active.remaining || 0)
      stateClass = 'state-paused'
    }
  } else {
    const remainMin = works.filter(w => !w.done).reduce((sum, w) => sum + w.minutes, 0)
    if (remainMin > 0) {
      stateLabel = '⏳ 剩余约 ' + remainMin + ' 分钟'
      stateClass = 'state-pending'
    }
  }

  const subjEmoji = SUBJ_EMOJI[hw.subject] || '📝'
  const subjKey = SUBJ_KEY[hw.subject] || 'other'
  return Object.assign({}, hw, {
    doneWorks,
    totalWorks,
    progress,
    overdue,
    dueToday,
    daysLeftLabel,
    problems: (hw.problems || []).length,
    stateLabel,
    stateClass,
    subjEmoji,
    subjKey
  })
}

function sortForList(list) {
  return list.slice().sort((a, b) => {
    if (a.status === 'done' && b.status !== 'done') return 1
    if (a.status !== 'done' && b.status === 'done') return -1
    return a.deadline.localeCompare(b.deadline)
  })
}

function createdDateStr(hw) {
  if (!hw.createdAt) return ''
  return planner.toDateStr(new Date(hw.createdAt))
}

function computeStats(list) {
  const map = new Map()
  list.forEach(hw => {
    const key = hw.subjKey
    if (!map.has(key)) {
      map.set(key, {
        subjKey: key,
        subject: hw.subject,
        subjEmoji: hw.subjEmoji,
        count: 0,
        doneCount: 0,
        actualMin: 0,
        plannedMin: 0
      })
    }
    const row = map.get(key)
    row.count++
    if (hw.status === 'done') row.doneCount++
    const actual = hw.actualMinutes != null ? hw.actualMinutes : doneWorkMinutesOf(hw)
    row.actualMin += actual
    const planned = hw.estimatedMinutes != null ? hw.estimatedMinutes : workMinutesOf(hw)
    row.plannedMin += planned
  })
  const rows = Array.from(map.values()).map(r => Object.assign(r, {
    actualLabel: fmtDuration(r.actualMin),
    plannedLabel: fmtDuration(r.plannedMin)
  }))
  rows.sort((a, b) => b.count - a.count)
  const total = rows.reduce((acc, r) => ({
    count: acc.count + r.count,
    doneCount: acc.doneCount + r.doneCount,
    actualMin: acc.actualMin + r.actualMin,
    plannedMin: acc.plannedMin + r.plannedMin
  }), { count: 0, doneCount: 0, actualMin: 0, plannedMin: 0 })
  total.actualLabel = fmtDuration(total.actualMin)
  total.plannedLabel = fmtDuration(total.plannedMin)
  return { rows, total }
}

Page({
  data: {
    mode: 'today',
    today: '',
    dateStart: '',
    dateEnd: '',
    rangePreset: '7',
    todayList: [],
    historyList: [],
    stats: { rows: [], total: { count: 0, doneCount: 0, actualMin: 0, plannedMin: 0, actualLabel: '0 分钟', plannedLabel: '0 分钟' } }
  },

  liveTickHandle: null,

  onLoad() {
    const today = planner.toDateStr(new Date())
    this.setData({
      today,
      dateEnd: today,
      dateStart: planner.addDays(today, -6)
    })
  },

  onShow() {
    const today = planner.toDateStr(new Date())
    if (today !== this.data.today) {
      this.setData({ today })
    }
    this.refresh()
    this.startLiveTick()
  },

  onHide() {
    this.stopLiveTick()
  },

  onUnload() {
    this.stopLiveTick()
  },

  onPullDownRefresh() {
    this.refresh()
    wx.stopPullDownRefresh()
  },

  refresh() {
    const today = this.data.today || planner.toDateStr(new Date())
    const raw = storage.getHomeworks()
    const active = storage.getActiveTimer()
    const enriched = raw.map(hw => enrich(hw, today, active))

    const todayList = sortForList(enriched.filter(hw => createdDateStr(hw) === today))

    const start = this.data.dateStart || '1970-01-01'
    const end = this.data.dateEnd || today
    const inRange = enriched.filter(hw => {
      const d = createdDateStr(hw)
      if (!d) return false
      return d >= start && d <= end
    })
    const historyList = inRange.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    const stats = computeStats(inRange)

    this.setData({ todayList, historyList, stats })
  },

  switchMode(e) {
    const mode = e.currentTarget.dataset.mode
    if (mode === this.data.mode) return
    this.setData({ mode })
    this.startLiveTick()
  },

  onDateStart(e) {
    let start = e.detail.value
    let end = this.data.dateEnd
    if (start > end) end = start
    this.setData({ dateStart: start, dateEnd: end, rangePreset: '' })
    this.refresh()
  },

  onDateEnd(e) {
    let end = e.detail.value
    let start = this.data.dateStart
    if (start && start > end) start = end
    this.setData({ dateStart: start, dateEnd: end, rangePreset: '' })
    this.refresh()
  },

  setRange(e) {
    const range = e.currentTarget.dataset.range
    const today = this.data.today || planner.toDateStr(new Date())
    let dateStart = ''
    let dateEnd = today
    if (range === '7') dateStart = planner.addDays(today, -6)
    else if (range === '30') dateStart = planner.addDays(today, -29)
    else if (range === 'all') dateStart = '1970-01-01'
    this.setData({ dateStart, dateEnd, rangePreset: range })
    this.refresh()
  },

  startLiveTick() {
    this.stopLiveTick()
    const active = storage.getActiveTimer()
    if (!active || active.status !== 'running') return

    this.liveTickHandle = setInterval(() => {
      const cur = storage.getActiveTimer()
      if (!cur || cur.status !== 'running') {
        this.stopLiveTick()
        this.refresh()
        return
      }
      const remaining = Math.max(0, Math.ceil((cur.endsAt - Date.now()) * SPEED / 1000))
      if (remaining <= 0) {
        this.stopLiveTick()
        this.refresh()
        return
      }
      const newLabel = '⏱ 进行中 ' + fmt(remaining)
      const patch = {}
      const tIdx = this.data.todayList.findIndex(h => h.id === cur.hwId)
      if (tIdx >= 0 && this.data.todayList[tIdx].stateLabel !== newLabel) {
        patch['todayList[' + tIdx + '].stateLabel'] = newLabel
      }
      const hIdx = this.data.historyList.findIndex(h => h.id === cur.hwId)
      if (hIdx >= 0 && this.data.historyList[hIdx].stateLabel !== newLabel) {
        patch['historyList[' + hIdx + '].stateLabel'] = newLabel
      }
      if (Object.keys(patch).length) this.setData(patch)
    }, 1000 / SPEED)
  },

  stopLiveTick() {
    if (this.liveTickHandle) {
      clearInterval(this.liveTickHandle)
      this.liveTickHandle = null
    }
  },

  goVoiceInput() {
    wx.navigateTo({ url: '/pages/voice-input/voice-input' })
  },

  goDetail(e) {
    const id = e.currentTarget.dataset.id
    const hw = storage.getHomework(id)
    if (hw && hw.status === 'pending_review') {
      wx.navigateTo({ url: '/pages/review/review?hwId=' + id })
    } else {
      wx.navigateTo({ url: '/pages/detail/detail?id=' + id })
    }
  },

  onLongPress(e) {
    const id = e.currentTarget.dataset.id
    const hw = storage.getHomework(id)
    if (!hw) return
    wx.vibrateShort()
    wx.showModal({
      title: '删除这条计划？',
      content: '"' + hw.title + '"\n删除后无法恢复',
      confirmText: '删除',
      confirmColor: '#ee7563',
      success: r => {
        if (!r.confirm) return
        const active = storage.getActiveTimer()
        if (active && active.hwId === id) storage.clearActiveTimer()
        storage.deleteHomework(id)
        wx.showToast({ title: '已删除', icon: 'success' })
        this.refresh()
      }
    })
  }
})
