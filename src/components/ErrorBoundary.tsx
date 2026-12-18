import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Something went wrong.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('AHAAR UI Boundary caught error:', error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAFBF9] text-[#142419] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E2E8DF] rounded-xl p-8">
            <p className="text-xs font-medium text-[#4A5D50] mb-2">AHAAR Fresh Produce</p>
            <h1 className="font-display text-2xl font-semibold mb-3">
              We ran into a brief hiccup
            </h1>
            <p className="text-sm text-[#4A5D50] leading-relaxed mb-6">
              Please reload the page to continue shopping. Your cart items are safely saved in your browser.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-[#1B6E3A] text-white text-sm font-semibold rounded-lg hover:bg-[#14532D] transition-colors"
            >
              Reload Storefront
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
