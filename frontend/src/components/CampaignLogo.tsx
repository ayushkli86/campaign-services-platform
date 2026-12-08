import type { CSSProperties } from "react";

type CampaignLogoProps = {
  height?: number;
  iconOnly?: boolean;
  theme?: "light" | "dark";
  loading?: boolean;
  className?: string;
};

const segments = [
  { d: "M47.56 16.44A22 22 0 0 0 17.62 15.35L24.72 22.46A12 12 0 0 1 40.49 23.51Z", fill: "#a7f3d0" },
  { d: "M15.35 17.62A22 22 0 0 0 15.35 46.38L22.46 39.28A12 12 0 0 1 22.46 24.72Z", fill: "#34d399" },
  { d: "M17.62 48.65A22 22 0 0 0 47.56 47.56L40.49 40.49A12 12 0 0 1 24.72 41.54Z", fill: "#10a371" },
];

/** Shared Campaign Services logo for public, authentication and workspace chrome. */
export default function CampaignLogo({ height = 44, iconOnly = false, theme = "light", loading = false, className = "" }: CampaignLogoProps) {
  const width = iconOnly ? 64 : 343;
  const style = { "--logo-ink": theme === "dark" ? "#f3fbf8" : "#08251f", "--logo-accent": theme === "dark" ? "#34d399" : "#047857", "--logo-sub": theme === "dark" ? "#93aca4" : "#5b6b66" } as CSSProperties;

  return (
    <svg
      className={`campaign-logo ${theme === "dark" ? "campaign-logo-dark" : ""} ${loading ? "campaign-logo-loading" : ""} ${className}`}
      style={style}
      viewBox={`0 0 ${width} 64`}
      width={(height * width) / 64}
      height={height}
      role="img"
      aria-label="Campaign Services, Creative Operations"
      xmlns="http://www.w3.org/2000/svg"
    >
      <style>{`
        .campaign-logo{display:block;overflow:visible;flex:none}
        .campaign-logo-tile{transform-origin:32px 32px;animation:campaign-logo-in .5s cubic-bezier(.2,.8,.2,1) both}
        .campaign-logo-segment{transform-origin:32px 32px;animation:campaign-logo-segment .7s cubic-bezier(.2,.9,.25,1.15) both;animation-delay:calc(.15s + var(--segment-index)*.13s)}
        .campaign-logo-word{animation:campaign-logo-in .7s .4s cubic-bezier(.2,.8,.2,1) both}
        .campaign-logo-flow{transform-origin:32px 32px}
        .campaign-logo:hover .campaign-logo-flow,.campaign-logo-loading .campaign-logo-flow{animation:campaign-logo-flow 1.2s ease-in-out infinite;animation-delay:calc(var(--segment-index)*.16s)}
        @keyframes campaign-logo-in{from{opacity:0;transform:scale(.9)}}
        @keyframes campaign-logo-segment{from{opacity:0;transform:rotate(70deg)}}
        @keyframes campaign-logo-flow{0%,60%,100%{opacity:1}30%{opacity:.3}}
        @media(prefers-reduced-motion:reduce){.campaign-logo *{animation:none!important}}
      `}</style>
      <g className="campaign-logo-tile">
        <rect width="64" height="64" rx="16" fill={theme === "dark" ? "#0d4a3c" : "#06382e"} />
        {segments.map(({ d, fill }, index) => (
          <g key={d} className="campaign-logo-segment" style={{ "--segment-index": index } as CSSProperties}>
            <path className="campaign-logo-flow" style={{ "--segment-index": index } as CSSProperties} d={d} fill={fill} />
          </g>
        ))}
      </g>
      {!iconOnly && (
        <g className="campaign-logo-word">
          <text x="80" y="31" fill="var(--logo-ink)" fontFamily="Manrope, Inter, sans-serif" fontSize="27" fontWeight="800" letterSpacing="-1.35">Campaign</text>
          <text x="224" y="31" fill="var(--logo-accent)" fontFamily="Manrope, Inter, sans-serif" fontSize="27" fontWeight="800" letterSpacing="-1.35">Services</text>
          <text x="81" y="53" fill="var(--logo-sub)" fontFamily="Manrope, Inter, sans-serif" fontSize="10.5" fontWeight="700" letterSpacing="2.1">CREATIVE OPERATIONS</text>
        </g>
      )}
    </svg>
  );
}