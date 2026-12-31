"use client"

import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { ArrowUp, ArrowUpRight, Check, Copy, FileText, ListChecks, Receipt, Sparkles, Trash2, Users } from "lucide-react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { authClient } from "@/lib/auth-client"
import { useI18n } from "@/lib/i18n/provider"
import { useWorkspaceData } from "@/lib/use-workspace-data"
import { hasAssistantWorkspaceData } from "@/lib/assistant-workspace-state.mjs"
import { AICore, IntelligenceCard, SkeletonSurface } from "@/components/visual-engine"
import { createCompanionProjection, createWorkspacePulseProjection } from "@/lib/foundation/roadmap-foundations"
import { selectHegevaCorePriority } from "@/lib/hegeva-core"
import { useAiAvailability } from "@/lib/ai-availability"
import { ComingSoonCard } from "@/components/coming-soon-state"
import { assistantClientTimeout, confirmedAssistantTimeout, confirmedAssistantRefund } from "@/lib/assistant-request-policy.mjs"

type ChatMessage = {
  role: "user" | "assistant"
  content: string
}

type PlanStatus = {
  plan: string
  aiMessages: number
  aiLimit: number
  period: string
  aiRemaining: number
  assistantTopUpCredits: number
}

type SupportedLanguage = "en" | "hu" | "de" | "fr" | "es"
type AssistantTier = "standard" | "advanced"
type PendingOperation = {
  message: string
  operationId: string
  tier: AssistantTier
}
const PENDING_OPERATION_KEY = "hegeva:assistant-pending-operation"
function readPendingOperation(): PendingOperation | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_OPERATION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PendingOperation> | null
    if (!parsed || typeof parsed.message !== "string" || typeof parsed.operationId !== "string" || !parsed.operationId) return null
    return { message: parsed.message, operationId: parsed.operationId, tier: parsed.tier === "advanced" ? "advanced" : "standard" }
  } catch {
    return null
  }
}
function writePendingOperation(pending: PendingOperation) {
  try {
    window.sessionStorage.setItem(PENDING_OPERATION_KEY, JSON.stringify(pending))
  } catch {
    // Pending state stays in memory when session storage is unavailable.
  }
}
function removePendingOperation() {
  try {
    window.sessionStorage.removeItem(PENDING_OPERATION_KEY)
  } catch {}
}
const refundCopy: Record<SupportedLanguage, { timeout: string; failure: string }> = {
  en: {
    timeout: "The answer took too long. Your reserved credits were returned. You can try again.",
    failure: "The answer could not be completed. Your reserved credits were returned. You can try again.",
  },
  hu: {
    timeout: "A válasz túl sokáig tartott. A lefoglalt kreditjeidet visszakaptad. Újra próbálkozhatsz.",
    failure: "A válasz nem készült el teljesen. A lefoglalt kreditjeidet visszakaptad. Újra próbálkozhatsz.",
  },
  de: {
    timeout: "Die Antwort dauerte zu lange. Ihre reservierten Credits wurden zurückgegeben. Sie können es erneut versuchen.",
    failure: "Die Antwort konnte nicht abgeschlossen werden. Ihre reservierten Credits wurden zurückgegeben. Sie können es erneut versuchen.",
  },
  fr: {
    timeout: "La réponse a pris trop de temps. Vos crédits réservés ont été restitués. Vous pouvez réessayer.",
    failure: "La réponse n’a pas pu être terminée. Vos crédits réservés ont été restitués. Vous pouvez réessayer.",
  },
  es: {
    timeout: "La respuesta tardó demasiado. Tus créditos reservados fueron devueltos. Puedes intentarlo de nuevo.",
    failure: "La respuesta no pudo completarse. Tus créditos reservados fueron devueltos. Puedes intentarlo de nuevo.",
  },
}
type FailureCopy = {
  session: string
  conflict: string
  expired: string
  rate: (seconds?: number) => string
  tooLarge: string
  unavailable: string
  network: string
}

