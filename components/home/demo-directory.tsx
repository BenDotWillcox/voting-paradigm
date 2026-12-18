import { ArrowRight, Bot } from "lucide-react";
import Link from "next/link";

import { DEMO_NAV } from "@/lib/site";
import { hemicycleLayout } from "@/lib/story/hemicycle";

// Static miniatures of the demos keep the shortcuts independent of the
// interactive previews and their animations further down the page.
const entries = {
  methods: {
    title: "Voting methods",
    hint: "Same voters, different winners",
    art: (
      <g>
        <rect width="64" height="52" fill="#2775bf" />
        <path d="M0 21H19L32 38V52H0Z" fill="#db543a" />
        <path d="M32 38L49 23H64V52H32Z" fill="#eba713" />
        <path d="M19 21L33 20L49 23L32 38Z" fill="#138f83" />
        <g stroke="white" strokeWidth="1.8" strokeLinejoin="round" fill="#142336">
          <circle cx="32" cy="11" r="3.5" />
          <path d="M11 40l4-7 4 7zM32 23l4 4-4 4-4-4zM47 34h7v7h-7z" />
        </g>
      </g>
    ),
  },
  preferences: {
    title: "AI voting delegates",
    hint: "When should AI defer to you?",
    art: (
      <g>
        <rect width="64" height="52" fill="#ebedff" />
        <path d="M11 9H42Q47 9 47 14V31Q47 36 42 36H20L10 43V36Q6 36 6 31V14Q6 9 11 9Z" fill="#444297" />
        <Bot x="13" y="10" width="26" height="24" color="white" strokeWidth={1.7} />
        <circle cx="47" cy="35" r="11" fill="white" stroke="#ebedff" strokeWidth="2" />
        <path d="M42 35l3 3 6-7" fill="none" stroke="#444297" strokeLinecap="round" strokeWidth="2.5" />
      </g>
    ),
  },
  districts: {
    title: "Districting",
    hint: "Maps drawn by algorithm",
    art: (
      <g stroke="#354836" strokeLinejoin="round">
        <path d="M-1-1H25L32 12L19 28L-1 20Z" fill="#b4d995" />
        <path d="M25-1H65V13L43 20L32 12Z" fill="#c6b3ee" />
        <path d="M-1 20L19 28L24 41L15 53H-1Z" fill="#9ed1e7" />
        <path d="M19 28L32 12L43 20L46 33L24 41Z" fill="#ffcc68" />
        <path d="M43 20L65 13V38L46 33Z" fill="#f6a5b8" />
        <path d="M15 53L24 41L46 33L65 38V53Z" fill="#74cdbd" />
        <path d="M15 12h0M45 8h0M11 36h0M33 27h0M54 26h0M40 45h0" strokeLinecap="round" strokeWidth="4" />
      </g>
    ),
  },
  apportionment: {
    title: "Apportionment",
    hint: "What if the House grew?",
    art: (
      <g>
        <rect width="64" height="52" fill="#f3efe5" />
        {hemicycleLayout(42).slots.map(({ x, y }, i) => (
          <circle key={i} cx={32 + 26 * x} cy={39 - 26 * y} r="2.25" fill={x > 0.26 ? "#20589d" : "#8b8271"} />
        ))}
      </g>
    ),
  },
  liquid: {
    title: "Liquid democracy",
    hint: "Delegate your vote by topic",
    art: (
      <g>
        <rect width="64" height="52" fill="#11194e" />
        <path d="M-3 6L17 14L34 33L54 12L68 15M-2 46L17 14M-2 46L34 33L58 52M54 12L58 52" stroke="#8ababf" fill="none" />
        <circle cx="17" cy="14" r="5" fill="#84c4fd" />
        <circle cx="54" cy="12" r="4" fill="#cbf4ff" />
        <circle cx="34" cy="33" r="14" fill="#77d6ee" fillOpacity=".18" />
        <circle cx="34" cy="33" r="8.5" fill="#a6ebf5" />
        <circle cx="32" cy="30" r="3" fill="white" />
      </g>
    ),
  },
  expressive: {
    title: "Expressive ballots",
    hint: "Go beyond yes or no",
    art: (
      <g>
        <rect width="64" height="52" fill="#e5f5f1" />
        <path d="M0 37Q8 10 22 22T64 42M0 39Q16 43 37 23T64 30" fill="none" stroke="#cf8e70" strokeWidth="1.5" />
        <path d="M-1 40C12 40 18 10 30 10S44 40 65 40" stroke="#087464" strokeWidth="2.5" fill="#1eb094" fillOpacity=".18" />
        <circle cx="30" cy="10" r="4" fill="#087464" stroke="white" strokeWidth="1.5" />
      </g>
    ),
  },
  capabilities: {
    title: "Human Capability Tree",
    hint: "Electricity and voting rights",
    art: (
      <g>
        <rect width="64" height="52" fill="#e9f3e9" />
        <path d="M32 43V35H16V26M32 35H48V26M16 26V18H8V10M16 18H25V10M48 26V18H40V10M48 18H56V10" fill="none" stroke="#376454" strokeWidth="2" strokeLinejoin="round" />
        <g stroke="white" strokeWidth="1.5">
          <circle cx="32" cy="42" r="6" fill="#194b45" />
          <circle cx="16" cy="26" r="5.5" fill="#308366" />
          <circle cx="48" cy="26" r="5.5" fill="#308366" />
          <circle cx="8" cy="10" r="4.5" fill="#76a54a" />
          <circle cx="25" cy="10" r="4.5" fill="#e2a238" />
          <circle cx="40" cy="10" r="4.5" fill="#76a54a" />
          <circle cx="56" cy="10" r="4.5" fill="#76a54a" />
        </g>
      </g>
    ),
  },
};

export function DemoDirectory() {
  return (
    <nav
      aria-label="Demos"
      data-sketch-avoid
      className="mx-auto mt-5 grid max-w-5xl grid-cols-1 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 shadow-[0_12px_32px_-18px_rgb(13_23_38/0.28)] min-[35rem]:grid-cols-2 lg:hidden [@media(max-height:32rem)]:mt-3"
    >
      {DEMO_NAV.map(({ id }) => {
        const { title, hint, art } = entries[id];
        return (
          <Link
            key={id}
            href={`/${id}`}
            prefetch={false}
            className="@container flex items-center gap-2.5 bg-white px-3 py-1.5 min-[35rem]:last:odd:col-span-2 hover:bg-site-mist focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-site-blue active:bg-site-mist [@media(min-height:36rem)]:py-2 [@media(min-height:43rem)]:py-3"
          >
            <svg aria-hidden viewBox="0 0 64 52" className="w-12 shrink-0 rounded-lg @min-[18rem]:w-14 @min-xs:w-16">
              {art}
            </svg>
            <span>
              <span className="block text-base leading-tight font-semibold tracking-[-0.02em] @max-[16rem]:text-sm">{title}</span>
              <span className="mt-1 block text-xs leading-snug text-pretty text-site-navy/70 @min-[18rem]:text-[13px]">{hint}</span>
            </span>
            <ArrowRight aria-hidden className="ml-auto size-4 shrink-0 text-site-navy/65" />
          </Link>
        );
      })}
    </nav>
  );
}
