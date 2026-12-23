import { useState } from 'react';
import { PackageCheck, Sparkles, Sprout, Truck } from 'lucide-react';

interface HarvestTimelineProps {
  deliveryTimingLabel: string;
  deliveryWindow: string;
  activeAreaName?: string;
}

export function HarvestTimeline({
  deliveryTimingLabel,
  deliveryWindow,
  activeAreaName,
}: HarvestTimelineProps) {
  const steps = [
    {
      id: 'harvest',
      time: '5:00 AM',
      label: 'Harvested',
      detail: 'Freshly picked from Andhra & hill farms at sunrise so greens stay crisp.',
      Icon: Sprout,
    },
    {
      id: 'sort',
      time: '8:30 AM',
      label: 'Sorted & Washed',
      detail: 'Hand-graded, cleaned, and quality-checked before reaching the dispatch hub.',
      Icon: Sparkles,
    },
    {
      id: 'pack',
      time: '2:00 PM',
      label: 'Packed to Order',
      detail: 'Weighed accurately in breathable packs matching the exact grams you choose.',
      Icon: PackageCheck,
    },
    {
      id: 'deliver',
      time: deliveryWindow,
      label: deliveryTimingLabel,
      detail: activeAreaName
        ? `Doorstep delivery directly to ${activeAreaName}, Visakhapatnam with Pay on Delivery.`
        : 'Doorstep delivery across Visakhapatnam neighborhoods with Cash or UPI on delivery.',
      Icon: Truck,
    },
  ];

  const [activeIndex, setActiveIndex] = useState<number>(0);
  const progressPct = ((activeIndex) / (steps.length - 1)) * 100;
  const activeStep = steps[activeIndex] || steps[0];

  return (
    <div
      aria-label="Morning harvest to evening delivery timeline"
      className="bg-[#F8FAF8] dark:bg-[#16211B] border border-[#E2E8E2] dark:border-[#26352C] rounded-xl px-3.5 py-3 sm:px-4 sm:py-3.5 transition-colors"
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#0C831F] dark:text-[#4ADE80]">
          Morning Harvest to Evening Delivery
        </span>
        <span className="text-[11px] font-medium text-[#4B5563] dark:text-[#9CA3AF] hidden sm:inline">
          Tap a step to view details
        </span>
      </div>

      {/* Horizontal Animated Stepper Track */}
      <div className="relative">
        <div
          aria-hidden="true"
          className="absolute top-[15px] left-[28px] right-[28px] h-[2px] bg-[#D8E2D8] dark:bg-[#2C3E33] rounded-full overflow-hidden"
        >
          <div
            style={{ transform: `scaleX(${progressPct / 100})` }}
            className="h-full w-full bg-[#0C831F] dark:bg-[#22C55E] origin-left transition-transform duration-300 ease-out"
          />
        </div>

        <div className="relative grid grid-cols-4 gap-1 sm:gap-2">
          {steps.map((step, idx) => {
            const isActive = idx === activeIndex;
            const isDone = idx < activeIndex;
            const Icon = step.Icon;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-pressed={isActive}
                className="flex flex-col items-center text-center group cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C831F] rounded-lg"
              >
                <span
                  className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all duration-200 ${
                    isActive
                      ? 'bg-[#0C831F] border-[#0C831F] text-white scale-110 shadow-sm'
                      : isDone
                        ? 'bg-[#E6F4E8] dark:bg-[#1E3626] border-[#0C831F] dark:border-[#22C55E] text-[#0C831F] dark:text-[#4ADE80]'
                        : 'bg-white dark:bg-[#131C17] border-[#CFD8CF] dark:border-[#2E3F35] text-[#6B7280] dark:text-[#9CA3AF] group-hover:border-[#0C831F] group-hover:text-[#0C831F] dark:group-hover:border-[#4ADE80] dark:group-hover:text-[#4ADE80]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <span
                  className={`mt-1.5 text-[10px] sm:text-xs font-semibold leading-tight line-clamp-1 ${
                    isActive
                      ? 'text-[#0C831F] dark:text-[#4ADE80]'
                      : 'text-[#1F2937] dark:text-[#E5E7EB]'
                  }`}
                >
                  {step.label}
                </span>
                <span className="text-[9.5px] sm:text-[10.5px] text-[#6B7280] dark:text-[#9CA3AF] tabular-nums leading-tight mt-0.5 line-clamp-1">
                  {step.time}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Single-line animated step detail */}
      <p
        key={activeStep.id}
        className="animate-hero-up mt-2.5 pt-2 border-t border-[#E5ECE5] dark:border-[#26352C] text-xs text-[#374151] dark:text-[#D1D5DB] leading-snug"
      >
        <strong className="text-[#111827] dark:text-white font-semibold">
          {activeStep.time} · {activeStep.label}:
        </strong>{' '}
        {activeStep.detail}
      </p>
    </div>
  );
}