const failureCopy: Record<SupportedLanguage, FailureCopy> = {
  en: {
    session: "Your session has expired. Please sign in again to continue.",
    conflict: "This request was already received or is still pending. Do not submit it again; wait or refresh the conversation.",
    expired: "This request expired before it completed. Edit the message and send it again when ready.",
    rate: (seconds) => seconds ? `Please wait about ${seconds} second${seconds === 1 ? "" : "s"} before trying again.` : "Please wait a moment before trying again.",
    tooLarge: "This request is too large. Shorten the message or conversation context and try again.",
    unavailable: "HEGEVA AI is temporarily unavailable. Your request was not automatically retried.",
    network: "The connection was interrupted. Check your internet connection and submit the same message again when ready.",
  },
  hu: {
    session: "A munkameneted lejárt. A folytatáshoz jelentkezz be újra.",
    conflict: "Ezt a kérést már fogadtuk, vagy még folyamatban van. Ne küldd el újra; várj vagy frissítsd a beszélgetést.",
    expired: "A kérés a befejezés előtt lejárt. Módosítsd az üzenetet, majd küldd el újra.",
    rate: (seconds) => seconds ? `Várj körülbelül ${seconds} másodpercet az újrapróbálás előtt.` : "Várj egy pillanatot az újrapróbálás előtt.",
    tooLarge: "A kérés túl nagy. Rövidítsd az üzenetet vagy az előzményeket, majd próbáld újra.",
    unavailable: "A HEGEVA AI átmenetileg nem érhető el. A kérést nem próbáltuk meg automatikusan újra.",
    network: "A kapcsolat megszakadt. Ellenőrizd az internetkapcsolatot, majd küldd el újra ugyanazt az üzenetet.",
  },
  de: {
    session: "Ihre Sitzung ist abgelaufen. Bitte melden Sie sich erneut an.",
    conflict: "Diese Anfrage wurde bereits empfangen oder ist noch offen. Senden Sie sie nicht erneut; warten oder aktualisieren Sie das Gespräch.",
    expired: "Diese Anfrage ist vor dem Abschluss abgelaufen. Bearbeiten Sie die Nachricht und senden Sie sie erneut.",
    rate: (seconds) => seconds ? `Bitte warten Sie etwa ${seconds} Sekunde${seconds === 1 ? "" : "n"}, bevor Sie es erneut versuchen.` : "Bitte warten Sie einen Moment, bevor Sie es erneut versuchen.",
    tooLarge: "Diese Anfrage ist zu groß. Kürzen Sie Nachricht oder Verlauf und versuchen Sie es erneut.",
    unavailable: "HEGEVA AI ist vorübergehend nicht verfügbar. Die Anfrage wurde nicht automatisch erneut gesendet.",
    network: "Die Verbindung wurde unterbrochen. Prüfen Sie Ihre Internetverbindung und senden Sie dieselbe Nachricht erneut.",
  },
  fr: {
    session: "Votre session a expiré. Reconnectez-vous pour continuer.",
    conflict: "Cette demande a déjà été reçue ou est encore en attente. Ne la renvoyez pas ; attendez ou actualisez la conversation.",
    expired: "Cette demande a expiré avant de se terminer. Modifiez le message et renvoyez-le.",
    rate: (seconds) => seconds ? `Veuillez patienter environ ${seconds} seconde${seconds === 1 ? "" : "s"} avant de réessayer.` : "Veuillez patienter un instant avant de réessayer.",
    tooLarge: "Cette demande est trop volumineuse. Raccourcissez le message ou le contexte, puis réessayez.",
    unavailable: "HEGEVA AI est temporairement indisponible. La demande n’a pas été réessayée automatiquement.",
    network: "La connexion a été interrompue. Vérifiez votre connexion puis renvoyez le même message.",
  },
  es: {
    session: "Tu sesión ha caducado. Inicia sesión de nuevo para continuar.",
    conflict: "Esta solicitud ya se recibió o sigue pendiente. No la envíes otra vez; espera o actualiza la conversación.",
    expired: "Esta solicitud caducó antes de completarse. Edita el mensaje y vuelve a enviarlo.",
    rate: (seconds) => seconds ? `Espera unos ${seconds} segundo${seconds === 1 ? "" : "s"} antes de intentarlo de nuevo.` : "Espera un momento antes de intentarlo de nuevo.",
    tooLarge: "La solicitud es demasiado grande. Acorta el mensaje o el contexto y vuelve a intentarlo.",
    unavailable: "HEGEVA AI no está disponible temporalmente. La solicitud no se reintentó automáticamente.",
    network: "La conexión se interrumpió. Comprueba tu conexión y vuelve a enviar el mismo mensaje.",
  },
}

const dailyCapacityCopy = {
  en: "The Assistant's daily capacity has been reached. Try again after midnight UTC.",
  hu: "Az Assistant napi kapacitása betelt. Próbáld újra éjfél után (UTC).",
  de: "Die Tageskapazität des Assistenten ist erreicht. Versuchen Sie es nach Mitternacht (UTC) erneut.",
  fr: "La capacité quotidienne de l’assistant est atteinte. Réessayez après minuit (UTC).",
  es: "Se ha alcanzado la capacidad diaria del asistente. Inténtalo después de medianoche (UTC).",
} as const

