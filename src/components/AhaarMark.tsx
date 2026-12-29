export const AHAAR_LOGO_URL = '/assets/aistudio/image_e818c161.png';

interface AhaarMarkProps {
  className?: string;
}

/**
 * Displays the official uploaded AHAAR logo emblem inside a clean frame
 * cropped cleanly around the mark for compact navbar and footer use.
 */
export function AhaarMark({ className = 'w-9 h-9' }: AhaarMarkProps) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-xl overflow-hidden bg-[#F7F5EE] border border-[#DCE5DC] dark:border-[#2E4635] shrink-0 ${className}`}
    >
      <img
        src={AHAAR_LOGO_URL}
        alt="AHAAR logo"
        className="w-[148%] h-[148%] max-w-none object-contain object-[50%_38%]"
      />
    </span>
  );
}
