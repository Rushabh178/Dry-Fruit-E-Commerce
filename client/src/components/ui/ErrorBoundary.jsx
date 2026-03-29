import { Component } from 'react';
import { Link } from 'react-router-dom';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    // Replace with Sentry / LogRocket in production
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  componentDidUpdate(prevProps) {
    // Auto-reset when route changes (resetKey is location.pathname)
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null });
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return typeof this.props.fallback === 'function'
          ? this.props.fallback({ error: this.state.error, reset: this.handleReset })
          : this.props.fallback;
      }

      return (
        <div
          role="alert"
          aria-live="assertive"
          className="flex min-h-[60vh] flex-col items-center justify-center gap-5 px-6 py-16 text-center"
        >
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-rose-50 ring-1 ring-rose-200 text-4xl select-none">
            ⚠️
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-semibold text-brand-900">Something went wrong</h2>
            <p className="max-w-sm text-sm text-stone-500 leading-relaxed">
              An unexpected error occurred. We've been notified and are working on a fix.
            </p>
          </div>
          <div className="flex gap-3 flex-wrap justify-center">
            <button
              type="button"
              onClick={this.handleReset}
              className="rounded-full bg-brand-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-900 focus-visible:ring-2 focus-visible:ring-brand-800 focus-visible:ring-offset-2"
            >
              Try again
            </button>
            <Link
              to="/"
              onClick={this.handleReset}
              className="rounded-full border border-brand-200 bg-white px-5 py-2.5 text-sm font-semibold text-brand-900 transition hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-800 focus-visible:ring-offset-2"
            >
              Go home
            </Link>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
