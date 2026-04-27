export function AppLogo({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className={className}>
      <defs>
        <linearGradient id="grad1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#3b82f6" stopOpacity="1" />
          <stop offset="100%" stopColor="#1e40af" stopOpacity="1" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="24" height="24" fill="url(#grad1)" rx="4"/>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" fill="white" fillOpacity="1"/>
      <circle cx="12" cy="11" r="3" fill="#1e40af"/>
      <path d="M12 14v4" stroke="#1e40af" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  );
}
