const storage = require('../../utils/storage.js')
const planner = require('../../utils/planner.js')

Page({
  data: {
    title: '',
    step: 0,
    subjectOptions: ['语文', '数学', '英语', '科学', '其他'],
    subjectKeys: { '语文': 'chinese', '数学': 'math', '英语': 'english', '科学': 'science', '其他': 'other' },
    minuteOptions: [1, 2, 3, 5, 6, 8, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 90],
    subject: '',
    subjectPreset: false,
    estimatedMinutes: 0,
    customMinutes: '',
    today: '',
    preview: null,
    canSubmit: false
  },

  onLoad(options) {
    const today = planner.toDateStr(new Date())
    const title = options.title ? decodeURIComponent(options.title) : ''
    const subject = options.subject ? decodeURIComponent(options.subject) : ''
    this.setData({
      today,
      title,
      subject,
      subjectPreset: !!subject,
      step: subject ? 1 : 0
    })
  },

  pickSubject(e) { this.setData({ subject: e.currentTarget.dataset.v }) },

  pickMinutes(e) {
    this.setData({ estimatedMinutes: e.currentTarget.dataset.v, customMinutes: '' })
    this.refreshPreview()
  },
  onCustomMin(e) {
    let raw = (e.detail.value || '').replace(/\D/g, '').slice(0, 3)
    const n = parseInt(raw, 10) || 0
    this.setData({ customMinutes: raw, estimatedMinutes: n })
    this.refreshPreview()
  },

  refreshPreview() {
    const { estimatedMinutes, today } = this.data
    if (!estimatedMinutes) {
      this.setData({ preview: null, canSubmit: false })
      return
    }
    const plan = planner.buildPomodoroPlan({ estimatedMinutes, deadline: today, today })
    const sum = planner.summarize(plan)
    this.setData({ preview: sum, canSubmit: true })
  },

  prev() {
    const min = this.data.subjectPreset ? 1 : 0
    this.setData({ step: Math.max(min, this.data.step - 1) })
  },

  next() {
    const { step, subject, title } = this.data
    if (!title.trim()) { return wx.showToast({ title: '请填写计划标题', icon: 'none' }) }
    if (step === 0 && !subject) return wx.showToast({ title: '请选择科目', icon: 'none' })
    this.setData({ step: step + 1 })
  },

  submit() {
    const { title, subject, estimatedMinutes, canSubmit } = this.data
    if (!canSubmit) return wx.showToast({ title: '请选择时长', icon: 'none' })
    const today = planner.toDateStr(new Date())
    const plan = planner.buildPomodoroPlan({ estimatedMinutes, deadline: today, today })
    const hw = {
      id: planner.genId(),
      title: title.trim(),
      subject,
      estimatedMinutes,
      deadline: today,
      createdAt: Date.now(),
      status: 'pending',
      pomodoroPlan: plan,
      problems: []
    }
    storage.saveHomework(hw)
    wx.showToast({ title: '已创建', icon: 'success' })
    const detailUrl = '/pages/detail/detail?id=' + hw.id
    setTimeout(() => {
      wx.navigateBack({
        delta: 2,
        success: () => wx.navigateTo({ url: detailUrl }),
        fail: () => wx.redirectTo({ url: detailUrl })
      })
    }, 600)
  }
})
