import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('BOOK VERSE ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed && parsed.error) {
          friendlyMessage = `${parsed.error} (operation: ${parsed.operationType}, path: ${parsed.path ?? 'unknown'})`;
        }
      } catch {
        // Not JSON, render verbatim
      }

      return (
        <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] [box-shadow:var(--card-shadow)] p-8">
            <p className="text-xs uppercase tracking-widest text-[var(--accent-primary)] font-semibold mb-2">
              BOOK VERSE Recovery Notice
            </p>
            <h2 className="font-serif text-2xl font-semibold mb-3">
              Something interrupted your reading session
            </h2>
            <p className="text-sm text-[var(--text-muted)] mb-6 break-words">
              {friendlyMessage}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                window.location.reload();
              }}
              className="px-5 py-2.5 rounded-lg bg-[var(--accent-primary)] text-[var(--accent-ink)] text-sm font-medium hover:opacity-90 transition-opacity"
            >
              Reload BOOK VERSE
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
