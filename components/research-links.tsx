export const researchLinkStyle =
  "text-blue-800 underline decoration-blue-800/30 underline-offset-4 hover:decoration-current focus-visible:outline-offset-4";

export function ResearchLinks({ links }: { links: readonly (readonly [string, string])[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5 text-[15px] leading-relaxed marker:text-muted-foreground">
      {links.map(([label, href]) => (
        <li key={href}>
          <a className={researchLinkStyle} href={href}>{label}</a>
        </li>
      ))}
    </ul>
  );
}
