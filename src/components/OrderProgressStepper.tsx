import { Check, Package, Truck, XCircle } from 'lucide-react';
import type { OrderStatus } from '../types/ahar.ts';

interface OrderProgressStepperProps {
  status: OrderStatus | string;
}

const STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'packing', label: 'Packing' },
  { key: 'out_for_delivery', label: 'Out for Delivery' },
  { key: 'delivered', label: 'Delivered' },
];

export function OrderProgressStepper({ status }: OrderProgressStepperProps) {
  if (status === 'cancelled') {
    return (
      <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#FDF4F2] border border-[#993D2D]/25 text-xs font-medium text-[#7A2B1E]">
        <XCircle className="w-4 h-4 text-[#993D2D] shrink-0" aria-hidden="true" />
        <span>This order was cancelled. Reach out to support if you need assistance.</span>
      </div>
    );
  }

  const activeIndex = Math.max(
    0,
    STEPS.findIndex((s) => s.key === status),
  );

  return (
    <div
      aria-label="Order fulfillment progress"
      className="pt-1 pb-2"
    >
      <div className="grid grid-cols-4 gap-2 relative">
        {STEPS.map((step, idx) => {
          const isCompleted = idx < activeIndex || (idx === activeIndex && status === 'delivered');
          const isCurrent = idx === activeIndex && status !== 'delivered';
          const isLast = idx === STEPS.length - 1;
          return (
            <div key={step.key} className="relative flex flex-col items-center text-center">
              {!isLast && (
                <div
                  aria-hidden="true"
                  className={`absolute top-3.5 left-[50%] w-full h-[2px] ${
                    idx < activeIndex ? 'bg-[#1B6E3A]' : 'bg-[#E2E8DF]'
                  }`}
                />
              )}
              <span
                className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold transition-colors ${
                  isCompleted
                    ? 'bg-[#1B6E3A] text-white'
                    : isCurrent
                      ? 'bg-[#142419] text-white ring-4 ring-[#1B6E3A]/15'
                      : 'bg-[#F2F5F0] text-[#4A5D50] border border-[#DCE5D9]'
                }`}
              >
                {isCompleted ? (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                ) : step.key === 'packing' ? (
                  <Package className="w-3.5 h-3.5" aria-hidden="true" />
                ) : step.key === 'out_for_delivery' ? (
                  <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  idx + 1
                )}
              </span>
              <span
                className={`mt-2 text-[10px] sm:text-[11px] leading-tight ${
                  isCompleted || isCurrent
                    ? 'font-semibold text-[#142419]'
                    : 'font-medium text-[#4A5D50]'
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
