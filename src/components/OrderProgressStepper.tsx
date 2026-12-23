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
      <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#FEF2F2] dark:bg-[#2C1616] border border-[#FECACA] dark:border-[#7F1D1D] text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5]">
        <XCircle className="w-4 h-4 text-[#DC2626] dark:text-[#F87171] shrink-0" aria-hidden="true" />
        <span>This order was cancelled. Contact support if you need help.</span>
      </div>
    );
  }

  const activeIndex = Math.max(
    0,
    STEPS.findIndex((s) => s.key === status),
  );

  return (
    <div aria-label="Order fulfillment progress" className="pt-1 pb-1">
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
                  className={`absolute top-3.5 left-[50%] w-full h-[2px] transition-colors duration-300 ${
                    idx < activeIndex ? 'bg-[#0C831F] dark:bg-[#22C55E]' : 'bg-[#E5E7EB] dark:bg-[#26352C]'
                  }`}
                />
              )}
              <span
                className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold transition-all duration-300 ${
                  isCompleted
                    ? 'bg-[#0C831F] text-white'
                    : isCurrent
                      ? 'bg-[#111827] dark:bg-[#22C55E] text-white dark:text-[#07160C] ring-4 ring-[#0C831F]/15 dark:ring-[#22C55E]/20'
                      : 'bg-[#F3F4F6] dark:bg-[#1A251F] text-[#6B7280] dark:text-[#9CA3AF] border border-[#E5E7EB] dark:border-[#2C3E33]'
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
                className={`mt-1.5 text-[10px] sm:text-[11px] leading-tight ${
                  isCompleted || isCurrent
                    ? 'font-semibold text-[#111827] dark:text-white'
                    : 'font-medium text-[#6B7280] dark:text-[#9CA3AF]'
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
