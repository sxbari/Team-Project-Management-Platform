// Vite forwards /api to Django. The session cookie identifies the user.
let tokenRequest

async function csrfToken() {
  // Several buttons may be pressed while the first token is loading.
  if (!tokenRequest) {
    tokenRequest = api("csrf/").then(data => data.csrfToken).finally(() => {
      tokenRequest = null
    })
  }
  return tokenRequest
}

export async function api(path, method = "GET", data) {
  const options = { method, credentials: "same-origin", headers: {} }
  if (method !== "GET") {
    options.headers["X-CSRFToken"] = await csrfToken()
    if (data instanceof FormData) {
      options.body = data // The browser adds the multipart file boundary.
    } else if (data !== undefined) {
      options.headers["Content-Type"] = "application/json"
      options.body = JSON.stringify(data)
    }
  }
  const response = await fetch("/api/" + path, options)
  const result = await response.json().catch(() => null)
  if (response.status === 401 && !["login/", "me/"].includes(path)) {
    window.dispatchEvent(new Event("session-ended"))
  }
  if (!response.ok || !result || result.error) {
    const fallback = response.status === 403
      ? "Permission denied. Refresh the page and try again."
      : "Could not reach the server. Check that Django is running."
    const error = new Error(result?.error || fallback)
    error.status = response.status
    throw error
  }
  return result
}
