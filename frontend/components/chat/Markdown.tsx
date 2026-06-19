import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Markdown renderer with Rikumi-themed inline styles (no raw HTML). */
export default function Markdown({ children }: { children: string }) {
  return (
    <div className="space-y-1 break-words text-[0.95rem] leading-relaxed">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ ...props }) => (
            <a {...props} target="_blank" rel="noreferrer" className="text-ui-cyan underline underline-offset-2" />
          ),
          code: ({ ...props }) => (
            <code {...props} className="rounded bg-black/30 px-1 py-0.5 font-mono text-[0.85em]" />
          ),
          ul: ({ ...props }) => <ul {...props} className="list-disc pl-5" />,
          ol: ({ ...props }) => <ol {...props} className="list-decimal pl-5" />,
          strong: ({ ...props }) => <strong {...props} className="font-semibold text-white" />,
          p: ({ ...props }) => <p {...props} className="m-0" />,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
