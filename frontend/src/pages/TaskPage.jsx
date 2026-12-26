import { useState } from "react"
import { Link, useParams } from "react-router-dom"
import { api } from "../api"
import { useAction, useData } from "../hooks"
import { overdue, stamp } from "../format"
import { Avatar, Badge, ErrorText, Icon, PageTitle, Pending } from "../components/UI"
import { TaskForm } from "../components/Forms"

function Editor({ task, close, changed, version }) {
  const base = "teams/" + task.team_id + "/"
  const { data, error } = useData(base + "members/|" + base + "projects/", version)
  if (!data) return <Pending error={error} />
  return <TaskForm members={data[0].details} projects={data[1].projects} task={task} close={close} changed={changed} />
}

function Work({ task, user, changed }) {
  const { busy, error, run } = useAction()
  const canSubmit = user.id === task.assigned_to
  const open = task.status === "pending" || task.status === "inprogress"
  function post(path, values, message) {
    run(async () => {
      await api(`tasks/${task.id}/${path}/`, "POST", values)
      changed(message)
    })
  }
  function submit(event) {
    event.preventDefault()
    post("submit", { description: event.currentTarget.elements.description.value }, "Submitted for review")
  }
  function review(event, submission) {
    event.preventDefault()
    const decision = event.nativeEvent.submitter?.value
    if (!decision) return
    post("review", { submission_id: submission.id, review_status: decision,
      feedback: event.currentTarget.elements.feedback.value },
    decision === "approved" ? "Work approved" : "Changes requested")
  }
  return <section className="panel stack">
    <div className="row apart"><h2>Work &amp; review</h2><Badge task value={task.status} /></div>
    <ErrorText message={error} />
    {open && (canSubmit || task.is_leader) && <div className="actions">
      <button className="secondary" disabled={busy} onClick={() =>
        post("update-status", { status: task.status === "pending" ? "inprogress" : "pending" }, "Status updated")}>
        {task.status === "pending" ? "Start work" : "Move back to To do"}</button>
    </div>}
    {task.status === "completed" && task.is_leader &&
      <div><button className="secondary" disabled={busy}
        onClick={() => post("update-status", { status: "inprogress" }, "Task reopened")}>Reopen task</button></div>}
    {open && canSubmit && <form onSubmit={submit} className="stack">
      <label>Submission notes<textarea required maxLength={5000} name="description"
        placeholder="Summarise your work or paste a link. Upload files in Attachments." /></label>
      <div><button disabled={busy}>Submit for review <Icon name="Send" size={16} /></button></div>
    </form>}
    {open && !canSubmit && <p>{task.assigned_to ? "Waiting for the assignee to submit work." : "A team leader can assign this task using Edit task."}</p>}
    {task.submissions.map(sub => <article key={sub.id} className="submission stack">
      <div className="row apart"><div><strong>{sub.username}</strong><small>{stamp(sub.submitted_at)}</small></div><Badge value={sub.review_status} /></div>
      <p className="copy">{sub.description}</p>
      {sub.feedback && <div className="feedback"><strong>Leader feedback</strong><p className="copy">{sub.feedback}</p></div>}
      {task.is_leader && sub.review_status === "pending" && <form className="stack" onSubmit={e => review(e, sub)}>
        <label>Feedback<textarea name="feedback" maxLength={5000} placeholder="Explain what should change if returning the work." /></label>
        <div className="actions">
          <button value="approved" disabled={busy}>Approve work</button>
          <button value="rejected" disabled={busy} className="secondary">Request changes</button>
        </div>
      </form>}
    </article>)}
  </section>
}

function Discussion({ comments, changed, base }) {
  const { busy, error, run } = useAction()
  function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    run(async () => {
      await api(base + "comments/", "POST", { content: form.elements.content.value })
      form.reset()
      changed("Comment added")
    })
  }
  return <section className="panel stack"><h2>Discussion · {comments.length}</h2>
    {comments.map(c => <div className="row start" key={c.id}>
      <Avatar name={c.username} /><div><strong>{c.username}</strong><small>{stamp(c.created_at)}</small><p className="copy">{c.content}</p></div>
    </div>)}
    <form onSubmit={submit} className="stack">
      <label>Comment<textarea name="content" required maxLength={3000} placeholder="Share an update with your team…" /></label>
      <ErrorText message={error} /><div><button disabled={busy} className="secondary"><Icon name="MessageSquare" />Post comment</button></div>
    </form>
  </section>
}

function Files({ files, task, user, base, changed }) {
  const { busy, error, run } = useAction()
  function upload(event) {
    event.preventDefault()
    const form = event.currentTarget
    run(async () => {
      await api(base + "attachments/", "POST", new FormData(form))
      form.reset()
      changed("Attachment uploaded")
    })
  }
  function remove(file) {
    if (!window.confirm("Delete " + file.file_name + "?")) return
    run(async () => {
      await api("attachments/" + file.id + "/", "DELETE")
      changed("Attachment deleted")
    })
  }
  return <section className="panel stack"><h2>Attachments</h2>
    {files.map(file => <div key={file.id} className="row">
      <div className="grow"><a href={file.url} download><Icon name="Download" size={15} />{file.file_name}</a>
        <small>{file.username} · {stamp(file.uploaded_at)}</small></div>
      {(task.is_leader || file.uploaded_by === user.id) &&
        <button aria-label="Delete file" disabled={busy} className="plain danger icon" onClick={() => remove(file)}><Icon name="Trash2" /></button>}
    </div>)}
    <form onSubmit={upload} className="stack">
      <label>File up to 10 MB<input name="file" type="file" required /></label>
      <ErrorText message={error} /><button disabled={busy} className="secondary"><Icon name="Paperclip" />Upload file</button>
    </form>
  </section>
}

export default function TaskPage({ user, changed, version, refresh }) {
  const { id } = useParams()
  const base = "tasks/" + id + "/"
  const [editing, setEditing] = useState(false)
  const { data, error } = useData([base, base + "comments/", base + "attachments/"].join("|"), version)
  if (!data) return <Pending error={error} retry={refresh} />
  const [task, { comments }, { attachments }] = data
  return <div className="stack">
    <div><Link to={"/teams/" + task.team_id}><Icon name="ArrowLeft" size={16} />{task.team_name}</Link></div>
    <PageTitle title={task.task_name}>
      {task.is_leader && ["pending", "inprogress"].includes(task.status) &&
        <button className="secondary" onClick={() => setEditing(true)}><Icon name="Pencil" />Edit task</button>}
    </PageTitle>
    <div className="columns">
      <div className="stack">
        <section className="panel stack"><h2>Description</h2><p className="copy">{task.description}</p></section>
        <Work task={task} user={user} changed={changed} />
        <Discussion comments={comments} changed={changed} base={base} />
      </div>
      <div className="stack">
        <section className="panel stack"><h2>Details</h2>
          <div><small>Assigned to</small><strong>{task.assigned_to_username || "Unassigned"}</strong></div>
          <div><small>Project</small><strong>{task.project_name || "No project"}</strong></div>
          <div><small>Priority</small><Badge value={task.priority} /></div>
          <div><small>Due</small><strong className={overdue(task) ? "late" : ""}>{stamp(task.deadline)}</strong></div>
          {task.completed_at && <div><small>Completed</small><strong>{stamp(task.completed_at)}</strong></div>}
        </section>
        <Files files={attachments} task={task} base={base} changed={changed} user={user} />
      </div>
    </div>
    {editing && <Editor task={task} close={() => setEditing(false)} changed={changed} version={version} />}
  </div>
}
