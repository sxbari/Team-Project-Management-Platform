import { Link } from "react-router-dom"
import { useData } from "../hooks"
import { overdue, stamp } from "../format"
import { Avatar, Empty, Icon, Pending } from "../components/UI"
import { TaskList } from "../components/TaskList"

function Upcoming({ teams, version, refresh }) {
  const paths = teams.map(t => "teams/" + t.team_id + "/meetings/").join("|")
  const { data, error } = useData(paths, version)
  if (!data) return <Pending error={error} retry={refresh} />
  const meetings = [data].flat().flatMap(group => group.meetings)
    .filter(m => m.status === "scheduled" && Date.parse(m.scheduled_at) > Date.now())
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at)).slice(0, 4)
  return meetings.length ? meetings.map(m => <Link key={m.id} to={`/teams/${m.team_id}?tab=meetings`} className="item">
    <Icon name="Video" /><div><strong>{m.title}</strong><small>{stamp(m.scheduled_at)}</small></div>
  </Link>) : <p className="muted">No upcoming meetings.</p>
}

export default function HomePage({ user, teams, version, refresh }) {
  const { data, error } = useData("my-tasks/", version)
  if (!data) return <Pending error={error} retry={refresh} />
  const active = data.tasks.filter(t => t.status !== "completed")
  const stats = [
    ["Open tasks", active.length, "ClipboardList", "/tasks"],
    ["Overdue", active.filter(overdue).length, "Clock3", "/tasks?status=late"],
    ["Completed", data.tasks.length - active.length, "CircleCheckBig", "/tasks?status=completed"],
  ]
  return <div className="stack roomy">
    <section className="welcome">
      <p className="kicker">Your overview</p><h1>Hello, {user.username}.</h1>
      <p>{teams.length ? "Here's what's happening in your workspace." : "Create a team or find one to join."}</p>
      <Link className="button" to={teams.length ? "/tasks" : "/teams?tab=create"}>
        {teams.length ? "View my tasks" : "Create a team"}<Icon name="ArrowRight" size={17} />
      </Link>
    </section>
    <div className="stats">{stats.map(([label, count, icon, url], i) => <Link className={"metric metric" + i} key={label} to={url}>
      <span><Icon name={icon} size={21} /></span><div><small>{label}</small><strong>{count}</strong></div>
      <Icon name="ArrowUpRight" size={17} /></Link>)}</div>
    <div className="columns">
      <section className="panel">
        <div className="row apart"><h2>Up next</h2><Link to="/tasks">All tasks <Icon name="ArrowRight" size={15} /></Link></div>
        {active.length ? <TaskList tasks={active.slice(0, 6)} /> :
          <Empty title="No open tasks" icon="ListChecks"><p>Tasks assigned to you will appear here.</p></Empty>}
      </section>
      <div className="stack">
        <section className="panel"><div className="row apart"><h2>My teams</h2><Link to="/teams">View all</Link></div>
          {teams.slice(0, 4).map(team => <Link className="item" to={"/teams/" + team.team_id} key={team.team_id}>
            <Avatar name={team.team_name} square /><div className="grow"><strong>{team.team_name}</strong><small>{team.role}</small></div>
            <Icon name="ChevronRight" /></Link>)}
          {!teams.length && <Link className="item" to="/teams?tab=explore"><Icon name="Compass" />Explore teams</Link>}
        </section>
        {teams.length > 0 && <section className="panel"><h2>Meetings</h2>
          <Upcoming teams={teams} version={version} refresh={refresh} /></section>}
      </div>
    </div>
  </div>
}
