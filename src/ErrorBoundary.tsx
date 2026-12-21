import { Component, type ErrorInfo, type ReactNode } from "react";

// Last line of defence: an unexpected render error shows a branded recovery
// screen instead of a blank page. The shopping bag is kept in storage, so a
// reload does not lose it.
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("DAWG render error:", error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="app-error" role="alert">
        <span className="empty-mark" aria-hidden="true">D.</span>
        <p className="eyebrow">SOMETHING WENT WRONG</p>
        <h1>We couldn’t load this page.</h1>
        <p>Your bag has been kept. Reload to try again.</p>
        <button type="button" className="button-dark" onClick={() => window.location.reload()}>Reload</button>
      </main>
    );
  }
}
