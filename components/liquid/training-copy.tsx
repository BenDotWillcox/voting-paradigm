import { Children, Fragment, isValidElement, type ReactNode } from "react";

// Keep the same gap between sentences and between separate exercise paragraphs.
export const promptSpacing = "space-y-[0.4em] sm:space-y-[0.6em]";

// A sentence can span several JSX children. Group those children together,
// preserving emphasis and treating manual breaks like sentence boundaries.
export function promptLines(copy: ReactNode): ReactNode {
  const lines: ReactNode[][] = [];
  let line: ReactNode[] = [];
  function endLine() {
    if (line.length) lines.push(line);
    line = [];
  }

  function append(part: ReactNode) {
    if (isValidElement<{ children?: ReactNode }>(part) && part.type === Fragment) {
      Children.forEach(part.props.children, append);
    } else if (isValidElement(part) && part.type === "br") {
      endLine();
    } else if (typeof part === "string") {
      part.replace(/([.!?]) +/g, "$1\n").split(/\r?\n/).forEach((text, index) => {
        if (index) endLine();
        if (text && (line.length || text.trim())) line.push(text);
      });
    } else if (part != null) {
      line.push(part);
    }
  }

  Children.forEach(copy, append);
  endLine();
  if (!lines.length) return null;
  return (
    <span className={"block " + promptSpacing}>
      {lines.map((parts, index) => <span key={index} className="block">{Children.toArray(parts)}</span>)}
    </span>
  );
}

// A different answer can change the feedback without advancing the step.
// Ignore JSX identity so unrelated renders never restart the entrance.
export function promptKey(copy: ReactNode): string {
  return Children.map(copy, (part) => isValidElement<{ children?: ReactNode }>(part)
    ? promptKey(part.props.children) : String(part))?.join("") ?? "";
}
