import { Link, useLocation } from "react-router-dom"
import { useState } from "react"
import { Avatar, Brand, ErrorText, Icon } from "./UI"
import { useAction } from "../hooks"
import { dateLabel } from "../format"

const navigation = [
  ["/homepage", "Overview", "LayoutGrid"], ["/tasks", "My tasks", "ListChecks"],
  ["/teams", "Teams", "Users"], ["/inbox", "Inbox", "Bell"],
]

export default function Shell({ user, teams, unread, signOut, refresh, children }) {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const { run, busy, error } = useAction()
  const current = navigation.find(([path]) => pathname.startsWith(path))
  const close = () => setOpen(false)
  return <div className="workspace" onKeyDown={e => { if (e.key === "Escape") close() }}>
    {open && <button className="scrim" aria-label="Close menu" onClick={close} />}
    <aside className={"sidebar" + (open ? " open" : "")}>
      <div className="row apart"><Link to="/homepage" onClick={close}><Brand /></Link>
        <button className="plain mobile" onClick={close} aria-label="Close"><Icon name="X" /></button></div>
      <nav onClick={close} aria-label="Workspace">
        {navigation.map(([path, name, icon]) => <Link key={path} to={path} className={pathname === path ? "selected" : ""}>
          <Icon name={icon} size={20} />{name}
          {name === "Inbox" && unread > 0 && <span className="count">{unread}</span>}
        </Link>)}
        <div className="sideLabel">Your teams</div>
        {teams.map(team => <Link key={team.team_id} className={pathname === "/teams/" + team.team_id ? "selected" : ""}
          to={"/teams/" + team.team_id}><Avatar name={team.team_name} square /><span className="truncate">{team.team_name}</span>
        </Link>)}
        <Link to="/teams?tab=explore"><Icon name="Compass" />Explore teams</Link>
      </nav>
      <ErrorText message={error} />
      <div className="account row"><Avatar name={user.username} />
        <div className="grow"><strong className="truncate">{user.username}</strong><small className="truncate">{user.email}</small></div>
        <button className="plain icon" title="Sign out" aria-label="Sign out" disabled={busy} onClick={() => run(signOut)}>
          <Icon name="LogOut" /></button></div>
    </aside>
    <div className="surface">
      <header className="topbar row apart">
        <div className="row"><button className="plain mobile icon" aria-label="Open menu" onClick={() => setOpen(true)}><Icon name="Menu" /></button>
          <span className="crumb">Workspace</span><Icon name="ChevronRight" size={14} /><strong>{current?.[1]}</strong></div>
        <div className="row"><span className="today">{dateLabel(new Date())}</span>
          <button className="plain icon" title="Refresh" aria-label="Refresh" onClick={refresh}><Icon name="RefreshCw" size={16} /></button>
          <Link to="/inbox" className="inboxLink" aria-label={`Inbox, ${unread} unread`}><Icon name="Bell" size={20} />{unread > 0 && <i />}</Link>
        </div>
      </header>
      <main className="content">{children}</main>
    </div>
  </div>
}
