import { useState } from 'react'
import { X } from 'lucide-react'
import { demo, post } from './api.js'
export function Auth({ close, ready }: { close: () => void; ready: () => void }) {
  const [signup, set] = useState(false),
    [err, error] = useState(''),
    [busy, wait] = useState(false)
  async function submit(path: string, body: unknown) {
    wait(true)
    error('')
    try {
      await post(path, body)
      ready()
    } catch (e) {
      error((e as Error).message)
    } finally {
      wait(false)
    }
  }
  return (
    <div className="shade">
      <section className="auth" role="dialog" aria-modal="true" aria-label="Account">
        <button className="close" aria-label="Close" onClick={close}>
          <X />
        </button>
        <h2>{signup ? 'Create an account' : 'Welcome to Twiggy'}</h2>
        <button className="primary" disabled={busy} onClick={() => submit('/api/eval/token', demo)}>
          Start a fresh demo
        </button>
        <p>Vegetarian · No peanuts · Bengaluru</p>
        <hr />
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            const { email, password, city, diet, address, budget } = Object.fromEntries(data)
            submit(signup ? '/api/signup' : '/api/login', {
              email,
              password,
              ...(signup
                ? {
                    profile: {
                      city,
                      diet,
                      address,
                      budget: Number(budget),
                      allergens: data.getAll('avoid'),
                    },
                  }
                : {}),
            })
          }}
        >
          <label>
            Email
            <input type="email" required name="email" autoComplete="email" />
          </label>
          <label>
            Password
            <input
              type="password"
              required
              name="password"
              minLength={10}
              placeholder="10+ characters"
              autoComplete={signup ? 'new-password' : 'current-password'}
            />
          </label>
          {signup && (
            <>
              <label>
                City
                <select name="city">
                  {['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai'].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Demo address
                <input name="address" required placeholder="Use a fictional address" />
              </label>
              <label>
                Diet
                <select name="diet">
                  {['veg', 'jain', 'eggetarian', 'nonveg'].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Budget (₹)
                <input type="number" min="1" required name="budget" defaultValue="500" />
              </label>
              <fieldset>
                <legend>Allergens to avoid</legend>
                {['peanut', 'tree_nut', 'gluten', 'dairy', 'egg', 'shellfish', 'soy'].map((a) => (
                  <label key={a}>
                    <input type="checkbox" name="avoid" value={a} />
                    {a.replace('_', ' ')}
                  </label>
                ))}
              </fieldset>
            </>
          )}
          <button disabled={busy} className="primary">
            {signup ? 'Create account' : 'Sign in'}
          </button>
        </form>
        {err && <p role="alert">{err}</p>}
        <button onClick={() => set(!signup)}>
          {signup ? 'Already registered? Sign in' : 'New here? Create an account'}
        </button>
      </section>
    </div>
  )
}