function safeRetryAfterSeconds(response: Response) {
  const value = response.headers.get("Retry-After")?.trim() || ""
  if (!/^\d+$/.test(value)) return undefined
  const seconds = Number(value)
  return Number.isSafeInteger(seconds) ? Math.min(300, Math.max(1, seconds)) : undefined
}
const partnerCopy={
 en:{context:"Working context",continuity:"Ashna continuity",continuityText:"Ashna keeps this conversation connected to your HEGEVA workspace.",customers:"Customers",tasks:"Open tasks",documents:"Documents",overdue:"Overdue invoices",followups:"Active follow-ups",next:"Ashna's next recommendation",prepare:"Prepare invoice follow-ups",review:"Review active follow-ups",planOverdue:"Resolve overdue tasks",planToday:"Open today’s tasks",start:"Start with an outcome",empty:"Describe what you want to decide, create or improve. Ashna will use the workspace context shown here when it is relevant.",suggestions:["Summarise my current priorities","Draft a customer follow-up","Help me plan the next three actions"],you:"You",hegeva:"Ashna"},
 hu:{context:"Munkakörnyezet",continuity:"Ashna folytonossága",continuityText:"Ashna a beszélgetést a HEGEVA-munkaterületedhez kapcsolja.",customers:"Ügyfelek",tasks:"Nyitott feladatok",documents:"Dokumentumok",overdue:"Lejárt számlák",followups:"Aktív utánkövetések",next:"Ashna következő javaslata",prepare:"Számla-utánkövetések előkészítése",review:"Aktív utánkövetések áttekintése",planOverdue:"Lejárt feladatok rendezése",planToday:"Mai feladatok megnyitása",start:"Kezdd az eredménnyel",empty:"Írd le, mit szeretnél eldönteni, létrehozni vagy javítani. Ashna szükség esetén használja az itt látható munkakörnyezetet.",suggestions:["Foglald össze a prioritásaimat","Írj ügyfélkövető üzenetet","Tervezd meg a következő három lépést"],you:"Te",hegeva:"Ashna"},
 de:{context:"Arbeitskontext",continuity:"Ashna-Kontinuität",continuityText:"Ashna verbindet dieses Gespräch mit Ihrem HEGEVA-Workspace.",customers:"Kunden",tasks:"Offene Aufgaben",documents:"Dokumente",overdue:"Überfällige Rechnungen",followups:"Aktive Nachfassungen",next:"Ashnas nächste Empfehlung",prepare:"Rechnungsnachfassungen vorbereiten",review:"Aktive Nachfassungen prüfen",planOverdue:"Überfällige Aufgaben klären",planToday:"Heutige Aufgaben öffnen",start:"Mit dem Ergebnis beginnen",empty:"Beschreiben Sie, was Sie entscheiden, erstellen oder verbessern möchten. Ashna nutzt bei Bedarf den sichtbaren Workspace-Kontext.",suggestions:["Meine Prioritäten zusammenfassen","Kunden-Follow-up entwerfen","Die nächsten drei Schritte planen"],you:"Sie",hegeva:"Ashna"},
 fr:{context:"Contexte de travail",continuity:"Continuité d’Ashna",continuityText:"Ashna relie cette conversation à votre espace HEGEVA.",customers:"Clients",tasks:"Tâches ouvertes",documents:"Documents",overdue:"Factures en retard",followups:"Suivis actifs",next:"Prochaine recommandation d’Ashna",prepare:"Préparer les suivis de factures",review:"Examiner les suivis actifs",planOverdue:"Traiter les tâches en retard",planToday:"Ouvrir les tâches du jour",start:"Commencer par le résultat",empty:"Décrivez ce que vous souhaitez décider, créer ou améliorer. Ashna utilisera le contexte visible lorsqu’il est pertinent.",suggestions:["Résumer mes priorités","Rédiger un suivi client","Planifier les trois prochaines actions"],you:"Vous",hegeva:"Ashna"},
 es:{context:"Contexto de trabajo",continuity:"Continuidad de Ashna",continuityText:"Ashna conecta esta conversación con tu espacio de trabajo HEGEVA.",customers:"Clientes",tasks:"Tareas abiertas",documents:"Documentos",overdue:"Facturas vencidas",followups:"Seguimientos activos",next:"Siguiente recomendación de Ashna",prepare:"Preparar seguimientos de facturas",review:"Revisar seguimientos activos",planOverdue:"Resolver tareas vencidas",planToday:"Abrir tareas de hoy",start:"Empieza por el resultado",empty:"Describe qué quieres decidir, crear o mejorar. Ashna usará el contexto visible cuando sea relevante.",suggestions:["Resumir mis prioridades","Redactar seguimiento a un cliente","Planificar las próximas tres acciones"],you:"Tú",hegeva:"Ashna"},
} as const
const priorityPromptCopy={
 en:{followups:(count:number)=>`Help me review ${count} active customer follow-up${count===1?"":"s"}`,invoices:(count:number)=>`Help me prioritise ${count} overdue invoice${count===1?"":"s"}`,overdueTasks:(count:number)=>`Help me resolve ${count} overdue task${count===1?"":"s"}`,today:(count:number)=>`Plan my ${count} task${count===1?"":"s"} due today`},
 hu:{followups:(count:number)=>`Segíts áttekinteni ${count} aktív ügyfél-utánkövetést`,invoices:(count:number)=>`Segíts rangsorolni ${count} lejárt számlát`,overdueTasks:(count:number)=>`Segíts rendezni ${count} lejárt feladatot`,today:(count:number)=>`Tervezd meg a mai ${count} feladatomat`},
 de:{followups:(count:number)=>`Hilf mir, ${count} aktive Kundennachfassung${count===1?"":"en"} zu prüfen`,invoices:(count:number)=>`Hilf mir, ${count} überfällige Rechnung${count===1?"":"en"} zu priorisieren`,overdueTasks:(count:number)=>`Hilf mir, ${count} überfällige Aufgabe${count===1?"":"n"} zu klären`,today:(count:number)=>`Plane meine ${count} heute fällige${count===1?" Aufgabe":"n Aufgaben"}`},
 fr:{followups:(count:number)=>`Aidez-moi à examiner ${count} suivi${count===1?"":"s"} client actif${count===1?"":"s"}`,invoices:(count:number)=>`Aidez-moi à prioriser ${count} facture${count===1?"":"s"} en retard`,overdueTasks:(count:number)=>`Aidez-moi à traiter ${count} tâche${count===1?"":"s"} en retard`,today:(count:number)=>`Planifiez mes ${count} tâche${count===1?"":"s"} du jour`},
 es:{followups:(count:number)=>`Ayúdame a revisar ${count} seguimiento${count===1?"":"s"} activo${count===1?"":"s"}`,invoices:(count:number)=>`Ayúdame a priorizar ${count} factura${count===1?"":"s"} vencida${count===1?"":"s"}`,overdueTasks:(count:number)=>`Ayúdame a resolver ${count} tarea${count===1?"":"s"} vencida${count===1?"":"s"}`,today:(count:number)=>`Planifica mis ${count} tarea${count===1?"":"s"} de hoy`},
} as const

