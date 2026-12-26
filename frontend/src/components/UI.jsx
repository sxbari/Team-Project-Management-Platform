import { useEffect, useId, useRef } from "react"
import { shapes } from "./shapes"
import { stages } from "../format"

export function Icon({ name, size = 18 }) {
  return <svg width={size} height={size} fill="none" viewBox="0 0 24 24" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {shapes[name].map(([Tag, attrs], index) => <Tag key={index} {...attrs} />)}
  </svg>
}

export function Brand() {
  return <span className="brand"><img src="/favicon.svg" width="38" height="38" alt="" />Grove</span>
}

export function Avatar({ name = "?", square = false }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("")
  return <span className={`avatar tone-${name.charCodeAt(0) % 5} ${square ? "square" : ""}`} aria-hidden="true">
    {initials.toUpperCase()}
  </span>
}

export function Badge({ value, task = false }) {
  return <span className={"badge " + value}><i />{task ? stages[value] : value}</span>
}

export function PageTitle({ title, subtitle, children }) {
  return <div className="pageTitle">
    <div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
    {children && <div className="actions">{children}</div>}
  </div>
}

export function Empty({ icon = "Inbox", title, children }) {
  return <div className="empty"><Icon name={icon} size={28} /><h3>{title}</h3>{children}</div>
}

export function ErrorText({ message }) {
  return message ? <p className="error" role="alert">{message}</p> : null
}

export function Pending({ error, retry }) {
  return error ? <div className="panel stack"><ErrorText message={error} />
    <button className="secondary" onClick={retry || (() => window.location.reload())}>Try again</button></div>
    : <div className="loading" role="status"><span />Loading…</div>
}

export function Modal({ title, close, children }) {
  const dialog = useRef(null)
  const titleId = useId()
  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])
  return <dialog ref={dialog} aria-labelledby={titleId} onCancel={close}>
    <div className="row apart"><h2 id={titleId}>{title}</h2>
      <button type="button" className="plain icon" aria-label="Close" onClick={close}><Icon name="X" /></button>
    </div>
    {children}
  </dialog>
}

export function Search({ value, onChange, placeholder }) {
  return <label className="search"><Icon name="Search" />
    <input type="search" aria-label={placeholder} value={value} placeholder={placeholder}
      onChange={event => onChange(event.target.value)} />
  </label>
}

export function Progress({ tasks }) {
  const done = tasks.filter(task => task.status === "completed").length
  const percent = tasks.length ? Math.round(100 * done / tasks.length) : 0
  return <div className="progress"><div className="row apart small">
    <span>{done} of {tasks.length} completed</span><strong>{percent}%</strong>
  </div><progress max="100" value={percent} aria-label="Task completion" /></div>
}
