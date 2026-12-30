import { useState } from 'react';
import { Droplets, PackageCheck, Sprout, Truck } from 'lucide-react';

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
      num: '01',
      time: '5:00 AM',
      label: 'Harvested at Dawn',
      detail: 'Freshly picked from Andhra & hill farms at sunrise so greens stay crisp.',
      Icon: Sprout,
    },
    {
      id: 'sort',
      num: '02',
      time: '8:30 AM',
      label: 'Sorted & Washed',
      detail: 'Hand-graded, cleaned, and quality-checked before reaching the dispatch hub.',
      Icon: Droplets,
    },
    {
      id: 'pack',
      num: '03',
      time: '2:00 PM',
      label: 'Packed to Weight',
      detail: 'Weighed accurately in breathable packs matching the exact grams you choose.',
      Icon: PackageCheck,
    },
    {
      id: 'deliver',
      num: '04',
      time: deliveryWindow,
      label: deliveryTimingLabel,
      detail: activeAreaName
        ? `Doorstep delivery directly to ${activeAreaName}, Visakhapatnam with Pay on Delivery.`
        : 'Doorstep delivery across Visakhapatnam neighborhoods with Cash or UPI on delivery.',
      Icon: Truck,
    },
  ];

  const [activeIndex, setActiveIndex] = useState<number>(0);
  const activeStep = steps[activeIndex] || steps[0];

  return (
    <div aria-label="Morning harvest to evening delivery timeline" className="w-full">
      <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-b border-[#DAE4DC] dark:border-[#24382A] divide-y lg:divide-y-0 lg:divide-x divide-[#DAE4DC] dark:divide-[#24382A]">
        {steps.map((step, idx) => {
          const isActive = idx === activeIndex;
          const Icon = step.Icon;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-pressed={isActive}
              className={`group text-left p-5 sm:p-6 transition-colors cursor-pointer flex flex-col justify-between gap-4 ${
                isActive
                  ? 'bg-white dark:bg-[#1A291F]'
                  : 'bg-transparent hover:bg-white/60 dark:hover:bg-[#141E17]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold tracking-wider text-[#5B7262] dark:text-[#99BBA6] tabular-nums">
                  {step.num} · {step.time}
                </span>
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive
                      ? 'text-[#134A28] dark:text-[#6BD496]'
                      : 'text-[#7B8F80] dark:text-[#668572] group-hover:text-[#134A28] dark:group-hover:text-[#6BD496]'
                  }`}
                  aria-hidden="true"
                />
              </div>

              <div>
                <h3
                  className={`font-display text-lg font-medium leading-snug mb-1.5 transition-colors ${
                    isActive
                      ? 'text-[#134A28] dark:text-[#ECF5EF]'
                      : 'text-[#132218] dark:text-[#C7DCCE]'
                  }`}
                >
                  {step.label}
                </h3>
                <p className="text-xs leading-relaxed text-[#5B7262] dark:text-[#99BBA6]">
                  {step.detail}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      <p
        key={activeStep.id}
        className="animate-hero-up mt-4 text-xs text-[#5B7262] dark:text-[#99BBA6] sm:hidden"
      >
        Selected: <strong className="text-[#132218] dark:text-[#ECF5EF]">{activeStep.time} · {activeStep.label}</strong>
      </p>
    </div>
  );
}
