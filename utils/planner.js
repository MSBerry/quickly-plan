const WORK_MIN = 25
const BREAK_MIN = 5
const LONG_BREAK_MIN = 15
const LONG_BREAK_EVERY = 4

function pad(n) { return n < 10 ? '0' + n : '' + n }

function toDateStr(d) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

function parseDateStr(s) {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function dayDiff(fromStr, toStr) {
  const a = parseDateStr(fromStr).getTime()
  const b = parseDateStr(toStr).getTime()
  return Math.round((b - a) / 86400000)
}

function addDays(dateStr, n) {
  const d = parseDateStr(dateStr)
  d.setDate(d.getDate() + n)
  return toDateStr(d)
}

const TINY_TAIL_MIN = 5

function computeWorkLengths(totalMinutes) {
  const M = Math.max(1, Math.round(totalMinutes))
  if (M <= WORK_MIN) return [M]
  const N = Math.ceil(M / WORK_MIN)
  const lastLen = M - (N - 1) * WORK_MIN
  const lengths = []
  if (lastLen < TINY_TAIL_MIN) {
    for (let i = 0; i < N - 2; i++) lengths.push(WORK_MIN)
    lengths.push(WORK_MIN + lastLen)
  } else {
    for (let i = 0; i < N - 1; i++) lengths.push(WORK_MIN)
    lengths.push(lastLen)
  }
  return lengths
}

function spreadDays(N, D) {
  const dayOf = []
  if (N === 1 || D === 1) {
    for (let i = 0; i < N; i++) dayOf.push(i % D)
    return dayOf
  }
  for (let i = 0; i < N; i++) {
    dayOf.push(Math.round(i * (D - 1) / (N - 1)))
  }
  return dayOf
}

function buildPomodoroPlan({ estimatedMinutes, deadline, today }) {
  const lengths = computeWorkLengths(estimatedMinutes)
  const N = lengths.length
  const todayStr = today || toDateStr(new Date())
  const diff = dayDiff(todayStr, deadline)
  const D = Math.max(1, diff + 1)
  const dayOf = spreadDays(N, D)

  const plan = []
  let workCount = 0
  let idx = 1

  for (let i = 0; i < N; i++) {
    const day = addDays(todayStr, dayOf[i])
    plan.push({ idx: idx++, day, minutes: lengths[i], type: 'work', done: false })
    workCount++

    const isLast = (i === N - 1)
    if (!isLast) {
      const nextDay = addDays(todayStr, dayOf[i + 1])
      if (day === nextDay) {
        const isLongBreak = (workCount % LONG_BREAK_EVERY === 0)
        plan.push({
          idx: idx++,
          day,
          minutes: isLongBreak ? LONG_BREAK_MIN : BREAK_MIN,
          type: isLongBreak ? 'long_break' : 'break',
          done: false
        })
      }
    }
  }

  return plan
}

function appendPomodoroPlan(existingPlan, { extraMinutes, deadline, today }) {
  const lengths = computeWorkLengths(extraMinutes)
  const N = lengths.length
  const todayStr = today || toDateStr(new Date())
  const lastSlice = existingPlan.length ? existingPlan[existingPlan.length - 1] : null
  const lastDay = lastSlice ? lastSlice.day : todayStr
  const startDay = dayDiff(todayStr, lastDay) > 0 ? lastDay : todayStr
  const diff = dayDiff(startDay, deadline)
  const D = Math.max(1, diff + 1)
  const dayOf = spreadDays(N, D)

  let workCount = existingPlan.filter(s => s.type === 'work').length
  let idx = lastSlice ? lastSlice.idx + 1 : 1

  const newSlices = []
  for (let i = 0; i < N; i++) {
    const day = addDays(startDay, dayOf[i])
    newSlices.push({ idx: idx++, day, minutes: lengths[i], type: 'work', done: false })
    workCount++

    const isLast = (i === N - 1)
    if (!isLast) {
      const nextDay = addDays(startDay, dayOf[i + 1])
      if (day === nextDay) {
        const isLongBreak = (workCount % LONG_BREAK_EVERY === 0)
        newSlices.push({
          idx: idx++,
          day,
          minutes: isLongBreak ? LONG_BREAK_MIN : BREAK_MIN,
          type: isLongBreak ? 'long_break' : 'break',
          done: false
        })
      }
    }
  }

  return newSlices
}

function summarize(plan) {
  const works = plan.filter(s => s.type === 'work')
  const totalWorkMin = works.reduce((sum, s) => sum + s.minutes, 0)
  const days = Array.from(new Set(plan.map(s => s.day))).sort()
  const firstDay = days[0] || ''
  const lastDay = days[days.length - 1] || ''
  const perDayCount = {}
  works.forEach(s => { perDayCount[s.day] = (perDayCount[s.day] || 0) + 1 })
  const overload = Object.values(perDayCount).some(c => c > 8)
  return { totalWorks: works.length, totalWorkMin, days, firstDay, lastDay, perDayCount, overload }
}

function todaySlices(plan, today) {
  const todayStr = today || toDateStr(new Date())
  return plan.filter(s => s.day === todayStr)
}

function nextSlice(plan) {
  return plan.find(s => !s.done) || null
}

function genId() {
  return 'hw_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)
}

module.exports = {
  buildPomodoroPlan,
  appendPomodoroPlan,
  summarize,
  todaySlices,
  nextSlice,
  toDateStr,
  parseDateStr,
  dayDiff,
  addDays,
  genId,
  WORK_MIN,
  BREAK_MIN,
  LONG_BREAK_MIN,
  LONG_BREAK_EVERY
}
