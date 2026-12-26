import { Link, useLocation, useNavigate } from "react-router-dom"
import { api } from "../api"
import { useAction } from "../hooks"
import { Brand, ErrorText, Icon } from "../components/UI"

export default function AuthPage({ registering = false, signedIn }) {
  const navigate = useNavigate()
  const { state } = useLocation()
  const { run, busy, error } = useAction()
  function submit(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    run(async () => {
      if (registering) {
        await api("register/", "POST", data)
        navigate("/login", { state: { registered: data.username } })
      } else {
        signedIn(await api("login/", "POST", data))
      }
    })
  }
  return <main className="auth">
    <div className="authArt">
      <Brand />
      <div><p className="kicker">Team workspace</p>
        <h1>Good work<br />grows together.</h1>
        <p>Plan projects, share work and review progress with your team.</p>
      </div>
    </div>
    <div className="authBody">
      <form className="stack" onSubmit={submit}>
        <div><h2>{registering ? "Create your account" : "Welcome back"}</h2>
          <p>{registering ? "Set up your Grove workspace." : "Sign in to your workspace."}</p></div>
        {state?.registered && <p className="success">Account created. Sign in to continue.</p>}
        <label>Username<input autoComplete="username" name="username" required maxLength={150}
          defaultValue={state?.registered || ""} placeholder="Your username" /></label>
        {registering && <label>Email<input type="email" autoComplete="email" name="email" required
          placeholder="you@example.com" maxLength={254} /></label>}
        <label>Password<input type="password" name="password" autoComplete={registering ? "new-password" : "current-password"}
          required minLength={registering ? 8 : 1} maxLength={1024} placeholder={registering ? "At least 8 characters" : "Your password"} /></label>
        <ErrorText message={error} />
        <button disabled={busy}>{busy ? "Please wait…" : registering ? "Create account" : "Sign in"} <Icon name="ArrowRight" /></button>
        <p>{registering ? "Already registered? " : "New to Grove? "}
          <Link to={registering ? "/login" : "/register"}>{registering ? "Sign in" : "Create account"}</Link>
        </p>
      </form>
    </div>
  </main>
}
