import { Link } from "react-router-dom"
import { Badge, Empty, Icon, Avatar } from "./UI"
import { dateLabel, overdue, stages } from "../format"

export function TaskRow({ task }) {
  return <Link className="taskRow" to={"/tasks/" + task.id}>
    <Icon name={task.status === "completed" ? "CircleCheckBig" : "CircleDashed"} size={20} />
    <div className="grow"><strong>{task.task_name}</strong><small>{task.team_name} {task.project_name && " / " + task.project_name}</small></div>
    <Badge task value={task.status} />
    <span className={"due " + (overdue(task) ? "late" : "")}>{dateLabel(task.deadline)}</span>
    <Icon name="ChevronRight" size={16} />
  </Link>
}

export function TaskList({ tasks }) {
  return tasks.length ? <div className="rows">{tasks.map(t => <TaskRow key={t.id} task={t} />)}</div>
    : <Empty title="No tasks here yet" icon="ListChecks" />
}

export function Board({ tasks }) {
  return <div className="board">{Object.entries(stages).map(([key, title]) => {
    const items = tasks.filter(t => t.status === key)
    return <section className={"lane " + key} key={key}>
      <div className="row apart"><h3>{title}</h3><span className="number">{items.length}</span></div>
      {items.map(task => <Link key={task.id} to={"/tasks/" + task.id} className="taskCard">
        <Badge value={task.priority} />
        <h3>{task.task_name}</h3><small>{task.project_name || "No project"}</small>
        <div className="row apart"><span className={overdue(task) ? "late" : ""}><Icon name="CalendarDays" size={14} /> {dateLabel(task.deadline)}</span>
          <span title={task.assigned_to_username || "Unassigned"}><Avatar name={task.assigned_to_username || "?"} /></span></div>
      </Link>)}
      {!items.length && <div className="blankLane">No tasks</div>}
    </section>
  })}</div>
}
