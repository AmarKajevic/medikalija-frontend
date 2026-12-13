import { FormEvent, KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router";
import { LuRotateCcw, LuSendHorizontal, LuThumbsDown, LuThumbsUp, LuX } from "react-icons/lu";
import { useAuth } from "@app/providers/AuthContext";
import { getErrorMessage } from "@shared/lib/notify";
import HelpMascot, { NurseIcon } from "./HelpMascot";
import { askHelp, HelpTurn, pageTitleFor, rateHelp, suggestionsFor, useHelpStatus } from "./model";

// Dugme "Pomoć" u gornjoj traci: otvara prozor sa desne strane u kom osoblje piše pitanje
// ("Kako da...") i dobija kratko uputstvo korak po korak. Razgovor ostaje dok se ne zatvori
// aplikacija ili klikne "Novi razgovor". Prikazuje se samo kad je pomoćnik podešen na serveru.

/** question: pitanje na koje je ovo odgovor (za ocenu 👍/👎) */
type Message = HelpTurn & { error?: boolean; question?: string; rated?: "up" | "down" };

/** **podebljano** iz odgovora → <strong> (ostalo kao običan tekst) */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : part.replace(/\*/g, "")
  );
}

function Answer({ text }: { text: string }) {
  return (
    <div className="space-y-1.5">
      {text
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line, i) => (
          // Redovi se pojavljuju jedan za drugim, kao da pomoćnik upravo piše
          <p key={i} className="help-rise" style={{ animationDelay: `${Math.min(i, 8) * 90}ms` }}>
            {inline(line.replace(/^[-•]\s+/, "• "))}
          </p>
        ))}
    </div>
  );
}

