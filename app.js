const storage = require('./utils/storage.js')

// 与 pages/detail/detail.js 的 SPEED 保持一致（发布前都改回 1）
const SPEED = 1

App({
  globalData: {
    pomodoroWorkMinutes: 25,
    pomodoroBreakMinutes: 5,
    pomodoroLongBreakMinutes: 15,
    pomodoroLongBreakEvery: 4
  },

  tickHandle: null,

  onLaunch() {
    if (!wx.getStorageSync('homeworks')) {
      wx.setStorageSync('homeworks', [])
    }
  },

  onShow() {
    this.startGlobalTick()
    this.checkTimerExpiry()
  },

  onHide() {
    this.stopGlobalTick()
  },

  startGlobalTick() {
    if (this.tickHandle) return
    this.tickHandle = setInterval(() => this.checkTimerExpiry(), 5000 / SPEED)
  },

  stopGlobalTick() {
    if (this.tickHandle) {
      clearInterval(this.tickHandle)
      this.tickHandle = null
    }
  },

  checkTimerExpiry() {
    const active = storage.getActiveTimer()
    if (!active || active.status !== 'running') return
    if (Date.now() < active.endsAt) return

    const pages = getCurrentPages()
    const current = pages[pages.length - 1]
    if (current && current.route === 'pages/detail/detail' &&
        current.data && current.data.id === active.hwId) {
      return
    }

    this.handleTimerExpiry(active)
  },

  handleTimerExpiry(active) {
    const hw = storage.getHomework(active.hwId)
    if (!hw) {
      storage.clearActiveTimer()
      return
    }
    const slice = hw.pomodoroPlan.find(s => s.idx === active.sliceIdx)
    if (!slice || slice.done) {
      storage.clearActiveTimer()
      return
    }

    storage.updateSlice(active.hwId, active.sliceIdx, { done: true })
    storage.clearActiveTimer()

    const updated = storage.getHomework(active.hwId)
    if (!updated) return

    const isWork = slice.type === 'work'
    const next = updated.pomodoroPlan.find(s => s.idx === slice.idx + 1)
    const allDone = isWork && !next

    wx.vibrateLong()

    if (allDone) {
      this.playAudio('pomodoros_done.mp3')
      wx.showModal({
        title: '🍅 番茄都跑完啦',
        content: '去看看计划完成情况',
        showCancel: false,
        confirmText: '去看看',
        success: () => {
          wx.navigateTo({ url: '/pages/review/review?hwId=' + active.hwId })
        }
      })
      return
    }

    const audioFile = isWork
      ? (next.type === 'long_break' ? 'work_to_long_break.mp3' : 'work_to_break.mp3')
      : 'break_to_work.mp3'
    this.playAudio(audioFile)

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
      success: () => {
        const pages = getCurrentPages()
        const current = pages[pages.length - 1]
        const onTargetDetail = current && current.route === 'pages/detail/detail' &&
                                current.data && current.data.id === active.hwId
        if (onTargetDetail) {
          if (typeof current.start === 'function') current.start()
        } else {
          wx.navigateTo({ url: '/pages/detail/detail?id=' + active.hwId + '&autoStart=1' })
        }
      }
    })
  },

  playAudio(filename) {
    if (!filename) return
    const audio = wx.createInnerAudioContext()
    audio.src = '/assets/audio/' + filename
    audio.obeyMuteSwitch = false
    audio.onError(err => { console.warn('audio error', err); audio.destroy() })
    audio.onEnded(() => audio.destroy())
    audio.play()
  }
})
