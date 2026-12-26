export const stages = {
  pending: "To do", inprogress: "In progress", review: "In review", completed: "Completed",
}
export const dateLabel = value => new Date(value).toLocaleDateString(undefined, {
  day: "numeric", month: "short", year: "numeric",
})
export const timeLabel = value => new Date(value).toLocaleTimeString(undefined, {
  hour: "numeric", minute: "2-digit",
})
export const stamp = value => dateLabel(value) + " · " + timeLabel(value)
export const overdue = task => task.status !== "completed" && Date.parse(task.deadline) < Date.now()
export const safeLink = value => /^https?:\/\//i.test(value || "")
export function localTime(value) {
  if (!value) return ""
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
