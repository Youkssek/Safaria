import { useEffect, useState } from 'react'
import { useCloud } from '../cloud'
import { addPhoto, deletePhoto, getPhoto } from '../photos'
import { useStore } from '../store'
import type { Step } from '../types'

export function Photos({ step }: { step: Step }) {
  const updateStep = useStore((s) => s.updateStep)
  const ids = step.photos ?? []
  const [busy, setBusy] = useState(false)
  const online = useCloud((s) => !!s.tripId && !!s.user)

  const add = async (files: FileList) => {
    setBusy(true)
    const added: string[] = []
    for (const f of files) {
      try {
        added.push(await addPhoto(f))
      } catch {
        alert(`Impossible de lire « ${f.name} ».`)
      }
    }
    updateStep(step.id, { photos: [...ids, ...added] })
    setBusy(false)
  }

  return (
    <div className="photo-box">
      {ids.length > 0 && (
        <div className="photos">
          {ids.map((id) => (
            <Thumb
              key={id}
              id={id}
              onDelete={() => {
                if (!confirm('Supprimer cette photo ?')) return
                deletePhoto(id)
                updateStep(step.id, { photos: ids.filter((x) => x !== id) })
              }}
            />
          ))}
        </div>
      )}
      <label className="file">
        {busy ? 'Ajout en cours…' : '+ Ajouter des photos'}
        <input
          type="file"
          accept="image/*"
          multiple
          hidden
          disabled={busy}
          onChange={(e) => {
            if (e.target.files?.length) add(e.target.files)
            e.target.value = ''
          }}
        />
      </label>
      <div className="hint">{online ? 'Les photos sont envoyées sur votre compte dès qu’il y a du réseau.' : 'Les photos restent sur cet appareil.'} Elles ne sont pas dans le fichier exporté.</div>
    </div>
  )
}

function Thumb({ id, onDelete }: { id: string; onDelete: () => void }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    let u: string | undefined
    getPhoto(id).then((b) => b && setUrl((u = URL.createObjectURL(b))))
    return () => {
      if (u) URL.revokeObjectURL(u)
    }
  }, [id])
  return (
    <div className="thumb">
      {url ? (
        <a href={url} target="_blank" rel="noreferrer">
          <img src={url} alt="" />
        </a>
      ) : (
        <span className="hint">Photo pas encore sur cet appareil</span>
      )}
      <button onClick={onDelete} aria-label="Supprimer la photo">
        ✕
      </button>
    </div>
  )
}
