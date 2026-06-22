Page({
  data: {
    text: ''
  },

  cancel() {
    wx.navigateBack()
  },

  confirm() {
    const t = this.data.text.trim()
    if (!t) return wx.showToast({ title: '请先写点东西', icon: 'none' })
    wx.navigateTo({ url: '/pages/qa/qa?title=' + encodeURIComponent(t) })
  },

  pickPreset(e) {
    const { title, subject } = e.currentTarget.dataset
    let url = '/pages/qa/qa?title=' + encodeURIComponent(title)
    if (subject) url += '&subject=' + encodeURIComponent(subject)
    wx.navigateTo({ url })
  }
})
