const storage = require('../../utils/storage.js')

Page({
  data: {
    hwId: '',
    content: ''
  },

  onLoad(options) {
    this.setData({ hwId: options.hwId || '' })
  },

  cancel() {
    wx.navigateBack()
  },

  save() {
    const content = this.data.content.trim()
    if (!content) return wx.showToast({ title: '内容不能为空', icon: 'none' })
    if (!this.data.hwId) return wx.showToast({ title: '缺少计划ID', icon: 'none' })
    storage.addProblem(this.data.hwId, {
      id: 'p_' + Date.now(),
      content,
      solved: false,
      createdAt: Date.now()
    })
    wx.showToast({ title: '已记录', icon: 'success' })
    setTimeout(() => wx.navigateBack(), 500)
  }
})
