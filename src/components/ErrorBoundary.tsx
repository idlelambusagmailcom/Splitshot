import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#16191F] text-[#F3F4F6] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#20242D] border border-white/10 rounded-2xl p-6 text-center space-y-3">
            <h2 className="font-display text-2xl font-bold">Connection interrupted</h2>
            <p className="text-xs text-white/70 break-words">
              Something went wrong while syncing your Splitshot account. Reload to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-white text-[#14171C] text-xs font-semibold hover:bg-white/90 cursor-pointer"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
