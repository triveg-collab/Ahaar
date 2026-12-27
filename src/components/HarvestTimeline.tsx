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
      Icon: Sparkles,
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
      <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-b border-[#DDD5C4] dark:border-[#2B362C] divide-y lg:divide-y-0 lg:divide-x divide-[#DDD5C4] dark:divide-[#2B362C]">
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
                  ? 'bg-[#FFFEFA] dark:bg-[#1A231C]'
                  : 'bg-transparent hover:bg-[#FFFEFA]/55 dark:hover:bg-[#171E18]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold tracking-wider text-[#5D655B] dark:text-[#9BA49A] tabular-nums">
                  {step.num} · {step.time}
                </span>
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive
                      ? 'text-[#1E4631] dark:text-[#E8C97E]'
                      : 'text-[#8C948A] dark:text-[#667367] group-hover:text-[#1E4631] dark:group-hover:text-[#74B88B]'
                  }`}
                  aria-hidden="true"
                />
              </div>

              <div>
                <h3
                  className={`font-display text-lg font-medium leading-snug mb-1.5 transition-colors ${
                    isActive
                      ? 'text-[#1E4631] dark:text-[#F3EFE6]'
                      : 'text-[#1C241E] dark:text-[#CFD5CD]'
                  }`}
                >
                  {step.label}
                </h3>
                <p className="text-xs leading-relaxed text-[#5D655B] dark:text-[#9BA49A]">
                  {step.detail}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      <p
        key={activeStep.id}
        className="animate-hero-up mt-4 text-xs text-[#5D655B] dark:text-[#9BA49A] sm:hidden"
      >
        Selected: <strong className="text-[#1C241E] dark:text-[#F3EFE6]">{activeStep.time} · {activeStep.label}</strong>
      </p>
    </div>
  );
}
