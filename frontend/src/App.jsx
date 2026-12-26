import { useEffect, useState } from "react"
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom"
import { api } from "./api"
import { Pending } from "./components/UI"
import Shell from "./components/Shell"
import AuthPage from "./pages/AuthPage"
import HomePage from "./pages/HomePage"
import TeamsPage from "./pages/TeamsPage"
import TeamPage from "./pages/TeamPage"
import MyTasksPage from "./pages/MyTasksPage"
import TaskPage from "./pages/TaskPage"
import InboxPage from "./pages/InboxPage"
import { useData } from "./hooks"

function Workspace({ user, signOut }) {
  const [version, setVersion] = useState(0)
  const [tick, setTick] = useState(0)
  const [toast, setToast] = useState("")
  const location = useLocation()
  const teamsQuery = useData("my-teams/", version)
  const inbox = useData("notifications/", version + "-" + tick)
  const refresh = () => setVersion(old => old + 1)
  function changed(message) {
    refresh()
    if (message) setToast(message)
  }
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) setTick(t => t + 1)
    }, 30000)
    const focus = () => setVersion(old => old + 1)
    window.addEventListener("focus", focus)
    return () => {
      clearInterval(timer)
      window.removeEventListener("focus", focus)
    }
  }, [])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(""), 3500)
    return () => clearTimeout(timer)
  }, [toast])
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])
  if (!teamsQuery.data) return <Pending error={teamsQuery.error} retry={refresh} />
  const shared = { user, teams: teamsQuery.data.teams, version, changed, refresh }
  const notices = inbox.data?.notifications || []
  return <Shell {...shared} signOut={signOut} unread={notices.filter(n => !n.is_read).length}>
    <Routes>
      <Route path="/homepage" element={<HomePage {...shared} />} />
      <Route path="/teams" element={<TeamsPage {...shared} />} />
      <Route path="/teams/:id" element={<TeamPage key={location.pathname} {...shared} />} />
      <Route path="/tasks" element={<MyTasksPage {...shared} />} />
      <Route path="/tasks/:id" element={<TaskPage key={location.pathname} {...shared} />} />
      <Route path="/inbox" element={inbox.data
        ? <InboxPage {...shared} notices={notices} /> : <Pending error={inbox.error} retry={refresh} />} />
      <Route path="*" element={<Navigate to="/homepage" replace />} />
    </Routes>
    {toast && <div className="toast" role="status">{toast}</div>}
  </Shell>
}

function Session() {
  const [user, setUser] = useState(undefined)
  const [error, setError] = useState("")
  const navigate = useNavigate()
  useEffect(() => {
    let current = true
    const end = () => setUser(null)
    window.addEventListener("session-ended", end)
    api("me/").then(data => {
      if (current) setUser(data)
    }).catch(err => {
      if (!current) return
      if (err.status === 401) setUser(null)
      else setError(err.message)
    })
    return () => {
      current = false
      window.removeEventListener("session-ended", end)
    }
  }, [])
  function signedIn(account) {
    setUser(account)
    navigate("/homepage", { replace: true })
  }
  async function signOut() {
    await api("logout/", "POST")
    setUser(null)
    navigate("/login", { replace: true })
  }
  if (user === undefined) return <Pending error={error} />
  if (user) return <Workspace user={user} signOut={signOut} />
  return <Routes>
    <Route path="/register" element={<AuthPage key="register" registering />} />
    <Route path="/login" element={<AuthPage key="login" signedIn={signedIn} />} />
    <Route path="*" element={<Navigate to="/login" replace />} />
  </Routes>
}

export default function App() {
  return <BrowserRouter><Session /></BrowserRouter>
}
