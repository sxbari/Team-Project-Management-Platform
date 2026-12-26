import { useState } from "react"
import { Link } from "react-router-dom"
import { api } from "../api"
import { stamp } from "../format"
import { useAction } from "../hooks"
import { Empty, ErrorText, Icon, PageTitle } from "../components/UI"

export default function InboxPage({ notices, teams, changed }) {
  const [unreadOnly, setUnreadOnly] = useState(false)
  const { run, error, busy } = useAction()
  const visible = notices.filter(n => !unreadOnly || !n.is_read)
  function change(path, method = "POST") {
    run(async () => {
      await api("notifications/" + path, method)
      changed()
    })
  }
  return <div className="stack">
    <PageTitle title="Inbox" subtitle="Team requests, assignments, feedback and meeting updates.">
      <button className="secondary" disabled={busy || !notices.some(n => !n.is_read)} onClick={() => change("read-all/")}>
        <Icon name="CheckCheck" />Mark all read</button>
    </PageTitle>
    <label className="check"><input type="checkbox" checked={unreadOnly} onChange={e => setUnreadOnly(e.target.checked)} />Unread only</label>
    <ErrorText message={error} />
    <section className="panel">
      {visible.map(n => <article key={n.id} className={"item " + (n.is_read ? "" : "unread")}>
        <Icon name="Bell" /><div className="grow"><h3>{n.title}</h3><p>{n.message}</p><small>{stamp(n.created_at)}</small>
          {teams.some(t => t.team_id === n.team_id) && <Link to={"/teams/" + n.team_id +
            (n.title === "Join request" ? "?tab=members" : n.title.startsWith("Meeting") ? "?tab=meetings" : "")}
            onClick={() => { if (!n.is_read) change(n.id + "/read/") }}>Open team <Icon name="ArrowRight" size={14} /></Link>}
        </div>
        <div className="actions">
          {!n.is_read && <button disabled={busy} className="plain icon" aria-label="Mark read" title="Mark read"
            onClick={() => change(n.id + "/read/")}><Icon name="Check" /></button>}
          <button disabled={busy} className="plain icon" aria-label="Delete notification" title="Delete"
            onClick={() => change(n.id + "/", "DELETE")}><Icon name="Trash2" /></button>
        </div>
      </article>)}
      {!visible.length && <Empty title="You're all caught up" />}
    </section>
  </div>
}
