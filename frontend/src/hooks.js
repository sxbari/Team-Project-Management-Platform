import { useEffect, useState } from "react"
import { api } from "./api"

// A single URL returns one object. Join multiple URLs with | for parallel reads.
export function useData(paths, version = 0) {
  const [state, setState] = useState({})
  useEffect(() => {
    let current = true
    const urls = paths.split("|")
    Promise.all(urls.map(url => api(url)))
      .then(values => {
        if (current) setState({ paths, data: values.length === 1 ? values[0] : values })
      })
      .catch(err => {
        if (current) setState({ paths, error: err.message })
      })
    return () => { current = false } // Ignore a late response after navigation.
  }, [paths, version])
  return paths === state.paths ? state : {}
}

// Buttons show a busy state while running. Failures keep the form open.
export function useAction() {
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  async function run(action) {
    if (busy) return
    setBusy(true)
    setError("")
    try {
      await action()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return { error, busy, run }
}
