import { useEffect, useRef, useState } from "react";
import type { PageCitation } from "@chatbot/core";
import { askPage } from "../shared/api";
import {
	getActiveTab,
	sendToTab,
	type ChunksResponse,
} from "../shared/messages";
import type { UiMessage } from "./types";
import { MessageList } from "./components/MessageList";

const SUGGESTED_PROMPTS = [
	"Summarize this page",
	"What are the key points?",
	"Where does it mention pricing?",
];

let messageCounter = 0;
function nextId(): string {
	return `m${messageCounter++}`;
}

export function App() {
	const [messages, setMessages] = useState<UiMessage[]>([]);
	const [input, setInput] = useState("");
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [failedQuestion, setFailedQuestion] = useState<string | null>(null);
	const [status, setStatus] = useState("");
	const [page, setPage] = useState<{ title: string; url: string } | null>(null);
	const [readable, setReadable] = useState(true);

	const bottomRef = useRef<HTMLDivElement>(null);
	const composerRef = useRef<HTMLTextAreaElement>(null);
	const restoreComposerFocus = useRef(false);
	const messageCount = messages.length;

	useEffect(() => {
		getActiveTab().then((tab) => {
			if (!tab) return;
			setPage({ title: tab.title ?? "This page", url: tab.url ?? "" });
			const url = tab.url ?? "";
			setReadable(url.startsWith("http://") || url.startsWith("https://"));
		});
	}, []);

	useEffect(() => {
		if (messageCount > 0 || loading)
			bottomRef.current?.scrollIntoView({ behavior: "smooth" });
	}, [messageCount, loading]);

	useEffect(() => {
		if (!loading && restoreComposerFocus.current) {
			restoreComposerFocus.current = false;
			composerRef.current?.focus();
		}
	}, [loading]);

	async function ask(question: string) {
		const trimmed = question.trim();
		if (!trimmed || loading) return;

		setError(null);
		setFailedQuestion(null);
		setStatus("Reading page");
		restoreComposerFocus.current = true;
		setInput("");
		setMessages((prev) => [
			...prev,
			{ id: nextId(), role: "user", text: trimmed },
		]);
		setLoading(true);

		try {
			const tab = await getActiveTab();
			if (!tab?.id) {
				throw new Error("No active tab to read.");
			}

			// Extract fresh content so the chunk ids we send match the content
			// script's current id -> element map for later highlighting.
			const res = await sendToTab<ChunksResponse>(tab.id, {
				type: "GET_CHUNKS",
			});
			if (!res?.ok) {
				throw new Error(
					"I can't read this page. Try an ordinary web page (not a browser or extension page).",
				);
			}
			if (res.chunks.length === 0) {
				throw new Error("I couldn't find any readable text on this page.");
			}

			const result = await askPage({
				question: trimmed,
				url: res.url,
				title: res.title,
				chunks: res.chunks,
			});

			setMessages((prev) => [
				...prev,
				{
					id: nextId(),
					role: "assistant",
					text: result.answer,
					found: result.found,
					citations: result.citations,
					chunks: res.chunks,
					tabId: tab.id,
				},
			]);
			setStatus("Answer ready");
		} catch (err) {
			setError(err instanceof Error ? err.message : "Something went wrong.");
			setFailedQuestion(trimmed);
			setInput(trimmed);
			setStatus("");
		} finally {
			setLoading(false);
		}
	}

	async function handleHighlight(message: UiMessage, citation: PageCitation) {
		if (message.tabId == null) return;
		const res = await sendToTab(message.tabId, {
			type: "HIGHLIGHT",
			chunkId: citation.chunkId,
			quote: citation.quote,
		});
		if (!res?.ok) {
			setError("Couldn't highlight the source (the page may have changed).");
		} else {
			setStatus("Source highlighted on the page");
		}
	}

	return (
		<div className="flex h-full flex-col bg-white">
			{/* Header */}
			<header className="border-b border-gray-200 px-4 py-3">
				<h1 className="text-sm font-semibold text-gray-900">Ask This Page</h1>
				{page && (
					<p className="mt-0.5 truncate text-xs text-gray-500" title={page.url}>
						{page.title}
					</p>
				)}
			</header>

			{/* Conversation */}
			<main
				className="flex-1 overflow-y-auto px-4 py-4"
				aria-label="Conversation"
				aria-busy={loading}
			>
				{messages.length === 0 ? (
					<div className="flex flex-col gap-3">
						<p className="text-sm text-gray-600">
							Ask a question about this page and I&apos;ll answer using its
							content, then show you exactly where the answer came from.
						</p>
						{readable && (
							<div className="flex flex-col gap-1.5">
								{SUGGESTED_PROMPTS.map((prompt) => (
									<button
										key={prompt}
										type="button"
										onClick={() => ask(prompt)}
										className="rounded-lg border border-gray-200 px-3 py-2 text-left text-sm text-gray-700 transition hover:border-brand hover:bg-brand-light"
									>
										{prompt}
									</button>
								))}
							</div>
						)}
						{!readable && (
							<p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
								This page can&apos;t be read. Open an ordinary web page and try
								again.
							</p>
						)}
					</div>
				) : (
					<MessageList
						messages={messages}
						loading={loading}
						onHighlight={handleHighlight}
					/>
				)}
				<div ref={bottomRef} />
			</main>

			<div role="status" aria-live="polite" className="sr-only">
				{status}
			</div>

			{/* Error banner */}
			{error && (
				<div
					role="alert"
					className="border-t border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700"
				>
					<p>{error}</p>
					{failedQuestion && (
						<button
							type="button"
							onClick={() => ask(failedQuestion)}
							className="mt-2 rounded border border-red-700 px-2 py-1 font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
						>
							Retry question
						</button>
					)}
				</div>
			)}

			{/* Composer */}
			<footer className="border-t border-gray-200 p-3">
				<form
					onSubmit={(e) => {
						e.preventDefault();
						ask(input);
					}}
					className="flex items-end gap-2"
				>
					<textarea
						ref={composerRef}
						aria-label="Ask about this page"
						value={input}
						onChange={(e) => setInput(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Enter" && !e.shiftKey) {
								e.preventDefault();
								ask(input);
							}
						}}
						rows={1}
						placeholder="Ask about this page..."
						disabled={loading}
						className="max-h-32 min-h-[40px] flex-1 resize-none rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-brand focus:ring-1 focus:ring-brand disabled:bg-gray-50"
					/>
					<button
						type="submit"
						disabled={loading || !input.trim()}
						className="h-10 shrink-0 rounded-lg bg-brand px-4 text-sm font-medium text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"
					>
						Ask
					</button>
				</form>
			</footer>
		</div>
	);
}
