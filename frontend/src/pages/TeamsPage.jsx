import { useState } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { api } from "../api"
import { useAction, useData } from "../hooks"
import { Avatar, Badge, Empty, ErrorText, Icon, PageTitle, Pending, Search } from "../components/UI"
import { TeamForm } from "../components/Forms"

export default function TeamsPage({ teams, changed, refresh, version }) {
  const tab = new URLSearchParams(useLocation().search).get("tab") || "mine"
  const navigate = useNavigate()
  const [query, setQuery] = useState("")
  const { data, error } = useData("explore-teams/|my-requests/", version)
  const action = useAction()
  if (!data) return <Pending error={error} retry={refresh} />
  const [explore, history] = data
  const available = tab === "explore"
  const visible = (available ? explore.teams : teams).filter(team =>
    team.team_name.toLowerCase().includes(query.toLowerCase()))
  function join(id) {
    action.run(async () => {
      await api("send-request/", "POST", { team_id: id })
      changed("Join request sent")
    })
  }
  return <div className="stack">
    <PageTitle title="Teams" subtitle="Find a team or start a workspace of your own.">
      <Link className="button" to="/teams?tab=create"><Icon name="Plus" />Create team</Link>
    </PageTitle>
    <div className="tabs">
      {[["mine", "My teams"], ["explore", "Explore"], ["requests", "My requests"]].map(([id, label]) =>
        <Link key={id} to={"/teams?tab=" + id} onClick={() => setQuery("")} className={tab === id ? "active" : ""}>{label}</Link>)}
    </div>
    <ErrorText message={action.error} />
    {tab === "requests" ? <div className="panel">
      {history.requests.map(r => <div key={r.id} className="item"><Avatar name={r.team_name} square />
        <strong className="grow">{r.team_name}</strong><Badge value={r.status} /></div>)}
      {!history.requests.length && <Empty title="No requests sent" />}
    </div> : <>
      <Search value={query} onChange={setQuery} placeholder="Search teams" />
      <div className="cards">{visible.map(t => <article key={t.team_id} className="panel stack">
        <div className="row"><Avatar name={t.team_name} square /><h2 className="grow">{t.team_name}</h2>
          {t.role && <Badge value={t.role} />}</div>
        <p className="grow">{t.team_description}</p>
        {available ? <button className="secondary" disabled={action.busy} onClick={() => join(t.team_id)}>
          <Icon name="UserPlus" />Request to join</button> :
          <Link to={`/teams/${t.team_id}`}>Open team <Icon name="ArrowRight" /></Link>}
      </article>)}</div>
      {!visible.length && <Empty icon="Users" title={query ? "No matches" : available ? "No teams available to join" : "No teams yet"}>
        {!query && !available && <Link to="/teams?tab=explore">Explore teams</Link>}
      </Empty>}
    </>}
    {tab === "create" && <TeamForm close={() => navigate("/teams", { replace: true })}
      saved={team => { changed("Team created"); setQuery(""); navigate("/teams/" + team.team_id, { replace: true }) }} />}
  </div>
}
