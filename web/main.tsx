import { useVoice, ReadReply, canSendDraft } from './voice.js'
import { createRoot } from 'react-dom/client'
import { trackWhileActive } from './tracking.js'
import { useEffectEvent, useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  ArrowUpRight,
  BaggageClaim,
  ChefHat,
  Clock3,
  Flame,
  Leaf,
  LogOut,
  MapPin,
  ReceiptText,
  ShoppingBag,
  Sparkles,
  UserRound,
  Utensils,
  Wallet,
  X,
} from 'lucide-react'
import { Auth } from './Auth.js'
import { Bowl } from './Bowl.js'
import { post, stream, demo, type EventData } from './api.js'
import type { Cart, Order } from '../src/genie/client.js'
import './style.css'

const prompts = [
  {
    title: 'Something spicy',
    text: 'Order something spicy under ₹300 in 30 minutes, vegetarian and no peanuts',
    icon: Flame,
  },
  { title: 'Quick lunch', text: 'Find me lunch within 30 minutes', icon: Clock3 },
  { title: 'On a budget', text: 'Show me meals under ₹250', icon: Wallet },
  { title: 'Pick for me', text: 'Pick a vegetarian dish from Dosa Junction 7', icon: Leaf },
  { title: 'My usual', text: 'My usual', icon: ReceiptText },
]
type Message = { user: string; reply: string; trace: EventData[]; progress?: string }
const amount = (p: number) => '₹' + p / 100
function Trace({ trace }: { trace: EventData[] }) {
  return trace.length ? (
    <details>
      <summary>
        {trace.length} tool call{trace.length > 1 ? 's' : ''}
      </summary>
      {trace.map((e, i) => (
        <div className="trace" key={i}>
          <b>{e.tool}</b>
          <code>{JSON.stringify(e.args)}</code>
          <span className={e.error ? 'error' : ''}>{e.summary}</span>
        </div>
      ))}
    </details>
  ) : null
}
function App() {
  const [input, type] = useState(''),
    [messages, setMessages] = useState<Message[]>([])
  const [cart, setCart] = useState<Cart>(),
    [order, setOrder] = useState<Order>()
  const [busy, wait] = useState(true),
    [auth, showAuth] = useState(false),
    [drawer, showCart] = useState(false),
    [preview, confirm] = useState(false)
  const state = useRef(sessionStorage.getItem('state') || ''),
    bottom = useRef<HTMLDivElement>(null)
  const [trackingError, showError] = useState(false)
  const voice = useVoice(type)
  const allowed = canSendDraft(input, voice.dictated)
  const profile = cart?.constraints ?? demo
  const count = cart?.items.reduce((n, i) => n + i.quantity, 0) || 0
  function save(s = '') {
    state.current = s
    sessionStorage.setItem('state', s)
  }
  async function restore() {
    wait(true)
    try {
      await stream('', state.current, false, (e) => {
        if (e.cart) setCart(e.cart)
        if (e.order) setOrder(e.order)
        if (e.done) save(e.state)
      })
    } catch {
      save()
      setCart(undefined)
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    void restore()
  }, [])
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'nearest' })
  }, [messages])
  const trackingId =
    !busy && order && !['DELIVERED', 'CANCELLED'].includes(order.status)
      ? order.order_id
      : undefined
  const track = useEffectEvent(async (signal: AbortSignal, watch = false) => {
    let renew = false
    if (!order || !trackingId) return false
    try {
      await stream(
        '',
        state.current,
        watch ? 'watch' : true,
        (e) => {
          if (e.renew) renew = true
          if (signal.aborted || !e.order) return
          showError(false)
          if (e.order.status !== order.status) {
            setOrder(e.order)
            setMessages((old) => [
              ...old,
              {
                user: '',
                reply: 'Order update · ' + e.order!.status.replaceAll('_', ' '),
                trace: [
                  {
                    tool: 'track_order',
                    args: { order_id: order.order_id },
                    summary: e.order!.status,
                  },
                ],
              },
            ])
          }
        },
        signal,
      )
    } catch {
      if (!signal.aborted) showError(true)
    }
    return renew
  })
  useEffect(() => {
    if (trackingId) return trackWhileActive(
      async (signal) => { await track(signal) },
      (signal) => track(signal, true),
    )
  }, [trackingId])
  async function send(message: string) {
    if (!message.trim() || busy) return
    voice.clear()
    type('')
    wait(true)
    confirm(false)
    showCart(false)
    const msg: Message = { user: message, reply: '', trace: [], progress: 'Opening your cart' }
    const render = () => setMessages([...messages, { ...msg }])
    render()
    try {
      if (!cart) await post('/api/eval/token', demo)
      await stream(message, state.current, false, (e) => {
        if (e.progress) msg.progress = e.progress
        if (e.tool) {
          msg.trace = [...msg.trace, e]
          msg.progress = 'Checking your order'
        }
        if (e.delta) {
          msg.reply += e.delta
          msg.progress = ''
        }
        if (e.cart) setCart(e.cart)
        if (e.order) setOrder(e.order)
        if (e.done) {
          save(e.state)
          confirm(!!e.preview)
          msg.progress = ''
        }
        render()
      })
    } catch (e) {
      msg.progress = ''
      msg.reply = (e as Error).message
      render()
    } finally {
      wait(false)
    }
  }
  function reset() {
    voice.clear()
    type('')
    save()
    setMessages([])
    setCart(undefined)
    setOrder(undefined)
    showAuth(false)
    confirm(false)
    showCart(false)
    showError(false)
  }
  return (
    <>
      <header>
        <div className="brand">
          <span>
            <ChefHat />
          </span>
          Twiggy <em>Genie</em>
        </div>
        <div className="location">
          <MapPin size={16} />
          {profile.city}
        </div>
        <button className="mobile" aria-label="Open cart" onClick={() => showCart(true)}>
          <ShoppingBag size={20} />
          {count}
        </button>
        <button className="account" disabled={busy} onClick={() => showAuth(true)}>
          <UserRound size={17} />
          {cart ? (profile.address === demo.address ? 'Demo' : 'Account') : 'Sign in'}
        </button>
        {cart && (
          <button
            disabled={busy}
            aria-label="Sign out"
            onClick={async () => {
              await post('/logout', {})
              reset()
            }}
          >
            <LogOut size={17} />
          </button>
        )}
      </header>
      <main>
        <section className="chat">
          <div className="scroll">
            {!messages.length ? (
              <div className="welcome">
                <Bowl />
                <h1>
                  What are you <em>craving?</em>
                </h1>
                <p>Tell me your mood, budget or dietary needs.</p>
                <div className="prompts">
                  {prompts.map(({ title, text, icon: Icon }) => (
                    <button key={title} disabled={busy} onClick={() => send(text)}>
                      <span>
                        <Icon size={19} />
                      </span>
                      {title}
                      <ArrowUpRight size={16} />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="thread" aria-live="polite">
                {messages.map((m, i) => (
                  <article key={i}>
                    {m.user && <div className="user">{m.user}</div>}
                    <strong>
                      <Sparkles size={16} /> Genie
                    </strong>
                    <Trace trace={m.trace} />
                    <div className="answer">{m.progress || m.reply}</div>
                    {!m.progress && m.reply && !voice.listening && <ReadReply text={m.reply} />}
                  </article>
                ))}
                {preview && (
                  <div className="actions">
                    <button disabled={busy} className="primary" onClick={() => send('yes')}>
                      Yes, confirm
                    </button>
                    <button disabled={busy} onClick={() => send('no')}>
                      No thanks
                    </button>
                  </div>
                )}
                {trackingError && <p>Tracking delayed. Retrying automatically.</p>}
                <div ref={bottom} />
              </div>
            )}
          </div>
          <footer>
            <form
              className="compose"
              onSubmit={(e) => {
                e.preventDefault()
                if (allowed && !voice.listening) void send(input)
              }}
            >
              <input
                aria-label="Message Genie"
                placeholder={busy ? 'One moment…' : 'Ask Genie for a meal…'}
                value={input}
                maxLength={650}
                readOnly={voice.listening}
                onChange={(e) => {
                  if (!e.target.value) voice.clear()
                  type(e.target.value)
                }}
              />
              {!busy && !input && voice.button}
              <button className="primary" aria-label="Send" disabled={busy || !allowed || voice.listening}>
                <ArrowUp />
              </button>
            </form>
            <div role="status" className="voice-note">
              {input.length > 650 ? 'Shorten your message to 650 characters.' :
                voice.dictated && !allowed ? 'Clear this draft and type yes, or tap Yes, confirm.' : voice.notice}
            </div>
            <small>
              {!cart ? 'Start in demo mode or sign in. ' : ''}Simulated orders only · No payments
            </small>
          </footer>
        </section>
        {drawer && <div className="backdrop" onClick={() => showCart(false)} />}
        <aside className={drawer ? 'open' : ''}>
          <div className="bag">
            <h2>
              <ShoppingBag size={22} /> Your cart <span>{count}</span>
              <button className="mobile" onClick={() => showCart(false)} aria-label="Close cart">
                <X />
              </button>
            </h2>
            {!count ? (
              <div className="empty">
                <div>
                  <ReceiptText size={42} strokeWidth={1.4} />
                </div>
                <b>Your cart is empty</b>
                <p>
                  Items you add in chat will
                  <br />
                  appear here.
                </p>
              </div>
            ) : (
              <>
                {cart?.items.map((i) => (
                  <div className="item" key={i.id}>
                    <b>
                      {i.quantity} × {i.name}
                    </b>
                    <span>{amount(i.price_paise * i.quantity)}</span>
                    <small>
                      {i.id} · {i.veg_type} · Spice {i.spice_level}/5
                      <br />
                      Allergens: {i.allergens?.join(', ') || (i.allergens ? 'none declared' : 'unknown')}
                    </small>
                  </div>
                ))}
                {cart && (
                  <>
                    <div className="total">
                      Total <b>{amount(cart.total_paise)}</b>
                    </div>
                    <p>
                      <Clock3 size={15} /> {cart.eta_minutes} min to {profile.address || profile.city}
                    </p>
                    <button className="primary" disabled={busy} onClick={() => send('preview')}>
                      Review cart
                    </button>
                  </>
                )}
              </>
            )}
          </div>
          {order && (
            <div className="tracking">
              <BaggageClaim size={19} /> {order.status.replaceAll('_', ' ')} ·{' '}
              {amount(order.quote.total_paise)}
            </div>
          )}
          <div className="prefs">
            <h3>{cart ? 'Your preferences' : 'Demo preferences'}</h3>
            <p>
              <Leaf />
              {profile.diet === 'veg' ? 'Vegetarian' : profile.diet}
            </p>
            <p>
              <Utensils />
              {profile.allergens.length
                ? 'Avoid ' + profile.allergens.join(', ')
                : 'No exclusions saved'}
            </p>
            <p>
              <Wallet />
              Up to ₹{profile.budget.toLocaleString('en-IN')}
            </p>
          </div>
        </aside>
      </main>
      {auth && (
        <Auth
          close={() => showAuth(false)}
          ready={() => {
            reset()
            void restore()
          }}
        />
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
