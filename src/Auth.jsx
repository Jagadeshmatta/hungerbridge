import { useState } from 'react'
import { db } from './supabase.js'
import Logo from './Logo.jsx'

export default function Auth() {
  const [isNew, setIsNew] = useState(false)
  const [msg, setMsg] = useState('')

  async function submit(e) {
    e.preventDefault()
    const { name, email, password } = Object.fromEntries(new FormData(e.target))
    const { data, error } = isNew
      ? await db.auth.signUp({ email, password, options: { data: { name } } })
      : await db.auth.signInWithPassword({ email, password })
    if (error) setMsg(error.message)
    else if (!data.session) setMsg('Check your email to confirm your account, then log in.')
  }

  return (
    <main className="login">
      <header><Logo /><h1>HungerBridge</h1></header>
      <h2>{isNew ? 'Create account' : 'Log in'}</h2>
      {msg && <p className="msg">{msg}</p>}
      <form onSubmit={submit}>
        {isNew && <input name="name" placeholder="Your name" required />}
        <input name="email" type="email" placeholder="Email" required />
        <input name="password" type="password" placeholder="Password (6+ characters)" minLength="6" required />
        <button>{isNew ? 'Sign up' : 'Log in'}</button>
      </form>
      <button className="link" onClick={() => { setIsNew(!isNew); setMsg('') }}>
        {isNew ? 'I already have an account' : 'New here? Create an account'}
      </button>
    </main>
  )
}
