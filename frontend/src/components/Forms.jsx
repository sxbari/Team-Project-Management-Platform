import { api } from "../api"
import { localTime } from "../format"
import { useAction } from "../hooks"
import { ErrorText, Modal } from "./UI"

// Each editor supplies its fields and converts the submitted form into API data.
function Editor({ title, save, close, onSaved, children }) {
  const { run, busy, error } = useAction()
  function submit(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    run(async () => {
      const result = await save(values)
      if (onSaved) onSaved(result)
      else close()
    })
  }
  return <Modal title={title} close={close}>
    <form className="stack" onSubmit={submit}>
      {children}
      <ErrorText message={error} />
      <div className="actions end">
        <button className="secondary" type="button" onClick={close}>Cancel</button>
        <button disabled={busy}>{busy ? "Saving…" : title}</button>
      </div>
    </form>
  </Modal>
}

export function TeamForm({ team, close, saved }) {
  async function save(values) {
    if (team) return api(`teams/${team.team_id}/`, "PUT", values)
    return api("teams/", "POST", values)
  }
  return <Editor title={team ? "Save team" : "Create team"} onSaved={saved} close={close} save={save}>
    <label>Team name<input name="team_name" required maxLength={100} defaultValue={team?.team_name} placeholder="Design studio" /></label>
    <label>Description<textarea name="description" defaultValue={team?.team_description} maxLength={500}
      placeholder="What does your team work on?" required /></label>
    <small>Everyone browsing teams can see the name and description.</small>
  </Editor>
}

export function ProjectForm({ project, teamId, close, changed }) {
  async function save(values) {
    if (project.id) await api(`projects/${project.id}/`, "PUT", values)
    else await api(`teams/${teamId}/projects/`, "POST", values)
    changed("Project saved")
  }
  return <Editor title={project.id ? "Save project" : "Create project"} close={close} save={save}>
    <label>Project name<input required maxLength={100} name="name" defaultValue={project.name} /></label>
    <label>Description<textarea maxLength={500} name="description" defaultValue={project.description} /></label>
  </Editor>
}

export function TaskForm({ task, teamId, members, projects, close, changed }) {
  async function save(values) {
    const data = { ...values, deadline: new Date(values.deadline).toISOString(),
      assigned_to: Number(values.assigned_to) || null, project_id: Number(values.project_id) || null }
    if (task.id) await api(`tasks/${task.id}/update/`, "PUT", data)
    else await api(`teams/${teamId}/create-task/`, "POST", data)
    changed(task.id ? "Task updated" : "Task created")
  }
  return <Editor title={task.id ? "Save task" : "Create task"} close={close} save={save}>
    <label>Task name<input name="task_name" defaultValue={task.task_name} required maxLength={150} /></label>
    <label>Description<textarea name="description" defaultValue={task.description} required maxLength={500} /></label>
    <div className="pair">
      <label>Project<select name="project_id" defaultValue={task.project_id || ""}>
        <option value="">No project</option>
        {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
      <label>Assignee<select name="assigned_to" defaultValue={task.assigned_to || ""}>
        <option value="">Unassigned</option>
        {members.map(m => <option key={m.id} value={m.user_id}>{m.username}</option>)}
      </select></label>
    </div>
    <div className="pair">
      <label>Due date and time<input type="datetime-local" name="deadline" required defaultValue={localTime(task.deadline)} /></label>
      <label>Priority<select name="priority" defaultValue={task.priority || "medium"}>
        <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
      </select></label>
    </div>
  </Editor>
}

export function MeetingForm({ meeting, teamId, close, changed }) {
  async function save(values) {
    const data = { ...values, scheduled_at: new Date(values.scheduled_at).toISOString() }
    if (meeting.id) await api(`meetings/${meeting.id}/`, "PUT", data)
    else await api(`teams/${teamId}/meetings/`, "POST", data)
    changed("Meeting saved")
  }
  return <Editor title={meeting.id ? "Save meeting" : "Schedule meeting"} close={close} save={save}>
    <label>Title<input required maxLength={200} name="title" defaultValue={meeting.title} /></label>
    <label>Date and time<input type="datetime-local" required name="scheduled_at" defaultValue={localTime(meeting.scheduled_at)} /></label>
    <label>Meeting link<input type="url" maxLength={200} name="meeting_link" placeholder="https://…" defaultValue={meeting.meeting_link || ""} /></label>
    <label>Agenda<textarea name="description" maxLength={2000} defaultValue={meeting.description} /></label>
  </Editor>
}
