import { Send, Sparkles, X } from 'lucide-react';

export default function AmiaChatPanel({
  market = '',
  chatMessages = [],
  chatInput = '',
  chatLoading = false,
  chatError = '',
  chatAskError = null,
  onChatInputChange = () => {},
  onAskAi = () => {},
  onRetryAsk = () => {},
  onClose = () => {},
}) {
  return (
    <section
      role="complementary"
      aria-label={`Ask AMIA about ${market} recommendations`}
      className="card fixed inset-x-3 top-16 bottom-3 z-30 flex min-w-0 flex-col overflow-hidden rounded-xl sm:inset-x-auto sm:right-6 sm:top-[100px] sm:bottom-[72px] sm:w-[392px] sm:max-w-[calc(100vw-24px)]"
    >
      <header className="border-b border-[#E9E6E0] bg-white px-3.5 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <Sparkles size={22} className="mt-0.5 shrink-0 text-[#B9975B]" />
            <div className="min-w-0">
              <h2 className="text-[20px] font-medium leading-6 text-[#1C1C1C]" style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}>
                Ask AMIA
              </h2>
              <p className="mt-0.5 truncate text-[10px] text-[#666A64]">
                Interactive Marketing Intelligence ({market} Market)
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close AMIA chat"
            onClick={onClose}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#555A54] hover:bg-[#F5F3EF]"
          >
            <X size={16} />
          </button>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <span className="rounded-full border border-[#E9DFC8] bg-[#FBF7EC] px-2 py-1 text-[9px] font-medium text-[#795A2A]">
            ● Evidence Grounded
          </span>
          <span className="rounded-full border border-[#E9DFC8] bg-[#FBF7EC] px-2 py-1 text-[9px] font-medium text-[#795A2A]">
            ✧ Gemini 3.5 Flash Lite
          </span>
        </div>
      </header>

      <div
        role="log"
        aria-live="polite"
        className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#FDFCFA] px-3.5 py-3"
      >
        {chatMessages.length === 0 && !chatLoading && (
          <p className="rounded-lg border border-dashed border-[#E5E1D9] bg-white px-3 py-3 text-[11px] leading-5 text-[#686D67]">
            Ask about these recommendations, the campaign metrics behind them, or compare channel performance.
          </p>
        )}
        {chatMessages.map((message, index) => (
          <div
            key={`${message.role}-${index}`}
            className={`max-w-[96%] rounded-lg px-3 py-2.5 text-[11px] leading-[1.55] ${
              message.role === 'user'
                ? 'ml-auto bg-[#F3F0E7] text-[#282B27]'
                : message.isError
                  ? 'border border-error/20 bg-error/5 text-error'
                  : 'bg-[#EFF5F0] text-[#252925]'
            }`}
          >
            <p className="whitespace-pre-wrap">{String(message.content)}</p>
          </div>
        ))}
        {chatAskError ? (
          <div role="alert" className="rounded-lg border border-[#F0D8D5] bg-[#FCF2F1] px-3 py-2.5 text-[11px] text-[#A33D36]">
            <p>{chatAskError.error}</p>
            <button
              type="button"
              onClick={onRetryAsk}
              disabled={chatLoading || !chatAskError.question}
              className="mt-2 rounded-md border border-current px-2 py-1 text-[10px] font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              Retry
            </button>
          </div>
        ) : chatLoading ? (
          <p role="status" className="rounded-lg bg-[#EFF5F0] px-3 py-2.5 text-[11px] text-[#686D67]">
            AMIA is thinking…
          </p>
        ) : chatError ? <p role="alert" className="text-[11px] text-error">{chatError}</p> : null}
      </div>

      <div className="border-t border-[#E9E6E0] bg-white px-3 py-2.5">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {['Draft email campaign brief', 'Compare Xiaohongshu vs Meta ROI'].map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onAskAi(prompt)}
              disabled={chatLoading}
              className="inline-flex items-center gap-1 rounded-full border border-[#E4E0D7] bg-white px-2 py-1 text-[9px] text-[#343832] hover:bg-[#F8F7F4] disabled:opacity-60"
            >
              <Sparkles size={10} className="text-[#B9975B]" />
              {prompt}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-[#DAD7D1] bg-white p-1.5">
          <input
            type="text"
            value={chatInput}
            onChange={(event) => onChatInputChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                onAskAi();
              }
            }}
            placeholder="Ask AMIA about these recommendations..."
            className="h-8 min-w-0 flex-1 border-0 bg-transparent px-1 text-[11px] text-[#30332F] outline-none focus:ring-0"
            disabled={chatLoading}
          />
          <button
            type="button"
            onClick={() => onAskAi()}
            disabled={chatLoading || !chatInput.trim()}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-[#4D826C] px-2.5 text-[10px] font-medium text-white hover:bg-[#3F715C] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {chatLoading ? 'Thinking…' : 'Send Message'}
            <Send size={12} />
          </button>
        </div>
      </div>
    </section>
  );
}