function detectMessageLanguage(message: string, fallback: SupportedLanguage): SupportedLanguage {
  const text = message.toLocaleLowerCase()

  if (/[őűáéíóöü]/u.test(text) || /\b(mit|hogy|vagy|tudunk|csinálni|csinalni|mondj|kérek|kerem|üzleti|uzleti|magyarul|segíts|segits)\b/u.test(text)) return "hu"
  if (/[äöüß]/u.test(text) || /\b(und|oder|bitte|heute|geschäft|geschaft|ideen|hilf)\b/u.test(text)) return "de"
  if (/[àâçéèêëîïôûùüÿœ]/u.test(text) || /\b(et|avec|pour|bonjour|idées|idees|entreprise|aide)\b/u.test(text)) return "fr"
  if (/[áéíñóúü¿¡]/u.test(text) || /\b(y|para|hola|ideas|negocio|ayuda|puedes|quiero)\b/u.test(text)) return "es"
  if (/\b(the|and|please|business|help|how|what|today|ideas)\b/u.test(text)) return "en"

  return fallback
}

export function AssistantChat() {
  const { locale, t } = useI18n()
  const p=partnerCopy[locale]
  const { data: session, isPending } = authClient.useSession()
  const { items: messages, setItems: setMessages, syncState, cloudEnabled } = useWorkspaceData<ChatMessage>("assistant_history")
  const {items:customers}=useWorkspaceData<{id:string;customerStatus?:"lead"|"active"|"paused";followUp?:string}>("customers")
  const {items:tasks}=useWorkspaceData<{id:string;done:boolean;due?:string}>("planner")
  const {items:documents}=useWorkspaceData<{id:string}>("documents")
  const {items:invoices}=useWorkspaceData<{id:string;type?:string;status?:string;dueDate?:string}>("invoice_documents")
  const {items:drafts}=useWorkspaceData<{id:string;sourceId?:string;workflowStatus?:string}>("messages")
  const [message, setMessage] = useState("")
  const [tier, setTier] = useState<AssistantTier>("standard")
  const [sending, setSending] = useState(false)
  const [error, setError] = useState("")
  const [usage, setUsage] = useState<PlanStatus | null>(null)
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null)
  const [hydrated, setHydrated] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const pendingOperationRef = useRef<PendingOperation | null>(null)
  const resumeRef = useRef<{ timer: number | null; token: number }>({ timer: null, token: 0 })
  const aiAvailability = useAiAvailability()
  const advancedEntitled = usage ? ["premium", "pro"].includes(usage.plan.toLowerCase()) : true
  const advancedAvailable = advancedEntitled && aiAvailability.status.advancedAssistantEnabled

  useEffect(() => {
    setHydrated(true)
  }, [])

  const recentHistory = useMemo(
    () => messages.slice(-10),
    [messages]
  )
  const workspaceHasRecords = hasAssistantWorkspaceData({ customers, tasks, documents, invoices, drafts })
  const today = new Date().toISOString().slice(0,10)
  const overdueInvoices = invoices.filter(item=>item.type==="invoice"&&item.status!=="paid"&&item.dueDate&&item.dueDate<today).length
  const customerFollowUpsDue = customers.filter(item=>item.followUp&&item.followUp<=today&&item.customerStatus!=="paused").length
  const staleQuotes = invoices.filter(item=>item.type==="quote"&&item.status!=="paid"&&item.dueDate&&item.dueDate<today).length
  const draftInvoices = invoices.filter(item=>item.type==="invoice"&&item.status==="draft").length
  const activeFollowUps = drafts.filter(item=>item.sourceId&&item.workflowStatus!=="completed").length
  const approvedFollowUps = drafts.filter(item=>item.sourceId&&item.workflowStatus==="approved").length
  const followUpsAwaitingApproval = drafts.filter(item=>item.sourceId&&(!item.workflowStatus||item.workflowStatus==="draft")).length
  const overdueTasks = tasks.filter(item=>!item.done&&item.due&&item.due<today).length
  const tasksToday = tasks.filter(item=>!item.done&&item.due===today).length
  const promptCopy=priorityPromptCopy[locale]
  const priorityPrompt=activeFollowUps?promptCopy.followups(activeFollowUps):overdueInvoices?promptCopy.invoices(overdueInvoices):overdueTasks?promptCopy.overdueTasks(overdueTasks):tasksToday?promptCopy.today(tasksToday):null
  const smartSuggestions=priorityPrompt?[priorityPrompt,...p.suggestions.filter(suggestion=>suggestion!==p.suggestions[0])]:p.suggestions
  const pulse = createWorkspacePulseProjection({ scope: cloudEnabled ? "authenticated-cloud" : "local-browser", hasRecords: workspaceHasRecords, openTasks: tasks.filter((item) => !item.done).length, missionState: "awaiting-approval" })
  const companion = createCompanionProjection({ pulse, scope: cloudEnabled ? "authenticated-cloud" : "local-browser", customers: customers.length, openTasks: tasks.filter((item) => !item.done).length, documents: documents.length, suggestions: smartSuggestions })
  const coreDecision=selectHegevaCorePriority({approvedFollowUps,followUpsAwaitingApproval,overdueInvoices,customerFollowUpsDue,staleQuotes,overdueTasks,tasksToday,draftInvoices,hasRecords:workspaceHasRecords||invoices.length>0||drafts.length>0})
  const recommendedAction=coreDecision.kind==="complete-followups"||coreDecision.kind==="review-followups"||coreDecision.kind==="customer-followups"?{href:coreDecision.href,label:p.review}:coreDecision.kind==="overdue-invoices"||coreDecision.kind==="stale-quotes"||coreDecision.kind==="draft-invoices"?{href:coreDecision.href,label:p.prepare}:coreDecision.kind==="overdue-tasks"?{href:coreDecision.href,label:p.planOverdue}:coreDecision.kind==="today-tasks"?{href:coreDecision.href,label:p.planToday}:null

  const loadUsage = useCallback(async () => {
    try {
      const response = await fetch("/api/plan/status", {
        credentials: "include",
      })
      const data = await response.json().catch(() => null)

      if (response.ok && data) {
        setUsage({
          plan: typeof data.plan === "string" ? data.plan : "basic",
          aiMessages: Number(data.aiMessages) || 0,
          aiLimit: Number(data.aiLimit) || 0,
          aiRemaining: Number(data.aiRemaining) || 0,
          assistantTopUpCredits: Number(data.assistantTopUpCredits) || 0,
          period: typeof data.period === "string" ? data.period : "",
        })
      }
    } catch {
      // Chat remains usable when optional plan status is temporarily unavailable.
    }
  }, [])

  useEffect(() => {
    if (session?.user) void loadUsage()
  }, [loadUsage, session?.user])

  const stopResume = useCallback(() => {
    if (resumeRef.current.timer !== null) window.clearTimeout(resumeRef.current.timer)
    resumeRef.current.timer = null
    resumeRef.current.token += 1
  }, [])

  const clearPendingOperationState = useCallback(() => {
    pendingOperationRef.current = null
    removePendingOperation()
    stopResume()
  }, [stopResume])

  // Ask the server for the state of an operation this page already started and
  // paid for. The answer is shown once, without sending or charging again.
  const startResume = useCallback((pending: PendingOperation) => {
    stopResume()
    const token = resumeRef.current.token
    const deadline = Date.now() + assistantClientTimeout(pending.tier) + 15_000
    const schedule = (delay: number) => {
      if (Date.now() < deadline && resumeRef.current.token === token) {
        resumeRef.current.timer = window.setTimeout(() => void poll(), delay)
      }
    }
    const poll = async () => {
      try {
        const response = await fetch(`/api/chat/operation?operationId=${encodeURIComponent(pending.operationId)}`, { credentials: "include" })
        const data = await response.json().catch(() => null)
        if (resumeRef.current.token !== token) return
        if (response.status === 202) {
          schedule(1000)
          return
        }
        const answer = typeof data?.response === "string" ? data.response.trim() : ""
        if (response.ok && answer) {
          setMessages((current) => [
            ...current,
            { role: "assistant", content: answer } as ChatMessage,
          ].slice(-100))
          clearPendingOperationState()
          await loadUsage()
          return
        }
        if (confirmedAssistantRefund(response.status, data)) {
          clearPendingOperationState()
          await loadUsage()
          setError(confirmedAssistantTimeout(response.status, data) ? refundCopy[locale].timeout : refundCopy[locale].failure)
          return
        }
        if (response.status >= 500) {
          schedule(1500)
          return
        }
        if (!response.ok) {
          clearPendingOperationState()
          setError(response.status === 401 ? failureCopy[locale].session : failureCopy[locale].conflict)
          return
        }
        schedule(1000)
      } catch {
        schedule(1500)
      }
    }
    void poll()
  }, [clearPendingOperationState, loadUsage, locale, stopResume])

  const historyLoaded = syncState !== "checking"
  useEffect(() => {
    // Wait for the saved conversation to load first, so a restored answer is
    // appended to the real history and not replaced by the cloud copy.
    if (!historyLoaded) return
    const pending = readPendingOperation()
    if (!pending) return
    pendingOperationRef.current = pending
    // A very fast reload can stop the debounced history save before the question
    // reaches the cloud copy. Add the pending question back when it is missing.
    setMessages((current) => {
      const last = current[current.length - 1]
      if (last && last.role === "user" && last.content === pending.message) return current
      return [...current, { role: "user", content: pending.message } as ChatMessage].slice(-100)
    })
    startResume(pending)
    return () => {
      stopResume()
    }
  }, [historyLoaded, startResume, stopResume])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
  }, [messages, sending])

  async function copyAnswer(content: string, index: number) {
    try {
      await navigator.clipboard.writeText(content)
      setCopiedIndex(index)
      window.setTimeout(() => setCopiedIndex(null), 1800)
    } catch {
      setError(t.assistant.copyError)
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const cleanMessage = message.trim()
    if (!cleanMessage || sending) return

    setError("")
    setSending(true)
    setMessage("")

    const pending = pendingOperationRef.current
    const isPendingResend = pending?.message === cleanMessage
    if (isPendingResend) {
      // The question of the pending operation is already in the history.
      // Add it only when the history does not end with it.
      setMessages((current) => {
        const last = current[current.length - 1]
        if (last && last.role === "user" && last.content === cleanMessage) return current
        return [...current, { role: "user", content: cleanMessage } as ChatMessage].slice(-100)
      })
    } else {
      setMessages((current) => [
        ...current,
        { role: "user", content: cleanMessage } as ChatMessage,
      ].slice(-100))
    }

    const operationId = isPendingResend
      ? pending.operationId
      : globalThis.crypto?.randomUUID?.()
    if (!operationId) {
      setError(t.assistant.unavailable)
      setSending(false)
      return
    }

    const pendingRecord: PendingOperation = { message: cleanMessage, operationId, tier }
    pendingOperationRef.current = pendingRecord
    writePendingOperation(pendingRecord)
    stopResume()

    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), assistantClientTimeout(tier))

    let responseStatus = 0
    let clearPendingOnError = false
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        credentials: "include",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: cleanMessage,
          history: recentHistory,
          language: detectMessageLanguage(cleanMessage, locale),
          mode: "general",
          tier,
          assistantOperationId: operationId,
        }),
      })
      responseStatus = response.status

      const data = await response.json().catch(() => null)

      if (response.status === 202 && data?.state === "pending") {
        startResume(pendingRecord)
        return
      }

      if (!response.ok) {
        const copy = failureCopy[locale]
        if (confirmedAssistantRefund(response.status, data)) {
          clearPendingOnError = true
          await loadUsage()
          throw new Error(confirmedAssistantTimeout(response.status, data) ? refundCopy[locale].timeout : refundCopy[locale].failure)
        }
        if (response.status === 401) {
          clearPendingOnError = true
          throw new Error(copy.session)
        }
        if (response.status === 409) {
          const expired = typeof data?.error === "string" && /expired/i.test(data.error)
          clearPendingOnError = expired
          throw new Error(expired ? copy.expired : copy.conflict)
        }
        if (response.status === 413) {
          clearPendingOnError = true
          throw new Error(copy.tooLarge)
        }
        if (response.status === 403) {
          clearPendingOnError = true
          throw new Error(typeof data?.error === "string" ? data.error : copy.unavailable)
        }
        if (response.status === 429) {
          if (data?.code === "ASSISTANT_DAILY_CAPACITY_EXHAUSTED") {
            throw new Error(dailyCapacityCopy[locale])
          }
          if (data?.code === "ASSISTANT_CREDITS_EXHAUSTED") {
            clearPendingOnError = true
            throw new Error("Your monthly AI allowance and Top-Up balance are empty. Buy extra AI credits or upgrade your plan to continue.")
          }
          throw new Error(copy.rate(safeRetryAfterSeconds(response)))
        }
        if (response.status === 503) {
          throw new Error(copy.unavailable)
        }
        throw new Error(copy.unavailable)
      }

      const answer =
        typeof data?.response === "string"
          ? data.response.trim()
          : ""

      if (!answer) {
        throw new Error(t.assistant.emptyResponse)
      }

      setMessages((current) => [
        ...current,
        { role: "assistant", content: answer } as ChatMessage,
      ].slice(-100))
      clearPendingOperationState()
      await loadUsage()
    } catch (requestError) {
      const copy = failureCopy[locale]
      // Ambiguous outcomes keep the pending record that was saved before the request.
      if (clearPendingOnError) clearPendingOperationState()
      setError(
        controller.signal.aborted
          ? copy.network
          : requestError instanceof Error
            ? requestError.message
            : copy.network
      )
    } finally {
      window.clearTimeout(timeout)
      setSending(false)
    }
  }

  if (!hydrated || isPending) {
    return <SkeletonSurface lines={4} className="min-h-52" />
  }

  if (aiAvailability.loading) {
    return <SkeletonSurface lines={4} className="min-h-52" />
  }

  if (!aiAvailability.status.assistantEnabled) {
    return <ComingSoonCard feature="assistant" className="mx-auto mt-12 max-w-xl" />
  }

  if (!session?.user) {
    return (
      <IntelligenceCard tone="violet" className="p-8">
        <h2 className="text-2xl font-semibold">{t.assistant.signInTitle}</h2>
        <p className="mt-3 text-muted-foreground">
          {t.assistant.signInBody}
        </p>
        <Link
          href="/login"
          className="mt-6 inline-flex rounded-xl bg-primary px-5 py-3 font-medium text-primary-foreground"
        >
          {t.assistant.goLogin}
        </Link>
      </IntelligenceCard>
    )
  }

  return (
    <div className="partner-workspace">
      <aside className="partner-context">
        <div><p className="ve-eyebrow">{p.context}</p><h2>{p.continuity}</h2><p>{p.continuityText}</p><small className="text-xs text-muted-foreground">{companion.context.slice(0, 2).join(" · ")}</small></div>
        <dl><div><dt><Users aria-hidden/>{p.customers}</dt><dd>{customers.length}</dd></div><div><dt><ListChecks aria-hidden/>{p.tasks}</dt><dd>{tasks.filter(item=>!item.done).length}</dd></div><div><dt><FileText aria-hidden/>{p.documents}</dt><dd>{documents.length}</dd></div><div><dt><Receipt aria-hidden/>{p.overdue}</dt><dd>{overdueInvoices}</dd></div><div><dt><Check aria-hidden/>{p.followups}</dt><dd>{activeFollowUps}</dd></div></dl>
        {recommendedAction&&<div className="rounded-xl border border-primary/25 bg-primary/[.07] p-3"><p className="text-[.65rem] font-semibold uppercase tracking-[.14em] text-primary">{p.next}</p><Link href={recommendedAction.href} className="mt-2 flex min-h-11 items-center gap-2 text-sm font-semibold text-foreground">{recommendedAction.label}<ArrowUpRight aria-hidden className="ml-auto size-4 text-primary"/></Link></div>}
        <div className="partner-state"><span/><div><strong>{syncState==="cloud"?t.assistant.synced:syncState==="saving"?t.assistant.saving:t.assistant.loading}</strong><small>{usage?`${usage.plan} · ${usage.aiMessages}/${usage.aiLimit} · Top-Up ${usage.assistantTopUpCredits}`:"HEGEVA workspace"}</small></div></div>
      </aside>
      <section className="partner-conversation">
      <div className="partner-conversation-head">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="ve-eyebrow">Ashna · HEGEVA Core</p><p className="text-sm text-muted-foreground">Prepared actions always require your approval · {t.assistant.signedIn} {session.user.email}</p></div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([])
                setError("")
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Trash2 className="size-3.5" aria-hidden />
              {t.assistant.clear}
            </button>
          )}
        </div>
      </div>

      <div className="partner-thread">
        {messages.length === 0 ? (
          <div className="partner-empty"><Sparkles aria-hidden/><p className="ve-eyebrow">{p.start}</p><h3>{p.empty}</h3><div>{companion.suggestions.map(suggestion=><button key={suggestion} type="button" onClick={()=>setMessage(suggestion)}>{suggestion}<ArrowUp aria-hidden/></button>)}</div></div>
        ) : (
          messages.map((item, index) => (
            <article key={`${item.role}-${index}`} className={item.role === "user"?"partner-message is-user":"partner-message is-hegeva"}><header><span>{item.role==="user"?p.you:p.hegeva}</span><small>{String(index+1).padStart(2,"0")}</small></header><div>
              {item.role === "user" ? (
                <p className="whitespace-pre-wrap text-sm leading-6">{item.content}</p>
              ) : (
                <>
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    skipHtml
                    components={{
                      p: (props) => <p className="mb-3 text-sm leading-6 last:mb-0" {...props} />,
                      strong: (props) => <strong className="font-semibold text-foreground" {...props} />,
                      ul: (props) => <ul className="mb-3 list-disc space-y-1 pl-5 text-sm last:mb-0" {...props} />,
                      ol: (props) => <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm last:mb-0" {...props} />,
                      li: (props) => <li className="leading-6" {...props} />,
                      code: (props) => <code className="rounded bg-background/70 px-1.5 py-0.5 text-[0.85em]" {...props} />,
                      a: (props) => <a className="text-primary underline underline-offset-2" target="_blank" rel="noreferrer" {...props} />,
                      blockquote: (props) => <blockquote className="my-3 border-l-2 border-primary/50 pl-3 text-muted-foreground" {...props} />,
                    }}
                  >
                    {item.content}
                  </ReactMarkdown>
                  <button
                    type="button"
                    onClick={() => void copyAnswer(item.content, index)}
                    aria-label={t.assistant.copy}
                    title={t.assistant.copy}
                    className="absolute right-2 top-2 rounded-lg p-2 text-muted-foreground opacity-70 transition hover:bg-background hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                  >
                    {copiedIndex === index ? <Check className="size-4 text-primary" aria-hidden /> : <Copy className="size-4" aria-hidden />}
                  </button>
                </>
              )}
            </div></article>
          ))
        )}

        {sending && (
          <div className="partner-thinking" role="status" aria-live="polite">
            <AICore state="thinking" className="scale-75" />
            <span>{t.assistant.thinking}</span>
          </div>
        )}

        {error && (
          <div role="alert" aria-live="assertive" className="rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <p>{error}</p>
            {usage && usage.aiRemaining <= 0 && usage.assistantTopUpCredits <= 0 && <div className="mt-3 flex flex-wrap gap-2"><Link href="/account?topup=assistant#assistant-topup" className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground">Buy extra AI credits</Link><Link href="/pricing" className="rounded-lg border border-border px-3 py-2 text-xs font-semibold text-foreground">View plans</Link></div>}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={submit} className="partner-composer">
        <fieldset className="mb-3 flex flex-wrap gap-2" aria-label="Assistant mode">
          {(["standard", "advanced"] as AssistantTier[]).map((option) => (
            <label key={option} className={`min-w-44 rounded-xl border p-3 text-xs ${tier === option ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground"}`}>
              <input type="radio" name="assistant-tier" value={option} checked={tier === option} disabled={option === "advanced" && !advancedAvailable} onChange={() => setTier(option)} className="mr-2" />
              <strong>{tierCopy[locale][option].label}</strong><span className="ml-1">· {tierCopy[locale][option].helper}</span>
            </label>
          ))}
        </fieldset>
        {!advancedEntitled && <p className="-mt-1 mb-3 text-xs text-muted-foreground">{tierCopy[locale].advanced.upgrade}</p>}
        {advancedEntitled && !aiAvailability.status.advancedAssistantEnabled && <p className="-mt-1 mb-3 text-xs text-muted-foreground">{tierCopy[locale].advanced.unavailable}</p>}
        <div className="flex flex-col gap-3 sm:flex-row">
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            maxLength={2500}
            rows={3}
            placeholder={t.assistant.placeholder}
            className="min-h-24 flex-1 resize-none border-0 bg-transparent px-1 py-2 text-sm outline-none"
          />
          <button
            type="submit"
            disabled={sending || !message.trim()}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 self-end rounded-xl bg-primary px-5 py-3 font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {sending ? t.assistant.sending : t.assistant.send}<ArrowUp className="size-4" aria-hidden/>
          </button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {t.assistant.hint}
        </p>
      </form></section>
    </div>
  )
}

const tierCopy: Record<SupportedLanguage, Record<AssistantTier, { label: string; helper: string; upgrade?: string; unavailable?: string }>> = {
  en: { standard: { label: "Standard", helper: "Fast everyday business help · 1 credit" }, advanced: { label: "Advanced", helper: "Deeper reasoning for complex business tasks · 8 credits", upgrade: "Advanced is available with Premium or Pro.", unavailable: "Advanced is not configured for use yet." } },
  hu: { standard: { label: "Standard", helper: "Gyors segítség a mindennapi üzleti feladatokhoz · 1 kredit" }, advanced: { label: "Advanced", helper: "Mélyebb gondolkodás összetett üzleti feladatokhoz · 8 kredit", upgrade: "Az Advanced a Premium vagy Pro csomaggal érhető el.", unavailable: "Az Advanced még nincs használatra beállítva." } },
  de: { standard: { label: "Standard", helper: "Schnelle Hilfe für den Geschäftsalltag · 1 Guthaben" }, advanced: { label: "Advanced", helper: "Tieferes Denken für komplexe Geschäftsaufgaben · 8 Guthaben", upgrade: "Advanced ist mit Premium oder Pro verfügbar.", unavailable: "Advanced ist noch nicht für die Nutzung konfiguriert." } },
  fr: { standard: { label: "Standard", helper: "Aide rapide pour les tâches quotidiennes · 1 crédit" }, advanced: { label: "Advanced", helper: "Analyse approfondie pour les tâches complexes · 8 crédits", upgrade: "Advanced est disponible avec Premium ou Pro.", unavailable: "Advanced n’est pas encore configuré pour être utilisé." } },
  es: { standard: { label: "Estándar", helper: "Ayuda rápida para las tareas cotidianas · 1 crédito" }, advanced: { label: "Avanzado", helper: "Razonamiento más profundo para tareas complejas · 8 créditos", upgrade: "Avanzado está disponible con Premium o Pro.", unavailable: "Avanzado aún no está configurado para su uso." } },
}
