const storage = require('../../utils/storage.js')
const planner = require('../../utils/planner.js')

Page({
  data: {
    hwId: '',
    hw: null,
    totalWorks: 0,
    totalMin: 0,
    today: '',

    extending: false,
    celebrating: false,

    reasonOptions: ['题目比预估难', '中途被打断了', '有题不会需要请教', '状态不好走神了', '其他'],
    reason: '',
    customReason: '',

    minuteOptions: [5, 10, 15, 20, 30, 45, 60, 90],
    extraMinutes: 0,
    customMinutes: '',

    preview: null,
    canSubmit: false
  },

  onLoad(options) {
    const hwId = options.hwId || ''
    const hw = storage.getHomework(hwId)
    if (!hw) {
      wx.showToast({ title: '计划不存在', icon: 'none' })
      setTimeout(() => wx.navigateBack(), 500)
      return
    }
    const today = planner.toDateStr(new Date())
    const works = hw.pomodoroPlan.filter(s => s.type === 'work')
    const totalWorks = works.length
    const totalMin = works.reduce((sum, s) => sum + s.minutes, 0)

    const auto = options.autoComplete === '1'
    this.setData({
      hwId,
      hw,
      totalWorks,
      totalMin,
      today,
      celebrating: auto
    })
    if (auto) this.markDone()
  },

  markDone() {
    const existing = storage.getHomework(this.data.hwId)
    storage.updateHomework(this.data.hwId, {
      status: 'done',
      completedAt: (existing && existing.completedAt) || Date.now()
    })
    wx.vibrateLong()
    this.setData({ celebrating: true })

    let navigated = false
    const goBack = () => {
      if (navigated) return
      navigated = true
      wx.navigateBack({ delta: 2 })
    }

    const audio = wx.createInnerAudioContext()
    audio.src = '/assets/audio/all_done.mp3'
    audio.obeyMuteSwitch = false
    audio.onError(err => {
      console.warn('audio error', err)
      audio.destroy()
      setTimeout(goBack, 1500)
    })
    audio.onEnded(() => {
      audio.destroy()
      setTimeout(goBack, 600)
    })
    audio.play()

    setTimeout(goBack, 6000)
  },

  goExtend() {
    this.setData({ extending: true })
    const audio = wx.createInnerAudioContext()
    audio.src = '/assets/audio/encouragement.mp3'
    audio.obeyMuteSwitch = false
    audio.onError(err => { console.warn('audio error', err); audio.destroy() })
    audio.onEnded(() => audio.destroy())
    audio.play()
  },

  backToQuestion() {
    this.setData({ extending: false })
  },

  pickReason(e) {
    const v = e.currentTarget.dataset.v
    this.setData({ reason: v, customReason: v === '其他' ? this.data.customReason : '' })
    const audioMap = {
      '状态不好走神了': 'reason_distracted.mp3',
      '有题不会需要请教': 'reason_need_help.mp3',
      '题目比预估难': 'reason_too_hard.mp3',
      '中途被打断了': 'reason_interrupted.mp3'
    }
    const file = audioMap[v]
    if (!file) return
    const audio = wx.createInnerAudioContext()
    audio.src = '/assets/audio/' + file
    audio.obeyMuteSwitch = false
    audio.onError(err => { console.warn('audio error', err); audio.destroy() })
    audio.onEnded(() => audio.destroy())
    audio.play()
  },

  pickMinutes(e) {
    this.setData({ extraMinutes: e.currentTarget.dataset.v, customMinutes: '' })
    this.refreshPreview()
  },

  onCustomMinutes(e) {
    const n = parseInt(e.detail.value, 10) || 0
    this.setData({ customMinutes: e.detail.value, extraMinutes: n })
    this.refreshPreview()
  },

  refreshPreview() {
    const { extraMinutes, today, hw } = this.data
    if (!extraMinutes) {
      this.setData({ preview: null, canSubmit: false })
      return
    }
    const newSlices = planner.appendPomodoroPlan(hw.pomodoroPlan, {
      extraMinutes, deadline: today, today
    })
    const sum = planner.summarize(newSlices)
    this.setData({ preview: sum, canSubmit: true })
  },

  submit() {
    if (!this.data.canSubmit) return wx.showToast({ title: '请选择时长', icon: 'none' })
    const { hw, hwId, extraMinutes, today, reason, customReason } = this.data

    const newSlices = planner.appendPomodoroPlan(hw.pomodoroPlan, {
      extraMinutes, deadline: today, today
    })
    const mergedPlan = hw.pomodoroPlan.concat(newSlices)
    const reviewRecord = {
      id: 'r_' + Date.now(),
      reason: reason === '其他' ? (customReason.trim() || '其他') : reason,
      extraMinutes,
      newDeadline: today,
      createdAt: Date.now()
    }
    const reviews = (hw.reviews || []).concat(reviewRecord)

    storage.updateHomework(hwId, {
      pomodoroPlan: mergedPlan,
      deadline: today,
      status: 'in_progress',
      completedAt: null,
      reviews
    })

    wx.showToast({ title: '新计划已生成', icon: 'success' })
    setTimeout(() => wx.navigateBack(), 600)
  }
})
