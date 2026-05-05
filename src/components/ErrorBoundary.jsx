import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
        <div className="max-w-md w-full text-center space-y-4">
          <h1 className="text-2xl font-semibold text-slate-800">Something went wrong</h1>
          <p className="text-sm text-slate-500">{this.state.error.message}</p>
          <button
            onClick={() => { this.setState({ error: null }); window.location.href = '/'; }}
            className="px-4 py-2 text-sm bg-slate-800 text-white rounded-lg hover:bg-slate-700"
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    );
  }
}
