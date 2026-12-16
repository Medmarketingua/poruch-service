import ReactMarkdown from "react-markdown";

/** Безпечний Markdown: сирий HTML не виконується, посилання лише http(s), mailto, tel і відносні. */
export default function Markdown({ children }: { children: string }) {
  return (
    <div className="md">
      <ReactMarkdown
        skipHtml
        urlTransform={(url) => (/^(https?:|mailto:|tel:|\/|#)/i.test(url) ? url : "")}
      >{children}</ReactMarkdown>
    </div>
  );
}
