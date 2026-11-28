import { Fragment, type ReactNode } from "react";

/**
 * Minimal, safe Markdown renderer for admin-authored content (headings,
 * paragraphs, bullet lists, bold, links). No raw HTML is ever rendered.
 */
export function Markdown({ source }: { source: string }) {
  const blocks = source.replace(/\r\n/g, "\n").split(/\n{2,}/);
  return (
    <div className="prose-luxe">
      {blocks.map((block, i) => {
        const b = block.trim();
        if (!b) return null;
        if (b.startsWith("### ")) return <h3 key={i}>{inline(b.slice(4))}</h3>;
        if (b.startsWith("## ")) return <h2 key={i}>{inline(b.slice(3))}</h2>;
        if (/^[-*] /m.test(b) && b.split("\n").every((l) => /^[-*] /.test(l.trim()))) {
          return (
            <ul key={i}>
              {b.split("\n").map((l, j) => (
                <li key={j}>{inline(l.trim().slice(2))}</li>
              ))}
            </ul>
          );
        }
        return <p key={i}>{b.split("\n").map((l, j, arr) => <Fragment key={j}>{inline(l)}{j < arr.length - 1 && <br />}</Fragment>)}</p>;
      })}
    </div>
  );
}

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*([^*]+)\*\*)|(\[([^\]]+)\]\(([^)\s]+)\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[2]) out.push(<strong key={k++}>{m[2]}</strong>);
    else if (m[4]) {
      const href = m[5];
      const safe = /^(https?:\/\/|\/|mailto:|tel:|#)/.test(href) ? href : "#";
      const external = safe.startsWith("http");
      out.push(
        <a key={k++} href={safe} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
          {m[4]}
        </a>,
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
