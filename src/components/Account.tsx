import { useEffect, useState } from 'react'
import {
  addMember,
  cloudEnabled,
  continueLocal,
  createTrip,
  deleteTrip,
  listMembers,
  openTrip,
  refreshTrips,
  removeMember,
  resetPassword,
  signIn,
  signOut,
  signUp,
  useCloud,
} from '../cloud'
import { useOffline } from '../offline'
import { isSample, seedTrip } from '../seed'
import { useStore } from '../store'

const STATUS = { idle: '', saving: 'Enregistrement…', saved: 'Enregistré en ligne', offline: 'Hors ligne : sera envoyé au retour du réseau', error: 'Erreur d’enregistrement' }

/** Bouton de l'en-tête : état de la sauvegarde, ouvre la fenêtre Compte. */
export function AccountButton() {
  const { user, status, tripId } = useCloud()
  const [open, setOpen] = useState(false)
  if (!cloudEnabled) return null
  const dot = !user ? 'off' : !tripId ? 'warn' : status === 'saved' || status === 'idle' ? 'ok' : status === 'saving' ? 'busy' : 'warn'
  return (
    <>
      <button className="account-btn" onClick={() => setOpen(true)} title={user ? STATUS[status] || 'Compte' : 'Non connecté : données sur cet appareil seulement'}>
        <span className={`dot ${dot}`} /> {!user ? 'Se connecter' : tripId && status === 'offline' ? 'Hors ligne' : 'Compte'}
      </button>
      {open && <AccountDialog onClose={() => setOpen(false)} />}
    </>
  )
}

/** Écran affiché à l'ouverture tant qu'on n'est ni connecté, ni en mode « sans compte ». */
export function LoginGate({ children }: { children: React.ReactNode }) {
  const { ready, user, local } = useCloud()
  if (!cloudEnabled || user || local) return <>{children}</>
  if (!ready) return <div className="gate">Chargement…</div>
  return (
    <div className="gate">
      <div className="gate-card">
        <strong className="logo">Safaria</strong>
        <p>Connectez-vous pour retrouver vos voyages, sauvegardés et partagés.</p>
        <LoginForm />
        <button className="linklike" onClick={() => continueLocal(true)}>
          Continuer sans compte (données sur cet appareil uniquement)
        </button>
      </div>
    </div>
  )
}

function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>()
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg(undefined)
    const { data, error } = mode === 'in' ? await signIn(email, password) : await signUp(email, password)
    setBusy(false)
    if (error) return setMsg({ ok: false, text: translate(error.message) })
    if (mode === 'up' && !data.session) setMsg({ ok: true, text: 'Compte créé. Ouvrez l’e-mail de confirmation que vous venez de recevoir, puis revenez vous connecter.' })
    else continueLocal(false)
  }

  return (
    <form className="login" onSubmit={submit}>
      <label>
        E-mail
        <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label>
        Mot de passe
        <input type="password" required minLength={8} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {msg && <p className={msg.ok ? 'ok' : 'err'}>{msg.text}</p>}
      <button className="primary" disabled={busy}>
        {busy ? 'Un instant…' : mode === 'in' ? 'Se connecter' : 'Créer mon compte'}
      </button>
      <div className="login-links">
        <button type="button" className="linklike" onClick={() => (setMode(mode === 'in' ? 'up' : 'in'), setMsg(undefined))}>
          {mode === 'in' ? 'Pas encore de compte ? En créer un' : 'Déjà un compte ? Se connecter'}
        </button>
        {mode === 'in' && (
          <button
            type="button"
            className="linklike"
            onClick={async () => {
              if (!email) return setMsg({ ok: false, text: 'Saisissez d’abord votre e-mail.' })
              const { error } = await resetPassword(email)
              setMsg(error ? { ok: false, text: translate(error.message) } : { ok: true, text: 'E-mail de réinitialisation envoyé.' })
            }}
          >
            Mot de passe oublié
          </button>
        )}
      </div>
    </form>
  )
}

const translate = (m: string) =>
  /invalid login/i.test(m)
    ? 'E-mail ou mot de passe incorrect.'
    : /not confirmed/i.test(m)
      ? 'E-mail pas encore confirmé : ouvrez le lien reçu par e-mail.'
      : /already registered/i.test(m)
        ? 'Un compte existe déjà avec cet e-mail.'
        : /at least|weak/i.test(m)
          ? 'Mot de passe trop court ou trop simple (8 caractères minimum).'
          : /rate limit|security purposes/i.test(m)
            ? 'Trop de tentatives : patientez une minute.'
            : m

