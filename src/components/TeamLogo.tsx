import React, { useId } from 'react';

interface TeamLogoProps {
  teamId: string;
  variant?: string;
  className?: string;
  onDark?: boolean;
}

/** High-craft broadcast-grade SVG motorsport emblems for all 12 teams with metallic bevels and instant contrast. */
export const TeamLogo: React.FC<TeamLogoProps> = ({ teamId, variant, className = 'w-6 h-6', onDark = false }) => {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  switch (teamId) {
    case 'rosso': // Scuderia Ferrari — sculpted yellow Scudetto shield, tricolore band & prancing horse
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-sf-gold`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="50%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#ca8a04" />
            </linearGradient>
          </defs>
          <path
            d="M8.5 3.5h23v15.2c0 8.2-5.4 14.3-11.5 17.6-6.1-3.3-11.5-9.4-11.5-17.6V3.5z"
            fill={`url(#${uid}-sf-gold)`}
            stroke="#111827"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <clipPath id={`${uid}-sf-clip`}>
            <path d="M9.6 4.6h20.8v5H9.6z" />
          </clipPath>
          <g clipPath={`url(#${uid}-sf-clip)`}>
            <rect x="9.5" y="4.5" width="7" height="5" fill="#15803d" />
            <rect x="16.5" y="4.5" width="7" height="5" fill="#f8fafc" />
            <rect x="23.5" y="4.5" width="7" height="5" fill="#dc2626" />
          </g>
          <line x1="9.2" y1="9.6" x2="30.8" y2="9.6" stroke="#111827" strokeWidth="1.2" />
          {/* Refined prancing stallion silhouette */}
          <path
            d="M21.2 12.2c1.1-.7 2.2-.3 2.5.4-.5.4-.9.7-.9 1.2 1.2.4 2.1 1.6 2 3.1-.1 1.3-.9 2.3-1.4 3.4-.5 1.1-.3 2.5-.8 3.9-.3.9-.8 1.9-1.2 2.9l1.3 1.7-.9.9-1.9-2.2c-.3.8-.5 1.7-.6 2.5-.6-.2-1-.6-1.2-1.2.1-1.3.5-2.6.9-3.9-.7-.2-1.2.4-1.8 1.2l-1.4 1.5-1-.9c.8-1.1 1.6-2.4 2.1-3.5-1.1-.3-1.7-1.1-1.7-2.2l-2.3 1.8-.9-1.1 2.7-2.8c-1.4-.4-2.5-1.5-2.7-3.1l1.5-.3c.4 1.1 1.4 1.6 2.4 1.4.4-1.1.3-2.2-.2-3.2l1.6-.6c.7.9 1 1.9.9 2.9.8-.2 1.6-.2 2.1-.6l-.4-2.2c.2-.9.8-1.6 1.5-2z"
            fill="#111827"
          />
          {/* Subtle curled tail accent */}
          <path d="M16.1 24.4c-1.8.3-2.9 1.7-2.5 3.4" fill="none" stroke="#111827" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'papaya': // McLaren — authentic original Speedmark silhouette
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <path
            d="M2.20 20.90C26.03 5.48 58.06 4.98 20.69 29.90L21.28 29.10C31.85 14.57 10.30 17.84 2.69 20.70Z"
            fill={onDark ? '#ff8000' : '#0b0d11'}
          />
        </svg>
      );

    case 'bull': // Red Bull Racing — blazing sunburst & opposing sculpted charging bulls
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-rbr-sun`} cx="50%" cy="48%" r="52%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="55%" stopColor="#facc15" />
              <stop offset="100%" stopColor="#ea580c" />
            </radialGradient>
          </defs>
          <circle cx="20" cy="20" r="10.8" fill={`url(#${uid}-rbr-sun)`} stroke="#0a194a" strokeWidth="1.4" />
          {/* Left charging bull */}
          <path
            d="M3.2 21.8c3.6-3.7 7.6-5.2 11.9-4.5 1.7.3 3.2 1.2 4.1 2.3-.9-.1-1.8.1-2.5.6l1.7 1.4-2.6.5-1.1 2.4-2.2-1.9-3.6 1.6-2-2.2-3.7-.2z"
            fill="#e11d2a"
            stroke="#fff7ed"
            strokeWidth="0.65"
            strokeLinejoin="round"
          />
          {/* Right charging bull (mirrored) */}
          <path
            d="M36.8 21.8c-3.6-3.7-7.6-5.2-11.9-4.5-1.7.3-3.2 1.2-4.1 2.3.9-.1 1.8.1 2.5.6l-1.7 1.4 2.6.5 1.1 2.4 2.2-1.9 3.6 1.6 2-2.2 3.7-.2z"
            fill="#e11d2a"
            stroke="#fff7ed"
            strokeWidth="0.65"
            strokeLinejoin="round"
          />
          <path d="M13 15.8l2-1.5M27 15.8l-2-1.5" stroke="#fef08a" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );

    case 'silver': // Mercedes-AMG Petronas — machined chrome ring & faceted 3D three-pointed star
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-mb-ring`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="50%" stopColor="#334155" />
              <stop offset="100%" stopColor="#020617" />
            </linearGradient>
          </defs>
          <circle cx="20" cy="20" r="15.5" fill="#e2e8f0" fillOpacity="0.22" stroke={`url(#${uid}-mb-ring)`} strokeWidth="2.8" />
          <circle cx="20" cy="20" r="13.8" fill="none" stroke="#00d2be" strokeWidth="1.1" opacity="0.85" />
          {/* Three-pointed star — dark facet */}
          <path
            d="M20 5.5l2.5 12.1L33 27.5l-13-5.1L7 27.5l10.5-9.9L20 5.5z"
            fill="#0f172a"
          />
          {/* Three-pointed star — bright specular left/top facet */}
          <path d="M20 5.5v14.5l-2.5-2.4L20 5.5z" fill="#f8fafc" opacity="0.85" />
          <path d="M20 20l13 7.5-13-5.1V20z" fill="#00d2be" opacity="0.72" />
          <path d="M20 20L7 27.5l10.5-9.9L20 20z" fill="#94a3b8" opacity="0.75" />
          <circle cx="20" cy="20" r="1.4" fill="#0f172a" />
        </svg>
      );

    case 'emerald': // Aston Martin — sculpted silver racing wings with lime racing crest
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-am-wing`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#e2e8f0" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
          </defs>
          {/* Main winged silhouette */}
          <path
            d="M2.2 14.5h35.6l-6.4 9.5-5.6 1.5H14.2l-5.6-1.5-6.4-9.5z"
            fill={`url(#${uid}-am-wing)`}
            stroke="#06211d"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Lime top accent bar */}
          <path d="M2 12.2h36l-1 2.6H3L2 12.2z" fill="#bef000" stroke="#06211d" strokeWidth="0.9" />
          {/* Feather grooves */}
          <path d="M5.2 17h29.6M7.6 19.6h24.8M10.4 22.1h19.2" stroke="#005248" strokeWidth="1.35" strokeLinecap="round" />
          {/* Center emerald badge band */}
          <rect x="13.2" y="15.2" width="13.6" height="4.4" rx="1" fill="#004d43" />
          <rect x="14.6" y="16.8" width="10.8" height="1.2" rx="0.6" fill="#bef000" />
        </svg>
      );

    case 'alpine': // Alpine — sharp stylized metallic A with electric rose-pink slash
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-alp-bg`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#cbd5e1" />
            </linearGradient>
          </defs>
          {/* Deep outer shield accent */}
          <circle cx="20" cy="20" r="15.5" fill="none" stroke="#f454a8" strokeWidth="1.4" opacity="0.55" />
          {/* Stylized A apex */}
          <path
            d="M4.5 28.5L21 8.5l2.5 3L11.5 28.5h-7z"
            fill={`url(#${uid}-alp-bg)`}
            stroke="#002b73"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path
            d="M20.2 11.2L34.5 28.5h-6.6l-9.2-11.2 1.5-6.1z"
            fill="#f8fafc"
            stroke="#002b73"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          {/* Iconic rose-pink diagonal bar */}
          <path d="M10.5 26.2L30.8 14.5" stroke="#f454a8" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M12.5 27.6l16.5-9.5" stroke="#ffffff" strokeWidth="1.1" strokeLinecap="round" opacity="0.8" />
        </svg>
      );

    case 'heritage': // Williams Racing — crisp interlocking geometric arrow W
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-wil-blue`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
          </defs>
          <path d="M3.5 10.5h5.8l4.4 13.8 3.8-10.2h5l3.8 10.2 4.4-13.8h5.8L29 30.5h-5.6L20 21l-3.4 9.5H11L3.5 10.5z" fill="#f8fafc" />
          <path d="M9.5 10.5l4.2 13.8 3.8-10.2h-4.5l-1 2.8-2.5-6.4z" fill={`url(#${uid}-wil-blue)`} />
          <path d="M30.5 10.5l-4.2 13.8-3.8-10.2h4.5l1 2.8 2.5-6.4z" fill={`url(#${uid}-wil-blue)`} />
          <path d="M11 31.8h18" stroke="#38bdf8" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'carbon': // Haas F1 — bold machined crimson/carbon crest with sharp angular H
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-haas-bg`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#262b33" />
              <stop offset="55%" stopColor="#12151a" />
              <stop offset="100%" stopColor="#090b0f" />
            </linearGradient>
            <linearGradient id={`${uid}-haas-red`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="50%" stopColor="#dc2626" />
              <stop offset="100%" stopColor="#b91c1c" />
            </linearGradient>
          </defs>
          {/* Octagonal carbon-metal shield */}
          <path
            d="M8 3.5h24l4.5 4.5v24L32 36.5H8L3.5 32V8L8 3.5z"
            fill={`url(#${uid}-haas-bg)`}
            stroke={`url(#${uid}-haas-red)`}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          {/* Subtle inner metallic hairline */}
          <path
            d="M9.5 6.2h21l3.3 3.3v21l-3.3 3.3h-21l-3.3-3.3v-21l3.3-3.3z"
            fill="none"
            stroke="#f8fafc"
            strokeWidth="0.7"
            opacity="0.25"
          />
          {/* Italicized speed-cut H lettermark */}
          <path
            d="M11 10h5.4l-1 6.8h8.2l1-6.8H30l-3 20h-5.4l1.2-8h-8.2l-1.2 8H8l3-20z"
            fill="#f8fafc"
          />
          {/* Crimson crossbar blade */}
          <path d="M9.2 17.5h20.6l-.8 4.4H8.4l.8-4.4z" fill={`url(#${uid}-haas-red)`} />
          <path d="M10.4 18.6h18.2" stroke="#fecaca" strokeWidth="0.85" opacity="0.65" />
        </svg>
      );

    case 'cobalt': // Racing Bulls — sharp cobalt & silver crest with twin charging red bulls & gold sun
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-rb-bg`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1d5ee6" />
              <stop offset="55%" stopColor="#0c46c4" />
              <stop offset="100%" stopColor="#072770" />
            </linearGradient>
            <radialGradient id={`${uid}-rb-sun`} cx="50%" cy="45%" r="55%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#f59e0b" />
            </radialGradient>
          </defs>
          {/* Crisp racing shield */}
          <path
            d="M5.5 5.5h29l-2.6 19.5L20 35.5 8.1 25 5.5 5.5z"
            fill={`url(#${uid}-rb-bg)`}
            stroke="#f8fafc"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          {/* White top header strip */}
          <path d="M7.6 7.5h24.8l-.6 4.4H8.2l-.6-4.4z" fill="#f8fafc" />
          <path d="M11.5 9.7h17" stroke="#0c46c4" strokeWidth="1.8" strokeLinecap="round" />
          {/* Golden sun center */}
          <circle cx="20" cy="21.5" r="5.6" fill={`url(#${uid}-rb-sun)`} stroke="#072770" strokeWidth="0.9" />
          {/* Sculpted twin red charging bulls */}
          <path
            d="M8.5 18.8c2.9-2.9 6.3-3.6 9.8-2-.9.8-1.8 1.5-2.3 2.5l1.3 1.4-2.5.3-.9 1.9-2.2-1.7-3.2-2.4z"
            fill="#ef4444"
            stroke="#fff"
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
          <path
            d="M31.5 18.8c-2.9-2.9-6.3-3.6-9.8-2 .9.8 1.8 1.5 2.3 2.5l-1.3 1.4 2.5.3.9 1.9 2.2-1.7 3.2-2.4z"
            fill="#ef4444"
            stroke="#fff"
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
          {/* Crisp lower silver chevron */}
          <path d="M13 28.4L20 32l7-3.6" fill="none" stroke="#e2e8f0" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'volt': // Audi F1 (4 interlocking rings) or Kick Sauber era emblem
      if (variant === 'kick-sauber') {
        return (
          <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
            <defs>
              <linearGradient id={`${uid}-ks-bg`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#1c232d" />
                <stop offset="100%" stopColor="#080b0f" />
              </linearGradient>
              <linearGradient id={`${uid}-ks-green`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#84ff4f" />
                <stop offset="55%" stopColor="#39ff14" />
                <stop offset="100%" stopColor="#15b800" />
              </linearGradient>
            </defs>
            {/* Sculpted carbon hexagonal crest with electric Kick neon-green bevel */}
            <path
              d="M9 3.5h22l5.5 6.5v20L31 36.5H9L3.5 30V10L9 3.5z"
              fill={`url(#${uid}-ks-bg)`}
              stroke={`url(#${uid}-ks-green)`}
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {/* Blocky pixelated Kick-inspired bold K mark */}
            <path
              d="M11 9.5h6.2v7.8h3.4v-3.9h3.9V9.5H30v6.2h-3.8v3.6h-3.2v1.6h3.2v3.6H30v6h-5.5v-3.8h-3.9v-3.8h-3.4v7.6H11v-21z"
              fill={`url(#${uid}-ks-green)`}
            />
            {/* Sharp racing base accent bar */}
            <rect x="11" y="32.1" width="18" height="2" rx="1" fill="#f8fafc" opacity="0.88" />
          </svg>
        );
      }
      return (
        <svg viewBox="0 0 44 26" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-audi-ring`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff5436" />
              <stop offset="50%" stopColor="#e82c1a" />
              <stop offset="100%" stopColor="#991b1b" />
            </linearGradient>
          </defs>
          {/* Dark backing halo so rings stay razor-sharp against silver & carbon */}
          {[9.2, 16.4, 23.6, 30.8].map((cx) => (
            <circle key={`halo-${cx}`} cx={cx} cy="13" r="5.9" fill="none" stroke="#090c10" strokeWidth="4.0" opacity="0.6" />
          ))}
          {/* Main lava-red interlocking rings */}
          {[9.2, 16.4, 23.6, 30.8].map((cx) => (
            <circle key={`ring-${cx}`} cx={cx} cy="13" r="5.9" fill="none" stroke={`url(#${uid}-audi-ring)`} strokeWidth="2.55" />
          ))}
          {/* Crisp top metallic specular arcs giving 3D cylindrical ring depth */}
          {[9.2, 16.4, 23.6, 30.8].map((cx) => (
            <path
              key={`spec-${cx}`}
              d={`M ${cx - 4.1} 9.1 A 5.9 5.9 0 0 1 ${cx + 4.1} 9.1`}
              fill="none"
              stroke="#ffd4cc"
              strokeWidth="0.9"
              strokeLinecap="round"
              opacity="0.85"
            />
          ))}
        </svg>
      );

    case 'cadillac': // Cadillac — luxury geometric multi-panel metallic crest
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-cad-chrome`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="50%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#e2e8f0" />
            </linearGradient>
          </defs>
          <path
            d="M4.5 12h31v8.8L20 29 4.5 20.8V12z"
            fill="#0b0f16"
            stroke={`url(#${uid}-cad-chrome)`}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Classic monochrome geometric crest quadrants */}
          <path d="M7.5 14.2h11.2v5.4H7.5z" fill="#f8fafc" />
          <path d="M21.3 14.2h11.2v5.4H21.3z" fill="#cbd5e1" />
          <path d="M12.2 14.2h2.2v10.2M25.6 14.2h2.2v10.2" stroke="#1e293b" strokeWidth="1.2" />
          <path d="M7.5 19.8h11.2v1.6L18.7 25l-11.2-4.6z" fill="#64748b" />
          <path d="M21.3 19.8h11.2v.6L21.3 25z" fill="#f8fafc" />
          <rect x="18.7" y="13.5" width="2.6" height="14" fill="#0f172a" />
        </svg>
      );

    case 'valkyrie': // Valkyrie GP — layered emerald-green to cobalt-blue faceted wing V
    default:
      return (
        <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-val-gb`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#34f58c" />
              <stop offset="48%" stopColor="#00a859" />
              <stop offset="78%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#0b3b8c" />
            </linearGradient>
          </defs>
          <path
            d="M4.5 9.5l15.5 22.5L35.5 9.5h-6.8L20 22.4 11.3 9.5H4.5z"
            fill={`url(#${uid}-val-gb)`}
            stroke="#052e2b"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path d="M13 9.5l7 10 7-10H13z" fill="#f8fafc" opacity="0.92" />
          <path d="M20 22.4l-8.7-12.9h3.4L20 17.6z" fill="#a7f3d0" opacity="0.58" />
        </svg>
      );
  }
};
