const storage = require('../../utils/storage.js')
const planner = require('../../utils/planner.js')

// 快速测试：1 = 正常，60 = 倒计时 60 倍速（1 真实秒 = 1 分钟显示）。发布前改回 1。
const SPEED = 1

function pad2(n) { return n < 10 ? '0' + n : '' + n }
function fmt(sec) {
  const m = Math.floor(sec / 60), s = sec % 60
  return pad2(m) + ':' + pad2(s)
}

function timeLabel(ts) {
  const d = new Date(ts)
  return d.getMonth() + 1 + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes())
}

function pickFinishAudio(slice, plan) {
  if (!slice) return null
  if (slice.type === 'work') {
    const next = plan.find(s => s.idx === slice.idx + 1)
    if (!next) return 'all_done.mp3'
    if (next.type === 'long_break') return 'work_to_long_break.mp3'
    return 'work_to_break.mp3'
  }
  return 'break_to_work.mp3'
}

function playPrompt(filename) {
  if (!filename) return
  const audio = wx.createInnerAudioContext()
  audio.src = '/assets/audio/' + filename
  audio.obeyMuteSwitch = false
  audio.onError(err => console.warn('audio error', err))
  audio.onEnded(() => audio.destroy())
  audio.play()
}

Page({
  data: {
    id: '',
    hw: null,
    activeTab: 'today',
    visibleSlices: [],
    currentSlice: null,
    currentWorkIdx: 0,
    totalWorks: 0,
    doneWorks: 0,
    deadlineLabel: '',
    overdue: false,
    remaining: 0,
    display: '00:00',
    running: false,
    paused: false
  },

  timerHandle: null,

  onLoad(options) {
    this.setData({ id: options.id || '' })
    this.shouldAutoStart = options.autoStart === '1'
  },

  onShow() {
    this.refresh()
    this.syncFromStorage()
    if (this.shouldAutoStart) {
      this.shouldAutoStart = false
      if (!this.data.running && this.data.currentSlice) {
        setTimeout(() => this.start(), 200)
      }
    }
    wx.setKeepScreenOn({ keepScreenOn: true })
  },

  onHide() {
    this.stopTick()
    wx.setKeepScreenOn({ keepScreenOn: false })
  },

  onUnload() {
    this.stopTick()
    wx.setKeepScreenOn({ keepScreenOn: false })
  },

  refresh() {
    const hw = storage.getHomework(this.data.id)
    if (!hw) {
      wx.showToast({ title: '计划已删除', icon: 'none' })
      setTimeout(() => wx.navigateBack(), 500)
      return
    }
    const today = planner.toDateStr(new Date())
    const works = hw.pomodoroPlan.filter(s => s.type === 'work')
    const totalWorks = works.length
    const doneWorks = works.filter(s => s.done).length
    const planDone = hw.status === 'done'
    const currentSlice = planDone ? null : planner.nextSlice(hw.pomodoroPlan)
    let currentWorkIdx = 0
    if (currentSlice) {
      currentWorkIdx = works.findIndex(w => w.idx >= currentSlice.idx) + 1
      if (currentWorkIdx === 0) currentWorkIdx = totalWorks
    }
    const diff = planner.dayDiff(today, hw.deadline)
    const overdue = diff < 0 && hw.status !== 'done'
    const deadlineLabel = diff > 0 ? '还有 ' + diff + ' 天' : (diff === 0 ? '今日截止' : (overdue ? '已逾期' : hw.deadline))

    const sliceSource = this.data.activeTab === 'today'
      ? hw.pomodoroPlan.filter(s => s.day === today)
      : hw.pomodoroPlan
    const visibleSlices = sliceSource.map(s => Object.assign({}, s, {
      skipped: planDone && !s.done
    }))

    const problems = (hw.problems || []).map(p => Object.assign({}, p, { timeLabel: timeLabel(p.createdAt) }))
    hw.problems = problems

    const subjKeyMap = { '语文': 'chinese', '数学': 'math', '英语': 'english', '科学': 'science', '其他': 'other', '活动': 'activity' }
    const subjKey = subjKeyMap[hw.subject] || 'other'

    this.setData({
      hw,
      totalWorks,
      doneWorks,
      currentSlice,
      currentWorkIdx: currentSlice ? currentWorkIdx : totalWorks,
      visibleSlices,
      deadlineLabel,
      overdue,
      subjKey
    })
  },

  syncFromStorage() {
    const slice = this.data.currentSlice
    if (!slice) {
      this.stopTick()
      this.setData({ running: false, paused: false, remaining: 0, display: '00:00' })
      return
    }

    const active = storage.getActiveTimer()
    const valid = active && active.hwId === this.data.id && active.sliceIdx === slice.idx

    if (!valid) {
      if (active && active.hwId === this.data.id) storage.clearActiveTimer()
      this.stopTick()
      const r = slice.minutes * 60
      this.setData({ running: false, paused: false, remaining: r, display: fmt(r) })
      return
    }

    if (active.status === 'running') {
      const remaining = Math.max(0, Math.ceil((active.endsAt - Date.now()) * SPEED / 1000))
      if (remaining <= 0) {
        storage.clearActiveTimer()
        this.stopTick()
        this.setData({ running: false, paused: false, remaining: 0, display: '00:00' })
        this.onSliceFinish()
        return
      }
      this.setData({ running: true, paused: false, remaining, display: fmt(remaining) })
      this.tick()
    } else {
      storage.clearActiveTimer()
      this.stopTick()
      const r = slice.minutes * 60
      this.setData({ running: false, paused: false, remaining: r, display: fmt(r) })
    }
  },

  switchTab(e) {
    this.setData({ activeTab: e.currentTarget.dataset.v }, () => this.refresh())
  },

  tapTimer() {
    if (!this.data.running) this.start()
  },

  start() {
    const slice = this.data.currentSlice
    if (!slice) return
    let remaining = this.data.remaining
    if (remaining <= 0) remaining = slice.minutes * 60

    const endsAt = Date.now() + Math.round(remaining * 1000 / SPEED)
    storage.setActiveTimer({
      hwId: this.data.id,
      sliceIdx: slice.idx,
      status: 'running',
      endsAt
    })
    if (!this.data.hw.startedAt) {
      storage.updateHomework(this.data.id, { startedAt: Date.now() })
      this.setData({ 'hw.startedAt': Date.now() })
    }
    this.setData({ running: true, paused: false, remaining, display: fmt(remaining) })
    this.tick()
  },

  finishEarly() {
    const hw = this.data.hw
    if (!hw) return
    const started = !!hw.startedAt
                 || (hw.actualMinutes || 0) > 0
                 || hw.pomodoroPlan.some(s => s.done)

    if (!started) {
      this.askEarlyFinishReason()
      return
    }

    wx.showModal({
      title: '提前完成？',
      content: '番茄将标记为已完成',
      success: r => {
        if (r.confirm) this.doFinishEarly(null)
      }
    })
  },

  askEarlyFinishReason() {
    const options = ['在校完成', '以前误做', '其他']
    wx.showActionSheet({
      itemList: options,
      success: res => {
        const choice = options[res.tapIndex]
        if (choice === '其他') {
          wx.showModal({
            title: '请输入原因',
            editable: true,
            placeholderText: '比如 已经背完了',
            success: r => {
              if (!r.confirm) return
              const reason = (r.content || '').trim() || '其他'
              this.doFinishEarly(reason)
            }
          })
        } else {
          this.doFinishEarly(choice)
        }
      }
    })
  },

  doFinishEarly(reason) {
    this.stopTick()
    storage.clearActiveTimer()
    this.setData({ running: false, paused: false })

    const hw = storage.getHomework(this.data.id)
    if (hw) {
      const started = !!hw.startedAt
                   || (hw.actualMinutes || 0) > 0
                   || hw.pomodoroPlan.some(s => s.done)
      let extraMinutes = 0
      const slice = this.data.currentSlice
      if (started && slice && slice.type === 'work' && !slice.done) {
        const elapsedSec = slice.minutes * 60 - this.data.remaining
        if (elapsedSec > 0) extraMinutes = Math.max(1, Math.round(elapsedSec / 60))
        const target = hw.pomodoroPlan.find(s => s.idx === slice.idx)
        if (target) target.done = true
      }
      const newActual = (hw.actualMinutes || 0) + extraMinutes
      const updates = {
        pomodoroPlan: hw.pomodoroPlan,
        status: 'done',
        completedAt: hw.completedAt || Date.now(),
        actualMinutes: newActual
      }
      if (reason) updates.earlyFinishReason = reason
      storage.updateHomework(this.data.id, updates)
    }

    wx.navigateTo({ url: '/pages/review/review?hwId=' + this.data.id + '&autoComplete=1' })
  },

  tick() {
    this.stopTick()
    this.timerHandle = setInterval(() => {
      const remaining = this.data.remaining - 1
      if (remaining <= 0) {
        this.stopTick()
        storage.clearActiveTimer()
        this.setData({ remaining: 0, display: '00:00', running: false })
        this.onSliceFinish()
      } else {
        this.setData({ remaining, display: fmt(remaining) })
      }
    }, 1000 / SPEED)
  },

  stopTick() {
    if (this.timerHandle) {
      clearInterval(this.timerHandle)
      this.timerHandle = null
    }
  },

  onSliceFinish() {
    wx.vibrateLong()
    const slice = this.data.currentSlice
    const plan = this.data.hw.pomodoroPlan

    const isWork = slice && slice.type === 'work'
    const next = plan.find(s => s.idx === slice.idx + 1)
    const allDone = isWork && !next

    if (allDone) {
      storage.clearActiveTimer()
      storage.updateSlice(this.data.id, slice.idx, { done: true })
      playPrompt('pomodoros_done.mp3')
      wx.showModal({
        title: '🍅 番茄都跑完啦',
        content: '去看看计划完成情况',
        showCancel: false,
        confirmText: '去看看',
        success: () => {
          wx.navigateTo({ url: '/pages/review/review?hwId=' + this.data.id })
        }
      })
      return
    }

    playPrompt(pickFinishAudio(slice, plan))

    let title, content
    if (isWork) {
      if (next.type === 'long_break') {
        title = '🍅 第 4 个番茄完成'
        content = '已经完成四个番茄了，长休息 15 分钟好好放松一下'
      } else {
        title = '🍅 番茄完成'
        content = '休息一下，喝口水活动活动吧'
      }
    } else {
      title = '🧘 休息结束'
      content = '准备好开始下一个番茄了吗？'
    }

    wx.showModal({
      title, content,
      showCancel: false,
      confirmText: '继续',
      success: () => { this.completeCurrentSlice(true) }
    })
  },

  completeCurrentSlice(autoStartNext) {
    const slice = this.data.currentSlice
    if (!slice) return
    storage.clearActiveTimer()
    storage.updateSlice(this.data.id, slice.idx, { done: true })

    const updated = storage.getHomework(this.data.id)
    if (updated && updated.status === 'done') {
      wx.navigateTo({ url: '/pages/review/review?hwId=' + this.data.id })
      return
    }

    this.refresh()
    if (autoStartNext && this.data.currentSlice) {
      setTimeout(() => this.start(), 500)
    }
  },

  toggleSolve(e) {
    const id = e.currentTarget.dataset.id
    const p = (this.data.hw.problems || []).find(x => x.id === id)
    if (!p) return

    if (p.solved) {
      storage.updateProblem(this.data.id, id, { solved: false })
      this.refresh()
      return
    }

    playPrompt('solved_prompt.mp3')
    wx.showModal({
      title: '标记已解决',
      content: '',
      editable: true,
      placeholderText: '说说你的原因和怎么解决的吧',
      success: r => {
        if (!r.confirm) return
        const note = (r.content || '').trim()
        storage.updateProblem(this.data.id, id, {
          solved: true,
          solvedNote: note,
          solvedAt: Date.now()
        })
        this.refresh()
      }
    })
  },

  addProblem() {
    wx.navigateTo({ url: '/pages/problem/problem?hwId=' + this.data.id })
  },

  del() {
    wx.showModal({
      title: '删除这条计划？',
      content: '删除后无法恢复',
      confirmColor: '#fa5252',
      success: r => {
        if (r.confirm) {
          storage.clearActiveTimer()
          storage.deleteHomework(this.data.id)
          wx.showToast({ title: '已删除', icon: 'success' })
          setTimeout(() => wx.navigateBack(), 500)
        }
      }
    })
  }
})