function AccountDialog({ onClose }: { onClose: () => void }) {
  const { user, tripId, trips, status, mine } = useCloud()
  const localTrip = useStore((s) => s.trip)
  const [err, setErr] = useState('')
  useEffect(() => {
    void refreshTrips()
  }, [user])
  const guard = (fn: () => Promise<unknown>) => () => {
    setErr('')
    fn().catch((e) => setErr(e?.message ?? 'Erreur'))
  }

  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="modal small" role="dialog" aria-label="Compte">
        <div className="modal-head">
          <div className="title">
            <h2>Compte et sauvegarde</h2>
            {user && <span>{user.email}</span>}
          </div>
          <button onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
        <div className="modal-body account">
          {!user ? (
            <>
              <p className="hint">Vous n'êtes pas connecté : ce voyage n'existe que sur cet appareil.</p>
              <LoginForm />
            </>
          ) : (
            <>
              {tripId ? (
                <p className="state ok">
                  « {localTrip.name} » est sauvegardé en ligne. {STATUS[status]}
                </p>
              ) : isSample(localTrip) ? (
                <p className="state warn">Le voyage affiché est un exemple. Ouvrez un de vos voyages ci-dessous, ou créez-en un.</p>
              ) : (
                <div className="state warn">
                  <p>
                    Le voyage affiché (« {localTrip.name} ») n'est <b>pas encore sauvegardé</b> en ligne.
                  </p>
                  <button className="primary" onClick={guard(() => createTrip())}>
                    Sauvegarder ce voyage en ligne
                  </button>
                </div>
              )}
              {err && <p className="err">{err}</p>}

              <h3>Mes voyages en ligne</h3>
              {trips === null && <p className="hint">Chargement…</p>}
              {trips?.length === 0 && <p className="hint">Aucun pour l'instant.</p>}
              <ul className="trip-list">
                {trips?.map((t) => (
                  <li key={t.id} className={t.id === tripId ? 'on' : ''}>
                    <div>
                      <b>{t.name}</b>
                      <small>
                        {t.mine ? 'à moi' : `partagé par ${t.owner_email}`} · modifié le {new Date(t.updated_at).toLocaleDateString('fr-FR')}
                      </small>
                    </div>
                    {t.id === tripId ? (
                      <span className="paid">Ouvert</span>
                    ) : (
                      <button
                        onClick={guard(async () => {
                          if (!tripId && !isSample(localTrip) && !confirm('Le voyage affiché n’est pas sauvegardé en ligne et sera remplacé sur cet appareil. Continuer ?')) return
                          await openTrip(t.id)
                          onClose()
                        })}
                      >
                        Ouvrir
                      </button>
                    )}
                    {t.mine && (
                      <button className="danger-mini" onClick={guard(async () => confirm(`Supprimer définitivement « ${t.name} » pour tout le monde ?`) && deleteTrip(t.id))} aria-label={`Supprimer ${t.name}`}>
                        🗑
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <button onClick={guard(() => createTrip({ ...seedTrip(), name: 'Nouveau voyage', steps: [], origin: undefined }))}>＋ Nouveau voyage vide</button>

              {tripId && mine && <Members />}
              <OfflineInfo />
              {tripId && !mine && <p className="hint">Ce voyage vous est partagé : seul son propriétaire gère les invités.</p>}
            </>
          )}
        </div>
        {user && (
          <div className="modal-foot">
            <button onClick={guard(async () => (await signOut(), onClose()))}>Se déconnecter</button>
            <span className="hint">À la déconnexion, le voyage est retiré de cet appareil.</span>
          </div>
        )}
      </section>
    </div>
  )
}

function OfflineInfo() {
  const { supported, ready, installed, install } = useOffline()
  const ios = /iPhone|iPad/.test(navigator.userAgent)
  return (
    <>
      <h3>Hors-ligne</h3>
      {!supported ? (
        <p className="hint">Ce navigateur ne permet pas d'ouvrir Safaria sans réseau.</p>
      ) : (
        <p className={ready ? 'ok' : 'hint'}>
          {ready ? '✓ Safaria peut s’ouvrir sans réseau sur cet appareil. Vos modifications partiront au retour du réseau.' : 'Préparation en cours : gardez la page ouverte avec du réseau.'}
        </p>
      )}
      {installed ? null : install ? (
        <button onClick={() => void install.prompt()}>Installer l'application</button>
      ) : (
        <p className="hint">
          {ios
            ? 'Pour l’installer : dans Safari, bouton Partager, puis « Sur l’écran d’accueil ». Ouvrez ensuite l’icône une première fois avec du réseau et connectez-vous.'
            : 'Pour l’installer : menu du navigateur, puis « Installer » ou « Ajouter à l’écran d’accueil ».'}
        </p>
      )}
    </>
  )
}

function Members() {
  const tripId = useCloud((s) => s.tripId)
  const [list, setList] = useState<string[]>([])
  const [email, setEmail] = useState('')
  const [err, setErr] = useState('')
  const load = () => listMembers().then(setList)
  useEffect(() => {
    void load()
  }, [tripId])
  return (
    <>
      <h3>Partager ce voyage</h3>
      <p className="hint">La personne invitée crée son compte Safaria avec cette adresse : le voyage apparaît alors dans sa liste, et elle peut le modifier.</p>
      <ul className="trip-list">
        {list.map((m) => (
          <li key={m}>
            <div>{m}</div>
            <button onClick={() => removeMember(m).then(load)}>Retirer</button>
          </li>
        ))}
      </ul>
      <form
        className="inline"
        onSubmit={async (e) => {
          e.preventDefault()
          const { error } = await addMember(email)
          setErr(error ? (error.code === '23505' ? 'Déjà invité.' : error.message) : '')
          if (!error) setEmail('')
          void load()
        }}
      >
        <input type="email" required placeholder="E-mail de la personne à inviter" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button>Inviter</button>
      </form>
      {err && <p className="err">{err}</p>}
    </>
  )
}
