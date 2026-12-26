import { useState } from "react"
import { Link, useLocation, useNavigate, useParams } from "react-router-dom"
import { api } from "../api"
import { useAction, useData } from "../hooks"
import { Avatar, Badge, Empty, ErrorText, Icon, PageTitle, Pending, Progress, Search } from "../components/UI"
import { MeetingForm, ProjectForm, TaskForm, TeamForm } from "../components/Forms"
import { Board, TaskList } from "../components/TaskList"
import { safeLink, stamp } from "../format"

function Members({ leader, members, requests, perform, base, busy }) {
  return <div className="stack">
    {leader && <section className="panel"><h2>Join requests · {requests.length}</h2>
      {requests.map(r => <div key={r.id} className="item">
        <Avatar name={r.username} /><strong className="grow">{r.username}</strong>
        <div className="actions">
          <button disabled={busy} onClick={() => perform(`memberships/${r.id}/approve/`, "Member approved")}>Approve</button>
          <button disabled={busy} className="secondary" onClick={() => perform(`memberships/${r.id}/reject/`, "Request declined")}>Decline</button>
        </div>
      </div>)}
      {!requests.length && <p className="muted">No pending requests.</p>}
    </section>}
    <section className="panel"><h2>Members · {members.length}</h2>
      {members.map(m => <div className="item" key={m.id}>
        <Avatar name={m.username} /><strong className="grow">{m.username}</strong><Badge value={m.role} />
        {leader && m.role !== "leader" && <button disabled={busy} className="plain danger"
          onClick={() => {
            if (window.confirm(`Remove ${m.username}? Open tasks will become unassigned.`))
              perform(base + "remove-member/" + m.id + "/", "Member removed")
          }}>Remove</button>}
      </div>)}
    </section>
  </div>
}

function Meetings({ meetings, leader, edit, perform, busy }) {
  return <section className="panel">
    <div className="row apart"><h2>Meetings</h2>
      {leader && <button onClick={() => edit({})}><Icon name="Plus" />Schedule meeting</button>}</div>
    {meetings.map(m => <article className="item meeting" key={m.id}>
      <Icon name="CalendarDays" size={22} />
      <div className="grow"><h3>{m.title}</h3><small>{stamp(m.scheduled_at)}</small><p>{m.description}</p>
        {m.status === "scheduled" && safeLink(m.meeting_link) &&
          <a target="_blank" rel="noreferrer" href={m.meeting_link}>Join meeting <Icon name="ExternalLink" size={14} /></a>}
      </div>
      <Badge value={m.status} />
      {leader && m.status === "scheduled" && <div className="actions">
        <button className="secondary" onClick={() => edit(m)}>Edit</button>
        <button disabled={busy} className="secondary" onClick={() =>
          perform(`meetings/${m.id}/`, "Meeting completed", "PUT", { status: "completed" })}>Complete</button>
        <button disabled={busy} className="plain danger" onClick={() => {
          if (window.confirm("Cancel this meeting?")) perform(`meetings/${m.id}/`, "Meeting cancelled", "DELETE")
        }}>Cancel</button>
      </div>}
    </article>)}
    {!meetings.length && <Empty icon="CalendarDays" title="No meetings scheduled" />}
  </section>
}

function Projects({ projects, tasks, leader, edit, show, perform, busy }) {
  return <div className="stack">
    {leader && <div><button onClick={() => edit({})}><Icon name="Plus" />New project</button></div>}
    <div className="cards">
      {projects.map(p => <article className="panel stack" key={p.id}>
        <div className="row"><Icon name="FolderKanban" /><h2>{p.name}</h2></div><p className="grow">{p.description}</p>
        <Progress tasks={tasks.filter(t => t.project_id === p.id)} />
        <div className="actions"><button className="secondary" onClick={() => show(p.id)}>View tasks</button>
          {leader && <>
            <button className="plain" onClick={() => edit(p)}>Edit</button>
            <button className="plain danger" disabled={busy} onClick={() => {
              if (window.confirm("Remove this project? Its tasks will stay on the team board."))
                perform(`projects/${p.id}/`, "Project removed", "DELETE")
            }}>Remove</button>
          </>}
        </div>
      </article>)}
    </div>
    {!projects.length && <Empty title="No projects yet" icon="FolderKanban"><p>Group related tasks in a project.</p></Empty>}
  </div>
}

