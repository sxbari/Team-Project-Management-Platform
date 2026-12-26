import { useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { useData } from "../hooks"
import { overdue, stages } from "../format"
import { PageTitle, Pending, Search } from "../components/UI"
import { TaskList } from "../components/TaskList"

export default function MyTasksPage({ version, refresh, teams }) {
  const status = new URLSearchParams(useLocation().search).get("status") || "active"
  const navigate = useNavigate()
  const [query, setQuery] = useState("")
  const [team, setTeam] = useState("")
  const { data, error } = useData(status === "completed" ? "task-history/" : "my-tasks/", version)
  if (!data) return <Pending error={error} retry={refresh} />
  const filtered = data.tasks.filter(t =>
    (status === "all" || status === t.status || (status === "late" && overdue(t)) ||
      (status === "active" && t.status !== "completed")) &&
    (!team || String(t.team_id) === team) &&
    [t.task_name, t.project_name, t.team_name].join(" ").toLowerCase().includes(query.toLowerCase()))
  return <div className="stack">
    <PageTitle title="My tasks" subtitle="Your assignments across every team." />
    <div className="toolbar">
      <Search value={query} onChange={setQuery} placeholder="Search tasks or projects" />
      <select aria-label="Team filter" value={team} onChange={e => setTeam(e.target.value)}>
        <option value="">All teams</option>
        {teams.map(t => <option key={t.team_id} value={t.team_id}>{t.team_name}</option>)}
      </select>
      <select aria-label="Status filter" value={status} onChange={e => navigate("/tasks?status=" + e.target.value)}>
        <option value="active">Open tasks</option><option value="all">All tasks</option>
        <option value="late">Overdue</option>
        {Object.entries(stages).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select>
    </div>
    <section className="panel"><h2>{status === "completed" ? "Task history" : "Assignments"} · {filtered.length}</h2>
      <TaskList tasks={filtered} /></section>
  </div>
}