export default function HelpAssistant() {
  const { data: enabled } = useHelpStatus();
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  // Kartica na stranici (npr. profil ?tab=care, fizikalna ?view=reports) — samo naziv kartice, bez podataka
  const params = new URLSearchParams(search);
  const tab = params.get("tab") ?? params.get("view") ?? "";
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [messages, busy]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (!enabled) return null;

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    const history = messages.filter((m) => !m.error).map(({ role, text: t }) => ({ role, text: t }));
    setMessages((m) => [...m, { role: "user", text: question }]);
    setDraft("");
    setBusy(true);
    try {
      const answer = await askHelp(question, history, { path: pathname, title: pageTitleFor(pathname), tab });
      setMessages((m) => [...m, { role: "assistant", text: answer, question }]);
    } catch (err) {
      setMessages((m) => [...m, { role: "assistant", text: getErrorMessage(err, "Pomoćnik trenutno ne odgovara. Pokušajte ponovo."), error: true }]);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  // Ocena odgovora: šalje se u pozadini; greška se ne prikazuje (ocena nije važna za rad)
  const rate = (index: number, rating: "up" | "down") => {
    const m = messages[index];
    if (!m?.question || m.rated) return;
    setMessages((all) => all.map((x, i) => (i === index ? { ...x, rated: rating } : x)));
    rateHelp({ question: m.question, answer: m.text, rating, path: pathname }).catch(() => {});
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(draft);
  };

  // Enter šalje, Shift+Enter je novi red
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send(draft);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex h-9 items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 text-sm font-semibold text-brand-700 transition hover:bg-brand-100 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300"
      >
        <NurseIcon size={22} className="-my-1" />
        <span>Pomoć</span>
      </button>

      {open &&
        createPortal(
          <aside
            role="dialog"
            aria-label="Pomoć"
            className="help-panel-in fixed inset-y-0 right-0 z-[100002] flex w-full flex-col border-l border-gray-200 bg-white shadow-theme-xl dark:border-gray-800 dark:bg-gray-900 sm:w-[440px]"
          >
            <header className="flex items-start gap-3 border-b border-gray-200 px-5 py-4 dark:border-gray-800">
              {/* 3D sestra je u zaglavlju tek kad počne razgovor (pre toga je velika, na sredini) */}
              {messages.length > 0 ? (
                <span className="-my-2 shrink-0 rounded-full bg-brand-50 dark:bg-brand-500/15">
                  <HelpMascot size={56} busy={busy} />
                </span>
              ) : (
                <NurseIcon size={40} />
              )}
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Pomoć</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">Pitajte kako se nešto radi u aplikaciji.</p>
              </div>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  className="flex h-9 items-center gap-1 rounded-lg px-2 text-sm text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5"
                >
                  <LuRotateCcw className="h-4 w-4" /> Novi razgovor
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Zatvori pomoć"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5"
              >
                <LuX className="h-5 w-5" />
              </button>
            </header>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-base leading-relaxed" aria-live="polite">
              {messages.length === 0 && (
                <div className="space-y-3">
                  <div className="flex flex-col items-center pb-2 pt-4 text-center">
                    <span className="help-mascot-stage rounded-full">
                      <HelpMascot size={168} busy={busy} />
                    </span>
                    <p className="help-rise mt-3 text-xl font-semibold text-gray-900 dark:text-white">Kako mogu da pomognem?</p>
                  </div>
                  <p className="text-gray-700 dark:text-gray-300">Napišite pitanje svojim rečima, na primer „Kako da dodam lek?”. Ili izaberite:</p>
                  <ul className="space-y-2">
                    {suggestionsFor(user?.role).map((s) => (
                      <li key={s}>
                        <button
                          type="button"
                          onClick={() => void send(s)}
                          className="w-full rounded-xl border border-gray-200 px-4 py-3 text-left text-gray-800 transition hover:border-brand-300 hover:bg-brand-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-brand-500/10"
                        >
                          {s}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {messages.map((m, i) =>
                m.role === "user" ? (
                  <div key={i} className="help-rise ml-8 rounded-2xl rounded-br-md bg-brand-600 px-4 py-3 text-white">
                    {m.text}
                  </div>
                ) : (
                  <div
                    key={i}
                    className={`mr-4 rounded-2xl rounded-bl-md px-4 py-3 ${
                      m.error ? "bg-error-50 text-error-700 dark:bg-error-500/10 dark:text-error-300" : "bg-gray-100 text-gray-900 dark:bg-white/5 dark:text-white/90"
                    }`}
                  >
                    <Answer text={m.text} />
                    {!m.error && m.question && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-200 pt-2 text-sm text-gray-500 dark:border-white/10 dark:text-gray-400">
                        {m.rated ? (
                          <span role="status">{m.rated === "up" ? "Hvala!" : "Hvala. Uprava će videti da odgovor nije bio dobar."}</span>
                        ) : (
                          <>
                            <span>Da li je pomoglo?</span>
                            <button type="button" onClick={() => rate(i, "up")} className="flex h-8 items-center gap-1 rounded-lg px-2 hover:bg-white dark:hover:bg-white/10">
                              <LuThumbsUp className="h-4 w-4" /> Pomoglo je
                            </button>
                            <button type="button" onClick={() => rate(i, "down")} className="flex h-8 items-center gap-1 rounded-lg px-2 hover:bg-white dark:hover:bg-white/10">
                              <LuThumbsDown className="h-4 w-4" /> Nije tačno
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )
              )}

              {busy && (
                <div className="help-rise mr-4 flex w-fit items-center gap-3 rounded-2xl rounded-bl-md bg-gray-100 px-4 py-3 text-gray-500 dark:bg-white/5" role="status">
                  <span className="help-dots flex items-center gap-1 text-brand-500" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                  Pišem odgovor...
                </div>
              )}
              <div ref={endRef} />
            </div>

            <form onSubmit={onSubmit} className="border-t border-gray-200 px-5 py-4 dark:border-gray-800">
              <label htmlFor="help-question" className="sr-only">
                Vaše pitanje
              </label>
              <div className="flex items-end gap-2">
                <textarea
                  id="help-question"
                  ref={inputRef}
                  rows={2}
                  maxLength={600}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={onKeyDown}
                  placeholder="Upišite pitanje..."
                  className="min-h-[3rem] flex-1 resize-none rounded-xl border border-gray-300 px-3 py-2 text-base text-gray-900 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={busy || !draft.trim()}
                  className="flex h-12 items-center gap-1.5 rounded-xl bg-brand-600 px-4 font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50"
                >
                  <LuSendHorizontal className="h-5 w-5" /> Pošalji
                </button>
              </div>
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">Ne upisujte imena ni podatke pacijenata. Pomoćnik može da pogreši — ako nešto nije jasno, pitajte upravu.</p>
            </form>
          </aside>,
          document.body
        )}
    </>
  );
}