export default function TeamPage({ version, changed, refresh }) {
  const { id } = useParams()
  const base = "teams/" + id + "/"
  const navigate = useNavigate()
  const tab = new URLSearchParams(useLocation().search).get("tab") || "board"
  const [layout, setLayout] = useState("board")
  const [query, setQuery] = useState("")
  const [project, setProject] = useState("")
  const [editor, setEditor] = useState(null)
  const close = () => setEditor(null)
  const action = useAction()
  const team = useData(base, version)
  const leader = team.data?.role === "leader"
  const resources = ["tasks/", "members/", "projects/", "meetings/", "activity/"]
  if (leader) resources.push("join-requests/")
  const details = useData(resources.map(path => base + path).join("|"), version)
  if (!team.data || !details.data) return <Pending error={team.error || details.error} retry={refresh} />
  const [{ tasks }, { details: members }, { projects }, { meetings }, { activities }, queue] = details.data
  const requests = queue?.requests || []
  const selected = projects.some(p => String(p.id) === project) ? project : ""
  const filtered = tasks.filter(t => (!selected || String(t.project_id) === selected) &&
    [t.task_name, t.assigned_to_username].join(" ").toLowerCase().includes(query.toLowerCase()))
  function perform(path, message, method = "POST", payload) {
    action.run(async () => {
      await api(path, method, payload)
      if (path === base + "leave/") navigate("/teams")
      changed(message)
    })
  }
  const tabs = [["board", "Tasks"], ["projects", "Projects"], ["members", "Members"], ["meetings", "Meetings"], ["activity", "Activity"]]
  const shared = { leader, perform, busy: action.busy }
  const form = { teamId: id, close, changed }
  return <div className="stack">
    <PageTitle title={team.data.team_name} subtitle={team.data.team_description}>
      {leader ? <>
        <button className="secondary" onClick={() => setEditor({ type: "team" })}><Icon name="Settings2" />Edit team</button>
        <button onClick={() => setEditor({ type: "task" })}><Icon name="Plus" />New task</button>
      </> : <button className="secondary danger" disabled={action.busy} onClick={() => {
        if (window.confirm("Leave this team? Your open tasks will be unassigned.")) perform(base + "leave/", "You left the team")
      }}>Leave team</button>}
    </PageTitle>
    <div className="tabs">{tabs.map(([key, label]) => <Link key={key} to={`/teams/${id}?tab=${key}`}
      className={tab === key ? "active" : ""}>{label}{key === "members" && requests.length > 0 && <span className="number">{requests.length}</span>}</Link>)}</div>
    <ErrorText message={action.error} />
    {tab === "board" && <>
      <div className="toolbar">
        <Search value={query} onChange={setQuery} placeholder="Search tasks or assignees" />
        <select aria-label="Filter by project" value={selected} onChange={e => setProject(e.target.value)}>
          <option value="">All projects</option>
          {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <div className="switch">{[["board", "Columns3"], ["list", "List"]].map(([mode, icon]) =>
          <button key={mode} className={layout === mode ? "active" : ""} aria-label={mode + " view"} title={mode + " view"}
            aria-pressed={layout === mode} onClick={() => setLayout(mode)}><Icon name={icon} /></button>)}</div>
      </div>
      <Progress tasks={filtered} />
      {layout === "board" ? <Board tasks={filtered} /> : <section className="panel"><TaskList tasks={filtered} /></section>}
    </>}
    {tab === "projects" && <Projects {...shared} projects={projects} tasks={tasks} edit={value => setEditor({ type: "project", value })}
      show={pid => { setProject(String(pid)); setQuery(""); navigate("/teams/" + id) }} />}
    {tab === "members" && <Members {...shared} members={members} requests={requests} base={base} />}
    {tab === "meetings" && <Meetings {...shared} meetings={meetings} edit={value => setEditor({ type: "meeting", value })} />}
    {tab === "activity" && <section className="panel"><h2>Recent activity</h2>
      {activities.map(a => <div key={a.id} className="item">
        <Icon name="Activity" /><div className="grow"><strong>{a.description}</strong><small>{stamp(a.created_at)}</small></div>
        {a.task_id && <Link to={"/tasks/" + a.task_id}>View task</Link>}
      </div>)}
      {!activities.length && <Empty title="No activity yet" />}
    </section>}
    {editor?.type === "team" && <TeamForm team={team.data} close={close} saved={() => { close(); changed("Team updated") }} />}
    {editor?.type === "task" && <TaskForm {...form} task={{ project_id: selected }} members={members} projects={projects} />}
    {editor?.type === "project" && <ProjectForm {...form} project={editor.value} />}
    {editor?.type === "meeting" && <MeetingForm {...form} meeting={editor.value} />}
  </div>
}
