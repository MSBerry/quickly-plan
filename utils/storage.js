const KEY = 'homeworks'
const TIMER_KEY = 'active_timer'

function getHomeworks() {
  return wx.getStorageSync(KEY) || []
}

function saveHomework(hw) {
  const list = getHomeworks()
  list.unshift(hw)
  wx.setStorageSync(KEY, list)
}

function getHomework(id) {
  return getHomeworks().find(h => h.id === id)
}

function updateHomework(id, patch) {
  const list = getHomeworks()
  const idx = list.findIndex(h => h.id === id)
  if (idx < 0) return null
  list[idx] = Object.assign({}, list[idx], patch)
  wx.setStorageSync(KEY, list)
  return list[idx]
}

function updateSlice(hwId, sliceIdx, patch) {
  const hw = getHomework(hwId)
  if (!hw) return null
  const slice = hw.pomodoroPlan.find(s => s.idx === sliceIdx)
  if (!slice) return null
  const wasDone = slice.done === true
  const isWork = slice.type === 'work'
  Object.assign(slice, patch)
  let actualMinutes = hw.actualMinutes || 0
  if (isWork && !wasDone && slice.done) {
    actualMinutes += slice.minutes
  }
  const allWorkDone = hw.pomodoroPlan
    .filter(s => s.type === 'work')
    .every(s => s.done)
  let status
  if (allWorkDone) {
    status = hw.status === 'done' ? 'done' : 'pending_review'
  } else {
    status = hw.pomodoroPlan.some(s => s.done) ? 'in_progress' : 'pending'
  }
  const updates = { pomodoroPlan: hw.pomodoroPlan, status, actualMinutes }
  if (status === 'done' && !hw.completedAt) updates.completedAt = Date.now()
  return updateHomework(hwId, updates)
}

function deleteHomework(id) {
  const list = getHomeworks().filter(h => h.id !== id)
  wx.setStorageSync(KEY, list)
}

function addProblem(hwId, problem) {
  const hw = getHomework(hwId)
  if (!hw) return null
  const problems = hw.problems || []
  problems.unshift(problem)
  return updateHomework(hwId, { problems })
}

function updateProblem(hwId, problemId, patch) {
  const hw = getHomework(hwId)
  if (!hw) return null
  const problems = (hw.problems || []).map(p =>
    p.id === problemId ? Object.assign({}, p, patch) : p
  )
  return updateHomework(hwId, { problems })
}

function getActiveTimer() {
  return wx.getStorageSync(TIMER_KEY) || null
}

function setActiveTimer(state) {
  wx.setStorageSync(TIMER_KEY, state)
}

function clearActiveTimer() {
  wx.removeStorageSync(TIMER_KEY)
}

module.exports = {
  getHomeworks,
  getHomework,
  saveHomework,
  updateHomework,
  updateSlice,
  deleteHomework,
  addProblem,
  updateProblem,
  getActiveTimer,
  setActiveTimer,
  clearActiveTimer
}
