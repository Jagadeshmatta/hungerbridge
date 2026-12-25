import { useCallback, useEffect, useRef, useState } from 'react'
import { db } from './supabase.js'
import Auth from './Auth.jsx'
import Logo from './Logo.jsx'
import FoodMap from './FoodMap.jsx'
import './App.css'

const RADIUS_KM = 15

const locate = () => new Promise((done, fail) =>
  navigator.geolocation.getCurrentPosition(
    p => done({ lat: p.coords.latitude, lng: p.coords.longitude }),
    () => fail(new Error('Please allow location access')),
    { enableHighAccuracy: true, timeout: 10000 }))

export default function App() {
  const [session, setSession] = useState(undefined)
  useEffect(() => {
    db.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = db.auth.onAuthStateChange((_, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  if (session === undefined) return null
  return session ? <Home key={session.user.id} user={session.user} /> : <Auth />
}

function Home({ user }) {
  const [tab, setTab] = useState('Find food')
  const [items, setItems] = useState([])
  const [here, setHere] = useState(null)
  const [spot, setSpot] = useState(null)
  const [msg, setMsg] = useState('')
  const seen = useRef(null)
  const [search, setSearch] = useState('')
  const [type, setType] = useState('All')
  const [showMap, setShowMap] = useState(false)
  const [stats, setStats] = useState(null)

  const load = useCallback(async () => {
    const { data, error } = await db.rpc('feed', { p_lat: here?.lat ?? null, p_lng: here?.lng ?? null })
    if (error) return setMsg(error.message)
    setItems(data)
    db.rpc('impact').then(r => setStats(r.data?.[0]))
    if (!here) return
    const near = data.filter(f => !f.mine && f.km <= RADIUS_KM && new Date(f.expires_at) > new Date())
    const fresh = seen.current ? near.filter(f => !seen.current.has(f.id)) : []
    seen.current = new Set(near.map(f => f.id))
    for (const f of fresh) {
      const text = `${f.title}, ${f.km.toFixed(1)} km away`
      setMsg(`New donation nearby: ${text}`)
      try { if (Notification.permission === 'granted') new Notification('HungerBridge', { body: text }) } catch { /* banner still shows */ }
    }
  }, [here])

  useEffect(() => { locate().then(setHere).catch(e => setMsg(e.message)) }, [])
  useEffect(() => {
    load()
    const timer = setInterval(load, 15000)
    return () => clearInterval(timer)
  }, [load])

  async function run(request, done) {
    const { data, error } = await request
    setMsg(error ? error.message : done(data))
    load()
  }

  async function post(e) {
    e.preventDefault()
    const form = e.target
    if (!spot) return setMsg('Tap "Add my location" first')
    const f = Object.fromEntries(new FormData(form))
    const { error } = await db.from('listings').insert({
      title: f.title.trim(), servings: Number(f.servings), address: f.address.trim(), ...spot,
      food_type: f.food_type, phone: f.phone,
      expires_at: new Date(Date.now() + f.hours * 3600000).toISOString(),
    })
    if (error) return setMsg(error.message)
    form.reset(); setSpot(null); setMsg('Food posted'); setTab('Find food'); load()
  }

  const live = f => new Date(f.expires_at) > new Date()

  const open = items.filter(f => !f.mine && live(f) && (type === 'All' || f.food_type === type) &&
    f.title.toLowerCase().includes(search.toLowerCase()))
    .sort((x, y) => (x.km ?? 1e9) - (y.km ?? 1e9))

  function collect(e, id) {
    e.preventDefault()
    run(db.rpc('collect_food', { p_listing: id, p_code: new FormData(e.target).get('code') }), n => `Handed over to ${n}`)
    e.target.reset()
  }

  const card = f => (
    <div className="card" key={f.id}>
      <h3>{f.title} <span className={'tag ' + f.food_type}>{f.food_type}</span></h3>
      <p>{f.servings - f.taken} of {f.servings} packets left
        {f.km != null && `, ${f.km.toFixed(1)} km away`}
        {!live(f) ? ', closed' : `, until ${new Date(f.expires_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}</p>
      <p className="small">Posted {new Date(f.created_at).toLocaleString()}</p>
      {f.code && <p>{f.collected ? '✅ Collected' : <>Show this pickup code to the donor: <b className="code">{f.code}</b></>}</p>}
      {f.address && <>
        {!f.mine && <p><a href={`tel:${f.phone}`}>📞 Call donor</a></p>}
        <p>📍 {f.address}</p>
        {!f.mine && <a href={`https://www.google.com/maps/dir/?api=1&destination=${f.lat},${f.lng}`} target="_blank" rel="noreferrer">🗺️ Get directions</a>}
      </>}
      {f.mine ? <>
        <p>Claimed by: {f.claimants || 'nobody yet'}</p>
        {f.taken > 0 && <form className="row" onSubmit={e => collect(e, f.id)}>
          <input name="code" inputMode="numeric" pattern="[0-9]{4}" placeholder="Pickup code" required />
          <button>Confirm</button>
        </form>}
        {live(f) && f.taken === 0 && <button onClick={() => run(db.from('listings').delete().eq('id', f.id), () => 'Removed')}>Remove</button>}
      </> : f.my_status ? <>
        <p><b>{f.my_status === 'confirmed' ? 'Reserved for you' : 'You are on the waitlist'}</b></p>
        {live(f) && !f.collected && <button onClick={() => run(db.rpc('cancel_claim', { p_listing: f.id }), () => 'Claim cancelled')}>Cancel claim</button>}
      </> : <button onClick={() => run(db.rpc('claim_food', { p_listing: f.id }),
          s => s === 'confirmed' ? 'Reserved. The address is now on the card.' : 'All taken. You are on the waitlist.')}>
          {f.taken < f.servings ? 'Claim a packet' : 'Join waitlist'}</button>}
    </div>
  )

  const list = (rows, empty) => rows.length ? rows.map(card) : <p>{empty}</p>

  return (
    <main>
      <header>
        <Logo /><h1>HungerBridge</h1>
        <button className="link" onClick={() => db.auth.signOut()}>Log out</button>
      </header>
      <p>Hello, {user.user_metadata.name}</p>
      <nav>
        {['Find food', 'Donate', 'History'].map(n =>
          <button key={n} className={tab === n ? 'active' : ''} onClick={() => { setTab(n); setMsg('') }}>{n}</button>)}
      </nav>
      {msg && <p className="msg">{msg}</p>}

      {tab === 'Find food' && <>
        {window.Notification && Notification.permission === 'default' &&
          <button onClick={() => Notification.requestPermission().then(() => setMsg('Alert setting saved'))}>🔔 Turn on nearby alerts</button>}
        {stats && <div className="stats">
          <div><b>{stats.packets}</b>packets collected</div>
          <div><b>{stats.donations}</b>donations</div>
          <div><b>{stats.people}</b>people helped</div>
        </div>}
        <div className="row">
          <input placeholder="Search food" value={search} onChange={e => setSearch(e.target.value)} />
          <select value={type} onChange={e => setType(e.target.value)}><option>All</option><option>Veg</option><option>Non-veg</option></select>
          <button onClick={() => setShowMap(!showMap)}>{showMap ? 'List' : 'Map'}</button>
        </div>
        {showMap ? <FoodMap here={here} foods={open} /> : list(open, 'No food listed right now.')}
      </>}

      {tab === 'Donate' && (
        <form onSubmit={post}>
          <input name="title" placeholder="What food?" minLength="2" maxLength="80" required />
          <input name="servings" type="number" min="1" max="500" placeholder="Number of packets" required />
          <input name="address" placeholder="Full pickup address and landmark" minLength="5" maxLength="200" required />
          <select name="food_type"><option>Veg</option><option>Non-veg</option></select>
          <input name="phone" type="tel" pattern="[0-9]{10}" placeholder="10-digit phone number" required />
          <select name="hours" defaultValue="2">
            {[1, 2, 4, 8].map(h => <option key={h} value={h}>Good for {h} hour{h > 1 ? 's' : ''}</option>)}
          </select>
          <button type="button" onClick={() => locate().then(setSpot).catch(e => setMsg(e.message))}>
            {spot ? '✅ Location added' : '📍 Add my location'}</button>
          <label className="check"><input type="checkbox" required />The food is fresh, covered and safe to eat</label>
          <button className="active">Post food</button>
        </form>
      )}

      {tab === 'History' && <>
        <h2>My donations</h2>
        {list(items.filter(f => f.mine), 'You have not donated yet.')}
        <h2>Received</h2>
        {list(items.filter(f => f.my_status === 'confirmed'), 'Nothing received yet.')}
      </>}
    </main>
  )
}
