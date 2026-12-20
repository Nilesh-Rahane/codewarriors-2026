export default function BrandMark({ className = "h-7 w-7" }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" fill="#111827" />
      <rect x="8" y="8" width="16" height="3.2" rx="1.6" fill="#FFFFFF" />
      <rect x="8" y="14.4" width="11.5" height="3.2" rx="1.6" fill="#A593FB" />
      <rect x="8" y="20.8" width="8.5" height="3.2" rx="1.6" fill="#7257F5" />
      <circle cx="22.2" cy="22.4" r="2.2" fill="#7257F5" />
    </svg>
  );
}
