"use client"

import { createElement, useCallback, useEffect, useState } from "react"
import { useI18n } from "@/lib/i18n/provider"

const poster = "/hegeva-core-3d-poster.webp"
const copy = {
  en: ["Explore HEGEVA Core in 3D", "Open 3D view", "Loading 3D view…", "3D is unavailable on this device. The preview is shown below.", "Drag to rotate or use the arrow keys."],
  hu: ["Fedezd fel a HEGEVA Core-t 3D-ben", "3D-nézet megnyitása", "3D-nézet betöltése…", "A 3D-nézet ezen az eszközön nem érhető el. Alább az előnézet látható.", "Forgatáshoz húzd a modellt, vagy használd a nyílbillentyűket."],
  de: ["HEGEVA Core in 3D entdecken", "3D-Ansicht öffnen", "3D-Ansicht wird geladen…", "3D ist auf diesem Gerät nicht verfügbar. Unten sehen Sie die Vorschau.", "Zum Drehen ziehen oder die Pfeiltasten verwenden."],
  fr: ["Explorez HEGEVA Core en 3D", "Ouvrir la vue 3D", "Chargement de la vue 3D…", "La 3D est indisponible sur cet appareil. L’aperçu reste visible ci-dessous.", "Glissez ou utilisez les touches fléchées pour faire pivoter."],
  es: ["Explora HEGEVA Core en 3D", "Abrir vista 3D", "Cargando vista 3D…", "La vista 3D no está disponible en este dispositivo. Abajo se muestra la vista previa.", "Arrastra o usa las flechas para girar."],
} as const

export function Core3dPreview() {
  const { locale } = useI18n()
  const [title, open, loading, unavailable, instructions] = copy[locale]
  const [phase, setPhase] = useState<"idle" | "importing" | "loading" | "ready" | "failed">("idle")
  const [viewer, setViewer] = useState<HTMLElement | null>(null)
  const attachViewer = useCallback((element: HTMLElement | null) => setViewer(element), [])

  useEffect(() => {
    if (!viewer) return
    const onLoad = () => setPhase("ready")
    const onError = () => setPhase("failed")
    viewer.addEventListener("load", onLoad)
    viewer.addEventListener("error", onError)
    if ("loaded" in viewer && viewer.loaded === true) onLoad()
    const timeout = window.setTimeout(() => setPhase((current) => current === "loading" ? "failed" : current), 20000)
    return () => {
      viewer.removeEventListener("load", onLoad)
      viewer.removeEventListener("error", onError)
      window.clearTimeout(timeout)
    }
  }, [viewer])

  async function openViewer() {
    setPhase("importing")
    try {
      await import("@google/model-viewer")
      setPhase("loading")
    } catch {
      setPhase("failed")
    }
  }

  const showViewer = phase === "loading" || phase === "ready"

  return (
    <section aria-labelledby="core-3d-title" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <h2 id="core-3d-title" className="font-display text-2xl font-semibold sm:text-3xl">{title}</h2>
        {phase === "idle" && (
          <button type="button" className="rounded-full border border-amber-400/50 px-5 py-2 text-sm font-medium text-amber-200 hover:bg-amber-400/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400" onClick={openViewer}>
            {open}
          </button>
        )}
        <p role="status" className="text-sm text-muted-foreground">
          {phase === "failed" ? unavailable : phase === "ready" ? instructions : phase === "loading" || phase === "importing" ? loading : null}
        </p>
      </div>
      <div className="relative aspect-video overflow-hidden rounded-2xl border border-amber-400/20 bg-[#070b12]">
        {showViewer
          ? createElement("model-viewer", {
              ref: attachViewer,
              src: "/hegeva-core-3d.glb",
              poster,
              alt: title,
              "camera-controls": true,
              "camera-orbit": "10deg 69deg auto",
              "min-camera-orbit": "auto 25deg auto",
              "max-camera-orbit": "auto 88deg auto",
              "disable-pan": true,
              "disable-zoom": true,
              "interaction-prompt": "none",
              "touch-action": "pan-y",
              style: { display: "block", width: "100%", height: "100%" },
            })
          : <img src={poster} alt="" loading="lazy" width={960} height={540} className="block size-full object-cover" />}
      </div>
    </section>
  )
}
