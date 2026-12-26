import test from "node:test"
import assert from "node:assert/strict"
import { api } from "./api.js"

test("JSON writes include a fresh CSRF token and session credentials", async t => {
  const requests = []
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, ...options })
    return Response.json(url === "/api/csrf/" ? { csrfToken: "sample" } : { team_id: 4 })
  })
  const data = await api("teams/", "POST", { team_name: "Studio" })
  assert.equal(data.team_id, 4)
  assert.equal(requests[0].url, "/api/csrf/")
  assert.equal(requests[1].headers["X-CSRFToken"], "sample")
  assert.equal(requests[1].credentials, "same-origin")
  assert.equal(requests[1].headers["Content-Type"], "application/json")
  assert.deepEqual(JSON.parse(requests[1].body), { team_name: "Studio" })
})

test("duplicate requests surface an error instead of a success notice", async t => {
  t.mock.method(globalThis, "fetch", async url => url === "/api/csrf/"
    ? Response.json({ csrfToken: "sample" })
    : Response.json({ error: "Already pending" }, { status: 409 }))
  await assert.rejects(api("send-request/", "POST", { team_id: 9 }), /Already pending/)
})

test("file uploads keep the browser's multipart boundary", async t => {
  const file = new FormData()
  file.append("file", new Blob(["test"]), "notes.txt")
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "/api/csrf/") return Response.json({ csrfToken: "sample" })
    assert.equal(options.body, file)
    assert.equal(options.headers["Content-Type"], undefined)
    return Response.json({ id: 1 })
  })
  await api("tasks/2/attachments/", "POST", file)
})

test("a non-JSON proxy failure gives a readable error", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response("offline", { status: 502 }))
  await assert.rejects(api("me/"), /Django/)
})
