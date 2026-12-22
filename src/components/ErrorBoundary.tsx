import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('Application error caught by ErrorBoundary:', error.message);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#EAEDED] p-6">
          <div className="max-w-md w-full bg-white border border-[#D5D9D9] rounded-2xl p-6 text-center space-y-4 shadow-sm">
            <h1 className="font-display text-xl font-extrabold text-[#131921]">
              Something went wrong / একটি সমস্যা হয়েছে
            </h1>
            <p className="text-sm text-[#565959]">
              Please refresh the page to continue shopping on BazarMart BD.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-10 px-6 rounded-xl bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] text-sm font-bold"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
