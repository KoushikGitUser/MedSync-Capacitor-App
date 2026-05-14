import { Component } from 'react';

/**
 * React error boundary that catches render errors in its subtree.
 * Shows a fallback UI with a retry button. Resets on remount.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
    this.handleRetry = this.handleRetry.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary] Caught error:', error, info.componentStack);
  }

  handleRetry() {
    this.setState({ hasError: false, error: null });
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { fallback } = this.props;
    if (fallback) return fallback;

    return (
      <div className="flex flex-col items-center justify-center p-8 text-center min-h-[200px]">
        <svg
          className="w-12 h-12 text-danger mb-3"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
          />
        </svg>
        <h2 className="text-base font-semibold text-neutral-text mb-1">
          Something went wrong
        </h2>
        <p className="text-xs text-neutral-muted mb-4 max-w-xs">
          {this.state.error?.message || 'An unexpected error occurred.'}
        </p>
        <button
          onClick={this.handleRetry}
          className="btn-primary text-sm px-4 py-2"
        >
          Try Again
        </button>
      </div>
    );
  }
}
