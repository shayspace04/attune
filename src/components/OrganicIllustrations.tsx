export function EntryBotanicalIllustration() {
  return (
    <svg
      viewBox="0 0 240 160"
      fill="none"
      aria-hidden="true"
      className="h-32 w-48 sm:h-40 sm:w-56"
    >
      <circle cx="122" cy="82" r="56" fill="#E8C9B5" fillOpacity="0.45" />
      <circle cx="164" cy="64" r="36" fill="#DCD8EC" fillOpacity="0.55" />
      <ellipse cx="86" cy="96" rx="44" ry="38" fill="#9CB9A3" fillOpacity="0.38" />
      <path
        d="M96 132C96 96 112 68 134 46"
        stroke="#254A42"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M112 96C92 92 78 78 76 62C94 64 108 76 112 96Z"
        fill="#9CB9A3"
      />
      <path
        d="M122 76C142 70 158 58 162 42C144 44 128 56 122 76Z"
        fill="#254A42"
        fillOpacity="0.85"
      />
      <circle cx="144" cy="108" r="7" fill="#E8C9B5" />
    </svg>
  );
}

export function CalmHorizonIllustration() {
  return (
    <svg viewBox="0 0 120 72" fill="none" aria-hidden="true" className="h-14 w-24">
      <circle cx="62" cy="34" r="22" fill="#E8C9B5" fillOpacity="0.6" />
      <path
        d="M12 52C30 42 48 44 64 50C80 56 96 50 108 44"
        stroke="#9CB9A3"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M20 60C38 54 58 56 76 60C90 63 100 60 108 56"
        stroke="#254A42"
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BreathingOrbIllustration({ active }: { active: boolean }) {
  return (
    <div className="relative flex h-36 w-36 items-center justify-center">
      <div
        className={`absolute inset-0 rounded-full bg-[#DCD8EC]/55 transition-transform duration-1000 ${
          active ? 'animate-gentle-breathe' : 'scale-95'
        }`}
      />
      <div
        className={`absolute inset-4 rounded-full bg-[#9CB9A3]/45 transition-transform duration-1000 ${
          active ? 'animate-gentle-breathe' : 'scale-95'
        }`}
      />
      <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-[#254A42] text-xs font-medium text-[#F7F5EF] shadow-xs">
        {active ? 'Breathe' : 'Ready'}
      </div>
    </div>
  );
}
